import { findingsCss } from "#components/FindingsView"
import { WhyTilburyBody, WhyTilburyMessage, WhyTilburyModel, whyTilburyCss } from "#components/WhyTilburyView"
import { WhyTilburyView } from "#domain/WhyTilbury"
import { AppRoute } from "#routes"
import { Schema } from "effect"
import { Head } from "effect/ui"
import { Html, HtmlHead } from "effect/ui/html"

// The Why Tilbury view at /findings/why-tilbury. The view is the page's data, built at build time from the research, so
// a test can give it any view. The model holds the selected segment and cell, and nothing else.
export const WhyTilburyPage = Html.component({
  name: "WhyTilburyPage",
  props: Schema.Struct({ view: WhyTilburyView }),
  model: WhyTilburyModel,
  message: WhyTilburyMessage
}).make({
  // The first view opens on the lead segment, the one the overview names as the target.
  init: ($) => ({ segment: $.props.view.leadId ?? $.props.view.segments[0]?.id ?? "", cell: null }),
  update: {
    // A segment that is not in the data is ignored, so the model never names one the view cannot show.
    SelectedSegment: ($, { segment }) =>
      $.props.view.segments.some((item) => item.id === segment) ? $.evolve({ segment }) : $.model,
    // Only a cell the data has is selected.
    SelectedCell: ($, { segment, channel }) =>
      $.props.view.cells.some((cell) => cell.segmentId === segment && cell.channelId === channel)
        ? $.evolve({ cell: { segment, channel } })
        : $.model
  },
  head: () => [
    Head.title("Why Tilbury"),
    HtmlHead.link({ rel: "canonical", href: AppRoute.WhyTilbury.href() }),
    HtmlHead.style(findingsCss, { key: "findings-theme" }),
    HtmlHead.style(whyTilburyCss, { key: "why-tilbury-theme" })
  ],
  view: (h, model) => WhyTilburyBody(h, h.props.view, model)
})
