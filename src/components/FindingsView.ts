import type { Headline, Overview } from "#domain/Findings"
import { AppRoute } from "#routes"
import type { Html } from "effect/ui/html"

// The findings theme: the brand tokens (Poppins, navy, yellow, ink on light grey), scoped to `.findings`,
// so the rest of the site keeps its own look. The stylesheet is inline in the head because the site has
// no stylesheet pipeline.
export const findingsCss = `
.findings { --navy: #0a0094; --yellow: #ffc836; --ink: #111827; --grey: #f2f2f2; --white: #ffffff;
  font-family: Poppins, "Segoe UI", Helvetica, Arial, sans-serif; color: var(--ink); background: var(--grey); }
.findings * { box-sizing: border-box; }
.findings-band { background: var(--navy); color: var(--white); padding: 2rem 1.5rem 1.5rem; border-bottom: 0.5rem solid var(--yellow); }
.findings-band h1 { margin: 0; font-size: 2rem; font-weight: 700; }
.findings-kicker { margin: 0 0 0.5rem; font-size: 0.875rem; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; }
.findings-body { max-width: 60rem; margin: 0 auto; padding: 1.5rem; }
.findings-lede { margin: 0 0 1.5rem; font-size: 1.125rem; }
.findings-answers, .findings-numbers { display: grid; gap: 1rem; margin: 0; padding: 0; list-style: none; }
.findings-answers { grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr)); }
.findings-numbers { grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr)); margin-top: 1.5rem; }
.findings-answer { background: var(--white); border-left: 0.375rem solid var(--navy); padding: 1rem 1.25rem; }
.findings-answer h2 { margin: 0 0 0.5rem; font-size: 1.125rem; color: var(--navy); }
.findings-answer p { margin: 0; line-height: 1.5; }
.findings-researching { font-style: italic; }
.findings-number { background: var(--navy); color: var(--white); padding: 1rem 1.25rem; }
.findings-number strong { display: block; font-size: 2.25rem; font-weight: 700; }
.findings-number span { font-size: 0.875rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em; }
.findings-rule { margin: 1rem 0 0; font-size: 0.9rem; }
.findings-method { margin: 1.5rem 0 0; font-weight: 600; }
.findings a:focus-visible { outline: 0.25rem solid var(--yellow); outline-offset: 2px; }
.findings-links { margin: 1.5rem 0 0; }
.findings-links a { color: var(--navy); font-weight: 700; }
`

// The answer to one question: its text when the data has one, and a research-in-progress note when not.
const Answer = <Msg>(h: Html.H<Msg>, question: string, answer: Headline) =>
  h.li.class("findings-answer").children(
    h.h2(question),
    answer.state === "ready"
      ? h.p.children(answer.text)
      : h.p.class("findings-researching").children("Research in progress. The answer appears when the data is in.")
  )

// The target's size and its sources, under the answers: each source a link that opens in a new tab, or the note that
// no source is registered. Empty when no target is sized.
const TargetSources = <Msg>(h: Html.H<Msg>, overview: Overview) =>
  h.div.class("findings-target-sources").children(
    overview.targetUnsourced
      ? h.p.class("findings-researching").children("No source is registered for this size.")
      : overview.targetSources.length === 0
      ? h.span()
      : h.p.children(
        "Source for the size: ",
        ...overview.targetSources.flatMap((source, index) => [
          ...(index === 0 ? [] : ["; "]),
          h.a.attrs({ href: source.url, target: "_blank", rel: "noopener noreferrer" }).children(`${source.title} (opens in a new tab)`)
        ])
      )
  )

// A headline number. With no records behind it, it shows a dash and a research-in-progress note, never a zero.
const Figure = <Msg>(h: Html.H<Msg>, label: string, value: number | null) =>
  h.li.class("findings-number").children(
    h.strong.children(value === null ? "—" : String(value)),
    h.span.children(label),
    ...(value === null ? [h.span.class("findings-researching").children("Research in progress")] : [])
  )

// The findings overview: its title band, the two answers, and the headline numbers. Its own layout, in
// the brand theme, inside the site's main element.
export const FindingsView = <Msg>(h: Html.H<Msg>, overview: Overview) =>
  h.div.class("findings").children(
    h.header.class("findings-band").children(
      h.p.class("findings-kicker").children("Holm's Mechanical"),
      h.h1("Findings")
    ),
    h.div.class("findings-body").children(
      h.p.class("findings-lede").children("Who to target and which fleets to call, from public research."),
      h.ul.class("findings-answers").children(
        Answer(h, "Who to target", overview.targets),
        Answer(h, "Which fleets to call", overview.calls)
      ),
      TargetSources(h, overview),
      h.p.class("findings-rule").children(overview.targetRule),
      h.p.class("findings-link").children(
        h.a.attr("href", AppRoute.WhyTilbury.href()).children("Why Tilbury: the segments and the channel-play matrix")
      ),
      h.ul.class("findings-numbers").children(
        Figure(h, "Prospects, excluding likely existing accounts", overview.prospects),
        Figure(h, "Segments", overview.segments),
        Figure(h, "Channel plays", overview.plays)
      ),
      h.p.class("findings-links").children(
        h.a.attr("href", AppRoute.FindingsProspects.href()).children("Fleet prospects, ranked for outreach")
      ),
      h.p.class("findings-method").children(
        "See ",
        h.a.attr("href", AppRoute.Method.href()).children("How it was found"),
        " for the research run, replayed."
      )
    )
  )
