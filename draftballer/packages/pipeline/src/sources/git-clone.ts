import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

export function ensureGitClone(
  repoUrl: string,
  dest: string,
  depth = 1,
): void {
  if (fs.existsSync(path.join(dest, ".git"))) return;
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  execFileSync(
    "git",
    ["clone", "--depth", String(depth), repoUrl, dest],
    { stdio: "pipe" },
  );
}