Run from the `cabinet` directory with Node.js 22 or newer and npm.

```sh
npm ci
npx playwright-core install chromium
npm test
```

Set `CHROME_BIN` to an existing Chromium executable to use that browser. The tests open the built plugin and simulate the storage, secretary chat and preview services in a separate browser context for each scenario.

After changing the plugin source, run `npm run build` and commit the regenerated bundle and manifest. `npm test` checks that the packaged files match the source before opening them in Chromium.
