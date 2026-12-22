// The prerendered site. The server entry's `prerender` paths are what `vite build` writes to dist/: the
// Effect UI plugin requests each one and writes its page, and a path that answers 404 is written as
// 404.html, which GitHub Pages serves with status 404. Checked on the entry's own responses, under the
// build's base path, so the files answer what a request to the deployed site gets.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { HttpRouter } from "effect/http"
import { afterAll, describe, expect, inject, it } from "vitest"

const BASE = inject("basePath")

type WebHandler = (request: Request) => Promise<Response>
let served: Promise<{ readonly handler: WebHandler; readonly dispose: () => Promise<void>; readonly prerender: ReadonlyArray<string> }> | undefined
const server = () => {
  served ??= import("#entry.server").then((entry) => {
    const web = HttpRouter.toWebHandler(entry.serverLayer(`${BASE}/`), { disableLogger: true })
    return { handler: web.handler, dispose: web.dispose, prerender: entry.prerender }
  })
  return served
}
afterAll(async () => {
  if (served !== undefined) await served.then((web) => web.dispose(), () => undefined)
})

// The slugs of the pages with their own URL: the file names in content/, but not the home file or a draft.
const contentDir = join(fileURLToPath(new URL("../..", import.meta.url)), "content")
const routableSlugs = readdirSync(contentDir)
  .filter((name) => name.endsWith(".md") && name !== "index.md")
  .filter((name) => !/^draft:\s*true\s*$/m.test(readFileSync(join(contentDir, name), "utf8").split(/^---$/m)[1] ?? ""))
  .map((name) => name.slice(0, -".md".length))
  .sort()

// The site's own links in a document, without the base path: `/` for home, `/<slug>` for a page. They are the
// `href` of each anchor, the canonical link (`rel="canonical"`; stylesheets and icons are not pages), and the `src`
// of each image. Each must be a prerendered path.
const linkedPaths = (html: string): ReadonlyArray<string> =>
  [
    ...[...html.matchAll(/<a\b[^>]*\bhref="([^"]*)"/g)].map((match) => match[1] ?? ""),
    ...[...html.matchAll(/<link\b[^>]*\brel="canonical"[^>]*\bhref="([^"]*)"/g)].map((match) => match[1] ?? ""),
    ...[...html.matchAll(/<img\b[^>]*\bsrc="([^"]*)"/g)].map((match) => match[1] ?? "")
  ]
    .filter((href) => href === `${BASE}/` || href.startsWith(`${BASE}/`))
    .map((href) => href.slice(BASE.length).replace(/(?<=.)\/$/, ""))

// A diagram is a static file, not a page: `/diagrams/<file>` is served from public/diagrams/ (see scripts/diagrams.mjs),
// which Vite copies into dist/. A link to one passes only when that file exists, so a renamed diagram still fails here.
const publicDir = join(fileURLToPath(new URL("../..", import.meta.url)), "public")
const isDiagramFile = (href: string): boolean => {
  const match = /^\/diagrams\/([a-z0-9-]+\.(?:html|svg))$/.exec(href)
  if (match === null) return false
  const file = join(publicDir, "diagrams", match[1] ?? "")
  return existsSync(file) && statSync(file).isFile()
}

describe("prerendered site", () => {
  it("prerenders the home page, the findings overview and every listed page", async () => {
    const { prerender } = await server()
    expect(prerender).toEqual(expect.arrayContaining(["/", "/findings", ...routableSlugs.map((slug) => `/${slug}`)]))
  })

  it("answers every prerendered path with its page, and one path as 404.html", async () => {
    const { handler, prerender } = await server()
    const statuses = await Promise.all(prerender.map(async (path) => {
      const response = await handler(new Request(`http://localhost${BASE}${path}`))
      return { path, status: response.status, html: await response.text() }
    }))
    const notFound = statuses.filter((entry) => entry.status === 404)
    expect(notFound).toHaveLength(1)
    expect(notFound[0]?.html).toContain("Page not found")
    for (const entry of statuses.filter((item) => item.status !== 404)) {
      expect(entry.status, entry.path).toBe(200)
      expect(entry.html, entry.path).toContain('id="state"')
    }
  })

  it("lists every page that a prerendered page links to", async () => {
    const { handler, prerender } = await server()
    const linked = new Set<string>()
    for (const path of prerender) {
      const response = await handler(new Request(`http://localhost${BASE}${path}`))
      if (response.status === 200) for (const href of linkedPaths(await response.text())) linked.add(href)
    }
    const missing = [...linked].filter((href) => !prerender.includes(href) && !isDiagramFile(href)).sort()
    expect(missing).toEqual([])
  })
})

it("prefixes the home page's Markdown body links, outside the nav and the listing", async () => {
  const { handler } = await server()
  const html = await (await handler(new Request(`http://localhost${BASE}/`))).text()
  // The body is the article without its listing: the nav sits outside the article, and the listing repeats every page.
  const article = /<article\b[^>]*>([\s\S]*?)<\/article>/.exec(html)?.[1] ?? ""
  const body = article.replace(/<section\b[^>]*class="listing"[^>]*>[\s\S]*?<\/section>/, "")
  expect(body).toContain(`href="${BASE}/research-summary"`)
  expect(body).not.toContain(`href="undefined/`)
})
