import { Markdown } from "effect/ui/html"
import type { Html } from "effect/ui/html"

// Renders a page body with the default views. A `#` heading in a body would be a second h1 on the
// page, which the title already is, so level 1 renders as h2.
export const MarkdownBody = <Msg>(h: Html.H<Msg>, document: Markdown.Document) =>
  Markdown.view(h, document, {
    views: {
      Heading: (h, heading, content) =>
        heading.level === 1 ? h.h2.children(content) : Markdown.defaultViews.Heading(h, heading, content)
    }
  })
