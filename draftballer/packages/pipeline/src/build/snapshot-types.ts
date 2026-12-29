import type { z } from "zod";
import type {
  ClubSeasonCatalogueEntrySchema,
  LeagueSeasonCatalogueEntrySchema,
  ClubSeasonMemberCcBySaSchema,
  InternationalSquadMember,
  PlayerClubContextSchema,
  PlayerIdentityCc0Schema,
  PlayerInternationalContextSchema,
  SnapshotManifest,
} from "@draftballer/data";

export type { SnapshotManifest };

export type ClubSeasonCatalogueEntry = z.infer<typeof ClubSeasonCatalogueEntrySchema>;
export type LeagueSeasonCatalogueEntry = z.infer<typeof LeagueSeasonCatalogueEntrySchema>;
export type ClubSeasonMemberCcBySa = z.infer<typeof ClubSeasonMemberCcBySaSchema>;
export type { InternationalSquadMember };
export type PlayerClubContext = z.infer<typeof PlayerClubContextSchema>;
export type PlayerIdentityCc0 = z.infer<typeof PlayerIdentityCc0Schema>;
export type PlayerInternationalContext = z.infer<
  typeof PlayerInternationalContextSchema
>;