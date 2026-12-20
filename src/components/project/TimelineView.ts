// The timeline section. Signature (final; stream E replaces this file wholesale):
//   TimelineView(h, data: ProjectData): a view with no heading. The frame draws the page's h1.
import type { ProjectData } from "#content/Project"
import type { Html } from "effect/ui/html"

export const TimelineView = <Msg>(h: Html.H<Msg>, data: ProjectData) =>
  h.div.class("project-card").children(h.p.children(`The timeline will list ${data.timeline.length} dated items.`))
