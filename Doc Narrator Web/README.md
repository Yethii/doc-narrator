# Doc Narrator Web

Doc Narrator is an installable document reader with offline speech, local document search and optional question answering. The web project has its own repository. It does not require Xcode, Apple code signing, an App Store account or a cloud inference service.

## Start on the Mac

Double-click **Open Doc Narrator.command**. The local server serves the built application at [http://127.0.0.1:4185/](http://127.0.0.1:4185/). Keep this window open for first setup and model transfers. If the server is already running, the launcher opens the same address. The launcher needs Node.js, which is installed on the development Mac.

Play a sample to try sentence highlighting. Choose **Add document** for your own files. PDFs must include selectable text. You can switch between the original page and a reflowed reading view. Tap a sentence to play from there, use the bookmark button to save a note, and use **Ask** for passages, summaries and questions.

## Install on iPhone or iPad

1. Connect the Mac and phone to the same Tailscale network. Run **Install on iPhone.command** on the Mac. This starts [Tailscale Serve](https://tailscale.com/docs/reference/tailscale-cli/serve) on a temporary private HTTPS address using port 9443. Other devices allowed to reach this port on your private network can also access the static app and models while Serve is running. Your local library is outside the web server.
2. Open the printed HTTPS link in Safari on your phone. Use **Share → Add to Home Screen**, enable **Open as Web App**, and tap **Add**. [Apple's installation guide](https://support.apple.com/guide/iphone/open-as-web-app-iphea86e5236/ios) illustrates the controls.
3. Open **Doc Narrator from its new Home Screen icon** while connected. Under the menu, wait for **Offline ready**. Install the optional packs in **Offline models** inside the Home Screen app. Allow about 550 MB of free space for both packs and the offline app, plus additional room for processing, documents and recordings.
4. Open a document and test playback in Airplane Mode. Press Control-C in the phone installation window on the Mac when finished. The app can run offline until its website data is removed. Reconnect to the same address to reinstall, download another pack or update.

The Mac, the phone, Safari and the installed app can have separate storage. Install models and import files on each device where you want them. Keep original files and exported recordings. Clearing website data or browser storage eviction can remove the library.

An alternative installation uses the contents of the generated build folder on an HTTPS static host at the site root. Preserve JavaScript, WebAssembly and audio MIME types. The host must allow the large model files. No public hosting is needed.

## Updating an existing Home Screen app

Keep the existing icon. With Tailscale connected to the same Mac, open Doc Narrator while the Mac's private server is running. On older builds, leave the app open while it downloads the update, close Doc Narrator and any tabs for that address, then reopen it. **Settings → Check for updates → Update and reopen** does this from inside the new build. Updates keep the same library and installed models. Deleting the app or clearing its data can erase them.

## Reading PDFs

Dark appearance and continuous vertical scrolling are the defaults. This update migrates the old automatic Light setting to Dark. Pick an appearance under **Settings** to keep it across restarts. **Reading settings → PDF pages** switches between vertical scrolling and single pages. **Darken PDF pages** applies a color filter in dark mode. Turn it off for documents where original colors matter.

**Open reading view** switches to reflowed text. **Open original PDF** returns to the printed layout. Scrolling updates the page menu independently of narration. Tap the text to start playback there. Only nearby pages are rendered to limit memory use.

## Preparing audio on a Mac

1. Leave **Install on iPhone.command** running with Tailscale connected. Use the existing window if one is already serving the app. This launcher keeps the Mac awake while the server runs. Keep a laptop lid open.
2. In the reader, choose **Prepare audio** and a Mac voice. If prompted, enter the eight digits from the Mac window or double-click **Show Mac Code.command** on that Mac. Select **Prepare on Mac**. A phone voice pack is optional for this path.
3. Once the Mac accepts the job, you can switch apps or lock your phone. Reopen Doc Narrator while connected within an hour of completion to save the MP3. Wait for **Audio saved**. Press Play and then lock your screen. After saving, playback uses the device copy offline.

The phone sends extracted text and the voice choice to your own Mac through the same private HTTPS address, only when you choose Mac preparation. Native ONNX Runtime runs Kokoro with the installed model files. The Mac holds one job at a time in memory. It discards the result when the app confirms saving, after cancellation reaches the Mac, or after an hour. Closing the server ends the job. If the phone is disconnected during cancellation, the Mac may finish and wait for expiry. The Mac accepts up to 15,000 sentences and 450,000 characters per job, subject to a 2 MB request limit. Restrict Tailscale access to trusted devices and keep the code private. The code lasts for that server session.

To keep everything on the phone, install Kokoro, select an on-device voice and tap **Prepare audio** in the voice panel. Keep the app in front. Progress shows startup, sentence count, elapsed time and saving. If the local worker stops reporting for 90 seconds while the app is active, the interface reports the stall. Live speech still needs the browser to advance between sentences. Use the saved recording for screen-off listening.

## Send files from other apps

**Once on iPhone** — Start the updated app while connected to the Mac. If you still see the old library, close all Doc Narrator windows and reopen it. Choose **iPhone setup → Download iPhone shortcut**, open **Send to Doc Narrator.shortcut** in Files, then tap **Add Shortcut**. You can also AirDrop the signed file from the Mac's `public` folder. Only install shortcuts from a source you trust.

**Each time** — In Files, Mail or another app, choose **Share → View More** and scroll down to **Send to Doc Narrator** in the [actions list](https://support.apple.com/guide/shortcuts/launch-a-shortcut-from-another-app-apd163eb9f95/ios). [WebKit still tracks support for Web Share Target](https://bugs.webkit.org/show_bug.cgi?id=194593). Allow copying if asked. Notifications are optional. Open Doc Narrator from the Home Screen, select **Paste shared file**, then **Paste** when prompted. Wait for the document or library to appear. Sharing alone puts files on the phone's clipboard. Pasting saves the copy. Use the same Home Screen installation each time.

The shortcut archives the selection, encodes it and replaces the local clipboard. Other apps with paste access can receive that data until you copy something else. Avoid copying anything else between Share and Paste. For large or sensitive files, use **Share → Save to Files → On My iPhone**, then **Add document → Choose files**. The clipboard importer accepts up to 100 files totaling 32 MiB. Device memory and available browser storage also limit imports. Direct selection skips the archive limit. The app accepts arbitrary files, including scans, but only narrates documents with supported readable text. Shared links are not automatically fetched.

**Manage copies** — The library shows the size of each original file. Tap **…** to see its name and any separate saved recording size, **Save a copy** to export, or **Delete document → Confirm deletion** to remove the library copy and its associated data. Sizes exclude indexes, extracted text, cached app files and models. Deletion leaves external originals and clipboard contents alone.

Browsers that support installed web share targets can deliver selections directly through the service worker. The server rejects file shares that reach it directly. Only the optional Mac narration endpoint accepts text requests. The optional shortcut is already signed and bundled. Rebuilding the web app does not contact Apple. The generator in `scripts/shortcut.py` creates an unsigned workflow only.

## On-device audio and AI

- The four sample texts include narration generated with the local Kokoro engine. The **Device voice** option for other documents lists voices the browser identifies as local.
- **Kokoro 82M** uses about 94 MB for the English voice model and four voices. Select it in the audio panel for live synthesis or choose **Prepare audio**. Keep the app in front until the recording is saved. Long documents can take as long as the reading itself or longer depending on hardware.
- For screen-off listening, press **Play** on a saved recording before locking the phone. One MP3 plays through a media element with system media controls where supported. The browser can suspend live synthesis or interrupt playback. **Audio options → Save MP3** also lets you play the recording from Files. A physical lock-screen test is still needed. The sleep timer depends on browser timers.
- **Qwen3 0.6B** uses about 397 MB for an optional quantized model. It runs on the device through WebAssembly. Ask a follow-up, summarize a topic, inspect source passages, or open an answer as a new reading. Source selections are excerpts, not verified citations. Check generated answers, especially on long documents. Generation stops when you close the assistant. Without this pack, **Passages** ranks the original text locally.
- Once installed, reading, search, playback, importing local files and model inference require no internet connection. **Web link** requests a specified HTTPS article directly when connected. Some sites block cross-origin access. Use saved HTML or paste the article for offline import.
- Scanned PDFs require OCR beforehand. Layout extraction and highlight boxes are approximate, especially with columns, ligatures, unusual fonts and rotated pages. The web build omits the cloud-only voice and Apple-only model providers.

## Rebuild

Use Node 22.14 or a compatible newer release. From this folder run

```sh
npm ci
npm run models
npm run build
npm start
```

The model preparation script fetches pinned files from [Kokoro v1 ONNX](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX) and [Qwen3 GGUF](https://huggingface.co/unsloth/Qwen3-0.6B-GGUF), and checks their SHA-256 digests. Existing verified copies are reused. Model files and build output stay out of Git. The app serves all JavaScript, fonts, PDF resources, speech and language runtimes from the same origin. The service worker saves those resources for offline use. Downloaded model bytes are verified and stored in chunks in IndexedDB. Mac narration accepts extracted text. Original files stay in the browser.

For development use `npm run dev`. Test offline behavior against a production build. `npm run art` regenerates the illustrations and icons. `npm run bake` regenerates sample recordings in Chromium after the model files have been prepared.

```sh
npx playwright install chromium webkit
npm run check
npm test
```

To run against the local launcher, use `TEST_URL=http://127.0.0.1:4185 npm test`. The suite uses separate browser profiles, actual model files, and offline browser contexts. WebKit in a mobile viewport exercises the browser engine on the Mac. Device performance, Home Screen installation and physical lock behavior need device testing.
