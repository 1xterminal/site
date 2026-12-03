# 1xterminal

personal portfolio. windows longhorn curtains + media center / xmb vibes.

live: https://site.jejevier1337.workers.dev/

![1xterminal portfolio](public/social-preview.png)

## built with

- react 19 + typescript + vite 8
- raw canvas 2d and web audio (no css framework, no animation libs)
- segoe media center fonts
- way too many hours tuning a blue gradient

## run locally

node 24+ (`.node-version`).

```bash
npm install
npm run dev
```

open `http://localhost:5173`.

## checks & deploy

- `npm run check:all` runs typecheck, tests, lint, build, payload budget, and playwright (uses local chrome)
- `npm run build` builds static files to `dist/`
- `wrangler.jsonc` serves `dist/` on cloudflare workers static assets

made with luv
