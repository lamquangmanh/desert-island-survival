export interface HarborDestination { x: number; z: number }

export function createHarborMovementQueue(
  send: (destination: HarborDestination) => Promise<void>,
  onError: (error: unknown) => void,
) {
  let pending: HarborDestination | null = null;
  let sending = false;
  let active = true;

  async function drain() {
    if (sending) return;
    sending = true;
    try {
      while (active && pending) {
        const next = pending;
        pending = null;
        await send(next);
      }
    } catch (error) {
      pending = null;
      if (active) onError(error);
    } finally {
      sending = false;
    }
  }

  return {
    move(destination: HarborDestination) {
      if (!active) return;
      pending = destination;
      void drain();
    },
    stop() {
      active = false;
      pending = null;
    },
  };
}
