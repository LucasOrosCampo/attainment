import { fileURLToPath } from "node:url";
import { start } from "@attainment/node";
import { localConfig } from "./config.ts";

const { hostname, port, directory, identify } = localConfig(process.env);
const webRoot = fileURLToPath(new URL("../../web/dist/", import.meta.url));
await start(hostname, port, directory, identify, webRoot);
