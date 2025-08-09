
# AVL Court Mapper

Birds‑eye, to‑scale visual mapper for AVL gear on a standard high school basketball court.
- Import manufacturer dimensions and auto‑size gear to scale.
- Drag/snap, pan/zoom, curved connections.
- Protocol aware health: OK/WARN/ERROR on ports + gear.
- Inline tests run in the browser console.

## Quick Start

```bash
npm i
npm run dev
```

Open http://localhost:5173.

## Build

```bash
npm run build
npm run preview
```

## Deploy

- **Vercel**: import this repo (Framework: Vite). No extra config.
- **Netlify**: build command `npm run build`, publish directory `dist`.
- **GitHub Pages**: `npm run build` then publish `dist/` with Pages.

## Project Structure

- `src/App.tsx` – main app, includes custom `MixerVerticalIcon` (three vertical faders).
- `src/styles.css` – lightweight glass/parquet UI styles.
- `src/main.tsx` – React bootstrap.
- `vite.config.ts`, `tsconfig.json` – tooling.

## Data Format

See the **Schema** tab in the app for a sample JSON structure. Import with the file picker; export with the *Export* button.

## License

MIT © 2025
