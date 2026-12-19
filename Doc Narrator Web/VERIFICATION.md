# Doc Narrator Web verification

The production app served from the Mac on port 4185 has offline version `4924edc547ba15f0`. The build ran from the web project directory. The original iOS checkout was left alone.

## Build and launch

```sh
node scripts/models.mjs
node scripts/bake.mjs
npm run check
node_modules/.bin/vite build --outDir .release
node scripts/offline.mjs .release
```

The six pinned files passed their digest checks. The browser generated four sample recordings and sentence cues. The final type check, bundling and offline manifest creation passed. The staged build was moved to the local server's build directory. The following command served the app.

```sh
node scripts/serve.mjs
```

## Browser checks

```sh
TEST_URL=http://127.0.0.1:4185 npm test -- --reporter=line --output=/tmp/doc-final-tests
```

Final result from Playwright was `8 passed (1.3m)`. Chromium and WebKit each passed four tests covering playback and bookmarks, PDF and Markdown import, saved HTML and preferences, and model installation with live narration and saved MP3 playback. Both engines answered “The boat was green.” and “It carried three apples.” before summarizing the source. The tests also reopened saved history and created a separate reading from the summary.

The suite opens a clean profile per test. It waits for offline setup, disconnects via the browser context, reloads and interacts through the UI. The model test installs both packs before disconnecting. It uses real inference with a two-sentence document. The WebKit project uses a 390 by 844 touch viewport on the Mac.

Earlier runs caught a fractional-seek rounding error, a reload before bookmark persistence, and WebKit refusing to store imported Blob data. The app now tolerates millisecond seek rounding, waits for the bookmark transaction, and stores file bytes as arrays. Model downloads use 4 MiB chunks. Playwright excludes macOS sidecar files on the external drive.

## Phone checks

```sh
bash -n 'Install on iPhone.command'
bash -n 'Open Doc Narrator.command'
xcrun devicectl list devices
xcrun simctl bootstatus 62ADEB08-D716-4CAB-8856-682AA0FBB594 -b
xcrun simctl openurl 62ADEB08-D716-4CAB-8856-682AA0FBB594 http://127.0.0.1:4185/
xcrun simctl io 62ADEB08-D716-4CAB-8856-682AA0FBB594 screenshot /tmp/dn-final.png
xcrun simctl shutdown 62ADEB08-D716-4CAB-8856-682AA0FBB594
```

Both shell syntax checks passed. The library rendered in Safari on the iPhone 17 Pro simulator. Physical phones were unavailable. Tailscale sharing was left off for this app. The launchers were not run through Finder. Private HTTPS installation, physical iPhone inference, long-document performance, lock-screen actions, system voices, browser timer suspension and importing an external site have not been tested live on this build.

For the remaining device test, install the app and packs from the Home Screen, enable Airplane Mode, import a local PDF, prepare its audio, start playback and lock the phone. After several sentences, try pause and resume, then unlock and compare the highlighted sentence with what is playing. Export the MP3 to Files if Safari suspends playback.
