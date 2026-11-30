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

## 🧊 About

A web-based 3D viewer built with [Three.js](https://threejs.org). It runs in any modern browser — no install, no build step.

## ✨ Features

- **Apartment** — 70 m² two-room apartment cutaway with furniture; click a room to fly the camera there
- **Product** — lounge chair configurator with fabric colour swatches and hotspots
- **Upload model** — open your own `.glb` / `.gltf` (button or drag & drop), Draco compression supported
- Load a model by link: `?model=https://example.com/model.glb`
- Orbit / zoom / pan, auto-rotate, wireframe, light & dark theme, PNG screenshot, fullscreen
- Keyboard: `R` reset · `A` rotate · `W` wireframe · `B` theme · `S` screenshot · `F` fullscreen
- Works on mobile

## 🛠️ Run locally

```bash
git clone https://github.com/bandigital/3d-viewer.git
cd 3d-viewer
python -m http.server 8000   # then open http://localhost:8000
```

> ES modules need a local server — opening `index.html` directly from disk will not work.

## 📁 Structure

```
index.html   layout and UI
style.css    styles
main.js      scenes, camera, loaders and controls
```

## 📬 Contact

**BAN Digital** · Breaking All Norms
[bandigital.xyz](https://www.bandigital.xyz) · [bandigital1@gmail.com](mailto:bandigital1@gmail.com)
