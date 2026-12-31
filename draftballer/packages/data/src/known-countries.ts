/**
 * Country / nationality labels we accept from Wikipedia squad tables and Wikidata backfill.
 * Includes UK constituent nations and common historical labels on enwiki.
 */
const KNOWN = new Set([
  "Afghanistan",
  "Albania",
  "Algeria",
  "Andorra",
  "Angola",
  "Argentina",
  "Armenia",
  "Australia",
  "Austria",
  "Azerbaijan",
  "Bahrain",
  "Bangladesh",
  "Barbados",
  "Belarus",
  "Belgium",
  "Benin",
  "Bermuda",
  "Bolivia",
  "Bosnia and Herzegovina",
  "Botswana",
  "Brazil",
  "Bulgaria",
  "Burkina Faso",
  "Burundi",
  "Cameroon",
  "Canada",
  "Cape Verde",
  "Chile",
  "China",
  "Colombia",
  "Costa Rica",
  "Croatia",
  "Cuba",
  "Curacao",
  "Cyprus",
  "Czech Republic",
  "Czechoslovakia",
  "Denmark",
  "Dominican Republic",
  "DR Congo",
  "Ecuador",
  "Eswatini",
  "Egypt",
  "El Salvador",
  "England",
  "Equatorial Guinea",
  "Estonia",
  "Ethiopia",
  "Faroe Islands",
  "Finland",
  "France",
  "Gabon",
  "Gambia",
  "Georgia",
  "Germany",
  "Ghana",
  "Greece",
  "Guatemala",
  "Guinea",
  "Guinea-Bissau",
  "Guyana",
  "Haiti",
  "Honduras",
  "Hungary",
  "Iceland",
  "India",
  "Indonesia",
  "Iran",
  "Iraq",
  "Ireland",
  "Israel",
  "Italy",
  "Ivory Coast",
  "Jamaica",
  "Japan",
  "Jordan",
  "Kazakhstan",
  "Kenya",
  "Kosovo",
  "Kuwait",
  "Latvia",
  "Lebanon",
  "Liberia",
  "Libya",
  "Liechtenstein",
  "Lithuania",
  "Luxembourg",
  "Malaysia",
  "Madagascar",
  "Mali",
  "Malta",
  "Martinique",
  "Mauritania",
  "Mexico",
  "Moldova",
  "Montenegro",
  "Morocco",
  "Mozambique",
  "Namibia",
  "Netherlands",
  "New Zealand",
  "Nicaragua",
  "Nigeria",
  "North Korea",
  "North Macedonia",
  "Northern Ireland",
  "Norway",
  "Oman",
  "Pakistan",
  "Palestine",
  "Panama",
  "Paraguay",
  "Peru",
  "Philippines",
  "Poland",
  "Portugal",
  "Qatar",
  "Romania",
  "Russia",
  "Rwanda",
  "San Marino",
  "Saint Lucia",
  "Saudi Arabia",
  "Scotland",
  "Senegal",
  "Serbia",
  "Sierra Leone",
  "Slovakia",
  "Slovenia",
  "South Africa",
  "South Korea",
  "Spain",
  "Sudan",
  "Sweden",
  "Switzerland",
  "Syria",
  "Tanzania",
  "Thailand",
  "Togo",
  "Trinidad and Tobago",
  "Tunisia",
  "Turkey",
  "Uganda",
  "Ukraine",
  "United Arab Emirates",
  "United States",
  "Uruguay",
  "Uzbekistan",
  "Venezuela",
  "Vietnam",
  "Wales",
  "West Germany",
  "East Germany",
  "Yugoslavia",
  "Zambia",
  "Zimbabwe",
  "Republic of Ireland",
  "Gibraltar",
  "Soviet Union",
  "Socialist Federal Republic of Yugoslavia",
  "Democratic Republic of the Congo",
]);

/** enwiki / FIFA / historical labels → canonical KNOWN entry */
const COUNTRY_ALIASES = new Map<string, string>([
  ["republic of ireland", "Republic of Ireland"],
  ["the gambia", "Gambia"],
  ["kingdom of denmark", "Denmark"],
  ["russian football union", "Russia"],
  ["brazilian football confederation", "Brazil"],
  ["ukrainian association of football", "Ukraine"],
  ["royal spanish football federation", "Spain"],
  ["argentine football association", "Argentina"],
  ["bra", "Brazil"],
  ["eng", "England"],
  ["frg", "West Germany"],
  ["urs", "Soviet Union"],
  ["ita", "Italy"],
  ["kor", "South Korea"],
  ["ger", "Germany"],
  ["esp", "Spain"],
  ["ned", "Netherlands"],
  ["tur", "Turkey"],
  ["usa", "United States"],
  ["czech-republ", "Czech Republic"],
  ["czech republic", "Czech Republic"],
  ["bulgaria", "Bulgaria"],
  ["croatia", "Croatia"],
  ["mexico", "Mexico"],
  ["united-states", "United States"],
  ["united-state", "United States"],
  ["south-korea", "South Korea"],
  ["saudi-arabia", "Saudi Arabia"],
  ["costa-rica", "Costa Rica"],
  ["gha", "Ghana"],
  ["uru", "Uruguay"],
  ["arg", "Argentina"],
  ["bel", "Belgium"],
  ["sui", "Switzerland"],
  ["aut", "Austria"],
  ["pol", "Poland"],
  ["por", "Portugal"],
  ["fra", "France"],
  ["sco", "Scotland"],
  ["wal", "Wales"],
  ["nir", "Northern Ireland"],
  ["kingdom of the netherlands", "Netherlands"],
]);

function lookupCanonical(label: string): string | undefined {
  const t = label.trim();
  if (KNOWN.has(t)) return t;
  const alias = COUNTRY_ALIASES.get(t.toLowerCase());
  if (alias && KNOWN.has(alias)) return alias;
  const slug = t.toLowerCase().replace(/-/g, " ");
  if (KNOWN.has(slug.replace(/\b\w/g, (c) => c.toUpperCase()))) {
    // title-case slug
    const titled = slug.replace(/\b\w/g, (c) => c.toUpperCase());
    if (KNOWN.has(titled)) return titled;
  }
  const titled = slug
    .split(" ")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
  if (KNOWN.has(titled)) return titled;
  return undefined;
}

export function canonicalCountryLabel(label: string | undefined | null): string | undefined {
  if (!label?.trim()) return undefined;
  return lookupCanonical(label);
}

export function isKnownCountryLabel(label: string | undefined | null): boolean {
  return canonicalCountryLabel(label) !== undefined;
}

const DISALLOWED_FOOTBALL_NATIONALITIES = new Set(["United Kingdom", "UK", "Great Britain"]);

export function isDisallowedFootballNationality(label: string): boolean {
  const t = label.trim().toLowerCase();
  return (
    DISALLOWED_FOOTBALL_NATIONALITIES.has(label.trim()) ||
    t === "united kingdom" ||
    t === "uk" ||
    t === "great britain"
  );
}

export function filterKnownCountries(labels: string[]): string[] {
  const out: string[] = [];
  for (const n of labels) {
    if (isDisallowedFootballNationality(n)) continue;
    const c = canonicalCountryLabel(n);
    if (c && !isDisallowedFootballNationality(c) && !out.includes(c)) out.push(c);
  }
  return out;
}