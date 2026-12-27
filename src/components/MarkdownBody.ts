import { withBase } from "#routes"
import { Option } from "effect"
import { Markdown } from "effect/ui/html"
import type { Html } from "effect/ui/html"

// A root-relative URL in a body (`/brand-brief`) is a site path, so it carries the base path. A protocol-relative
// URL (`//host/a.css`) names another host and stays as written. A relative URL resolves against the page's own
// URL, which already carries the base path, so it stays as written too.
export const sitePath = (url: string): string => (url.startsWith("/") && !url.startsWith("//") ? withBase(url) : url)

// Renders a page body with the default views. A `#` heading in a body would be a second h1 on the
// page, which the title already is, so level 1 renders as h2. A link and an image are site paths the same way, so
// a diagram's SVG (`/diagrams/<slug>.svg`, see scripts/diagrams.mjs) carries the base path as a link does, and
// images load lazily.
export const MarkdownBody = <Msg>(h: Html.H<Msg>, document: Markdown.Document) =>
  Markdown.view(h, document, {
    views: {
      Heading: (h, heading, content) =>
        heading.level === 1 ? h.h2.children(content) : Markdown.defaultViews.Heading(h, heading, content),
      Link: (h, link, content) => Markdown.defaultViews.Link(h, { ...link, url: sitePath(link.url) }, content),
      // Lazy: a diagram's SVG carries its own fonts, and a page can hold several.
      Image: (h, { alt, title, url }) =>
        h.img.attr("src", sitePath(url)).attr("alt", alt).attr("title", Option.getOrUndefined(title))
          .attr("loading", "lazy").attr("decoding", "async")
    }
  })
