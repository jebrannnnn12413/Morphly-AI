# Browser demo

[Launch Morphly AI](https://jebrannnnn12413.github.io/Morphly-AI/)

The GitHub Pages build uses the same dashboard, studios and styling as the full app. It runs without a server account or API key. Files and activity stay in browser memory until the page reloads. **Try sample** opens a synthetic campus energy report with a question about June production.

## Build the demo

Run the following from the repository root with Node.js 24 and npm.

```sh
node demo/build.mjs
```

The builder copies shared frontend files to an ignored working folder and applies the modules in `demo/overrides`. The local adapter in `lib/local.ts` handles file processing and source search. Browser-only dependencies are installed from the separate lockfile. The build writes static assets to `demo/.build/out` with the project path `/Morphly-AI`. For a root deployment set `DEMO_BASE_PATH` to an empty string before building.

GitHub Pages serves the root of the `gh-pages` branch. To publish a new version, build the demo and commit the contents of the output folder, including `.nojekyll`, to that branch. Keep the source code on `main`.

## What runs where

The demo can edit PDF pages, convert documents, compare image exports and locate source passages. Its document tools use local rules and extracts. The demo has no backend connection. The [full application](../DEPLOYMENT.md) provides accounts, persistent jobs, OCR and optional language model integrations.
