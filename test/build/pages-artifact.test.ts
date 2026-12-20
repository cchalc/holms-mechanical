// The Pages artifact and the scripts that serve and check it. Each `it.fails` is a known failure: the module or
// export it names does not exist yet, so the test fails until the fixing commit adds it and the marker goes.
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, it, expect } from "vitest"

// A dist directory in a temp dir, from a map of relative file names to contents.
const distOf = (files: Readonly<Record<string, string>>): string => {
  const root = mkdtempSync(join(tmpdir(), "pages-artifact-"))
  for (const [name, body] of Object.entries(files)) {
    mkdirSync(join(root, name, ".."), { recursive: true })
    writeFileSync(join(root, name), body)
  }
  return root
}

// A module path held in a variable, so a missing file is a runtime failure and not a type error.
const load = (path: string): Promise<Record<string, any>> => import(/* @vite-ignore */ path)

describe("the Pages artifact gate", () => {
  it.fails("refuses a built page that links outside the base path", async () => {
    const gate = await load("../../scripts/check-pages.mjs")
    const dist = distOf({ "index.html": `<a href="/research">r</a>`, "404.html": "x", ".nojekyll": "" })
    expect(gate.problemsIn(dist, "/holms-mechanical")).not.toEqual([])
  })

  it.fails("refuses an artifact without 404.html or .nojekyll", async () => {
    const gate = await load("../../scripts/check-pages.mjs")
    const dist = distOf({ "index.html": `<a href="/holms-mechanical/">h</a>` })
    expect(gate.problemsIn(dist, "/holms-mechanical")).toHaveLength(2)
  })

  it.fails("passes an artifact whose local URLs all carry the base path", async () => {
    const gate = await load("../../scripts/check-pages.mjs")
    const dist = distOf({
      "index.html": `<link rel="canonical" href="/holms-mechanical/"><a href="/holms-mechanical/x">x</a>`,
      "404.html": "x",
      ".nojekyll": ""
    })
    expect(gate.problemsIn(dist, "/holms-mechanical")).toEqual([])
  })
})

describe("the static server", () => {
  it.fails("serves dist under the base, answers 404.html for any other path, and stays inside dist", async () => {
    const server = await load("../../scripts/serve-static.mjs")
    const dist = distOf({ "index.html": "home", "404.html": "missing", "secret.txt": "secret" })
    const app = server.createSiteServer({ dist, base: "/holms-mechanical" })
    await new Promise<void>((done) => app.listen(0, "127.0.0.1", () => done()))
    const port = (app.address() as { port: number }).port
    try {
      const at = (path: string) => fetch(`http://127.0.0.1:${port}${path}`, { redirect: "manual" })
      expect((await at("/holms-mechanical/")).status).toBe(200)
      const unknown = await at("/holms-mechanical/nope")
      expect(unknown.status).toBe(404)
      expect(await unknown.text()).toBe("missing")
      expect((await at("/holms-mechanical/%2e%2e/secret.txt")).status).toBe(404)
    } finally {
      app.close()
    }
  })
})

describe("the base path check", () => {
  it.fails("refuses a BASE_PATH that is not a plain path", async () => {
    const base = await load("../../scripts/base-path.mjs")
    expect(() => base.sitePathOf("/a//b")).toThrow()
    expect(() => base.sitePathOf("/../x")).toThrow()
  })
})

describe("the Markdown link view", () => {
  it.fails("leaves a protocol-relative link unprefixed", async () => {
    const markdown = await load("../../src/components/MarkdownBody.ts")
    expect(typeof markdown.sitePath).toBe("function")
    expect(markdown.sitePath("//cdn.example.com/a.css")).toBe("//cdn.example.com/a.css")
  })
})
