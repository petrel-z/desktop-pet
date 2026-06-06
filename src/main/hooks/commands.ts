import type { Agent, MyPetEvent } from "../../shared/protocol.js";

export const MYPET_MARKER = "mypet-managed-hook";

export function buildHookCommand(cliPath: string, agent: Agent, event: MyPetEvent, duration?: number): string {
  const parts = [quote(cliPath), "--agent", agent, "--event", event];

  if (duration !== undefined) {
    parts.push("--duration", String(duration));
  }

  parts.push("--marker", MYPET_MARKER);
  return parts.join(" ");
}

function quote(value: string): string {
  return `"${value.replaceAll("\"", "\\\"")}"`;
}
