import {
  type ProspectBoard,
  type ProspectRow,
  ProspectSearch,
  ProspectSort,
  findRow,
  isFiltered,
  type NotApplied,
  prospectOf,
  typeLabel,
  visibleRows
} from "#domain/Prospects"
import { AreaMap, areaMapCss } from "#components/AreaMap"
import { AppRoute } from "#routes"
import { Schema } from "effect"
import { UiSchema, type View } from "effect/ui"
import type { Html } from "effect/ui/html"
import { Dialog, DialogDismissReason } from "effect/ui/kit"

// The routes the prospects page answers: the ranked list, and the same list with one prospect's drawer open.
export const ProspectsRoute = AppRoute.subset(["FindingsProspects", "FindingsProspect"])
export type ProspectsRoute = typeof ProspectsRoute.Type

// What the page's controls and drawer say. A filter's value arrives as the control's text, so the page
// parses it; "" is the control's "any" choice.
export const ProspectsMessage = UiSchema.TaggedEnum({
  ChangedArea: { area: Schema.String },
  ChangedSector: { sector: Schema.String },
  ChangedFleet: { fleet: Schema.String },
  ChangedSignal: { signal: Schema.String },
  ChangedMinScore: { minScore: Schema.String },
  ChangedSort: { sort: ProspectSort },
  ClearedFilters: {},
  RequestedCloseDrawer: { reason: DialogDismissReason }
})
export type ProspectsMessage = typeof ProspectsMessage.Type

type H = Html.H<ProspectsMessage>

// The prospects theme. It is scoped to `.findings`, which the findings overview already sets, so the rest of
// the site keeps its own look. Inline in the head, like the findings theme.
const prospectsBaseCss = `
.findings-prospects .prospects-controls { display: grid; gap: 0.75rem; grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr));
  align-items: end; background: var(--white); padding: 1rem; border-top: 0.25rem solid var(--navy); }
.findings-prospects label { display: grid; gap: 0.25rem; font-size: 0.875rem; font-weight: 600; }
.findings-prospects select, .findings-prospects input { font: inherit; padding: 0.5rem; border: 1px solid var(--ink); background: var(--white); color: var(--ink); min-height: 2.5rem; }
.findings-prospects button { font: inherit; font-weight: 600; min-height: 2.5rem; padding: 0.5rem 1rem; border: 2px solid var(--navy); background: var(--navy); color: var(--white); cursor: pointer; }
.findings-prospects button:disabled { opacity: 0.5; cursor: default; }
.findings-prospects .prospects-note { margin: 1rem 0 0; font-size: 0.9375rem; }
.findings-prospects .prospects-table-wrap { overflow-x: auto; margin-top: 1rem; background: var(--white); border-left: 0.375rem solid var(--navy); }
.findings-prospects table { border-collapse: collapse; width: 100%; font-size: 0.9375rem; }
.findings-prospects th, .findings-prospects td { text-align: left; padding: 0.625rem 0.75rem; border-bottom: 1px solid #d4d4d8; vertical-align: top; }
.findings-prospects thead th { background: var(--navy); color: var(--white); font-size: 0.8125rem; text-transform: uppercase; letter-spacing: 0.04em; }
.findings-prospects tbody th a { color: var(--navy); font-weight: 700; }
.findings-prospects .prospects-pending { font-style: italic; color: #52525b; }
.findings-prospects .prospects-viewport { position: fixed; inset: 0; display: grid; place-items: center; padding: 1rem; z-index: 10; }
.findings-prospects .prospects-drawer { background: var(--white); color: var(--ink); width: min(40rem, 100%); max-height: 100%; overflow-y: auto;
  overscroll-behavior: contain; padding: 1.5rem; border-top: 0.5rem solid var(--yellow); box-shadow: 0 0.5rem 2rem rgba(0, 0, 0, 0.35); }
.findings-prospects .prospects-drawer h2 { margin: 0 0 0.5rem; color: var(--navy); font-size: 1.5rem; }
.findings-prospects .prospects-drawer h3 { margin: 1.25rem 0 0.5rem; font-size: 1rem; color: var(--navy); }
.findings-prospects .prospects-drawer ol, .findings-prospects .prospects-drawer ul { padding-left: 1.25rem; margin: 0; }
.findings-prospects .prospects-facts { display: grid; grid-template-columns: max-content 1fr; gap: 0.25rem 1rem; margin: 0; }
.findings-prospects .prospects-facts dt { font-weight: 600; }
.findings-prospects .prospects-facts dd { margin: 0; }
.findings-prospects .score-bar { display: flex; height: 1rem; background: #e4e4e7; margin: 0.5rem 0; }
.findings-prospects .score-fit { background: var(--navy); }
.findings-prospects .score-signal { background: var(--yellow); }
.findings-prospects .score-proximity { background: #52525b; }
.findings-prospects .prospects-close { margin-top: 1.25rem; }
.findings-prospects .prospects-timeline li { margin-bottom: 0.75rem; }
.findings-prospects .prospects-meta { margin: 0; font-size: 0.875rem; color: #52525b; }
.findings-prospects .findings-links { margin: 1rem 0 0; }
@media (max-width: 40rem) {
  .findings-prospects .prospects-controls { grid-template-columns: 1fr; }
  .findings-prospects .prospects-viewport { align-items: end; padding: 0; }
  .findings-prospects .prospects-drawer { width: 100%; max-height: 90vh; border-radius: 0; }
}
`

// The prospects theme: the list's styles, then the area map's.
export const prospectsCss = `${prospectsBaseCss}${areaMapCss}`

const SORT_LABELS: ReadonlyArray<readonly [ProspectSort, string]> = [
  ["score", "Score"],
  ["distance", "Distance"],
  ["fleet", "Fleet size"]
]

const sortOf = (value: string): ProspectSort => (value === "distance" || value === "fleet" ? value : "score")

const pointsText = (points: number): string => `${points} ${points === 1 ? "point" : "points"}`
// A part's width in the score bar: its share of the three parts.
const barWidth = (points: number, parts: number): string => (parts === 0 ? "0" : ((points / parts) * 100).toFixed(2))

// A fleet of one size is one number ("24"), and a range is two ("5 to 9").
const fleetText = (row: ProspectRow): string =>
  row.prospect.fleet_size.min === row.prospect.fleet_size.max
    ? `${row.prospect.fleet_size.min}`
    : `${row.prospect.fleet_size.min} to ${row.prospect.fleet_size.max}`
const scoreCell = (row: ProspectRow): string => (row.score === undefined ? "score pending" : String(row.score.total))
// "None on record" only when the prospect has no signal at all; a signal outside its window is on record. The
// points from a nearby listing are said in words, so the cell does not read as no signal (#36).
const topSignalCell = (row: ProspectRow): string =>
  row.signalNote !== undefined
    ? row.signalNote
    : row.topSignal !== undefined
    ? `${typeLabel(row.topSignal.signal.type)}, ${row.topSignal.signal.event_date}`
    : row.timeline.length === 0
    ? "None on record"
    : "None in its window"

// The as-of line: the date the signal windows are counted to, when the data gives one.
const asOfNote = (h: H, asOf: string | undefined) =>
  asOf === undefined ? undefined : h.p.class("prospects-meta").children(`Signal windows counted to ${asOf}`)

// A filter's options: the board's values, and the value the URL names too, so a filter the URL sets is shown
// in its control rather than read as "any".
const optionsWith = (values: ReadonlyArray<string>, current: string | undefined): ReadonlyArray<string> =>
  current === undefined || current === "" || values.includes(current) ? values : [...values, current]

// The filter controls: each one writes its part of the URL's search through the page's messages.
const Controls = (h: H, board: ProspectBoard, search: ProspectSearch, notApplied: NotApplied | null) =>
  h.section.attr("aria-label", "Filter and sort prospects").class("prospects-controls").children(
    h.label.children(
      "Area",
      h.select.value(search.area ?? "").on("change", ({ value }) => ProspectsMessage.ChangedArea({ area: value })).children(
        h.option.attr("value", "").children("Any area"),
        optionsWith(board.areas, search.area).map((area) => h.option.key(area).attr("value", area).children(area))
      )
    ),
    h.label.children(
      "Sector",
      h.select.value(search.sector ?? "").on("change", ({ value }) => ProspectsMessage.ChangedSector({ sector: value })).children(
        h.option.attr("value", "").children("Any sector"),
        optionsWith(board.sectors, search.sector).map((sector) => h.option.key(sector).attr("value", sector).children(sector))
      )
    ),
    h.label.children(
      "Fleet size, at least",
      h.input.attrs({ type: "number", min: "0", step: "1", inputmode: "numeric" })
        .attr("aria-invalid", notApplied === "fleet" ? "true" : "false")
        .value(search.fleet === undefined ? "" : String(search.fleet))
        .on("input", ({ value }) => ProspectsMessage.ChangedFleet({ fleet: value }))
    ),
    h.label.children(
      "Signal type",
      h.select.value(search.signal ?? "").on("change", ({ value }) => ProspectsMessage.ChangedSignal({ signal: value })).children(
        h.option.attr("value", "").children("Any signal"),
        optionsWith(board.signalTypes.map((signal) => signal.type), search.signal).map((type) =>
          h.option.key(type).attr("value", type).children(typeLabel(type))
        )
      )
    ),
    h.label.children(
      "Minimum score",
      h.input.attrs({ type: "number", min: "0", max: "100", step: "1", inputmode: "numeric" })
        .attr("aria-invalid", notApplied === "minScore" ? "true" : "false")
        .value(search.minScore === undefined ? "" : String(search.minScore))
        .on("input", ({ value }) => ProspectsMessage.ChangedMinScore({ minScore: value }))
    ),
    h.label.children(
      "Sort by",
      h.select.value(search.sort).on("change", ({ value }) => ProspectsMessage.ChangedSort({ sort: sortOf(value) })).children(
        SORT_LABELS.map(([sort, label]) => h.option.key(sort).attr("value", sort).children(label))
      )
    ),
    h.button.attr("type", "button").disabled(!isFiltered(search)).on("click", ProspectsMessage.ClearedFilters())
      .children("Clear filters")
  )

// A row: the name links to the prospect's drawer, and keeps the search, so closing the drawer keeps the list.
const RowView = (h: H, row: ProspectRow, search: ProspectSearch) =>
  h.tr.key(row.prospect.prospect_id).children(
    h.th.attr("scope", "row").children(
      h.a.attr("href", AppRoute.FindingsProspect.href({ params: { id: row.prospect.prospect_id }, search })).children(
        row.prospect.name
      )
    ),
    h.td.children(row.prospect.area),
    h.td.children(row.prospect.sector),
    h.td.children(fleetText(row)),
    h.td.children(`${row.prospect.distance_km} km`),
    h.td.children(row.prospect.cvse_likelihood),
    h.td.children(topSignalCell(row)),
    row.score === undefined
      ? h.td.class("prospects-pending").children(scoreCell(row))
      : h.td.children(scoreCell(row))
  )

const Table = (h: H, rows: ReadonlyArray<ProspectRow>, search: ProspectSearch) =>
  h.div.class("prospects-table-wrap").children(
    h.table.attr("aria-label", "Ranked prospects").children(
      h.thead.children(
        h.tr.children(
          h.th.attr("scope", "col").children("Name"),
          h.th.attr("scope", "col").children("Area"),
          h.th.attr("scope", "col").children("Sector"),
          h.th.attr("scope", "col").children("Fleet size"),
          h.th.attr("scope", "col").children("Distance"),
          h.th.attr("scope", "col").children("CVSE likelihood"),
          h.th.attr("scope", "col").children("Top switch signal"),
          h.th.attr("scope", "col").children("Score")
        )
      ),
      h.tbody.children(rows.map((row) => RowView(h, row, search)))
    )
  )

// One block of the drawer, with a heading.
const Block = (h: H, heading: string, ...children: View.Children<ProspectsMessage, never>) =>
  h.section.class("prospects-block").children(h.h3(heading), ...children)

const ScoreBlock = (h: H, row: ProspectRow) => {
  const parts = row.score === undefined ? 0 : row.score.fit + row.score.signal + row.score.proximity
  return Block(
    h,
    "Score",
    row.score === undefined
      ? h.p.class("prospects-pending").children("Score pending.")
      : h.div.children(
        h.p.children(`${row.score.total} of 100`),
        h.div.class("score-bar").attr("aria-hidden", "true").children(
          h.span.class("score-fit").attr("style", `width: ${barWidth(row.score.fit, parts)}%`),
          h.span.class("score-signal").attr("style", `width: ${barWidth(row.score.signal, parts)}%`),
          h.span.class("score-proximity").attr("style", `width: ${barWidth(row.score.proximity, parts)}%`)
        ),
        h.dl.class("prospects-facts").children(
          h.dt.children("Fit"),
          h.dd.children(pointsText(row.score.fit)),
          h.dt.children("Signal"),
          h.dd.children(pointsText(row.score.signal)),
          h.dt.children("Proximity"),
          h.dd.children(pointsText(row.score.proximity))
        )
      )
  )
}

const SourceList = (h: H, sources: ReadonlyArray<{ readonly source_id: string; readonly title: string; readonly canonical_locator: string }>) =>
  sources.length === 0
    ? h.p.children("No sources on record.")
    : h.ul.children(
      sources.map((source) =>
        h.li.key(source.source_id).children(
          h.a.attr("href", source.canonical_locator).attr("target", "_blank").attr("rel", "noopener").children(
          `${source.title} (opens in a new tab)`
        )
        )
      )
    )

// The drawer for a prospect that the ranking leaves out. It says only that it is not ranked: no address, and
// no reason, which is for the owner to decide what the public page may say.
const UnrankedBody = (h: H) => h.div.children(h.p.class("prospects-note").children("This prospect is not ranked."))

// The drawer for one prospect: its score, its signal timeline, its ties, and its sources.
const DrawerBody = (h: H, row: ProspectRow, asOf: string | undefined) =>
  h.div.children(
    h.p.class("prospects-lede").children(
      [row.prospect.area, row.prospect.sector, row.prospect.address].join(" · ")
    ),
    ScoreBlock(h, row),
    row.whyNow === undefined ? undefined : Block(h, "Why now", h.p.children(row.whyNow)),
    row.opener === undefined ? undefined : Block(h, "Draft opener", h.p.children(row.opener)),
    Block(
      h,
      "Switch signals",
      asOfNote(h, asOf),
      // The points from a nearby listing say so in place of "none on record", which would contradict them (#36).
      row.signalNote === undefined ? undefined : h.p.children(row.signalNote),
      row.timeline.length === 0
        ? row.signalNote === undefined
          ? h.p.children("No switch signals on record for this prospect yet.")
          : undefined
        : h.ol.class("prospects-timeline").children(
          row.timeline.map((entry) =>
            h.li.key(entry.signal.signal_id).children(
              h.time.attr("datetime", entry.signal.event_date).children(entry.signal.event_date),
              h.p.children(entry.label, entry.inWindow ? "" : " (outside its window, so it no longer counts)"),
              h.p.class("prospects-meta").children(`Strength ${entry.signal.strength.toFixed(1)} of 1`),
              SourceList(h, entry.sources)
            )
          )
        )
    ),
    row.links.length === 0
      ? undefined
      : Block(
        h,
        "Fleet competitors",
        h.ul.children(
          row.links.map((link) =>
            h.li.key(`${link.kind}-${link.competitor}`).children(
              h.p.children(
                link.kind === "probable_customer"
                  ? `Probable customer of ${link.competitor}`
                  : `Nearby fleet, near ${link.competitor}`
              ),
              h.p.class("prospects-meta").children(link.basis)
            )
          )
        )
      ),
    Block(
      h,
      "Facts",
      h.dl.class("prospects-facts").children(
        h.dt.children("Distance"),
        h.dd.children(`${row.prospect.distance_km} km`),
        h.dt.children("Fleet size"),
        h.dd.children(fleetText(row)),
        h.dt.children("Vehicles"),
        h.dd.children(row.prospect.vehicle_types.join(", ")),
        h.dt.children("CVSE likelihood"),
        h.dd.children(row.prospect.cvse_likelihood),
        h.dt.children("Current provider"),
        h.dd.children(row.provider ?? "Not named in the data")
      )
    ),
    Block(h, "Sources", SourceList(h, row.sources))
  )

// The drawer is a modal dialog the route opens: Escape asks to close, and closing asks the page to go back to
// the list. Where focus goes after a close is not verified here.
const Drawer = (h: H, open: { readonly name: string; readonly body: ReturnType<typeof DrawerBody> } | undefined) =>
  Dialog(h, {
    props: { open: open !== undefined },
    onEmit: {
      RequestedOpen: () => undefined,
      RequestedClose: ({ reason }) => ProspectsMessage.RequestedCloseDrawer({ reason }),
      Settled: () => undefined
    },
    view: (dialog) =>
      h.div(
        open === undefined
          ? undefined
          : dialog.portal(h.div)?.children(
            dialog.viewport(h.div.class("prospects-viewport")).children(
              dialog.popup(h.div.class("prospects-drawer")).children(
                dialog.title(h.h2).children(open.name),
                open.body,
                dialog.initialFocus(dialog.close(h.button.attr("type", "button").class("prospects-close"))).children("Close")
              )
            )
          )
      )
  })

// The page's title and body: the band, the lede, the filters, the table and the drawer.
export const ProspectsView = (
  h: H,
  props: { readonly route: ProspectsRoute; readonly board: ProspectBoard; readonly notApplied: NotApplied | null }
) => {
  const search = props.route.search
  const rows = visibleRows(props.board, search)
  const drawerRow = props.route._tag === "FindingsProspect" ? findRow(props.board, props.route.params.id) : undefined
  const drawerProspect = props.route._tag === "FindingsProspect" ? prospectOf(props.board, props.route.params.id) : undefined
  const pending = props.board.rows.filter((row) => row.score === undefined).length
  return h.div.class("findings findings-prospects").children(
    h.header.class("findings-band").children(
      h.p.class("findings-kicker").children("Holm's Mechanical"),
      h.h1("Fleet prospects")
    ),
    h.div.class("findings-body").children(
      h.p.class("findings-lede").children(
        "Businesses that run vehicles the shop can service and are not known fleet accounts, ranked for outreach."
      ),
      props.board.rows.length === 0
        ? h.p.class("prospects-note").children(
          props.board.unranked.length === 0
            ? "No prospects are on record yet. The ranked list appears when the research is in."
            : "Every prospect on record is a likely existing account, so none is ranked."
        )
        : h.div.children(
          Controls(h, props.board, search, props.notApplied),
          props.notApplied === null
            ? undefined
            : h.p.class("prospects-note").attr("role", "status").children(
              props.notApplied === "fleet"
                ? "Not applied: enter a whole number from 0 to 999."
                : "Not applied: enter a whole number from 0 to 100."
            ),
          !props.board.scored
            ? h.p.class("prospects-note").children("Scores are pending. The list is ranked by fleet size, then distance.")
            : pending > 0
            ? h.p.class("prospects-note").children(`${pending} ${pending === 1 ? "prospect has" : "prospects have"} no score yet.`)
            : undefined,
          h.p.class("prospects-note").attr("aria-live", "polite").children(`${rows.length} of ${props.board.rows.length} shown`),
          asOfNote(h, props.board.asOf),
          rows.length === 0
            ? h.p.class("prospects-note").children("No prospect matches these filters.")
            : Table(h, rows, search),
          // The map shows the same rows the table does, and its frame is the whole board, so it holds still as filters change.
          h.h2.children("Area map"),
          AreaMap(h, { board: props.board, rows, search }),
          Drawer(
            h,
            drawerRow !== undefined
              ? { name: drawerRow.prospect.name, body: DrawerBody(h, drawerRow, props.board.asOf) }
              : drawerProspect !== undefined
              ? { name: drawerProspect.name, body: UnrankedBody(h) }
              : undefined
          )
        ),
      h.p.class("findings-links").children(h.a.attr("href", AppRoute.Findings.href()).children("Back to the findings"))
    )
  )
}
