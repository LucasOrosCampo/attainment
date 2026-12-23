import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { composeApi } from "@attainment/hosts";
import { openDatabase } from "@attainment/infrastructure/sqlite";
import { documentDto, maxBytes, pageTexts } from "@attainment/contracts/documents";
import { categoryDto } from "@attainment/contracts/categories";
import { unitDto } from "@attainment/contracts/units";
import { localConfig } from "../hosts/local/config.ts";

const host = "127.0.0.1:3000";
const origin = "http://" + host;
// Original two-page test handout. Page one is native text, page two is an image.
const fixture = await readFile("test/fixtures/mixto.pdf");
const headers = { host, origin };

async function setup() {
  const directory = await mkdtemp(join(tmpdir(), "attainment-docs-"));
  let db = await openDatabase(directory);
  const api = () => composeApi(db, localConfig({}).identify);
  const root = origin + "/api/categories";
  async function create(url: string, data: unknown) {
    return (await api().request(url, {
      method: "POST", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify(data),
    })).json();
  }
  const category = categoryDto.parse(await create(root, { name: "Medicina" }));
  const base = root + "/" + category.id + "/units";
  const unit = unitDto.parse(await create(base, { title: "Anatomía" }));
  const other = unitDto.parse(await create(base, { title: "Arte" }));
  const path = base + "/" + unit.id + "/documents";
  const listFiles = () => readdir(join(directory, "documents"));
  return {
    api, get db() { return db; }, directory, path, listFiles, unit, other, category,
    async restart() { db.close(); db = await openDatabase(directory); },
    async close() { db.close(); await rm(directory, { recursive: true, force: true }); },
  };
}

function upload(body = fixture) {
  return { method: "POST", headers: { ...headers, "Content-Type": "application/pdf" }, body: new Uint8Array(body) };
}

test("a real mixed PDF keeps the original, OCR, reading position and owner across a restart", async ({ onTestFinished }) => {
  const { api, db, path, unit, other, listFiles, restart, close } = await setup();
  onTestFinished(close);
  const result = await api().request(path + "?name=Apuntes", upload());
  expect(result.status).toBe(201);
  const doc = documentDto.parse(await result.json());
  expect(doc).toMatchObject({ name: "Apuntes", pageCount: 2, ocrPages: 1, lastPage: 1 });
  const url = path + "/" + doc.id;
  const pages = pageTexts.parse(await (await api().request(url + "/text", { headers })).json());
  expect(pages[0]).toMatchObject({ source: "pdf", text: expect.stringContaining("vasos sanguíneos") });
  expect(pages[1]).toMatchObject({ source: "ocr", text: expect.stringMatching(/pulmones reciben oxígeno/i) });
  const stranger = composeApi(db, () => ({ provider: "local", subject: "stranger" }));
  for (const [client, target] of [[stranger, url], [api(), url.replace(unit.id, other.id)]] as const) {
    for (const suffix of ["/file", "/text"]) {
      expect((await client.request(target + suffix, { headers })).status).toBe(404);
    }
    expect((await client.request(target, { method: "DELETE", headers })).status).toBe(404);
  }
  expect((await stranger.request(url, {
    method: "PATCH", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify({ name: "Otra" }),
  })).status).toBe(404);
  expect((await stranger.request(path + "?name=Ajeno", upload())).status).toBe(404);
  const removeUnit = () => api().request(path.slice(0, -"/documents".length), { method: "DELETE", headers });
  expect((await removeUnit()).status).toBe(409);
  const patch = (data: unknown) => api().request(url, {
    method: "PATCH", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify(data),
  });
  for (const invalid of [{ lastPage: 3, readingRevision: 0 }, { lastPage: 0, readingRevision: 0 }, { lastPage: 2 },
    { name: "../pdf" }, { name: "ok", ownerId: "x" }]) {
    expect((await patch(invalid)).status).toBe(400);
  }
  const changes = await Promise.all([patch({ name: "Circulación" }), patch({ lastPage: 2, readingRevision: 0 })]);
  expect(changes.map(r => r.status)).toEqual([204, 204]);
  await restart();
  expect(await (await api().request(path, { headers })).json()).toEqual([{ ...doc, name: "Circulación", lastPage: 2, readingRevision: 1 }]);
  expect((await patch({ lastPage: 2, readingRevision: 1 })).status).toBe(204);
  const stale = await patch({ lastPage: 1, readingRevision: 1 });
  expect(stale.status).toBe(409);
  expect(await stale.json()).toEqual({ lastPage: 2, readingRevision: 2 });
  expect(await (await api().request(url + "/text", { headers })).json()).toEqual(pages);
  const download = await api().request(url + "/file", { headers });
  expect(download.headers.get("content-disposition")).toContain("Circulaci%C3%B3n.pdf");
  expect(download.headers.get("cache-control")).toBe("private, no-store");
  expect(Buffer.from(await download.arrayBuffer()).equals(fixture)).toBe(true);
  expect((await api().request(url, { method: "DELETE", headers })).status).toBe(204);
  expect(await listFiles()).toEqual([]);
  expect((await api().request(url + "/file", { headers })).status).toBe(404);
  expect((await removeUnit()).status).toBe(204);
}, 60000);

test("PDF upload validates the request and cleans up after errors and protects the unit during import", async ({ onTestFinished }) => {
  const { api, db, path, listFiles, close } = await setup();
  onTestFinished(close);
  const url = path + "?name=Test";
  expect((await api().request(url, { ...upload(), headers })).status).toBe(415);
  expect((await api().request(url, { ...upload(), headers: { ...upload().headers, origin: "https://other.test" } })).status).toBe(401);
  expect((await api().request(url, { ...upload(), headers: { ...upload().headers, "content-length": String(maxBytes + 1) } })).status).toBe(413);
  expect((await api().request(url, upload(Buffer.from("hello")))).status).toBe(422);
  expect((await api().request(url, upload(Buffer.from("%PDF-broken")))).status).toBe(422);
  expect(await listFiles()).toEqual([]);
  db.extractor.extract = async () => {
    const deleted = await api().request(path.slice(0, -"/documents".length), { method: "DELETE", headers });
    expect(deleted.status).toBe(409);
    return "failed";
  };
  expect((await api().request(url, upload())).status).toBe(422);
  expect(await listFiles()).toEqual([]);
}, 30000);

test("forced OCR reads even a page with native text and keeps the original unmodified", async ({ onTestFinished }) => {
  const { api, path, close } = await setup();
  onTestFinished(close);
  const response = await api().request(path + "?name=OCR&ocr=all", upload());
  expect(response.status).toBe(201);
  const doc = documentDto.parse(await response.json());
  expect(doc.ocrPages).toBe(2);
  const url = path + "/" + doc.id;
  const pages = pageTexts.parse(await (await api().request(url + "/text", { headers })).json());
  expect(pages[0].text).toMatch(/cardiovascular/i);
  const pdf = await api().request(url + "/file", { headers });
  expect(Buffer.from(await pdf.arrayBuffer()).equals(fixture)).toBe(true);
}, 60000);

test("a failed physical deletion remains visible, can be retried and is recovered at restart", async ({ onTestFinished }) => {
  const { api, db, path, restart, listFiles, close } = await setup();
  onTestFinished(close);
  db.extractor.extract = async () => [{ source: "pdf", text: "Text" }];
  async function create(name: string) {
    const response = await api().request(path + "?name=" + name, upload());
    expect(response.status).toBe(201);
    return documentDto.parse(await response.json());
  }
  const first = await create("First");
  const second = await create("Second");
  const remove = (id: string) => api().request(path + "/" + id, { method: "DELETE", headers });
  const originalRemove = db.pdfs.remove;
  db.pdfs.remove = async () => { throw Object.assign(new Error("Permission denied"), { code: "EACCES" }); };
  expect((await remove(first.id)).status).toBe(503);
  expect((await remove(second.id)).status).toBe(503);
  expect(await (await api().request(path, { headers })).json()).toEqual([
    { ...first, deletionPending: true }, { ...second, deletionPending: true },
  ]);
  expect((await api().request(path + "/" + first.id + "/file", { headers })).status).toBe(404);
  expect(await listFiles()).toHaveLength(2);
  db.pdfs.remove = originalRemove;
  expect((await remove(first.id)).status).toBe(204);
  await restart();
  expect(await (await api().request(path, { headers })).json()).toEqual([]);
  expect(await listFiles()).toEqual([]);
});

test("reconciliation removes expired reservations and legacy orphans while preserving active imports", async ({ onTestFinished }) => {
  const { db, unit, category, directory, restart, listFiles, close } = await setup();
  onTestFinished(close);
  const ownerId = await db.users.findId({ provider: "local", subject: "owner" });
  expect(ownerId).toBeDefined();
  const scope = { ownerId: ownerId!, unitId: unit.id, categoryId: category.id };
  async function reserve(expiresAt: number) {
    const id = crypto.randomUUID();
    await db.documents.reserve(scope, { id, expiresAt, name: "PDF", bytes: fixture.length, importKey: null, fingerprint: null });
    await db.pdfs.write(id, fixture);
    return id;
  }
  const active = await reserve(Date.now() + 60_000);
  await reserve(Date.now() - 1);
  const orphan = crypto.randomUUID();
  await db.pdfs.write(orphan, fixture);
  await writeFile(join(directory, "documents", "manual.pdf"), fixture);
  await restart();
  expect((await listFiles()).sort()).toEqual([active + ".pdf", "manual.pdf"].sort());
});

test("an import key survives a lost response and restart and prevents concurrent duplicate OCR", async ({ onTestFinished }) => {
  const instance = await setup();
  const { api, db, path, restart, listFiles, close } = instance;
  onTestFinished(close);
  let release!: () => void;
  let entered!: () => void;
  const running = new Promise<void>(resolve => { entered = resolve; });
  const wait = new Promise<void>(resolve => { release = resolve; });
  let extractions = 0;
  db.extractor.extract = async () => {
    extractions++;
    entered();
    await wait;
    return [{ source: "pdf", text: "Recognized" }];
  };
  const uploadWithKey = async (name = "Test", mode = "auto") => api().request(path + "?name=" + name + "&ocr=" + mode, {
    ...upload(), headers: { ...upload().headers, "Idempotency-Key": "same-attempt" },
  });
  const first = uploadWithKey();
  try {
    await Promise.race([running, first.then(() => { throw new Error("Import should reach extraction"); })]);
    const pending = await uploadWithKey();
    expect(pending.status).toBe(409);
    expect(await pending.json()).toEqual({ error: "importPending" });
    const conflict = await uploadWithKey("Test", "all");
    expect(conflict.status).toBe(409);
    expect(await conflict.json()).toEqual({ error: "keyConflict" });
  } finally {
    release();
  }
  expect((await first).status).toBe(201);
  expect(extractions).toBe(1);
  await restart();
  const list = await (await api().request(path, { headers })).json();
  const replay = await uploadWithKey();
  expect(replay.status).toBe(200);
  expect([await replay.json()]).toEqual(list);
  expect(await listFiles()).toHaveLength(1);
  const doc = documentDto.array().parse(list)[0];
  const remove = () => api().request(path + "/" + doc.id, { method: "DELETE", headers });
  const pdfs = instance.db.pdfs;
  const { remove: removeFile } = pdfs;
  pdfs.remove = async () => { throw new Error("Busy"); };
  expect((await remove()).status).toBe(503);
  expect((await uploadWithKey()).status).toBe(410);
  pdfs.remove = removeFile;
  await restart();
  instance.db.extractor.extract = async () => {
    throw new Error("A deleted import must not run extraction again");
  };
  const deleted = await uploadWithKey();
  expect(deleted.status).toBe(410);
  expect(await deleted.json()).toEqual({ error: "importDeleted" });
  expect((await uploadWithKey("Test", "all")).status).toBe(409);
  expect(await listFiles()).toEqual([]);
  expect(await (await api().request(path, { headers })).json()).toEqual([]);
  expect((await api().request(path.slice(0, -"/documents".length), { method: "DELETE", headers })).status).toBe(204);
});
