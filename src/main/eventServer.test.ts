import { once } from "node:events";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Server } from "node:http";
import { describe, expect, it } from "vitest";
import { createAppPaths } from "./appPaths.js";
import { createEventServer } from "./eventServer.js";
import { createLogger } from "./logger.js";

async function startServer(server: Server): Promise<number> {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (typeof address !== "object" || address === null) {
    throw new Error("missing address");
  }
  return address.port;
}

async function closeServer(server: Server): Promise<void> {
  if (!server.listening) {
    return;
  }

  server.close();
  await once(server, "close");
}

async function createTestLogger() {
  const paths = createAppPaths(await mkdtemp(join(tmpdir(), "mypet-")), process.cwd());
  return createLogger(paths);
}

describe("eventServer", () => {
  it("accepts valid event and returns mapped state", async () => {
    const states: string[] = [];
    const server = createEventServer({
      token: "secret",
      logger: await createTestLogger(),
      onEvent: (state) => {
        states.push(state);
        return true;
      }
    });

    try {
      const port = await startServer(server);
      const response = await fetch(`http://127.0.0.1:${port}/v1/events`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Mypet-Token": "secret"
        },
        body: JSON.stringify({ agent: "codex", event: "tool.before" })
      });

      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toMatchObject({
        ok: true,
        state: "running"
      });
      expect(states).toEqual(["running"]);
    } finally {
      await closeServer(server);
    }
  });

  it("rejects invalid token", async () => {
    const server = createEventServer({
      token: "secret",
      logger: await createTestLogger(),
      rateLimit: { ratePerSecond: 0, capacity: 1 },
      onEvent: () => true
    });

    try {
      const port = await startServer(server);
      const response = await fetch(`http://127.0.0.1:${port}/v1/events`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ agent: "codex", event: "tool.before" })
      });

      expect(response.status).toBe(401);
    } finally {
      await closeServer(server);
    }
  });

  it("rejects invalid body", async () => {
    const states: string[] = [];
    const server = createEventServer({
      token: "secret",
      logger: await createTestLogger(),
      onEvent: (state) => {
        states.push(state);
        return true;
      }
    });

    try {
      const port = await startServer(server);
      const response = await fetch(`http://127.0.0.1:${port}/v1/events`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Mypet-Token": "secret"
        },
        body: JSON.stringify({ agent: "codex", event: "unknown.event" })
      });

      expect(response.status).toBe(400);
      await expect(response.json()).resolves.toMatchObject({
        ok: false,
        error: "invalid_body"
      });
      expect(states).toEqual([]);
    } finally {
      await closeServer(server);
    }
  });

  it("rate limits bursts over capacity", async () => {
    const server = createEventServer({
      token: "secret",
      logger: await createTestLogger(),
      rateLimit: { ratePerSecond: 0, capacity: 1 },
      onEvent: () => true
    });

    try {
      const port = await startServer(server);
      const responses = await Promise.all(
        Array.from({ length: 2 }, () =>
          fetch(`http://127.0.0.1:${port}/v1/events`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "X-Mypet-Token": "secret"
            },
            body: JSON.stringify({ agent: "codex", event: "tool.before" })
          })
        )
      );

      expect(responses.some((response) => response.status === 429)).toBe(true);
    } finally {
      await closeServer(server);
    }
  });
});
