let activeWikiHeaderLanguage = "en";

export function setActiveWikiHeaderLanguage(lang: string): void {
  activeWikiHeaderLanguage = lang || "en";
}

export function getActiveWikiHeaderLanguage(): string {
  return activeWikiHeaderLanguage;
}

/** Map non-EN wikitable header tokens to normalized English keys used by parsers. */
const APPS = new Set([
  "apps",
  "app",
  "appearances",
  "appearance",
  "played",
  "pld",
  "p",
  "partite",
  "presenze",
  "spiele",
  "einsätze",
  "partidos",
  "pj",
  "tot",
]);
const GOALS = new Set([
  "goals",
  "goal",
  "gls",
  "g",
  "reti",
  "gol",
  "tore",
  "but",
  "buts",
]);
const STARTS = new Set(["starts", "start", "sts", "titolare", "titolari", "inizi", "aufstellungen"]);
const SUBS = new Set(["sub", "subs", "substitute", "substitutes", "subbed", "sost", "sostituto", "eingewechselt"]);
const NAME = new Set(["name", "player", "nome", "giocatore", "spieler", "jugador", "joueur"]);
const POS = new Set(["pos", "position", "ruolo", "posizione", "posición", "poste"]);
const NAT = new Set(["nat", "nation", "nationality", "naz", "nazionalità", "nationalität", "nacionalidad", "nationalité"]);

const COMPETITION = new Map<string, string>([
  ["campionato", "league"],
  ["serie a", "serie a"],
  ["la liga", "la liga"],
  ["premier league", "premier league"],
  ["bundesliga", "bundesliga"],
  ["ligue 1", "ligue 1"],
  ["champions league", "champions league"],
  ["uefa cup", "uefa cup"],
  ["europa league", "europa league"],
  ["coppa italia", "coppa italia"],
  ["copa del rey", "copa del rey"],
  ["dfb-pokal", "dfb-pokal"],
  ["fa cup", "fa cup"],
  ["league cup", "league cup"],
  ["coppa uefa", "uefa cup"],
  ["totale", "total"],
  ["totali", "total"],
  ["totals", "total"],
  ["all competitions", "total"],
  ["tutte le competizioni", "total"],
]);

export function normalizeWikiHeaderLabel(raw: string, wikiLanguage = "en"): string {
  let t = raw
    .replace(/\[[\d]+\]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
  if (!t) return t;
  if (wikiLanguage !== "en") {
    for (const [foreign, en] of COMPETITION) {
      if (t.includes(foreign)) {
        t = t.replace(foreign, en);
      }
    }
    const tokens = t.split(/[\s/|]+/).filter(Boolean);
    const mapped = tokens.map((tok) => {
      if (APPS.has(tok)) return "apps";
      if (GOALS.has(tok)) return "goals";
      if (STARTS.has(tok)) return "starts";
      if (SUBS.has(tok)) return "sub";
      if (NAME.has(tok)) return "name";
      if (POS.has(tok)) return "pos";
      if (NAT.has(tok)) return "nat";
      return tok;
    });
    t = mapped.join(" ");
  }
  return t;
}