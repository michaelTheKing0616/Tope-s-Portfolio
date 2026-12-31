import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

export function ensureGitClone(
  repoUrl: string,
  dest: string,
  options?: { depth?: number; commitSha?: string },
): void {
  const depth = options?.depth ?? 1;
  const commitSha = options?.commitSha;
  if (!fs.existsSync(path.join(dest, ".git"))) {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    const cloneArgs = ["clone"];
    if (commitSha) {
      cloneArgs.push("--depth", "1", repoUrl, dest);
    } else {
      cloneArgs.push("--depth", String(depth), repoUrl, dest);
    }
    execFileSync("git", cloneArgs, { stdio: "pipe" });
  }
  if (commitSha) {
    try {
      const current = execFileSync("git", ["rev-parse", "HEAD"], {
        cwd: dest,
        encoding: "utf8",
      }).trim();
      if (current === commitSha) return;
    } catch {
      /* first checkout */
    }
    execFileSync("git", ["fetch", "origin", commitSha, "--depth", "1"], {
      cwd: dest,
      stdio: "pipe",
    });
    execFileSync("git", ["checkout", "--detach", commitSha], { cwd: dest, stdio: "pipe" });
  }
}