import { withBase } from "#routes"
import { Markdown } from "effect/ui/html"
import type { Html } from "effect/ui/html"

// A root-relative URL in a body (`/brand-brief`, or an image) is a site path, so it carries the base path.
const sitePath = (url: string): string => (url.startsWith("/") && !url.startsWith("//") ? withBase(url) : url)

// Renders a page body with the default views. A `#` heading in a body would be a second h1 on the
// page, which the title already is, so level 1 renders as h2.
export const MarkdownBody = <Msg>(h: Html.H<Msg>, document: Markdown.Document) =>
  Markdown.view(h, document, {
    views: {
      Heading: (h, heading, content) =>
        heading.level === 1 ? h.h2.children(content) : Markdown.defaultViews.Heading(h, heading, content),
      Link: (h, link, content) => Markdown.defaultViews.Link(h, { ...link, url: sitePath(link.url) }, content),
      Image: (h, image) => Markdown.defaultViews.Image(h, { ...image, url: sitePath(image.url) })
    }
  })
