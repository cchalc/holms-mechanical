// The choose section. Signature (final; stream F replaces this file wholesale):
//   ChoiceSheetView(h, data: ProjectData): a view with no heading. The frame draws the page's h1.
import type { ProjectData } from "#content/Project"
import type { Html } from "effect/ui/html"

export const ChoiceSheetView = <Msg>(h: Html.H<Msg>, data: ProjectData) =>
  h.div.class("project-card").children(h.p.children(`${data.initiatives.length} initiatives are waiting for a choice.`))
