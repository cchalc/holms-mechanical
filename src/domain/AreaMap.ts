// The area map on /findings/prospects (#36): the shop, its straight-line rings, the prospects and the fleet
// competitors, drawn on an equirectangular projection. The geometry is pure, so the view and the properties
// place every point the same way. Stub: the functions are built in the next commit.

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

export const SHOP: LatLon = { lat: 49.14, lon: -123.0068 }
export const RING_KM: ReadonlyArray<number> = [5, 10, 25]
export const MAP_VIEWPORT: Viewport = { width: 640, height: 480, margin: 28 }

const notBuilt = (name: string): never => {
  throw new Error(`AreaMap.${name} is not built yet`)
}

export const haversineKm = (_from: LatLon, _to: LatLon): number => notBuilt("haversineKm")

export const destinationOf = (_from: LatLon, _bearing: number, _km: number): LatLon => notBuilt("destinationOf")

export const projectionOf = (_points: ReadonlyArray<LatLon>, _viewport: Viewport = MAP_VIEWPORT): Projection =>
  notBuilt("projectionOf")

export const ringPoints = (_projection: Projection, _km: number): ReadonlyArray<Point> => notBuilt("ringPoints")

export const areaLabelsOf = (_points: ReadonlyArray<AreaPoint>, _projection: Projection): ReadonlyArray<AreaLabel> =>
  notBuilt("areaLabelsOf")
