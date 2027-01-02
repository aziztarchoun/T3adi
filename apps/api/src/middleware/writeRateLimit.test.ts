import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { writeRateLimit } from "./writeRateLimit.js";

let server: Server;

beforeEach(async () => {
  // Five writes for each address, whatever the device.
  vi.stubEnv("RATE_LIMIT_MAX_WRITES", "1");
  const app = express();
  app.post("/", writeRateLimit, (_req, res) => res.sendStatus(204));
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
});

afterEach(async () => {
  vi.unstubAllEnvs();
  await new Promise((resolve) => server.close(resolve));
});

async function write(ip: string) {
  const { port } = server.address() as AddressInfo;
  const response = await fetch(`http://127.0.0.1:${port}/`, {
    method: "POST",
    headers: { "CF-Connecting-IP": ip },
  });
  return response.status;
}

async function writeUntilLimited(ip: string) {
  for (let i = 0; i < 5; i += 1) await write(ip);
  return write(ip);
}

it("limits each visitor apart when the host says who they are", async () => {
  vi.stubEnv("CLIENT_IP_HEADER", "cf-connecting-ip");
  expect(await writeUntilLimited("203.0.113.1")).toBe(429);
  expect(await write("203.0.113.2")).toBe(204);
});

it("ignores that header unless it is set up, because anyone can send it", async () => {
  vi.stubEnv("CLIENT_IP_HEADER", "");
  expect(await writeUntilLimited("203.0.113.3")).toBe(429);
  expect(await write("203.0.113.4")).toBe(429);
});
