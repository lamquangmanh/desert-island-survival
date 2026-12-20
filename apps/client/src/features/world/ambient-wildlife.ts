import type { Point } from "../../shared/game-data/world-layout";

export function caveBatOffset(seconds: number): { x: number; y: number; z: number } {
  const angle = seconds / 4;
  return { x: Math.cos(angle) * 3, y: 3.1 + Math.sin(angle * 2) * 0.15, z: Math.sin(angle) * 2 };
}

export interface DeerBehavior {
  mode: "roam" | "graze" | "flee";
  seconds: number;
}

export function deerMovement(
  position: Point,
  player: Point,
  home: Point,
  behavior: DeerBehavior,
  time: number,
  delta: number,
): { target: Point; behavior: DeerBehavior } {
  const awayX = position.x - player.x;
  const awayZ = position.z - player.z;
  const distance = Math.hypot(awayX, awayZ);
  const fleeing = distance < (behavior.mode === "flee" ? 14 : 10);
  let next: DeerBehavior;
  if (fleeing) next = { mode: "flee", seconds: 0 };
  else if (behavior.mode === "flee") next = { mode: "roam", seconds: 0 };
  else {
    const seconds = behavior.seconds + delta;
    const duration = behavior.mode === "roam" ? 8 : 6;
    next = seconds >= duration
      ? { mode: behavior.mode === "roam" ? "graze" : "roam", seconds: 0 }
      : { mode: behavior.mode, seconds };
  }
  if (next.mode === "graze") return { target: position, behavior: next };

  const angle = time / 12000;
  const dx = fleeing ? (distance > 0.001 ? awayX : 1) : home.x + Math.cos(angle) * 3 - position.x;
  const dz = fleeing ? (distance > 0.001 ? awayZ : 0) : home.z + Math.sin(angle) * 3 - position.z;
  const gap = Math.hypot(dx, dz);
  const step = fleeing ? delta * 4 : Math.min(gap, delta);
  return {
    target: gap > 0.001
      ? { x: position.x + dx / gap * step, z: position.z + dz / gap * step }
      : position,
    behavior: next,
  };
}
