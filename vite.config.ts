import { markdown } from "effect/ui/html/MarkdownVite"
import { defineConfig } from "vite"
import { PageFrontmatter } from "./src/domain/Page.ts"

// Compiles every Markdown file in content/ at build time, so no parser ships to the browser. The
// vocabulary is closed: no islands, so any directive fails the build. Frontmatter is checked
// against PageFrontmatter.
export default defineConfig({
  plugins: [
    markdown({ islands: {}, inlineIslands: {}, frontmatter: PageFrontmatter })
  ]
})
