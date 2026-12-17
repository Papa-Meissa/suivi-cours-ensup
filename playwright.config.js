// Minimal tests of the main paths of index.html, run against a fake Supabase (tests/fake-supabase.js).
// No network: the two CDN scripts are served locally, see tests/outils.js.
const { defineConfig } = require("@playwright/test");
module.exports = defineConfig({
  testDir: "tests",
  timeout: 20000,
  use: { trace: "off", acceptDownloads: true, timezoneId: "Africa/Dakar", locale: "fr-FR" },
});
