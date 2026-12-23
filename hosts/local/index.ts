import { localAi } from "@attainment/infrastructure/local-ai";
import { windowsKeyStore } from "@attainment/infrastructure/windows-key";
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { start } from "@attainment/node";
import { localConfig } from "./config.ts";

const { hostname, port, directory, identify } = localConfig(process.env);
const webRoot = fileURLToPath(new URL("../../web/dist/", import.meta.url));
const settings = await localAi(process.env, process.platform === "win32" ? windowsKeyStore(directory) : undefined);
const server = await start(hostname, port, directory, identify, webRoot, settings);
const url = `http://${hostname}:${port}`;
server.on("error", (error: NodeJS.ErrnoException) => {
  console.error(error.code === "EADDRINUSE"
    ? `El puerto ${port} está ocupado. Si Attainment ya está abierto, vuelve a su pestaña. Si no, cierra la aplicación que usa ese puerto.`
    : "No se pudo iniciar Attainment.");
  process.exitCode = 1;
});
if (process.platform === "win32" && process.argv.includes("--open")) {
  function openBrowser() {
    const explorer = (process.env.SystemRoot ?? "C:\\Windows") + "\\explorer.exe";
    execFile(explorer, [url], { windowsHide: true }, () => {});
  }
  if (server.listening) openBrowser();
  else server.once("listening", openBrowser);
}
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    server.close();
    if ("closeAllConnections" in server) server.closeAllConnections();
  });
}
