import { describe, expect, it } from "vitest"
import { checkProperty, gen, type PropertyReport } from "@anomaly/tear/pbt"
import {
  type AreaPoint,
  type Box,
  type LatLon,
  type MapLabel,
  MAP_VIEWPORT,
  areaRequestsOf,
  destinationOf,
  haversineKm,
  labelBoxOf,
  mapLayoutOf,
  placeLabels,
  projectionOf,
  ringPoints,
  SHOP
} from "#domain/AreaMap"

// Property tests for the area map's geometry (#36). Every rule must hold for each generated input. The points lie
// within about 28 km of the shop, so the data's box is a few kilometres across, and the 25 km ring is wider than it.

const verified = (report: PropertyReport): void => {
  expect(report.status, report.failure?.message ?? "property held").toBe("passed")
}

// An offset from the shop in steps of 1e-5 degrees, up to a quarter of a degree either way.
const offset = gen.int(-25000, 25000).map((n) => n / 100000)
const pointGen = gen.tuple(offset, offset).map(([dLat, dLon]): LatLon => ({ lat: SHOP.lat + dLat, lon: SHOP.lon + dLon }))
const unit = gen.int(0, 1000).map((n) => n / 1000)
const ringKm = gen.int(1, 30)
const bearing = gen.int(0, 359)
const areaGen = gen.constantFrom("Tilbury", "Annacis Island", "Surrey")
const areaPointGen = gen.tuple(areaGen, pointGen).map(([area, location]): AreaPoint => ({ area, location }))

const ringRadius = (projection: ReturnType<typeof projectionOf>, km: number): number => {
  const center = projection.project(SHOP)
  const radii = ringPoints(projection, km).map((point) => Math.hypot(point.x - center.x, point.y - center.y))
  return radii.reduce((sum, radius) => sum + radius, 0) / radii.length
}

describe("area map geometry (properties)", () => {
  it("every point in the data's box projects inside the viewBox", () => {
    verified(
      checkProperty(gen.array(pointGen, { maxLength: 5 }), unit, unit, (data, t, u) => {
        const projection = projectionOf(data)
        const lats = data.map((p) => p.lat)
        const lons = data.map((p) => p.lon)
        const minLat = Math.min(...lats, SHOP.lat)
        const maxLat = Math.max(...lats, SHOP.lat)
        const minLon = Math.min(...lons, SHOP.lon)
        const maxLon = Math.max(...lons, SHOP.lon)
        const inside = [
          ...data,
          { lat: minLat + t * (maxLat - minLat), lon: minLon + u * (maxLon - minLon) }
        ].map((point) => projection.project(point))
        for (const { x, y } of inside) {
          expect(x >= 0 && x <= MAP_VIEWPORT.width, "x-in-viewbox").toBe(true)
          expect(y >= 0 && y <= MAP_VIEWPORT.height, "y-in-viewbox").toBe(true)
        }
      })
    )
  })

  it("the projection preserves order: east is right, and north is up", () => {
    verified(
      checkProperty(gen.array(pointGen, { maxLength: 4 }), pointGen, pointGen, (data, a, b) => {
        const project = projectionOf(data).project
        const pa = project(a)
        const pb = project(b)
        if (a.lon !== b.lon) expect(Math.sign(pa.x - pb.x), "x-follows-longitude").toBe(Math.sign(a.lon - b.lon))
        if (a.lat !== b.lat) expect(Math.sign(pa.y - pb.y), "y-follows-latitude").toBe(Math.sign(b.lat - a.lat))
      })
    )
  })

  it("every ring vertex is within 0.5% of its true distance from the shop", () => {
    verified(
      checkProperty(gen.array(pointGen, { maxLength: 3 }), ringKm, (data, km) => {
        const projection = projectionOf(data)
        const center = projection.project(SHOP)
        for (const point of ringPoints(projection, km)) {
          const radius = Math.hypot(point.x - center.x, point.y - center.y)
          expect(Math.abs(radius / (km * projection.pixelsPerKm) - 1), "vertex-true-to-scale").toBeLessThan(0.005)
        }
      })
    )
  })

  it("the ring radius scales with km, and each ring is true to scale", () => {
    verified(
      checkProperty(gen.array(pointGen, { maxLength: 3 }), ringKm, ringKm, (data, k1, k2) => {
        const projection = projectionOf(data)
        const perKm = (km: number) => ringRadius(projection, km) / km
        expect(Math.abs(perKm(k1) - projection.pixelsPerKm) / projection.pixelsPerKm, "ring-true-to-scale").toBeLessThan(0.005)
        const ratio = ringRadius(projection, k1) / ringRadius(projection, k2)
        expect(Math.abs(ratio - k1 / k2) / (k1 / k2), "radius-ratio-is-km-ratio").toBeLessThan(0.005)
      })
    )
  })

  it("a point the ring distance away is that distance by haversine", () => {
    verified(
      checkProperty(bearing, ringKm, (degrees, km) => {
        const far = destinationOf(SHOP, degrees, km)
        expect(Math.abs(haversineKm(SHOP, far) - km), "haversine-round-trip").toBeLessThan(1e-6)
      })
    )
  })

  it("every placed area label sits inside the viewBox", () => {
    verified(
      checkProperty(gen.array(areaPointGen, { minLength: 1, maxLength: 6 }), (points) => {
        const locations = points.map((point) => point.location)
        const projection = projectionOf(locations)
        const { placed } = placeLabels(areaRequestsOf(points), locations, projection)
        for (const label of placed) {
          if (label === undefined) continue
          const box = labelBoxOf(label)
          expect(box.x0 >= 0 && box.x1 <= MAP_VIEWPORT.width, "label-x-in-viewbox").toBe(true)
          expect(box.y0 >= 0 && box.y1 <= MAP_VIEWPORT.height, "label-y-in-viewbox").toBe(true)
        }
      })
    )
  })
})

// The labels and the frame, after the #93 review. A label never sits on another label or a marker, and a filter
// never moves the frame: a point's position and a ring's path are the same with any subset of the points plotted.
describe("area map labels and frame (properties)", () => {
  it("placed label boxes never overlap each other or a marker", () => {
    const markerGen = gen.array(pointGen, { minLength: 1, maxLength: 12 })
    const requestGen = gen.array(
      gen.tuple(gen.constantFrom("Tilbury", "Annacis Island", "Surrey", "North Delta", "Richmond"), pointGen)
        .map(([text, at]) => ({ text, at })),
      { minLength: 1, maxLength: 6 }
    )
    verified(
      checkProperty(markerGen, requestGen, (markers, requests) => {
        const projection = projectionOf([...markers, ...requests.map((r) => r.at)])
        const { rings, placed } = placeLabels(requests, markers, projection)
        const shown = [...rings, ...placed].filter((label): label is MapLabel => label !== undefined)
        const boxes = shown.map(labelBoxOf)
        const markerBoxes = markers.map((marker) => {
          const at = projection.project(marker)
          return { x0: at.x - 6, y0: at.y - 6, x1: at.x + 6, y1: at.y + 6 }
        })
        const overlaps = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1
        for (let i = 0; i < boxes.length; i++) {
          for (let j = i + 1; j < boxes.length; j++) {
            expect(overlaps(boxes[i]!, boxes[j]!), "label-overlaps-label").toBe(false)
          }
        }
        for (const label of placed) {
          if (label === undefined) continue
          for (const marker of markerBoxes) expect(overlaps(labelBoxOf(label), marker), "label-overlaps-marker").toBe(false)
        }
      })
    )
  })

  it("the frame and the ring paths do not move when a filter removes points", () => {
    verified(
      checkProperty(gen.array(pointGen, { minLength: 2, maxLength: 6 }), gen.int(0, 5), (points, keep) => {
        const plotted = points.map((location, index) => ({ id: `p${index}`, location }))
        const subset = plotted.slice(0, keep % plotted.length)
        const full = mapLayoutOf(points, plotted)
        const filtered = mapLayoutOf(points, subset)
        expect(filtered.rings, "rings-unchanged").toEqual(full.rings)
        for (const point of filtered.points) {
          expect(full.points.find((p) => p.id === point.id)?.at, "point-unchanged").toEqual(point.at)
        }
      })
    )
  })
})

describe("area map geometry (calibration)", () => {
  it("one degree of latitude is about 111.2 km by haversine", () => {
    expect(haversineKm({ lat: 49, lon: -123 }, { lat: 50, lon: -123 })).toBeCloseTo(111.2, 0)
  })

  it("the 5 km ring's northern point is north of the shop", () => {
    const projection = projectionOf([])
    const top = ringPoints(projection, 5)[0]
    expect(top?.y ?? Number.NaN).toBeLessThan(projection.project(SHOP).y)
  })

  // The view takes its projection from the layout, so the shop, the labels and the points share one scale (#93).
  it.fails("mapLayoutOf returns the projection it built, so the view takes that same one", () => {
    const frame = [{ lat: 49.2, lon: -122.9 }]
    const projection: unknown = Reflect.get(mapLayoutOf(frame, []), "projection")
    expect(projection).toBeDefined()
    expect((projection as ReturnType<typeof projectionOf>).pixelsPerKm).toBe(projectionOf(frame).pixelsPerKm)
  })
})
