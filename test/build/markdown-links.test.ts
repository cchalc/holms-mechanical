// The Markdown body's links, under the base path BASE_PATH names. The protocol-relative guard is witnessed here:
// `//host/x` leaves the site, so it must not gain the base. `sitePath` reads the base the router was started with,
// so the server layer is built and run once first, as a request would.
import { HttpRouter } from "effect/http"
import { expect, inject, it } from "vitest"
import { serverLayer } from "#entry.server"
import { sitePath } from "#components/MarkdownBody"

const BASE = inject("basePath")

it("prefixes a root-relative body link and leaves a protocol-relative one as written", async () => {
  const web = HttpRouter.toWebHandler(serverLayer(`${BASE}/`), { disableLogger: true })
  await web.handler(new Request(`http://localhost${BASE}/`))
  try {
    expect(sitePath("/brand-brief")).toBe(`${BASE}/brand-brief`)
    expect(sitePath("//cdn.example.com/a.css")).toBe("//cdn.example.com/a.css")
    expect(sitePath("blog-content-audit")).toBe("blog-content-audit")
  } finally {
    await web.dispose()
  }
})

// An image in a body is a site path too: a diagram's SVG at `/diagrams/<slug>.svg` must carry the base path, or the
// Pages site would ask for it outside its own folder. The customer journey page embeds one.
it("prefixes a root-relative body image", async () => {
  const web = HttpRouter.toWebHandler(serverLayer(`${BASE}/`), { disableLogger: true })
  try {
    const html = await (await web.handler(new Request(`http://localhost${BASE}/customer-journey`))).text()
    const sources = [...html.matchAll(/<img\b[^>]*\bsrc="([^"]*)"/g)].map((match) => match[1] ?? "")
    expect(sources).toContain(`${BASE}/diagrams/customer-journey-generic.svg`)
    expect(sources.filter((src) => src.startsWith("/") && !src.startsWith(`${BASE}/`))).toEqual([])
  } finally {
    await web.dispose()
  }
})
