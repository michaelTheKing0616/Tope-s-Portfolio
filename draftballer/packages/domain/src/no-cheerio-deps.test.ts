import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const domainRoot = path.dirname(fileURLToPath(import.meta.url));
const eraRoot = path.resolve(domainRoot, "../../era/src");
const forbidden = [/cheerio/, /@draftballer\/pipeline/, /wikipedia\.ts/];

function sourcesIn(dir: string): string[] {
  const out: string[] = [];
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name.endsWith(".test.ts")) continue;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...sourcesIn(full));
    else if (ent.name.endsWith(".ts")) out.push(full);
  }
  return out;
}

describe("runtime package boundaries (offline Wikipedia parsing stays in pipeline)", () => {
  for (const [label, dir] of [
    ["@draftballer/domain", domainRoot],
    ["@draftballer/era", eraRoot],
  ] as const) {
    it(`${label} sources do not import cheerio or pipeline`, () => {
      for (const file of sourcesIn(dir)) {
        const text = fs.readFileSync(file, "utf8");
        for (const re of forbidden) {
          expect(text, `${path.basename(file)} must not match ${re}`).not.toMatch(re);
        }
      }
    });
  }
});