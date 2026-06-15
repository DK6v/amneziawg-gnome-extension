import GObject from 'gi://GObject';
import St from 'gi://St';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Clutter from 'gi://Clutter';

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import {GsettingsManager} from './gsettingsManager.js';

const CONFIG_DIR = '/etc/amnezia/amneziawg';

/**
 * Run a command synchronously. Used only for fast, non-blocking queries
 * (listing profiles, checking unit state).
 * @returns {{ok: boolean, stdout: string, stderr: string}}
 */
function runSync(argv) {
    try {
        const [, stdout, stderr, status] = GLib.spawn_sync(
            null,
            argv,
            null,
            GLib.SpawnFlags.SEARCH_PATH,
            null
        );
        const decoder = new TextDecoder();
        return {
            ok: status === 0,
            stdout: decoder.decode(stdout ?? new Uint8Array()),
            stderr: decoder.decode(stderr ?? new Uint8Array()),
        };
    } catch (e) {
        return { ok: false, stdout: '', stderr: String(e) };
    }
}

/**
 * Run a command asynchronously so the shell never blocks while a service
 * is starting/stopping.
 * @param {string[]} argv
 * @param {(ok: boolean, stdout: string, stderr: string) => void} [onDone]
 */
function runAsync(argv, onDone) {
    try {
        const proc = Gio.Subprocess.new(
            argv,
            Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_PIPE
        );
        proc.communicate_utf8_async(null, null, (p, res) => {
            try {
                const [, stdout, stderr] = p.communicate_utf8_finish(res);
                onDone?.(p.get_successful(), stdout ?? '', stderr ?? '');
            } catch (e) {
                onDone?.(false, '', String(e));
            }
        });
    } catch (e) {
        onDone?.(false, '', String(e));
    }
}

/** List available AmneziaWG profiles (config file basenames, sorted). */
function listProfiles() {
    const res = runSync(['sudo', '-n', 'ls', '-1', CONFIG_DIR]);
    if (!res.ok)
        return [];
    return res.stdout
        .split('\n')
        .map(s => s.trim())
        .filter(s => s.endsWith('.conf'))
        .map(s => s.slice(0, -'.conf'.length))
        .sort();
}

/** Whether the awg-quick service for the given profile is currently active. */
function isProfileActive(profile) {
    const res = runSync(['systemctl', 'is-active', `awg-quick@${profile}`]);
    return res.stdout.trim() === 'active';
}

function startProfile(profile, onDone) {
    runAsync(['sudo', '-n', 'systemctl', 'start', `awg-quick@${profile}`], onDone);
}

function stopProfile(profile, onDone) {
    runAsync(['sudo', '-n', 'systemctl', 'stop', `awg-quick@${profile}`], onDone);
}

const EDITOR = 'gnome-text-editor';

/**
 * Open a root-owned config file in the GNOME text editor via the GVFS
 * `admin://` backend, which uses polkit to prompt for authentication.
 * No sudo rule is involved — the user authenticates each time.
 * @returns {string|null} an error message, or null on success.
 */
function editConfig(profile) {
    if (!GLib.find_program_in_path(EDITOR))
        return `${EDITOR} is not installed.`;
    runAsync([EDITOR, '--standalone', `admin://${CONFIG_DIR}/${profile}.conf`], (ok, _out, err) => {
        if (!ok)
            Main.notifyError('AmneziaWG', `Editor could not open the config: ${err.trim()}`);
    });
    return null;
}

const AmneziaWGIndicator = GObject.registerClass(
    class AmneziaWGIndicator extends PanelMenu.Button {
        _init(extension) {
            super._init(0.5, 'AmneziaWG');
            this._extension = extension;
            this._gsm = extension._gsettingsManager;

            this._icon = new St.Icon({
                gicon: Gio.icon_new_for_string(this._iconPath(false)),
                icon_size: this._gsm.getValue('icon-size'),
                style_class: 'system-status-icon',
            });
            this.add_child(this._icon);

            // Rebuild the profile list every time the menu is opened so it
            // reflects the current set of configs and their live state.
            this.menu.connect('open-state-changed', (_menu, open) => {
                if (open)
                    this._rebuildMenu();
            });

            // Re-apply the icon (size/theme) on settings changes using the
            // cached active state — avoids a blocking profile rescan here.
            this._anyActive = false;
            this._settingsChangedId = this._gsm.settings.connect(
                'changed', () => this._updateIcon(this._anyActive));

            this._rebuildMenu();
        }

        _iconPath(active) {
            const theme = this._gsm.getValue('manual-theme') === 'dark' ? 'dark' : 'light';
            return `${this._extension.path}/icons/${active ? 'active-' : 'inactive-'}${theme}.png`;
        }

        _updateIcon(anyActive) {
            this._anyActive = anyActive;
            this._icon.gicon = Gio.icon_new_for_string(this._iconPath(anyActive));
            this._icon.icon_size = this._gsm.getValue('icon-size');
        }

        _refreshIcon() {
            if (this._destroyed)
                return;
            const anyActive = listProfiles().some(p => isProfileActive(p));
            this._updateIcon(anyActive);
        }

        _rebuildMenu() {
            this.menu.removeAll();

            // Title header (icon + larger bold label), so the menu is never empty.
            const header = new PopupMenu.PopupBaseMenuItem({
                reactive: false,
                can_focus: false,
                style_class: 'amneziawg-header',
            });
            header.add_child(new St.Icon({
                gicon: Gio.icon_new_for_string(this._iconPath(true)),
                icon_size: 24,
                y_align: Clutter.ActorAlign.CENTER,
                style: 'margin-right: 10px;',
            }));
            header.add_child(new St.Label({
                text: 'AmneziaWG Connections',
                y_align: Clutter.ActorAlign.CENTER,
                style: 'font-size: 1.25em; font-weight: bold;',
            }));
            this.menu.addMenuItem(header);
            this.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());

            const profiles = listProfiles();
            if (profiles.length === 0) {
                const item = new PopupMenu.PopupMenuItem(
                    `No profiles found in ${CONFIG_DIR}.\nAdd an AmneziaWG .conf file there.`,
                    { reactive: false, can_focus: false }
                );
                item.label.clutter_text.line_wrap = true;
                this.menu.addMenuItem(item);
                this._addSettingsItem();
                this._updateIcon(false);
                return;
            }

            let anyActive = false;
            for (const profile of profiles) {
                const active = isProfileActive(profile);
                if (active)
                    anyActive = true;

                // A switch per profile: on => service running, off => stopped.
                const item = new PopupMenu.PopupSwitchMenuItem(profile, active);
                item.connect('toggled', (_item, state) => this._setProfile(profile, state, item));

                // Per-profile edit (pencil) icon that opens its .conf file.
                // Expand the label and not the switch container, so the edit
                // icon and switch group together at the trailing (right) edge.
                item.label.x_expand = true;
                item._statusBin.x_expand = false;
                const editButton = new St.Button({
                    style_class: 'amneziawg-edit-button',
                    child: new St.Icon({
                        icon_name: 'document-edit-symbolic',
                        icon_size: 16,
                    }),
                    y_align: Clutter.ActorAlign.CENTER,
                    can_focus: true,
                });
                editButton.connect('clicked', () => {
                    this.menu.close();
                    this._editProfile(profile);
                });
                // Order the row as: label … [edit] [switch], keeping the
                // primary switch control aligned at the trailing edge (HIG).
                item.insert_child_below(editButton, item._statusBin);

                this.menu.addMenuItem(item);
            }

            this._addSettingsItem();
            this._updateIcon(anyActive);
        }

        // A "Settings" entry below the connection list that opens preferences.
        _addSettingsItem() {
            this.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
            const settings = new PopupMenu.PopupMenuItem('Settings');
            settings.connect('activate', () => this._extension.openPreferences());
            this.menu.addMenuItem(settings);
        }

        // Open the profile's config file in GNOME Text Editor (admin:// backend).
        _editProfile(profile) {
            const err = editConfig(profile);
            if (err)
                Main.notifyError('AmneziaWG', `Could not open ${profile}.conf: ${err}`);
        }

        // Start or stop the profile to match the switch state.
        _setProfile(profile, state, item) {
            const onDone = (ok, _out, err) => {
                if (this._destroyed)
                    return;
                if (!ok) {
                    Main.notifyError('AmneziaWG',
                        `Failed to ${state ? 'start' : 'stop'} ${profile}: ${err.trim()}`);
                    // Revert the switch to reflect reality (the item may have
                    // been recreated by a menu rebuild — ignore if so).
                    try {
                        item.setToggleState(!state);
                    } catch (_e) {}
                }
                this._refreshIcon();
            };

            if (state)
                startProfile(profile, onDone);
            else
                stopProfile(profile, onDone);
        }

        destroy() {
            this._destroyed = true;
            if (this._settingsChangedId) {
                this._gsm.settings.disconnect(this._settingsChangedId);
                this._settingsChangedId = null;
            }
            super.destroy();
        }
    }
);

export default class AmneziaWGExtension extends Extension {
    enable() {
        this._gsettingsManager = new GsettingsManager(this.getSettings());
        this._indicator = new AmneziaWGIndicator(this);
        Main.panel.addToStatusArea('amneziawg-indicator', this._indicator);
    }

    disable() {
        if (this._indicator) {
            this._indicator.destroy();
            this._indicator = null;
        }
        this._gsettingsManager = null;
    }
}
