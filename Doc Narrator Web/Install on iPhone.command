#!/bin/bash
# Starts a temporary private HTTPS address only when the user runs this file.
set -euo pipefail
cd "$(dirname "$0")"
export PATH="$HOME/.local/bin:/usr/local/bin:/opt/homebrew/bin:$PATH"
command -v tailscale >/dev/null || { echo "Connect this Mac and your iPhone to Tailscale first."; exit 1; }
tailscale serve status --json | node -e '
let data=""
process.stdin.on("data",c=>data+=c)
process.stdin.on("end",()=>{
 const state=JSON.parse(data)||{}
 if(state.TCP?.["9443"]||Object.keys(state.Web||{}).some(name=>name.endsWith(":9443"))){
  console.error("Private port 9443 is already in use. No changes were made.")
  process.exit(1)
 }
})'
export PORT=4185
node scripts/serve.mjs &
server=$!
trap 'kill "$server" 2>/dev/null || true' EXIT
curl --retry 5 --retry-delay 1 --retry-connrefused --fail -sI http://127.0.0.1:4185/ | grep -qi '^X-Doc-Narrator: local' || { echo 'The local reader did not start.'; exit 1; }
echo 'Open the HTTPS address below in Safari on your iPhone with Tailscale connected.'
echo 'Share → Add to Home Screen. Launch from Home Screen. Wait for Offline ready.'
echo 'In the menu, install both Offline models, then test with Airplane Mode.'
echo 'Keep this window open during installation. Press Control-C to stop private sharing.'
tailscale serve --https=9443 http://127.0.0.1:4185
