import {
  advanceWildlife,
  canObserveWildlife,
  createWildlifePopulation,
  dodgeWildlife,
  DEFENSIVE_WILDLIFE,
  strikeWildlife,
  type WildlifeState,
} from './defensive-wildlife';
import {
  CAMP_ANCHORS,
  CAVE_COLLIDERS,
  LANDING_POSITIONS,
} from './world-layout';

describe('defensive wildlife simulation', () => {
  it('dodges with 18 stamina and interrupts chase or wind-up', () => {
    const population = createWildlifePopulation();
    population.boar.phase = 'windup';
    population.cave_bear.phase = 'chase';
    const result = dodgeWildlife(population, 20, 'left');
    expect(result.accepted).toBe(true);
    expect(result.stamina).toBe(2);
    expect(result.population.boar.phase).toBe('warning');
    expect(result.population.cave_bear.phase).toBe('warning');
    expect(dodgeWildlife(population, 17, 'right').accepted).toBe(false);
  });
  it('only permits observation of a living animal in sight from a safe distance', () => {
    const definition = DEFENSIVE_WILDLIFE.cave_bear;
    const bear = createWildlifePopulation().cave_bear;
    expect(canObserveWildlife(bear, definition, { x: -114, z: -30 })).toBe(
      true,
    );
    expect(canObserveWildlife(bear, definition, { x: -114, z: -25 })).toBe(
      false,
    );
    expect(canObserveWildlife(bear, definition, { x: -114, z: -40 })).toBe(
      false,
    );
    expect(canObserveWildlife(bear, definition, { x: -119, z: -30 })).toBe(
      false,
    );
    expect(
      canObserveWildlife({ ...bear, phase: 'chase' }, definition, {
        x: -114,
        z: -30,
      }),
    ).toBe(false);
    expect(
      canObserveWildlife(
        { ...bear, phase: 'defeated', health: 0 },
        definition,
        { x: -114, z: -30 },
      ),
    ).toBe(false);
  });

  it('warns before pursuing and telegraphs damage, allowing the player to evade', () => {
    const definition = DEFENSIVE_WILDLIFE.boar;
    const player = { ...definition.home };
    let animal = createWildlifePopulation().boar;
    let result = advanceWildlife(animal, definition, player, 0.1);
    expect(result).toMatchObject({ damage: 0, state: { phase: 'warning' } });
    result = advanceWildlife(result.state, definition, player, 1);
    expect(result.state.phase).toBe('warning');
    result = advanceWildlife(result.state, definition, player, 1);
    expect(result.state.phase).toBe('chase');
    result = advanceWildlife(result.state, definition, player, 0.1);
    expect(result).toMatchObject({ damage: 0, state: { phase: 'windup' } });
    result = advanceWildlife(result.state, definition, { x: -94, z: 20 }, 1);
    expect(result.damage).toBe(0);
    animal = { ...result.state, phase: 'windup', phaseSeconds: 0 };
    result = advanceWildlife(animal, definition, player, 1);
    expect(result.damage).toBe(definition.damage);
    expect(result.state.attackCooldown).toBe(2);
  });

  it('detects the player at the bear warning boundary, including through cave walls', () => {
    const definition = {
      ...DEFENSIVE_WILDLIFE.cave_bear,
      home: { x: 0, z: 0 },
    };
    const bear = {
      ...createWildlifePopulation().cave_bear,
      position: { x: 0, z: 0 },
    };
    expect(
      advanceWildlife(bear, definition, { x: 8, z: 0 }, 0.1).state.phase,
    ).toBe('warning');
    expect(
      advanceWildlife(bear, definition, { x: 8.01, z: 0 }, 0.1).state.phase,
    ).toBe('patrol');
    const caveBear = { ...bear, position: { x: -108, z: -20 } };
    expect(
      advanceWildlife(
        caveBear,
        DEFENSIVE_WILDLIFE.cave_bear,
        { x: -106, z: -20 },
        0.1,
      ).state.phase,
    ).toBe('warning');
  });

  it.each([
    ['boar', 3.6],
    ['cave_bear', 4],
  ] as const)(
    'lets %s wind up and deal damage at its doubled attack range',
    (id, radius) => {
      const definition = { ...DEFENSIVE_WILDLIFE[id], home: { x: 0, z: 0 } };
      const animal: WildlifeState = {
        ...createWildlifePopulation()[id],
        position: { x: 0, z: 0 },
        phase: 'chase',
      };
      const boundary = { x: radius, z: 0 };
      const windup = advanceWildlife(animal, definition, boundary, 0.1);
      expect(windup).toMatchObject({ damage: 0, state: { phase: 'windup' } });
      expect(
        advanceWildlife(windup.state, definition, boundary, 1).damage,
      ).toBe(definition.damage);
      const outside = { x: radius + 0.01, z: 0 };
      expect(advanceWildlife(animal, definition, outside, 0.1)).toMatchObject({
        damage: 0,
        state: { phase: 'chase' },
      });
      expect(advanceWildlife(windup.state, definition, outside, 1).damage).toBe(
        0,
      );
    },
  );

  it('stops pursuit outside its territory and returns home', () => {
    const definition = DEFENSIVE_WILDLIFE.boar;
    const animal = {
      ...createWildlifePopulation().boar,
      phase: 'chase' as const,
      position: { x: -94, z: 20 },
    };
    let result = advanceWildlife(animal, definition, { x: -70, z: 20 }, 1);
    expect(result.state.phase).toBe('return');
    expect(result.state.position.x).toBeLessThan(animal.position.x);
    result = advanceWildlife(result.state, definition, { x: -70, z: 20 }, 1);
    expect(result.state.phase).toBe('patrol');
  });

  it('does not attack or move through cave walls', () => {
    const definition = DEFENSIVE_WILDLIFE.cave_bear;
    const bear = {
      ...createWildlifePopulation().cave_bear,
      phase: 'windup' as const,
      position: { x: -108.02, z: -20 },
    };
    const player = { x: -106.08, z: -20 };
    const attack = advanceWildlife(bear, definition, player, 1);
    expect(attack.damage).toBe(0);
    const chase = advanceWildlife(
      { ...attack.state, phase: 'chase', attackCooldown: 1 },
      { ...definition, leashRadius: 20 },
      { x: -105.8, z: -20 },
      1,
    );
    expect(chase.state.position.x).toBeLessThan(-108);
  });

  it('does not hit through a cave wall at the extended range', () => {
    const definition = { ...DEFENSIVE_WILDLIFE.cave_bear, leashRadius: 20 };
    const bear = {
      ...createWildlifePopulation().cave_bear,
      phase: 'windup' as const,
      position: { x: -109.1, z: -20 },
    };
    const player = { x: -105.9, z: -20 };
    expect(advanceWildlife(bear, definition, player, 1).damage).toBe(0);
    const chase = advanceWildlife(
      { ...bear, phase: 'chase' },
      definition,
      player,
      0.1,
    );
    expect(chase.state.phase).toBe('chase');
    expect(chase.damage).toBe(0);
  });

  it('navigates the cave corner to chase and return without crossing walls', () => {
    const definition = DEFENSIVE_WILDLIFE.cave_bear;
    const player = { x: -115, z: -30 };
    let bear: WildlifeState = {
      ...createWildlifePopulation().cave_bear,
      phase: 'chase' as const,
      position: { x: -119.5, z: -24 },
    };
    const assertClear = (
      from: { x: number; z: number },
      to: { x: number; z: number },
    ) => {
      for (let i = 0; i <= 20; i += 1) {
        const x = from.x + ((to.x - from.x) * i) / 20;
        const z = from.z + ((to.z - from.z) * i) / 20;
        for (const wall of CAVE_COLLIDERS)
          expect(Math.hypot(x - wall.x, z - wall.z)).toBeGreaterThanOrEqual(
            wall.radius + 0.4 - 1e-8,
          );
      }
    };
    for (let i = 0; i < 20 && bear.phase === 'chase'; i += 1) {
      const previous = bear.position;
      bear = advanceWildlife(bear, definition, player, 0.5).state;
      assertClear(previous, bear.position);
    }
    expect(bear.phase).toBe('windup');
    bear = { ...bear, phase: 'return', phaseSeconds: 0 };
    for (let i = 0; i < 25 && bear.phase === 'return'; i += 1) {
      const previous = bear.position;
      bear = advanceWildlife(bear, definition, { x: -100, z: -30 }, 0.5).state;
      assertClear(previous, bear.position);
    }
    expect(bear.phase).toBe('patrol');
    expect(bear.position).toEqual(definition.home);
  });

  it('does not wind up an attack through a wall at close range', () => {
    const definition = DEFENSIVE_WILDLIFE.cave_bear;
    const bear = {
      ...createWildlifePopulation().cave_bear,
      phase: 'chase' as const,
      position: { x: -108.02, z: -20 },
    };
    const result = advanceWildlife(
      bear,
      { ...definition, leashRadius: 20 },
      { x: -106.08, z: -20 },
      0.5,
    );
    expect(result.state.phase).toBe('chase');
    expect(result.damage).toBe(0);
  });

  it('does not detour outside its territory to reach a player behind a wall', () => {
    const definition = DEFENSIVE_WILDLIFE.cave_bear;
    let bear: WildlifeState = {
      ...createWildlifePopulation().cave_bear,
      phase: 'chase' as const,
      position: { x: -108.2, z: -20 },
    };
    for (let i = 0; i < 30; i += 1) {
      bear = advanceWildlife(bear, definition, { x: -106.3, z: -20 }, 1).state;
      expect(
        Math.hypot(
          bear.position.x - definition.home.x,
          bear.position.z - definition.home.z,
        ),
      ).toBeLessThanOrEqual(definition.leashRadius + 1e-8);
    }
  });

  it('validates weapon, range and stamina before applying a strike', () => {
    const definition = DEFENSIVE_WILDLIFE.boar;
    let animal = createWildlifePopulation().boar;
    const player = definition.home;
    expect(
      strikeWildlife(animal, definition, player, null, 100, 0),
    ).toMatchObject({
      accepted: false,
      reason: 'INVALID_WEAPON',
    });
    expect(
      strikeWildlife(
        animal,
        definition,
        { x: -90, z: 20 },
        'stone_axe',
        100,
        0,
      ),
    ).toMatchObject({ accepted: false, reason: 'OUT_OF_RANGE' });
    expect(
      strikeWildlife(animal, definition, player, 'stone_axe', 11, 0),
    ).toMatchObject({
      accepted: false,
      reason: 'STAMINA_EXHAUSTED',
    });
    for (let strike = 0; strike < 3; strike += 1) {
      const result = strikeWildlife(
        animal,
        definition,
        player,
        'stone_axe',
        100,
        0,
      );
      if (!result.accepted) throw new Error(result.reason);
      expect(result.stamina).toBe(88);
      expect(result.attackCooldown).toBe(1);
      expect(
        strikeWildlife(
          result.animal,
          definition,
          player,
          'stone_axe',
          result.stamina,
          result.attackCooldown,
        ),
      ).toMatchObject({ accepted: false, reason: 'ATTACK_COOLDOWN' });
      animal = result.animal;
    }
    expect(animal).toMatchObject({
      phase: 'defeated',
      health: 0,
      respawnSeconds: definition.respawnSeconds,
    });
    expect(
      strikeWildlife(animal, definition, player, 'stone_axe', 100, 0),
    ).toMatchObject({
      accepted: false,
      reason: 'ALREADY_DEFEATED',
    });
  });

  it('respawns only after active time and rejects large or invalid time steps', () => {
    const definition = DEFENSIVE_WILDLIFE.cave_bear;
    const defeated = {
      ...createWildlifePopulation().cave_bear,
      health: 0,
      phase: 'defeated' as const,
      respawnSeconds: 2,
    };
    const first = advanceWildlife(defeated, definition, definition.home, 1);
    expect(first.state.respawnSeconds).toBe(1);
    const second = advanceWildlife(first.state, definition, definition.home, 1);
    expect(second.state).toMatchObject({
      phase: 'patrol',
      health: definition.maxHealth,
      position: definition.home,
    });
    expect(() =>
      advanceWildlife(defeated, definition, definition.home, 20),
    ).toThrow(RangeError);
    expect(() =>
      advanceWildlife(defeated, definition, definition.home, NaN),
    ).toThrow(RangeError);
  });

  it('places territories beyond warnings at all landing sites and camps', () => {
    for (const animal of Object.values(DEFENSIVE_WILDLIFE)) {
      for (const point of [
        ...Object.values(LANDING_POSITIONS),
        ...Object.values(CAMP_ANCHORS),
      ]) {
        expect(
          Math.hypot(point.x - animal.home.x, point.z - animal.home.z),
        ).toBeGreaterThan(animal.leashRadius + animal.attackRadius + 2);
      }
    }
  });
});
