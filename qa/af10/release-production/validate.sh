#!/usr/bin/env bash
set -euo pipefail
# Build-only preview on QA project. Never start an API or use a production database.
npm --prefix ../api ci
npm --prefix ../api run build
npm --prefix ../api test -- src/lib/publicRelease.test.ts
npm test -- src/App.test.tsx src/ReleaseAuthFlow.test.tsx src/ReleaseGoogleReview.test.tsx src/StartScreen.test.tsx src/lib/publicRelease.test.ts --maxWorkers=2
npm run build
# Do not serve the candidate to users from this test deployment.
rm -rf dist
mkdir -p dist
printf '%s\n' '<!doctype html><html><head><meta name="robots" content="noindex"></head><body>AF10 isolated build checks completed. Not an application deployment.</body></html>' > dist/index.html
