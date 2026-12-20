/// <reference types="vitest/config" />
import { readdirSync, readFileSync, existsSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { plugin as htmlServer } from "effect/ui/html/HtmlServerVite"
import { markdown } from "effect/ui/html/MarkdownVite"
import { defineConfig, type Plugin } from "vite"
import { decodeFindings, topicInputs } from "./src/domain/Findings.ts"
import { PageFrontmatter } from "./src/domain/Page.ts"
import { sitePathOf } from "./scripts/base-path.mjs"

// The site is server rendered. `vite` renders each request through the server entry. `vite build`
// writes the client assets to dist/ and the server bundle to .vite/server, which scripts/serve.mjs
// runs in production. The server bundle is outside dist/ because the two must not overlap.
//
// The markdown plugin compiles every Markdown file in content/ at build time, so no parser ships to
// the browser. The vocabulary is closed: no islands, so any directive fails the build. Frontmatter
// is checked against PageFrontmatter.
//
// The findings data (research/<topic>/*.json and *.jsonl) is decoded when the build starts, with the
// same decoder the app uses, so a record that breaks the data contract fails the build here.
const readResearch = (): Record<string, string> => {
  const root = fileURLToPath(new URL("./research", import.meta.url))
  const files: Record<string, string> = {}
  if (!existsSync(root)) return files
  for (const topic of readdirSync(root, { withFileTypes: true })) {
    if (!topic.isDirectory()) continue
    for (const file of readdirSync(join(root, topic.name), { withFileTypes: true })) {
      if (!file.isFile() || !/\.jsonl?$/.test(file.name)) continue
      files[`research/${topic.name}/${file.name}`] = readFileSync(join(root, topic.name, file.name), "utf8")
    }
  }
  return files
}

const findingsData: Plugin = {
  name: "holms-findings-data",
  buildStart() {
    decodeFindings(topicInputs(readResearch()))
  }
}

// The URL path the site is served under, from BASE_PATH: "" at the root (local dev, preview and the
// tests), or "/name" for a project site, such as GitHub Pages at /holms-mechanical/. Vite's `base` is the
// same path with a trailing slash. Vitest forces Vite's `base` to "/", so the tests read the path from
// `test.provide` instead (see test/oracles/routes.oracle.test.ts).
const sitePath = sitePathOf(process.env.BASE_PATH)

export default defineConfig({
  base: sitePath === "" ? "/" : `/${sitePath}/`,
  test: { provide: { basePath: sitePath === "" ? "" : `/${sitePath}` } },
  plugins: [
    htmlServer({ entry: "/src/entry.server.ts", serverOutDir: ".vite/server" }),
    markdown({ islands: {}, inlineIslands: {}, frontmatter: PageFrontmatter }),
    findingsData
  ]
})
