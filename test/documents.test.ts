import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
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
    api, db, path, listFiles, unit, other,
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
  for (const invalid of [{ lastPage: 3 }, { lastPage: 0 }, { name: "../pdf" }, { name: "ok", ownerId: "x" }]) {
    expect((await patch(invalid)).status).toBe(400);
  }
  const changes = await Promise.all([patch({ name: "Circulación" }), patch({ lastPage: 2 })]);
  expect(changes.map(r => r.status)).toEqual([204, 204]);
  await restart();
  expect(await (await api().request(path, { headers })).json()).toEqual([{ ...doc, name: "Circulación", lastPage: 2 }]);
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

test("PDF upload validates the request and cleans up after errors or concurrent unit deletion", async ({ onTestFinished }) => {
  const { api, db, path, listFiles, close } = await setup();
  onTestFinished(close);
  const url = path + "?name=Test";
  expect((await api().request(url, { ...upload(), headers })).status).toBe(415);
  expect((await api().request(url, { ...upload(), headers: { ...upload().headers, origin: "https://other.test" } })).status).toBe(401);
  expect((await api().request(url, { ...upload(), headers: { ...upload().headers, "content-length": String(maxBytes + 1) } })).status).toBe(413);
  expect((await api().request(url, upload(Buffer.from("hello")))).status).toBe(422);
  expect((await api().request(url, upload(Buffer.from("%PDF-broken")))).status).toBe(422);
  expect(await listFiles()).toEqual([]);
  db.pdfs.extract = async () => {
    const deleted = await api().request(path.slice(0, -"/documents".length), { method: "DELETE", headers });
    expect(deleted.status).toBe(204);
    return [{ source: "pdf", text: "A" }];
  };
  expect((await api().request(url, upload())).status).toBe(404);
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
