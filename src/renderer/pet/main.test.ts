import { describe, expect, it } from "vitest";
import { getFrameSourceRect } from "./main";

describe("getFrameSourceRect", () => {
  it("returns source rectangle for row and column", () => {
    expect(getFrameSourceRect(7, 2)).toEqual({
      sx: 384,
      sy: 1456,
      sw: 192,
      sh: 208
    });
  });
});
