'use strict';

/*
 * NOVA server
 * - Serves the NOVA single page app.
 * - Runs the built-in web proxy at /api/proxy?url=...
 *   The proxy fetches the target, rewrites HTML/CSS so links and assets load
 *   through NOVA, keeps a small per-session cookie jar, and removes frame
 *   blocking headers. This keeps the proxy link working on one origin.
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const dns = require('dns').promises;
const net = require('net');
const crypto = require('crypto');
const { Readable } = require('stream');

const PORT = Number(process.env.PORT) || 3000;
const ROOT = __dirname;
const PROXY_PATH = '/api/proxy';
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const MAX_TEXT = 8 * 1024 * 1024;
const MAX_BODY = 20 * 1024 * 1024;
const FETCH_TIMEOUT = 25000;

/* ------------------------------------------------------------------ */
/* Static files                                                        */
/* ------------------------------------------------------------------ */

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
};

const PUBLIC_FILES = new Set(['/index.html', '/favicon.svg', '/nova-inject.js', '/manifest.webmanifest']);
const PUBLIC_DIRS = ['/css/', '/js/', '/assets/'];

function serveStatic(req, res, pathname) {
  let rel = pathname === '/' ? '/index.html' : pathname;
  const ok = PUBLIC_FILES.has(rel) || PUBLIC_DIRS.some((p) => rel.startsWith(p));
  if (!ok) {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    return res.end('Not found');
  }
  let decoded;
  try {
    decoded = decodeURIComponent(rel);
  } catch {
    res.writeHead(400);
    return res.end('Bad path');
  }
  const file = path.normalize(path.join(ROOT, decoded));
  if (!file.startsWith(ROOT + path.sep)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }
  fs.stat(file, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      return res.end('Not found');
    }
    const ext = path.extname(file).toLowerCase();
    const type = MIME[ext] || 'application/octet-stream';
    const headers = {
      'content-type': type,
      'content-length': stat.size,
      'cache-control': 'no-cache',
      'x-content-type-options': 'nosniff',
    };
    if (rel === '/index.html') {
      headers['content-security-policy'] =
        "default-src 'self'; img-src * data: blob:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; script-src 'self'; connect-src 'self'; frame-src *; media-src * blob: data:;";
    }
    res.writeHead(200, headers);
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  });
}

/* ------------------------------------------------------------------ */
/* Cookie jar (per browser session, kept in memory)                    */
/* ------------------------------------------------------------------ */

const jars = new Map(); // sid -> Map(host -> Map(name -> {value, exp}))
const MAX_JARS = 400;

function getSid(req) {
  const raw = req.headers.cookie || '';
  const m = /(?:^|;\s*)nova_sid=([a-f0-9]{16,64})/.exec(raw);
  if (m) return { id: m[1], fresh: false };
  return { id: crypto.randomBytes(12).toString('hex'), fresh: true };
}

function jarFor(sid, host) {
  let jar = jars.get(sid);
  if (!jar) {
    jar = new Map();
    if (jars.size >= MAX_JARS) jars.delete(jars.keys().next().value);
    jars.set(sid, jar);
  }
  const key = host.toLowerCase();
  let hostJar = jar.get(key);
  if (!hostJar) {
    hostJar = new Map();
    jar.set(key, hostJar);
  }
  return hostJar;
}

function cookieHeaderFor(sid, host) {
  const jar = jars.get(sid);
  if (!jar) return '';
  const hostJar = jar.get(host.toLowerCase());
  if (!hostJar) return '';
  const now = Date.now();
  const parts = [];
  for (const [name, c] of hostJar) {
    if (c.exp && c.exp < now) {
      hostJar.delete(name);
      continue;
    }
    parts.push(`${name}=${c.value}`);
  }
  return parts.join('; ');
}

function storeCookies(sid, host, headers) {
  let list = [];
  try {
    if (typeof headers.getSetCookie === 'function') list = headers.getSetCookie();
    else {
      const single = headers.get('set-cookie');
      if (single) list = [single];
    }
  } catch {
    list = [];
  }
  if (!list.length) return;
  const hostJar = jarFor(sid, host);
  for (const line of list) {
    const bits = String(line).split(';');
    const pair = bits.shift() || '';
    const eq = pair.indexOf('=');
    if (eq <= 0) continue;
    const name = pair.slice(0, eq).trim();
    const value = pair.slice(eq + 1).trim();
    if (!name) continue;
    let exp = 0;
    for (const attr of bits) {
      const a = attr.trim();
      const lower = a.toLowerCase();
      if (lower.startsWith('max-age=')) {
        const s = Number(a.slice(8));
        if (Number.isFinite(s)) exp = Date.now() + s * 1000;
      } else if (lower.startsWith('expires=') && !exp) {
        const t = Date.parse(a.slice(8));
        if (Number.isFinite(t)) exp = t;
      }
    }
    if (value === '' || (exp && exp < Date.now())) hostJar.delete(name);
    else hostJar.set(name, { value, exp: exp || Date.now() + 12 * 60 * 60 * 1000 });
    if (hostJar.size > 120) hostJar.delete(hostJar.keys().next().value);
  }
}

/* ------------------------------------------------------------------ */
/* URL helpers                                                         */
/* ------------------------------------------------------------------ */

function proxyHref(abs) {
  return PROXY_PATH + '?url=' + encodeURIComponent(abs);
}

function b64urlDecode(s) {
  try {
    const t = String(s).replace(/-/g, '+').replace(/_/g, '/');
    const pad = t.length % 4 ? '='.repeat(4 - (t.length % 4)) : '';
    const out = Buffer.from(t + pad, 'base64').toString('utf8').trim();
    return /^https?:\/\//i.test(out) ? out : '';
  } catch {
    return '';
  }
}

/** Search engines wrap result links in click trackers. Return the real target, or ''. */
function unwrapRedirect(u) {
  const host = u.hostname.toLowerCase();
  const path = u.pathname;
  // Bing: bing.com/ck/a?...&u=a1<base64url target>
  if ((host === 'bing.com' || host.endsWith('.bing.com')) && /^\/ck\/a/.test(path)) {
    const uu = u.searchParams.get('u') || '';
    if (uu.startsWith('a1')) {
      const real = b64urlDecode(uu.slice(2));
      if (real) return real;
    }
  }
  // DuckDuckGo: duckduckgo.com/l/?uddg=<encoded target>
  if (host.endsWith('duckduckgo.com') && /^\/l\/?$/.test(path)) {
    const uddg = u.searchParams.get('uddg');
    if (uddg && /^https?:\/\//i.test(uddg)) return uddg;
  }
  // Google: google.<tld>/url?q=<target>
  if (/(^|\.)google\.[a-z.]+$/.test(host) && path === '/url') {
    const q = u.searchParams.get('q') || u.searchParams.get('url') || '';
    if (/^https?:\/\//i.test(q)) return q;
  }
  // Yahoo: r.search.yahoo.com/.../RU=<encoded>/RK=...
  if (host === 'r.search.yahoo.com') {
    const m = /\/RU=([^/]+)\/RK=/.exec(path);
    if (m) {
      try {
        const real = decodeURIComponent(m[1]);
        if (/^https?:\/\//i.test(real)) return real;
      } catch {}
    }
  }
  return '';
}

function resolveUrl(raw, base) {
  if (raw == null) return null;
  const t = String(raw).trim();
  if (!t || t[0] === '#') return null;
  if (/^(javascript|mailto|tel|sms|data|blob|about|magnet|intent|file):/i.test(t)) return null;
  try {
    const u = new URL(t, base);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    const real = unwrapRedirect(u);
    if (real) {
      try {
        const r = new URL(real);
        if (r.protocol === 'http:' || r.protocol === 'https:') return r.href;
      } catch {}
    }
    return u.href;
  } catch {
    return null;
  }
}

function rewriteCss(css, base) {
  return String(css)
    .replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi, (m, q, u) => {
      const abs = resolveUrl(u, base);
      return abs ? `url("${proxyHref(abs)}")` : m;
    })
    .replace(/@import\s+(['"])([^'"]+)\1/gi, (m, q, u) => {
      const abs = resolveUrl(u, base);
      return abs ? `@import "${proxyHref(abs)}"` : m;
    });
}

function rewriteHtml(html, base, targetUrl) {
  // Resolve against a <base href> if the page has one, then remove it.
  let docBase = base;
  const baseTag = /<base\b[^>]*href\s*=\s*(['"])([^'"]+)\1[^>]*>/i.exec(html);
  if (baseTag) {
    const b = resolveUrl(baseTag[2], base);
    if (b) docBase = b;
  }
  html = html.replace(/<base\b[^>]*>/gi, '');

  // Remove content security policies inside the document.
  html = html.replace(/<meta\b[^>]*http-equiv\s*=\s*["']?content-security-policy["']?[^>]*>/gi, '');

  // Mask inline script bodies so attribute rewriting does not touch code.
  const scripts = [];
  html = html.replace(/(<script\b[^>]*>)([\s\S]*?)(<\/script>)/gi, (m, open, body, close) => {
    scripts.push(body);
    return open + '\u0000NOVASCRIPT' + (scripts.length - 1) + '\u0000' + close;
  });

  // <style> blocks.
  html = html.replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style>)/gi, (m, o, css, c) => o + rewriteCss(css, docBase) + c);

  // URL attributes.
  html = html.replace(
    /\b(href|src|action|poster|data-src|data-href|formaction|background)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/gi,
    (m, name, dq, sq, bare) => {
      let val = dq != null ? dq : sq != null ? sq : bare != null ? bare : '';
      if (/^\s*#/.test(val)) return m;
      val = val.replace(/&amp;/g, '&');
      const abs = resolveUrl(val, docBase);
      if (!abs) return m;
      return `${name}="${proxyHref(abs)}"`;
    }
  );

  // srcset.
  html = html.replace(/\bsrcset\s*=\s*(?:"([^"]*)"|'([^']*)')/gi, (m, dq, sq) => {
    const val = dq != null ? dq : sq != null ? sq : '';
    const out = val
      .split(',')
      .map((part) => {
        const bits = part.trim().split(/\s+/);
        if (!bits[0]) return part;
        const abs = resolveUrl(bits[0], docBase);
        if (!abs) return part;
        bits[0] = proxyHref(abs);
        return bits.join(' ');
      })
      .join(', ');
    return `srcset="${out}"`;
  });

  // Inline style attributes.
  html = html.replace(/\bstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/gi, (m, dq, sq) => {
    const val = dq != null ? dq : sq != null ? sq : '';
    return 'style="' + rewriteCss(val, docBase).replace(/"/g, '&quot;') + '"';
  });

  // Integrity hashes break because the document is rewritten. Remove them.
  html = html.replace(/\s(?:integrity|nonce)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');

  // Keep new windows inside the NOVA browser.
  html = html.replace(/(<a\b[^>]*?)\s+target\s*=\s*(?:"_blank"|'_blank'|"_top"|'_top'|"_new"|'_new')/gi, '$1');

  // Meta refresh.
  html = html.replace(/<meta\b[^>]*http-equiv\s*=\s*["']?refresh["']?[^>]*>/gi, (tag) =>
    tag.replace(/content\s*=\s*(["'])([^"']*)\1/i, (mm, q, content) => {
      const m2 = /^(\s*\d+\s*;\s*url\s*=\s*)(.+)$/i.exec(content);
      if (!m2) return mm;
      const rawUrl = m2[2].replace(/^['"]|['"]$/g, '');
      const abs = resolveUrl(rawUrl, docBase);
      return abs ? `content=${q}${m2[1]}${proxyHref(abs)}${q}` : mm;
    })
  );

  // Restore inline scripts.
  html = html.replace(/\u0000NOVASCRIPT(\d+)\u0000/g, (m, i) => scripts[Number(i)] || '');

  // Inject NOVA's page helper.
  const targetJson = JSON.stringify(targetUrl).replace(/</g, '\\u003c');
  const inject = `<script>window.__NOVA_TARGET__=${targetJson};</script><script src="/nova-inject.js"></script>`;
  if (/<head\b[^>]*>/i.test(html)) html = html.replace(/<head\b[^>]*>/i, (m) => m + inject);
  else if (/<html\b[^>]*>/i.test(html)) html = html.replace(/<html\b[^>]*>/i, (m) => m + inject);
  else html = inject + html;
  return html;
}

/* ------------------------------------------------------------------ */
/* SSRF guard                                                          */
/* ------------------------------------------------------------------ */

function ipIsPrivate(ip) {
  if (net.isIPv4(ip)) {
    const p = ip.split('.').map(Number);
    if (p[0] === 0 || p[0] === 10 || p[0] === 127) return true;
    if (p[0] === 172 && p[1] >= 16 && p[1] <= 31) return true;
    if (p[0] === 192 && p[1] === 168) return true;
    if (p[0] === 169 && p[1] === 254) return true;
    if (p[0] === 100 && p[1] >= 64 && p[1] <= 127) return true;
    if (p[0] === 198 && (p[1] === 18 || p[1] === 19)) return true;
    if (p[0] >= 224) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const s = ip.toLowerCase();
    if (s === '::1' || s === '::') return true;
    if (/^f[cd]/.test(s)) return true;
    if (/^fe[89ab]/.test(s)) return true;
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(s);
    if (mapped) return ipIsPrivate(mapped[1]);
    const hexMapped = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(s);
    if (hexMapped) {
      const hi = parseInt(hexMapped[1], 16);
      const lo = parseInt(hexMapped[2], 16);
      const v4 = `${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`;
      return ipIsPrivate(v4);
    }
    return false;
  }
  return true;
}

async function assertPublicHost(hostname) {
  const host = String(hostname || '').toLowerCase().replace(/\.$/, '');
  if (!host) throw new Error('That link has no host name.');
  if (net.isIP(host)) {
    if (ipIsPrivate(host)) throw new Error('That link points to a private address.');
    return;
  }
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal') || host.endsWith('.home.arpa') || host === 'metadata.google.internal') {
    throw new Error('That link points to a private address.');
  }
  let records;
  try {
    records = await dns.lookup(host, { all: true });
  } catch {
    throw new Error('NOVA could not find that site. Check the address.');
  }
  if (!records.length) throw new Error('NOVA could not find that site.');
  for (const r of records) {
    if (ipIsPrivate(r.address)) throw new Error('That link points to a private address.');
  }
}

/* ------------------------------------------------------------------ */
/* Proxy handler                                                       */
/* ------------------------------------------------------------------ */

function proxyErrorPage(status, message, target) {
  const safe = String(message || 'Something went wrong.').replace(/[<>&]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]));
  const link = target ? String(target).replace(/"/g, '&quot;') : '';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>NOVA proxy</title>
<style>
:root{color-scheme:dark}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:grid;place-items:center;background:#060810;color:#e9edfb;font:15px/1.55 system-ui,-apple-system,"Segoe UI",sans-serif;padding:24px}
.card{max-width:520px;width:100%;padding:30px;border-radius:20px;background:rgba(18,22,38,.9);border:1px solid rgba(255,255,255,.09);box-shadow:0 24px 80px rgba(0,0,0,.5);text-align:center}
.mark{width:54px;height:54px;margin:0 auto 14px;border-radius:16px;display:grid;place-items:center;background:linear-gradient(135deg,#7c5cff,#22d3ee);font-weight:800;font-size:18px;color:#fff}
h1{margin:0 0 8px;font-size:19px;letter-spacing:.2px}
p{margin:0 0 18px;color:#98a2c0;font-size:14px}
.row{display:flex;gap:10px;justify-content:center;flex-wrap:wrap}
a,button{appearance:none;border:0;cursor:pointer;text-decoration:none;font:600 13px system-ui,sans-serif;padding:10px 16px;border-radius:11px}
.primary{background:linear-gradient(135deg,#7c5cff,#22d3ee);color:#fff}
.ghost{background:rgba(255,255,255,.07);color:#dfe5fb}
code{display:block;margin-top:16px;font:12px/1.45 ui-monospace,monospace;color:#7f8aa8;word-break:break-all}
</style></head><body><div class="card"><div class="mark">N</div><h1>NOVA could not open that page</h1><p>${safe}</p><div class="row"><button class="primary" onclick="location.href='/api/proxy?url='+encodeURIComponent(${JSON.stringify(target || '')})">Try again</button>${link ? `<a class="ghost" href="${link}" target="_blank" rel="noopener">Open direct</a>` : ''}<a class="ghost" href="/#/proxy">New tab</a></div>${link ? `<code>${link.replace(/[<>&]/g, '')}</code>` : ''}</div></body></html>`;
}

function sendProxyError(res, status, message, extraHeaders, target) {
  const body = Buffer.from(proxyErrorPage(status, message, target), 'utf8');
  res.writeHead(status, {
    'content-type': 'text/html; charset=utf-8',
    'content-length': body.length,
    'cache-control': 'no-store',
    ...(extraHeaders || {}),
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) {
        reject(new Error('Request body is too large.'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function friendlyFetchError(err) {
  const name = err && err.name;
  if (name === 'TimeoutError' || name === 'AbortError') return 'The site took too long to answer.';
  const code = err && err.cause && err.cause.code;
  if (code === 'ENOTFOUND') return 'The site address was not found.';
  if (code === 'ECONNREFUSED') return 'The site refused the connection.';
  if (code === 'CERT_HAS_EXPIRED' || code === 'UNABLE_TO_VERIFY_LEAF_SIGNATURE' || code === 'DEPTH_ZERO_SELF_SIGNED_CERT') return 'The site has an invalid security certificate.';
  if (code === 'ECONNRESET' || code === 'UND_ERR_SOCKET') return 'The site closed the connection.';
  return 'The site may be offline, or it blocks proxies.';
}

async function handleProxy(req, res, urlObj) {
  const { id: sid, fresh } = getSid(req);
  const baseHeaders = {};
  if (fresh) {
    baseHeaders['set-cookie'] = `nova_sid=${sid}; Path=/; SameSite=Lax; Max-Age=2592000`;
  }

  if (req.method === 'OPTIONS') {
    res.writeHead(204, baseHeaders);
    return res.end();
  }

  const rawTarget = urlObj.searchParams.get('url');
  if (!rawTarget) {
    return sendProxyError(res, 400, 'No link was given. Add ?url= to the proxy link.', baseHeaders);
  }

  let target;
  try {
    target = new URL(rawTarget.trim());
  } catch {
    return sendProxyError(res, 400, 'That is not a valid link.', baseHeaders);
  }
  if (target.protocol !== 'http:' && target.protocol !== 'https:') {
    return sendProxyError(res, 400, 'Only http and https links can be opened.', baseHeaders);
  }
  if (target.username || target.password) {
    return sendProxyError(res, 400, 'Links with a user name or password are not supported.', baseHeaders);
  }
  try {
    await assertPublicHost(target.hostname);
  } catch (e) {
    return sendProxyError(res, 403, e.message || 'That link is not allowed.', baseHeaders, target.href);
  }

  const headers = new Headers();
  headers.set('user-agent', UA);
  headers.set('accept', req.headers['accept'] || 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8');
  headers.set('accept-language', req.headers['accept-language'] || 'en-US,en;q=0.9');
  headers.set('accept-encoding', 'identity');
  headers.set('referer', target.origin + '/');
  headers.set('origin', target.origin);
  if (req.headers['range']) headers.set('range', req.headers['range']);
  if (req.headers['if-none-match']) headers.set('if-none-match', req.headers['if-none-match']);
  if (req.headers['if-modified-since']) headers.set('if-modified-since', req.headers['if-modified-since']);
  const cookie = cookieHeaderFor(sid, target.hostname);
  if (cookie) headers.set('cookie', cookie);

  let body;
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    try {
      body = await readBody(req);
    } catch (e) {
      return sendProxyError(res, 413, e.message, baseHeaders, target.href);
    }
    headers.set('content-type', req.headers['content-type'] || 'application/octet-stream');
  }

  let upstream;
  try {
    upstream = await fetch(target.href, {
      method: req.method,
      headers,
      body,
      redirect: 'manual',
      signal: AbortSignal.timeout(FETCH_TIMEOUT),
    });
  } catch (err) {
    return sendProxyError(res, 502, friendlyFetchError(err), baseHeaders, target.href);
  }

  try {
    storeCookies(sid, target.hostname, upstream.headers);
  } catch {}

  // Redirects go back through the proxy.
  if ([301, 302, 303, 307, 308].includes(upstream.status)) {
    const loc = upstream.headers.get('location');
    if (loc) {
      let abs = resolveUrl(loc, target.href);
      if (!abs) {
        try {
          abs = new URL(loc, target.href).href;
        } catch {}
      }
      if (abs) {
        const status = req.method === 'GET' || req.method === 'HEAD' ? 302 : upstream.status;
        res.writeHead(status, { ...baseHeaders, location: proxyHref(abs), 'cache-control': 'no-store' });
        return res.end();
      }
    }
  }

  const ct = (upstream.headers.get('content-type') || '').toLowerCase();
  const isHtml = ct.includes('text/html') || ct.includes('application/xhtml+xml');
  const isCss = ct.includes('text/css');

  if (isHtml || isCss) {
    let buf;
    try {
      buf = Buffer.from(await upstream.arrayBuffer());
    } catch {
      return sendProxyError(res, 502, 'The site stopped sending data.', baseHeaders, target.href);
    }
    if (buf.length > MAX_TEXT) {
      return sendProxyError(res, 502, 'That page is too large for the NOVA proxy.', baseHeaders, target.href);
    }
    let text = buf.toString('utf8');
    if (isHtml) text = rewriteHtml(text, target.href, target.href);
    else text = rewriteCss(text, target.href);
    const out = Buffer.from(text, 'utf8');
    const outHeaders = {
      ...baseHeaders,
      'content-type': ct.includes('charset') ? ct : ct + '; charset=utf-8',
      'content-length': out.length,
      'cache-control': 'no-store',
    };
    res.writeHead(upstream.status, outHeaders);
    return res.end(req.method === 'HEAD' ? undefined : out);
  }

  // Everything else (images, fonts, scripts, JSON, video...) streams through.
  const pass = {
    ...baseHeaders,
    'content-type': ct || 'application/octet-stream',
    'cache-control': 'no-store',
  };
  for (const h of ['content-range', 'accept-ranges', 'last-modified', 'etag']) {
    const v = upstream.headers.get(h);
    if (v) pass[h] = v;
  }
  const encoded = upstream.headers.get('content-encoding');
  if (!encoded && upstream.headers.get('content-length')) {
    pass['content-length'] = upstream.headers.get('content-length');
  }
  res.writeHead(upstream.status, pass);
  if (req.method === 'HEAD' || !upstream.body) return res.end();
  Readable.fromWeb(upstream.body)
    .on('error', () => {
      try {
        res.destroy();
      } catch {}
    })
    .pipe(res);
}

/* ------------------------------------------------------------------ */
/* Server                                                              */
/* ------------------------------------------------------------------ */

const server = http.createServer(async (req, res) => {
  let urlObj;
  try {
    urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  } catch {
    res.writeHead(400);
    return res.end('Bad request');
  }
  const pathname = urlObj.pathname;

  if (pathname === '/api/health') {
    const body = JSON.stringify({ ok: true, name: 'NOVA', version: '1.0.0', time: new Date().toISOString() });
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    return res.end(body);
  }

  if (pathname === '/api/proxy') {
    try {
      return await handleProxy(req, res, urlObj);
    } catch (err) {
      console.error('[proxy]', err);
      if (!res.headersSent) return sendProxyError(res, 500, 'The NOVA proxy hit an unexpected error.', {}, urlObj.searchParams.get('url'));
      try {
        res.end();
      } catch {}
      return;
    }
  }

  if (pathname.startsWith('/api/')) {
    res.writeHead(404, { 'content-type': 'application/json; charset=utf-8' });
    return res.end(JSON.stringify({ error: 'Unknown endpoint' }));
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { 'content-type': 'text/plain; charset=utf-8', allow: 'GET, HEAD' });
    return res.end('Method not allowed');
  }

  serveStatic(req, res, pathname);
});

server.on('clientError', (err, socket) => {
  try {
    socket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
  } catch {}
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`NOVA is running at http://localhost:${PORT}`);
});
