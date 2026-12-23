import { expect, test, vi } from "vitest";
import { localAi, type KeyStore } from "@attainment/infrastructure/local-ai";
import { composeApi } from "@attainment/hosts";
import { openDatabase } from "@attainment/infrastructure/sqlite";
import { localConfig } from "../hosts/local/config.ts";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const key = "sk-attainment-local-test";
const models = [{ provider: "openai", model: "gpt-4o-mini" }];

test("local key setup is protected, takes effect immediately and never echoes the key", async ({ onTestFinished }) => {
  const path = await mkdtemp(join(tmpdir(), "attainment-local-ai-"));
  const db = await openDatabase(path);
  onTestFinished(async () => { db.close(); await rm(path, { force: true, recursive: true }); });
  let value: string | null = null;
  const store: KeyStore = {
    read: async () => value,
    write: async next => { value = next; },
    remove: async () => { value = null; },
  };
  const ai = await localAi({}, store);
  const { identify, hostname, port } = localConfig({});
  const app = composeApi(db, identify, ai.ai, ai);
  const host = hostname + ":" + port;
  const origin = "http://" + host;
  const statusPath = "/api/local/openai";
  const setKey = (caller: string, value: string) => app.request(origin + statusPath, {
    method: "PUT", headers: { host, origin: caller, "content-type": "application/json" }, body: JSON.stringify({ key: value }),
  });
  expect((await setKey("https://other.invalid", key)).status).toBe(401);
  expect((await setKey(origin, "wrong")).status).toBe(400);
  expect(ai.ai.models).toEqual([]);
  const saved = await setKey(origin, key);
  expect(saved.status).toBe(200);
  expect(saved.headers.get("Cache-Control")).toBe("private, no-store");
  expect(await saved.json()).toEqual({ configured: true, managed: false, persistent: true, storageError: false });
  expect(await (await app.request(origin + "/api/ai", { headers: { host } })).json()).toEqual(models);
  expect((await localAi({}, store)).ai.models).toEqual(models);
  expect((await app.request(origin + statusPath, { method: "DELETE", headers: { host, origin } })).status).toBe(200);
  expect(await (await app.request(origin + "/api/ai", { headers: { host } })).json()).toEqual([]);
  expect(value).toBeNull();
  expect((await composeApi(db, identify).request(origin + statusPath, { headers: { host } })).status).toBe(404);
});

test("environment-managed keys remain immutable and failed persistence keeps the last working setup", async () => {
  const store = {
    read: vi.fn(async () => key),
    write: vi.fn(async () => { throw new Error("storage"); }),
    remove: vi.fn(async () => { throw new Error("storage"); }),
  };
  const managed = await localAi({ OPENAI_API_KEY: key }, store);
  expect(managed.status()).toMatchObject({ configured: true, managed: true });
  expect(await managed.change(null)).toBe("managed");
  expect(store.read).not.toHaveBeenCalled();
  const saved = await localAi({}, store);
  expect(await saved.change("sk-attainment-new-key")).toBe("storage");
  expect(await saved.change(null)).toBe("storage");
  expect(saved.ai.models).toEqual(models);
  const inaccessible = await localAi({}, { ...store, read: async () => { throw new Error("storage"); } });
  expect(inaccessible.status()).toMatchObject({ configured: false, storageError: true });
});
