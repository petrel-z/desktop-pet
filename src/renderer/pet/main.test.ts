import { describe, expect, it } from "vitest";
import { applyPetWindowStyles, getFrameSourceRect } from "./main";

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

describe("applyPetWindowStyles", () => {
  it("marks the pet surface as draggable", () => {
    const rootStyle: Record<string, string> = {};
    const bodyStyle: Record<string, string> = {};

    applyPetWindowStyles(rootStyle, bodyStyle);

    expect(bodyStyle.WebkitAppRegion).toBe("drag");
  });
});
