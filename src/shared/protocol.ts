import { z } from "zod";

export const AgentSchema = z.enum(["claude-code", "codex"]);

export const MyPetEventSchema = z.enum([
  "tool.before",
  "tool.after",
  "session.end",
  "session.error",
  "session.waiting",
  "user.prompt"
]);

export const PetStateSchema = z.enum([
  "idle",
  "running-right",
  "running-left",
  "waving",
  "jumping",
  "failed",
  "waiting",
  "running",
  "review"
]);

export const EventRequestSchema = z.object({
  agent: AgentSchema,
  event: MyPetEventSchema,
  duration: z.number().int().min(250).max(60_000).optional()
});

export type Agent = z.infer<typeof AgentSchema>;
export type MyPetEvent = z.infer<typeof MyPetEventSchema>;
export type PetState = z.infer<typeof PetStateSchema>;
export type EventRequest = z.infer<typeof EventRequestSchema>;

export const EVENT_TO_STATE: Record<MyPetEvent, PetState> = {
  "tool.before": "running",
  "tool.after": "idle",
  "session.end": "waving",
  "session.error": "failed",
  "session.waiting": "waiting",
  "user.prompt": "jumping"
};

export function mapEventToState(event: MyPetEvent): PetState {
  return EVENT_TO_STATE[event];
}
