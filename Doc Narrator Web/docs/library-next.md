# Library

The Library keeps the selected appearance, including true black on a fresh install. Its cover art is drawn locally from the document ID. Renaming or reordering a document leaves its illustration intact. The reader, document menu and mini player still use their existing artwork.

## Finding a document

- The wide player shows the current selection first, even when paused. Otherwise it offers the most recently opened unfinished document, falling back to the most recent readable item. Open the title or book icon to read without starting playback.
- **Unfinished** includes readable documents that have not been completed, including ones you have yet to start. Copies without readable text are excluded.
- **Downloaded** uses the same saved recording list as **Saved audio**. It includes the four bundled samples and documents with prepared audio. Importing a source file alone does not qualify.
- **Format** lists formats present in the library. Choose **All formats** to keep the other filters.
- Combine filters with search. **All** clears filters and keeps the search text. Clear the search separately with the × button. The wide player steps aside while searching or filtering.
- Sort order and list/grid preferences persist. The search and filters reset when you leave the section or reload.

## Local browser checks

From the combined web project with dependencies and Playwright browsers installed, run the following commands. The build skips the publishing hook.

```sh
npm --ignore-scripts run build
node_modules/.bin/vite preview --host 127.0.0.1 --port 4214 --strictPort
```

In another terminal in the same directory, run the browser tests.

```sh
TEST_URL=http://127.0.0.1:4214 node_modules/.bin/playwright test tests/library-next.spec.ts tests/base.spec.ts
```

The Library tests use fresh Chromium and mobile WebKit profiles, bundled MP3s and synthetic imports. They exercise offline playback, resume after reload, combined filters, copy-only files, layout persistence, favorites, appearance changes and narrow screens. Optional voice and language models are unnecessary.
