import { normalizeRulesPlainText } from "./rules-citation-verify.js";

const BOOLEAN_FIELD_KEYWORDS: Record<string, RegExp> = {
  goldenGoal: /golden goal/,
  awayGoalsRule: /away goals? rule/,
  awayGoals: /away goals? rule/,
  extraTimeInKnockout: /extra time/,
  extraTimeInLeague: /extra time/,
  extraTime: /extra time/,
  penalties: /penalt/,
  var: /\bvar\b|video assistant referee/,
  leaguePhase: /league phase|league stage/,
};

const NEGATION_HINT = /\b(no|not|without|abolish|removed|replaced|did not|never|nor)\b/;

export function booleanFieldLeaf(fieldPath: string): string {
  return fieldPath.split(".").pop() ?? fieldPath;
}

export function booleanValueMatchesExcerpt(
  fieldPath: string,
  value: boolean,
  excerpt: string,
): boolean {
  const leaf = booleanFieldLeaf(fieldPath);
  const kw = BOOLEAN_FIELD_KEYWORDS[leaf];
  const e = normalizeRulesPlainText(excerpt).toLowerCase();
  if (!kw) {
    if (value) return e.length >= 8;
    return NEGATION_HINT.test(e) || !/\b(true|yes|used|introduced)\b/.test(e);
  }
  const hasKeyword = kw.test(e);
  if (value) return hasKeyword;
  if (NEGATION_HINT.test(e) && hasKeyword) return true;
  if (/no away goals? rule|without away goals?|abolish/.test(e)) return true;
  if (leaf === "awayGoalsRule" || leaf === "awayGoals") {
    return !hasKeyword || /no away goals?|abolish|removed/.test(e);
  }
  if (leaf === "goldenGoal" && !value) {
    return !hasKeyword || /replaced|abolish|no longer/.test(e);
  }
  return !hasKeyword || (NEGATION_HINT.test(e) && hasKeyword);
}