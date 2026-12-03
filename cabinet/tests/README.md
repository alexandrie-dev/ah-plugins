Run from the `cabinet` directory with Node.js 22 or newer and npm.

```sh
npm ci
npx playwright-core install chromium
npm test
npm run check:bundle
```

Set `CHROME_BIN` to an existing Chromium executable to use that browser. The tests open the built plugin and simulate the storage, secretary chat and preview services in a separate browser context for each scenario.
