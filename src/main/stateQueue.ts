import type { PetState } from "../shared/protocol.js";

type QueueItem = {
  state: PetState;
  duration?: number;
};

export class StateQueue {
  private current: PetState = "idle";
  private queue: QueueItem[] = [];
  private minTimer: NodeJS.Timeout | undefined;
  private durationTimer: NodeJS.Timeout | undefined;
  private locked = false;

  constructor(
    private readonly emit: (state: PetState) => void,
    private readonly minDisplayMs = 250
  ) {}

  enqueue(state: PetState, duration?: number): boolean {
    if (state === this.current) {
      this.refreshDuration(duration);
      return false;
    }

    if (this.queue.at(-1)?.state === state) {
      return false;
    }

    const item: QueueItem = duration === undefined ? { state } : { state, duration };
    this.queue.push(item);
    this.pump();
    return true;
  }

  getCurrent(): PetState {
    return this.current;
  }

  private pump(): void {
    if (this.locked) {
      return;
    }

    const next = this.queue.shift();
    if (!next) {
      return;
    }

    this.setCurrent(next.state, next.duration);
    this.locked = true;
    this.minTimer = setTimeout(() => {
      this.locked = false;
      this.pump();
    }, this.minDisplayMs);
  }

  private setCurrent(state: PetState, duration?: number): void {
    this.current = state;
    this.emit(state);
    this.refreshDuration(duration);
  }

  private refreshDuration(duration?: number): void {
    if (this.durationTimer) {
      clearTimeout(this.durationTimer);
      this.durationTimer = undefined;
    }

    if (duration !== undefined && this.current !== "idle") {
      this.durationTimer = setTimeout(() => {
        this.setCurrent("idle");
      }, Math.max(duration, this.minDisplayMs));
    }
  }

  dispose(): void {
    if (this.minTimer) {
      clearTimeout(this.minTimer);
    }
    if (this.durationTimer) {
      clearTimeout(this.durationTimer);
    }
  }
}
