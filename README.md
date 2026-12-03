# Multi-tools

A free, responsive, local-first collection of **122 browser tools** for images, text, calculations, developer workflows, files and productivity. Built with plain HTML, CSS and JavaScript for a small runtime footprint and straightforward GitHub Pages hosting.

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

The catalogue contains **122 tools** across seven categories:

- **Math:** calculators for expressions, percentages, averages, fractions, ratios, interest, loans, discounts, geometry, number bases, primes and more.
- **General:** unit, speed, storage and time converters; date, age and workday calculators; random numbers, QR codes and decision tools.
- **Text:** BhasaBot Bangla ⇄ English translation and typo/grammar assistance, text analysis, cleanup, extraction, encoding, formatting and conversion utilities.
- **Developer:** JSON/JWT/regex tools, encoders, formatters, colour utilities, UUID tools, browser checks and CSS helpers.
- **Image:** exact-resolution resizing, 192×192 and 512×512 PWA icon exports, favicons, compression, conversion, filters, watermarks, image inspection and colour palettes.
- **Productivity:** notes, to-do list, Pomodoro timer, stopwatch and countdown.
- **Files:** file metadata, size conversion, MIME lookup and SHA-256 file checksums.

Search is available in the sticky header. It matches tool names, descriptions, keywords and common typo variants, with related-task synonyms and Bangla/English terms. Suggestions are randomly selected from a rotating pool whenever the home library is rendered.

## Privacy and offline behavior

Most tools process inputs in the browser and do not upload files or text to a Multi-tools server. Preferences, notes and tasks may be stored in browser storage on the device. BhasaBot is the exception for live features: it can contact Google Translate, MyMemory and LanguageTool; its built-in dictionary and rule-based fallback are available offline. The service worker caches the core website shell after a successful online visit; offline availability depends on browser support and whether the cache completed successfully. The app does not promise that every browser feature is available offline.

## Performance

The interface avoids large frameworks and external dependencies. Motion is limited to small opacity/transform transitions, and users who enable reduced motion receive near-static transitions. Performance can still vary with device hardware, browser version, memory pressure and the size of files being processed.

## Contributing

Add tool metadata in `js/tools.js` and its rendering/behavior in `js/app.js`. Keep tools local-first, avoid unnecessary dependencies and test the page at both the repository URL path and on a local static server.

## License

MIT. See [LICENSE](./LICENSE).
