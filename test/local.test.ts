import { fork } from "node:child_process";
import { once } from "node:events";
import { DatabaseSync } from "node:sqlite";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { categoryDto, categoryList } from "@attainment/contracts/categories";
import { composeApi } from "@attainment/hosts";
import { configuredAi } from "@attainment/infrastructure/ai";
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

test("the local AI catalog requires authentication and exposes only provider and model", async ({ onTestFinished }) => {
  const directory = await mkdtemp(join(tmpdir(), "attainment-ai-"));
  const db = await openDatabase(directory);
  onTestFinished(async () => {
    db.close();
    await rm(directory, { recursive: true, force: true });
  });
  const ai = configuredAi({ OLLAMA_MODELS: "local", OPENAI_MODELS: "gpt-4o-mini", OPENAI_API_KEY: "private" });
  const api = composeApi(db, localConfig({}).identify, ai);
  const host = "127.0.0.1:3000";
  const url = "http://" + host + "/api/ai";
  expect((await api.request(url, { headers: { host, origin: "https://other.test" } })).status).toBe(401);
  const response = await api.request(url, { headers: { host } });
  expect(response.status).toBe(200);
  expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  expect(await response.json()).toEqual([{ provider: "ollama", model: "local" }, { provider: "openai", model: "gpt-4o-mini" }]);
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
  expect(categoryList.parse(await send(200))).toEqual([created, { id: expect.any(String), name: "Z", color: "teal", icon: "book" }]);
});

test("local categories keep their style on restart and support safe edits and deletes", async ({ onTestFinished }) => {
  const directory = await mkdtemp(join(tmpdir(), "attainment-library-"));
  onTestFinished(() => rm(directory, { recursive: true, force: true }));
  const { identify } = localConfig({});
  let db = await openDatabase(directory);
  onTestFinished(() => db.close());
  let api = composeApi(db, identify);
  const host = "127.0.0.1:3000";
  const origin = "http://" + host;
  const url = origin + "/api/categories";
  function send(method: string, id = "", data?: unknown, caller = origin) {
    return api.request(id ? url + "/" + id : url, {
      method, headers: { host, origin: caller, "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
  }
  const first = { name: "Física", color: "blue", icon: "atom" };
  const { id } = categoryDto.parse(await (await send("POST", "", first)).json());
  const second = { name: "Química", color: "green", icon: "flask" };
  expect((await send("POST", "", second)).status).toBe(201);
  expect((await send("PUT", id, second)).status).toBe(409);
  expect((await send("PUT", id, first, "https://other.test")).status).toBe(401);
  expect((await send("DELETE", id, undefined, "https://other.test")).status).toBe(401);
  for (const invalid of [{ color: "#123" }, { icon: "unknown" }, { ownerId: "other" }, { name: " " }]) {
    expect((await send("PUT", id, { ...first, ...invalid })).status).toBe(400);
    expect((await send("POST", "", { ...first, ...invalid })).status).toBe(400);
  }
  expect(await (await send("PUT", id, first)).json()).toEqual({ id, ...first });
  const edited = { name: "Anatomía", color: "rose", icon: "heart" };
  expect(await (await send("PUT", id, { ...edited, name: " Anatomía " })).json()).toEqual({ id, ...edited });
  db.close();
  db = await openDatabase(directory);
  api = composeApi(db, identify);
  expect(await (await send("GET")).json()).toEqual([{ id, ...edited }, { id: expect.any(String), ...second }]);
  expect((await send("DELETE", id)).status).toBe(204);
  expect((await send("DELETE", id)).status).toBe(404);
  expect((await send("PUT", id, edited)).status).toBe(404);
  expect(await (await send("GET")).json()).toEqual([{ id: expect.any(String), ...second }]);
});

test("concurrent opens of a new local library initialize one schema", async ({ onTestFinished }) => {
  const directory = await mkdtemp(join(tmpdir(), "attainment-new-"));
  onTestFinished(() => rm(directory, { recursive: true, force: true }));
  const connections = await Promise.all([openDatabase(directory), openDatabase(directory)]);
  for (const db of connections) {
    onTestFinished(db.close);
    expect(await db.categories.listByName("u1")).toEqual([]);
  }
});

test("two Node processes upgrade a local library once and preserve ownership", async ({ onTestFinished }) => {
  const directory = await mkdtemp(join(tmpdir(), "attainment-upgrade-"));
  onTestFinished(() => rm(directory, { recursive: true, force: true }));
  const migrations = "infrastructure/persistence/migrations";
  const { entries } = JSON.parse(await readFile(join(migrations, "meta/_journal.json"), "utf8"));
  const initial = await readFile(join(migrations, entries[0].tag + ".sql"), "utf8");
  const legacy = new DatabaseSync(join(directory, "attainment.db"));
  const id = crypto.randomUUID();
  try {
    legacy.exec(initial);
    legacy.exec("CREATE TABLE __drizzle_migrations (id INTEGER PRIMARY KEY, hash TEXT NOT NULL, created_at INTEGER)");
    legacy.prepare("INSERT INTO __drizzle_migrations (hash, created_at) VALUES ('initial', ?)").run(entries[0].when);
    legacy.exec("INSERT INTO users VALUES ('u1', 'local', 'owner')");
    legacy.prepare("INSERT INTO categories VALUES (?, 'u1', 'Medicina')").run(id);
  } finally {
    legacy.close();
  }
  const child = new URL("./fixtures/open-library.ts", import.meta.url);
  const processes = [fork(child, [directory], { execArgv: [] }), fork(child, [directory], { execArgv: [] })];
  try {
    const exits = processes.map(proc => once(proc, "exit"));
    await Promise.all(processes.map(proc => once(proc, "message")));
    for (const proc of processes) proc.send("open");
    expect(await Promise.all(exits)).toEqual([[0, null], [0, null]]);
  } finally {
    for (const proc of processes) if (proc.exitCode === null) proc.kill();
  }

  const check = new DatabaseSync(join(directory, "attainment.db"), { readOnly: true });
  try {
    const rows = check.prepare("SELECT created_at FROM __drizzle_migrations ORDER BY created_at").all();
    expect(rows.map(row => row.created_at)).toEqual(entries.map((entry: { when: number }) => entry.when).sort((a: number, b: number) => a - b));
  } finally {
    check.close();
  }
  const db = await openDatabase(directory);
  onTestFinished(db.close);
  expect(await db.categories.listByName("u1")).toEqual([{ id, name: "Medicina", icon: "book", color: "teal" }]);
  expect(await db.categories.listByName("u2")).toEqual([]);
}, 15000);
