import type { Point } from "../../shared/game-data/world-layout";

const RAFT_ACCELERATION = 5;
const RAFT_DRAG = 3;

export function updateRaftVelocity(
  velocity: Point,
  desired: Point,
  delta: number,
): Point {
  const dx = desired.x - velocity.x;
  const dz = desired.z - velocity.z;
  const difference = Math.hypot(dx, dz);
  if (difference === 0) return { ...desired };
  const acceleration = Math.hypot(desired.x, desired.z) > 0 ? RAFT_ACCELERATION : RAFT_DRAG;
  const fraction = Math.min(1, Math.max(0, delta) * acceleration / difference);
  return { x: velocity.x + dx * fraction, z: velocity.z + dz * fraction };
}
