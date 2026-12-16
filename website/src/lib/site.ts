/** Links and names used across the site. */

export const REPO = "cracksofdoom/cerebral";
export const REPO_URL = `https://github.com/${REPO}`;
export const RELEASES_URL = `${REPO_URL}/releases`;
export const ISSUES_URL = `${REPO_URL}/issues`;

/** A path inside the site, with the base path it is served under. */
export function href(path = "/"): string {
  const base = import.meta.env.BASE_URL.replace(/\/$/, "");
  if (path === "/") return `${base}/`;
  return `${base}${path.startsWith("/") ? path : `/${path}`}`;
}

export const NAV = [
  { path: "/features", label: "Features" },
  { path: "/students", label: "Students" },
  { path: "/teachers", label: "Teachers" },
  { path: "/readers", label: "Readers" },
  { path: "/faq", label: "FAQ" },
] as const;

/** True when `path` is the current page or one of its children. */
export function isCurrent(current: string, path: string): boolean {
  const here = current.replace(import.meta.env.BASE_URL.replace(/\/$/, ""), "").replace(/\/$/, "");
  return here === path || here.startsWith(`${path}/`);
}
