export interface CameraPlacement {
  x: number
  y: number
  angle: number // 0 to 360 deg (0 = North, 90 = East, 180 = South, 270 = West)
  fov: number   // cone spread 30 to 120 deg
  range: number // realistic cone reach 45 to 140 px (~12 to 35 meters)
}

export interface TacticalEntity {
  id: string
  name: string
  role: 'student' | 'faculty' | 'staff' | 'visitor' | 'security' | 'threat'
  x: number
  y: number
  speed: string
  sector: string
  status: 'TRACKED' | 'BLIND_SPOT' | 'THREAT_LOCKED'
  trackingCamName?: string
  dwellSeconds: number
  headingDeg: number
  routeIndex: number
  routeProgress: number
}

export interface CircularHandoverState {
  active: boolean
  currentLeg: number
  stage: 'in_cam' | 'transition' | 'handover_confirmed'
  progress: number
  x: number
  y: number
  fromCamId: string
  toCamId: string
  fromCamName: string
  toCamName: string
  etaCountdown: number
  msg: string
}

/**
 * Automatically map connected systems/cameras into a continuous perimeter circle.
 * Computes the geometric centroid of all cameras and sorts them by polar angle (atan2),
 * guaranteeing a non-intersecting, closed circular perimeter traversal around the campus.
 */
export function autoMapPerimeterCircle(nodes: Array<{ id: string; x: number; y: number; name: string }>): string[] {
  if (nodes.length <= 1) return nodes.map(n => n.id)
  
  const cx = nodes.reduce((sum, n) => sum + n.x, 0) / nodes.length
  const cy = nodes.reduce((sum, n) => sum + n.y, 0) / nodes.length
  
  const sorted = [...nodes].sort((a, b) => {
    const angleA = Math.atan2(a.y - cy, a.x - cx)
    const angleB = Math.atan2(b.y - cy, b.x - cx)
    return angleA - angleB
  })
  
  return sorted.map(n => n.id)
}

// 12 Camera Presets calibrated to the user's College Campus satellite layout (1000 x 770 coordinate system)
export const COLLEGE_CAMPUS_PRESETS: Array<{
  id: string
  name: string
  location: string
  x: number
  y: number
  angle: number
  fov: number
  range: number
}> = [
  { id: 'cam_gate_01', name: 'CAM-01: Main West Campus Gate', location: 'West Road Entrance & Barrier', x: 80, y: 640, angle: 45, fov: 75, range: 95 },
  { id: 'cam_nw_02', name: 'CAM-02: North Wing (West Corner)', location: 'North Block Outer Edge', x: 85, y: 130, angle: 90, fov: 70, range: 90 },
  { id: 'cam_north_03', name: 'CAM-03: North Wing (Central Overlook)', location: 'North Block Facing Road', x: 320, y: 130, angle: 180, fov: 75, range: 95 },
  { id: 'cam_ne_04', name: 'CAM-04: North Wing (East Corner)', location: 'North-East Corner Junction', x: 550, y: 130, angle: 135, fov: 70, range: 90 },
  { id: 'cam_east_05', name: 'CAM-05: East Complex (North Edge)', location: 'East Wing Rooftop North', x: 720, y: 100, angle: 180, fov: 75, range: 90 },
  { id: 'cam_east_06', name: 'CAM-06: East Complex (Courtyard)', location: 'East Wing Inner Garden Lightwell', x: 815, y: 290, angle: 0, fov: 80, range: 85 },
  { id: 'cam_east_07', name: 'CAM-07: East Perimeter Outer Wall', location: 'Eastern Campus Boundary', x: 940, y: 390, angle: 270, fov: 75, range: 95 },
  { id: 'cam_se_08', name: 'CAM-08: South-East Wing Corner', location: 'South-East Perimeter Edge', x: 940, y: 700, angle: 315, fov: 70, range: 90 },
  { id: 'cam_south_09', name: 'CAM-09: South Academic Quad', location: 'South Block Inner Courtyard', x: 400, y: 620, angle: 0, fov: 80, range: 95 },
  { id: 'cam_sw_10', name: 'CAM-10: South Block (West Corner)', location: 'South Wing West Outer Corner', x: 140, y: 700, angle: 0, fov: 75, range: 90 },
  { id: 'cam_road_11', name: 'CAM-11: Central Curved Roadway', location: 'Main Access Road Apex Turn', x: 580, y: 340, angle: 270, fov: 80, range: 95 },
  { id: 'cam_garden_12', name: 'CAM-12: Central Garden & Trees', location: 'Campus Central Courtyard Clearing', x: 310, y: 390, angle: 90, fov: 80, range: 95 },
]

// Walking paths following the visible campus roads and walkways
export const CAMPUS_SATELLITE_ROUTES = [
  // Route 0: Student walking Main West Gate -> Up West Roadway -> North Wing
  [
    { x: 65, y: 680 }, { x: 80, y: 520 }, { x: 80, y: 290 }, { x: 80, y: 200 },
    { x: 150, y: 150 }, { x: 320, y: 150 }, { x: 450, y: 150 }
  ],
  // Route 1: Faculty walking North Wing -> Central Road Curve -> East Wing
  [
    { x: 350, y: 150 }, { x: 550, y: 220 }, { x: 600, y: 290 }, { x: 680, y: 290 },
    { x: 750, y: 290 }, { x: 815, y: 290 }
  ],
  // Route 2: Security Patrol vehicle / foot patrol along the curved campus road
  [
    { x: 65, y: 680 }, { x: 80, y: 520 }, { x: 80, y: 290 }, { x: 250, y: 290 },
    { x: 450, y: 290 }, { x: 620, y: 340 }, { x: 625, y: 500 }, { x: 450, y: 530 },
    { x: 200, y: 530 }, { x: 100, y: 600 }
  ],
  // Route 3: Student crossing from South Building into Central Garden
  [
    { x: 380, y: 530 }, { x: 380, y: 440 }, { x: 320, y: 380 }, { x: 250, y: 320 },
    { x: 250, y: 200 }
  ]
]

// Point-in-cone calculation
export function isPointInCone(
  px: number,
  py: number,
  cam: { x: number; y: number; angle: number; fov: number; range: number }
): boolean {
  const dx = px - cam.x
  const dy = py - cam.y
  const dist = Math.hypot(dx, dy)
  if (dist > cam.range || dist < 6) return false

  let ptAngleDeg = (Math.atan2(dx, -dy) * 180) / Math.PI
  if (ptAngleDeg < 0) ptAngleDeg += 360

  let diff = Math.abs(ptAngleDeg - cam.angle)
  if (diff > 180) diff = 360 - diff
  return diff <= cam.fov / 2
}

