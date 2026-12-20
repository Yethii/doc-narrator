#!/bin/bash
# Starts a temporary private HTTPS address only when the user runs this file.
set -euo pipefail
cd "$(dirname "$0")"
export PATH="$HOME/.local/bin:/usr/local/bin:/opt/homebrew/bin:$PATH"
command -v tailscale >/dev/null || { echo "Connect this Mac and your iPhone to Tailscale first."; exit 1; }
if [[ -e "$HOME/Library/LaunchAgents/local.docnarrator.private.plist" ]]; then
  echo "Doc Narrator runs automatically at login. Your iPhone address is"
  tailscale status --json | node -pe '"https://" + JSON.parse(require("fs").readFileSync(0,"utf8")).Self.DNSName.replace(/\.$/,"") + ":9443/"'
  echo "For first-time Mac narration pairing, open Show Mac Code.command."
  read -rp "Press Return to close. The private host will stay on." || true
  exit 0
fi
tailscale serve status --json | node -e '
let data=""
process.stdin.on("data",c=>data+=c)
process.stdin.on("end",()=>{
 const state=JSON.parse(data)||{}
 if(state.TCP?.["9443"]||Object.keys(state.Web||{}).some(name=>name.endsWith(":9443"))){
  console.error("Port 9443 is already in use. If Doc Narrator is open, use Show Mac Code.command for the current code.")
  process.exit(1)
 }
})'
dns=$(tailscale status --json | node -e 'let d="";process.stdin.on("data",c=>d+=c).on("end",()=>console.log(JSON.parse(d).Self.DNSName.replace(/\.$/,"")))')
export NARRATOR_ORIGIN="https://$dns:9443"
export PORT=4186
node scripts/serve.mjs &
server=$!
trap 'kill "$server" 2>/dev/null || true' EXIT
sleep 0.4
kill -0 "$server" || { echo 'Could not start the private server. Close the previous window and try again.'; exit 1; }
curl --retry 5 --retry-delay 1 --retry-connrefused --fail -sI http://127.0.0.1:4186/ | grep -qi '^X-Doc-Narrator: local' || { echo 'The local reader did not start.'; exit 1; }
echo 'Open the HTTPS address below in Safari on your iPhone with Tailscale connected.'
echo 'Share → Add to Home Screen. Launch from Home Screen. Wait for Offline ready.'
echo 'Keep this window open for Prepare on Mac. Install optional models for phone-only use.'
caffeinate -i -w "$server" &
echo 'Keep this window open during installation. Press Control-C to stop private sharing.'
tailscale serve --https=9443 http://127.0.0.1:4186
