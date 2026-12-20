// The area map on /findings/prospects (#36): the shop, its straight-line rings, the prospects and the fleet
// competitors, drawn on an equirectangular projection. The geometry is pure, so the view and the properties
// place every point the same way.
//
// The shop is the OSM building match the fleet universe geocoded (research/fleet-universe, evidence
// ev-hap-trucking-shop). Positions are approximate: prospects are geocoded addresses, and some are street
// centroids. A ring is the set of points a straight-line (great-circle) distance from the shop. A prospect's
// distance_km is a driving estimate, so the map does not place it on a ring.

export interface LatLon {
  readonly lat: number
  readonly lon: number
}

export interface Point {
  readonly x: number
  readonly y: number
}

export interface Viewport {
  readonly width: number
  readonly height: number
  readonly margin: number
}

export interface Projection {
  readonly viewport: Viewport
  // Pixels per kilometre of straight-line distance, the same in every direction.
  readonly pixelsPerKm: number
  readonly project: (point: LatLon) => Point
}

export interface AreaPoint {
  readonly area: string
  readonly location: LatLon
}

export interface AreaLabel {
  readonly area: string
  readonly x: number
  readonly y: number
}

export interface Box {
  readonly x0: number
  readonly y0: number
  readonly x1: number
  readonly y1: number
}

export interface MapLabel {
  readonly text: string
  readonly x: number
  readonly y: number
  readonly anchor: "start" | "middle" | "end"
}

export interface LabelRequest {
  readonly text: string
  readonly at: LatLon
}

export interface PlacedLabels {
  readonly rings: ReadonlyArray<MapLabel>
  // In request order; undefined when no clear place was found, so the label is left out rather than overlapping.
  readonly placed: ReadonlyArray<MapLabel | undefined>
}

export interface PlottedPoint {
  readonly id: string
  readonly location: LatLon
}

export interface MapLayout {
  readonly rings: ReadonlyArray<{ readonly km: number; readonly path: string }>
  readonly points: ReadonlyArray<{ readonly id: string; readonly at: Point }>
}

export const SHOP: LatLon = { lat: 49.14, lon: -123.0068 }
export const RING_KM: ReadonlyArray<number> = [5, 10, 25]
export const MAP_VIEWPORT: Viewport = { width: 640, height: 480, margin: 28 }

// The mean radius of the Earth, in kilometres.
const EARTH_RADIUS_KM = 6371.0088
// The vertices a ring is drawn with: one per 5 degrees, the first due north.
const RING_STEPS = 72
// The ring labels sit on the ring at 200 degrees (south-south-west), the vertex at index 40.
const RING_LABEL_STEP = 40
// The label's lift above its centroid, and an estimate of its width per character, in pixels (a 13px label).
const LABEL_LIFT = 12
const LABEL_CHAR_PX = 7.5
// A label's box: its height above and below the baseline, in pixels.
const LABEL_ASCENT_PX = 11
const LABEL_DESCENT_PX = 3
// A marker's half width, in pixels: a prospect's circle, a competitor's diamond and the shop's square.
const MARKER_HALF_PX = 6

const radians = (degrees: number): number => (degrees * Math.PI) / 180
const degrees = (value: number): number => (value * 180) / Math.PI
const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value))

// The great-circle distance between two points, in kilometres, by the haversine formula on radians.
export const haversineKm = (from: LatLon, to: LatLon): number => {
  const phi1 = radians(from.lat)
  const phi2 = radians(to.lat)
  const dPhi = phi2 - phi1
  const dLambda = radians(to.lon - from.lon)
  const h = Math.sin(dPhi / 2) ** 2 + Math.cos(phi1) * Math.cos(phi2) * Math.sin(dLambda / 2) ** 2
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)))
}

// The point `km` kilometres from `from` along a bearing (degrees clockwise from north): the spherical destination
// formula, the inverse of haversineKm. The longitude is wrapped into [-180, 180).
export const destinationOf = (from: LatLon, bearing: number, km: number): LatLon => {
  const delta = km / EARTH_RADIUS_KM
  const theta = radians(bearing)
  const phi1 = radians(from.lat)
  const lambda1 = radians(from.lon)
  const sinPhi2 = Math.sin(phi1) * Math.cos(delta) + Math.cos(phi1) * Math.sin(delta) * Math.cos(theta)
  const phi2 = Math.asin(sinPhi2)
  const lambda2 = lambda1 + Math.atan2(
    Math.sin(theta) * Math.sin(delta) * Math.cos(phi1),
    Math.cos(delta) - Math.sin(phi1) * sinPhi2
  )
  return { lat: degrees(phi2), lon: ((degrees(lambda2) + 540) % 360) - 180 }
}

// Kilometres east and north of the shop on an equirectangular grid. East is scaled by the cosine of the shop's
// latitude, so one kilometre has the same length in both directions near the shop.
const KM_PER_DEGREE = radians(1) * EARTH_RADIUS_KM
const COS_SHOP_LAT = Math.cos(radians(SHOP.lat))
const planarKm = (point: LatLon): Point => ({
  x: KM_PER_DEGREE * COS_SHOP_LAT * (point.lon - SHOP.lon),
  y: KM_PER_DEGREE * (point.lat - SHOP.lat)
})

// The vertices of a ring of `km`, the first due north, then clockwise.
const ringVertices = (km: number): ReadonlyArray<LatLon> =>
  Array.from({ length: RING_STEPS }, (_, step) => destinationOf(SHOP, (360 * step) / RING_STEPS, km))

// The projection fitted to a box. The box holds every point, the shop and the largest ring, so no ring is cut off
// and the map does not change when a filter removes points. The scale is the one that fits the box with the margin,
// and the box is centred in the viewport. North is up.
export const projectionOf = (points: ReadonlyArray<LatLon>, viewport: Viewport = MAP_VIEWPORT): Projection => {
  const plane = [...points, SHOP, ...ringVertices(Math.max(...RING_KM))].map(planarKm)
  const minX = Math.min(...plane.map((p) => p.x))
  const maxX = Math.max(...plane.map((p) => p.x))
  const minY = Math.min(...plane.map((p) => p.y))
  const maxY = Math.max(...plane.map((p) => p.y))
  const widthKm = maxX - minX
  const heightKm = maxY - minY
  const scale = Math.min(
    (viewport.width - 2 * viewport.margin) / widthKm,
    (viewport.height - 2 * viewport.margin) / heightKm
  )
  const left = (viewport.width - widthKm * scale) / 2
  const top = (viewport.height - heightKm * scale) / 2
  return {
    viewport,
    pixelsPerKm: scale,
    project: (point) => {
      const p = planarKm(point)
      return { x: left + (p.x - minX) * scale, y: top + (maxY - p.y) * scale }
    }
  }
}

// A ring of `km` around the shop, as points on the map, the first due north.
export const ringPoints = (projection: Projection, km: number): ReadonlyArray<Point> =>
  ringVertices(km).map((vertex) => projection.project(vertex))

// One label per area, at the centroid of the area's points (the mean of their positions), lifted so the label clears
// its points and kept inside the viewport. Areas are in name order.
export const areaLabelsOf = (points: ReadonlyArray<AreaPoint>, projection: Projection): ReadonlyArray<AreaLabel> => {
  const sums = new Map<string, { lat: number; lon: number; count: number }>()
  for (const { area, location } of points) {
    const sum = sums.get(area) ?? { lat: 0, lon: 0, count: 0 }
    sums.set(area, { lat: sum.lat + location.lat, lon: sum.lon + location.lon, count: sum.count + 1 })
  }
  const { width, height, margin } = projection.viewport
  return [...sums.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([area, sum]) => {
      const at = projection.project({ lat: sum.lat / sum.count, lon: sum.lon / sum.count })
      const half = (area.length * LABEL_CHAR_PX) / 2
      return {
        area,
        x: clamp(at.x, margin + half, width - margin - half),
        y: clamp(at.y - LABEL_LIFT, margin, height - margin)
      }
    })
}

// ---------------------------------------------------------------------------------------------------
// Label placement and the frame's layout (the #93 review)
// ---------------------------------------------------------------------------------------------------

// A label's box: its width estimated per character, and its height from the baseline up and down a little.
export const labelBoxOf = (label: MapLabel): Box => {
  const width = label.text.length * LABEL_CHAR_PX
  const x0 = label.anchor === "start" ? label.x : label.anchor === "end" ? label.x - width : label.x - width / 2
  return { x0, y0: label.y - LABEL_ASCENT_PX, x1: x0 + width, y1: label.y + LABEL_DESCENT_PX }
}

const boxesOverlap = (a: Box, b: Box): boolean => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1
const insideViewport = (box: Box, viewport: Viewport): boolean =>
  box.x0 >= 0 && box.y0 >= 0 && box.x1 <= viewport.width && box.y1 <= viewport.height
const markerBoxOf = (at: Point): Box => ({
  x0: at.x - MARKER_HALF_PX,
  y0: at.y - MARKER_HALF_PX,
  x1: at.x + MARKER_HALF_PX,
  y1: at.y + MARKER_HALF_PX
})

// Candidate positions for a label at a point, nearest first, and above before below: eight directions at four
// distances. A label beside its point is anchored away from it, so its text does not run back over the point.
const DIRECTIONS: ReadonlyArray<readonly [number, number]> = [
  [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]
]
const DISTANCES_PX: ReadonlyArray<number> = [10, 22, 34, 46]
const candidatesAround = (text: string, at: Point): ReadonlyArray<MapLabel> =>
  DISTANCES_PX.flatMap((distance) =>
    DIRECTIONS.map(([dx, dy]): MapLabel => ({
      text,
      anchor: dx > 0 ? "start" : dx < 0 ? "end" : "middle",
      x: at.x + dx * distance,
      // Above the point the baseline sits over it; below it, the text starts under it; level, it is centred on it.
      y: at.y + dy * distance + (dy > 0 ? LABEL_ASCENT_PX : dy < 0 ? -LABEL_DESCENT_PX : LABEL_ASCENT_PX / 2)
    }))
  )

// The ring labels go at a fixed bearing, then each request at the first candidate that clears the rings, the markers
// and the labels already placed. A request with no clear candidate is left out (undefined), so no two labels overlap
// and no label sits on a marker.
export const placeLabels = (
  requests: ReadonlyArray<LabelRequest>,
  markers: ReadonlyArray<LatLon>,
  projection: Projection
): PlacedLabels => {
  const rings = RING_KM.map((km): MapLabel => {
    const at = ringPoints(projection, km)[RING_LABEL_STEP]
    return { text: `${km} km`, x: (at?.x ?? 0) - 4, y: (at?.y ?? 0) + 4, anchor: "end" }
  })
  const taken: Array<Box> = [
    ...rings.map(labelBoxOf),
    ...markers.map((marker) => markerBoxOf(projection.project(marker)))
  ]
  const placed = requests.map((request): MapLabel | undefined => {
    const found = candidatesAround(request.text, projection.project(request.at)).find((candidate) => {
      const box = labelBoxOf(candidate)
      return insideViewport(box, projection.viewport) && taken.every((other) => !boxesOverlap(box, other))
    })
    if (found !== undefined) taken.push(labelBoxOf(found))
    return found
  })
  return { rings, placed }
}

// The frame's layout: each ring's path, and each plotted point's position. The frame is the whole board, so a filter
// that removes points leaves every position and path where it was.
export const mapLayoutOf = (frame: ReadonlyArray<LatLon>, plotted: ReadonlyArray<PlottedPoint>): MapLayout => {
  const projection = projectionOf(frame)
  return {
    rings: RING_KM.map((km) => ({
      km,
      path: `${ringPoints(projection, km).map((point, index) =>
        `${index === 0 ? "M" : "L"}${point.x.toFixed(2)} ${point.y.toFixed(2)}`
      ).join(" ")} Z`
    })),
    points: plotted.map((point) => ({ id: point.id, at: projection.project(point.location) }))
  }
}
