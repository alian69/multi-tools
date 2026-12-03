# Multi-tools

A free, responsive, local-first utility website with 36 browser tools across seven categories. Built with plain HTML, CSS and JavaScript for a small runtime footprint and straightforward GitHub Pages hosting.

## Live website

https://alian69.github.io/multi-tools/

## Deploy with GitHub Pages

1. Open the repository **Settings → Pages**.
2. Under **Build and deployment**, choose **Deploy from a branch**.
3. Select branch `main` and folder `/ (root)`, then save.
4. Wait for GitHub Pages to publish the latest commit and open the URL above.

The site is designed to work from the repository subpath (`/multi-tools/`): local assets, manifest URLs and service-worker scope are relative to that path. Do not move `index.html` into another folder unless the Pages publishing folder is changed too.

## Run locally

Use a static server for full PWA/service-worker behavior:

```bash
python -m http.server 8000
```

Then open `http://localhost:8000/` from the folder containing `index.html`. Opening the file directly works for basic tools, but browsers do not enable service workers for `file://` pages.

## Included tools

**Math:** calculator, percentage calculator, average calculator, BMI calculator, tip & bill splitter.

**General:** unit converter, password generator, random number picker, QR code generator, decision wheel.

**Text:** word counter, text comparison, case converter, text cleaner, Lorem Ipsum generator, slug generator, duplicate-line remover.

**Developer:** JSON formatter, Base64, color converter, URL encoder, timestamp converter, hash generator, UUID generator, JWT decoder, regex tester.

**Image:** image resizer, image compressor, image converter, image filters and rotate.

**Productivity:** notes, to-do list, Pomodoro timer, stopwatch and laps.

**Files:** file information.

Features include category browsing, search suggestions, favorites, pinned tools, recently used tools, hide/restore, dark/light appearance, keyboard shortcut `/` or `Ctrl/⌘ + K`, responsive layout and an installable offline shell on supported browsers.

## Privacy and offline behavior

No account, analytics script, tracking pixel, remote font or external runtime library is required. Tool operations are performed in the browser. Preferences, notes and tasks may be stored in browser storage on the device. The service worker caches the core website shell after a successful online visit; offline availability depends on browser support and whether the cache completed successfully. The app does not promise that every browser feature is available offline.

## Performance

The interface avoids large frameworks and external dependencies. Motion is limited to small opacity/transform transitions, and users who enable reduced motion receive near-static transitions. Performance can still vary with device hardware, browser version, memory pressure and the size of files being processed.

## Contributing

Add tool metadata in `js/tools.js` and its rendering/behavior in `js/app.js`. Keep tools local-first, avoid unnecessary dependencies and test the page at both the repository URL path and on a local static server.

## License

MIT. See [LICENSE](./LICENSE).
