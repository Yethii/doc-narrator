# Doc Narrator Web verification

## Independent PDF browsing · 1809ce62f91fcaa8

Ten isolated Chromium and mobile WebKit checks passed. Real Mac Kokoro generated a five-page recording. During offline playback the test scrolled to the end, waited for the next sentence, tapped Locate, verified the next automatic page transition without pause or seek events, tapped a different sentence and located again while paused. The toolbar fit widths of 320, 390, 834 and 1194 pixels. Two hosted WebKit layout and navigation checks passed. Physical iPad swipes and live system speech remain unverified.

```sh
npm --ignore-scripts run build
PORT=4287 node scripts/serve.mjs >/tmp/dn-locatehost.log 2>&1 & host=$!; trap 'kill "$host"' EXIT
TEST_URL=http://127.0.0.1:4287 npm test -- pdf-follow.spec.ts tablet-toolbar.spec.ts reader.spec.ts navigator.spec.ts base.spec.ts -g 'browse a PDF|tablet reader|dark theme|offline PDF page|import PDF while offline' --reporter=line --output=/tmp/dn-locateres >/tmp/dn-locatetest.log 2>&1; result=$?; tail -12 /tmp/dn-locatetest.log; exit $result
```

```sh
set -e
/usr/bin/python3 scripts/background.py publish
export NARRATOR_ORIGIN=$(tailscale status --json | node -e 'let d="";process.stdin.on("data",c=>d+=c).on("end",()=>console.log("https://"+JSON.parse(d).Self.DNSName.replace(/\.$/,"")+":9443"))')
curl -fs "$NARRATOR_ORIGIN/release.json" | cmp - dist/release.json
TEST_URL="$NARRATOR_ORIGIN" npm test -- tablet-toolbar.spec.ts navigator.spec.ts -g 'tablet reader|offline PDF page' --project=webkit --reporter=line --output=/tmp/dn-locatehosted >/tmp/dn-locatehosted.log 2>&1
tail -1 /tmp/dn-locatehosted.log
```

## Document and recording transfers · 2d0c3f8e608012fb

Six tests passed in Chromium and mobile WebKit on a dedicated Mac host. A generated PDF and real Kokoro MP3 moved between separate browser libraries via a downloaded ZIP. The offline receiver reopened at the saved position, retained its bookmark note and played through the final cue. Reimport, cancellation, detection after renaming, document-only matches, identical audio, forced transaction abort, retry, storage key counts, damaged PDF rejection and existing share regressions passed. The hosted WebKit offline smoke test passed. Network errors were expected during offline checks.

Physical AirDrop delivery, native share sheet compatibility, automatic iOS opening and a full-length book transfer remain unverified. The ZIP picker is the tested receiving path.

```sh
npm --ignore-scripts run build
PORT=4287 node scripts/serve.mjs >/tmp/dn-send2host.log 2>&1 & host=$!; trap 'kill "$host"' EXIT
TEST_URL=http://127.0.0.1:4287 npm test -- transfer.spec.ts share.spec.ts --reporter=line --output=/tmp/dn-send2results >/tmp/dn-send2test.log 2>&1; result=$?; tail -10 /tmp/dn-send2test.log; exit $result
```

```sh
set -e
/usr/bin/python3 scripts/background.py publish
export NARRATOR_ORIGIN=$(tailscale status --json | node -e 'let d="";process.stdin.on("data",c=>d+=c).on("end",()=>console.log("https://"+JSON.parse(d).Self.DNSName.replace(/\.$/,"")+":9443"))')
curl -fs "$NARRATOR_ORIGIN/release.json" | cmp - dist/release.json
TEST_URL="$NARRATOR_ORIGIN" npm test -- audit.spec.ts --project=webkit --reporter=line --output=/tmp/dn-sendhosted >/tmp/dn-sendhosted.log 2>&1
tail -1 /tmp/dn-sendhosted.log
```

## Active library layout and Mac pickup · 66c6110197fa0e15

Before the fix, active playback applied the listening dialog button layout to the library. WebKit at 1194 × 834 reported negative horizontal and vertical clearance between the jacket and title. After separating the active row class, eight checks passed in Chromium and mobile WebKit. Active list and grid entries were checked at 1194 × 834, 834 × 1194, 1024 × 768 and 390 × 844. The same build passed Mac pickup after leaving the app, offline playback, local preparation and library resume. Physical iPad testing remains unverified.

```sh
npm --ignore-scripts run build
PORT=4287 node scripts/serve.mjs >/tmp/dn-uihost.log 2>&1 & host=$!; trap 'kill "$host"' EXIT
TEST_URL=http://127.0.0.1:4287 npm test -- library-next.spec.ts long-mac.spec.ts reader.spec.ts -g 'active document|offline library resumes|long paper|on-device preparation runs' --reporter=line --output=/tmp/dn-uicheck >/tmp/dn-uicheck.log 2>&1; result=$?; tail -8 /tmp/dn-uicheck.log; exit $result
```

## 24-hour encrypted pickup · 44cba2b81321b3ee

The isolated Mac test ran two real Kokoro jobs from separately paired clients. With simulated wall time the wrong client was denied, the owner decrypted a section at 23 hours, acknowledgment removed it and an unclaimed section fetched at 23 hours expired by 25 hours. The test advances the host clock in the test process only.

Four browser checks passed. The page navigated away for 12 seconds after Mac acceptance, reopened, collected both encrypted sections and played the recording after an offline reload. Local preparation showed its own keep-open guidance. Mobile WebKit failed offline reload twice in a temporary browser context. The same failure reproduced without narration when Cache Storage entries disappeared on leaving the origin. A fresh persistent WebKit context retained its cache and passed the full test. Private browsing, physical screen lock and a real 24-hour wait remain unverified.

```sh
npm --ignore-scripts run build
node tests/mac-pickup.mjs
PORT=4283 node scripts/serve.mjs >/tmp/dn-profilehost.log 2>&1 & host=$!; trap 'kill "$host"' EXIT
TEST_URL=http://127.0.0.1:4283 npm test -- long-mac.spec.ts reader.spec.ts -g 'long paper|on-device preparation runs' --reporter=line --output=/tmp/dn-profileres >/tmp/dn-profiletest.log 2>&1
```

## Finish saving offline · fdfa8eb4080e4f0c

Four isolated Chromium and mobile WebKit tests passed with real Mac Kokoro. The test delayed the last download, checked that the ring did not say 100%, simulated a library transaction failure, disconnected the browser and finished saving through the Live voice control. Playback after offline reload reached the last cue. Partial resume and deletion also passed. The initial test used the wrong label for the Live control and exposed a busy host after a missed cleanup request. The corrected run passed with the host change. The hosted WebKit offline smoke check passed. Publication preserved the running broker, so the extra busy-job cleanup takes effect at its next restart. Physical iPad and recovery of any older uncollected job remain unverified.

```sh
npm --ignore-scripts run build
PORT=4283 node scripts/serve.mjs >/tmp/dn-finishhost.log 2>&1 & host=$!; trap 'kill "$host"' EXIT
DN_FAIL_PUBLISH=1 TEST_URL=http://127.0.0.1:4283 npm test -- long-mac.spec.ts -g 'long paper|Mac section' --reporter=line --output=/tmp/dn-finishresults >/tmp/dn-finishtest.log 2>&1; result=$?; tail -15 /tmp/dn-finishtest.log; exit $result
```

```sh
set -e
/usr/bin/python3 scripts/background.py publish
export NARRATOR_ORIGIN=$(tailscale status --json | node -e 'let d="";process.stdin.on("data",c=>d+=c).on("end",()=>console.log("https://"+JSON.parse(d).Self.DNSName.replace(/\.$/,"")+":9443"))')
curl -fs "$NARRATOR_ORIGIN/release.json" | cmp - dist/release.json
TEST_URL="$NARRATOR_ORIGIN" npm test -- audit.spec.ts --project=webkit --reporter=line --output=/tmp/dn-finishhosted >/tmp/dn-finishhosted.log 2>&1
tail -1 /tmp/dn-finishhosted.log
```

## Resumable Mac audio · cc4fadde6be16a43

Production build passed. Ten checks passed across Chromium and mobile WebKit on a dedicated loopback host with real sandboxed MLX Kokoro. Two additional quota retry checks passed. The tests use synthetic inputs.

- On a 15,002-position PDF with two spoken passages, the test cancels the server job after its first save acknowledgment. The device retains 2,000 cues, resumes after reload, plays the combined recording offline through the last cue and deletes both sections.
- On a 200-page PDF with 583,200 extracted characters, the test reloads during synthesis, stops the isolated worker before the first audio download and verifies retrieval after the crash. The draft survives reload and can be discarded. The worker test requires the PID of the dedicated port 4283 listener.
- A simulated IndexedDB quota exception on the first audio write triggers a local retry and offline playback without a duplicate section download. This does not measure actual storage capacity.
- Short DOCX, pronunciation, pairing, voice switching, offline playback and MP3 export regressions passed. The forced job removal returns expected HTTP 404s. Offline tests log disconnected network requests.

Run each block in a separate shell in the web directory.

```sh
npm --ignore-scripts run build >/tmp/dn-finalcpbuild.log 2>&1
PORT=4283 node scripts/serve.mjs >/tmp/dn-finalcphost.log 2>&1 & host=$!; trap 'kill "$host"' EXIT
DN_TEST_HOST_PID=$host TEST_URL=http://127.0.0.1:4283 npm test -- long-mac.spec.ts mac-parent.spec.ts reader.spec.ts -g 'Mac section|long paper|200 page|Mac Kokoro|Mac job' --reporter=line --output=/tmp/dn-finalcpresults >/tmp/dn-finalcptest.log 2>&1; result=$?; tail -18 /tmp/dn-finalcptest.log; exit $result
```

```sh
PORT=4283 node scripts/serve.mjs >/tmp/dn-quotacphost.log 2>&1 & host=$!; trap 'kill "$host"' EXIT
DN_TEST_QUOTA=1 TEST_URL=http://127.0.0.1:4283 npm test -- long-mac.spec.ts -g 'long paper' --reporter=line --output=/tmp/dn-quotacpresults >/tmp/dn-quotacptest.log 2>&1; result=$?; tail -18 /tmp/dn-quotacptest.log; exit $result
```

Physical iPad and iPhone, locked-screen transfer, a full 200-page render, the ten-minute expiry interval and the original failure remain unverified. Drafts require the updated host and app. This is a release candidate.

## Compact tablet toolbar · 7686ca4bbc0d81b2

Six local checks and one hosted WebKit check passed. The PDF viewport matched the original toolbar layout at 834 × 1194 and 1194 × 834. Toolbar captures matched before and after scrolling. The tablet uses its system safe area without an extra minimum inset. Physical iPad clarity remains unverified.

```sh
npm --ignore-scripts run build
PORT=4288 node scripts/serve.mjs
TEST_URL=http://127.0.0.1:4288 npm test -- tablet-toolbar.spec.ts audit.spec.ts reader.spec.ts -g 'tablet reader|small phone|dark theme' --workers=2 --reporter=line --output=/tmp/dn-compact-tests
/usr/bin/python3 scripts/background.py publish
TEST_URL="$NARRATOR_ORIGIN" npm test -- tablet-toolbar.spec.ts --project=webkit --reporter=line --output=/tmp/dn-compact-hosted
```

## RC1.1 tablet toolbar · 32bf2bff2f5f25bb

Six local checks passed in Chromium and mobile WebKit. The deployed manifest matched the build, and the hosted WebKit check passed. Toolbar captures matched byte for byte before and after scrolling an eight-page PDF at 834 × 1194 and 1194 × 834 with 2× scaling. The test also switched to Light and entered and exited listening mode. Desktop WebKit cannot verify the physical iPad status bar or reproduce its system overlay. This remains a trial.

```sh
npm --ignore-scripts run build
PORT=4288 node scripts/serve.mjs
TEST_URL=http://127.0.0.1:4288 npm test -- tablet-toolbar.spec.ts audit.spec.ts reader.spec.ts -g 'tablet reader|small phone|dark theme' --workers=2 --reporter=line --output=/tmp/dn-ipad-tests
/usr/bin/python3 scripts/background.py publish
TEST_URL="$NARRATOR_ORIGIN" npm test -- tablet-toolbar.spec.ts --project=webkit --reporter=line --output=/tmp/dn-ipad-hosted
```

## RC1.1 · long Mac recordings

Build `bf2118d140d35a22` remains a trial. The test servers used disposable browser profiles and synthetic text only. Commands ran from the combined web project with one host in a separate shell for each test run.

```sh
npm --ignore-scripts run build
PORT=4283 node scripts/serve.mjs
TEST_URL=http://127.0.0.1:4283 npm test -- long-mac.spec.ts mac-parent.spec.ts --reporter=line --output=/tmp/dn-long-tests3
PORT=4284 node scripts/serve.mjs
TEST_URL=http://127.0.0.1:4284 npm test -- updates.spec.ts base.spec.ts --workers=2 --reporter=line --output=/tmp/dn-check-tests
```

The preliminary direct Blob storage design failed to save the multipart result in mobile-sized WebKit. That left the temporary Mac worker busy for the next test. The revised implementation stores byte arrays in the chunks store alongside the recording manifest in one transaction. It removes the chunks with the recording or document. A single MP3 encoder runs throughout each job.

The 200-page synthetic PDF contained 583,200 extracted characters. The test starts real paired Kokoro generation, reloads, waits for progress and cancels deliberately. The separate completion fixture has 15,002 positions, including 15,000 numeric fragments skipped by paper mode. It checks two encrypted sections, offline playback into the final spoken sentence and removal of both sections. These tests do not measure full-book runtime, peak memory or storage on a physical iPad.

The final build passed all six Mac cases and eight reader and update cases across Chromium and WebKit. Browser resource errors occurred during simulated disconnection.

The deployed manifest, service worker, broker and Python worker matched the tested files. The WebKit smoke test against the private origin passed one case.

```sh
/usr/bin/python3 scripts/background.py enable
TEST_URL="$NARRATOR_ORIGIN" npm test -- audit.spec.ts --project=webkit --reporter=line --output=/tmp/dn-long-private
```

## RC1 · six features in one trial

This combined build `c0207d489ed080ea` is pending [phone acceptance](docs/trial.md). The prior hosted release matched the local fallback manifest and service worker. A recursive comparison of the saved bundle against the hosted directory found no differences. The working fallback tag is `fallback-web-d4ec4e75`.

I ran these commands from the integrated snapshot. Each local host ran in its own shell. Builds used the lockfile and the same local model files. The build command deliberately skips automatic publication during testing.

```sh
npm --ignore-scripts run build
PORT=4274 node scripts/serve.mjs
FALLBACK_BUILD="$HOME/Library/Application Support/Doc Narrator Web/fallback-d4ec4e75c2921998" TEST_URL=http://127.0.0.1:4274 npm test -- trial-update.spec.ts nav-parent.spec.ts mode-parent.spec.ts base.spec.ts word.spec.ts share.spec.ts epub.spec.ts epub-parent.spec.ts epub-resource.spec.ts navigator.spec.ts listening.spec.ts library-next.spec.ts pronunciation.spec.ts captions.spec.ts audit.spec.ts updates.spec.ts reader.spec.ts --grep-invert 'Mac job|pending wake|resumed local' --workers=4 --reporter=line --output=results
PORT=4275 node scripts/serve.mjs
TEST_URL=http://127.0.0.1:4275 npm test -- reader.spec.ts mac-parent.spec.ts --grep 'Mac job|Mac Kokoro|pending wake|resumed local' --workers=1 --reporter=line --output=audio-results
PORT=4276 node scripts/serve.mjs
TEST_URL=http://127.0.0.1:4276 npm test -- mac-parent.spec.ts --reporter=line --output=mac-results
```

A preliminary Chromium run returned to 2.90 seconds when playback had passed 3 seconds. The navigator now reads the current recording clock at the jump. The first Mac pronunciation test on port 4275 failed in the test setup when a removed helper was referenced. The corrected test on 4276 passed in both engines using the real local Mac worker. Each browser generated a 7.2-second recording, retained the original written text and played the recording after an offline reload. Simulated loss of network access generated resource errors in the browser logs.

The upgrade test uses the archived working build, a synthetic saved document and the app's own update controls in both directions. The legacy draft test removes the new text fingerprint from a real partial recording to exercise migration. It also changes a term and checks that the new audio uses consistent pronunciation. The operating system voice tests use a stand-in. The physical phone, Share Sheet, real screen locking, and a full-length personal document have not been tested on this candidate.

The main run passed 88 cases. The additional audio run passed seven and had the one setup failure described above. The corrected Mac pronunciation rerun passed both cases. Both browser engines resumed at sentence 25 after a reload at sentence 25. The final combined test below passed twice. It used the same EPUB to exercise pronunciations, offline recording, library filters, search, listening mode and WebVTT export. In total 98 distinct browser cases passed after correcting the test helper.

```sh
PORT=4277 node scripts/serve.mjs
TEST_URL=http://127.0.0.1:4277 npm test -- epub.spec.ts --grep 'offline trial' --workers=2 --reporter=line --output=combined
```

## Word narration on the web

Build `d4ec4e75c2921998`. Commands ran in the web directory. The private HTTPS address was supplied in `NARRATOR_ORIGIN`. The local test server ran in a separate shell and was stopped after testing.

```sh
npm ci --offline --no-audit --no-fund
npm run check && node_modules/.bin/vite build >/tmp/dn-docx-build.log 2>&1 && node scripts/offline.mjs
PORT=4194 node scripts/serve.mjs
TEST_URL=http://127.0.0.1:4194 npm test -- reader.spec.ts --grep 'Mac job' --reporter=line --output=/tmp/dn-word-mac
TEST_URL=http://127.0.0.1:4194 npm test -- word.spec.ts --reporter=line --output=/tmp/dn-word-test
npm run check
/usr/bin/python3 scripts/background.py enable
curl --retry 6 --retry-all-errors --retry-delay 2 -fs "$NARRATOR_ORIGIN/release.json" | cmp - dist/release.json
curl -fs "$NARRATOR_ORIGIN/sw.js" | cmp - dist/sw.js
TEST_URL="$NARRATOR_ORIGIN" npm test -- word.spec.ts reader.spec.ts --grep 'offline Word|shared Word|Mac job' --project=webkit --reporter=line --output=/tmp/dn-word-private
```

The build and type checks passed. All six local Chromium and WebKit cases passed. Both hosted files matched the build byte for byte. The hosted WebKit run passed all three cases. Browsers logged resource errors during simulated network loss. Playback advanced with networking disabled.

- macOS textutil created a three-sentence DOCX. File selection, live Kokoro, device preparation, offline playback after reload and byte-for-byte export passed.
- A simulated Shortcut paste exercised split text, headings, list items, hidden and deleted runs, a table and a malformed file. Reload recovered a simulated copy-only library entry with its edited title intact.
- The real Mac Kokoro worker generated two voices. The test checked the encrypted request envelope, resumed after reload, played the saved recording offline and exported an MP3. The three exported samples each measured 6.504 seconds with `afinfo`.

These tests used desktop browsers including mobile-sized WebKit. Physical iPhone playback, the iOS Share Sheet, lock-screen behavior and an upgrade on an existing phone were not tested.

## Per-document recordings and live playback

Build `dfe107d7d44a84d8` was published to the existing private HTTPS host. The origin variable is the private host address. Commands ran in the web project. The temporary local servers and the simulator used synthetic test recordings. The web host kept its existing pairing and worker configuration.

```sh
npm run check && node_modules/.bin/vite build --outDir .release >/tmp/dn-multi-build.log 2>&1 && node scripts/offline.mjs .release
mv dist .private/before-multiple-0c23d8d7 && mv .release dist && PORT=4194 node scripts/serve.mjs
TEST_URL=http://127.0.0.1:4194 npm test -- reader.spec.ts --grep 'Mac job' --reporter=line --output=/tmp/dn-multi-mac > /tmp/dn-multi-mac.log 2>&1
TEST_URL=http://127.0.0.1:4194 npm test -- --workers=2 --grep-invert 'Mac job|recover blocked|on-device preparation|recording library' --reporter=line --output=/tmp/dn-multi-regression > /tmp/dn-multi-regression.log 2>&1
PREVIOUS_BUILD=.private/before-multiple-0c23d8d7 TEST_URL=http://127.0.0.1:4194 npm test -- recordings.spec.ts --workers=2 --reporter=line --output=/tmp/dn-multi-upgrade > /tmp/dn-multi-upgrade.log 2>&1
TEST_URL=http://127.0.0.1:4194 npm test -- reader.spec.ts --grep 'on-device preparation' --reporter=line --output=/tmp/dn-multi-prep > /tmp/dn-multi-prep.log 2>&1
/usr/bin/python3 scripts/background.py publish
curl -fsS "$NARRATOR_ORIGIN/release.json" | cmp - dist/release.json
curl -fsS "$NARRATOR_ORIGIN/sw.js" | cmp - dist/sw.js
TEST_URL="$NARRATOR_ORIGIN" npm test -- reader.spec.ts --project=webkit --grep 'Mac job' --reporter=line --output=/tmp/dn-multi-private > /tmp/dn-multi-private.log 2>&1
PORT=4192 node scripts/serve.mjs
xcrun simctl bootstatus 62ADEB08-D716-4CAB-8856-682AA0FBB594 -b >/tmp/dn-multi-sim.log
node scripts/show-code.mjs 4192 | awk '/[0-9]{8}$/ {printf "%s",$NF}' | /tmp/dn-sign.jCw5IQ/ui/axe type --stdin --udid 62ADEB08-D716-4CAB-8856-682AA0FBB594 >/dev/null 2>&1
kill -TERM 30869 27922
xcrun simctl terminate 62ADEB08-D716-4CAB-8856-682AA0FBB594 com.apple.webapp
node --check tests/paper.mjs
git diff --check
```

TypeScript, build, manifest and worker comparisons passed. The local browser runs reported 2, 18, 2 and 2 passes respectively. The repeated WebKit Mac job test on the deployed private address passed in 47.2 seconds. Offline scenarios produced expected network errors. The Mac job tests generated Heart and Emma through the real local model. They checked offline switching, two sizes, byte-identical export of Heart after Emma was added, cancellation of deletion, deletion of Heart and playback of Emma after reload.

The upgrade test used an actual MP3 generated with the preceding build. Chromium and WebKit preserved its bytes through upgrade, generated a second recording offline and switched Michael → Heart → live → Michael at sentence 2. Both deleted the active recording, reloaded the remaining one, kept a live selection across reload, found the document under Saved audio and deleted only its final MP3. The document remained available and the tracks store was empty.

On the iOS 26.4 simulator I approved the Home Screen update, opened a synthetic document's options and saw its 112.6 KB Heart recording. I added a Mac-generated Emma recording and [checked both entries](docs/iphone-recordings.png). I stopped the temporary simulator host, terminated the web app and relaunched from its icon. I observed the Emma playback clock, switched to Heart during playback and then switched to live narration through the end. I restarted the temporary host for unpairing, removed only the new test recording, stopped the host and replayed Heart. The production host was left running. The physical iPhone, lock screen and full research paper were not tested on this build.

## Updating during playback or preparation and entering a Mac code

Published build `0c23d8d702011962`. The private HTTPS manifest and service worker both matched the local build. The Mac check returned `{"mac":true,"pair":true,"engine":"kokoro-mlx-bf16"} 200` without a credential. The following commands ran from the web project with NARRATOR_ORIGIN set to the existing private HTTPS address. The upgrade tests use temporary loopback hosts to switch between builds without changing anyone's installed version.

```sh
npm run check && node_modules/.bin/vite build --outDir .release >/tmp/dn-approval-build.log 2>&1 && node scripts/offline.mjs .release
LEGACY_ROOT=.private/before-bf16-b0629c33 NEW_ROOT=.release TEST_URL=http://127.0.0.1:4185 npm test -- legacy-update.spec.ts --reporter=line --output=/tmp/dn-legacy-pair > /tmp/dn-legacy-pair.log 2>&1
mv dist .private/before-unblock-6ba9fac3 && mv .release dist && /usr/bin/python3 scripts/background.py publish
curl -fsS "$NARRATOR_ORIGIN/release.json" | cmp - dist/release.json
curl -fsS "$NARRATOR_ORIGIN/sw.js" | cmp - dist/sw.js
LEGACY_ROOT=.private/before-bf16-b0629c33 TEST_URL="$NARRATOR_ORIGIN" npm test -- updates.spec.ts legacy-update.spec.ts --workers=2 --reporter=line --output=/tmp/dn-approval-test > /tmp/dn-approval-test.log 2>&1
LEGACY_ROOT=.private/before-bf16-b0629c33 TEST_URL="$NARRATOR_ORIGIN" npm test -- legacy-update.spec.ts --workers=2 --reporter=line --output=/tmp/dn-approval-prep > /tmp/dn-approval-prep.log 2>&1
PORT=4194 node scripts/serve.mjs
TEST_URL=http://127.0.0.1:4194 npm test -- reader.spec.ts --grep 'Mac job|dark theme' --reporter=line --output=/tmp/dn-approval-mac > /tmp/dn-approval-mac.log 2>&1
PORT=4192 node scripts/serve.mjs
xcrun simctl bootstatus 62ADEB08-D716-4CAB-8856-682AA0FBB594 -b
xcrun simctl terminate 62ADEB08-D716-4CAB-8856-682AA0FBB594 com.apple.webapp
node scripts/show-code.mjs 4192 | awk '/[0-9]{8}$/ {printf "%s",$NF}' | /tmp/dn-sign.jCw5IQ/ui/axe type --stdin --udid 62ADEB08-D716-4CAB-8856-682AA0FBB594 >/dev/null 2>&1
bash -n "Show Mac Code.command" && /usr/bin/open -a Terminal "$PWD/Show Mac Code.command"
git diff --check
```

The candidate test reproduced the disabled update control without playback on the archived b0629c33 build. WebKit passed. Chromium paired correctly but the cleanup step reloaded too early and Unpair was hidden while a draft was still active. The test now waits for the actual progress circle to disappear after cancellation. The corrected run reported `4 passed (18.6s)` in Chromium and WebKit, covering approval while playing, incomplete installation, offline retention, legacy recovery, deferral and Settings pairing. Both browsers resumed at sentence 3 of 300 after upgrading from sentence 3. Both rejected an invalid code and accepted a fresh code while preparing audio. An additional run with a second update approved in Settings during that same draft reported `2 passed (15.3s)`. The reader tests on port 4194 reported `4 passed (1.2m)` including direct Mac pairing, real Kokoro synthesis, reload, offline playback and unpairing. The offline scenarios produced expected browser network errors.

The existing iOS 26.4 simulator Home Screen app on port 4192 showed its earlier banner on first launch. I terminated the simulator web app and tapped the same icon again. The [recovery prompt](docs/iphone-update-recovery.png) appeared. I tapped **Update and reopen**, observed the six-document library and opened [Settings](docs/iphone-settings-pair.png). AXe sent a temporary simulator-only code to the focused field via standard input. Tapping **Pair with Mac** showed **Paired on this device**. I opened an imported PDF, confirmed that status in **Process on Mac**, then unpaired the test installation. The two temporary hosts and simulator were shut down. The private host remained running. A physical iPhone and the user's own pairing were not tested.

## Mac Kokoro BF16 and persistent pairing

The private host serves build `6ba9fac3eb62b141`. The older Samantha measurements below are historical. All commands ran from the web project. NARRATOR_ORIGIN is the private Tailscale HTTPS origin. Tests obtain their own one-time codes without printing them. Test browser profiles were on this Mac.

```sh
npm run check
node_modules/.bin/vite build --outDir .release >/tmp/dn-private-build.log 2>&1
node scripts/offline.mjs .release
mv dist .private/before-bf16-b0629c33 && mv .release dist && /usr/bin/python3 scripts/background.py enable
curl -fsS "$NARRATOR_ORIGIN/release.json" | cmp - dist/release.json
curl -sS -w ' %{http_code}\n' "$NARRATOR_ORIGIN/api/narration" -H "Origin: $NARRATOR_ORIGIN" -H 'X-Doc-Narrator: 2' -H 'Content-Type: application/json' -d '{"action":"check"}'
BASE="$HOME/Library/Application Support/Doc Narrator Web"
uv pip check --python "$BASE/kokoro/bin/python"
for name in scripts/{serve.mjs,private.mjs,mac-audio.mjs,kokoro.mjs,kokoro.sb,kokoro-worker.py}; do cmp "$name" "$BASE/$name" || exit 1; done
node tests/mac-pairing.mjs
TEST_URL="$NARRATOR_ORIGIN" npm test -- --workers=2 --grep-invert 'Mac job|on-device preparation' --reporter=line --output=/tmp/dn-bf16-all > /tmp/dn-bf16-all.log 2>&1
WEBKIT=1 RECORD=1 node --experimental-strip-types tests/paper.mjs > /tmp/dn-bf16-paper.log 2>&1
TEST_URL="$NARRATOR_ORIGIN" npm test -- --grep 'Mac job|on-device preparation' --reporter=line --output=/tmp/dn-bf16-mac > /tmp/dn-bf16-mac.log 2>&1
git diff --check
```

TypeScript, production build, publication and manifest comparison passed. The first reachability check during restart was too early. Once connected, the private host returned `{"mac":true,"pair":true,"engine":"kokoro-mlx-bf16"} 200`. The six deployed host files matched. uv checked 101 compatible packages. The initial runtime needed Torch 2.15.0 for compatibility, now pinned.

The WebKit restart test used the production build with a temporary loopback server and two browser contexts. An initial desktop click timed out. The mobile touch version printed `Passed separate browser pairing, host restart, second voice without code, playback and unpair`. This tested a new Michael recording after a real host restart. A separate profile still needed to pair.

The WebKit paper test imported [arXiv 2606.23444](https://arxiv.org/pdf/2606.23444) from the web, checked four pages, selected Heart with paper filtering, verified the encrypted submission shape, and reloaded the page while the real worker ran. An earlier invocation without Node's TypeScript flag failed to import the filtering helper. With the flag the test passed. From tapping Prepare to observing the saved recording took 203.812 seconds. Of 1,374 extracted segments on 18 pages, 603 were retained, with 0 cue-duration mismatches and 5,325.8 seconds of audio. Offline, the test reloaded, exported and discarded an MP3, played across the first page break into sentence 42, then jumped to the last spoken sentence and observed playback end. It did not listen to the entire paper or score pronunciation.

Playwright reported `18 passed (1.5m)` and `4 passed (2.8m)`. Offline tests logged network errors while disconnected. Both browsers exercised Heart, saved and replayed a single offline MP3 across three sentences, reused the pairing for Emma, checked the Media Session title Audio and unpaired. Both logged `Offline resume 25 25`. WebKit also logged `Phone-to-Mac switch, offline reload and recording retrieval passed`. Afterward the host had zero worker setup folders and an empty error log. The actual command produced two prompts with both hosts running. Codes were filtered from output.

```sh
BASE="$HOME/Library/Application Support/Doc Narrator Web"
find "$BASE" -maxdepth 1 -name 'engine-*' |wc -l
wc -c "$BASE/errors.log"
printf '\n' | './Show Mac Code.command' | awk '/^Pair Doc Narrator once/ && /[0-9]{8}$/ {n++} END{print n+0, "code prompts";exit n==0}'
```

An iPhone 17 Pro simulator running iOS 26.4 opened the updated Home Screen app and showed the [Kokoro panel](docs/iphone-kokoro-pair.png). The simulator did not show a Now Playing widget on lock. No physical iPhone, hardware lock-screen playback, OS-level isolation audit or ten-minute wall-clock expiry test was completed. These tests cannot establish protection against compromised trusted software, privileged access or OS memory management. The Mac browser tests used public or synthetic inputs. Production backend retention rules concern server-side processing. A browser intentionally saves its own library and audio.

## Live narration, recording recovery and Mac handoff

The private HTTPS host served build `b0629c338c2c8763`. Settings displays the first eight characters. The published manifest matched the local build. The following commands ran from the web project. The origin variable points to the private Mac host. Pairing codes were read inside the tests.

```sh
npm run check
node_modules/.bin/vite build --outDir .release >/tmp/dn-live-build.log 2>&1
node scripts/offline.mjs .release
mv dist .private/before-queue-bba6fa30 && mv .release dist && /usr/bin/python3 scripts/background.py publish
curl -fsS "$NARRATOR_ORIGIN/release.json" |cmp - dist/release.json
curl -fsS "$NARRATOR_ORIGIN/api/narration"
TEST_URL="$NARRATOR_ORIGIN" npm test -- --workers=2 --grep-invert 'Mac job|on-device preparation' --reporter=line --output=/tmp/dn-release > /tmp/dn-release.log 2>&1
TEST_URL="$NARRATOR_ORIGIN" npm test -- --grep 'Mac job|on-device preparation' --reporter=line --output=/tmp/dn-release-mac > /tmp/dn-release-mac.log 2>&1
WEBKIT=1 RECORD=1 node tests/paper.mjs > /tmp/dn-paper-webkit.log 2>&1
cmp test-results/SkyJEPA.mp3 Recordings/SkyJEPA.mp3
afinfo test-results/SkyJEPA.mp3 | head -12
git diff --check
```

All passed. The two Playwright runs reported `18 passed (1.6m)` and `4 passed (54.5s)`. The Mac accepts one job at a time, so the paired tests ran separately. The browser consoles logged failed network requests while offline. Both browsers installed real models, generated and played speech offline, and saved audio. The live test waited for three single-sentence jobs to enter the worker before tapping Play, then observed four media starts without another tap. This measures a prefetched queue. A cold start can take significantly longer.

Both browsers reported `Offline resume 25 25` on the 151-sentence test. A separate 26-sentence test reloaded at sentence 25 and played the joined recording from the start and across the interruption through the ending. The tests used a repeated opening to reach sentence 25 quickly. Chromium canceled a resumed job and immediately reloaded. WebKit switched from phone preparation to the Mac, reloaded offline, and reconnected. Its log reported `Phone-to-Mac switch, offline reload and recording retrieval passed`. The exact trigger for the reported reset on a physical phone remains unknown.

The paper run imported https://arxiv.org/pdf/2606.23444, chose Samantha under Process on Mac, reloaded while rendering and retrieved a 44,755,070-byte MP3. The output matched the previous export byte for byte. This was a timing and playback check. It did not review the full speech for pronunciation or scientific accuracy.

```text
elapsed 63.436 [ 'Audio saved. Play the recording before locking your phone.' ]
Retained 603 timing mismatches 0 duration 4475.444671201814
offline crossed page boundary 41 Sentence 42 of 1374
Audio options
Process on Mac
Finished after conclusion 1:14:35
1:14:35
```

### Installed iPhone Simulator app

The iPhone 17 Pro simulator used the same distribution via loopback. It retained the paper, local voice and Midnight selection through [approved update and settings](docs/iphone-live-themes.png). I started local preparation and live speech together on SkyJEPA. The [expanded progress](docs/iphone-live-expanded.png) showed when live playback took priority. Tapping the circle minimized it and [playback advanced from sentence seven to eight](docs/iphone-live-reader.png). I paused and saw preparation advance to sentence two, then canceled. A separate five-sentence document used the loopback Mac Kokoro service. I locked on [Mac started](docs/iphone-live-progress.png) and saw Audio saved on return. I played from sentence one and locked again. The [lock screen reached seven seconds](docs/iphone-live-lock.png) and the [reader finished on sentence five](docs/iphone-live-finished.png). Physical iPhone behavior and continuous background phone synthesis remain unverified.

```sh
xcrun simctl bootstatus 62ADEB08-D716-4CAB-8856-682AA0FBB594 -b
PORT=4192 node scripts/serve.mjs
cd /tmp/dn-sign.jCw5IQ
./ui/axe tap -x 247 -y 324 --udid 62ADEB08-D716-4CAB-8856-682AA0FBB594
./ui/axe tap -x 284 -y 174 --udid 62ADEB08-D716-4CAB-8856-682AA0FBB594
./ui/axe tap -x 266 -y 90 --udid 62ADEB08-D716-4CAB-8856-682AA0FBB594
for point in '352 140' '191 822'; do set -- $point; ./ui/axe tap -x "$1" -y "$2" --udid 62ADEB08-D716-4CAB-8856-682AA0FBB594; done
./ui/axe swipe --start-x 199 --start-y 754 --end-x 211 --end-y 227 --duration 0.4 --udid 62ADEB08-D716-4CAB-8856-682AA0FBB594
for point in '201 742' '201 770' '185 90'; do set -- $point; ./ui/axe tap -x "$1" -y "$2" --udid 62ADEB08-D716-4CAB-8856-682AA0FBB594; done
./ui/axe tap -x 185 -y 90 --udid 62ADEB08-D716-4CAB-8856-682AA0FBB594
for point in '200 771' '185 90'; do set -- $point; ./ui/axe tap -x "$1" -y "$2" --udid 62ADEB08-D716-4CAB-8856-682AA0FBB594; done
for point in '362 166' '18 90'; do set -- $point; ./ui/axe tap -x "$1" -y "$2" --udid 62ADEB08-D716-4CAB-8856-682AA0FBB594; done
for point in '150 451' '312 820' '202 604'; do set -- $point; ./ui/axe tap -x "$1" -y "$2" --udid 62ADEB08-D716-4CAB-8856-682AA0FBB594; done
./ui/axe button lock --udid 62ADEB08-D716-4CAB-8856-682AA0FBB594
./ui/axe button home --udid 62ADEB08-D716-4CAB-8856-682AA0FBB594
./ui/axe swipe --start-x 199 --start-y 869 --end-x 200 --end-y 225 --duration 0.25 --udid 62ADEB08-D716-4CAB-8856-682AA0FBB594
./ui/axe tap -x 201 -y 770 --udid 62ADEB08-D716-4CAB-8856-682AA0FBB594
./ui/axe button lock --udid 62ADEB08-D716-4CAB-8856-682AA0FBB594
./ui/axe button home --udid 62ADEB08-D716-4CAB-8856-682AA0FBB594
./ui/axe swipe --start-x 199 --start-y 869 --end-x 200 --end-y 225 --duration 0.25 --udid 62ADEB08-D716-4CAB-8856-682AA0FBB594
xcrun simctl shutdown 62ADEB08-D716-4CAB-8856-682AA0FBB594
```

Earlier runs exposed two failures. The plain development server lacked the compiled Samantha helper. The private deployment exposed it and passed the voice selection and rendering tests. In an intermediate release Chromium could reload after Cancel before the draft deletion committed. The progress control now stays until the transaction completes. Both the cancellation test and the complete follow-up runs passed. The sample regeneration helper was updated for the new audio API. Regenerating the bundled samples was not tested.

## Installer download for earlier versions

The original green build's service worker sends navigations to the library except for downloads under `/models/`. The additional shortcut address there serves the identical signed file. It is excluded from the app cache, so existing users can reach it before upgrading. The original cached copy is still used by the library's offline install button.

```sh
node .private/shortcut-link.mjs
curl -fsS "$NARRATOR_ORIGIN/models/Send-to-Doc-Narrator.shortcut" -D - -o /tmp/dn-installer-legacy.shortcut
cmp /tmp/dn-installer-legacy.shortcut 'public/Send to Doc Narrator.shortcut'
xcrun simctl openurl 62ADEB08-D716-4CAB-8856-682AA0FBB594 "$NARRATOR_ORIGIN/models/Send-to-Doc-Narrator.shortcut"
```

A local Playwright probe loaded the archived green build, kept its worker active and switched the host to the current distribution. Chromium and WebKit both opened the library with the old address and downloaded the exact 22,323-byte signed file at the replacement address. The private HTTPS comparison passed. I tapped Download in simulator Safari. Safari returned to the previously displayed library. I opened Downloads, tapped the new file and reached the Shortcuts screen with Appears in Share Sheet and Add Shortcut. The simulator already had a download so iOS suffixed its name with 2. I did not add a duplicate. No physical iPhone test was performed.

## Black reader, automatic hosting and paper narration

Build `f1d244ed5d5f39a8` is served on this Mac's private Tailscale HTTPS origin. In the commands below `NARRATOR_ORIGIN` was set to that address, including port 9443. The code is obtained inside the test without printing it. The login item serves a local copy from Application Support on loopback port 4186. I confirmed that the 9443 proxy pointed there and that the other two existing private proxies retained their prior targets.

```sh
npm run check
node_modules/.bin/vite build --outDir .release
node scripts/offline.mjs .release
mv dist .private/black-paper && mv .release dist
/usr/bin/python3 scripts/background.py publish
bash -n 'Install on iPhone.command'
bash -n 'Disable automatic hosting.command'
node --check scripts/private.mjs
node --check scripts/fast-audio.mjs
curl -fsS "$NARRATOR_ORIGIN/Send%20to%20Doc%20Narrator.shortcut" | cmp - 'public/Send to Doc Narrator.shortcut'
curl -fsS "$NARRATOR_ORIGIN/release.json" | cmp - dist/release.json
TEST_URL="$NARRATOR_ORIGIN" npm test -- --reporter=line --output=/tmp/dn-verified
WEBKIT=1 RECORD=1 node tests/paper.mjs
afinfo test-results/SkyJEPA.mp3
```

The private HTTPS responses matched the build and signed installer byte for byte. The simulator downloaded the installer from this address and opened it in Shortcuts with [Appears in Share Sheet and Add Shortcut](docs/iphone-shortcut-download.png). This simulator already had the action installed from earlier testing. I did not replace it. The earlier clipboard test is recorded below.

The initial setup command was `/usr/bin/python3 scripts/background.py enable`. The original temporary Serve process relinquished 9443. The login item took it over. I tested a production `npm run build` automatic publish on the intermediate build. Re-registering the same job during development once returned Bootstrap failed 5. Retrying `launchctl bootstrap gui/$(id -u) "$HOME/Library/LaunchAgents/local.docnarrator.private.plist"` succeeded. I changed re-enabling to use kickstart for an unchanged configuration. That re-enable branch, disabling, a full Mac reboot and unattended login are unverified.

### Home Screen migration and lock

The simulator installed the archived green version with Safari's Add to Home Screen → Open as Web App. I added a five-sentence document and installed Kokoro in that app. On the first cold start with the new host it displayed green. A second cold start from the same icon opened black and kept the document and pack. On intermediate builds I reproduced a stale reader position on unlock and changed playback to resync with the media element. On the final upgrade, returning to the app showed the [approval prompt](docs/iphone-update.png). After approval [Settings](docs/iphone-black-settings.png) showed the final build, Dark, vertical scrolling and Check for updates. I tapped Play, locked on the first sentence, saw [0:08 on the lock screen](docs/iphone-black-lock.png), then saw [0:11 and sentence five](docs/iphone-black-finished.png) on return. I used Add document → Web link with the supplied arXiv PDF. One swipe in the original PDF reached [page 2 of 18](docs/iphone-black-scroll.png).

The test used a temporary loopback server with its root switched across releases. Commands included

```sh
PORT=4192 WEB_ROOT=.private/legacy-web node scripts/serve.mjs
xcrun simctl bootstatus 62ADEB08-D716-4CAB-8856-682AA0FBB594 -b
xcrun simctl openurl 62ADEB08-D716-4CAB-8856-682AA0FBB594 http://127.0.0.1:4192/
xcrun simctl terminate 62ADEB08-D716-4CAB-8856-682AA0FBB594 com.apple.webapp
xcrun simctl openurl 62ADEB08-D716-4CAB-8856-682AA0FBB594 "$NARRATOR_ORIGIN/Send%20to%20Doc%20Narrator.shortcut"
cd /tmp/dn-sign.jCw5IQ
./ui/axe tap -x 279 -y 167 --udid 62ADEB08-D716-4CAB-8856-682AA0FBB594
./ui/axe tap -x 200 -y 783 --udid 62ADEB08-D716-4CAB-8856-682AA0FBB594
./ui/axe button lock --udid 62ADEB08-D716-4CAB-8856-682AA0FBB594
./ui/axe button home --udid 62ADEB08-D716-4CAB-8856-682AA0FBB594
./ui/axe swipe --start-x 199 --start-y 869 --end-x 200 --end-y 225 --duration 0.25 --udid 62ADEB08-D716-4CAB-8856-682AA0FBB594
./ui/axe type 'https://arxiv.org/pdf/2606.23444' --udid 62ADEB08-D716-4CAB-8856-682AA0FBB594
./ui/axe swipe --start-x 188 --start-y 652 --end-x 190 --end-y 310 --duration 0.54 --udid 62ADEB08-D716-4CAB-8856-682AA0FBB594
```

### End-to-end results

The final client build passed type checking and offline build creation. Playwright reported `20 passed (2.6m)`. This includes two browsers exercising a deferred update, a deliberately incomplete release, offline reopen, successful approval and another offline reopen with the saved document. That test uses a separate local test server and two versions of the production page. Network errors were logged during offline tests. The installed packs ran offline, both live sentences used one media play call, and paired Kokoro preparation survived a reload. The optional Samantha renderer was corrected during this test cycle and exercised separately after the correction.

The first Mac fast-voice test produced an incomplete recording of about 38 minutes. A diagnostic with `swiftc -O scripts/Speech.swift -o .private/speech` and `.private/speech </tmp/dn-100lines.json | python3 /tmp/dn-time.py` found alternating zero-length cues. Duplicate terminal callbacks advanced the sentence counter. Ignoring duplicate completion signals increased the first 100 segments from 393 to 779 seconds. The host now rejects missing audio for a spoken segment. An earlier Chromium test also timed out waiting for the hidden mobile saved-audio label. The updated test checks for its presence before exercising the visible export action.

I recompiled and published the corrected Mac helper with `/usr/bin/python3 scripts/background.py publish`. The final `WEBKIT=1 RECORD=1 node tests/paper.mjs` run imported [the supplied SkyJEPA PDF](https://arxiv.org/pdf/2606.23444) through Web link, opened pages 1, 2, 5 and 9, selected the default fast Mac voice with paper narration enabled, submitted the paired job, reloaded the page while it ran and saved the result in 55.935 seconds including polling. This used WebKit on the same Mac over private HTTPS. It does not measure a physical phone transfer or phone-only synthesis.

There were 18 pages, 1,374 source segments and 603 retained segments. All retained segments had positive durations and all intentionally skipped segments had zero duration. WebKit then reloaded offline, exported the MP3, played through the first page break to sentence 42 and sought to the last sentence of the conclusion. It finished at 1:14:35. `afinfo test-results/SkyJEPA.mp3` reported 44,755,070 audio bytes and 4475.507 seconds. `cmp test-results/SkyJEPA.mp3 Recordings/SkyJEPA.mp3` passed and `afclip Recordings/SkyJEPA.mp3` reported no clipped samples. The corrected recording stays on the Mac outside the served folder and Git.

I did not listen through the entire recording, verify every pronunciation, run an uninterrupted 75-minute lock test, or access the user's physical phone. The paper filter can omit useful information and retain unwanted text. These tests establish cue coverage, sample playback and app state in the tested environments.

## Reader and narration release

Build `6b971cceaf90cfdf` was served on the existing private Tailscale HTTPS address. The existing iPhone launcher was already forwarding to port 4185. The local server was restarted in paired mode at that port without changing the phone URL. New iPhone launcher sessions use an independent loopback listener at port 4186 and preserve the private HTTPS port 9443.

```sh
npm install --no-audit --no-fund --save-optional onnxruntime-node@1.31.1
bash -n 'Install on iPhone.command'
bash -n 'Show Mac Code.command'
printf '\n' | './Show Mac Code.command' | grep -Eq '[0-9]{8}'
npm run check
node_modules/.bin/vite build --outDir .private/iphone-fix
node scripts/offline.mjs .private/iphone-fix
mv dist .private/pre-dictionary && mv .private/iphone-fix dist
curl -fsS "$NARRATOR_ORIGIN/sw.js" | head -c 44
TEST_URL="$NARRATOR_ORIGIN" npm test -- --reporter=line --output=/tmp/dn-final-iphone
```

The private origin variable held the existing Tailscale Serve HTTPS origin. The launchers passed syntax checks and the Mac helper displayed an eight-digit code. Type checking and production build passed. The private endpoint returned the release version above.

The final Playwright suite returned `18 passed (2.5m)`. Chromium and WebKit both exercised the 12-page vertical reader, page selection, single-page mode, appearance persistence, the update check, and offline import, audio and document management. Both used the actual Mac pairing helper over HTTPS, submitted three sentences, reloaded during the job, received the recording, disconnected, played all three sentences and exported the MP3. The phone-style tests installed both packs and ran offline speech, recording and Qwen. A separate 151-sentence run held the wake-lock promise open, observed progress beyond sentence one and canceled. It tested startup and cancellation only.

### Update and playback checks

The previous version initially opened in Light. An isolated Chromium profile imported a document on the existing HTTPS site, waited for the new worker, closed and reopened the site and displayed the same text in Dark. The new Settings update control also installed a staged update in Chromium and WebKit and retained Sepia. The first upgrade probe had checked before publication. The rerun waited for publication and worker installation. A test that classified all HTTPS requests as external needed to compare origins to handle the private HTTPS server. WebKit mouse coordinates also landed outside the page on the old and new releases, so the touch tests use actual tap events.

In the iPhone 17 Pro iOS 26.4 simulator, Safari initially loaded the previous light library. Closing and reopening Safari loaded Dark. I installed Kokoro on the simulator, entered five sentences and tried local preparation. The original run stalled and the new watchdog surfaced the error after 90 seconds. Providing the complete WASM buffer alone did not resolve it. A temporary browser diagnostic showed ONNX loading successfully and a TypeError from the pronunciation dictionary loader on a stream without an async iterator. With the compatibility implementation, that same diagnostic produced speech.

In the actual simulator reader, **Reading settings → Check for updates → Update and reopen** installed the final build, keeping the document and Kokoro pack. Tapping the local Prepare audio button then showed [progress through the five sentences](docs/iphone-preparing.png) and saved a 13-second recording. I started playback on sentence one and locked the simulator. After unlocking, it had reached sentence five at the end. On a second run I unlocked sooner and saw [sentence four playing at 0:09](docs/iphone-after-unlock.png). These are playback position and UI checks. I did not record the speaker output.

Commands used for the iOS checks included the following. The AXe testing utility was in the temporary test directory.

```sh
xcrun simctl bootstatus 62ADEB08-D716-4CAB-8856-682AA0FBB594 -b
xcrun simctl openurl 62ADEB08-D716-4CAB-8856-682AA0FBB594 http://127.0.0.1:4185/
xcrun simctl terminate 62ADEB08-D716-4CAB-8856-682AA0FBB594 com.apple.mobilesafari
xcrun simctl openurl 62ADEB08-D716-4CAB-8856-682AA0FBB594 http://127.0.0.1:4185/
cd /tmp/dn-sign.jCw5IQ
./ui/axe tap -x 266 -y 91 --udid 62ADEB08-D716-4CAB-8856-682AA0FBB594
./ui/axe tap -x 200 -y 664 --udid 62ADEB08-D716-4CAB-8856-682AA0FBB594
./ui/axe tap -x 200 -y 664 --udid 62ADEB08-D716-4CAB-8856-682AA0FBB594
./ui/axe tap -x 251 -y 752 --udid 62ADEB08-D716-4CAB-8856-682AA0FBB594
./ui/axe swipe --start-x 209 --start-y 703 --end-x 213 --end-y 181 --duration 0.35 --udid 62ADEB08-D716-4CAB-8856-682AA0FBB594
./ui/axe tap -x 200 -y 670 --udid 62ADEB08-D716-4CAB-8856-682AA0FBB594
./ui/axe tap -x 200 -y 708 --udid 62ADEB08-D716-4CAB-8856-682AA0FBB594
./ui/axe button lock --udid 62ADEB08-D716-4CAB-8856-682AA0FBB594
./ui/axe button home --udid 62ADEB08-D716-4CAB-8856-682AA0FBB594
./ui/axe swipe --start-x 199 --start-y 870 --end-x 200 --end-y 225 --duration 0.22 --udid 62ADEB08-D716-4CAB-8856-682AA0FBB594
xcrun simctl io 62ADEB08-D716-4CAB-8856-682AA0FBB594 screenshot /tmp/dn-shortcut.png
xcrun simctl shutdown 62ADEB08-D716-4CAB-8856-682AA0FBB594
```

No physical iPhone, long-book completion, lock-screen control buttons, new Finder launch of the private tunnel or installed Home Screen mode was verified. The Mac path was exercised over the already running private tunnel from browser profiles on the Mac. The simulator used localhost for the on-device test. A short native renderer benchmark took 2.75 seconds including startup for 9.1 seconds of audio. It does not predict performance on a full book.

## Prior local sharing release

The Mac launcher previously served build `7f2e1e55bc7a1e86` on port 4185. Commands run in the web project included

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
