# Rebuild notes

This package is a full visual and structural rebuild of the existing Multi-tools project. The 36 registered tools and their existing client-side implementations have been retained.

## Fixed

- Moved every script back inside the HTML document and corrected the document structure.
- Reworked the service worker to use a versioned, project-scoped cache, delete previous `multi-tools-*` caches, refresh navigation requests, and avoid intercepting cross-origin requests.
- Added the missing PNG PWA icon sizes and updated the manifest metadata and install icons.
- Added defensive validation for saved browser preferences so malformed local state does not break the dashboard.
- Improved navigation state, keyboard access, empty states, and responsive behavior.

## Rebuilt

- New landing page, search area, category filters and tool cards.
- New feature and quick-start sections explaining local-first use and the browser workflow.
- Dark and light appearance preferences.
- Subtle interface transitions with reduced-motion support.
- Updated mobile and desktop layouts, metadata, and project documentation.

## Verification performed

- JavaScript syntax checks passed for `app.js`, `tools.js` and `sw.js`.
- All 36 tool workspaces opened in a browser test without uncaught JavaScript errors.
- Calculator, percentage quick-search, JSON formatting, favorites, pinning, hiding/restoring and theme switching were tested.
- Mobile and desktop test viewports had no horizontal overflow.
- Service-worker behavior was tested for precaching, obsolete cache deletion, cache refresh and cross-origin request exclusion.

The live GitHub Pages settings are repository configuration, not source files. This ZIP does not change your GitHub repository or publish the site by itself.
