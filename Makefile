.PHONY: all install install-permissions uninstall-permissions clean

UUID       := $(shell jq -r .uuid metadata.json)
ZIP_NAME   := $(UUID).shell-extension.zip
SOURCES    := metadata.json prefs.js extension.js gsettingsManager.js stylesheet.css README.md LICENSE \
              schemas/org.gnome.shell.extensions.amneziawg.gschema.xml \
              $(wildcard icons/*)

# User the sudoers rule is granted to, and the config directory it may read.
AWG_USER   := $(shell id -un)
CONFIG_DIR := /etc/amnezia/amneziawg
SUDOERS    := /etc/sudoers.d/awg-toggle

all: $(ZIP_NAME)

$(ZIP_NAME): $(SOURCES)
	rm -f schemas/gschemas.compiled
	glib-compile-schemas ./schemas
	zip -r $(ZIP_NAME) metadata.json icons/ schemas/ prefs.js extension.js gsettingsManager.js stylesheet.css README.md LICENSE

install: $(ZIP_NAME)
	gnome-extensions install -f $(ZIP_NAME)

# Grant the passwordless sudo permissions the extension needs to list and
# control AmneziaWG profiles. Generates the rule for the current user,
# validates it with visudo, then installs it (asks for your password once).
install-permissions:
	@tmp=$$(mktemp); \
	printf '# Installed by amneziawg-gnome-extension (make install-permissions)\n' > $$tmp; \
	printf '%s ALL=(root) NOPASSWD: /usr/bin/ls -1 %s, /usr/bin/systemctl start awg-quick@*, /usr/bin/systemctl stop awg-quick@*, /usr/bin/systemctl restart awg-quick@*\n' "$(AWG_USER)" "$(CONFIG_DIR)" >> $$tmp; \
	echo "Installing sudoers rule for user '$(AWG_USER)' -> $(SUDOERS)"; \
	sudo visudo -cf $$tmp && sudo install -m 0440 -o root -g root $$tmp $(SUDOERS); \
	rm -f $$tmp; \
	echo "Done. Verify with: sudo -n ls -1 $(CONFIG_DIR)"

uninstall-permissions:
	sudo rm -f $(SUDOERS)

clean:
	rm -f $(ZIP_NAME)
