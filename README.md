![License](https://img.shields.io/github/license/DK6v/amneziawg-gnome-extension?labelColor=303030&color=2dba4e)
# AmneziaWG Gnome Shell Extension

A GNOME Shell extension that lists your **AmneziaWG** profiles in the top bar and lets
you connect/disconnect each one with a toggle switch (via `awg-quick@.service`).

This is a fork that modernizes the original extension: it is ported to the GNOME 45+
ESM platform, replaces the single on/off button with a **profile picker menu**, and
ships a **portable installer** that works across distributions.

> [!IMPORTANT]
> Requires the [AmneziaWG Kernel Module](https://github.com/amnezia-vpn/amneziawg-linux-kernel-module)
> and [AmneziaWG Tools](https://github.com/amnezia-vpn/amneziawg-tools) to be installed.

## Features

- **Profile menu** — every `*.conf` in the AmneziaWG config directory appears in the panel menu.
- **Per-profile switch** — flip a profile on to start its connection, off to stop it.
- **Per-profile edit** — a pencil icon on each profile opens its `.conf` in GNOME Text Editor (prompts for authentication).
- **Auto-discovery** — profiles are detected automatically; no interface name to configure.
- **Live state** — the panel icon and switches reflect which profiles are currently active.
- Customizable icons for active/inactive states (dark and light themes) and adjustable icon size.

## Screenshot

![Screenshot](images/screenshot-panel.png)

## Versions

> [!NOTE]
> The `master` branch always has the latest `Version Name`.

| Version Name | Version | Gnome Shell Support | Notes                              |
|--------------|---------|---------------------|------------------------------------|
| 2.0.0        | 5       | 45 – 48             | ESM port + profile menu (this fork)|
| 1.4.0        | 4       | 40 – 44             | Legacy — original single-toggle button |

## Installation

### 1. Get the extension

```bash
git clone https://github.com/DK6v/amneziawg-gnome-extension.git
cd amneziawg-gnome-extension
```

### 2. Run the installer

The installer is portable — it needs no build tools (`make`/`jq`/`zip`), only
`glib-compile-schemas` (shipped with GLib on every GNOME system).

```bash
./install.sh
```

It will:

1. Copy the extension into `~/.local/share/gnome-shell/extensions/amneziawg@amnezia-vpn/`.
2. Compile the GSettings schema.
3. Offer to install the scoped sudo rule (see [Permissions](#permissions)).
4. Enable the extension.

### 3. Reload GNOME Shell

- **Wayland**: log out and log back in.
- **X11**: press `Alt + F2`, type `r`, and hit `Enter`.

Then, if it isn't already enabled:

```bash
gnome-extensions enable amneziawg@amnezia-vpn
```

### Uninstall

```bash
./uninstall.sh
```

## Permissions

Bringing an AmneziaWG tunnel up needs root, so the extension runs a small, fixed set
of commands through `sudo`. To toggle profiles without typing your password each time,
`install.sh` can drop a **scoped** rule into `/etc/sudoers.d/awg-toggle`:

```
<user> ALL=(root) NOPASSWD: /usr/bin/ls -1 /etc/amnezia/amneziawg, \
    /usr/bin/systemctl start awg-quick@*, \
    /usr/bin/systemctl stop awg-quick@*, \
    /usr/bin/systemctl restart awg-quick@*
```

This grants **only** these commands — not general root access:

| Command | Why |
|---|---|
| `ls -1 /etc/amnezia/amneziawg` | list available profiles (the dir is root-only) |
| `systemctl start awg-quick@<profile>` | connect a profile |
| `systemctl stop awg-quick@<profile>` | disconnect a profile |
| `systemctl restart awg-quick@<profile>` | reserved for future use |

Checking whether a profile is active (`systemctl is-active`) needs no privileges and
runs without sudo.

**Editing** is intentionally *not* covered by this rule. The pencil icon opens the
config in GNOME Text Editor via the GVFS `admin://` backend
(`gnome-text-editor --standalone admin:///etc/amnezia/amneziawg/<profile>.conf`),
which prompts for authentication through polkit each time — so editing a config
always requires your password.

> [!NOTE]
> If you skip this rule, the menu will show "No profiles found" because it cannot read
> the root-only config directory. Re-run `./install.sh` to add it later.

## Configuration

Open the extension preferences (GNOME Extensions app) to configure:

- **Icon Size** — size of the panel icon.
- **Icon Theme** — dark or light icons.

## AmneziaWG client setup

### Install AmneziaWG

Follow the [official instructions](https://github.com/amnezia-vpn/amneziawg-linux-kernel-module/blob/master/README.md#installation)
to install **AmneziaWG**.

### Install configuration files

- Configuration directory: `/etc/amnezia/amneziawg/`
- File name format: `<profile>.conf` (the `<profile>` part is shown in the menu)
- Permissions: root-readable

Each `.conf` file becomes a switch in the menu. You can have as many as you like.

## Privacy & Security

This extension does **not** collect, transmit, or "phone home" any data, statistics, or
telemetry. It operates entirely on the local host.

The code was inspected to confirm this:

- **No networking.** There are no HTTP, socket, DNS, WebSocket, or any other network
  APIs anywhere in the source (`Soup`, `fetch`, `Gio.Socket`, etc. are all absent).
- **No telemetry/analytics.** No tracking, beacons, uploads, or usage statistics.
- **No obfuscation.** The code is plain, readable JavaScript — no `eval`, no encoded or
  minified blobs, no remote/third-party imports (only standard GNOME platform modules).
- **Only local commands.** The single privileged action is listing and starting/stopping
  local `awg-quick@` systemd services (see [Permissions](#permissions)). Nothing reads
  your keys or config contents, and nothing leaves the machine.
- **Injection-safe.** Commands are passed as argument arrays (never a shell string), so
  profile file names cannot inject additional commands.

The entire extension is a handful of small files — you are encouraged to read
[`extension.js`](extension.js), [`prefs.js`](prefs.js), and
[`gsettingsManager.js`](gsettingsManager.js) yourself to verify the above.

## License

This project is licensed under the GPL-2.0 License. See the [LICENSE](LICENSE) file for details.

## Contribution

Feel free to open issues or submit pull requests to improve this extension.
