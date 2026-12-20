import { voyagePhysicsStep } from './voyage';

describe('voyage lateral momentum', () => {
  const controls = {
    throttle: 1,
    rudder: 1,
    boost: false,
    brake: false,
  } as const;

  it('slides sideways during a turn and damps that motion afterward', () => {
    const turned = voyagePhysicsStep(
      { x: 1, y: 1, heading: 0, speed: 0.8 },
      controls,
    );
    expect(turned.hazard).toBeNull();
    expect(turned.lateral).toBeLessThan(0);
    const drifting = voyagePhysicsStep(turned, {
      throttle: 0,
      rudder: 0,
      boost: false,
      brake: false,
    });
    expect(Math.abs(drifting.lateral)).toBeLessThan(Math.abs(turned.lateral));
    const braking = voyagePhysicsStep(turned, {
      throttle: 0,
      rudder: 0,
      boost: false,
      brake: true,
    });
    expect(Math.abs(braking.lateral)).toBeLessThan(Math.abs(drifting.lateral));
  });

  it('continues coasting sideways when forward speed reaches zero', () => {
    const drifting = voyagePhysicsStep(
      { x: 1, y: 1, heading: 0, speed: 0, lateral: 0.2 },
      { throttle: 0, rudder: 0, boost: false, brake: false },
    );
    expect(drifting.speed).toBe(0);
    expect(drifting.y).toBeGreaterThan(1);
    expect(drifting.lateral).toBeGreaterThan(0);
  });

  it('stops sideways drift at a reef rather than passing through it', () => {
    const result = voyagePhysicsStep(
      { x: 2, y: 1.5, heading: 0, speed: 0, lateral: -1 },
      { throttle: 0, rudder: 0, boost: false, brake: false },
    );
    expect(result).toMatchObject({
      x: 2,
      y: 1.5,
      speed: 0,
      lateral: 0,
      hazard: 'reef',
    });
  });
});
