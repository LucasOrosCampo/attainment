import { homedir } from "node:os";
import { join } from "node:path";
import { port, start } from "./node.ts";

const hostname = "127.0.0.1";
const origin = new URL(`http://${hostname}:${port}`);
const directory = process.env.DATA_DIR || join(homedir(), ".attainment-web");

await start(hostname, directory, request => {
  const caller = request.headers.get("origin");
  if (request.headers.get("host") !== origin.host || (caller && caller !== origin.origin)) return null;
  return { provider: "local", subject: "owner" };
});
