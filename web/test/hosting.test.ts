import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from "jose";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import { expect, test } from "vitest";
import { createApi } from "../src/api.ts";
import { cloudIdentity } from "../src/auth.ts";
import { openDatabase } from "../src/node.ts";

const url = "https://example.test/api/categories";
type Send = (headers: Record<string, string>, name?: string) => Promise<{ status: number; json(): Promise<unknown> }>;

function options(headers: Record<string, string>, name?: string) {
  return name === undefined ? { headers } : {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  };
}

async function checkOwners(send: Send, first: Record<string, string>, second: Record<string, string>) {
  expect((await send({})).status).toBe(401);
  const created = await send(first, "Medicina");
  expect(created.status).toBe(201);
  expect(await (await send(first)).json()).toEqual([await created.json()]);
  expect(await (await send(second)).json()).toEqual([]);
  expect((await send(second, "Medicina")).status).toBe(201);
  expect((await send(first, "Medicina")).status).toBe(409);
}

test("cloud scopes data to a verified token and persists it across restarts", async () => {
  const directory = await mkdtemp(join(tmpdir(), "attainment-"));
  const issuer = "https://issuer.test";
  const { privateKey, publicKey } = await generateKeyPair("ES256");
  const keys = createLocalJWKSet({ keys: [await exportJWK(publicKey)] });
  const identify = cloudIdentity(issuer, "attainment", keys);
  async function token(sub: string, audience = "attainment") {
    const jwt = await new SignJWT({}).setProtectedHeader({ alg: "ES256" })
      .setIssuer(issuer).setAudience(audience).setSubject(sub).setExpirationTime("5m").sign(privateKey);
    return { authorization: "Bearer " + jwt };
  }

  let db = await openDatabase(directory);
  try {
    const api = createApi(db, identify);
    const send: Send = async (headers, name) => api.request(url, options(headers, name));
    const first = await token("a");
    await checkOwners(send, first, await token("b"));
    expect((await send(await token("a", "another-api"))).status).toBe(401);
    expect((await send({ "oai-authenticated-user-id": "a" })).status).toBe(401);
    db.$client.close();
    db = await openDatabase(directory);
    const response = await createApi(db, identify).request(url, options(first));
    expect(await response.json()).toMatchObject([{ name: "Medicina" }]);
  } finally {
    db.$client.close();
    await rm(directory, { recursive: true, force: true });
  }
});

test("Sites requires the platform identity and isolates D1 rows", async () => {
  const worker = new Miniflare(convertV4MiniflareOptions({
    modules: true, scriptPath: "dist/server/index.js", d1Databases: ["DB"],
    compatibilityDate: "2026-01-01",
  }));
  try {
    const db = await worker.getD1Database("DB");
    for (const file of (await readdir("dist/drizzle")).filter(f => f.endsWith(".sql")).sort()) {
      const sql = await readFile(join("dist/drizzle", file), "utf8");
      await db.batch(sql.split("--> statement-breakpoint").map(statement => db.prepare(statement.trim())));
    }
    await checkOwners(
      async (headers, name) => worker.dispatchFetch(url, options(headers, name)),
      { "oai-authenticated-user-id": "a" },
      { "oai-authenticated-user-id": "b" },
    );
  } finally {
    await worker.dispose();
  }
}, 15000);
