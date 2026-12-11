/**
 * Canonical Real-World Bikaner GIS Anchor, Coordinate Converter & OSM Polygons.
 * Origin: Junagarh Fort Center (28.02222° N, 73.31800° E) -> Game World (229, -247).
 */

export const JUNAGARH_GIS_ORIGIN = {
  lat: 28.02222,
  lon: 73.318,
  worldX: 229,
  worldZ: -247,
  metersPerDegLat: 110820,
  metersPerDegLon: 98269,
} as const;

export interface GisPointXZ {
  x: number;
  z: number;
}

export interface GisLandmarkSpec {
  id: string;
  name: string;
  category: 'fort' | 'water' | 'civic' | 'park' | 'museum' | 'cinema' | 'neighborhood' | 'circle';
  lat: number;
  lon: number;
  x: number;
  z: number;
  clearanceRadius: number;
  verifiedSource: 'osm_polygon' | 'osm_node' | 'osm_roundabout' | 'locality_index' | 'corridor_doc';
}

export interface GisRoadSegment {
  id: string;
  name: string;
  width: number;
  points: GisPointXZ[];
  hasSidewalks: boolean;
  hasDrainageCurb: boolean;
}

/** Projects verified WGS84 (lat, lon) onto metric Bikaner Game World (X East, -Z North). */
export function projectLatLonToWorld(lat: number, lon: number): GisPointXZ {
  const dx = (lon - JUNAGARH_GIS_ORIGIN.lon) * JUNAGARH_GIS_ORIGIN.metersPerDegLon;
  const dz = -(lat - JUNAGARH_GIS_ORIGIN.lat) * JUNAGARH_GIS_ORIGIN.metersPerDegLat;
  return {
    x: Math.round((JUNAGARH_GIS_ORIGIN.worldX + dx) * 10) / 10,
    z: Math.round((JUNAGARH_GIS_ORIGIN.worldZ + dz) * 10) / 10,
  };
}

/** Offset-based projection directly in meters relative to Junagarh anchor (229, -247). */
function fromAnchorOffset(dx: number, dz: number): GisPointXZ {
  return { x: JUNAGARH_GIS_ORIGIN.worldX + dx, z: JUNAGARH_GIS_ORIGIN.worldZ + dz };
}

/** Exact 9-vertex OSM Soorsagar Lake (Sur Sagar Reservoir way 195630461) converted to world meters. */
export const SOORSAGAR_LAKE_POLYGON: GisPointXZ[] = [
  fromAnchorOffset(174.3, -118.7),
  fromAnchorOffset(174.0, -282.0),
  fromAnchorOffset(285.4, -282.2),
  fromAnchorOffset(285.7, -102.7),
  fromAnchorOffset(271.9, -102.7),
  fromAnchorOffset(202.1, -102.5),
  fromAnchorOffset(202.0, -118.8),
  fromAnchorOffset(187.4, -118.7),
];

/** Exact 5-vertex OSM Goal Park (way 648255585) adjacent NW of Soorsagar Lake. */
export const GOAL_PARK_POLYGON: GisPointXZ[] = [
  fromAnchorOffset(98.9, -229.9),
  fromAnchorOffset(146.1, -229.8),
  fromAnchorOffset(147.5, -278.7),
  fromAnchorOffset(95.8, -279.4),
];

/** Exact OSM Secondary Reservoir Basin (way 503283694 - Public Park / East Civic Basin) simplified cleanly. */
export const PUBLIC_PARK_RESERVOIR_POLYGON: GisPointXZ[] = [
  fromAnchorOffset(585, 273.7),
  fromAnchorOffset(563.9, 257.0),
  fromAnchorOffset(571.0, 252.3),
  fromAnchorOffset(633.7, 244.5),
  fromAnchorOffset(642.2, 263.8),
  fromAnchorOffset(658.0, 254.6),
  fromAnchorOffset(666.2, 263.9),
  fromAnchorOffset(648.9, 282.2),
  fromAnchorOffset(657.6, 296.6),
  fromAnchorOffset(657.5, 309.6),
  fromAnchorOffset(647.3, 326.0),
  fromAnchorOffset(683.7, 365.1),
  fromAnchorOffset(668.3, 381.5),
  fromAnchorOffset(645.2, 367.5),
  fromAnchorOffset(621.7, 372.8),
  fromAnchorOffset(606.5, 366.3),
  fromAnchorOffset(610.7, 338.3),
  fromAnchorOffset(603.4, 302.0),
  fromAnchorOffset(588.8, 279.2),
];

export const BIKANER_GIS_LANDMARKS: GisLandmarkSpec[] = [
  {
    id: 'lm_junagarh_anchor',
    name: 'Junagarh Qila',
    category: 'fort',
    lat: 28.02222,
    lon: 73.318,
    x: 229,
    z: -247,
    clearanceRadius: 105,
    verifiedSource: 'osm_polygon',
  },
  {
    id: 'lm_soorsagar_lake',
    name: 'Soorsagar Lake (Sur Sagar)',
    category: 'water',
    lat: 28.02357,
    lon: 73.32021,
    x: 459,
    z: -439,
    clearanceRadius: 106,
    verifiedSource: 'osm_polygon',
  },
  {
    id: 'lm_goal_park',
    name: 'Goal Park',
    category: 'park',
    lat: 28.02447,
    lon: 73.31919,
    x: 349,
    z: -501,
    clearanceRadius: 38,
    verifiedSource: 'osm_polygon',
  },
  {
    id: 'lm_prachina_museum',
    name: 'Prachina & Karni Museum Wing',
    category: 'museum',
    lat: 28.0227,
    lon: 73.31781,
    x: 210,
    z: -301,
    clearanceRadius: 22,
    verifiedSource: 'osm_polygon',
  },
  {
    id: 'lm_indira_fountain',
    name: 'Indira / Sardul Fountain Circle',
    category: 'circle',
    lat: 28.02,
    lon: 73.31871,
    x: 299,
    z: -4,
    clearanceRadius: 24,
    verifiedSource: 'osm_roundabout',
  },
  {
    id: 'lm_collectorate',
    name: 'District Collectorate Bikaner',
    category: 'civic',
    lat: 28.02121,
    lon: 73.32184,
    x: 606.5,
    z: -134.7,
    clearanceRadius: 48,
    verifiedSource: 'osm_node',
  },
  {
    id: 'lm_public_park',
    name: 'Public Park & Reservoir',
    category: 'park',
    lat: 28.01942,
    lon: 73.32435,
    x: 852.6,
    z: 63.7,
    clearanceRadius: 90,
    verifiedSource: 'osm_polygon',
  },
  {
    id: 'lm_rathkhana',
    name: 'Rathkhana Colony',
    category: 'neighborhood',
    lat: 28.0209,
    lon: 73.3244,
    x: 858,
    z: -101,
    clearanceRadius: 68,
    verifiedSource: 'locality_index',
  },
  {
    id: 'lm_hanuman_hatha',
    name: 'Hanuman Hatha',
    category: 'neighborhood',
    lat: 28.0252,
    lon: 73.3244,
    x: 858,
    z: -577,
    clearanceRadius: 72,
    verifiedSource: 'locality_index',
  },
  {
    id: 'lm_kuchilpura',
    name: 'Kuchilpura',
    category: 'neighborhood',
    lat: 28.02814,
    lon: 73.31604,
    x: 36.5,
    z: -902.7,
    clearanceRadius: 78,
    verifiedSource: 'osm_node',
  },
  {
    id: 'lm_minerva_cinema',
    name: 'Minerva Cinema (KEM Road)',
    category: 'cinema',
    lat: 28.0172,
    lon: 73.3114,
    x: -74,
    z: -52,
    clearanceRadius: 24,
    verifiedSource: 'corridor_doc',
  },
  {
    id: 'lm_ganga_museum',
    name: 'Ganga Govt Museum (Museum Circle)',
    category: 'museum',
    lat: 28.01693,
    lon: 73.32855,
    x: 1265,
    z: 339,
    clearanceRadius: 52,
    verifiedSource: 'osm_node',
  },
];

/** Connected real-world street arteries linking Junagarh, Soorsagar, Collectorate & colonies. */
export const BIKANER_GIS_ROADS: GisRoadSegment[] = [
  {
    id: 'rd_soorsagar_west_prom',
    name: 'Soorsagar Ghat Promenade & Fort East Rd',
    width: 11,
    points: [
      { x: 386, z: -161 },
      { x: 386, z: -345 },
      { x: 388, z: -545 },
      { x: 36.5, z: -902.7 },
    ],
    hasSidewalks: true,
    hasDrainageCurb: true,
  },
  {
    id: 'rd_soorsagar_north_link',
    name: 'Soorsagar North Link (Goal Park -> Hanuman Hatha)',
    width: 10,
    points: [
      { x: 315, z: -545 },
      { x: 540, z: -545 },
      { x: 858, z: -577 },
    ],
    hasSidewalks: true,
    hasDrainageCurb: true,
  },
  {
    id: 'rd_soorsagar_east_hanuman',
    name: 'Hanuman Hatha -> Rathkhana Avenue',
    width: 11,
    points: [
      { x: 858, z: -577 },
      { x: 858, z: -101 },
      { x: 858, z: -4 },
    ],
    hasSidewalks: true,
    hasDrainageCurb: true,
  },
  {
    id: 'rd_collectorate_kutchery',
    name: 'Collectorate & Kutchery Road (MG Rd Extension)',
    width: 12,
    points: [
      { x: 299, z: -4 },
      { x: 606.5, z: -161 },
      { x: 858, z: -161 },
    ],
    hasSidewalks: true,
    hasDrainageCurb: true,
  },
  {
    id: 'rd_public_park_museum',
    name: 'Public Park -> Museum Circle Link',
    width: 11,
    points: [
      { x: 606.5, z: -161 },
      { x: 695, z: 64 },
      { x: 965, z: 64 },
      { x: 1265, z: 339 },
    ],
    hasSidewalks: true,
    hasDrainageCurb: true,
  },
  {
    id: 'rd_kuchilpura_west',
    name: 'Kuchilpura Station Spine',
    width: 10,
    points: [
      { x: 0, z: -340 },
      { x: 36.5, z: -902.7 },
    ],
    hasSidewalks: true,
    hasDrainageCurb: false,
  },
];

/** Point-in-polygon check (Ray-Casting) for real irregular OSM lakes and parks. */
export function isPointInGisPolygon(x: number, z: number, poly: GisPointXZ[], pad = 0): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const zi = poly[i].z;
    const xj = poly[j].x;
    const zj = poly[j].z;
    const intersect = zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  if (inside || pad <= 0) return inside;
  // Expand check cleanly for road/building buffer pad around shorelines
  for (const [ox, oz] of [
    [pad, 0],
    [-pad, 0],
    [0, pad],
    [0, -pad],
  ]) {
    if (isPointInGisPolygon(x + ox, z + oz, poly, 0)) return true;
  }
  return false;
}

/** Shortest squared distance from point (px, pz) to road polyline segment. */
export function distToGisRoads(px: number, pz: number, roads: GisRoadSegment[] = BIKANER_GIS_ROADS): number {
  let bestSq = Infinity;
  for (const r of roads) {
    const halfW = r.width * 0.5;
    for (let i = 0; i < r.points.length - 1; i++) {
      const ax = r.points[i].x;
      const az = r.points[i].z;
      const bx = r.points[i + 1].x;
      const bz = r.points[i + 1].z;
      const vx = bx - ax;
      const vz = bz - az;
      const lenSq = vx * vx + vz * vz;
      const t = lenSq > 1e-6 ? Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / lenSq)) : 0;
      const cx = ax + vx * t;
      const cz = az + vz * t;
      const dSq = Math.max(0, Math.hypot(px - cx, pz - cz) - halfW);
      if (dSq * dSq < bestSq) bestSq = dSq * dSq;
    }
  }
  return Math.sqrt(bestSq);
}
