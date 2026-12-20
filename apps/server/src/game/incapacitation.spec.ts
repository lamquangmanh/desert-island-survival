import {
  advanceIncapacitation,
  beginIncapacitation,
  createIncapacitationState,
  recoverDroppedItems,
} from './incapacitation';

describe('incapacitation recovery', () => {
  it('protects equipment and quest supplies while dropping only renewable materials', () => {
    const state = createIncapacitationState();
    const inventory = {
      wood: 23,
      stone: 3,
      stone_axe: 1,
      bandage: 2,
      glass: 10,
    };
    beginIncapacitation(state, inventory, { x: -114, z: -20 }, 20);
    expect(inventory).toEqual({ stone_axe: 1, bandage: 2, glass: 10 });
    expect(state.bag).toEqual({
      position: { x: -114, z: -20 },
      items: { wood: 21, stone: 3 },
      returnAt: 920,
    });
    expect(() => recoverDroppedItems(state, inventory, 'bag')).toThrow();
    expect(state.bag?.items).toEqual({ wood: 21, stone: 3 });
    expect(advanceIncapacitation(state, 79)).toBe(false);
    expect(advanceIncapacitation(state, 80)).toBe(true);
    expect(advanceIncapacitation(state, 80)).toBe(false);
    recoverDroppedItems(state, inventory, 'bag');
    expect(inventory).toMatchObject({ wood: 21, stone: 3 });
    expect(state.bag).toBeNull();
  });

  it('retains a full bag and sends old bags to lost and found without duplication', () => {
    const state = createIncapacitationState();
    const inventory: Record<string, number> = { wood: 10 };
    beginIncapacitation(state, inventory, { x: 1, z: 2 }, 0);
    expect(advanceIncapacitation(state, 60)).toBe(true);
    inventory.stone_axe = 24;
    expect(() => recoverDroppedItems(state, inventory, 'bag')).toThrow();
    expect(state.bag?.items).toEqual({ wood: 9 });
    expect(inventory).toEqual({ stone_axe: 24 });
    delete inventory.stone_axe;
    inventory.stone = 10;
    beginIncapacitation(state, inventory, { x: 3, z: 4 }, 61);
    expect(state.lostAndFound).toEqual({ wood: 9 });
    expect(advanceIncapacitation(state, 961)).toBe(true);
    expect(state.bag).toBeNull();
    expect(state.lostAndFound).toEqual({ wood: 9, stone: 9 });
    recoverDroppedItems(state, inventory, 'lostAndFound');
    expect(inventory).toEqual({ wood: 9, stone: 9 });
    expect(state.lostAndFound).toEqual({});
    expect(() =>
      recoverDroppedItems(state, inventory, 'lostAndFound'),
    ).toThrow();
  });
});
