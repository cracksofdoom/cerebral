import { RELEASES_URL, REPO } from "./site";

/**
 * Installers. The release workflow (.github/workflows/release.yml) uploads them under these
 * names on every release, so /releases/latest/download/<name> always serves the newest.
 */
export const INSTALLERS = {
  mac: {
    file: "Cerebral-macOS-universal.dmg",
    label: "Download for Mac",
    platform: "macOS",
    requires: "macOS 13 Ventura or later, Apple silicon or Intel",
  },
  windows: {
    file: "Cerebral-Windows-x64-setup.exe",
    label: "Download for Windows",
    platform: "Windows",
    requires: "Windows 10 or 11, 64-bit",
  },
  windowsMsi: {
    file: "Cerebral-Windows-x64.msi",
    label: "MSI package",
    platform: "Windows",
    requires: "For managed and school computers",
  },
  android: {
    file: "Cerebral-Android.apk",
    label: "Download for Android",
    platform: "Android",
    requires: "Android 7.0 or later, 64-bit phone",
  },
} as const;

export type InstallerId = keyof typeof INSTALLERS;

export interface Release {
  version: string;
  date: Date;
  notesUrl: string;
  /** Size in bytes of each installer this release carries. */
  sizes: Partial<Record<InstallerId, number>>;
}

export function downloadUrl(id: InstallerId): string {
  return `${RELEASES_URL}/latest/download/${INSTALLERS[id].file}`;
}

interface GitHubRelease {
  tag_name: string;
  published_at: string;
  html_url: string;
  assets: { name: string; size: number }[];
}

async function fetchLatest(): Promise<Release | null> {
  const headers: Record<string, string> = { Accept: "application/vnd.github+json" };
  // The deploy workflow passes its token, which lifts the anonymous rate limit.
  const token = process.env.GITHUB_TOKEN;
  if (token) headers.Authorization = `Bearer ${token}`;
  try {
    const response = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
      headers,
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) return null;
    const data = (await response.json()) as GitHubRelease;
    const sizes: Release["sizes"] = {};
    for (const [id, installer] of Object.entries(INSTALLERS)) {
      const asset = data.assets.find((a) => a.name === installer.file);
      if (asset) sizes[id as InstallerId] = asset.size;
    }
    return {
      version: data.tag_name.replace(/^v/, ""),
      date: new Date(data.published_at),
      notesUrl: data.html_url,
      sizes,
    };
  } catch {
    return null;
  }
}

/** The newest published release, looked up once per build; null before the first release. */
export const latestRelease: Promise<Release | null> = fetchLatest();

export function formatSize(bytes: number | undefined): string | null {
  if (!bytes) return null;
  return `${Math.round(bytes / 1_000_000)} MB`;
}
