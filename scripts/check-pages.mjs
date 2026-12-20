// The build check on the static site that GitHub Pages publishes (`dist/`). It is not a law: it reads the built
// HTML, so it judges the links that the routes/base-path law does not (the Markdown body's links, and every `src`,
// `srcset` and meta refresh a page names). A page must not link outside the base path, a canonical link must name
// a page under it, and the artifact must carry the files Pages needs: 404.html (served for every unknown path) and
// .nojekyll (so Pages does not run Jekyll).
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { sitePathOf } from "./base-path.mjs"

// A root-relative URL names a place on this site: `/x`, which must carry the base path. Not `//host` (protocol-
// relative), and not a scheme or fragment. A relative URL such as `blog-content-audit` resolves against the page's
// own URL, which already carries the base path, so it is not judged here.
export const isLocalUrl = (url) => url.startsWith("/") && !url.startsWith("//")

// Every start tag in an HTML document, as written.
const tagsIn = (html) => [...html.matchAll(/<[a-zA-Z][^>]*>/g)].map((match) => match[0])

// The attributes of one start tag: lower-case name to value. Double-quoted, single-quoted and unquoted values are
// read, and a name is matched whole, so `data-href` is not `href`.
export const attributesOf = (tag) => {
  const attributes = new Map()
  const body = tag.replace(/^<[a-zA-Z][^\s/>]*/, "")
  for (const match of body.matchAll(/([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g)) {
    attributes.set(match[1].toLowerCase(), match[2] ?? match[3] ?? match[4] ?? "")
  }
  return attributes
}

// Every URL an HTML document names: each `href` and `src`, each `srcset` candidate, and the target of a meta refresh.
export const urlsIn = (html) =>
  tagsIn(html).flatMap((tag) => {
    const attributes = attributesOf(tag)
    const urls = ["href", "src"].filter((name) => attributes.has(name)).map((name) => attributes.get(name) ?? "")
    for (const candidate of (attributes.get("srcset") ?? "").split(",")) {
      const url = candidate.trim().split(/\s+/)[0] ?? ""
      if (url !== "") urls.push(url)
    }
    if ((attributes.get("http-equiv") ?? "").toLowerCase() === "refresh") {
      const target = /url\s*=\s*['"]?([^'";\s]+)/i.exec(attributes.get("content") ?? "")
      if (target !== null) urls.push(target[1] ?? "")
    }
    return urls
  })

// The canonical links of an HTML document: the `href` of each link whose `rel` names `canonical`.
export const canonicalsIn = (html) =>
  tagsIn(html).flatMap((tag) => {
    const attributes = attributesOf(tag)
    const rel = (attributes.get("rel") ?? "").toLowerCase().split(/\s+/)
    return rel.includes("canonical") && attributes.has("href") ? [attributes.get("href") ?? ""] : []
  })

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
    const html = readFileSync(file, "utf8")
    for (const url of urlsIn(html)) {
      if (!isLocalUrl(url)) continue
      const under = url === (base || "/") || url.startsWith(`${base}/`)
      if (!under) problems.push(`${where}: ${url} is outside the base path ${base || "/"}`)
    }
    // A canonical link names a page, so it must be under the base with its slash (`/name/`, or `/` at the root).
    for (const url of canonicalsIn(html)) {
      if (!url.startsWith(`${base}/`)) problems.push(`${where}: canonical ${url} must be under ${base}/`)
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
