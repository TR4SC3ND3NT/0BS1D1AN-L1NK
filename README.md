# OBSIDIAN LINK

Professional frontend-only OSINT link analysis workspace for building, exploring, and managing relationship graphs.

## Live Demo
- GitHub Pages: **https://tr4sc3nd3nt.github.io/0BS1D1AN-L1NK/**
- Repository: **https://github.com/TR4SC3ND3NT/0BS1D1AN-L1NK**

## Overview
OBSIDIAN LINK is an investigative graph interface inspired by modern intelligence tooling.
It is designed for local-first usage with no backend services, no database, and no API dependency.

The application includes:
- Interactive graph canvas (zoom, pan, multi-select)
- Entity nodes (`Person`, `IP`, `Email`, `Domain`, `Phone`)
- Relationship edges with editable metadata
- Group/cluster containers with collapse/expand behavior
- Command palette (`Ctrl+K`)
- Search, context menus, node inspector, import/export JSON
- Undo/redo history
- LocalStorage persistence
- Theme support (`Obsidian` / `Ivory`)

## Tech Stack
- **React 18**
- **Vite 5**
- **Tailwind CSS 3**
- **React Flow 11**
- **Lucide React**
- **gh-pages** (classic GitHub Pages deployment)

## Local Development
### Prerequisites
- Node.js 18+
- npm 9+

### Run locally
```bash
git clone https://github.com/TR4SC3ND3NT/0BS1D1AN-L1NK.git
cd 0BS1D1AN-L1NK
npm ci
npm run dev
```

Then open:
- `http://localhost:5173`

## Build & Preview
```bash
npm run build
npm run preview
```

## Deployment (GitHub Pages, classic)
This project uses `gh-pages` branch deployment.

```bash
npm run deploy
```

### Current deployment config
- `vite.config.js`:
  - `base: '/0BS1D1AN-L1NK/'`
- `package.json` scripts:
  - `predeploy`: `npm run build`
  - `deploy`: `gh-pages -d dist -b gh-pages`

### GitHub repository settings
In GitHub:
1. Go to **Settings → Pages**
2. Set **Source** to **Deploy from a branch**
3. Select branch **gh-pages** and folder **/(root)**
4. Save and wait for publish

## Available Scripts
- `npm run dev` — start development server
- `npm run build` — production build
- `npm run preview` — preview production build locally
- `npm run deploy` — publish `dist` to `gh-pages`

## License
This project is licensed under the **MIT License**.

See [`LICENSE`](./LICENSE) for full text.
