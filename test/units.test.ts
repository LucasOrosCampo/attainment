import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { categoryDto } from "@attainment/contracts/categories";
import { unitCollection, unitDto } from "@attainment/contracts/units";
import { openDatabase } from "@attainment/infrastructure/sqlite";
import { composeApi } from "@attainment/hosts";
import { localConfig } from "../hosts/local/config.ts";

test("local units stay ordered across restarts and cannot move between categories", async ({ onTestFinished }) => {
  const directory = await mkdtemp(join(tmpdir(), "attainment-units-"));
  onTestFinished(() => rm(directory, { recursive: true, force: true }));
  let db = await openDatabase(directory);
  onTestFinished(() => db.close());
  let api = composeApi(db, localConfig({}).identify);
  const host = "127.0.0.1:3000";
  const origin = "http://" + host;
  async function send(status: number, method: string, path: string, data?: unknown, caller = origin) {
    const response = await api.request(origin + "/api/categories" + path, {
      method, headers: { host, origin: caller, "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    expect(response.status, method + " " + path).toBe(status);
    if (status !== 204) return response.json();
  }
  const parent = categoryDto.parse(await send(201, "POST", "", { name: "Medicina" }));
  const other = categoryDto.parse(await send(201, "POST", "", { name: "Arte" }));
  const path = "/" + parent.id + "/units";
  const read = async () => unitCollection.parse(await send(200, "GET", path));
  expect(await read()).toEqual({ category: parent, units: [] });
  await send(401, "POST", path, { title: "Test" }, "https://other.test");
  await send(404, "POST", "/" + crypto.randomUUID() + "/units", { title: "A" });
  for (const data of [{ title: " " }, { title: "a".repeat(151) }, { title: "A", description: "x".repeat(2001) },
    { title: "A", categoryId: other.id }, { title: "A", ownerId: "other" }, { title: "A", position: 1 }]) {
    await send(400, "POST", path, data);
  }
  const a = unitDto.parse(await send(201, "POST", path, { title: " A " }));
  const b = unitDto.parse(await send(201, "POST", path, { title: "B" }));
  expect(a).toMatchObject({ title: "A", description: "" });
  await send(409, "DELETE", "/" + parent.id);
  await send(404, "PUT", "/" + other.id + "/units/" + a.id, { title: "C", revision: 0 });
  await send(404, "DELETE", "/" + other.id + "/units/" + a.id);
  const order = path + "/order";
  const expectedIds = [a.id, b.id];
  const reverse = { expectedIds, ids: [b.id, a.id] };
  await send(400, "PUT", order, { ids: reverse.ids });
  await send(400, "PUT", order, { ...reverse, position: 0 });
  await send(400, "PUT", order, { expectedIds, ids: [a.id, a.id] });
  await send(400, "PUT", order, { expectedIds, ids: [a.id] });
  await send(400, "PUT", order, { expectedIds, ids: [b.id, crypto.randomUUID()] });
  await send(409, "PUT", order, { expectedIds: [a.id], ids: [a.id] });
  const foreign = [b.id, crypto.randomUUID()];
  await send(409, "PUT", order, { expectedIds: foreign, ids: foreign });
  expect((await read()).units).toEqual([a, b]);
  expect(await send(200, "PUT", order, reverse)).toEqual([b, a]);
  await send(409, "PUT", order, { expectedIds, ids: expectedIds });
  const edited = { id: b.id, title: "Anatomía", description: "Corazón", revision: 1 };
  expect(await send(200, "PUT", path + "/" + b.id, { title: " Anatomía ", description: " Corazón ", revision: 0 })).toEqual(edited);
  db.close();
  db = await openDatabase(directory);
  api = composeApi(db, localConfig({}).identify);
  expect((await read()).units).toEqual([edited, a]);
  await send(204, "DELETE", path + "/" + b.id);
  await send(404, "DELETE", path + "/" + b.id);
  const c = unitDto.parse(await send(201, "POST", path, { title: "C" }));
  expect((await read()).units).toEqual([a, c]);
  await send(409, "PUT", order, reverse);
  const rename = { title: "Renamed", description: "New", revision: 0 };
  const renamed = await send(200, "PUT", path + "/" + a.id, rename);
  const afterGap = { expectedIds: [a.id, c.id], ids: [c.id, a.id] };
  expect(await send(200, "PUT", order, afterGap)).toEqual([c, renamed]);
  await send(204, "DELETE", path + "/" + a.id);
  await send(204, "DELETE", path + "/" + c.id);
  await send(204, "DELETE", "/" + parent.id);
  await send(404, "GET", path);
});
