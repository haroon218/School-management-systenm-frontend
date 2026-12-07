/** URL helpers for the sidebar's module pages (see MODULE_PAGES in nav.config.ts). */

/** The path of a URL without its query string or fragment. */
export function pathOf(url: string): string {
  return url.split(/[?#]/)[0] || '/';
}

/** Whether `path` is at `link` or below it (or exactly it, when `exact`). */
export function matches(path: string, link: string, exact = false): boolean {
  return path === link || (!exact && path.startsWith(link + '/'));
}
