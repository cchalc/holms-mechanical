import { findingsCss } from "#components/FindingsView"
import { MethodReplay, replayCss } from "#components/MethodReplay"
import { ReplayInput } from "#domain/Replay"
import { AppRoute } from "#routes"
import { Schema } from "effect"
import { Head } from "effect/ui"
import { Html, HtmlHead } from "effect/ui/html"

// The method page at /findings/method: the research run, replayed, in the findings theme. The run's data is
// passed in by the root from the research decoded at build time, so a test can give it any runs.
export const MethodPage = Html.component({
  name: "MethodPage",
  props: Schema.Struct({ replay: ReplayInput }),
  model: Schema.Struct({}),
  message: Schema.Never
}).make({
  init: () => ({}),
  update: ($) => $.model,
  head: () => [
    Head.title("How it was found"),
    HtmlHead.link({ rel: "canonical", href: AppRoute.Method.href() }),
    HtmlHead.style(findingsCss, { key: "findings-theme" }),
    HtmlHead.style(replayCss, { key: "findings-replay" })
  ],
  view: (h) =>
    h.div.class("findings").children(
      h.header.class("findings-band").children(
        h.p.class("findings-kicker").children("Holm's Mechanical"),
        h.h1("How it was found")
      ),
      h.div.class("findings-body").children(
        h.p.class("findings-lede").children(
          "The method is the run itself: every source the research fetched, in the order and at the time it ran."
        ),
        h.p.class("replay-link").children(h.a.attr("href", AppRoute.Findings.href()).children("Back to the findings")),
        MethodReplay(h, { key: "replay", props: h.props.replay })
      )
    )
})
