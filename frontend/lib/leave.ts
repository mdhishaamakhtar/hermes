/**
 * Leaves for another page with a full load, dropping everything this tab
 * holds in memory: cached responses, and the state of pages kept alive in
 * the background. For when the person using the tab changes, or may.
 */
export function leaveTo(href: string) {
  window.location.replace(href);
}
