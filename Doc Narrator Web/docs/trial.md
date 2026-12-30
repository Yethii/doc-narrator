# Doc Narrator Web RC1.1

Build `66c6110197fa0e15` fixes overlapping artwork and text during playback in both library layouts and includes the 24-hour Mac pickup change.

Earlier test build `44cba2b81321b3ee` allows 24 hours for encrypted pickup after Mac preparation ends. After **Mac started**, lock the device or switch apps. Reopen the same app to collect the audio before restarting the Mac host. On-device preparation requires the app in front.

Earlier build `cc4fadde6be16a43` adds resumable Mac audio. Keep the same installed app open for continuous saves. In **Process on Mac**, compare the saved count with the generated count. After an interruption choose **Resume on Mac**. Check a complete book and locked-screen pickup on real hardware before promoting this candidate.

Earlier build `7686ca4bbc0d81b2` retains the opaque toolbar and restores the original PDF reading area. Verify toolbar clarity in both orientations.

Earlier build `bf2118d140d35a22` added long-book Mac preparation to RC1. Verify a full book on your own device before promotion. The earlier RC1 identifiers below describe the initial bundle.

**Testing required before stable release.** The six changes below ship together in candidate `c0207d489ed080ea`. The installed app checks for a release and asks for approval. Choose **Later** to keep the current version. The older app displays its usual update prompt. After accepting, check **Settings** for **Doc Narrator RC1 · c0207d48**.

The known working fallback is `fallback-web-d4ec4e75` at `d180767`, build `d4ec4e75c2921998`. This matches the private host before the trial. The user confirmed that lock-screen playback was working. We could not remotely inspect the phone's cached version.

## Phone acceptance checklist

Use an existing Home Screen installation. Keep the same origin and preserve website data. Do not reinstall or clear storage.

- [ ] Check existing documents, positions, notes, saved MP3s, pairing and offline model availability after updating.
- [ ] Try the [library](library-next.md) filters, grid, favorites and resume. **Downloaded** includes sample and prepared recordings.
- [ ] Jump from a PDF page or Word heading to a search result, then return while playing. Check the playback position.
- [ ] Switch to **Listen**, seek, rotate and return. Play a saved recording through several sentences while locked. Repeat with the usual live voice and compare with the fallback.
- [ ] Import an unprotected EPUB offline, navigate chapters, play across a chapter boundary and export the original. Protected and image-only books remain copies.
- [ ] Try a pronunciation change in live speech and both preparation modes. Check that old MP3s still play. Unchanged legacy phone drafts should resume. Edits affecting the spoken text may restart a draft after reload.
- [ ] Export TXT, SRT and VTT for a saved recording and compare with playback. These files contain document text. Keep them private.
- [ ] Check a long real research paper and a new share from Shortcuts. Confirm no clipping or blocked controls on the phone.

Keep this candidate in testing until the phone checks pass and the owner accepts the result. Do not promote automatically.

## Restoring the private host

The release operator kept a separate local copy of the previously served web bundle outside the rotating build folders. To offer that bundle again on the same private host, run the following on the hosting Mac. The switch affects every device using that host. It does not erase client storage or rewind document changes.

```sh
cd "$HOME/Library/Application Support/Doc Narrator Web" || exit 1
python3 - <<'PY'
from pathlib import Path
import json, tempfile
root = Path.cwd()
saved = root / 'fallback-d4ec4e75c2921998'
assert json.loads((saved/'release.json').read_text())['version'] == 'd4ec4e75c2921998'
assert (root/'dist').is_symlink()
with tempfile.TemporaryDirectory(dir=root) as folder:
    link = Path(folder)/'previous'
    link.symlink_to(saved)
    link.replace(root/'dist')
PY
```

On the phone use **Settings → Check for updates → Update and reopen**. Verify **d4ec4e75**. This is an app rollback only. The old reader lacks the new EPUB parser and pronunciation editor. Export essential originals and recordings before testing. The Git fallback tag preserves the source separately from the local bundle and optional models.
