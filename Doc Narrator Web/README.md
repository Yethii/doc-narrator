# Doc Narrator Web

**Release candidate 1.1 · testing required.** Long Mac recordings save progress on the receiving device. This bundle combines the library redesign, navigation, listening mode, EPUB, pronunciations and timed exports. The working fallback is tagged `fallback-web-d4ec4e75`. See [trial notes](docs/trial.md).

Doc Narrator is an installable document reader with offline speech, local document search and optional question answering. The web project lives alongside the native app in this repository. It does not require Xcode, Apple code signing, an App Store account or a cloud inference service.

## Start on the Mac

Double-click **Open Doc Narrator.command**. The local server serves the built application at [http://127.0.0.1:4185/](http://127.0.0.1:4185/). Keep this window open for first setup and model transfers. If the server is already running, the launcher opens the same address. The launcher needs Node.js, which is installed on the development Mac.

Play a sample to try sentence highlighting. Choose **Add document** for your own files. PDFs must include selectable text. You can switch between the original page and a reflowed reading view. Tap a sentence to play from there, use the bookmark button to save a note, and use **Ask** for passages, summaries and questions.

## Install on iPhone or iPad

1. Connect the Mac and phone to the same Tailscale network. If automatic hosting is installed, **Install on iPhone.command** shows the address and directions for first-time pairing. Otherwise it starts [Tailscale Serve](https://tailscale.com/docs/reference/tailscale-cli/serve) on a temporary private HTTPS address using port 9443. Other devices allowed to reach this port on your private network can also access the static app and models while Serve is running. Your local library is outside the web server.
2. Open the printed HTTPS link in Safari on your phone. Use **Share → Add to Home Screen**, enable **Open as Web App**, and tap **Add**. [Apple's installation guide](https://support.apple.com/guide/iphone/open-as-web-app-iphea86e5236/ios) illustrates the controls.
3. Open **Doc Narrator from its new Home Screen icon** while connected. Under the menu, wait for **Offline ready**. Install the optional packs in **Offline models** inside the Home Screen app. Allow about 550 MB of free space for both packs and the offline app, plus additional room for processing, documents and recordings.
4. Open a document and test playback in Airplane Mode. For a temporary session only, press Control-C in the phone installation window when finished. The app can run offline until its website data is removed. Reconnect to the same address to reinstall, download another pack or update.

The Mac, the phone, Safari and the installed app can have separate storage. Install models and import files on each device where you want them. Keep original files and exported recordings. Clearing website data or browser storage eviction can remove the library.

An alternative installation uses the contents of the generated build folder on an HTTPS static host at the site root. Preserve JavaScript, WebAssembly and audio MIME types. The host must allow the large model files. No public hosting is needed.

## Updating an existing Home Screen app

Keep the existing icon. Do not clear website data. Connect Tailscale and make sure the Mac is awake and signed in. If the library still has the old green interface, swipe Doc Narrator away in the app switcher. Launch it from the same icon, leave it open for the download, swipe it away again and reopen. The first launch of that old version can still show its cache. A Safari tab and an installed app can have separate libraries. The icon itself can stay green on iOS.

If **Update and reopen** is greyed out on build `b0629c33` or `6ba9fac3`, connect to your Mac over Tailscale. Swipe the app away in the app switcher, reopen it from the existing icon and wait a few seconds. If necessary, swipe it away and reopen once more. Choose **Update and reopen** on the startup screen. **Later** keeps the old build. Do not remove the icon or clear storage.

After this migration the app checks on launch, on return, on reconnect and every five minutes while open. Approve **Update and reopen** on the phone or choose **Later**. You can approve during playback or preparation. Reopening interrupts playback. The app resumes a saved phone draft or reconnects to a pending Mac job. **Settings** shows the build identifier and the update control at the top. The app downloads only changed resources over the network, verifies the new files and switches its offline cache after the whole update is ready. The Mac does not need an open window.

### Automatic hosting on this Mac

The per-user login item `local.docnarrator.private` serves a copy from `~/Library/Application Support/Doc Narrator Web` at loopback port 4186. It starts Tailscale Serve on the existing private HTTPS port 9443 while signed in and connected. Anyone permitted to reach this port on your tailnet can get the app, signed installer and public models. Pairing is required for Mac narration. The app only keeps the Mac awake during a recording. This is independent of the desktop-only launcher on port 4185.

`/usr/bin/python3 scripts/background.py enable` installs or refreshes the login item from a production build. Run it from the web project with Node, Tailscale and the Apple developer tools installed. Future `npm run build` runs publish an updated app to that directory when enabled. To restart the service after changing host code, run enable again once recording jobs are done. To disable hosting, open **Disable automatic hosting.command**. This retains the cached build and device libraries.

## Reading EPUB books

Choose **Add document** and select an unprotected `.epub`, or paste a book from **Send to Doc Narrator**. Import works offline. The reader follows the book’s spine, skips navigation and non-linear supplements, and reflows text without loading linked sites, images, scripts or styles. Use the chapter menu to jump between headings. When a chapter has no heading, the reader can use its table of contents entry or page title. Install Kokoro under **Offline models** for offline speech.

**Document options → Save a copy** exports the original bytes. The library also checks older EPUB copies for readable text on launch. Protected, image-only, damaged or unsupported books stay as copies. The reader supports UTF-8 EPUB 2 and 3 text, up to 64 MiB per archive, 4,096 entries, 1,024 reading-order documents, 4 MiB per chapter, 16 MiB of extracted files in total and 50,000 sentences.

## Find a passage offline

Tap the magnifying glass in the reader or press **⌘F** or **Ctrl+F**. With the search field empty, choose a heading, a PDF page with readable text, or a sentence from an unstructured document. Type a word or phrase to see matching sentences and their locations. Search is case-insensitive and stays on this device.

Tap a result or press **Enter** for the first match. Use the arrows to cycle through matches. **Back to** returns to the sentence where you started exploring, including the saved audio position if the recording is unchanged. Jumps preserve play or pause. Close the navigation strip to keep your new place. The return point and query last only while this reader is open.

## Listening mode

Open a document and choose **Listen** (the headphones icon on smaller screens). The current sentence appears above a preview of the next one. Use the down arrow at the top or press **Escape** to return to the same reader. Switching views leaves playback and your reading theme intact.

Use the previous and next buttons to move by sentence. For saved recordings, drag the timeline to seek, use its arrow keys for tenths of a second, or jump back and forward ten seconds. Live speech uses sentence positions. The speed control is shared with the reader. Turn on Reduce Motion in your device settings to disable the sentence and waveform animations.

## Reading Word documents

Choose **Add document** and select a `.docx`, or use **Send to Doc Narrator** and paste the shared file. On first launch after updating, the library checks existing Word copies for readable text and upgrades them in place. **Document options → Save a copy** exports the original file.

The reader extracts body paragraphs, headings, list items and table rows locally. It reflows text and skips page layout, pictures, headers, footers and comments. It does not follow links or load external templates. **Play** uses the selected audio source. Install Kokoro under **Offline models** for offline live speech and **Prepare audio**. Choosing **Process on Mac** sends the narration text to your paired Mac and saves the completed recording on this device.

Older `.doc` files need conversion to `.docx`. Password-protected, damaged and image-only documents remain available as copies. For large files the reader limits extraction to 64 MiB per file and 12 MiB for the main Word XML. Split oversized documents into smaller files before importing.

## Reading PDFs

Pure black (**Dark**) and continuous vertical scrolling are the defaults. **Settings → Appearance** also offers Graphite, Midnight, Ember, Plum, Light, Sepia and Auto. Your selection stays on this device. **Reading settings → PDF pages** switches between vertical scrolling and single pages. **Darken PDF pages** applies a color filter in dark mode. Turn it off for documents where original colors matter.

**Open reading view** switches to reflowed text. **Open original PDF** returns to the printed layout. Scroll, use the page arrows or pick a page to browse while narration continues. The view stays where you browse across sentence changes. Tap **Locate** (the crosshair beside the page controls on smaller screens) to return to the current sentence and resume following without seeking or changing play/pause state. Tap a sentence to start playback there. Only nearby pages are rendered to limit memory use.

## Preparing audio on a Mac

1. In the installed app on your phone, select **Process on Mac** under Play. Look for **Kokoro 82M · BF16 on your Mac**. The host uses your read-only MLX snapshot and offers Heart, Michael, Emma and George. You do not need to install a phone voice pack for this.
2. **First use only** — Double-click **Show Mac Code.command** on your Mac. Use the first eight-digit code for the phone. A second code, if shown, belongs to the separate desktop browser on port 4185. Enter the phone code within five minutes and tap **Prepare on Mac**. To pair independently, open **Settings → Process on Mac**, enter the code and tap **Pair with Mac**. This works from the library or reading settings, including during phone preparation. Opening the command again replaces unused codes.
3. For later recordings, select a voice and choose **Prepare on Mac**, **Create with Mac** or **Switch to Mac**. Switching from phone preparation starts a new recording on your Mac. Leave the Mac awake, signed in and connected. Once **Mac started** appears, you can lock the screen or switch apps. The Mac keeps generating. The device collects sections while the app is active. Return to the same app within **24 hours of completion or failure** to collect remaining sections. After **Audio saved**, press Play. The saved MP3 plays offline.

4. **Live** describes the current playback source. Tap the voice control to check saved recordings. The progress ring switches to an ellipsis when synthesis ends and saving is still pending. Tap the ring for the transfer stage. Wait for **Audio saved on this device**. If all sections downloaded but the library write failed, tap **Finish saving on this device** in the voice panel, even offline.
5. For an interrupted book, open **Process on Mac** on the same device. **Unfinished Mac audio** shows the saved sentence count and size. Choose **Resume on Mac** to synthesize only the remainder. Keep the same voice, paper mode and pronunciation rules. Cancel stops processing and keeps confirmed sections. **Discard unfinished audio** removes them after confirmation. Deleting the document also deletes its draft. Drafts become playable as one MP3 when complete.

Pairing survives Mac service restarts. Safari, a Home Screen installation, and another browser profile can each need their own pairing. **Unpair** revokes this installation's credential. Clearing site data removes the local credential and library. Pairing again is necessary if the private origin changes. Tailscale controls network access. Pairing separately authorizes this browser to start a job, check it, fetch its result and cancel it. Anyone with access to the unlocked paired browser can use that permission.

### Mac privacy and limits

For phone jobs, the phone encrypts the text and voice for a fresh worker before sending. The Mac web server brokers the worker's public key and passes encrypted requests and results. It sees the language group, progress counts, sizes, timing and pairing information. The original document stays on the phone. Only the sandboxed worker is designed to decrypt the phone's input on the Mac. It runs offline, with networking and process creation denied, and encodes MP3 in memory. A private startup directory is used to load eSpeak before decryption. The worker releases MLX and exits after the job. The backend does not save documents, audio or transcripts to files or log their contents or job IDs. A hash of the random pairing credential persists on the Mac. The browser stores its credential, the key needed during a pending job, and its own library and finished recordings.

The host runs one synthesis at a time. A waiting recording does not occupy the worker. At 16 waiting jobs or 1 GiB already waiting, new starts pause until pickup or expiry. For at least 20 sentences or 1,000 characters, the worker finishes a standalone MP3 section at a sentence boundary after 20 spoken sentences, roughly 60 seconds of audio or 2,000 cues, whichever comes first. Shorter jobs transfer once. The device verifies each encrypted section and commits its bytes and timing together before acknowledging it. The host drops acknowledged sections from memory. Uncollected sections remain in memory for up to 24 hours after completion or worker failure. Downloads do not reset this deadline. Cancellation or host shutdown clears them immediately. Sections in progress can be lost. No Mac disk backup is created.

The device checks a fingerprint of the spoken text and settings on retry. A completed draft becomes one library recording without a second copy of the audio. Allow about 36 MB per hour plus temporary storage. Clearing website data can erase saved progress. Jobs started on an older build cannot gain checkpoints retroactively.

Limits are based on text and audio rather than page count. Allow up to 100,000 segments, 2 million UTF-16 code units, 1,000 per spoken segment, roughly 8 MB of encoded input and 1 GiB of audio for multipart jobs. Very long books can hit storage or device memory limits first. The host and client must both be updated for long books.

This assumes trusted devices, macOS, app files, browser, dependencies and key delivery through the private HTTPS host. It cannot exclude an administrator, software able to modify those files, a compromised process or OS-managed memory paging. Running the browser on the Mac also gives that browser the local library. For documents that must never reach the Mac, use **Prepare audio** on the phone and import directly from local files.

### Recreating the Mac engine

To set up the isolated runtime on Apple Silicon with uv, keep the existing snapshot at `~/Models/Kokoro-82M-bf16` read-only. Install dependencies before offline use.

```sh
umask 077
BASE="$HOME/Library/Application Support/Doc Narrator Web"
uv venv --python 3.12 "$BASE/kokoro"
uv pip install --python "$BASE/kokoro/bin/python" --link-mode copy --only-binary :all: -r scripts/kokoro.lock
/usr/bin/python3 scripts/background.py enable
```

## Pronunciation dictionary

Open **Settings → Pronunciation dictionary**, or tap the voice in the reader and choose **Pronunciation dictionary**. Type the **Written term** exactly as printed. Under **Say as**, spell out the pronunciation in plain text. Try “Siobhán” → “Shiv awn”, “MRI” → “M R I”, or “CRISPR” → “crisper”.

The reader previews the first matching sentence or the term itself. Edit **Preview text** to try another sentence. **Listen** pauses playback and uses the local live voice. The preview stays on this device. Tap **Add pronunciation** to save, or use the pencil or trash button beside a saved term to change or delete it.

- Matching respects capitalization and whole words within one sentence. The longest matching phrase wins. Replacements are spoken once, without applying more rules to the replacement itself. The reader, search results, bookmarks and sentence numbers keep the original text and positions.
- The dictionary works offline across documents in this browser or Home Screen installation. It holds up to 250 entries. Clearing site data also clears these entries.
- Saving an edit pauses live playback at the current sentence. Tap **Play** to resume. For a document with saved audio, use **Play live** or **New recording** to hear edits. Existing MP3s stay unchanged.
- Each new recording uses the pronunciations present when preparation starts, after any paper filtering. **Process on Mac** sends the resulting spoken lines encrypted to the paired Mac. Unused dictionary entries stay local. A running recording keeps its original text. After a reload, a phone draft restarts if the spoken lines changed. Older drafts can resume with matching voice, paper settings and text. An accepted Mac job keeps its original text across reloads.

## Live playback and offline recording

Each completed recording is saved automatically in this installation. The Mac can go offline after **Audio saved**. During generation you can listen live or play another saved recording. The app keeps each new MP3 and selects it when the player is idle and the source has not changed.

Open the document's **… → Audio options** or tap the voice in the player. **Listen** shows saved recordings and their combined size. Each entry shows its voice, duration and MP3 size. New entries include the generation device and save date. Earlier recordings retain their existing audio. Older builds did not track their generation device or save date.

- Tap a recording to play it, or select a live voice and tap **Play live**. Switching starts at the current sentence. The choice is remembered for this document. Filtered paper audio can skip unspoken passages.
- **New recording** lets you add a separate recording on this device or with your paired Mac. Tap **Process on Mac** in the player for a shortcut. A second recording with the same voice also keeps the first.
- **Export MP3** writes a separate copy outside the app. **Delete → Confirm deletion** removes only that entry. Deleting the selected entry pauses playback and selects the newest remaining recording or live narration. Deleting the document removes all its recordings. Exported files remain independent. Included sample recordings belong to the offline app.
- The displayed sizes count MP3 data, excluding browser storage overhead. Clearing the app's site data can remove all local recordings. Export any you want to keep independently.

**Play** uses the selected source. When you open a document with a local Kokoro voice selected, the reader begins preparing the current sentence and the next two. Playback can start as soon as the first one is ready. After each sentence the reader adds one more to the queue. A long sentence can still take more time to generate than the preceding audio lasts. Device voices use the phone’s speech engine.

For a continuous MP3 on the phone, install Kokoro, choose a voice and tap **Prepare audio** in the voice panel. The app saves each completed sentence on this device. The circle in the toolbar opens and minimizes progress. You can listen while preparation runs. Both jobs share one voice engine. The reader gives live playback priority. Pause live playback to give preparation the next turn. If the app reloads, open it again to continue from the first unfinished sentence. **Cancel preparation** discards the partial recording. A stalled engine reports an error after 90 seconds in the foreground. Start preparation again with the same settings to reuse completed sentences.

Keep the app in front for phone synthesis. [WebKit can suspend inactive pages on iOS](https://webkit.org/blog/8970/how-web-content-can-affect-power-usage/). For processing with the phone locked, use your Mac and wait for **Mac started**. For screen-off listening, press Play after **Audio saved**. To use another player, choose **Audio options → Export MP3**.

## Research papers

**Add document → Web link** accepts an HTTPS PDF link from a site allowing cross-origin access. You can also import a downloaded PDF offline. **Paper narration** in the audio panel is initially on for PDFs with an abstract or arXiv marker. It filters numeric citations, common graph and table fragments, some displayed equations and reference sections when preparing recordings. The document, reading view, highlights and saved original remain available. Detection uses text patterns and can miss fragments or skip meaningful content. Turn the option off and prepare again for unfiltered audio. The printed text may still have line breaks, awkward column transitions and imperfect mathematical notation.

## Transfer a document and recording between devices

1. On the sender, open **Document options → Share document and audio**. Select one finished recording and **Prepare transfer**. This includes the original document, selected MP3, sentence timings, bookmarks with notes and reading position. Chats, pairing credentials and installed voice models stay behind.
2. Choose **Share via AirDrop** and select the recipient in the share sheet. If file sharing is unavailable or the ZIP is too large, choose **Save transfer ZIP**, then share it from Files. The ZIP is unencrypted. For private documents use local Files storage and a trusted recipient.
3. On iPhone or iPad, save the received ZIP in Files. Open the installed Doc Narrator app and use **Add document → Choose files**. Select the intact ZIP. iOS can open Files instead of routing the AirDrop to the web app. For large books avoid the clipboard Shortcut and its 32 MiB limit.
4. Review the incoming title, bookmark count, position, voice, duration and size. **Import and open** saves the recording for offline playback. Matching original bytes are recognized after a rename. For an existing document, choose the destination and keep or replace the local document and bookmarks separately from the audio. Identical audio defaults to reuse. For different audio choose which recording to replace or keep both distinct takes. Replacing a different file with the same name removes its old audio, bookmarks and conversations after confirmation. Cancel leaves the library untouched.
5. After checking playback, delete unneeded transfer ZIPs from Files yourself. The web app can replace library entries only. It cannot remove the original on another device, other exported copies or pre-existing duplicates outside the chosen entry.

Transfers use up to 256 MiB of source data, 1 GiB of MP3 and 16 MiB of metadata. Leave free space for the ZIP and imported audio during replacement. The receiver checks source and MP3 hashes and verifies the re-parsed sentence sequence. These checks detect damaged copies and do not authenticate the sender. Import files only from a trusted source.

## Send files from other apps

**Once on iPhone** — If opening the installer shows the library, use Safari with the private app address followed by `/models/Send-to-Doc-Narrator.shortcut`. Early offline builds intercept ordinary links. This address downloads the same signed file even with that build installed. In the updated app, choose **Send to Doc Narrator → Install Share Sheet action** in the library, open **Send to Doc Narrator.shortcut** in Files, then tap **Add Shortcut**. You can also AirDrop the signed file from the Mac's `public` folder. Only install shortcuts from a source you trust.

**Each time** — In Files, Mail or another app, choose **Share → View More** and scroll down to **Send to Doc Narrator** in the [actions list](https://support.apple.com/guide/shortcuts/launch-a-shortcut-from-another-app-apd163eb9f95/ios). [WebKit still tracks support for Web Share Target](https://bugs.webkit.org/show_bug.cgi?id=194593). Allow copying if asked. Notifications are optional. Open Doc Narrator from the Home Screen, select **Paste shared file**, then **Paste** when prompted. Wait for the document or library to appear. Sharing alone puts files on the phone's clipboard. Pasting saves the copy. Use the same Home Screen installation each time.

The shortcut archives the selection, encodes it and replaces the local clipboard. Other apps with paste access can receive that data until you copy something else. Avoid copying anything else between Share and Paste. For large or sensitive files, use **Share → Save to Files → On My iPhone**, then **Add document → Choose files**. The clipboard importer accepts up to 100 files totaling 32 MiB. Device memory and available browser storage also limit imports. Direct selection skips the archive limit. The app accepts arbitrary files, including scans, but only narrates documents with supported readable text. Shared links are not automatically fetched.

**Manage copies** — The library shows the size of each original file. Tap **…** to see its name and the total size of saved recordings, **Save a copy** to export, or **Delete document → Confirm deletion** to remove the library copy and its associated data. Sizes exclude indexes, extracted text, cached app files and models. Deletion leaves external originals and clipboard contents alone.

Browsers that support installed web share targets can deliver selections directly through the service worker. The server rejects file shares that reach it directly. Mac narration accepts encrypted jobs from paired installations. The optional shortcut is already signed and bundled. Rebuilding the web app does not contact Apple. The generator in `scripts/shortcut.py` creates an unsigned workflow only.

## On-device audio and AI

- The four sample texts include narration generated with the local Kokoro engine. The **Device voice** option for other documents lists voices the browser identifies as local.
- **Kokoro 82M** uses about 94 MB for the English voice model and four voices. Select it in the audio panel for live synthesis or choose **Prepare audio**. Keep the app in front until the recording is saved. Long documents can take as long as the reading itself or longer depending on hardware.
- For screen-off listening, press **Play** on a saved recording before locking the phone. One MP3 plays through a media element with system media controls where supported. The browser can suspend live synthesis or interrupt playback. **Audio options → Export MP3** also lets you play the recording from Files. A physical lock-screen test is still needed. The sleep timer depends on browser timers.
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

The model preparation script fetches pinned files from [Kokoro v1 ONNX](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX) and [Qwen3 GGUF](https://huggingface.co/unsloth/Qwen3-0.6B-GGUF), and checks their SHA-256 digests. Existing verified copies are reused. Model files and build output stay out of Git. The app serves all JavaScript, fonts, PDF resources, speech and language runtimes from the same origin. The service worker saves those resources for offline use. Downloaded model bytes are verified and stored in chunks in IndexedDB. Mac narration processes encrypted submissions of extracted text. Original files stay in the browser.

For development use `npm run dev`. Test offline behavior against a production build. `npm run art` regenerates the illustrations and icons. `npm run bake` regenerates sample recordings in Chromium after the model files have been prepared.

```sh
npx playwright install chromium webkit
npm run check
npm test
```

To run against the local launcher, use `TEST_URL=http://127.0.0.1:4185 npm test`. The suite uses separate browser profiles, actual model files, and offline browser contexts. WebKit in a mobile viewport exercises the browser engine on the Mac. Device performance, Home Screen installation and physical lock behavior need device testing.

## Timed text

Open **Voice and saved audio** and expand **Export transcript or subtitles** below a recording. Choose TXT for a timestamped transcript, SRT for subtitles, or VTT for web captions. Export the matching MP3 separately. Each file uses the saved sentence timings and the document text with paper filtering when applicable. This is an approximation of spoken delivery. Pronunciations and pauses can differ. Exported files contain private text and remain outside the library after deletion.
