import { canonicalCountryLabel, filterKnownCountries } from "@draftballer/data";

const UK_CONSTITUENTS = new Set(["England", "Scotland", "Wales", "Northern Ireland"]);

const NATIONAL_TEAM_HINTS: Array<{ pattern: RegExp; country: string }> = [
  { pattern: /\bengland\b/i, country: "England" },
  { pattern: /\bscotland\b/i, country: "Scotland" },
  { pattern: /\bwales\b/i, country: "Wales" },
  { pattern: /\bnorthern ireland\b/i, country: "Northern Ireland" },
];

export type UkNationalityHints = {
  sportCountries: string[];
  nationalTeamLabels: string[];
  birthCountryLabels: string[];
  /** Populated from P19 place labels (e.g. London → England for football). */
  birthPlaceLabels: string[];
};

/** Major UK cities treated as England when Wikidata only states P27 = United Kingdom. */
const ENGLAND_BIRTH_CITY =
  /\b(london|manchester|liverpool|birmingham|leeds|sheffield|bristol|newcastle(?:\s+upon\s+tyne)?|nottingham|leicester|southampton|portsmouth|plymouth|derby|stoke(?:-on-trent)?|wolverhampton|coventry|brighton|bournemouth|reading|ipswich|norwich|blackpool|bolton|preston|burnley|middlesbrough|sunderland|hull|bradford|barnsley|rotherham|doncaster|wigan|oldham|salford|stockport|chester|carlisle|blackburn|exeter|swindon|peterborough|luton|watford|colchester|grimsby|scunthorpe|oxford|cambridge|cheltenham|stevenage|lincoln|northampton|milton\s+keynes|slough|woking|aldershot|basingstoke|gillingham|yeovil|taunton|harrogate|fleetwood|morecambe|accrington|barrow|mansfield|crewe|chesterfield|walsall|burton(?:\s+upon\s+trent)?|hereford|shrewsbury|telford)\b/i;

const SCOTLAND_BIRTH_CITY =
  /\b(glasgow|edinburgh|aberdeen|dundee|inverness|paisley|perth|stirling|falkirk|motherwell|hamilton|kilmarnock|ayr|dumfries|greenock|livingston)\b/i;

const WALES_BIRTH_CITY =
  /\b(cardiff|swansea|newport|bangor|aberystwyth|llanelli|rhyl|wrexham)\b/i;

const NORTHERN_IRELAND_BIRTH_CITY =
  /\b(belfast|derry|londonderry|lisburn|newry|coleraine|magherafelt)\b/i;

const CANADA_BIRTH_CITY = /\b(mississauga|toronto|vancouver|montreal|calgary|ottawa|edmonton|winnipeg)\b/i;

const POLAND_BIRTH_CITY = /\b(warsaw|gdynia|gdansk|krakow|wrocław|wroclaw|poznan|lodz)\b/i;

function constituentFromLabel(label: string): string | undefined {
  const c = canonicalCountryLabel(label);
  if (c && UK_CONSTITUENTS.has(c)) return c;
  for (const { pattern, country } of NATIONAL_TEAM_HINTS) {
    if (pattern.test(label)) return country;
  }
  return undefined;
}

/** Resolve UK labels to a single constituent football nationality using P1532-style hints. */
export function resolveUkFootballNationality(hints: UkNationalityHints): string[] {
  const fromSport = hints.sportCountries
    .map((l) => constituentFromLabel(l))
    .filter((c): c is string => Boolean(c));
  if (fromSport.length) return filterKnownCountries(fromSport);

  for (const label of hints.nationalTeamLabels) {
    const c = constituentFromLabel(label);
    if (c) return [c];
  }
  for (const label of hints.birthCountryLabels) {
    const c = constituentFromLabel(label);
    if (c) return [c];
  }
  for (const label of hints.birthPlaceLabels ?? []) {
    if (CANADA_BIRTH_CITY.test(label)) return ["Canada"];
    if (POLAND_BIRTH_CITY.test(label)) return ["Poland"];
    if (SCOTLAND_BIRTH_CITY.test(label)) return ["Scotland"];
    if (WALES_BIRTH_CITY.test(label)) return ["Wales"];
    if (NORTHERN_IRELAND_BIRTH_CITY.test(label)) return ["Northern Ireland"];
    if (ENGLAND_BIRTH_CITY.test(label)) return ["England"];
    const c = constituentFromLabel(label);
    if (c) return [c];
  }
  const ukBirthCountry = hints.birthCountryLabels.some((l) =>
    /^(united kingdom|uk|great britain)$/i.test(l.trim()),
  );
  if (ukBirthCountry && (hints.birthPlaceLabels?.length ?? 0) > 0) {
    return ["England"];
  }
  return [];
}

export function containsDisallowedUk(labels: string[]): boolean {
  return labels.some(
    (n) =>
      /^united kingdom$/i.test(n.trim()) ||
      /^uk$/i.test(n.trim()) ||
      /^great britain$/i.test(n.trim()),
  );
}