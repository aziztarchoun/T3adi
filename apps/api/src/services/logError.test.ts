import { randomUUID } from "node:crypto";
import { afterAll, afterEach, expect, it, vi } from "vitest";
import { closeDatabase, pool } from "../db/client.js";
import { logError } from "./logError.js";

afterEach(() => vi.restoreAllMocks());
afterAll(closeDatabase);

async function logged(run: () => unknown) {
  const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
  try {
    await run();
  } catch (error) {
    logError("Failed", error);
  }
  return spy.mock.calls.flat().join(" ");
}

it("keeps the reason of a failure and leaves out the address", async () => {
  const output = await logged(() => new URL("//:bad?ll=36.80651,10.18151"));
  expect(output).toContain("ERR_INVALID_URL");
  expect(output).not.toContain("36.80651");
});

it("leaves out the row that the database refused", async () => {
  const token = `token-${randomUUID()}`;
  const output = await logged(() =>
    pool.query(
      "INSERT INTO devices (id, device_token, reputation_score) VALUES ($1, $2, NULL)",
      [randomUUID(), token],
    ),
  );
  expect(output).toContain("reputation_score");
  expect(output).not.toContain(token);
});

it("keeps the cause of a failed request", async () => {
  const output = await logged(() => fetch("http://127.0.0.1:1/?q=36.80651"));
  expect(output).toContain("Caused by");
  expect(output).not.toContain("36.80651");
});
