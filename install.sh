#!/usr/bin/env bash
#
# Portable installer for the AmneziaWG GNOME Shell extension.
# Works on any distro with GNOME — no make/jq/zip required.
#
# Steps:
#   1. Copy the extension into ~/.local/share/gnome-shell/extensions/<uuid>/
#   2. Compile the GSettings schema
#   3. (optional) Install a scoped passwordless-sudo rule for the current user
#   4. Enable the extension
#
set -euo pipefail

SRC_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# Must match CONFIG_DIR in extension.js (the extension reads this fixed path).
CONFIG_DIR="/etc/amnezia/amneziawg"
SUDOERS_FILE="/etc/sudoers.d/awg-toggle"
AWG_USER="$(id -un)"

# --- read the uuid from metadata.json without needing jq ----------------------
UUID="$(sed -n 's/.*"uuid"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$SRC_DIR/metadata.json")"
[ -n "$UUID" ] || { echo "error: could not read uuid from metadata.json" >&2; exit 1; }

EXT_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/gnome-shell/extensions/$UUID"

echo "Installing '$UUID' -> $EXT_DIR"

# --- 1. copy files ------------------------------------------------------------
mkdir -p "$EXT_DIR/schemas" "$EXT_DIR/icons"
cp "$SRC_DIR"/extension.js "$SRC_DIR"/prefs.js "$SRC_DIR"/gsettingsManager.js \
   "$SRC_DIR"/stylesheet.css "$SRC_DIR"/metadata.json "$SRC_DIR"/README.md \
   "$SRC_DIR"/LICENSE "$EXT_DIR/"
cp "$SRC_DIR"/icons/* "$EXT_DIR/icons/"
cp "$SRC_DIR"/schemas/*.gschema.xml "$EXT_DIR/schemas/"

# --- 2. compile schema --------------------------------------------------------
if command -v glib-compile-schemas >/dev/null 2>&1; then
    glib-compile-schemas "$EXT_DIR/schemas"
    echo "Schema compiled."
else
    echo "warning: glib-compile-schemas not found; settings may not load." >&2
fi

# --- 3. permissions (optional) ------------------------------------------------
LS_BIN="$(command -v ls || echo /usr/bin/ls)"
SYSTEMCTL_BIN="$(command -v systemctl || echo /usr/bin/systemctl)"

echo
echo "The extension lists and toggles AmneziaWG profiles, which needs root."
echo "It can install a scoped passwordless-sudo rule for user '$AWG_USER':"
echo "  $LS_BIN -1 $CONFIG_DIR"
echo "  $SYSTEMCTL_BIN start|stop|restart awg-quick@*"
echo "(Editing a profile uses the editor's admin:// backend and prompts for a password.)"
read -r -p "Install this sudoers rule now? [y/N] " reply || reply=""
if [ "${reply:-N}" = "y" ] || [ "${reply:-N}" = "Y" ]; then
    tmp="$(mktemp)"
    {
        echo "# Installed by amneziawg-gnome-extension install.sh"
        echo "$AWG_USER ALL=(root) NOPASSWD: $LS_BIN -1 $CONFIG_DIR, $SYSTEMCTL_BIN start awg-quick@*, $SYSTEMCTL_BIN stop awg-quick@*, $SYSTEMCTL_BIN restart awg-quick@*"
    } > "$tmp"
    if sudo visudo -cf "$tmp"; then
        sudo install -m 0440 -o root -g root "$tmp" "$SUDOERS_FILE"
        echo "Installed $SUDOERS_FILE"
    else
        echo "error: sudoers syntax check failed; not installed." >&2
    fi
    rm -f "$tmp"
else
    echo "Skipped. The profile list will be empty until the rule is installed."
fi

# --- 4. enable ----------------------------------------------------------------
echo
if command -v gnome-extensions >/dev/null 2>&1; then
    gnome-extensions enable "$UUID" 2>/dev/null \
        && echo "Extension enabled." \
        || echo "Could not enable yet — GNOME Shell must reload first (see below)."
fi

echo
echo "Done. To load the new code, reload GNOME Shell:"
echo "  - Wayland: log out and back in"
echo "  - X11:     Alt+F2, type 'r', Enter"
echo "Then (if not already): gnome-extensions enable $UUID"
