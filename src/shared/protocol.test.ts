import { describe, expect, it } from "vitest";
import { EventRequestSchema, mapEventToState } from "./protocol";

describe("EventRequestSchema", () => {
  it("accepts a valid codex tool.before event", () => {
    const result = EventRequestSchema.parse({
      agent: "codex",
      event: "tool.before"
    });

    expect(result).toEqual({ agent: "codex", event: "tool.before" });
  });

  it("accepts duration in the supported range", () => {
    const result = EventRequestSchema.parse({
      agent: "claude-code",
      event: "session.end",
      duration: 1500
    });

    expect(result.duration).toBe(1500);
  });

  it("rejects duration below 250ms", () => {
    expect(() =>
      EventRequestSchema.parse({
        agent: "codex",
        event: "user.prompt",
        duration: 100
      })
    ).toThrow();
  });

  it("maps MVP events to states", () => {
    expect(mapEventToState("tool.before")).toBe("running");
    expect(mapEventToState("tool.after")).toBe("idle");
    expect(mapEventToState("session.end")).toBe("waving");
    expect(mapEventToState("session.error")).toBe("failed");
    expect(mapEventToState("session.waiting")).toBe("waiting");
    expect(mapEventToState("user.prompt")).toBe("jumping");
  });
});
