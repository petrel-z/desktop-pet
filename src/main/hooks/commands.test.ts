import { describe, expect, it } from "vitest";
import { buildHookCommand } from "./commands.js";

describe("buildHookCommand", () => {
  it("quotes cli path and adds marker", () => {
    expect(buildHookCommand("/Users/me/.mypet/bin/desktop-pet-hook", "codex", "tool.before")).toBe(
      "\"/Users/me/.mypet/bin/desktop-pet-hook\" --agent codex --event tool.before --marker mypet-managed-hook"
    );
  });

  it("includes duration when provided", () => {
    expect(buildHookCommand("/bin/hook", "claude-code", "session.end", 1500)).toBe(
      "\"/bin/hook\" --agent claude-code --event session.end --duration 1500 --marker mypet-managed-hook"
    );
  });
});
