
# Cerebral — common tasks. Run `make` or `make help` for the list.
#
# Needs Node (see .nvmrc), pnpm, Rust, and for Android the Android SDK and NDK.
# On Windows run these from Git Bash, or use the pnpm scripts directly.

SHELL := /bin/bash
.DEFAULT_GOAL := help

PNPM  ?= pnpm
CARGO ?= cargo
ADB   ?= adb
TAURI := $(PNPM) tauri

# Android SDK configuration.
ANDROID_HOME ?= $(HOME)/Library/Android/sdk
NDK_HOME ?= $(shell ls -d "$(ANDROID_HOME)"/ndk/* 2>/dev/null | sort -V | tail -n 1)

# Android install preflight.
# Override with: make dev-android ANDROID_MIN_FREE_MB=1024
ANDROID_MIN_FREE_MB ?= 2048

# Optional device selector.
# Example: make dev-android ANDROID_SERIAL=emulator-5554
ANDROID_SERIAL ?=

export ANDROID_HOME NDK_HOME ANDROID_SERIAL

CURRENT_VERSION := $(shell node -p "require('./package.json').version" 2>/dev/null)

.PHONY: help
help: ## Show this list
	@printf "Cerebral $(CURRENT_VERSION)\n\nUsage: make <target>\n\n"
	@grep -hE '^[a-zA-Z0-9_-]+:.*?## ' $(MAKEFILE_LIST) | \
		awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[1m%-20s\033[0m %s\n", $$1, $$2}'

# ------------------------------------------------------------------ setup

.PHONY: install
install: ## Install JavaScript dependencies (app and website)
	$(PNPM) install

.PHONY: setup-mac
setup-mac: ## Add the Intel Rust target, needed for universal macOS builds
	rustup target add aarch64-apple-darwin x86_64-apple-darwin

.PHONY: setup-android
setup-android: ## Add the Rust targets for Android
	rustup target add aarch64-linux-android armv7-linux-androideabi i686-linux-android x86_64-linux-android

# ------------------------------------------------------------------ develop

.PHONY: dev
dev: ## Run the desktop app with hot reload
	$(TAURI) dev

.PHONY: android-storage-check
android-storage-check: ## Check available internal storage on the Android device
	@set -e; \
	if ! command -v "$(ADB)" >/dev/null 2>&1; then \
		echo "ERROR: adb was not found. Check your Android SDK platform-tools installation."; \
		exit 1; \
	fi; \
	if [ -n "$(ANDROID_SERIAL)" ]; then \
		DEVICE="$(ANDROID_SERIAL)"; \
		STATE="$$("$(ADB)" devices | awk -v device="$$DEVICE" '$$1 == device {print $$2; exit}')"; \
		if [ "$$STATE" != "device" ]; then \
			echo "ERROR: Android device '$$DEVICE' is not online (state: $${STATE:-not found})."; \
			exit 1; \
		fi; \
	else \
		DEVICES="$$( "$(ADB)" devices | awk 'NR > 1 && $$2 == "device" {print $$1}' )"; \
		COUNT="$$(printf '%s\n' "$$DEVICES" | awk 'NF {count++} END {print count+0}')"; \
		if [ "$$COUNT" -eq 0 ]; then \
			echo "No online Android device detected."; \
			echo "Skipping storage preflight; Tauri may start its configured emulator."; \
			exit 0; \
		elif [ "$$COUNT" -gt 1 ]; then \
			echo "ERROR: Multiple Android devices are connected:"; \
			printf '%s\n' "$$DEVICES"; \
			echo "Select one with: make dev-android ANDROID_SERIAL=<device-serial>"; \
			exit 1; \
		fi; \
		DEVICE="$$DEVICES"; \
	fi; \
	echo "Checking Android storage on: $$DEVICE"; \
	AVAILABLE_KB="$$( "$(ADB)" -s "$$DEVICE" shell df -k /data | tr -d '\r' | awk 'NF >= 4 && $$1 ~ /^\// {available=$$4} END {print available}' )"; \
	if ! [[ "$$AVAILABLE_KB" =~ ^[0-9]+$$ ]]; then \
		echo "ERROR: Could not determine available internal storage on '$$DEVICE'."; \
		exit 1; \
	fi; \
	AVAILABLE_MB=$$((AVAILABLE_KB / 1024)); \
	echo "Available internal storage: $${AVAILABLE_MB} MB"; \
	echo "Minimum required: $(ANDROID_MIN_FREE_MB) MB"; \
	if [ "$$AVAILABLE_MB" -lt "$(ANDROID_MIN_FREE_MB)" ]; then \
		echo ""; \
		echo "ERROR: Insufficient Android internal storage."; \
		echo "Free up storage on the device/emulator before installing Cerebral."; \
		echo "For an emulator, consider wiping its data or increasing its data partition size."; \
		exit 1; \
	fi; \
	echo "Android storage check passed."

.PHONY: dev-android
dev-android: ## Run the app on a connected Android phone or emulator
	$(MAKE) android-storage-check ANDROID_SERIAL="$(ANDROID_SERIAL)" ANDROID_MIN_FREE_MB="$(ANDROID_MIN_FREE_MB)" ADB="$(ADB)"
	$(TAURI) android dev

.PHONY: demo
demo: ## Open the interface with sample data in a browser (no backend)
	$(PNPM) vite --open /demo.html

# ------------------------------------------------------------------ quality

.PHONY: check
check: lint typecheck test rust-check bindings-check ## Run every check CI runs

.PHONY: lint
lint: ## Lint and format-check the frontend
	$(PNPM) lint

.PHONY: typecheck
typecheck: ## Type-check the frontend
	$(PNPM) typecheck

.PHONY: test
test: ## Run frontend and Rust tests
	$(PNPM) test
	cd src-tauri && $(CARGO) test

.PHONY: rust-check
rust-check: ## cargo fmt --check and clippy with warnings as errors
	cd src-tauri && $(CARGO) fmt --check
	cd src-tauri && $(CARGO) clippy --all-targets -- -D warnings

.PHONY: fmt
fmt: ## Format all code
	$(PNPM) lint:fix
	cd src-tauri && $(CARGO) fmt

.PHONY: bindings
bindings: ## Regenerate src/lib/bindings.ts from the Rust commands
	$(PNPM) bindings

.PHONY: bindings-check
bindings-check: bindings ## Fail if the TypeScript bindings are out of date
	@git diff --quiet -- src/lib/bindings.ts || { \
		echo "src/lib/bindings.ts changed: commit the regenerated file."; exit 1; }

# ------------------------------------------------------------------ build

.PHONY: build
build: ## Build installers for this computer (DMG on macOS, .exe and .msi on Windows)
	$(TAURI) build

.PHONY: build-mac
build-mac: ## Build a universal macOS app and DMG (Apple silicon and Intel)
	$(TAURI) build --target universal-apple-darwin --bundles app,dmg
	@echo "Built: src-tauri/target/universal-apple-darwin/release/bundle/dmg/"

.PHONY: build-windows
build-windows: ## Build the Windows installers (run on Windows)
	$(TAURI) build --bundles nsis,msi
	@echo "Built: src-tauri/target/release/bundle/nsis/ and bundle/msi/"

.PHONY: build-android
build-android: ## Build a release APK for 64-bit Android phones
	$(TAURI) android build --apk --target aarch64
	@echo "Built: src-tauri/gen/android/app/build/outputs/apk/"

.PHONY: build-android-debug
build-android-debug: ## Build a debug APK you can install without a signing key
	$(TAURI) android build --apk --debug --target aarch64

# ------------------------------------------------------------------ website

.PHONY: screenshots
screenshots: ## Capture app screenshots for the website (needs Google Chrome)
	$(PNPM) screenshots

.PHONY: website-dev
website-dev: ## Run the website locally
	$(PNPM) --filter website dev

.PHONY: website-build
website-build: ## Build the website into website/dist
	$(PNPM) --filter website build

.PHONY: website-preview
website-preview: website-build ## Serve the built website locally
	$(PNPM) --filter website preview

# ------------------------------------------------------------------ release

.PHONY: version
version: ## Print the current version
	@echo $(CURRENT_VERSION)

.PHONY: bump
bump: ## Set the version everywhere: make bump VERSION=0.2.0
	@test -n "$(VERSION)" || { echo "Usage: make bump VERSION=x.y.z"; exit 1; }
	@[[ "$(VERSION)" =~ ^[0-9]+\.[0-9]+\.[0-9]+$$ ]] || { echo "VERSION must look like 1.2.3"; exit 1; }
	$(PNPM) version $(VERSION) --no-git-tag-version --allow-same-version
	perl -0pi -e 's/^version = "[^"]*"/version = "$(VERSION)"/m' src-tauri/Cargo.toml
	cd src-tauri && $(CARGO) update --workspace --offline --quiet
	@echo "Version is now $(VERSION). tauri.conf.json reads it from package.json."

.PHONY: release
release: ## Bump, commit, tag and push, which starts the release build: make release VERSION=0.2.0
	@test -n "$(VERSION)" || { echo "Usage: make release VERSION=x.y.z"; exit 1; }
	@git diff --quiet && git diff --cached --quiet || { echo "Commit or stash your changes first."; exit 1; }
	$(MAKE) bump VERSION=$(VERSION)
	git commit -am "Release v$(VERSION)"
	git tag -a "v$(VERSION)" -m "Cerebral $(VERSION)"
	git push --follow-tags
	@echo "Pushed v$(VERSION). GitHub Actions now builds the installers and publishes the release."

# ------------------------------------------------------------------ housekeeping

.PHONY: clean
clean: ## Remove build output (frontend, website and Rust)
	rm -rf dist website/dist
	cd src-tauri && $(CARGO) clean
