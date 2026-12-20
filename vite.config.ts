import { fileURLToPath } from "node:url"
import { plugin as htmlServer } from "effect/ui/html/HtmlServerVite"
import { markdown } from "effect/ui/html/MarkdownVite"
import { defineConfig, type Plugin } from "vite"
import { decodeFindings, topicInputs } from "./src/domain/Findings.ts"
import { PageFrontmatter } from "./src/domain/Page.ts"
import { readResearchFiles } from "./scripts/research-files.mjs"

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
const findingsData: Plugin = {
  name: "holms-findings-data",
  buildStart() {
    decodeFindings(topicInputs(readResearchFiles(fileURLToPath(new URL(".", import.meta.url)))))
  }
}

export default defineConfig({
  plugins: [
    htmlServer({ entry: "/src/entry.server.ts", serverOutDir: ".vite/server" }),
    markdown({ islands: {}, inlineIslands: {}, frontmatter: PageFrontmatter }),
    findingsData
  ]
})
