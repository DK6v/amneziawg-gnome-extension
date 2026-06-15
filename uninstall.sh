#!/usr/bin/env bash
#
# Remove the AmneziaWG GNOME Shell extension and its sudoers rule.
#
set -euo pipefail

SRC_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SUDOERS_FILE="/etc/sudoers.d/awg-toggle"

UUID="$(sed -n 's/.*"uuid"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$SRC_DIR/metadata.json")"
[ -n "$UUID" ] || { echo "error: could not read uuid from metadata.json" >&2; exit 1; }

EXT_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/gnome-shell/extensions/$UUID"

if command -v gnome-extensions >/dev/null 2>&1; then
    gnome-extensions disable "$UUID" 2>/dev/null || true
fi

rm -rf "$EXT_DIR"
echo "Removed $EXT_DIR"

if [ -f "$SUDOERS_FILE" ]; then
    read -r -p "Also remove the sudoers rule $SUDOERS_FILE? [y/N] " reply
    if [ "${reply:-N}" = "y" ] || [ "${reply:-N}" = "Y" ]; then
        sudo rm -f "$SUDOERS_FILE"
        echo "Removed $SUDOERS_FILE"
    fi
fi

echo "Done. Reload GNOME Shell (log out/in on Wayland) to fully unload."
