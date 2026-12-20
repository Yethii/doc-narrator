#!/bin/bash
cd "$(dirname "$0")" || exit 1
export PATH="/usr/local/bin:/opt/homebrew/bin:$PATH"
node scripts/show-code.mjs
echo 'Press Return to close.'
read -r _
