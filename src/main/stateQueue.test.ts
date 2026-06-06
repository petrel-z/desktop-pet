import { describe, expect, it, vi } from "vitest";
import type { PetState } from "../shared/protocol.js";
import { StateQueue } from "./stateQueue.js";

describe("StateQueue", () => {
  it("emits states in order with minimum display time", () => {
    vi.useFakeTimers();
    const emitted: PetState[] = [];
    const queue = new StateQueue((state) => emitted.push(state), 250);

    queue.enqueue("running");
    queue.enqueue("idle");

    expect(emitted).toEqual(["running"]);
    vi.advanceTimersByTime(249);
    expect(emitted).toEqual(["running"]);
    vi.advanceTimersByTime(1);
    expect(emitted).toEqual(["running", "idle"]);

    vi.useRealTimers();
  });

  it("does not enqueue duplicate current state", () => {
    vi.useFakeTimers();
    const emitted: PetState[] = [];
    const queue = new StateQueue((state) => emitted.push(state), 250);

    queue.enqueue("running");
    queue.enqueue("running");
    vi.advanceTimersByTime(250);

    expect(emitted).toEqual(["running"]);
    vi.useRealTimers();
  });

  it("returns to idle after duration", () => {
    vi.useFakeTimers();
    const emitted: PetState[] = [];
    const queue = new StateQueue((state) => emitted.push(state), 250);

    queue.enqueue("waving", 500);
    vi.advanceTimersByTime(500);

    expect(emitted).toEqual(["waving", "idle"]);
    vi.useRealTimers();
  });
});
