const LATIN_FOLD_MAP: Record<string, string> = {
  ß: "ss",
  œ: "oe",
  æ: "ae",
  ø: "o",
  đ: "d",
  ł: "l",
  þ: "th",
};

/** Fold accents for loose name/title matching (e.g. Hamšík ↔ Hamsik, Sławomir ↔ Slawomir). */
export function accentFold(s: string): string {
  let t = s.normalize("NFD").replace(/\p{M}/gu, "");
  for (const [char, repl] of Object.entries(LATIN_FOLD_MAP)) {
    if (t.includes(char)) t = t.split(char).join(repl);
  }
  return t.toLowerCase().trim();
}

export function namesMatchLoose(a: string, b: string): boolean {
  return accentFold(a) === accentFold(b);
}