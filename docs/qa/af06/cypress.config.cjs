const { defineConfig } = require('cypress');
if (process.env.AF06_DISPOSABLE !== 'YES_SYNTHETIC_ONLY') throw new Error('Local synthetic preflight only');
module.exports = defineConfig({
  video: false, screenshotOnRunFailure: false, retries: 0,
  defaultCommandTimeout: 10000, viewportWidth: 390, viewportHeight: 844,
  e2e: {baseUrl:'http://127.0.0.1:18706', supportFile:false, specPattern:'cypress/e2e/probe.cy.js'}
});
