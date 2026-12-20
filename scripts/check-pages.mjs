// The build check on the static site that GitHub Pages publishes (`dist/`). It is not a law: it reads the built
// HTML, so it judges the links that the routes/base-path law does not (the Markdown body's links, and every
// `src` a page names). A page must not link outside the base path, and the artifact must carry the files Pages
// needs: 404.html (served for every unknown path) and .nojekyll (so Pages does not run Jekyll).
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { sitePathOf } from "./base-path.mjs"

// A root-relative URL names a place on this site: `/x`, which must carry the base path. Not `//host` (protocol-
// relative), and not a scheme or fragment. A relative URL such as `blog-content-audit` resolves against the page's
// own URL, which already carries the base path, so it is not judged here.
export const isLocalUrl = (url) => url.startsWith("/") && !url.startsWith("//")

// Every `href` and `src` attribute in an HTML document, as written.
export const urlsIn = (html) =>
  [...html.matchAll(/<[a-z][^>]*>/gi)].flatMap((match) =>
    [...match[0].matchAll(/\b(?:href|src)="([^"]*)"/g)].map((attr) => attr[1] ?? "")
  )

const htmlFiles = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return htmlFiles(path)
    return entry.name.endsWith(".html") ? [path] : []
  })

// The problems with a built site under `base` ("" at the root, or "/name"), as messages. None means it passes.
export const problemsIn = (dist, base) => {
  const problems = []
  for (const name of ["index.html", "404.html", ".nojekyll"]) {
    if (!existsSync(join(dist, name)) || !statSync(join(dist, name)).isFile()) problems.push(`missing ${name}`)
  }
  for (const file of htmlFiles(dist)) {
    const where = file.slice(dist.length)
    for (const url of urlsIn(readFileSync(file, "utf8"))) {
      if (!isLocalUrl(url)) continue
      const under = url === (base || "/") || url.startsWith(`${base}/`)
      if (!under) problems.push(`${where}: ${url} is outside the base path ${base || "/"}`)
    }
  }
  return problems
}

// The entry point: `node scripts/check-pages.mjs dist`, with BASE_PATH set as the build set it.
if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dist = process.argv[2] ?? "dist"
  const name = sitePathOf(process.env.BASE_PATH)
  const base = name === "" ? "" : `/${name}`
  const problems = problemsIn(dist, base)
  if (problems.length > 0) {
    for (const problem of problems) console.error(`check-pages: ${problem}`)
    process.exit(1)
  }
  console.log(`check-pages: ${dist} passes under ${base || "/"}`)
}
