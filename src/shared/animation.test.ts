import { describe, expect, it } from "vitest";
import { FRAME_HEIGHT, FRAME_WIDTH, expandFrames, STATES } from "./animation";

describe("animation config", () => {
  it("uses the requested frame size", () => {
    expect(FRAME_WIDTH).toBe(192);
    expect(FRAME_HEIGHT).toBe(208);
  });

  it("expands shorthand frames and applies last duration", () => {
    expect(expandFrames(STATES.waving)).toEqual([
      { c: 0, d: 140 },
      { c: 1, d: 140 },
      { c: 2, d: 140 },
      { c: 3, d: 280 }
    ]);
  });

  it("applies slow multiplier to explicit frames", () => {
    const frames = expandFrames(STATES.idle);
    expect(frames[0]).toEqual({ c: 0, d: 1680 });
    expect(frames[5]).toEqual({ c: 5, d: 1920 });
  });
});
