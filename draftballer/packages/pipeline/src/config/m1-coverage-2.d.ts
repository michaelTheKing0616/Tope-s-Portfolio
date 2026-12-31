export type M1IntlOpenFootballSpec = {
    tournamentId: string;
    displayName: string;
    openfootballEdition: string;
    /** Use `"*"` for every nation in squads.txt */
    nationCodes: string[];
};
export type M1IntlWikipediaSpec = {
    tournamentId: string;
    wikipediaTitle: string;
};
export type M1Coverage2Config = {
    schemaVersion: number;
    internationalTournaments: M1IntlOpenFootballSpec[];
    wikipediaInternationalPages: M1IntlWikipediaSpec[];
    /** competitionEditionId per M1 leagueSeasonId */
    leagueSeasonCompetitionEditions: Record<string, string>;
    /** UEFA club cup edition per M1 leagueSeasonId (calendar year = season end) */
    uefaClubEditionByLeagueSeason: Record<string, string>;
    awardWikipediaPages?: Array<{
        awardKind: "ballon-dor" | "team-of-season";
        leagueId?: string;
        seasonEndYear: number;
        wikipediaTitle: string;
        pinId: string;
    }>;
};
export declare function m1Coverage2ConfigPath(root?: string): string;
export declare function loadM1Coverage2Config(root?: string): M1Coverage2Config | null;
//# sourceMappingURL=m1-coverage-2.d.ts.map