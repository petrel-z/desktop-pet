import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { EventRequestSchema, mapEventToState, type EventRequest, type PetState } from "../shared/protocol.js";
import type { Logger } from "./logger.js";
import { TokenBucket } from "./tokenBucket.js";

type EventServerOptions = {
  token: string;
  logger: Logger;
  rateLimit?: {
    ratePerSecond: number;
    capacity: number;
  };
  onEvent: (state: PetState, request: EventRequest) => boolean;
};

export function createEventServer(options: EventServerOptions) {
  const bucket = new TokenBucket(options.rateLimit ?? { ratePerSecond: 10, capacity: 20 });

  return createServer(async (request, response) => {
    if (request.method !== "POST" || request.url !== "/v1/events") {
      writeJson(response, 404, { ok: false, error: "not_found" });
      return;
    }

    if (request.headers["x-mypet-token"] !== options.token) {
      await options.logger.warn("event rejected invalid token");
      writeJson(response, 401, { ok: false, error: "invalid_token" });
      return;
    }

    if (!bucket.take()) {
      await options.logger.warn("event rejected rate limited");
      writeJson(response, 429, { ok: false, error: "rate_limited" });
      return;
    }

    const body = await readBody(request);
    let raw: unknown;
    try {
      raw = JSON.parse(body);
    } catch {
      await options.logger.warn("event rejected malformed json");
      writeJson(response, 400, { ok: false, error: "malformed_json" });
      return;
    }

    const parsed = EventRequestSchema.safeParse(raw);
    if (!parsed.success) {
      await options.logger.warn("event rejected invalid body", parsed.error.flatten());
      writeJson(response, 400, { ok: false, error: "invalid_body" });
      return;
    }

    const state = mapEventToState(parsed.data.event);
    const queued = options.onEvent(state, parsed.data);
    await options.logger.info("event accepted", {
      agent: parsed.data.agent,
      event: parsed.data.event,
      state,
      queued
    });

    writeJson(response, 200, {
      ok: true,
      accepted: true,
      agent: parsed.data.agent,
      event: parsed.data.event,
      state,
      queued
    });
  });
}

function readBody(request: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    request.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
    request.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    request.on("error", reject);
  });
}

function writeJson(response: ServerResponse, status: number, body: unknown): void {
  response.writeHead(status, { "Content-Type": "application/json" });
  response.end(JSON.stringify(body));
}
