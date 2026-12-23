import { execFileSync } from "node:child_process";
import { cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { resolve, join, relative } from "node:path";
import { parseArgs } from "node:util";

const { values } = parseArgs({ options: {
  node: { type: "string" }, license: { type: "string" }, nsis: { type: "string" }, payload: { type: "boolean" },
  version: { type: "string", default: "0.1.0" },
} });
if (!/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(values.version)) {
  throw new Error("Provide an installer version in major.minor.patch format.");
}
if (!values.payload && (!values.node || !values.license)) {
  throw new Error("Provide --node and --license from the official Node.js Windows x64 distribution.");
}
const npm = process.env.npm_execpath;
if (!npm) throw new Error("Run npm run package:windows.");
const root = resolve(import.meta.dirname, "../..");
const output = join(root, "dist", "windows");
const local = !!values.payload;
await mkdir(output, { recursive: true });
const staging = await mkdtemp(join(output, "build-"));
const source = join(staging, "Attainment");
const compiled = join(staging, "compiled");
await mkdir(source);
const lock = JSON.parse(await readFile(join(root, "package-lock.json"), "utf8"));
for (const path of Object.keys(lock.packages).filter(path => !path.includes("node_modules"))) {
  await mkdir(join(source, path), { recursive: true });
  await cp(join(root, path, "package.json"), join(source, path, "package.json"));
}
await cp(join(root, "package-lock.json"), join(source, "package-lock.json"));

function run(command, args, cwd = root) {
  execFileSync(command, args, { cwd, stdio: "inherit" });
}

run(process.execPath, [npm, "ci", "--workspace", "@attainment/local", "--omit=dev", "--ignore-scripts",
  "--no-audit", "--no-fund", ...(local ? [] : ["--os=win32", "--cpu=x64"])], source);
run(process.execPath, [join(root, "node_modules", "typescript", "bin", "tsc"), "--project",
  join(import.meta.dirname, "tsconfig.json"), "--outDir", compiled]);

// Materialize compiled workspaces without symlinks or TypeScript under node_modules.
const namespace = join(source, "node_modules", "@attainment");
await rm(namespace, { recursive: true, force: true });
await mkdir(namespace, { recursive: true });
for (const workspace of ["api", "contracts", "core", "infrastructure", "hosts", "hosts/node"]) {
  const pkg = JSON.parse(await readFile(join(root, workspace, "package.json"), "utf8"));
  const target = join(source, "node_modules", pkg.name);
  await mkdir(target, { recursive: true });
  if (workspace === "hosts") {
    await cp(join(compiled, workspace, "compose.js"), join(target, "compose.js"));
  } else {
    await cp(join(compiled, workspace), target, { recursive: true });
  }
  await writeFile(join(target, "package.json"), JSON.stringify(pkg, (_key, value) =>
    typeof value === "string" && value.startsWith("./") && value.endsWith(".ts")
      ? value.slice(0, -3) + ".js" : value, 2));
}
await cp(join(root, "infrastructure", "persistence", "migrations"),
  join(namespace, "infrastructure", "persistence", "migrations"), { recursive: true });
await cp(join(compiled, "hosts", "local"), join(source, "hosts", "local"), { recursive: true });
await cp(join(root, "web", "dist"), join(source, "web", "dist"), { recursive: true });
await cp(join(root, "test", "fixtures", "mixto.pdf"), join(source, "PDF de prueba.pdf"));
await cp(join(import.meta.dirname, "PRUEBA.md"), join(source, "Guía de prueba.md"));
await cp(join(import.meta.dirname, "Attainment.ico"), join(source, "Attainment.ico"));
await cp(join(import.meta.dirname, "Attainment.cmd"), join(source, "Attainment.cmd"));
for (const artifact of ["package-lock.json", "node_modules/.package-lock.json", "node_modules/.bin"]) {
  await rm(join(source, artifact), { recursive: true, force: true });
}
const modules = await readdir(join(source, "node_modules", "@libsql"));
const canvas = await readdir(join(source, "node_modules", "@napi-rs"));
if (!local && (!modules.includes("win32-x64-msvc") || !canvas.includes("canvas-win32-x64-msvc"))) {
  throw new Error("Missing Windows SQLite or canvas runtime.");
}
console.log("Payload:", relative(root, source));
if (!local) {
  await cp(resolve(values.node), join(source, "node.exe"));
  await cp(resolve(values.license), join(source, "Node-LICENSE.txt"));
  const outputFile = join(output, "Attainment-" + values.version + "-windows-x64.exe");
  const prefix = process.platform === "win32" ? "/D" : "-D";
  run(values.nsis ?? "makensis", [
    prefix + "SOURCE=" + source, prefix + "OUTPUT=" + outputFile, prefix + "VERSION=" + values.version,
    join(import.meta.dirname, "installer.nsi"),
  ]);
  console.log("Installer:", relative(root, outputFile));
}
