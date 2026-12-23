import { spawn } from "node:child_process";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { KeyStore } from "./index.ts";

function dpapi(operation: "Protect" | "Unprotect", input: string): Promise<string> {
  const powershell = join(process.env.SystemRoot ?? "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
  const script = [
    '$ErrorActionPreference = "Stop"',
    "Add-Type -AssemblyName System.Security",
    "$data = [Convert]::FromBase64String([Console]::In.ReadToEnd())",
    "$scope = [Security.Cryptography.DataProtectionScope]::CurrentUser",
    "[Console]::Write([Convert]::ToBase64String([Security.Cryptography.ProtectedData]::" + operation + "($data, $null, $scope)))",
  ].join("; ");
  return new Promise((resolve, reject) => {
    const child = spawn(powershell, ["-NoLogo", "-NoProfile", "-NonInteractive", "-Command", script], {
      windowsHide: true, stdio: ["pipe", "pipe", "ignore"], timeout: 15_000,
    });
    let encoded = "";
    child.stdout.setEncoding("utf8").on("data", (chunk: string) => {
      encoded += chunk;
      if (encoded.length > 16_384) child.kill();
    });
    const fail = () => reject(new Error("Windows credential operation failed"));
    child.once("error", fail);
    child.stdin.once("error", fail);
    child.once("close", code => {
      if (code === 0 && /^[\w+/]+={0,2}$/.test(encoded)) resolve(encoded);
      else fail();
    });
    child.stdin.end(input);
  });
}

export function windowsKeyStore(directory: string): KeyStore {
  const path = join(directory, "openai-key.dpapi");
  return {
    async read() {
      const encrypted = await readFile(path, "utf8").catch((error: NodeJS.ErrnoException) => {
        if (error.code === "ENOENT") return null;
        throw error;
      });
      if (encrypted === null) return null;
      const key = Buffer.from(await dpapi("Unprotect", encrypted), "base64").toString("utf8");
      if (!/^sk-[\w-]{8,500}$/.test(key)) throw new Error("Invalid saved credential");
      return key;
    },
    async write(key) {
      const encrypted = await dpapi("Protect", Buffer.from(key, "utf8").toString("base64"));
      await mkdir(directory, { recursive: true, mode: 0o700 });
      const temporary = join(directory, crypto.randomUUID() + ".dpapi");
      try {
        await writeFile(temporary, encrypted, { flag: "wx", mode: 0o600 });
        await rename(temporary, path);
      } finally {
        await rm(temporary, { force: true });
      }
    },
    async remove() { await rm(path, { force: true }); },
  };
}
