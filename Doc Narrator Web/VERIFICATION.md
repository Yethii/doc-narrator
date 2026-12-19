# Doc Narrator Web verification

## Local sharing release

The Mac launcher serves build `7f2e1e55bc7a1e86` on port 4185. Commands run in the web project included

```sh
python3 scripts/shortcut.py
plutil -lint '.private/Send to Doc Narrator.shortcut'
shortcuts sign --mode anyone --input "$d/source/Send to Doc Narrator.shortcut" --output "$d/Send to Doc Narrator.shortcut"
npm run check
node_modules/.bin/vite build --outDir .release
node scripts/offline.mjs .release
mv dist .private/link-build && mv .release dist
curl -fsS 'http://127.0.0.1:4185/Send%20to%20Doc%20Narrator.shortcut' | cmp - 'public/Send to Doc Narrator.shortcut'
TEST_URL=http://127.0.0.1:4185 npm test -- --reporter=line --output=/tmp/doc-share-release
```

Signing directly to the external volume failed to save the file. The successful sign used a temporary local directory (`d=/tmp/dn-sign.jCw5IQ`) containing a copy of the unsigned shortcut under `source/`. The signed result was copied into `public/`. The served installer matched it byte for byte.

Type check, production build, service worker creation and the binary comparison passed. Playwright reported **12 passed (1.4m)** against this build. The first development run had a test selector matching an unrelated button behind a dialog and a failed WebKit offline download. The final tests scoped that check to the dialog and exercised the new offline Blob download.

Both engines downloaded the exact signed installer offline, imported a selection of a PDF and a 719 KB binary, reloaded offline, displayed sizes, exported both originals with matching names and bytes, read the PDF, confirmed deletion and checked that no originals remained. Chromium used the Clipboard API. WebKit received a synthetic paste event. The tests also selected a binary through the picker and sent a multipart form through the offline share service worker. This tested the browser receiver. Registration with an Android launcher was not tested. Both engines also passed the previous eight checks, including actual local speech and Qwen generation.

### Simulator on iOS 26.4

The simulator opened the signed installer and displayed “Appears in Share Sheet.” A temporary XCUITest harness installed it there. After opening a generated PDF in Preview, the test tapped Share, View More, and [Send to Doc Narrator](docs/iphone-share-sheet.png). Allow Once put a ZIP containing the exact 901-byte Coast.pdf on the simulator clipboard. I compared its extracted bytes with the source. The simulator also produced the expected text attachment from a Shortcuts URL. The commands included

```sh
xcrun simctl bootstatus 62ADEB08-D716-4CAB-8856-682AA0FBB594 -b
xcrun simctl openurl 62ADEB08-D716-4CAB-8856-682AA0FBB594 "file:///tmp/dn-sign.jCw5IQ/Send%20to%20Doc%20Narrator.shortcut"
xcrun simctl openurl 62ADEB08-D716-4CAB-8856-682AA0FBB594 "file:///tmp/dn-sign.jCw5IQ/Coast.pdf"
cd /tmp/dn-sign.jCw5IQ
xcodebuild test -project Check.xcodeproj -scheme ShareCheck -destination 'id=62ADEB08-D716-4CAB-8856-682AA0FBB594' -derivedDataPath build -parallel-testing-enabled NO
xcrun simctl pbpaste 62ADEB08-D716-4CAB-8856-682AA0FBB594
```

The full PDF handoff passed in simulator Safari. After Preview's **Share → View More → Send to Doc Narrator** and the permission prompts, Safari opened the local production app. XCUITest tapped **Paste shared file**. Its event delivery stalled at the system Paste menu, so I used a temporary checksum-verified AXe v2.3.0 CLI to tap **Paste**. The [PDF reader](docs/iphone-shared-pdf.png) displayed the correct highlighted sentence from Coast.pdf. The [options dialog](docs/iphone-saved-copy.png) displayed 901 B. Tapping Delete document and Confirm deletion returned the library to four samples. The source fixture was still present. Commands used for these taps and observations included

```sh
./ui/axe tap -x 111 -y 331 --udid 62ADEB08-D716-4CAB-8856-682AA0FBB594
./ui/axe tap -x 374 -y 91 --udid 62ADEB08-D716-4CAB-8856-682AA0FBB594
./ui/axe tap -x 146 -y 669 --udid 62ADEB08-D716-4CAB-8856-682AA0FBB594
./ui/axe tap -x 200 -y 537 --udid 62ADEB08-D716-4CAB-8856-682AA0FBB594
xcrun simctl io 62ADEB08-D716-4CAB-8856-682AA0FBB594 screenshot /tmp/dn-shortcut.png
xcrun simctl shutdown 62ADEB08-D716-4CAB-8856-682AA0FBB594
```

The simulator used an exported installer file and Safari on localhost. The app download was checked in desktop browser engines. A download from an installed iPhone web app, very large selections, upgrading an older library with existing recordings, and every individual file format have not been tested.

Early simulator attempts hit duplicate install buttons, a stale service worker, a timeout opening a download URL and a system paste prompt. Closing the existing Safari session and reopening it loaded the updated app. Physical iPhone setup, Home Screen clipboard permissions and locked playback remain unverified.

## Prior baseline

The earlier production app served from the Mac on port 4185 had offline version `4924edc547ba15f0`. The build ran from the web project directory. The original iOS checkout was left alone.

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
