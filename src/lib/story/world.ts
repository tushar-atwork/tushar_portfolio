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
  bed: { at: [-4.45, -2.75], yaw: Math.PI / 2, y: 0.55, approach: [[-3.1, HALL_Z], [-3.1, -2.6]] },
  bedside: { at: [-3.2, -2.6], yaw: Math.PI / 2, y: 0, approach: [[-3.1, HALL_Z]] },
  window: { at: [-3.0, -3.3], yaw: BACK, y: 0, approach: [[-3.0, HALL_Z]] },
  mirror: { at: [-0.7, -3.1], yaw: BACK, y: 0, approach: [[-0.7, HALL_Z]] },
  coffee: { at: [2.1, -3.0], yaw: BACK, y: 0, approach: [[2.1, HALL_Z]] },
  table: { at: [4.3, -1.95], yaw: BACK, y: 0, approach: [[5.1, HALL_Z], [5.1, -1.95]] },
  desk: { at: [0, 0.95], yaw: BACK, y: 0, approach: [[1.1, HALL_Z], [1.1, 0.95]] },
  board: { at: [-3.7, 0.55], yaw: BACK * 1.15, y: 0, approach: [[-3.7, HALL_Z]] },
} satisfies Record<string, Station>;

export type StationId = keyof typeof STATIONS;
