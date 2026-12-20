import { describe, expect, it, vi } from "vitest";
import { createHarborMovementQueue } from "./harbor-movement";

describe("harbor movement queue", () => {
  it("coalesces updates while keeping the final position after an acknowledgement", async () => {
    let acknowledge: (() => void) | undefined;
    const send = vi.fn().mockImplementationOnce(() => new Promise<void>((resolve) => {
      acknowledge = resolve;
    })).mockResolvedValue(undefined);
    const onError = vi.fn();
    const queue = createHarborMovementQueue(send, onError);
    queue.move({ x: 1, z: 0 });
    queue.move({ x: 2, z: 0 });
    queue.move({ x: 3, z: 0 });
    expect(send).toHaveBeenCalledTimes(1);
    acknowledge?.();
    await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(2));
    expect(send).toHaveBeenLastCalledWith({ x: 3, z: 0 });
    expect(onError).not.toHaveBeenCalled();
  });

  it("reports failure, drops queued movement, and can send a new position", async () => {
    let reject: ((reason: Error) => void) | undefined;
    const send = vi.fn().mockImplementationOnce(() => new Promise<void>((_, fail) => {
      reject = fail;
    })).mockResolvedValue(undefined);
    const onError = vi.fn();
    const queue = createHarborMovementQueue(send, onError);
    queue.move({ x: 1, z: 0 });
    queue.move({ x: 2, z: 0 });
    reject?.(new Error("offline"));
    await vi.waitFor(() => expect(onError).toHaveBeenCalledOnce());
    expect(send).toHaveBeenCalledTimes(1);
    queue.move({ x: 3, z: 0 });
    await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(2));
    expect(send).toHaveBeenLastCalledWith({ x: 3, z: 0 });
  });

  it("does not send queued positions or report errors after stopping", async () => {
    let reject: ((reason: Error) => void) | undefined;
    const send = vi.fn().mockImplementationOnce(() => new Promise<void>((_, fail) => {
      reject = fail;
    }));
    const onError = vi.fn();
    const queue = createHarborMovementQueue(send, onError);
    queue.move({ x: 1, z: 0 });
    queue.move({ x: 2, z: 0 });
    queue.stop();
    reject?.(new Error("offline"));
    await Promise.resolve();
    expect(send).toHaveBeenCalledTimes(1);
    expect(onError).not.toHaveBeenCalled();
  });
});
