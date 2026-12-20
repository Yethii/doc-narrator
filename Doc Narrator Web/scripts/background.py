"""Install or refresh the local Mac reader without depending on a mounted project drive."""
import json
import os
import platform
import plistlib
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

home = Path.home()
base = home / "Library/Application Support/Doc Narrator Web"
label = "local.docnarrator.private"
plist = home / "Library/LaunchAgents" / (label + ".plist")
domain = "gui/" + str(os.getuid())
project = Path(__file__).resolve().parent.parent
mode = sys.argv[1]
os.umask(0o077)


def launch(*args, check=True):
    return subprocess.run(["launchctl", *args], check=check, stdout=subprocess.DEVNULL,
                          stderr=None if check else subprocess.DEVNULL)


def publish():
    source = project / "dist"
    release = json.loads((source / "release.json").read_text())["version"]
    with tempfile.TemporaryDirectory(dir=base) as tmp:
        folder = Path(tmp) / "dist"
        shutil.copytree(source, folder, ignore=shutil.ignore_patterns(".*"))
        for name in ["scripts/serve.mjs", "scripts/mac-audio.mjs", "scripts/mac-worker.mjs",
                     "scripts/private.mjs", "scripts/fast-audio.mjs", "src/audio/render.mjs", "src/vocab.json"]:
            (base / name).parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(project / name, base / name)
        if shutil.which("swiftc"):
            binary = Path(tmp) / "speech"
            build = subprocess.run(["swiftc", "-O", str(project / "scripts/Speech.swift"), "-o", str(binary)])
            if not build.returncode:
                binary.replace(base / "scripts/speech")
        arch = "arm64" if platform.machine() == "arm64" else "x64"
        for module in ["onnxruntime-node", "onnxruntime-common", "phonemizer", "@breezystack/lamejs"]:
            src = project / "node_modules" / module
            if not src.exists():
                continue
            dest = base / "node_modules" / module
            dest.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(src / "package.json", dest / "package.json")
            for part in ["dist", "bin/napi-v6/darwin/" + arch]:
                if (src / part).is_dir():
                    shutil.copytree(src / part, dest / part, dirs_exist_ok=True,
                                    ignore=shutil.ignore_patterns(".*","*.map"))
        target = base / ("build-" + release)
        if not target.exists():
            folder.rename(target)
        link = Path(tmp) / "current"
        link.symlink_to(target)
        link.replace(base / "dist")
        for old in base.glob("build-*"):
            if old != target and old.is_dir() and not old.is_symlink():
                shutil.rmtree(old)
    print("Published Doc Narrator", release)


if mode == "disable":
    if plist.exists():
        launch("bootout", domain + "/" + label, check=False)
        plist.unlink()
    print("Automatic private hosting disabled. Local builds retained.")
elif mode == "publish":
    if plist.exists():
        publish()
elif mode == "enable":
    node = shutil.which("node")
    tailscale = shutil.which("tailscale")
    if not node or not tailscale:
        sys.exit("Node and Tailscale are required.")
    state = json.loads(subprocess.check_output([tailscale, "status", "--json"]))
    origin = "https://" + state["Self"]["DNSName"].rstrip(".") + ":9443"
    base.mkdir(parents=True, exist_ok=True)
    publish()
    plist.parent.mkdir(parents=True, exist_ok=True)
    config = dict(Label=label, ProgramArguments=[node, str(base / "scripts/private.mjs"), tailscale],
                  WorkingDirectory=str(base), EnvironmentVariables=dict(NARRATOR_ORIGIN=origin,PORT="4186"),
                  RunAtLoad=True, KeepAlive=True, ThrottleInterval=15,
                  StandardErrorPath=str(base / "errors.log"))
    loaded = launch("print", domain + "/" + label, check=False).returncode == 0
    if loaded and plist.exists() and plistlib.loads(plist.read_bytes()) == config:
        launch("kickstart", "-k", domain + "/" + label)
    else:
        if loaded:
            launch("bootout", domain + "/" + label)
        plist.write_bytes(plistlib.dumps(config))
        # launchd may still be releasing the previous label after bootout.
        for attempt in range(6):
            if launch("bootstrap", domain, str(plist), check=attempt==5).returncode == 0:
                break
            time.sleep(1)
    print("Automatic private hosting enabled for this login.")
else:
    sys.exit("Expected enable, publish or disable.")
