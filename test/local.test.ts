import { mkdtemp, rm } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { categoryDto, categoryList } from "@attainment/contracts/categories";
import { composeApi } from "@attainment/hosts";
import { openDatabase } from "@attainment/infrastructure/sqlite";
import { localConfig } from "../hosts/local/config.ts";
import { cloudConfig } from "../hosts/cloud/config.ts";

test("local defaults, overrides and port validation", () => {
  expect(localConfig({})).toMatchObject({
    hostname: "127.0.0.1", port: 3000, directory: join(homedir(), ".attainment-web"),
  });
  expect(localConfig({ PORT: "3100", DATA_DIR: "data" })).toMatchObject({ port: 3100, directory: "data" });
  expect(() => localConfig({ PORT: "65536" })).toThrow();
});

test("cloud requires storage, audience and HTTPS endpoints", () => {
  const env = {
    DATA_DIR: "data", OIDC_ISSUER: "https://issuer.test",
    OIDC_AUDIENCE: "attainment", OIDC_JWKS_URL: "https://issuer.test/keys",
  };
  expect(cloudConfig.parse(env).PORT).toBe(3000);
  for (const key of Object.keys(env)) {
    expect(cloudConfig.safeParse({ ...env, [key]: undefined }).success).toBe(false);
  }
  expect(cloudConfig.safeParse({ ...env, OIDC_JWKS_URL: "http://issuer.test" }).success).toBe(false);
});

test("local verifies Host and Origin, validates JSON and isolates concurrent writes", async ({ onTestFinished }) => {
  const directory = await mkdtemp(join(tmpdir(), "attainment-"));
  onTestFinished(() => rm(directory, { recursive: true, force: true }));
  const db = await openDatabase(directory);
  onTestFinished(db.close);
  const api = composeApi(db, localConfig({}).identify);
  const host = "127.0.0.1:3000";
  const origin = "http://" + host;
  const url = origin + "/api/categories";
  async function send(status: number, body?: string, headers = { host, origin }, type = "application/json") {
    const response = await api.request(url, {
      method: body === undefined ? "GET" : "POST", body,
      headers: { ...headers, "Content-Type": type },
    });
    expect(response.status).toBe(status);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    return response.json();
  }
  const first = await Promise.all(Array.from({ length: 5 }, () =>
    api.request(url, { method: "POST", headers: { host, "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Z" }) })));
  expect(first.map(r => r.status).sort()).toEqual([201, 409, 409, 409, 409]);
  expect(await send(401, undefined, { host: "other.test", origin })).toEqual({ error: "Unauthorized" });
  await send(401, "{}", { host, origin: "https://other.test" });
  expect(await send(415, "{}", { host, origin }, "text/plain")).toEqual({ error: "Expected JSON" });
  expect(await send(415, '{"name":"X"}', { host, origin }, "application/problem+json"))
    .toEqual({ error: "Expected JSON" });
  for (const body of ["{", "{}", '{"name":"  "}', '{"name":"X","ownerId":"other"}',
    JSON.stringify({ name: "x".repeat(101) })]) {
    expect(await send(400, body)).toEqual({ error: "Invalid category" });
  }
  const created = categoryDto.parse(await send(201, '{"name":" A "}', { host, origin }, "application/json; charset=utf-8"));
  expect(created.name).toBe("A");
  expect(await send(409, '{"name":"A"}')).toEqual({ error: "Duplicate category" });
  expect(categoryList.parse(await send(200))).toEqual([created, { id: expect.any(String), name: "Z" }]);
});
