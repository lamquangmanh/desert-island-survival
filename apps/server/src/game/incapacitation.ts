import { conflict } from '../common/api-error';
import { INVENTORY_SLOTS, usedSlots } from './items';
import type { Point } from './world-layout';

const RECOVERY_SECONDS = 60;
const BAG_RETURN_SECONDS = 15 * 60;
const DROPPABLE_MATERIALS = [
  'wood',
  'stone',
  'branch',
  'leaf',
  'fiber',
  'iron_ore',
] as const;

export interface IncapacitationState {
  recoverAt: number | null;
  bag: {
    position: Point;
    items: Record<string, number>;
    returnAt: number;
  } | null;
  lostAndFound: Record<string, number>;
}

export function createIncapacitationState(): IncapacitationState {
  return { recoverAt: null, bag: null, lostAndFound: {} };
}

export function beginIncapacitation(
  state: IncapacitationState,
  inventory: Record<string, number>,
  position: Point,
  activeSeconds: number,
): void {
  if (state.recoverAt !== null)
    throw conflict(
      'PREREQUISITE_REQUIRED',
      'The player is already incapacitated.',
    );
  if (state.bag) {
    mergeItems(state.lostAndFound, state.bag.items);
    state.bag = null;
  }
  const items: Record<string, number> = {};
  for (const item of DROPPABLE_MATERIALS) {
    const amount = inventory[item] ?? 0;
    if (amount <= 0) continue;
    const remaining = amount - Math.floor(amount * 0.1);
    if (remaining > 0) items[item] = remaining;
    delete inventory[item];
  }
  state.recoverAt = activeSeconds + RECOVERY_SECONDS;
  if (Object.keys(items).length > 0)
    state.bag = {
      position: { ...position },
      items,
      returnAt: activeSeconds + BAG_RETURN_SECONDS,
    };
}

/** Returns whether the player can be moved to camp and restored to health. */
export function advanceIncapacitation(
  state: IncapacitationState,
  activeSeconds: number,
): boolean {
  if (state.bag && activeSeconds >= state.bag.returnAt) {
    mergeItems(state.lostAndFound, state.bag.items);
    state.bag = null;
  }
  if (state.recoverAt === null || activeSeconds < state.recoverAt) return false;
  state.recoverAt = null;
  return true;
}

export function recoverDroppedItems(
  state: IncapacitationState,
  inventory: Record<string, number>,
  source: 'bag' | 'lostAndFound',
): void {
  if (state.recoverAt !== null)
    throw conflict(
      'PREREQUISITE_REQUIRED',
      'The player is still incapacitated.',
    );
  const items = source === 'bag' ? state.bag?.items : state.lostAndFound;
  if (!items || Object.keys(items).length === 0)
    throw conflict('PREREQUISITE_REQUIRED', 'No dropped items are available.');
  const next = { ...inventory };
  mergeItems(next, items);
  if (usedSlots(next) > INVENTORY_SLOTS)
    throw conflict(
      'INVENTORY_FULL',
      'There is not enough room in the backpack.',
      {
        slots: INVENTORY_SLOTS,
      },
    );
  Object.assign(inventory, next);
  if (source === 'bag') state.bag = null;
  else state.lostAndFound = {};
}

function mergeItems(
  target: Record<string, number>,
  items: Record<string, number>,
): void {
  for (const [item, amount] of Object.entries(items))
    target[item] = (target[item] ?? 0) + amount;
}
