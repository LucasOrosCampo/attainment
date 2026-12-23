import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { pathToFileURL } from "node:url";

const packageDir = resolve(process.argv[2]);
const runtime = process.platform === "win32" ? join(packageDir, "node.exe") : process.execPath;
const data = await mkdtemp(join(tmpdir(), "Attainment smoke - anatomía "));
const origin = "http://127.0.0.1:9317";
const key = "sk-attainment-test-api";
let server;
let stopped;
let logs = "";
async function boot() {
  const env = { ...process.env, PORT: "9317", DATA_DIR: data, OLLAMA_MODELS: "", OPENAI_API_KEY: "", OPENAI_MODELS: "" };
  const fixture = pathToFileURL(join(import.meta.dirname, "openai-fixture.mjs")).href;
  server = spawn(runtime, ["--import", fixture, join(packageDir, "hosts/local/index.js")], {
    cwd: packageDir, env, stdio: ["ignore", "pipe", "pipe"],
  });
  stopped = once(server, "close");
  for (const stream of [server.stdout, server.stderr]) stream.on("data", chunk => { logs = (logs + chunk).slice(-6000); });
  for (let attempt = 0; attempt < 120; attempt++) {
    if (server.exitCode !== null) throw new Error("Runtime exited during startup");
    try {
      if ((await fetch(origin + "/api/local/openai")).ok) return;
    } catch { /* Wait for the loopback listener. */ }
    await delay(250);
  }
  throw new Error("Server did not start");
}

async function stop() {
  if (!server) return;
  if (server.exitCode === null && server.signalCode === null) server.kill();
  await stopped;
  server = undefined;
}

async function request(path, status, method = "GET", data, headers = {}) {
  const response = await fetch(origin + path, { method, headers: { ...(data && { "content-type": "application/json" }), ...headers },
    body: data === undefined || data instanceof Uint8Array ? data : JSON.stringify(data), signal: AbortSignal.timeout(90_000) });
  const body = await response.text();
  assert.equal(response.status, status, path + " " + body.slice(0, 100));
  if (body && response.headers.get("content-type")?.includes("application/json")) return JSON.parse(body);
  return body;
}

try {
  await boot();
  const home = await request("/", 200);
  const script = home.match(/src="(\/assets\/[^"]+\.js)"/)?.[1];
  assert.ok(script);
  assert.ok((await request(script, 200)).length > 10000);
  assert.deepEqual(await request("/api/ai", 200), []);
  await request("/api/local/openai", 401, "PUT", { key }, { Origin: "https://other.invalid" });
  const configured = await request("/api/local/openai", 200, "PUT", { key });
  assert.equal(configured.configured, true);
  assert.ok(!JSON.stringify(configured).includes(key));
  const models = await request("/api/ai", 200);
  assert.deepEqual(models, [{ provider: "openai", model: "gpt-4o-mini" }]);
  const category = await request("/api/categories", 201, "POST", { name: "Medicina" });
  const units = "/api/categories/" + category.id + "/units";
  const unit = await request(units, 201, "POST", { title: "Anatomía" });
  const unitUrl = units + "/" + unit.id;
  const bytes = await readFile(join(packageDir, "PDF de prueba.pdf"));
  const doc = await request(unitUrl + "/documents?name=Apuntes", 201, "POST", bytes, { "content-type": "application/pdf" });
  assert.equal(doc.pageCount, 2);
  assert.equal(doc.ocrPages, 1);
  const pdfUrl = unitUrl + "/documents/" + doc.id;
  await request(pdfUrl, 204, "PATCH", { lastPage: 2, readingRevision: doc.readingRevision });
  assert.deepEqual(await request(pdfUrl, 409, "PATCH", { lastPage: 1, readingRevision: doc.readingRevision }),
    { lastPage: 2, readingRevision: doc.readingRevision + 1 });
  const extracted = await request(pdfUrl + "/text", 200);
  assert.equal(extracted[1].source, "ocr");
  const input = { ...models[0], consent: true, documentId: doc.id, first: 1, last: 1, count: 1 };
  await request(unitUrl + "/cards/preview", 422, "POST", { ...input, consent: false });
  const [draft] = await request(unitUrl + "/cards/preview", 200, "POST", input);
  const card = { ...draft, id: crypto.randomUUID() };
  await request(unitUrl + "/cards", 201, "POST", { documentId: doc.id, cards: [card] });
  await request(unitUrl + "/cards/" + card.id, 200, "POST", { action: "grade", version: 0, grade: 4 });
  const exam = await request(unitUrl + "/exams", 201, "POST", { id: crypto.randomUUID(), selection: input });
  assert.ok(!("correct" in exam.items[0]));
  const attempt = { id: crypto.randomUUID(), answers: [1] };
  const path = unitUrl + "/exams/" + exam.id + "/attempts";
  const result = await request(path, 201, "POST", attempt);
  assert.equal(result.score, 1);
  await stop();
  await boot();
  const restarted = await request("/api/local/openai", 200);
  assert.equal(restarted.configured, process.platform === "win32");
  if (process.platform === "win32") {
    const encrypted = await readFile(join(data, "openai-key.dpapi"), "utf8");
    assert.ok(!encrypted.includes(key));
    assert.deepEqual(await request(unitUrl + "/cards/preview", 200, "POST", input), [draft]);
  }
  assert.equal((await request(unitUrl + "/documents", 200))[0].lastPage, 2);
  assert.equal((await request(unitUrl + "/cards", 200))[0].reviews, 1);
  assert.deepEqual(await request(path + "/" + attempt.id, 200), result);
  await request("/api/local/openai", 200, "DELETE");
  assert.deepEqual(await request("/api/ai", 200), []);
  console.log("Package smoke passed: assets, key setup, PDF/OCR, cards, FSRS, QCM, restart and persistence.");
} catch (error) {
  console.error(logs);
  throw error;
} finally {
  await stop();
  await rm(data, { force: true, recursive: true });
}
