/** Ensures authored reasons mention both players (surname or known alias). */

export const REASON_KNOWN_ALIASES: Record<string, string[]> = {
  "p-lionel-messi": ["Messi"],
  "p-cristiano-ronaldo": ["Ronaldo", "Cristiano"],
  "p-neymar": ["Neymar"],
  "p-kylian-mbappe": ["Mbappé", "Mbappe"],
  "p-zinedine-zidane": ["Zidane"],
  "p-thierry-henry": ["Henry"],
  "p-eden-hazard": ["Hazard"],
  "p-ngolo-kante": ["Kanté", "Kante"],
  "p-n-golo-kante": ["Kanté", "Kante"],
  "p-kevin-de-bruyne": ["De Bruyne", "Bruyne"],
  "p-mohamed-salah": ["Salah"],
  "p-harry-kane": ["Kane"],
  "p-robert-lewandowski": ["Lewandowski"],
  "p-manuel-neuer": ["Neuer"],
  "p-jan-oblak": ["Oblak"],
  "p-raheem-sterling": ["Sterling"],
  "p-xavi-footballer-born-1980": ["Xavi"],
  "p-cesc-fabregas": ["Fàbregas", "Fabregas", "Cesc"],
  "p-david-de-gea": ["De Gea"],
  "p-edwin-van-der-sar": ["Van der Sar"],
  "p-peter-schmeichel": ["Schmeichel"],
  "p-kasper-schmeichel": ["Schmeichel"],
  "p-sergio-ramos": ["Ramos"],
  "p-gerard-pique": ["Piqué", "Pique"],
  "p-andres-iniesta": ["Iniesta"],
  "p-ivan-rakitic": ["Rakitić", "Rakitic"],
  "p-luka-modric": ["Modrić", "Modric"],
  "p-toni-kroos": ["Kroos"],
  "p-gareth-bale": ["Bale"],
  "p-luis-suarez-uruguayan-footballer": ["Suárez", "Suarez"],
  "p-karim-benzema": ["Benzema"],
  "p-antoine-griezmann": ["Griezmann"],
  "p-paulo-dybala": ["Dybala"],
  "p-james-rodriguez": ["Rodríguez", "Rodriguez"],
  "p-mesut-ozil": ["Özil", "Ozil"],
  "p-david-silva": ["Silva"],
  "p-sergio-aguero": ["Agüero", "Aguero"],
  "p-virgil-van-dijk": ["Van Dijk"],
  "p-sadio-mane": ["Mané", "Mane"],
  "p-kalidou-koulibaly": ["Koulibaly"],
  "p-giorgio-chiellini": ["Chiellini"],
  "p-leonardo-bonucci": ["Bonucci"],
  "p-raphael-varane": ["Varane"],
  "p-diego-godin": ["Godín", "Godin"],
  "p-miranda-footballer-born-1984": ["Miranda"],
  "p-stefan-de-vrij": ["De Vrij"],
  "p-jordi-alba": ["Alba"],
  "p-dani-alves": ["Alves"],
  "p-marcelo-footballer-born-1988": ["Marcelo"],
  "p-dani-carvajal": ["Carvajal"],
  "p-ashley-cole": ["Cole"],
  "p-john-terry": ["Terry"],
  "p-sergio-busquets": ["Busquets"],
  "p-claudio-bravo": ["Bravo"],
  "p-alisson-becker": ["Alisson"],
  "p-ederson-footballer-born-1993": ["Ederson"],
  "p-thibaut-courtois": ["Courtois"],
  "p-petr-cech": ["Čech", "Cech"],
  "p-wojciech-szczesny": ["Szczęsny", "Szczesny"],
  "p-samir-handanovic": ["Handanović", "Handanovic"],
  "p-iker-casillas": ["Casillas"],
  "p-david-beckham": ["Beckham"],
  "p-ryan-giggs": ["Giggs"],
  "p-patrick-vieira": ["Vieira"],
  "p-frank-lampard": ["Lampard"],
  "p-steven-gerrard": ["Gerrard"],
  "p-didier-drogba": ["Drogba"],
  "p-fernando-torres": ["Torres"],
  "p-robin-van-persie": ["Van Persie"],
  "p-wayne-rooney": ["Rooney"],
  "p-zlatan-ibrahimovic": ["Ibrahimović", "Ibrahimovic"],
  "p-gonzalo-higuain": ["Higuaín", "Higuain"],
  "p-allan-footballer-born-1991": ["Allan"],
  "p-david-james-footballer-born-1970": ["David James"],
  "p-paul-robinson-footballer-born-1979": ["Robinson"],
  "p-pepe-footballer-born-1983": ["Pepe"],
  "p-koke-footballer-born-1992": ["Koke"],
  "p-juanfran-footballer-born-1985": ["Juanfran"],
  "p-pedro-footballer-born-1987": ["Pedro"],
  "p-fabinho-footballer-born-1993": ["Fabinho"],
  "p-matt-elliott-footballer": ["Elliott"],
  "p-ricardo-rodriguez-footballer": ["Rodríguez", "Rodriguez"],
  "p-fernando-navarro-spanish-footballer": ["Navarro"],
  "p-sergio-garcia-footballer-born-1983": ["García", "Garcia"],
  "p-isco": ["Isco"],
  "p-kepa-arrizabalaga": ["Kepa"],
  "p-hugo-lloris": ["Lloris"],
  "p-joe-hart": ["Hart"],
  "p-jamie-vardy": ["Vardy"],
  "p-riyad-mahrez": ["Mahrez"],
  "p-vincent-kompany": ["Kompany"],
  "p-jaap-stam": ["Stam"],
  "p-roy-keane": ["Keane"],
  "p-paul-scholes": ["Scholes"],
  "p-rio-ferdinand": ["Ferdinand"],
  "p-kyle-walker": ["Walker"],
  "p-joao-cancelo": ["Cancelo"],
  "p-cesar-azpilicueta": ["Azpilicueta"],
  "p-david-luiz": ["Luiz"],
  "p-christian-eriksen": ["Eriksen"],
  "p-son-heung-min": ["Son"],
  "p-paul-pogba": ["Pogba"],
  "p-romelu-lukaku": ["Lukaku"],
  "p-diego-costa": ["Costa"],
  "p-mauro-icardi": ["Icardi"],
  "p-jose-callejon": ["Callejón", "Callejon"],
  "p-saul-niguez": ["Saúl", "Saul"],
  "p-edin-dzeko": ["Džeko", "Dzeko"],
  "p-sokratis-papastathopoulos": ["Sokratis", "Papastathopoulos"],
  "p-toby-alderweireld": ["Alderweireld"],
  "p-jan-vertonghen": ["Vertonghen"],
  "p-laurent-koscielny": ["Koscielny"],
  "p-per-mertesacker": ["Mertesacker"],
  "p-joel-matip": ["Matip"],
  "p-dejan-lovren": ["Lovren"],
  "p-harry-maguire": ["Maguire"],
  "p-wes-morgan": ["Morgan"],
  "p-robert-huth": ["Huth"],
  "p-kolo-toure": ["Touré", "Toure"],
  "p-hector-bellerin": ["Bellerín", "Bellerin"],
  "p-bacary-sagna": ["Sagna"],
  "p-gael-clichy": ["Clichy"],
  "p-graeme-le-saux": ["Le Saux"],
  "p-jose-bosingwa": ["Bosingwa"],
  "p-nacho-monreal": ["Monreal"],
  "p-sead-kolasinac": ["Kolašinac", "Kolasinac"],
  "p-elseid-hysaj": ["Hysaj"],
  "p-alvaro-arbeloa": ["Arbeloa"],
  "p-martin-olsson": ["Olsson"],
  "p-nadir-belhadj": ["Belhadj"],
  "p-aleksandar-kolarov": ["Kolarov"],
  "p-gary-neville": ["Neville"],
  "p-trent-alexander-arnold": ["Alexander-Arnold"],
  "p-emmanuel-eboue": ["Eboué", "Eboue"],
  "p-fernandinho-footballer-born-may-1985": ["Fernandinho"],
  "p-jorginho-footballer-born-december-1991": ["Jorginho"],
  "p-wilfred-ndidi": ["Ndidi"],
  "p-nemanja-matic": ["Matić", "Matic"],
  "p-danny-drinkwater": ["Drinkwater"],
  "p-idrissa-gueye": ["Gueye"],
  "p-michael-ballack": ["Ballack"],
  "p-jordan-henderson": ["Henderson"],
  "p-georginio-wijnaldum": ["Wijnaldum"],
  "p-xherdan-shaqiri": ["Shaqiri"],
  "p-adam-lallana": ["Lallana"],
  "p-celestine-babayaro": ["Babayaro"],
  "p-vegard-heggem": ["Heggem"],
  "p-deco": ["Deco"],
  "p-nolito": ["Nolito"],
};

export function surnameLikeNamesFromPlayerId(playerId: string, displayName?: string): string[] {
  const aliases = REASON_KNOWN_ALIASES[playerId] ?? [];
  if (displayName) {
    const cleaned = displayName.replace(/\s*\([^)]*\)\s*/g, " ").trim();
    const parts = cleaned
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .split(/\s+/)
      .filter(Boolean);
    const last = parts[parts.length - 1];
    const tokens = new Set<string>(aliases);
    if (last && last.length > 2) tokens.add(last);
    if (parts.length > 1) {
      const hyphen = parts.find((p) => p.includes("-"));
      if (hyphen) tokens.add(hyphen);
    }
    return [...tokens];
  }
  const slug = playerId.replace(/^p-/, "").replace(/-footballer.*$/, "");
  const bit = slug.split("-").pop();
  if (bit && bit.length > 3) {
    const cap = bit.charAt(0).toUpperCase() + bit.slice(1);
    return [...new Set([...aliases, cap])];
  }
  return aliases;
}

function normalizeForMatch(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();
}

export function reasonMentionsPlayer(reason: string, playerId: string, displayName?: string): boolean {
  const hay = normalizeForMatch(reason);
  const needles = surnameLikeNamesFromPlayerId(playerId, displayName).map(normalizeForMatch);
  return needles.some((n) => n.length > 2 && hay.includes(n));
}

export function validateReasonNamesForPair(
  reason: string,
  higherPlayerId: string,
  lowerPlayerId: string,
  namesByPlayerId: Map<string, string>,
): { ok: boolean; missing: string[] } {
  const missing: string[] = [];
  if (!reasonMentionsPlayer(reason, higherPlayerId, namesByPlayerId.get(higherPlayerId))) {
    missing.push(higherPlayerId);
  }
  if (!reasonMentionsPlayer(reason, lowerPlayerId, namesByPlayerId.get(lowerPlayerId))) {
    missing.push(lowerPlayerId);
  }
  return { ok: missing.length === 0, missing };
}

export function isContestableReasonText(reason: string): boolean {
  return /\bcontestable\b/i.test(reason) || /\bhard to defend\b/i.test(reason);
}

const TEMPLATE_OPENERS = [
  /^recognition context aside/i,
  /^m1 review set rates/i,
  /^on sourced league logs/i,
  /^ordering reflects football reputation/i,
  /^football judgement/i,
  /^peak-in-scope ordering/i,
  /^compared at elite level/i,
];

export function isTemplateReasonText(reason: string): boolean {
  if (TEMPLATE_OPENERS.some((re) => re.test(reason.trim()))) return true;
  if (/\d+\s+league apps,\s*\d+\s+league goals/i.test(reason)) return true;
  if (/\d+\s+league apps,\s*\d+\s+starts,\s*\d+\s+league goals/i.test(reason)) return true;
  if (/aligned with review note/i.test(reason)) return true;
  return false;
}

export function reasonSkeleton(
  reason: string,
  higherPlayerId: string,
  lowerPlayerId: string,
  namesByPlayerId: Map<string, string>,
): string {
  let text = reason
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();
  const tokens = [
    ...surnameLikeNamesFromPlayerId(higherPlayerId, namesByPlayerId.get(higherPlayerId)),
    ...surnameLikeNamesFromPlayerId(lowerPlayerId, namesByPlayerId.get(lowerPlayerId)),
    namesByPlayerId.get(higherPlayerId) ?? "",
    namesByPlayerId.get(lowerPlayerId) ?? "",
  ]
    .map((t) =>
      t
        .normalize("NFD")
        .replace(/\p{M}/gu, "")
        .toLowerCase(),
    )
    .filter((t) => t.length > 2)
    .sort((a, b) => b.length - a.length);
  for (const t of tokens) {
    text = text.split(t).join(" ");
  }
  return text.replace(/[^a-z0-9]+/g, " ").trim();
}