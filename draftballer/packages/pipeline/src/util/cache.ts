import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

export function cacheFile(cacheRoot: string, namespace: string, key: string): string {
  const hash = crypto.createHash("sha256").update(key).digest("hex").slice(0, 24);
  return path.join(cacheRoot, namespace, `${hash}.json`);
}

export function readCache<T>(filePath: string): T | undefined {
  if (!fs.existsSync(filePath)) return undefined;
  return JSON.parse(fs.readFileSync(filePath, "utf8")) as T;
}

export function writeCache(filePath: string, value: unknown): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(value), "utf8");
}