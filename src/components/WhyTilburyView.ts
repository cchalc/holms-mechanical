import {
  type CellView,
  costLabelOf,
  type CostTier,
  type PlayView,
  type SegmentView,
  strengthWord,
  type Strength,
  type WhyTilburyView as View
} from "#domain/WhyTilbury"
import { AppRoute } from "#routes"
import { Schema } from "effect"
import { UiSchema } from "effect/ui"
import type { Html } from "effect/ui/html"

// The Why Tilbury view (#34): the segment toggles with each segment's size and drivers, and the segments-by-channels
// matrix. Every colour is a tone below, and the stylesheet is generated from the same table, so a test on the tones
// (test/ui/WhyTilbury.contrast.test.ts) checks the colours the page prints.

// A tone is the colours of one thing: its background, the text on it, and its border. Each text meets WCAG AA (4.5:1)
// on its own background. The matrix shades a cell by its strength, and the words in the cell say the strength too.
export interface Tone {
  readonly background: string
  readonly text: string
  readonly border: string
}

export const matrixTones: Readonly<Record<Strength | "none", Tone>> = {
  strong: { background: "#0a0094", text: "#ffffff", border: "#0a0094" },
  moderate: { background: "#ffc836", text: "#111827", border: "#111827" },
  weak: { background: "#f2f2f2", text: "#111827", border: "#111827" },
  none: { background: "#ffffff", text: "#4b5563", border: "#6b7280" }
}

export const badgeTones: Readonly<Record<CostTier, Tone>> = {
  free: { background: "#ffffff", text: "#0a0094", border: "#0a0094" },
  paid: { background: "#ffc836", text: "#111827", border: "#111827" }
}

export const tabTones: Readonly<{ readonly pressed: Tone; readonly idle: Tone }> = {
  pressed: { background: "#ffc836", text: "#111827", border: "#111827" },
  idle: { background: "#0a0094", text: "#ffffff", border: "#0a0094" }
}

// The WCAG contrast ratio of two colours written as #rrggbb.
export const contrastRatio = (a: string, b: string): number => {
  const luminance = (hex: string): number => {
    const channel = (value: number): number => {
      const c = value / 255
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
    }
    const n = Number.parseInt(hex.slice(1), 16)
    return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255)
  }
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05)
}

// The rules the view's own classes need. Only these colours are in the page's CSS, so the tones are the whole palette.
const toneRule = (selector: string, tone: Tone): string =>
  `${selector} { background: ${tone.background}; color: ${tone.text}; border-color: ${tone.border}; }`

export const whyTilburyCss = [
  ".findings .why-tabs { display: flex; flex-wrap: wrap; gap: .5rem; margin: 0 0 1.25rem; padding: 0; list-style: none; }",
  ".findings .why-tabs button { font: inherit; font-size: .9rem; font-weight: 600; padding: .5rem .85rem; border: 2px solid; cursor: pointer; text-align: left; }",
  ".findings .why-tabs button:focus-visible, .findings .why-cell:focus-visible { outline: 3px solid var(--ink); outline-offset: 2px; }",
  toneRule(".findings .why-tabs button[aria-pressed=\"false\"]", tabTones.idle),
  toneRule(".findings .why-tabs button[aria-pressed=\"true\"]", tabTones.pressed),
  ".findings .why-segment { background: var(--white); border-left: .375rem solid var(--navy); padding: 1rem 1.25rem; margin: 0 0 1.5rem; }",
  ".findings .why-segment h3 { margin: 0 0 .5rem; font-size: 1.25rem; color: var(--navy); }",
  ".findings .why-segment h4 { margin: 1rem 0 .375rem; font-size: 1rem; }",
  ".findings .why-segment ul { margin: 0; padding-left: 1.25rem; line-height: 1.5; }",
  ".findings .why-segment li + li { margin-top: .5rem; }",
  ".findings .why-size { font-weight: 600; margin: 0 0 .5rem; }",
  ".findings .why-note { font-size: .9rem; margin: .25rem 0 .75rem; }",
  ".findings .why-legend { display: flex; flex-wrap: wrap; gap: .5rem 1rem; font-size: .85rem; margin: 0 0 .75rem; padding: 0; list-style: none; }",
  ".findings .why-legend-swatch { display: inline-block; width: 1rem; height: 1rem; margin-right: .35rem; vertical-align: -.2rem; border: 2px solid; }",
  ".findings .why-matrix-wrap { overflow-x: auto; background: var(--white); padding: .5rem; margin-bottom: 1.5rem; }",
  ".findings .why-matrix { display: block; }",
  ".findings .why-head, .findings .why-row-label { display: flex; align-items: flex-end; height: 100%; margin: 0; font-size: .85rem; font-weight: 600; color: var(--navy); line-height: 1.25; }",
  ".findings .why-row-label { align-items: center; }",
  ".findings .why-cell { width: 100%; height: 100%; margin: 0; border: 0; background: transparent; font: inherit; text-align: left; padding: .5rem .6rem; cursor: pointer; display: flex; flex-direction: column; justify-content: space-between; gap: .25rem; font-size: .8rem; font-weight: 600; }",
  ".findings .why-cell[disabled] { cursor: default; font-weight: 400; }",
  ".findings .why-cell-cost { font-weight: 700; }",
  ...Object.entries(matrixTones).map(([key, tone]) => `.findings .why-cell.${key} { color: ${tone.text}; }`),
  ".findings .why-badge { display: inline-block; font-size: .75rem; font-weight: 700; padding: .1rem .45rem; border: 2px solid; text-transform: uppercase; letter-spacing: .03em; }",
  toneRule(".findings .why-badge.free", badgeTones.free),
  toneRule(".findings .why-badge.paid", badgeTones.paid),
  ".findings .why-detail { background: var(--white); padding: 1rem 1.25rem; border-top: .25rem solid var(--navy); margin-bottom: 1.5rem; }",
  ".findings .why-detail h3 { margin: 0 0 .5rem; font-size: 1.125rem; color: var(--navy); }",
  ".findings .why-detail dl { display: grid; grid-template-columns: max-content 1fr; gap: .375rem 1rem; margin: .75rem 0; }",
  ".findings .why-detail dt { font-weight: 600; }",
  ".findings .why-detail dd { margin: 0; }",
  ".findings .why-detail ul { margin: .25rem 0 0; padding-left: 1.25rem; line-height: 1.5; }",
  ".findings .why-detail li + li { margin-top: .5rem; }",
  ".findings .why-link-note { font-size: .85rem; }",
  "@media (max-width: 40rem) { .findings .why-tabs button { flex: 1 1 100%; } .findings-band h1 { font-size: 1.625rem; } }"
].join("\n")

// ---------------------------------------------------------------------------------------------------
// The page's state: the selected segment and the selected cell. A cell is a segment and a channel.
// ---------------------------------------------------------------------------------------------------

export const CellRef = Schema.Struct({ segment: Schema.String, channel: Schema.String })
export type CellRef = typeof CellRef.Type

export const WhyTilburyModel = Schema.Struct({
  segment: Schema.String,
  cell: Schema.NullOr(CellRef)
})
export type WhyTilburyModel = typeof WhyTilburyModel.Type

export const WhyTilburyMessage = UiSchema.TaggedEnum({
  SelectedSegment: { segment: Schema.String },
  SelectedCell: { segment: Schema.String, channel: Schema.String }
})
export type WhyTilburyMsg = typeof WhyTilburyMessage.Type

// ---------------------------------------------------------------------------------------------------
// The view. Each builder is a plain function of `h`, so the page's view calls them with its model.
// ---------------------------------------------------------------------------------------------------

const MATRIX = { label: 220, head: 72, cell: 128, row: 96, gap: 8 } as const

// A cell's cost in words; a cell with no plays has none.
const cellCostText = (cost: CellView["cost"]): string =>
  cost === null ? "No play yet" : cost === "free" ? "Free" : cost === "paid" ? costLabelOf("paid") : "Free and paid"

const segmentOf = (view: View, id: string): SegmentView | undefined => view.segments.find((item) => item.id === id)
const cellOf = (view: View, segment: string, channel: string): CellView | undefined =>
  view.cells.find((item) => item.segmentId === segment && item.channelId === channel)

// A source as a link. It opens in a new tab, and the text says so.
const SourceLink = <Msg>(h: Html.H<Msg>, source: { readonly title: string; readonly url: string }) =>
  h.a.attrs({ href: source.url, target: "_blank", rel: "noopener noreferrer" })
    .children(`${source.title} (opens in a new tab)`)

// The segment's panel: its size, its summary and its drivers, each with the sources it cites.
const SegmentPanel = <Msg>(h: Html.H<Msg>, view: View, segment: SegmentView) =>
  h.section.class("why-segment").attr("aria-label", segment.name).children(
    h.h3(segment.name),
    h.p.class("why-size").children(`Size: ${segment.size}`),
    ...(segment.sizeDetail === null ? [] : [h.p.class("why-note").children(segment.sizeDetail)]),
    ...(segment.sizeDetail === null
      ? []
      : [
        segment.sizeSources.length === 0
          ? h.p.class("why-note").children("No source is registered for this size.")
          : h.ul.class("why-note").children(segment.sizeSources.map((source) => h.li.children(SourceLink(h, source))))
      ]),
    h.p.children(segment.summary),
    // The summary is not a claim in the research, so no source is registered for it.
    h.p.class("why-note").children("No source is registered for this summary."),
    ...(view.leadId === segment.id
      ? [h.p.class("why-note").children("This is the target the findings overview names.")]
      : []),
    h.h4("Why they would choose Holm's"),
    h.ul.children(
      segment.drivers.map((driver) =>
        h.li.children(
          h.p.children(driver.text),
          driver.sources.length === 0
            ? h.p.class("why-note").children("No source is registered for this driver.")
            : h.ul.class("why-note").children(driver.sources.map((source) => h.li.children(SourceLink(h, source))))
        )
      )
    )
  )

// The matrix: an SVG with a row per segment and a column per channel. Each cell is a native button inside the SVG, with
// its shading drawn as the rectangle beneath. Its name says the segment, the channel and the strength in words.
const MatrixSvg = (h: Html.H<WhyTilburyMsg>, view: View, model: WhyTilburyModel) => {
  const width = MATRIX.label + view.channels.length * (MATRIX.cell + MATRIX.gap)
  const height = MATRIX.head + view.segments.length * (MATRIX.row + MATRIX.gap)
  const columnX = (index: number) => MATRIX.label + index * (MATRIX.cell + MATRIX.gap)
  const rowY = (index: number) => MATRIX.head + index * (MATRIX.row + MATRIX.gap)
  return h.svg.class("why-matrix").attrs({
    width: String(width),
    height: String(height),
    viewBox: `0 0 ${width} ${height}`,
    role: "group",
    "aria-label": "Channel-play matrix: segments by channels"
  }).children(
    ...view.channels.map((channel, column) =>
      h.foreignObject.attrs({ x: String(columnX(column)), y: "0", width: String(MATRIX.cell), height: String(MATRIX.head) })
        .children(h.div.class("why-head").children(channel.name))
    ),
    ...view.segments.flatMap((segment, row) => [
      h.foreignObject.attrs({ x: "0", y: String(rowY(row)), width: String(MATRIX.label - MATRIX.gap), height: String(MATRIX.row) })
        .children(h.div.class("why-row-label").children(segment.name)),
      ...view.channels.map((channel, column) => {
        const cell = cellOf(view, segment.id, channel.id)
        const strength = cell?.strength ?? null
        const tone = matrixTones[strength ?? "none"]
        const empty = cell === undefined || cell.playIds.length === 0
        const selected = model.cell?.segment === segment.id && model.cell?.channel === channel.id
        const x = String(columnX(column))
        const y = String(rowY(row))
        const cellWidth = String(MATRIX.cell)
        const cellHeight = String(MATRIX.row)
        const costText = cellCostText(cell?.cost ?? null)
        const strengthText = strength === null ? "No play yet" : `${strengthWord(strength)} evidence`
        return [
          h.rect.attrs({
            x,
            y,
            width: cellWidth,
            height: cellHeight,
            rx: "6",
            fill: tone.background,
            stroke: tone.border,
            "stroke-width": selected ? "5" : "2",
            "stroke-dasharray": strength === "weak" || strength === null ? "6 4" : "0"
          }),
          h.foreignObject.attrs({ x, y, width: cellWidth, height: cellHeight }).children(
            h.button.attrs({
              type: "button",
              class: `why-cell ${strength ?? "none"}`,
              "aria-label": `${segment.name} through ${channel.name}: ${cell?.label ?? "No play yet"}`,
              ...(empty ? { disabled: "" } : {})
            })
              .attr("aria-pressed", selected ? "true" : "false")
              .on("click", WhyTilburyMessage.SelectedCell({ segment: segment.id, channel: channel.id }))
              .children(
                h.span.children(strengthText),
                h.span.class("why-cell-cost").children(costText)
              )
          )
        ]
      })
    ])
  )
}

// The sources a cost range rests on: the play's claims' sources, each once, or the note that none is registered.
const costSourcesNote = <Msg>(h: Html.H<Msg>, play: PlayView) => {
  const seen = new Set<string>()
  const sources = play.claims.flatMap((claim) => claim.sources).filter((source) => {
    if (seen.has(source.id)) return false
    seen.add(source.id)
    return true
  })
  return sources.length === 0
    ? h.p.class("why-note").children("No source is registered for this cost range.")
    : h.p.class("why-note").children(
      "The cost range rests on these sources: ",
      ...sources.flatMap((source, index) => [...(index === 0 ? [] : ["; "]), SourceLink(h, source)])
    )
}

// One play in the detail: its words, its cost and range, its kickstart issue and its claims with their sources.
const PlayDetail = <Msg>(h: Html.H<Msg>, play: PlayView) =>
  h.article.children(
    h.h3(play.play),
    h.p.children(`Channel: ${play.channel}`),
    h.dl.children(
      h.dt("Evidence"),
      h.dd.children(`${strengthWord(play.strength)} evidence`),
      h.dt("Cost"),
      h.dd.children(
        h.span.class(`why-badge ${play.cost}`).children(play.costLabel),
        play.costRange === null ? "" : ` ${play.costRange}`,
        // The range rests on the claims the play cites, so it links their sources.
        ...(play.costRange === null ? [] : [costSourcesNote(h, play)])
      ),
      h.dt("Kickstart"),
      h.dd.children(play.kickstart === null ? "Not in the kickstart yet" : `Kickstart issue #${play.kickstart}`)
    ),
    h.h4("Claims and sources"),
    play.claims.length === 0
      ? h.p.class("why-note").children("No claim is registered for this play.")
      : h.ul.children(
        play.claims.map((claim) =>
          h.li.children(
            h.p.children(claim.text),
            claim.sources.length === 0
              ? h.p.class("why-note").children("No source is registered for this claim.")
              : h.ul.class("why-note").children(claim.sources.map((source) => h.li.children(SourceLink(h, source))))
          )
        )
      )
  )

// The cell's detail: the play behind the selected cell, or a prompt, or the words "No play yet".
const CellDetail = <Msg>(h: Html.H<Msg>, view: View, cell: CellRef | null) => {
  const found = cell === null ? undefined : cellOf(view, cell.segment, cell.channel)
  const segment = cell === null ? undefined : segmentOf(view, cell.segment)
  const channel = view.channels.find((item) => item.id === cell?.channel)
  if (found === undefined || segment === undefined || channel === undefined) {
    return h.section.class("why-detail").attr("aria-live", "polite").children(
      h.p.children("Select a cell in the matrix to read its play, its cost and its sources.")
    )
  }
  const plays = view.plays.filter((play) => found.playIds.includes(play.id))
  return h.section.class("why-detail").attr("aria-live", "polite").attr("aria-label", "Selected cell").children(
    h.p.children(`${segment.name}, through ${channel.name}`),
    plays.length === 0
      ? h.p.children("No play yet for this segment through this channel.")
      : h.div.children(plays.map((play) => PlayDetail(h, play)))
  )
}

// The page's body: the intro, the segment toggles, the selected segment, the matrix, and the cell's detail.
export const WhyTilburyBody = (h: Html.H<WhyTilburyMsg>, view: View, model: WhyTilburyModel) => {
  const segment = segmentOf(view, model.segment) ?? view.segments[0]
  return h.div.class("findings").children(
    h.header.class("findings-band").children(
      h.p.class("findings-kicker").children("Holm's Mechanical"),
      h.h1("Why Tilbury")
    ),
    h.div.class("findings-body").children(
      h.p.class("findings-lede").children(
        "Why drivers choose a shop in an industrial park, and which channel plays reach them. Free plays come first, and paid plays are for when you're ready."
      ),
      h.p.class("why-link-note").children(h.a.attr("href", AppRoute.Findings.href()).children("Back to the findings overview")),
      h.h2("Segments"),
      h.p.class("why-note").children(view.targetRule),
      view.segments.length === 0
        ? h.p.class("findings-researching").children("Research in progress. The segments appear when the data is in.")
        : h.div.class("why-tabs").attr("role", "group").attr("aria-label", "Segments").children(
          view.segments.map((item) =>
            h.button.attrs({ type: "button" })
              .attr("aria-pressed", item.id === segment?.id ? "true" : "false")
              .on("click", WhyTilburyMessage.SelectedSegment({ segment: item.id }))
              .children(item.name)
          )
        ),
      segment === undefined ? h.span() : SegmentPanel(h, view, segment),
      h.h2("Channel-play matrix"),
      h.p.class("why-note").children(
        "Each cell is one segment through one channel. Select a cell to read its play. Columns group the research's channel names by keyword. On a small screen, scroll sideways to see every channel."
      ),
      h.ul.class("why-legend").attr("aria-label", "Shading key").children(
        h.li.children(h.span.class("why-legend-swatch").attrs({ style: `background: ${matrixTones.strong.background}; border-color: ${matrixTones.strong.border};`, "aria-hidden": "true" }), "Strong evidence"),
        h.li.children(h.span.class("why-legend-swatch").attrs({ style: `background: ${matrixTones.moderate.background}; border-color: ${matrixTones.moderate.border};`, "aria-hidden": "true" }), "Moderate evidence"),
        h.li.children(h.span.class("why-legend-swatch").attrs({ style: `background: ${matrixTones.weak.background}; border-color: ${matrixTones.weak.border}; border-style: dashed;`, "aria-hidden": "true" }), "Weak evidence"),
        h.li.children(h.span.class("why-badge free").children("Free"), " starts now"),
        h.li.children(h.span.class("why-badge paid").children(costLabelOf("paid")))
      ),
      h.div.class("why-matrix-wrap").children(MatrixSvg(h, view, model)),
      CellDetail(h, view, model.cell)
    )
  )
}
