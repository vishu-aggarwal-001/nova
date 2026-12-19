/*
 * NOVA page helper.
 * Injected into proxied pages so links, forms, titles and the panic key
 * cooperate with the NOVA browser shell.
 */
(function () {
  'use strict';

  var TARGET = String(window.__NOVA_TARGET__ || location.href);
  var inFrame = false;
  try {
    inFrame = window.top !== window.self;
  } catch (e) {
    inFrame = true;
  }

  var cfg = { panicKey: '`', panicUrl: 'https://www.google.com' };

  function post(msg) {
    if (!inFrame) return;
    try {
      window.parent.postMessage(msg, '*');
    } catch (e) {}
  }

  function ourOrigin(u) {
    return u.origin === location.origin;
  }

  // The parent shell answers with live settings (panic key, panic URL).
  window.addEventListener('message', function (ev) {
    var d = ev.data;
    if (d && d.__nova === 'cfg') {
      cfg.panicKey = typeof d.panicKey === 'string' ? d.panicKey : '';
      cfg.panicUrl = typeof d.panicUrl === 'string' && d.panicUrl ? d.panicUrl : 'https://www.google.com';
    }
  });

  if (inFrame) {
    post({ __nova: 'cfg-request' });
    post({ __nova: 'title', title: document.title || TARGET });
    window.addEventListener('load', function () {
      post({ __nova: 'title', title: document.title || TARGET });
    });
    // Watch for title changes made by the page.
    try {
      var lastTitle = document.title;
      var titleEl = document.querySelector('title');
      if (titleEl && window.MutationObserver) {
        new MutationObserver(function () {
          if (document.title !== lastTitle) {
            lastTitle = document.title;
            post({ __nova: 'title', title: lastTitle || TARGET });
          }
        }).observe(titleEl, { childList: true, characterData: true, subtree: true });
      }
    } catch (e) {}
  }

  // Keep anchor clicks inside the NOVA browser tab.
  document.addEventListener(
    'click',
    function (e) {
      if (!inFrame || e.defaultPrevented || e.button !== 0) return;
      var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
      if (!a || a.hasAttribute('download')) return;
      var raw = a.getAttribute('href') || '';
      if (!raw || raw.charAt(0) === '#' || /^javascript:/i.test(raw)) return;
      var abs = null;
      try {
        var u = new URL(a.href, document.baseURI);
        if (ourOrigin(u) && u.pathname === '/api/proxy') {
          var target = u.searchParams.get('url');
          if (target) abs = target;
        } else if (ourOrigin(u)) {
          // A link created by page script with a relative address.
          if (/^\/(css|js|assets)\//.test(u.pathname)) return;
          abs = new URL(raw, TARGET).href;
        } else if (/^https?:$/i.test(u.protocol)) {
          abs = u.href;
        }
      } catch (err) {}
      if (!abs || !/^https?:/i.test(abs)) return;
      if (inFrame) {
        e.preventDefault();
        post({
          __nova: 'navigate',
          url: abs,
          newTab: !!(e.ctrlKey || e.metaKey || e.shiftKey || a.target === '_blank'),
        });
      }
    },
    true
  );

  // Panic key works inside proxied pages too.
  window.addEventListener(
    'keydown',
    function (e) {
      if (!cfg.panicKey || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key !== cfg.panicKey) return;
      e.preventDefault();
      try {
        window.top.location.href = cfg.panicUrl;
      } catch (err) {
        post({ __nova: 'panic', url: cfg.panicUrl });
      }
    },
    true
  );

  // Rewrite same-origin fetch/XHR calls so pages with simple API calls work.
  try {
    var origFetch = window.fetch;
    function rewrite(raw) {
      if (!raw || /^(data|blob|about):/i.test(raw)) return null;
      var u = new URL(raw, document.baseURI);
      if (ourOrigin(u)) {
        if (u.pathname === '/api/proxy') return null;
        if (/^\/(js|css|assets)\//.test(u.pathname) || u.pathname === '/nova-inject.js') return null;
        u = new URL(raw, TARGET);
      } else if (u.protocol !== 'http:' && u.protocol !== 'https:') {
        return null;
      }
      return location.origin + '/api/proxy?url=' + encodeURIComponent(u.href);
    }
    if (origFetch) {
      window.fetch = function (input, init) {
        try {
          if (typeof input === 'string') {
            var next = rewrite(input);
            if (next) input = next;
          } else if (input && typeof input.url === 'string' && window.Request) {
            var next2 = rewrite(input.url);
            if (next2) {
              var opts = init || {};
              if (!opts.method && input.method) opts.method = input.method;
              if (!opts.headers && input.headers) opts.headers = input.headers;
              if (!opts.body && input.body && input.method !== 'GET' && input.method !== 'HEAD') {
                try {
                  opts.body = input.clone().body;
                  opts.duplex = 'half';
                } catch (e2) {}
              }
              input = next2;
              init = opts;
            }
          }
        } catch (e) {}
        return origFetch.call(this, input, init);
      };
    }
    var XO = window.XMLHttpRequest;
    if (XO && XO.prototype) {
      var origOpen = XO.prototype.open;
      XO.prototype.open = function (method, url) {
        try {
          if (typeof url === 'string') {
            var next = rewrite(url);
            if (next) arguments[1] = next;
          }
        } catch (e) {}
        return origOpen.apply(this, arguments);
      };
    }
  } catch (e) {}
})();
