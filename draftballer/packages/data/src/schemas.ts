import { z } from "zod";

export const LicenceKind = z.enum([
  "CC0",
  "CC-BY-SA-4.0",
  "ODC-BY",
  "EDITORIAL",
]);

export type LicenceKind = z.infer<typeof LicenceKind>;

export const DataSourceSchema = z.object({
  id: z.string(),
  name: z.string(),
  licence: LicenceKind,
  url: z.string().url(),
  retrievalMethod: z.string(),
});

export const SnapshotManifestSchema = z.object({
  schemaVersion: z.literal(1),
  snapshotId: z.string(),
  builtAt: z.string().datetime(),
  pipelineGitSha: z.string().optional(),
  curatedPoolId: z.string(),
  sources: z.array(DataSourceSchema),
  forbiddenSourcePatterns: z.array(z.string()),
  rowCounts: z.record(z.string(), z.number()),
  gates: z.object({
    maxBlankNameRate: z.number(),
    maxMissingCountryRate: z.number(),
    blankNameRate: z.number(),
    missingCountryRate: z.number(),
    passed: z.boolean(),
  }),
});

export type SnapshotManifest = z.infer<typeof SnapshotManifestSchema>;

export const PlayerIdentityCc0Schema = z.object({
  playerId: z.string(),
  wikidataQid: z.string().optional(),
  displayName: z.string().min(1),
  birthDate: z.string().optional(),
  nationalities: z.array(z.string()).min(1),
  positions: z.array(z.string()),
  heightCm: z.number().optional(),
  licence: z.literal("CC0"),
  sourceIds: z.array(z.string()),
});

export const ClubSeasonMemberCcBySaSchema = z.object({
  playerId: z.string(),
  clubSeasonId: z.string(),
  displayName: z.string().min(1),
  shirtNumber: z.number().optional(),
  positions: z.array(z.string()),
  nationality: z.string().optional(),
  ageAtSeasonStart: z.number().optional(),
  appearances: z.number().optional(),
  substituteAppearances: z.number().optional(),
  goals: z.number().optional(),
  leagueAppearances: z.number().optional(),
  leagueGoals: z.number().optional(),
  allCompetitionAppearances: z.number().optional(),
  allCompetitionGoals: z.number().optional(),
  starts: z.number().optional(),
  statsIncomplete: z.boolean().optional(),
  statsIncompleteReason: z.string().optional(),
  licence: z.literal("CC-BY-SA-4.0"),
  wikipediaPlayerTitle: z.string().optional(),
  wikipediaSeasonPageTitle: z.string(),
  wikipediaRevisionId: z.number().optional(),
  wikipediaPageUrl: z.string().url(),
});

export const ClubSeasonCatalogueEntrySchema = z.object({
  clubSeasonId: z.string(),
  clubDisplayName: z.string().min(1),
  seasonLabel: z.string().min(1),
  leagueId: z.string(),
  leagueDisplayName: z.string().min(1),
  divisionTier: z.number().int().positive(),
  wikipediaSeasonTitle: z.string().optional(),
  inInitialCuratedPool: z.boolean(),
  squadCount: z.number().int().nonnegative(),
  completeness: z.object({
    squad: z.enum(["complete", "partial", "missing"]),
    playingTime: z.enum(["complete", "partial", "missing"]),
    results: z.enum(["complete", "partial", "missing"]),
    lineup: z.enum(["complete", "partial", "missing"]),
  }),
  notes: z.string().optional(),
  leagueSeasonId: z.string().optional(),
  schochasticsIdent: z.string().optional(),
  coverage: z
    .object({
      eligible: z.boolean(),
      appearanceCoverageRate: z.number(),
      playersWithPlayingTime: z.number(),
      playersInDenominator: z.number().optional(),
      playersInSquad: z.number(),
      leagueResultsJoined: z.boolean(),
    })
    .optional(),
});

export const LeagueSeasonCatalogueEntrySchema = z.object({
  leagueSeasonId: z.string(),
  leagueId: z.string(),
  leagueDisplayName: z.string(),
  seasonLabel: z.string(),
  wikipediaLeagueSeasonTitle: z.string(),
  clubCount: z.number().int().nonnegative(),
  eligibleClubCount: z.number().int().nonnegative(),
  complete: z.boolean(),
  resultsMatchCount: z.number().int().nonnegative(),
  finalTableMatchesSource: z.boolean(),
  expectedMatchCount: z.number().int().nonnegative().optional(),
  actualMatchCount: z.number().int().nonnegative().optional(),
  matchCountValid: z.boolean().optional(),
  resultsClubCount: z.number().int().nonnegative().optional(),
  clubsMappedCount: z.number().int().nonnegative().optional(),
  clubsIngestedCount: z.number().int().nonnegative().optional(),
  finalTableNotes: z.string().optional(),
  notes: z.string().optional(),
});

export const InternationalSquadMemberSchema = z.discriminatedUnion("licence", [
  z.object({
    playerId: z.string(),
    tournamentId: z.string(),
    nationCode: z.string(),
    displayName: z.string().min(1),
    position: z.string().optional(),
    birthDate: z.string().optional(),
    clubAtTournament: z.string().optional(),
    capsAtTournament: z.number().optional(),
    licence: z.literal("CC0"),
    openfootballPath: z.string().optional(),
  }),
  z.object({
    playerId: z.string(),
    tournamentId: z.string(),
    nationCode: z.string(),
    displayName: z.string().min(1),
    position: z.string().optional(),
    birthDate: z.string().optional(),
    clubAtTournament: z.string().optional(),
    capsAtTournament: z.number().optional(),
    internationalGoals: z.number().optional(),
    wikidataQid: z.string().optional(),
    licence: z.literal("CC-BY-SA-4.0"),
    wikipediaPlayerTitle: z.string().optional(),
    wikipediaPageUrl: z.string().url(),
  }),
]);

export const PlayerClubContextSchema = z.object({
  playerId: z.string(),
  clubSeasonId: z.string(),
  appearances: z.number().optional(),
  goals: z.number().optional(),
  starts: z.number().optional(),
});

export const PlayerInternationalContextSchema = z.object({
  playerId: z.string(),
  tournamentId: z.string(),
  nationCode: z.string(),
  capsAtTournament: z.number().optional(),
  internationalGoals: z.number().optional(),
});

export const DraftPoolSchema = z.object({
  snapshotId: z.string(),
  clubSeasonIds: z.array(z.string()),
  tournamentIds: z.array(z.string()),
  playerIds: z.array(z.string()),
});

export const SnapshotSourceAttributionSchema = z.object({
  sourceType: z.enum(["wikidata", "wikipedia", "openfootball", "curated", "schochastics"]),
  sourceId: z.string(),
  pageUrl: z.string().url().optional(),
  licence: LicenceKind,
  revisionId: z.number().optional(),
});

export const RecognitionRecordSchema = z.object({
  recordId: z.string(),
  playerId: z.string().optional(),
  clubSeasonId: z.string().optional(),
  context: z.enum(["club", "international"]),
  seasonLabel: z.string().optional(),
  kind: z.enum([
    "ballon-dor",
    "team-of-season",
    "trophy",
    "international-caps",
    "international-goals",
  ]),
  detail: z.string(),
  numericValue: z.number().optional(),
  outcome: z.enum(["known", "unknown"]),
  source: SnapshotSourceAttributionSchema,
});

export const PlayerMoveRecordSchema = z.object({
  moveId: z.string(),
  playerId: z.string(),
  fromClubSeasonId: z.string().optional(),
  toClubSeasonId: z.string().optional(),
  fromLeagueId: z.string().optional(),
  toLeagueId: z.string().optional(),
  seasonLabel: z.string(),
  inferredFrom: z.enum(["squad-membership", "wikidata-p54"]),
  source: SnapshotSourceAttributionSchema,
});

export const EuropeanClubFixtureSchema = z.object({
  fixtureId: z.string(),
  competitionEditionId: z.string(),
  seasonLabel: z.string(),
  round: z.string().optional(),
  date: z.string().optional(),
  homeClubIdent: z.string(),
  awayClubIdent: z.string(),
  homeLeagueId: z.string().optional(),
  awayLeagueId: z.string().optional(),
  homeGoals: z.number().optional(),
  awayGoals: z.number().optional(),
  source: SnapshotSourceAttributionSchema,
});

export const InternationalTournamentResultSchema = z.object({
  tournamentId: z.string(),
  winnerNationCode: z.string().optional(),
  runnerUpNationCode: z.string().optional(),
  notes: z.string().optional(),
  source: SnapshotSourceAttributionSchema,
});

export const SnapshotBundleSchema = z.object({
  manifest: SnapshotManifestSchema,
  playersCc0: z.array(PlayerIdentityCc0Schema),
  clubSeasonMembersCcBySa: z.array(ClubSeasonMemberCcBySaSchema),
  clubSeasonCatalogue: z.array(ClubSeasonCatalogueEntrySchema),
  internationalSquads: z.array(InternationalSquadMemberSchema),
  playerClubContext: z.array(PlayerClubContextSchema),
  playerInternationalContext: z.array(PlayerInternationalContextSchema),
  draftPool: DraftPoolSchema,
  attributionCcBySa: z.array(
    z.object({
      pageTitle: z.string(),
      pageUrl: z.string().url(),
      licence: z.literal("CC-BY-SA-4.0"),
      usedFor: z.string(),
    }),
  ),
  attributionOdcBy: z.array(
    z.object({
      name: z.string(),
      url: z.string().url(),
      licence: z.literal("ODC-BY"),
    }),
  ),
  recognitionRecords: z.array(RecognitionRecordSchema).optional(),
  playerMoves: z.array(PlayerMoveRecordSchema).optional(),
  europeanClubFixtures: z.array(EuropeanClubFixtureSchema).optional(),
  internationalTournamentResults: z.array(InternationalTournamentResultSchema).optional(),
});

export type SnapshotBundle = z.infer<typeof SnapshotBundleSchema>;

export type PlayerIdentityCc0 = z.infer<typeof PlayerIdentityCc0Schema>;
export type ClubSeasonMemberCcBySa = z.infer<typeof ClubSeasonMemberCcBySaSchema>;
export type ClubSeasonCatalogueEntry = z.infer<typeof ClubSeasonCatalogueEntrySchema>;
export type InternationalSquadMember =
  | {
      playerId: string;
      tournamentId: string;
      nationCode: string;
      displayName: string;
      position?: string;
      birthDate?: string;
      clubAtTournament?: string;
      capsAtTournament?: number;
      licence: "CC0";
      openfootballPath?: string;
    }
  | {
      playerId: string;
      tournamentId: string;
      nationCode: string;
      displayName: string;
      position?: string;
      birthDate?: string;
      clubAtTournament?: string;
      capsAtTournament?: number;
      internationalGoals?: number;
      wikidataQid?: string;
      licence: "CC-BY-SA-4.0";
      wikipediaPlayerTitle?: string;
      wikipediaPageUrl: string;
    };
export type PlayerClubContext = z.infer<typeof PlayerClubContextSchema>;
export type PlayerInternationalContext = z.infer<typeof PlayerInternationalContextSchema>;
export type RecognitionRecord = z.infer<typeof RecognitionRecordSchema>;
export type PlayerMoveRecord = z.infer<typeof PlayerMoveRecordSchema>;
export type EuropeanClubFixture = z.infer<typeof EuropeanClubFixtureSchema>;
export type InternationalTournamentResult = z.infer<typeof InternationalTournamentResultSchema>;