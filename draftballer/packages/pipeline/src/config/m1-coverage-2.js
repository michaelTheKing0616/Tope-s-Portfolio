import fs from "node:fs";
import path from "node:path";
import { draftballerRoot } from "./paths.js";
export function m1Coverage2ConfigPath(root = draftballerRoot()) {
    return path.join(root, "data/curated/m1-coverage-2.json");
}
export function loadM1Coverage2Config(root = draftballerRoot()) {
    const p = m1Coverage2ConfigPath(root);
    if (!fs.existsSync(p))
        return null;
    return JSON.parse(fs.readFileSync(p, "utf8"));
}
//# sourceMappingURL=m1-coverage-2.js.map