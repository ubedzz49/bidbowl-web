# bidbowl-web

The Bid & Bowl client: website (installable PWA), CrazyGames build and Android app from one code base.
React 18, TypeScript, Vite 6, Tailwind 4, Three.js, Capacitor 7.

This is a work of fiction with no relation to any real player, team or league.

## Run

The engine must sit next to this folder (`../engine`) and be built.

```
(cd ../engine && npm install)
npm install
npm run dev          # http://localhost:5201
```

Solo and same-device play need no server. Online, Friends and Ranks need the gateway:

```
VITE_API_BASE=/api npm run dev      # /api is proxied to http://127.0.0.1:8095
```

In development `?shell=app` or `?shell=portal` shows the other layouts.

## Build

| command | output | notes |
|---|---|---|
| `npm run build` | `dist/` | website, typechecks first, service worker |
| `npm run build:crazygames` | `dist-crazygames/` | relative paths, SDK v3, no service worker |
| `npm run build:app` | `dist-app/` | then `npx cap sync android` |

`npm test`, `npm run typecheck`, `npm run size` (first load under 250 KB gzip, build under 6 MB).

| variable | meaning |
|---|---|
| `VITE_API_BASE` | gateway address. Unset means offline only. Portal and app builds need a full `https://` address |
| `VITE_PUBLIC_URL` | website address used in invite links from the Android app |

Container: `../local-dev/web/Dockerfile` (Caddy, port 8080), built by `docker compose` in bidbowl-local-dev.

The Android APK is built by `.github/workflows/android.yml` (JDK 21) and uploaded as an artifact.

## Layout

| folder | holds |
|---|---|
| `src/session` | `GameSession` with two strategies: `LocalSession` (engine in the tab, pausable clock, autosave) and `OnlineSession` (WebSocket) |
| `src/platform` | `PlatformAdapter` for web, CrazyGames and Android, picked at build time |
| `src/api` | gateway client and guest or portal login |
| `src/app`, `src/screens` | shell, state routing and menus |
| `src/game`, `src/tutorial` | in-game screens |
| `src/scene`, `src/audio` | 3D match scene and synthesised sound |
| `src/ui`, `src/styles` | shared primitives and design tokens |
