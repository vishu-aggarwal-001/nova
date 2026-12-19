# NOVA — your unblocked universe

NOVA is a self-contained web app that combines a **proxy browser**, **tab disguise**, **panic controls**, **12 original games**, **live generated radio**, **developer tools** and **deep settings** in one place. It is a ground-up rebuild inspired by Fern, with no accounts and no external dependencies.

![NOVA home page](shots/home.png)

## Features

- **Proxy browser** — fetches pages on the server, rewrites links, forms, styles and scripts so they stay inside NOVA, keeps simple session cookies, and gives each tab its own history. A shareable proxy link (`/#/proxy?url=...`) opens any site straight away.
- **Tab disguise** — 15 presets (Google Docs, Classroom, GitHub, Wikipedia, …) plus a custom title and favicon. Changes apply the moment you pick one.
- **Panic controls** — a panic key (default `` ` ``) that works on every NOVA page and inside proxied pages, a configurable panic URL, an "Open in about:blank" button, an optional auto cover frame (first click or keypress opens a disguised `about:blank` tab and sends the old tab to your panic URL) and an optional leave confirmation.
- **Games** — 12 original mini games (arcade, puzzle and board). Best scores stay on your device.
- **Music** — NOVA Radio with four live generated stations plus a local audio library.
- **Tools** — hashes (SHA-1/256/384/512), UUID, Base64, URL encoding, colour converter, JSON formatter, password generator and text studio.
- **Settings** — themes, accent colour, background, widgets (clock, to-do, notes), search engine, proxy options, backup export/import and a full reset. All data is saved in your browser only.
- **Phone-friendly** — responsive layout with a bottom navigation bar on small screens.

## Requirements

- [Node.js](https://nodejs.org/) 18 or newer (tested on Node 24).
- No `npm install` step. NOVA uses only Node's built-in modules and has no dependencies.

## Run it

```bash
node server.js
```

Then open <http://localhost:3000>.

To use another port, set `PORT`:

```bash
PORT=8080 node server.js
```

You can also run `npm start`.

## Put it online

NOVA needs a Node.js host because of the proxy server. Any host that runs Node works (for example Render, Railway, Fly.io or a VPS). Set the start command to `node server.js` and let the host provide `PORT`.

Static-only hosts (GitHub Pages, Netlify static, Cloudflare Pages) are **not** enough: the proxy and `/api/proxy` need the Node server.

## How the proxy works

- The page is requested from `/api/proxy?url=<address>`.
- The server fetches the page, rewrites links, forms, assets and redirects to go back through the proxy, removes frame-blocking headers, and injects `nova-inject.js` to make links, titles and the panic key work inside NOVA tabs.
- A small in-memory cookie jar keeps simple sites signed in.
- Local and private network addresses are blocked, so the proxy cannot be used to reach your internal network.

### Limits

- NOVA's proxy is a fetch-and-rewrite proxy. It is **not** a full VPN or a remote browser.
- Sites that need heavy JavaScript, service workers or special browser APIs (for example Google, YouTube, Discord) may refuse to load or show a security challenge. Use the **Open direct** button in the proxy toolbar for those.
- Search engines with bot protection (Google, DuckDuckGo, Brave and others) often block proxied requests. **Bing** works through the proxy and is the default; you can change the engine in Settings → Home & search.
- By default, searches open in the proxy and shortcuts open directly. You can change both in Settings.

## Project layout

```
server.js          Node HTTP server: static files, /api/health, /api/proxy
nova-inject.js     Helper injected into proxied pages
index.html         App shell
favicon.svg        NOVA mark
css/
  base.css         Tokens, shell, controls, phone layout
  home.css         Home page and proxy browser styles
  views.css        Games, tools, music, settings styles
js/
  main.js          App shell, router, background effects
  store.js         Settings, defaults, cloak and search presets
  cloak.js         Tab disguise, panic key, auto cover frame, about:blank mode
  browser.js       Proxy browser: tabs, address bar, history, messaging
  home.js          Home search, shortcuts, widgets
  games-view.js    Games gallery and game overlay
  games-*.js       12 game implementations
  tools.js         8 tools
  music.js         NOVA Radio and local library
  settings*.js     Settings page and sections
  ui.js, game-utils.js  Icons, helpers
shots/             Screenshots used in this README
```

## Privacy

NOVA has no accounts, no analytics and no backend database. Settings, shortcuts, notes, scores and proxy tabs stay in your browser's local storage. Only pages you open through the proxy pass through the NOVA server.

## Credits and disclaimer

NOVA is an original rebuild inspired by Fern. Games, music, tools, icons and styles were written for NOVA. It is a general-purpose browsing tool; you are responsible for following the rules and laws that apply where you use it.

## License

MIT — see [LICENSE](LICENSE).
