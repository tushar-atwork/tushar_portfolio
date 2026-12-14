/**
 * The apartment in metres: x -6..6 (bedroom, bathroom, kitchen along the back),
 * z -4..2 (back wall to open front). `approach` leads from the hall lane to a
 * station, so walking between any two stations goes around walls and furniture.
 */
export type Point = readonly [x: number, z: number];

export const HALL_Z = -0.9;

export type Station = { at: Point; yaw: number; y: number; approach: readonly Point[] };

const BACK = Math.PI; // facing the back wall (-z); 0 faces the front

export const STATIONS = {
  // In bed, on its side edge, then standing beside it.
  bed: { at: [-4.45, -2.75], yaw: Math.PI / 2, y: 0, approach: [[-3.1, HALL_Z]] },
  bedEdge: { at: [-4.3, -2.18], yaw: 0, y: 0, approach: [[-3.1, HALL_Z]] },
  bedside: { at: [-4.3, -1.75], yaw: 0, y: 0, approach: [[-3.1, HALL_Z]] },
  window: { at: [-3.0, -3.35], yaw: BACK, y: 0, approach: [[-3.0, HALL_Z]] },
  mirror: { at: [-0.7, -3.12], yaw: BACK, y: 0, approach: [[-0.7, HALL_Z]] },
  coffee: { at: [1.9, -3.05], yaw: BACK, y: 0, approach: [[1.9, HALL_Z]] },
  // On the chair at the lunch table and at the desk.
  table: { at: [4.3, -1.91], yaw: BACK, y: 0, approach: [[5.1, HALL_Z], [5.1, -1.91]] },
  desk: { at: [0, 0.94], yaw: BACK, y: 0, approach: [[1.1, HALL_Z], [1.1, 0.94]] },
  // Half a metre in front of the whiteboard, reached from its open side.
  board: { at: [-3.92, 0.32], yaw: BACK + 0.45, y: 0, approach: [[-3.0, HALL_Z], [-3.1, 0.2]] },
  // Separate sets, never walked to: the scene cuts to them behind a transition.
  transit: { at: [0, 0], yaw: 0.35, y: 0, approach: [] },
  seat: { at: [-0.3, -0.35], yaw: 0.45, y: 0, approach: [] },
  gymFloor: { at: [0, 0.2], yaw: 0.45, y: 0, approach: [] },
} satisfies Record<string, Station>;

export type StationId = keyof typeof STATIONS;
