import { start } from "@attainment/node";
import { localConfig } from "./config.ts";

const { hostname, port, directory, identify } = localConfig(process.env);
await start(hostname, port, directory, identify);
