Run from the `cabinet` directory with Node.js 22 or newer and npm.

```sh
npm ci
npx playwright-core install chromium
npm test
```

Set `CHROME_BIN` to an existing Chromium executable to use that browser. The tests open the built plugin and simulate the storage, secretary chat and preview services in a separate browser context for each scenario.

The report tests verify full-page preview bounds and archive navigation, draft preview and cancellation, saving to the same report while keeping its Home assignment, and storage conflict recovery. A test iframe checks the rendered visibility and palette of the HTML sent to `reportPreview`. Use Atelier Desktop to verify the host's native report view.

After changing the plugin source, run `npm run build` and commit the regenerated `dist/ui.js` and `hoh-package.json`. `npm test` checks the TypeScript source and verifies the bundle and its SHA-256 digest before opening the plugin in Chromium.

For a Marketplace update, pin the reviewed package commit in the Cabinet entry in [`marketplace.json`](../../marketplace.json). The catalog records the package digest separately from the bundle digest in `hoh-package.json`. Keep the replaced catalog digest and existing supported update digests in `previousDigests` so earlier installations can update. Cabinet 0.0.6 uses the same permissions as 0.0.5.
