import {
  type Point,
  MAP_VIEWPORT,
  RING_KM,
  SHOP,
  areaLabelsOf,
  projectionOf,
  ringPoints
} from "#domain/AreaMap"
import type { MapCompetitor, ProspectBoard, ProspectRow, ProspectSearch } from "#domain/Prospects"
import { AppRoute } from "#routes"
import type { Html } from "effect/ui/html"

// The area map on the prospects page (#36): the shop, its straight-line rings, the prospects the filters keep, and
// every fleet competitor. It is one SVG drawn on one projection fitted to the whole board, so the map does not move
// when a filter changes. A prospect's point is a link to the same route as its table row, so selecting it opens the
// drawer. Shape carries each kind (circle, diamond, square), so no point depends on its colour.

// The map's styles, appended to the prospects theme. No animation: nothing moves, so reduced motion needs no rule.
export const areaMapCss = `
.findings-prospects .area-map { margin: 1rem 0 0; background: var(--white); border-left: 0.375rem solid var(--navy); padding: 1rem; }
.findings-prospects .area-map-frame { position: relative; width: 100%; max-width: 40rem; margin: 0 auto; aspect-ratio: 4 / 3; }
.findings-prospects .area-map-svg { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
.findings-prospects .area-map-ring { fill: none; stroke: #52525b; stroke-width: 1; stroke-dasharray: 4 3; }
.findings-prospects .area-map-ring-label, .findings-prospects .area-map-area, .findings-prospects .area-map-badge,
.findings-prospects .area-map-shop-label { fill: var(--ink); stroke: #ffffff; stroke-width: 3px; stroke-linejoin: round; paint-order: stroke; font-family: inherit; }
.findings-prospects .area-map-ring-label, .findings-prospects .area-map-badge, .findings-prospects .area-map-shop-label { font-size: 12px; font-weight: 600; }
.findings-prospects .area-map-area { font-size: 13px; font-weight: 700; text-transform: none; }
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
`

const fixed = (value: number): string => value.toFixed(2)
const percent = (fraction: number): string => (fraction * 100).toFixed(3)

// A ring as one closed path, its first vertex due north.
const ringPath = (points: ReadonlyArray<Point>): string =>
  `${points.map((point, index) => `${index === 0 ? "M" : "L"}${fixed(point.x)} ${fixed(point.y)}`).join(" ")} Z`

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

// The badge drawn under a competitor that is closed, changed or sold, or listed for sale. Unconfirmed when a claim
// behind the listing is not supported, and the badge says so.
const badgeOf = (competitor: MapCompetitor): string | undefined => {
  if (competitor.listing === "unconfirmed") return "Listed for sale (unconfirmed)"
  if (competitor.listing === "confirmed") return "Listed for sale"
  return competitor.status === "open" ? undefined : competitor.status.charAt(0).toUpperCase() + competitor.status.slice(1)
}

// A competitor's name for a screen reader: its name, area, and the status and listing the badge shows.
export const competitorText = (competitor: MapCompetitor): string =>
  [`${competitor.name}, ${competitor.area}`, badgeOf(competitor)]
    .filter((part): part is string => part !== undefined)
    .join(", ")

// A prospect's point is named for the business, its area, and its score when it has one.
const prospectText = (row: ProspectRow): string =>
  [`${row.prospect.name}, ${row.prospect.area}`, row.score === undefined ? undefined : `score ${row.score.total}`]
    .filter((part): part is string => part !== undefined)
    .join(", ")

// The map: a figure with the SVG, the points as links and labelled shapes laid over it, and the caption.
export const AreaMap = <M>(
  h: Html.H<M>,
  props: { readonly board: ProspectBoard; readonly rows: ReadonlyArray<ProspectRow>; readonly search: ProspectSearch }
) => {
  const projection = projectionOf([
    ...props.board.rows.map((row) => row.prospect.location),
    ...props.board.competitors.map((competitor) => competitor.location)
  ])
  const { width, height } = projection.viewport
  const place = (point: Point): string => `left: ${percent(point.x / width)}%; top: ${percent(point.y / height)}%`
  const rings = RING_KM.map((km) => ({ km, points: ringPoints(projection, km) }))
  const labels = areaLabelsOf(
    [
      ...props.board.rows.map((row) => ({ area: row.prospect.area, location: row.prospect.location })),
      ...props.board.competitors.map((competitor) => ({ area: competitor.area, location: competitor.location }))
    ],
    projection
  )
  const shop = projection.project(SHOP)

  return h.figure.class("area-map").children(
    h.div.class("area-map-frame").children(
      h.svg.class("area-map-svg").attrs({
        viewBox: `0 0 ${MAP_VIEWPORT.width} ${MAP_VIEWPORT.height}`,
        role: "img",
        "aria-label": `Area map around the shop: rings at ${RING_KM.join(", ")} km, the areas, ${props.rows.length} prospects shown and ${props.board.competitors.length} fleet competitors.`
      }).children(
        h.rect.attrs({ x: "0", y: "0", width: String(width), height: String(height), fill: "#ffffff" }),
        rings.map(({ km, points }) => h.path.key(`ring-${km}`).attrs({ class: "area-map-ring", d: ringPath(points) })),
        rings.map(({ km, points }) =>
          h.svgText.key(`ring-label-${km}`).attrs({
            class: "area-map-ring-label",
            x: fixed(points[0]?.x ?? 0),
            y: fixed((points[0]?.y ?? 0) - 5),
            "text-anchor": "middle"
          }).children(`${km} km`)
        ),
        labels.map((label) =>
          h.svgText.key(`area-${label.area}`).attrs({
            class: "area-map-area",
            x: fixed(label.x),
            y: fixed(label.y),
            "text-anchor": "middle"
          }).children(label.area)
        ),
        props.board.competitors.map((competitor) => {
          const at = projection.project(competitor.location)
          const badge = badgeOf(competitor)
          return h.g.key(`competitor-${competitor.competitor_id}`).children(
            h.polygon.attrs({ class: "area-map-competitor", points: diamond(at), "aria-hidden": "true" }),
            badge === undefined
              ? undefined
              : h.svgText.attrs({ class: "area-map-badge", x: fixed(at.x), y: fixed(at.y + 18), "text-anchor": "middle" })
                .children(badge)
          )
        }),
        h.rect.attrs({
          class: "area-map-shop",
          x: fixed(shop.x - 6),
          y: fixed(shop.y - 6),
          width: "12",
          height: "12",
          "aria-hidden": "true"
        }),
        h.svgText.attrs({ class: "area-map-shop-label", x: fixed(shop.x + 10), y: fixed(shop.y + 4) })
          .children("Holm's Mechanical"),
        props.rows.map((row) => {
          const at = projection.project(row.prospect.location)
          return h.circle.key(row.prospect.prospect_id).attrs({
            class: "area-map-prospect",
            cx: fixed(at.x),
            cy: fixed(at.y),
            r: "5",
            "aria-hidden": "true"
          })
        })
      ),
      // The points an assistive technology or a keyboard reaches: a prospect is a link to its drawer, the way a table
      // row is, and a competitor and the shop are labelled images.
      h.ul.class("area-map-points").attr("aria-label", "Points on the map").children(
        props.rows.map((row) =>
          h.li.key(`point-${row.prospect.prospect_id}`).attr("style", place(projection.project(row.prospect.location))).children(
            h.a.class("area-map-point")
              .attr("href", AppRoute.FindingsProspect.href({ params: { id: row.prospect.prospect_id }, search: props.search }))
              .attr("data-prospect", row.prospect.prospect_id)
              .attr("aria-label", prospectText(row))
          )
        ),
        props.board.competitors.map((competitor) =>
          h.li.key(`competitor-point-${competitor.competitor_id}`)
            .attr("style", place(projection.project(competitor.location)))
            .children(h.span.class("area-map-competitor-point").attrs({ role: "img", "aria-label": competitorText(competitor) }))
        ),
        h.li.key("shop-point").attr("style", place(shop)).children(
          h.span.class("area-map-shop-point").attrs({ role: "img", "aria-label": "Holm's Mechanical, the shop" })
        )
      )
    ),
    h.figcaption.class("area-map-caption").children(
      "Positions are approximate (geocoded addresses; some are street centroids). Rings are straight-line distance.",
      " Circles are prospects, diamonds are fleet competitors, and the square is the shop."
    )
  )
}
