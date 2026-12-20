import {
  type LabelRequest,
  type MapLabel,
  type Point,
  MAP_VIEWPORT,
  RING_KM,
  SHOP,
  areaRequestsOf,
  mapLayoutOf,
  placeLabels,
  projectionOf
} from "#domain/AreaMap"
import type { MapCompetitor, ProspectBoard, ProspectRow, ProspectSearch } from "#domain/Prospects"
import { AppRoute } from "#routes"
import type { Html } from "effect/ui/html"

// The area map on the prospects page (#36): the shop, its straight-line rings, the prospects the filters keep, and
// every fleet competitor. It is one SVG drawn on one projection fitted to the whole board, so the map does not move
// when a filter changes. Shape carries each kind (circle, diamond, square), so no point depends on its colour.
//
// The table is the keyboard path: it links each prospect to the same drawer. The map's points are therefore out of
// the tab order and hidden from assistive technology, and the SVG's text alternative describes the clusters (#93).

// The map's styles, appended to the prospects theme. No animation: nothing moves, so reduced motion needs no rule.
// Below 30rem the SVG text is too small to read at the viewBox's scale, so its labels give way to the key.
export const areaMapCss = `
.findings-prospects .area-map { margin: 1rem 0 0; background: var(--white); border-left: 0.375rem solid var(--navy); padding: 1rem; }
.findings-prospects .area-map-frame { position: relative; width: 100%; max-width: 40rem; margin: 0 auto; aspect-ratio: 4 / 3; }
.findings-prospects .area-map-svg { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
.findings-prospects .area-map-ring { fill: none; stroke: #52525b; stroke-width: 1; stroke-dasharray: 4 3; }
.findings-prospects .area-map-ring-label, .findings-prospects .area-map-area, .findings-prospects .area-map-badge,
.findings-prospects .area-map-shop-label { fill: var(--ink); stroke: #ffffff; stroke-width: 3px; stroke-linejoin: round; paint-order: stroke; font-family: inherit; }
.findings-prospects .area-map-ring-label, .findings-prospects .area-map-badge, .findings-prospects .area-map-shop-label { font-size: 12px; font-weight: 600; }
.findings-prospects .area-map-area { font-size: 13px; font-weight: 700; }
.findings-prospects .area-map-competitor { fill: #ffffff; stroke: #52525b; stroke-width: 2; }
.findings-prospects .area-map-prospect { fill: var(--navy); stroke: #ffffff; stroke-width: 1.5; }
.findings-prospects .area-map-shop { fill: var(--ink); stroke: #ffffff; stroke-width: 1.5; }
.findings-prospects .area-map-points { position: absolute; inset: 0; margin: 0; padding: 0; list-style: none; pointer-events: none; }
.findings-prospects .area-map-points li { position: absolute; width: 2rem; height: 2rem; transform: translate(-50%, -50%); }
.findings-prospects .area-map-point, .findings-prospects .area-map-competitor-point, .findings-prospects .area-map-shop-point {
  display: block; width: 100%; height: 100%; border-radius: 50%; }
.findings-prospects .area-map-point { pointer-events: auto; }
.findings-prospects .area-map-point:focus-visible { outline: 3px solid var(--ink); outline-offset: 2px; }
.findings-prospects .area-map-caption { margin: 0.75rem 0 0; font-size: 0.875rem; color: #52525b; }
.findings-prospects .area-map-legend { display: block; margin: 0.75rem 0 0; padding-left: 1.25rem; font-size: 0.9375rem; }
@media (max-width: 30rem) {
  .findings-prospects .area-map-ring-label, .findings-prospects .area-map-area, .findings-prospects .area-map-badge,
  .findings-prospects .area-map-shop-label { display: none; }
}
`

const fixed = (value: number): string => value.toFixed(2)
const percent = (fraction: number): string => (fraction * 100).toFixed(3)

// A diamond of half-width 6 px centred on a point: the fleet competitors' shape.
const diamond = (point: Point): string => {
  const vertices: ReadonlyArray<readonly [number, number]> = [
    [point.x, point.y - 6],
    [point.x + 6, point.y],
    [point.x, point.y + 6],
    [point.x - 6, point.y]
  ]
  return vertices.map(([x, y]) => `${fixed(x)},${fixed(y)}`).join(" ")
}

// A competitor's badge in full, for the key: listed for sale, or closed, changed or sold. Unconfirmed when a claim
// behind the listing is not supported, and the badge says so. Undefined for an open competitor with no listing.
const badgeOf = (competitor: MapCompetitor): string | undefined => {
  if (competitor.listing === "unconfirmed") return "Listed for sale (unconfirmed)"
  if (competitor.listing === "confirmed") return "Listed for sale"
  return competitor.status === "open" ? undefined : competitor.status.charAt(0).toUpperCase() + competitor.status.slice(1)
}

// The same badge in the map's short form, which fits between the markers: "For sale (unconfirmed)" (#93). The map
// labels a badge with this; the key keeps badgeOf's full wording.
const mapBadgeOf = (competitor: MapCompetitor): string | undefined => {
  if (competitor.listing === "unconfirmed") return "For sale (unconfirmed)"
  if (competitor.listing === "confirmed") return "For sale"
  return badgeOf(competitor)
}

// A competitor's name for a screen reader and the key: its name, area, and the status and listing the badge shows.
export const competitorText = (competitor: MapCompetitor): string =>
  [`${competitor.name}, ${competitor.area}`, badgeOf(competitor)]
    .filter((part): part is string => part !== undefined)
    .join(", ")

// A prospect's point is named for the business, its area, and its score when it has one.
const prospectText = (row: ProspectRow): string =>
  [`${row.prospect.name}, ${row.prospect.area}`, row.score === undefined ? undefined : `score ${row.score.total}`]
    .filter((part): part is string => part !== undefined)
    .join(", ")

// The two areas that hold most of a set of points, most first, ties by name: "Tilbury and Annacis Island".
const clustersOf = (areas: ReadonlyArray<string>): string => {
  const counts = new Map<string, number>()
  for (const area of areas) counts.set(area, (counts.get(area) ?? 0) + 1)
  const top = [...counts.entries()]
    .sort(([a, x], [b, y]) => y - x || (a < b ? -1 : a > b ? 1 : 0))
    .slice(0, 2)
    .map(([area]) => area)
  return top.length === 0 ? "no area" : top.join(" and ")
}

// The map: a figure with the SVG, the points as links laid over it, the key, and the caption.
export const AreaMap = <M>(
  h: Html.H<M>,
  props: { readonly board: ProspectBoard; readonly rows: ReadonlyArray<ProspectRow>; readonly search: ProspectSearch }
) => {
  const { board } = props
  // The frame: every point on the board, filtered or not, so the positions and the rings never move.
  const frame = [...board.rows.map((row) => row.prospect.location), ...board.competitors.map((c) => c.location)]
  const projection = projectionOf(frame)
  const layout = mapLayoutOf(frame, props.rows.map((row) => ({ id: row.prospect.prospect_id, location: row.prospect.location })))
  const { width, height } = projection.viewport
  const place = (point: Point): string => `left: ${percent(point.x / width)}%; top: ${percent(point.y / height)}%`
  const shop = projection.project(SHOP)

  // The labels: the shop's first, then each listed competitor's badge, then each area's, each clear of the rest.
  const badged = board.competitors.filter((competitor) => badgeOf(competitor) !== undefined)
  // The areas are the whole board's, so a filter changes neither the labels nor the key's list of them.
  const areaRequests = areaRequestsOf([
    ...board.rows.map((row) => ({ area: row.prospect.area, location: row.prospect.location })),
    ...board.competitors.map((competitor) => ({ area: competitor.area, location: competitor.location }))
  ])
  const requests: ReadonlyArray<LabelRequest> = [
    { text: "Holm's Mechanical", at: SHOP },
    ...badged.map((competitor) => ({ text: mapBadgeOf(competitor) ?? "", at: competitor.location })),
    ...areaRequests
  ]
  const { rings: ringLabels, placed } = placeLabels(requests, frame.concat([SHOP]), projection)
  const shopLabel = placed[0]
  const badgeLabels = placed.slice(1, 1 + badged.length)
  const areaLabels = placed.slice(1 + badged.length)
  const shownAreas = props.rows.map((row) => row.prospect.area)
  const competitorAreas = board.competitors.map((competitor) => competitor.area)
  const prospectsText = props.rows.length === 0
    ? "No prospects match the filters."
    : `${props.rows.length} prospects shown, clustered in ${clustersOf(shownAreas)}.`

  const labelAttrs = (label: MapLabel, className: string) => ({
    class: className,
    x: fixed(label.x),
    y: fixed(label.y),
    "text-anchor": label.anchor
  })

  return h.figure.class("area-map").children(
    h.div.class("area-map-frame").children(
      h.svg.class("area-map-svg").attrs({
        viewBox: `0 0 ${MAP_VIEWPORT.width} ${MAP_VIEWPORT.height}`,
        role: "img",
        "aria-label": `Area map around the shop, a visual summary of the list. ${prospectsText} ${board.competitors.length} fleet competitors, clustered in ${clustersOf(competitorAreas)}. Rings are at ${RING_KM.join(", ")} km, straight-line. The prospects are in the table.`
      }).children(
        h.rect.attrs({ x: "0", y: "0", width: String(width), height: String(height), fill: "#ffffff" }),
        layout.rings.map(({ km, path }) => h.path.key(`ring-${km}`).attrs({ class: "area-map-ring", d: path })),
        ringLabels.map((label) => h.svgText.key(`ring-label-${label.text}`).attrs(labelAttrs(label, "area-map-ring-label")).children(label.text)),
        areaLabels.flatMap((label, index) =>
          label === undefined ? [] : [h.svgText.key(`area-${index}`).attrs(labelAttrs(label, "area-map-area")).children(areaRequests[index]?.text ?? "")]
        ),
        badged.map((competitor, index) => {
          const at = projection.project(competitor.location)
          const label = badgeLabels[index]
          return h.g.key(`competitor-${competitor.competitor_id}`).children(
            h.polygon.attrs({ class: "area-map-competitor", points: diamond(at), "aria-hidden": "true" }),
            label === undefined ? undefined : h.svgText.attrs(labelAttrs(label, "area-map-badge")).children(label.text)
          )
        }),
        board.competitors.filter((competitor) => badgeOf(competitor) === undefined).map((competitor) =>
          h.polygon.key(competitor.competitor_id).attrs({
            class: "area-map-competitor",
            points: diamond(projection.project(competitor.location)),
            "aria-hidden": "true"
          })
        ),
        layout.points.map((point) =>
          h.circle.key(point.id).attrs({
            class: "area-map-prospect",
            cx: fixed(point.at.x),
            cy: fixed(point.at.y),
            r: "5",
            "aria-hidden": "true"
          })
        ),
        // The shop is drawn last, so no prospect's circle covers its square (#93 review).
        h.rect.attrs({
          class: "area-map-shop",
          x: fixed(shop.x - 6),
          y: fixed(shop.y - 6),
          width: "12",
          height: "12",
          "aria-hidden": "true"
        }),
        shopLabel === undefined ? undefined : h.svgText.attrs(labelAttrs(shopLabel, "area-map-shop-label")).children("Holm's Mechanical")
      ),
      // The points are not in the tab order: the table links the same drawers. A point is hidden from assistive
      // technology, and the SVG's text alternative above stands for the map.
      h.ul.class("area-map-points").attrs({ "aria-hidden": "true" }).children(
        props.rows.map((row) =>
          h.li.key(`point-${row.prospect.prospect_id}`).attr("style", place(projection.project(row.prospect.location))).children(
            h.a.class("area-map-point")
              .attr("href", AppRoute.FindingsProspect.href({ params: { id: row.prospect.prospect_id }, search: props.search }))
              .attr("data-prospect", row.prospect.prospect_id)
              .attr("tabindex", "-1")
              .attr("aria-hidden", "true")
              .attr("aria-label", prospectText(row))
          )
        ),
        board.competitors.map((competitor) =>
          h.li.key(`competitor-point-${competitor.competitor_id}`)
            .attr("style", place(projection.project(competitor.location)))
            .children(h.span.class("area-map-competitor-point").attr("aria-label", competitorText(competitor)))
        ),
        h.li.key("shop-point").attr("style", place(shop)).children(
          h.span.class("area-map-shop-point").attr("aria-label", "Holm's Mechanical, the shop")
        )
      )
    ),
    h.ul.class("area-map-legend").attr("aria-label", "Map key").children(
      h.li.key("key-areas").children(`Areas: ${areaRequests.map((request) => request.text).join(", ")}.`),
      h.li.key("key-rings").children(`Rings: ${RING_KM.join(", ")} km, straight-line from the shop.`),
      h.li.key("key-shape").children("Circles are prospects, diamonds are fleet competitors, and the square is the shop."),
      // Every badged competitor, a listing or a status other than open, named in full.
      badged.length === 0
        ? undefined
        : h.li.key("key-badged").children(`Badged fleet competitors: ${badged.map(competitorText).join("; ")}.`)
    ),
    h.figcaption.class("area-map-caption").children(
      "Positions are approximate (geocoded addresses; some are street centroids). Rings are straight-line distance."
    )
  )
}
