# Powerpuff Dreamland

A code-generated Canvas animation featuring Bubbles, Blossom, and Buttercup.

## How it works

- `index.html` contains the page structure and accessible controls.
- `style.css` contains the page styling.
- `script.js` draws the characters and scene with Canvas 2D, creates the particle artwork, and runs the animation with JavaScript.

The characters are drawn from vector paths in code. Those paths are rasterized on off-screen canvases, sampled into small colored particles, and then revealed and animated.

## Run locally

This is a static project; no React or build step is required.

1. Open this folder in VS Code.
2. Start `index.html` with the Live Server extension, or serve this folder with any local static web server.
3. Open the local address shown by the server.

You can also open `index.html` directly in a modern browser, although a local server is recommended.

## Notes

- The original animation logic and visual styling have been kept intact.
- The former duplicate/unused React, Vite, and modular animation files were removed so there is one clear source of truth.
- The `prefers-reduced-motion` setting remains supported.
