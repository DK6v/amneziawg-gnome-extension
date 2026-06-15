import Gtk from 'gi://Gtk';

import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {GsettingsManager} from './gsettingsManager.js';

/**
 * Creates a labeled widget (label + child) inside a horizontal box.
 * @param {string} labelText - The text for the label.
 * @param {Gtk.Widget} widget - The widget to pair with the label.
 * @returns {Gtk.Box} - The labeled container.
 */
function _createLabeledWidget(labelText, widget) {
    const box = new Gtk.Box({ orientation: Gtk.Orientation.HORIZONTAL, spacing: 10 });

    const label = new Gtk.Label({
        label: labelText,
        halign: Gtk.Align.START,
        hexpand: true
    });

    box.append(label);
    box.append(widget);

    return box;
}

/**
 * Creates a ComboBox with predefined options and binds it to a setting.
 * @param {string} labelText - The text for the label.
 * @param {string} settingKey - The key for the setting to bind.
 * @param {Object[]} options - Array of { id, label } objects for ComboBox options.
 * @returns {Gtk.Box} - The labeled ComboBox container.
 */
function _createLabeledComboBox(gsettingsManager, labelText, settingKey, options) {
    const comboBox = new Gtk.ComboBoxText();

    options.forEach(option => comboBox.append(option.id, option.label));
    comboBox.set_active_id(gsettingsManager.getValue(settingKey));

    comboBox.connect('changed', () => {
        gsettingsManager.setValue(settingKey, comboBox.get_active_id());
    });

    return _createLabeledWidget(labelText, comboBox);
}

function _createResetBox(gsettingsManager) {
    const box = new Gtk.Box({ orientation: Gtk.Orientation.HORIZONTAL, spacing: 10 });
    const resetButton = new Gtk.Button({
        label: 'Reset Settings',
        halign: Gtk.Align.CENTER
    });
    resetButton.connect('clicked', () => {
        gsettingsManager.resetAllKeys();
        gsettingsManager.settings.sync();
    });
    box.append(resetButton);
    return box;
}

/**
 * Creates a labeled SpinButton widget bound to a setting.
 * @param {string} labelText - The text for the label.
 * @param {string} settingKey - The key for the setting to bind.
 * @param {number} min - Minimum value.
 * @param {number} max - Maximum value.
 * @param {number} step - Step increment.
 * @returns {Object} - { box: Gtk.Box, spinButton: Gtk.SpinButton }.
 */
function _createLabeledSpinButton(gsettingsManager, labelText, settingKey, min, max, step) {
    const adjustment = new Gtk.Adjustment({
        lower: min,
        upper: max,
        step_increment: step
    });

    const spinButton = new Gtk.SpinButton({
        adjustment,
        value: gsettingsManager.getValue(settingKey),
        hexpand: true
    });

    spinButton.connect('value-changed', () => {
        gsettingsManager.setValue(settingKey, spinButton.get_value_as_int());
    });

    return {
        box: _createLabeledWidget(labelText, spinButton),
        spinButton
    };
}

export default class AmneziaWGPreferences extends ExtensionPreferences {
    getPreferencesWidget() {
        const gsettingsManager = new GsettingsManager(this.getSettings());
        const widget = new Gtk.Box({
            orientation: Gtk.Orientation.VERTICAL,
            spacing: 10,
            margin_top: 20,
            margin_bottom: 20,
            margin_start: 20,
            margin_end: 20
        });

        // Icon Size Spin Button
        const { box: iconSizeBox } = _createLabeledSpinButton(
            gsettingsManager,
            'Icon Size:',
            'icon-size',
            16, // Minimum size
            128, // Maximum size
            1 // Step increment
        );
        widget.append(iconSizeBox);

        // Icon Theme ComboBox
        const iconThemeBox = _createLabeledComboBox(
            gsettingsManager,
            'Icon Theme:',
            'manual-theme',
            [
                { id: 'dark', label: 'Dark' },
                { id: 'light', label: 'Light' }
            ]
        );
        widget.append(iconThemeBox);
        widget.append(_createResetBox(gsettingsManager));

        return widget;
    }
}
