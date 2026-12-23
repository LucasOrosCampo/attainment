import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from "jose";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import { expect, test, vi } from "vitest";
import { unitDto } from "@attainment/contracts/units";
import { categoryDto } from "@attainment/contracts/categories";
import { composeApi } from "@attainment/hosts";
import { cloudIdentity } from "@attainment/infrastructure/oidc";
import { d1Repositories } from "@attainment/infrastructure/d1";
import { sitesIdentity } from "@attainment/infrastructure/sites";
import { openDatabase } from "@attainment/infrastructure/sqlite";

const url = "https://example.test/api/categories";
type Send = (headers: Record<string, string>, name?: string) => Promise<{ status: number; json(): Promise<unknown> }>;

function options(headers: Record<string, string>, name?: string) {
  return name === undefined ? { headers } : {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  };
}

async function checkMutations(
  request: (target: string, init: { method?: string; headers: Record<string, string>; body?: string }) => Promise<{ status: number; json(): Promise<unknown> }>,
  first: Record<string, string>, second: Record<string, string>,
) {
  function write(method: string, headers: Record<string, string>, name?: string) {
    return request(url + "/" + id, {
      method, headers: { ...headers, "Content-Type": "application/json" },
      body: name && JSON.stringify({ name, icon: "brain", color: "rose" }),
    });
  }
  const created = await request(url, options(first, "Temporal"));
  expect(created.status).toBe(201);
  const { id } = categoryDto.parse(await created.json());
  expect((await write("PUT", second, "Medicina")).status).toBe(404);
  expect((await write("DELETE", second)).status).toBe(404);
  expect((await write("PUT", first, "Medicina")).status).toBe(409);
  expect((await write("PUT", first, "Anatomía")).status).toBe(200);
  function units(method: string, caller: Record<string, string>, suffix = "", body?: unknown) {
    return request(url + "/" + id + "/units" + suffix, {
      method, headers: { ...caller, "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
  }
  const key = crypto.randomUUID();
  const keyed = { ...first, "Idempotency-Key": key };
  const creation = await Promise.all([units("POST", keyed, "", { title: "A" }), units("POST", keyed, "", { title: "A" })]);
  expect(creation.map(result => result.status).sort()).toEqual([200, 201]);
  const original = unitDto.parse(await creation[0].json());
  expect(await creation[1].json()).toEqual(original);
  expect((await units("POST", keyed, "", { title: "Other" })).status).toBe(409);
  const b = unitDto.parse(await (await units("POST", first, "", { title: "B" })).json());
  expect((await units("GET", second)).status).toBe(404);
  expect((await units("POST", second, "", { title: "X" })).status).toBe(404);
  expect((await units("PUT", second, "/" + original.id, { title: "X", revision: 0 })).status).toBe(404);
  expect((await units("PUT", first, "/" + original.id, { title: "X" })).status).toBe(400);
  const edits = await Promise.all([
    units("PUT", first, "/" + original.id, { title: "First", revision: original.revision }),
    units("PUT", first, "/" + original.id, { title: "A", description: "Second", revision: original.revision }),
  ]);
  expect(edits.map(result => result.status).sort()).toEqual([200, 409]);
  const a = unitDto.parse(await edits.find(result => result.status === 200)!.json());
  expect(a.revision).toBe(1);
  expect(await edits.find(result => result.status === 409)!.json()).toMatchObject({ current: a });
  const replay = await units("POST", keyed, "", { title: "A" });
  expect(replay.status).toBe(200);
  expect(await replay.json()).toEqual(a);
  expect((await units("DELETE", second, "/" + a.id)).status).toBe(404);
  const c = unitDto.parse(await (await units("POST", first, "", { title: "C" })).json());
  // Studying existing material and creating cards manually need no provider, including on D1.
  const cards = "/" + a.id + "/cards";
  const exams = "/" + a.id + "/exams";
  const card = { id: crypto.randomUUID(), front: "Pregunta", back: "Respuesta" };
  expect((await units("POST", second, cards + "/manual", card)).status).toBe(404);
  expect((await units("POST", first, cards + "/manual", card)).status).toBe(201);
  expect((await units("DELETE", first, "/" + a.id)).status).toBe(409);
  expect((await units("POST", first, cards + "/" + card.id, { action: "grade", version: 0, grade: 4 })).status).toBe(200);
  expect(await (await units("GET", first, cards)).json()).toMatchObject([{ ...card, version: 1, reviews: 1 }]);
  expect((await units("DELETE", first, cards + "/" + card.id)).status).toBe(204);
  expect(await (await units("GET", first, exams)).json()).toEqual([]);
  expect((await units("GET", second, exams)).status).toBe(404);
  const expectedIds = [a.id, b.id, c.id];
  const order = { expectedIds, ids: [b.id, a.id, c.id] };
  expect((await units("PUT", second, "/order", order)).status).toBe(404);
  // Two clients propose different orders based on the same read.
  const results = await Promise.all([
    units("PUT", first, "/order", order),
    units("PUT", first, "/order", { expectedIds, ids: [c.id, b.id, a.id] }),
  ]);
  expect(results.map(result => result.status).sort()).toEqual([200, 409]);
  const winner = results[0].status === 200 ? [b, a, c] : [c, b, a];
  expect(await results.find(result => result.status === 200)!.json()).toEqual(winner);
  expect(await (await units("GET", first)).json()).toMatchObject({ units: winner });
  const retry = { expectedIds: winner.map(unit => unit.id), ids: expectedIds };
  expect(await (await units("PUT", first, "/order", retry)).json()).toEqual([a, b, c]);
  expect((await write("DELETE", first)).status).toBe(409);
  expect((await units("DELETE", first, "/" + a.id)).status).toBe(204);
  expect((await units("POST", keyed, "", { title: "A" })).status).toBe(410);
  expect((await units("DELETE", first, "/" + b.id)).status).toBe(204);
  expect((await units("DELETE", first, "/" + c.id)).status).toBe(204);
  expect((await write("DELETE", first)).status).toBe(204);
}

async function checkOwners(send: Send, first: Record<string, string>, second: Record<string, string>) {
  expect((await send({})).status).toBe(401);
  expect((await send({}, "Anonymous")).status).toBe(401);
  const created = await send(first, "Medicina");
  expect(created.status).toBe(201);
  expect(await (await send(first)).json()).toEqual([await created.json()]);
  expect(await (await send(second)).json()).toEqual([]);
  expect((await send(second, "Medicina")).status).toBe(201);
  expect((await send(first, "Medicina")).status).toBe(409);
}

test.each(["ES256", "RS256"])("cloud verifies %s and persists data across restarts", async alg => {
  const directory = await mkdtemp(join(tmpdir(), "attainment-"));
  const issuer = "https://issuer.test";
  const { privateKey, publicKey } = await generateKeyPair(alg);
  const keys = createLocalJWKSet({ keys: [await exportJWK(publicKey)] });
  const identify = cloudIdentity(issuer, "attainment", keys);
  async function token(sub: string, audience = "attainment", expiration = "5m", provider = issuer) {
    const jwt = await new SignJWT({}).setProtectedHeader({ alg })
      .setIssuer(provider).setAudience(audience).setSubject(sub).setExpirationTime(expiration).sign(privateKey);
    return { authorization: "Bearer " + jwt };
  }

  let db = await openDatabase(directory);
  try {
    const api = composeApi(db, identify);
    const send: Send = async (headers, name) => api.request(url, options(headers, name));
    const first = await token("a");
    const second = await token("b");
    await checkOwners(send, first, second);
    await checkMutations(async (target, init) => api.request(target, init), first, second);
    expect((await send(await token("a", "another-api"))).status).toBe(401);
    expect((await send(await token(""))).status).toBe(401);
    expect((await send(await token("a", "attainment", "5m", "https://other.test"))).status).toBe(401);
    expect((await send(await token("a", "attainment", "-1m"))).status).toBe(401);
    expect((await send({ authorization: "Bearer malformed" })).status).toBe(401);
    expect((await send({ "oai-authenticated-user-id": "a" })).status).toBe(401);
    db.close();
    db = await openDatabase(directory);
    const response = await composeApi(db, identify).request(url, options(first));
    expect(await response.json()).toMatchObject([{ name: "Medicina" }]);
  } finally {
    db.close();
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
    const identity = { "oai-authenticated-user-id": "concurrent" };
    const catalogUrl = new URL("/api/ai", url);
    expect((await worker.dispatchFetch(catalogUrl.toString())).status).toBe(401);
    const catalog = await worker.dispatchFetch(catalogUrl.toString(), { headers: identity });
    expect(catalog.status).toBe(200);
    expect(catalog.headers.get("Cache-Control")).toBe("private, no-store");
    expect(await catalog.json()).toEqual([]);
    const responses = await Promise.all([1, 2, 3].map(() =>
      worker.dispatchFetch(url, options(identity, "Shared"))));
    expect(responses.map(r => r.status).sort()).toEqual([201, 409, 409]);
    expect(await db.prepare("SELECT count(*) AS n FROM users").first("n")).toBe(1);
    await checkOwners(
      async (headers, name) => worker.dispatchFetch(url, options(headers, name)),
      { "oai-authenticated-user-id": "a" },
      { "oai-authenticated-user-id": "b" },
    );
    await checkMutations(
      async (target, init) => worker.dispatchFetch(target, init),
      { "oai-authenticated-user-id": "a" }, { "oai-authenticated-user-id": "b" },
    );

    const category = categoryDto.parse(await responses.find(r => r.status === 201)!.json());
    const unitsUrl = url + "/" + category.id + "/units";
    const unit = unitDto.parse(await (await worker.dispatchFetch(unitsUrl, {
      ...options(identity, ""), body: JSON.stringify({ title: "Anatomía" }),
    })).json());
    const documentId = crypto.randomUUID();
    const quote = "El corazón bombea sangre.";
    await db.prepare(`
      INSERT INTO documents (id, unit_id, name, bytes, page_count, ocr_pages, last_page, pages)
      VALUES (?, ?, 'Apuntes', 42, 1, 0, 1, ?)
    `).bind(documentId, unit.id, JSON.stringify([{ text: quote, source: "pdf" }])).run();
    const card = { id: crypto.randomUUID(), front: "¿Qué bombea el corazón?", back: "Sangre", page: 1, quote };
    const cardsUrl = unitsUrl + "/" + unit.id + "/cards";
    const batch = JSON.stringify({ documentId, cards: [card] });
    const save = () => worker.dispatchFetch(cardsUrl, { ...options(identity, ""), body: batch });
    const created = await save();
    expect(created.status).toBe(201);
    const other = { ...card, id: crypto.randomUUID() };
    const otherBatch = JSON.stringify({ documentId, cards: [other] });
    const saveOther = () => worker.dispatchFetch(cardsUrl, { ...options(identity, ""), body: otherBatch });
    expect((await saveOther()).status).toBe(201);
    expect((await worker.dispatchFetch(cardsUrl + "/" + other.id, { method: "DELETE", headers: identity })).status).toBe(204);
    const deleted = await saveOther();
    expect(deleted.status).toBe(409);
    expect(await deleted.json()).toEqual({ error: "deleted" });
    expect(await (await worker.dispatchFetch(cardsUrl, { headers: identity })).json()).toMatchObject([{ id: card.id }]);

    // Use the real D1 repositories and routes with a deterministic provider.
    const model = { provider: "ollama" as const, model: "test" };
    const complete = vi.fn(async () => ({
      items: [{ question: "¿Qué bombea el corazón?", options: ["Agua", "Sangre", "Aire", "Oxígeno"],
        correct: 1, explanation: "Bombea sangre.", page: 1, quote }],
    }));
    const api = composeApi(d1Repositories(db), sitesIdentity, { models: [model], complete });
    const examsUrl = unitsUrl + "/" + unit.id + "/exams";
    const examId = crypto.randomUUID();
    const creation = { id: examId, selection: { ...model, consent: false, documentId, first: 1, last: 1, count: 1 } };
    const attempt = { id: crypto.randomUUID(), answers: [1] };
    const attemptsUrl = examsUrl + "/" + examId + "/attempts";
    const resultUrl = attemptsUrl + "/" + attempt.id;
    const create = () => api.request(examsUrl, { ...options(identity, ""), body: JSON.stringify(creation) });
    const generated = await create();
    expect(generated.status).toBe(201);
    expect(JSON.stringify(await generated.json())).not.toMatch(/correct|explanation|quote/);
    const submitted = await api.request(attemptsUrl, { ...options(identity, ""), body: JSON.stringify(attempt) });
    expect(submitted.status).toBe(201);
    expect(await submitted.json()).toMatchObject({ ...attempt, score: 1 });
    expect(await (await api.request(resultUrl, { headers: identity })).json()).toMatchObject({ ...attempt, score: 1 });
    expect((await api.request(resultUrl, { headers: { "oai-authenticated-user-id": "b" } })).status).toBe(404);
    expect((await api.request(examsUrl + "/" + examId, { method: "DELETE", headers: identity })).status).toBe(204);
    expect((await api.request(resultUrl, { headers: identity })).status).toBe(404);
    expect(await db.prepare("SELECT count(*) AS n FROM exam_attempts WHERE exam_id = ?").bind(examId).first("n")).toBe(0);
    const retired = await create();
    expect(retired.status).toBe(409);
    expect(await retired.json()).toEqual({ error: "examDeleted" });
    expect(complete).toHaveBeenCalledTimes(1);

    await db.prepare("DELETE FROM documents WHERE id = ?").bind(documentId).run();
    const replay = await save();
    expect(replay.status).toBe(201);
    expect(await replay.json()).toEqual(await created.json());
  } finally {
    await worker.dispose();
  }
}, 15000);
