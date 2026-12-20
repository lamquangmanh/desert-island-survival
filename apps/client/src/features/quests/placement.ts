import type { GameSnapshot } from "../../shared/api/http";
import {
  distance,
  getInteractionPoint,
  type InteractionPoint,
  type Point,
} from "../../shared/game-data/world-layout";
import type { GameActionButton } from "./quest-actions";

export interface PlacedAction extends GameActionButton {
  point: InteractionPoint | null;
  distance: number | null;
  inRange: boolean;
}

export function actionKey(action: GameActionButton): string {
  const detail = action.target ?? action.choice ?? action.label;
  return `${action.action}:${detail}${action.target && action.choice ? `:${action.choice}` : ""}`;
}

/** Attaches the world location and the player's distance to each action. */
export function placeActions(
  snapshot: GameSnapshot,
  actions: GameActionButton[],
  position: Point | null,
): PlacedAction[] {
  return actions.map((action) => {
    const point = getInteractionPoint(
      snapshot.state,
      action.action,
      action.target,
      action.choice,
    );
    const gap = point && position ? distance(point, position) : null;
    return {
      ...action,
      point,
      distance: gap,
      inRange: point === null || (gap !== null && gap <= point.radius),
    };
  });
}
