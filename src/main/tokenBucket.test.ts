import { describe, expect, it } from "vitest";
import { TokenBucket } from "./tokenBucket.js";

describe("TokenBucket", () => {
  it("allows requests up to capacity", () => {
    const bucket = new TokenBucket({ ratePerSecond: 10, capacity: 2, now: () => 0 });

    expect(bucket.take()).toBe(true);
    expect(bucket.take()).toBe(true);
    expect(bucket.take()).toBe(false);
  });

  it("refills over time", () => {
    let now = 0;
    const bucket = new TokenBucket({ ratePerSecond: 10, capacity: 2, now: () => now });

    bucket.take();
    bucket.take();
    now = 100;

    expect(bucket.take()).toBe(true);
  });
});
