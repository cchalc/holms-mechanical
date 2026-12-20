// The decisions section. Signature (final; stream E replaces this file wholesale):
//   DecisionsView(h, data: ProjectData): a view with no heading. The frame draws the page's h1.
import type { ProjectData } from "#content/Project"
import type { Html } from "effect/ui/html"

export const DecisionsView = <Msg>(h: Html.H<Msg>, data: ProjectData) =>
  h.div.class("project-card").children(h.p.children(`The decision record holds ${data.chains.length} goals.`))
