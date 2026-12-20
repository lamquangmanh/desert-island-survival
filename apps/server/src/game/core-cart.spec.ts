import { moveCoreCart } from './core-cart';

describe('core cart', () => {
  it('only moves when the rope is taut', () => {
    expect(moveCoreCart({ x: 0, z: 0 }, { x: 1, z: 0 }, [])).toEqual({
      position: { x: 0, z: 0 },
      blocked: false,
    });
    expect(moveCoreCart({ x: 0, z: 0 }, { x: 3, z: 0 }, [])).toEqual({
      position: { x: 1.2, z: 0 },
      blocked: false,
    });
  });

  it('stops at obstacles without tunnelling, but allows slack to go around', () => {
    const obstacle = [{ x: 2, z: 0, radius: 0.4 }];
    const moved = moveCoreCart({ x: 0, z: 0 }, { x: 3, z: 0 }, obstacle);
    expect(moved.blocked).toBe(false);
    expect(
      Math.hypot(moved.position.x - 2, moved.position.z),
    ).toBeGreaterThanOrEqual(1.2);
    expect(moveCoreCart({ x: 0, z: 0 }, { x: 5, z: 0 }, obstacle).blocked).toBe(
      true,
    );
    expect(
      moveCoreCart({ x: 0, z: 0 }, { x: 2, z: 2 }, obstacle).position.z,
    ).toBeGreaterThan(0);
  });

  it('slides along an obstacle rather than pulling through it', () => {
    const obstacle = [{ x: 2, z: 0, radius: 0.4 }];
    const cart = { x: 0.79, z: 0 };
    const moved = moveCoreCart(cart, { x: 3, z: 0.5 }, obstacle);
    expect(moved.blocked).toBe(false);
    expect(moved.position).not.toEqual(cart);
    expect(moved.position.z).toBeGreaterThan(0);
    expect(
      Math.hypot(moved.position.x - 2, moved.position.z),
    ).toBeGreaterThanOrEqual(1.2);
  });

  it('lets a cart that spawned overlapping an obstacle move out', () => {
    const obstacle = [{ x: 0, z: 0, radius: 1 }];
    const escaped = moveCoreCart({ x: 1, z: 0 }, { x: 4, z: 0 }, obstacle);
    expect(escaped.position.x).toBeGreaterThan(1);
    const deeper = moveCoreCart({ x: 1, z: 0 }, { x: -3, z: 0 }, obstacle);
    expect(deeper.blocked).toBe(true);
  });
});
