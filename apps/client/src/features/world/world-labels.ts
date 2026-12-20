export interface ProjectedWorldLabel {
  id: string;
  text: string;
  x: number;
  y: number;
  distance: number;
}

export const WORLD_LABEL_DISTANCE = 10;
export const WORLD_LABEL_RETAIN_DISTANCE = 10.5;

export function selectWorldLabels(
  candidates: ProjectedWorldLabel[],
  reserved: Array<{ x: number; y: number }>,
  width: number,
  height: number,
  previousIds: ReadonlySet<string> = new Set(),
): ProjectedWorldLabel[] {
  const selected: ProjectedWorldLabel[] = [];
  for (const candidate of [...candidates].sort((a, b) =>
    (a.distance - (previousIds.has(a.id) ? 1 : 0)) -
    (b.distance - (previousIds.has(b.id) ? 1 : 0)),
  )) {
    const maxDistance = previousIds.has(candidate.id) ? WORLD_LABEL_RETAIN_DISTANCE : WORLD_LABEL_DISTANCE;
    if (candidate.distance > maxDistance || candidate.x < 70 || candidate.x > width - 70 ||
        candidate.y < 30 || candidate.y > height - 20) continue;
    if ([...reserved, ...selected].some((other) =>
      Math.abs(other.x - candidate.x) < 120 && Math.abs(other.y - candidate.y) < 32,
    )) continue;
    selected.push(candidate);
    if (selected.length === 4) break;
  }
  return selected;
}
