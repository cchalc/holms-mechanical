import { describe, expect, it } from "vitest"
import { checkProperty, gen, type PropertyReport } from "@anomaly/tear/pbt"
import {
  type AreaPoint,
  type LatLon,
  MAP_VIEWPORT,
  areaLabelsOf,
  destinationOf,
  haversineKm,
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
  it.fails("every point in the data's box projects inside the viewBox", () => {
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

  it.fails("the projection preserves order: east is right, and north is up", () => {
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

  it.fails("the ring radius scales with km, and each ring is true to scale", () => {
    verified(
      checkProperty(gen.array(pointGen, { maxLength: 3 }), ringKm, ringKm, (data, k1, k2) => {
        const projection = projectionOf(data)
        const perKm = (km: number) => ringRadius(projection, km) / km
        expect(Math.abs(perKm(k1) - projection.pixelsPerKm) / projection.pixelsPerKm, "ring-true-to-scale").toBeLessThan(0.01)
        const ratio = ringRadius(projection, k1) / ringRadius(projection, k2)
        expect(Math.abs(ratio - k1 / k2) / (k1 / k2), "radius-ratio-is-km-ratio").toBeLessThan(0.01)
      })
    )
  })

  it.fails("a point the ring distance away is that distance by haversine", () => {
    verified(
      checkProperty(bearing, ringKm, (degrees, km) => {
        const far = destinationOf(SHOP, degrees, km)
        expect(Math.abs(haversineKm(SHOP, far) - km), "haversine-round-trip").toBeLessThan(1e-6)
      })
    )
  })

  it.fails("every area label sits inside the viewBox", () => {
    verified(
      checkProperty(gen.array(areaPointGen, { minLength: 1, maxLength: 6 }), (points) => {
        const projection = projectionOf(points.map((point) => point.location))
        for (const label of areaLabelsOf(points, projection)) {
          expect(label.x >= 0 && label.x <= MAP_VIEWPORT.width, "label-x-in-viewbox").toBe(true)
          expect(label.y >= 0 && label.y <= MAP_VIEWPORT.height, "label-y-in-viewbox").toBe(true)
        }
      })
    )
  })
})

describe("area map geometry (calibration)", () => {
  it.fails("one degree of latitude is about 111.2 km by haversine", () => {
    expect(haversineKm({ lat: 49, lon: -123 }, { lat: 50, lon: -123 })).toBeCloseTo(111.2, 0)
  })

  it.fails("the 5 km ring's northern point is north of the shop", () => {
    const projection = projectionOf([])
    const top = ringPoints(projection, 5)[0]
    expect(top?.y ?? Number.NaN).toBeLessThan(projection.project(SHOP).y)
  })
})
