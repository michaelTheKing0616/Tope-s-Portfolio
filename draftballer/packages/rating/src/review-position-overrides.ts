import type { PositionBucket8 } from "./types.js";

const BUCKET_OVERRIDES = new Map<string, PositionBucket8>([
  ["p-raheem-sterling\0manchester-city-2015-16", "W"],
  ["p-raheem-sterling\0manchester-city-2018-19", "W"],
  ["p-mohamed-salah\0liverpool-2018-19", "W"],
  ["p-sadio-mane\0liverpool-2018-19", "W"],
  ["p-alex-iwobi\0arsenal-fc-2018-19", "W"],
  ["p-paulo-dybala\0juventus-fc-2018-19", "AM"],
  ["p-andres-iniesta\0fc-barcelona-2014-15", "CM"],
  ["p-ashley-young\0aston-villa-2008-09", "W"],
]);

export function reviewPositionBucket(
  playerId: string,
  clubSeasonId: string,
  inferred: PositionBucket8,
): PositionBucket8 {
  return BUCKET_OVERRIDES.get(`${playerId}\0${clubSeasonId}`) ?? inferred;
}