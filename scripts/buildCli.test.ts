import { describe, expect, it } from "vitest";
import { resolveBuildStatus } from "./buildCli.js";

describe("resolveBuildStatus", () => {
  it("reuses an existing CLI when Go is not installed", () => {
    const result = resolveBuildStatus(
      { status: null, error: Object.assign(new Error("spawn go ENOENT"), { code: "ENOENT" }) },
      "/tmp/dist-cli/desktop-pet-hook",
      () => true
    );

    expect(result).toEqual({
      status: 0,
      message: "Go is not installed; reusing existing CLI at /tmp/dist-cli/desktop-pet-hook"
    });
  });

  it("fails with a clear message when Go and the prebuilt CLI are both missing", () => {
    const result = resolveBuildStatus(
      { status: null, error: Object.assign(new Error("spawn go ENOENT"), { code: "ENOENT" }) },
      "/tmp/dist-cli/desktop-pet-hook",
      () => false
    );

    expect(result).toEqual({
      status: 1,
      message:
        "Go is not installed and no existing CLI was found at /tmp/dist-cli/desktop-pet-hook. Install Go or provide a prebuilt CLI before running dev."
    });
  });
});
