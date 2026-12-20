#!/bin/bash
cd "$(dirname "$0")" || exit 1
export PATH="/usr/local/bin:/opt/homebrew/bin:$PATH"
if [[ -S "$HOME/Library/Application Support/Doc Narrator Web/pair-4186.sock" ]]; then
  echo "iPhone and iPad · Doc Narrator on Tailscale"
fi
node scripts/show-code.mjs
if [[ -S "$HOME/Library/Application Support/Doc Narrator Web/pair-4186.sock" && -S "$HOME/Library/Application Support/Doc Narrator Web/pair-4185.sock" ]]; then
  echo "For the separate Mac browser on port 4185 only"
  node scripts/show-code.mjs 4185
fi
echo 'Press Return to close.'
read -r _
