// The base path a build serves the site under, read from BASE_PATH: "" at the root (local dev, preview and
// the tests), or "/name" for a project site, such as GitHub Pages at /holms-mechanical/. A value that is not a
// plain path (letters, digits, dots, hyphens and underscores, one segment each) fails here, so vite.config.ts,
// the static server and the build check all refuse it the same way.
export function sitePathOf(value) {
  const raw = value ?? "/"
  if (!/^\/?(?:[A-Za-z0-9_-][A-Za-z0-9._-]*\/?)*$/.test(raw) || raw.includes("//") || /(^|\/)\.\.?(\/|$)/.test(raw)) {
    throw new Error(`BASE_PATH must be a plain path such as /holms-mechanical/, got ${JSON.stringify(raw)}`)
  }
  return raw.replace(/^\/+|\/+$/g, "")
}
