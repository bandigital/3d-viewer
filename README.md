<p align="center">
  <img src="https://raw.githubusercontent.com/bandigital/bandigital/main/assets/logo.svg" width="96" alt="BAN Digital logo">
</p>

<h1 align="center">3D Viewer</h1>
<p align="center">Interactive 3D model viewer for product visuals and real estate tours</p>

<p align="center">
  <img src="https://img.shields.io/badge/status-live-00cfff?style=flat-square&labelColor=0f1115" alt="Status">
  <a href="https://www.bandigital.xyz"><img src="https://img.shields.io/badge/by-BAN%20Digital-00cfff?style=flat-square&labelColor=0f1115" alt="BAN Digital"></a>
</p>

<p align="center"><b>Live demo:</b> <a href="https://bandigital.github.io/3d-viewer/">https://bandigital.github.io/3d-viewer/</a></p>
<p align="center"><b>Arch Studio:</b> <a href="https://bandigital.github.io/3d-viewer/arch-studio/">https://bandigital.github.io/3d-viewer/arch-studio/</a></p>
<p align="center"><b>Planner:</b> <a href="https://bandigital.github.io/3d-viewer/planner/">https://bandigital.github.io/3d-viewer/planner/</a></p>

## About

A web-based 3D viewer built with [Three.js](https://threejs.org). It runs in any modern browser with no install and no build step.

## Features

- **Apartment:** 70 m² two-room apartment cutaway with furniture; click a room to fly the camera there
- **Product:** lounge chair configurator with fabric colour swatches and hotspots
- **Upload model:** open your own `.glb` / `.gltf` (button or drag & drop), Draco compression supported
- **Floor-plan planner** (`/planner/`): a 3D house generated from a 2D floor plan: change wall, floor, kitchen and facade finishes, move furniture with collision checks (walls, kitchen, other furniture; doorways stay passable)
- **Arch Studio** (`/arch-studio/`): scrolling builds a house in six phases, from CAD drawings to landscaping; each phase is a design service. Drag to orbit the model
- Load a model by link: `?model=https://example.com/model.glb`
- Orbit / zoom / pan, auto-rotate, wireframe, light & dark theme, PNG screenshot, fullscreen
- Keyboard: `R` reset · `A` rotate · `W` wireframe · `B` theme · `S` screenshot · `F` fullscreen
- Works on mobile (older iPhones load the import map through es-module-shims)
- Compact mode for embedding in other pages: `?embed=1` (no side panel, fabric swatches float on the canvas)

## Run locally

```bash
git clone https://github.com/bandigital/3d-viewer.git
cd 3d-viewer
python -m http.server 8000   # then open http://localhost:8000
```

> ES modules need a local server. Opening `index.html` directly from disk will not work.

## Structure

```
index.html          layout and UI
style.css           styles
main.js             scenes, camera, loaders and controls
planner/index.html  floor-plan → 3D planner (self-contained: UI, plan data, generator, finishes, furniture, collisions)
planner/plans/      source floor-plan images (used for the plan overlay)
arch-studio/        scroll-built house (index.html is the single-file build; source/ has the Vite project)
```

## Planner: how a plan becomes 3D

Each plan in `PLANS` (inside `planner/index.html`) is the output of the recognition step: pixel
coordinates taken from the floor-plan image plus a scale (`s`, pixels per metre, from the dimension
lines) and the axis origin (`o`).

- `walls`: `[x1, y1, x2, y2, thickness_px, [[from, to, 'door' | 'win'], ...]]`
- `rooms`: `[name, x1, y1, x2, y2, floorFinish, wallFinish, area, 'wet' | 'tech']`
- `furn`: `[type, cx, cy, rotation°, width_m, depth_m]` (rotation 0 = facing down the plan)

Users can digitize their own plan in the browser: **«+ Новый план»** opens a 2D editor over an uploaded
image (scale from a known dimension → walls with snapping → doors and windows → rooms → «Построить 3D»).
Such plans are saved in the browser (`localStorage`) and can be edited or deleted later. Built-in plans can
be edited as a copy.

To ship a plan with the site, add an entry with the same shape to `PLANS`. Turn on «Сверка с исходным планом» to check the
model against the original image.

## Contact

**BAN Digital** · Breaking All Norms
[bandigital.xyz](https://www.bandigital.xyz) · [bandigital1@gmail.com](mailto:bandigital1@gmail.com)
