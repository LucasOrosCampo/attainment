import { homedir } from "node:os";
import { join } from "node:path";
import { portSchema } from "@attainment/node";
import { localIdentity } from "@attainment/infrastructure/local";

export function localConfig(env: NodeJS.ProcessEnv) {
  const hostname = "127.0.0.1";
  const port = portSchema.parse(env.PORT);
  const directory = env.DATA_DIR || join(homedir(), ".attainment-web");
  const identify = localIdentity(new URL(`http://${hostname}:${port}`));
  return { hostname, port, directory, identify };
}
