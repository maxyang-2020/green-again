#!/bin/sh
# Puts pictures from shots/ side by side. Usage: tools/sheet.sh <columns> <width of each> <name> …   Result: shots/sheet.png
cols=$1; w=$2; shift 2; cd "$(dirname "$0")/../shots" || exit 1
{ echo "<body style='margin:0;display:grid;grid-template-columns:repeat($cols,1fr);gap:4px'>"; for n in "$@"; do echo "<img src='$n.png' style='width:100%'>"; done; } > sheet.html
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless --allow-file-access-from-files --window-size=$((cols * w)),${H:-1300} --screenshot="$PWD/sheet.png" "file://$PWD/sheet.html" 2>/dev/null
