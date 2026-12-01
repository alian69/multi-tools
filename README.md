# Multi-tools

A free, open-source, local-first utility website for GitHub Pages.

## Deploy
1. Create `alian69/multi-tools` on GitHub.
2. Upload this project, keeping its folders.
3. Open repository Settings → Pages.
4. Choose deploy from branch `main`, folder `/ (root)`.
5. Your site will be published at https://alian69.github.io/multi-tools/.

## Run locally
Use any static server (or open `index.html`; PWA/service-worker features require HTTPS or localhost):
- Python: `python -m http.server 8000`
- Visit `http://localhost:8000`.

## Included
Calculator (safe arithmetic input), percentage, common unit conversions, word/character/line counts, text compare, JSON format/minify/validate, Base64, password generation, image resize/compress, case conversion, text cleanup, random numbers, date difference, average/min/max, color HEX/RGB, URL encoding, timestamp conversion, local notes and tasks, Pomodoro, Lorem Ipsum, file info; category search, favorites, pins, hide/show, recent, natural-language-ish search, local preferences, cache/offline shell.

## Privacy
No accounts, tracking, analytics or remote API calls. Tools process locally. Saved preferences and notes/tasks remain in browser storage. PWA caching depends on browser and connectivity. Offline functionality is not guaranteed for every feature/device.

## Contribute
Fork, test on mobile, and open a pull request. Register tools in `js/tools.js`, and their UI/logic in `js/app.js`.

## License
MIT. See LICENSE.
