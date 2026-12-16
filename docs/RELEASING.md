# Releasing

How a version of Cerebral gets from a tag to the download page. For day-to-day development, see
the [README](../README.md).

## Cut a release

From a clean `main`:

```sh
make release VERSION=0.2.0
```

That runs `make bump`, which sets the version in `package.json` and `src-tauri/Cargo.toml`.
Tauri reads its version from `package.json`. It then commits, tags `v0.2.0` and pushes. The tag
starts `.github/workflows/release.yml`:

1. **Draft**: checks that the tag matches `package.json` and creates a draft release with
   generated notes.
2. **Build**, in parallel:
   - macOS: a universal DMG for Apple silicon and Intel (`macos-latest`).
   - Windows: the NSIS installer, then the MSI (`windows-latest`). If the MSI fails, the
     release still goes out with the `.exe`.
   - Android: a signed arm64 APK. This job only builds when the signing secrets below are set.
3. **Publish**: takes the release out of draft, marks it latest, and starts the website
   workflow, so the download page shows the new version and file sizes.

To rebuild an existing tag, for example after fixing a secret, run the Release workflow by
hand under Actions and enter the tag. Uploads replace files of the same name.

## Asset names

Every release uses the same file names, so the website links to
`https://github.com/cracksofdoom/cerebral/releases/latest/download/<name>` and never needs
editing:

| File | What it is |
| --- | --- |
| `Cerebral-macOS-universal.dmg` | macOS 13 or later, Apple silicon and Intel |
| `Cerebral-Windows-x64-setup.exe` | Windows 10 and 11. Installs for the current user, so no administrator rights are needed |
| `Cerebral-Windows-x64.msi` | Per-machine install, for managed and school PCs |
| `Cerebral-Android.apk` | Android 7 or later, 64-bit ARM phones |

These names also live in `website/src/lib/release.ts`. If you change one, change it in both
places.

## Signing

Signing is optional: every secret below can be left unset, and the release still builds. Add
the secrets under Settings > Secrets and variables > Actions.

### macOS

Without secrets, the app is ad-hoc signed (`signingIdentity: "-"` in `tauri.conf.json`). It
runs on both architectures, but on first launch macOS says it can't verify the developer. People
open it once from System Settings > Privacy & Security > Open Anyway. The website's download
page walks through this.

To sign and notarise, you need a paid Apple Developer account and a "Developer ID Application"
certificate. Then set:

| Secret | Value |
| --- | --- |
| `APPLE_CERTIFICATE` | The certificate and private key exported as `.p12`, base64-encoded: `base64 -i cert.p12 \| pbcopy` |
| `APPLE_CERTIFICATE_PASSWORD` | The password you gave the `.p12` export |
| `APPLE_SIGNING_IDENTITY` | The certificate's name, such as `Developer ID Application: Your Name (TEAMID)` |
| `APPLE_ID` | The Apple ID email used for notarisation |
| `APPLE_PASSWORD` | An [app-specific password](https://support.apple.com/102654) for that Apple ID |
| `APPLE_TEAM_ID` | Your 10-character team ID |

Tauri picks these up from the environment, and they override the ad-hoc identity. See
[Tauri's macOS signing guide](https://v2.tauri.app/distribute/sign/macos/).

### Windows

The installers are unsigned. On first run, SmartScreen shows "Windows protected your PC";
people choose More info > Run anyway. The download page explains this too. Signing needs a code
signing certificate, or a service such as Azure Trusted Signing, and a `signCommand` in
`bundle.windows`. See [Tauri's Windows signing guide](https://v2.tauri.app/distribute/sign/windows/).
The workflow doesn't do this yet.

### Android

Android won't install an unsigned release APK, so the Android job is skipped until these exist.
Create an upload key once, and keep the file and password somewhere safe. You need the same key
for every future update:

```sh
keytool -genkeypair -v -keystore cerebral-release.jks -alias cerebral \
  -keyalg RSA -keysize 4096 -validity 10000
```

When `keytool` asks, give the key the same password as the store: the build reads one password
for both. Then set:

| Secret | Value |
| --- | --- |
| `ANDROID_KEYSTORE` | The keystore, base64-encoded: `base64 -i cerebral-release.jks \| pbcopy` |
| `ANDROID_KEYSTORE_PASSWORD` | Its password |
| `ANDROID_KEY_ALIAS` | `cerebral`, or the alias you chose |

For local release builds, create `src-tauri/gen/android/keystore.properties`. It is ignored by
git:

```properties
storeFile=/absolute/path/to/cerebral-release.jks
password=...
keyAlias=cerebral
```

`make build-android` then produces a signed APK. Without the file, the release APK is unsigned;
`make build-android-debug` gives one you can install on your own phone.

## The website

`website/` is an Astro site, deployed to GitHub Pages by `.github/workflows/website.yml`. It
deploys on every push to `main` that touches `website/`, after each release, and on demand from
the Actions tab.

Set it up once: Settings > Pages > Build and deployment > Source: **GitHub Actions**. The site
is then at `https://cracksofdoom.github.io/cerebral/`.

At build time, the download page asks the GitHub API for the latest release. When there is
none, the buttons point to the releases page instead of to files. So publish the first release
before you announce the site.

For a custom domain, add it under Settings > Pages. The workflow passes the Pages origin and
base path to Astro (`SITE_URL`, `BASE_PATH`), so the config needs no changes. Update the
`WEBSITE` constant in `src-tauri/src/menu.rs` (Help > Cerebral Website) and `bundle.homepage`
in `tauri.conf.json` to match.

Screenshots come from the app's demo mode. After a visible UI change, run `make screenshots`
and commit the files it changes in `website/src/assets/screenshots/`.

## Checklist

- [ ] `make check` passes, and CI is green on `main`.
- [ ] Try the build on each platform you can: `make build`, then install it.
- [ ] `make release VERSION=x.y.z`.
- [ ] When the workflow finishes, download each file from the release page and open it once.
- [ ] Check the download page shows the new version.
