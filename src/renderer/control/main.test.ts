import { describe, expect, it } from "vitest";
import { formatHealthItem, formatStatus } from "./main";

describe("control renderer formatting", () => {
  it("formats current pet visibility and state", () => {
    expect(formatStatus({ petVisible: true, currentState: "running" })).toBe("宠物：显示，当前状态：running");
    expect(formatStatus({ petVisible: false, currentState: "idle" })).toBe("宠物：隐藏，当前状态：idle");
  });

  it("formats health items with a stable text marker", () => {
    expect(formatHealthItem({ id: "http", label: "HTTP 服务", ok: true, message: "可访问" })).toEqual({
      marker: "OK",
      text: "HTTP 服务: 可访问"
    });
    expect(formatHealthItem({ id: "codex", label: "Codex Hooks", ok: false, message: "未启用" })).toEqual({
      marker: "!!",
      text: "Codex Hooks: 未启用"
    });
  });
});
