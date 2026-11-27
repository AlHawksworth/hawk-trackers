/* A-League Men 2026-27 — verified data snapshot.
 *
 * Captured: 31 Oct 2026 ~09:10 UTC (Macarthur v WSW in progress, 29').
 * Sources:
 *   - Results, goal times, scorers, venues, attendances: ESPN scoreboard (espn.com.au / site.api.espn.com)
 *   - Ladder cross-check: Wikipedia "2026–27 A-League Men" (updated 31 Oct 2026)
 *   - 2025-26 final table (model priors): Wikipedia "Template:2025–26 A-League Men table"
 *   - Market odds: DraftKings via ESPN scoreboard API, captured 31 Oct 2026
 *
 * The app tries a live ESPN sync on load. This snapshot is the fallback and the
 * source of model priors, which ESPN does not provide.
 */
const SNAPSHOT_AT = "2026-10-31T09:10:00Z";

const SEASON = {
  name: "2026-27 A-League Men",
  start: "2026-10-16",
  matchesPerTeam: 26,      // 22 home-and-away + 4 extra rounds
  totalMatches: 156,
  finalsSpots: 6,          // top 2 straight to semis, 3rd-6th elimination finals
  premiers: "NEW",         // 2025-26 premiers
  champions: "AUC"         // 2025-26 champions
};

/* bg/fg = badge colours. prior = 2025-26 regular season final table. */
const TEAMS = {
  ADL: { name: "Adelaide United",          short: "Adelaide",   bg: "#e31b23", fg: "#ffffff", coach: "Airton Andrioli",   venue: "Coopers Stadium",              prior: { pos: 2,  P: 26, W: 12, D: 7, L: 7,  GF: 46, GA: 36, Pts: 43 } },
  AUC: { name: "Auckland FC",              short: "Auckland",   bg: "#1d4ed8", fg: "#ffffff", coach: "Pedro Moreira",     venue: "Go Media Stadium",             prior: { pos: 3,  P: 26, W: 11, D: 9, L: 6,  GF: 42, GA: 29, Pts: 42 } },
  BRI: { name: "Brisbane Roar",            short: "Brisbane",   bg: "#f47920", fg: "#ffffff", coach: "Michael Valkanis",  venue: "Suncorp Stadium",              prior: { pos: 11, P: 26, W: 6,  D: 8, L: 12, GF: 27, GA: 36, Pts: 26 } },
  CCM: { name: "Central Coast Mariners",   short: "Mariners",   bg: "#f5e50a", fg: "#0b1f4d", coach: "John Hutchinson",   venue: "Polytec Stadium",              prior: { pos: 9,  P: 26, W: 8,  D: 8, L: 10, GF: 35, GA: 42, Pts: 32 } },
  MAC: { name: "Macarthur FC",             short: "Macarthur",  bg: "#c9a227", fg: "#111111", coach: "Sasa Ognenovski",   venue: "Campbelltown Sports Stadium",  prior: { pos: 7,  P: 26, W: 9,  D: 7, L: 10, GF: 37, GA: 44, Pts: 34 } },
  MCY: { name: "Melbourne City",           short: "Melb City",  bg: "#6cc5f0", fg: "#0b1f4d", coach: "Aurelio Vidmar",    venue: "AAMI Park",                    prior: { pos: 6,  P: 26, W: 10, D: 8, L: 8,  GF: 33, GA: 33, Pts: 38 } },
  MVC: { name: "Melbourne Victory",        short: "Victory",    bg: "#0a2a6b", fg: "#ffffff", coach: "Giovanni Savarese", venue: "AAMI Park",                    prior: { pos: 4,  P: 26, W: 11, D: 7, L: 8,  GF: 44, GA: 33, Pts: 40 } },
  NEW: { name: "Newcastle Jets",           short: "Newcastle",  bg: "#e4a91b", fg: "#0b1f4d", coach: "Mark Milligan",     venue: "McDonald Jones Stadium",       prior: { pos: 1,  P: 26, W: 15, D: 3, L: 8,  GF: 55, GA: 39, Pts: 48 } },
  PER: { name: "Perth Glory",              short: "Perth",      bg: "#5b2d8e", fg: "#ffffff", coach: "Adam Griffiths",    venue: "HBF Park",                     prior: { pos: 10, P: 26, W: 8,  D: 7, L: 11, GF: 32, GA: 39, Pts: 31 } },
  SYD: { name: "Sydney FC",                short: "Sydney",     bg: "#2b7bd6", fg: "#ffffff", coach: "Patrick Kisnorbo",  venue: "Allianz Stadium",              prior: { pos: 5,  P: 26, W: 11, D: 6, L: 9,  GF: 33, GA: 25, Pts: 39 } },
  WEL: { name: "Wellington Phoenix",       short: "Wellington", bg: "#111111", fg: "#facc15", coach: "Chris Greenacre",   venue: "Hnry Stadium",                 prior: { pos: 8,  P: 26, W: 9,  D: 6, L: 11, GF: 36, GA: 48, Pts: 33 } },
  WSW: { name: "Western Sydney Wanderers", short: "Wanderers",  bg: "#c60000", fg: "#ffffff", coach: "Ufuk Talay",        venue: "CommBank Stadium",             prior: { pos: 12, P: 26, W: 5,  D: 6, L: 15, GF: 27, GA: 43, Pts: 21 } }
};

/* goal: [teamCreditedWith, player, minute, addedTime, flag]  flag: "pen" | "og" | undefined
 * Own goals are credited to the team that benefited; player is the defender who scored it. */
const SNAPSHOT_MATCHES = [
  // ── Matchweek 1 ──
  { id: "s1",  round: 1, status: "post", date: "2026-10-16T08:35:00Z", home: "SYD", away: "WSW", hg: 0, ag: 0, venue: "Allianz Stadium", att: 30103, goals: [] },
  { id: "s2",  round: 1, status: "post", date: "2026-10-17T02:00:00Z", home: "AUC", away: "MCY", hg: 3, ag: 1, venue: "Go Media Stadium", goals: [
    ["AUC", "L. Bayliss", 35], ["MCY", "Q. Macnicol", 42], ["AUC", "L. Bayliss", 53], ["AUC", "L. Brook", 85] ] },
  { id: "s3",  round: 1, status: "post", date: "2026-10-17T06:00:00Z", home: "MAC", away: "PER", hg: 2, ag: 1, venue: "Campbelltown Sports Stadium", att: 3441, goals: [
    ["PER", "T. Lawrence", 59], ["MAC", "R. Fraser", 86, 0, "pen"], ["MAC", "J. Aspropotamitis", 89] ] },
  { id: "s4",  round: 1, status: "post", date: "2026-10-17T08:35:00Z", home: "CCM", away: "NEW", hg: 2, ag: 2, venue: "Polytec Stadium", goals: [
    ["CCM", "A. Auglah", 11, 0, "pen"], ["NEW", "P. Wood", 49], ["CCM", "O. Lavale", 60, 0, "pen"], ["NEW", "O. Lavale", 78, 0, "og"] ] },
  { id: "s5",  round: 1, status: "post", date: "2026-10-18T02:00:00Z", home: "WEL", away: "MVC", hg: 2, ag: 1, venue: "Hnry Stadium", goals: [
    ["WEL", "C. Piper", 14], ["MVC", "C. Nduka", 24], ["WEL", "R. Bidois", 77] ] },
  // ── Matchweek 2 ──
  { id: "s6",  round: 2, status: "post", date: "2026-10-23T08:35:00Z", home: "BRI", away: "PER", hg: 2, ag: 1, venue: "Suncorp Stadium", goals: [
    ["BRI", "J. Vidic", 28], ["BRI", "Nam Tae-hee", 42], ["PER", "M. Ellis", 60] ] },
  { id: "s7",  round: 2, status: "post", date: "2026-10-24T04:00:00Z", home: "NEW", away: "MAC", hg: 1, ag: 1, venue: "McDonald Jones Stadium", goals: [
    ["NEW", "X. Bertoncello", 5], ["MAC", "M. Toure", 70] ] },
  { id: "s8",  round: 2, status: "post", date: "2026-10-24T06:30:00Z", home: "WSW", away: "AUC", hg: 5, ag: 2, venue: "CommBank Stadium", goals: [
    ["AUC", "L. Vicelich", 24], ["WSW", "B. Borrello", 43], ["WSW", "W. Gillion", 46], ["WSW", "N. Milanovic", 50],
    ["AUC", "B. Borrello", 68, 0, "og"], ["WSW", "M. Di Pizio", 86], ["WSW", "A. Waraga", 89] ] },
  { id: "s9",  round: 2, status: "post", date: "2026-10-24T08:35:00Z", home: "MVC", away: "MCY", hg: 1, ag: 1, venue: "AAMI Park", goals: [
    ["MVC", "K. Jelacic", 7], ["MCY", "A. Nabbout", 53] ] },
  { id: "s10", round: 2, status: "post", date: "2026-10-25T02:00:00Z", home: "WEL", away: "CCM", hg: 2, ag: 0, venue: "Hnry Stadium", goals: [
    ["WEL", "R. Durán", 55], ["WEL", "C. Piper", 57] ] },
  { id: "s11", round: 2, status: "post", date: "2026-10-25T06:00:00Z", home: "SYD", away: "ADL", hg: 2, ag: 1, venue: "Allianz Stadium", goals: [
    ["ADL", "B. Burkitt", 16], ["SYD", "R. Youlley", 64], ["SYD", "O. Sunday", 73] ] },
  // ── Matchweek 3 ──
  { id: "s12", round: 3, status: "post", date: "2026-10-30T08:35:00Z", home: "BRI", away: "AUC", hg: 1, ag: 1, venue: "Suncorp Stadium", goals: [
    ["AUC", "H. Sakai", 11], ["BRI", "T. Aldred", 90, 5] ] },
  { id: "s13", round: 3, status: "post", date: "2026-10-31T04:00:00Z", home: "NEW", away: "WEL", hg: 0, ag: 3, venue: "McDonald Jones Stadium", att: 4558, goals: [
    ["WEL", "C. Piper", 14], ["WEL", "R. Bidois", 87], ["WEL", "N. Walker", 90, 3] ],
    stats: { home: { shots: 13, sot: 5, corners: 8, poss: 78.8, fouls: 8 }, away: { shots: 8, sot: 4, corners: 2, poss: 21.2, fouls: 11 } },
    cards: [["WEL", "A. Rufer", 76, 0, "Y"]] },
  { id: "s14", round: 3, status: "post", date: "2026-10-31T06:00:00Z", home: "MCY", away: "SYD", hg: 2, ag: 1, venue: "AAMI Park", goals: [
    ["SYD", "A. Toure", 36], ["MCY", "E. Marcondes", 46], ["MCY", "A. Mabil", 62] ],
    stats: { home: { shots: 15, sot: 5, corners: 2, poss: 49, fouls: 14 }, away: { shots: 9, sot: 2, corners: 3, poss: 51, fouls: 14 } },
    cards: [["SYD", "J. Courtney-Perkins", 65, 0, "Y"], ["SYD", "A. Popovic", 69, 0, "Y"]] },

  // ── In progress at snapshot ──
  { id: "s15", round: 3, status: "in", clock: "29'", date: "2026-10-31T08:40:00Z", home: "MAC", away: "WSW", hg: 0, ag: 0, venue: "Campbelltown Sports Stadium", goals: [] },

  // ── Scheduled. odds = DraftKings decimal (converted from American), open → current ──
  { id: "s16", round: 3, status: "pre", date: "2026-11-01T04:00:00Z", home: "MVC", away: "CCM", venue: "AAMI Park",
    odds: { provider: "DraftKings", h: 1.435, d: 4.90, a: 6.50, hOpen: 1.417, dOpen: 4.80, aOpen: 6.00,
            ouLine: 3.5, over: 2.30, under: 1.571, overOpen: 2.30, underOpen: 1.526 } },
  { id: "s17", round: 3, status: "pre", date: "2026-11-01T07:00:00Z", home: "PER", away: "ADL", venue: "HBF Park",
    odds: { provider: "DraftKings", h: 2.55, d: 3.60, a: 2.55, hOpen: 2.80, dOpen: 3.40, aOpen: 2.30,
            ouLine: 2.5, over: 1.625, under: 2.20, overOpen: 1.606, underOpen: 2.10 } },
  // Matchweek 4 (kick-off times provisional until synced)
  { id: "s18", round: 4, status: "pre", date: "2026-11-06T08:40:00Z", home: "SYD", away: "CCM", venue: "Allianz Stadium" },
  { id: "s19", round: 4, status: "pre", date: "2026-11-07T04:00:00Z", home: "AUC", away: "WEL", venue: "Go Media Stadium" },
  { id: "s20", round: 4, status: "pre", date: "2026-11-07T08:40:00Z", home: "MCY", away: "WSW", venue: "AAMI Park" },
  { id: "s21", round: 4, status: "pre", date: "2026-11-07T10:45:00Z", home: "PER", away: "NEW", venue: "HBF Park" },
  { id: "s22", round: 4, status: "pre", date: "2026-11-08T04:00:00Z", home: "MAC", away: "BRI", venue: "Campbelltown Sports Stadium" },
  { id: "s23", round: 4, status: "pre", date: "2026-11-08T06:00:00Z", home: "ADL", away: "MVC", venue: "Coopers Stadium" },
  // Matchweek 1 fixture moved to December
  { id: "s24", round: 1, status: "pre", date: "2026-12-15T08:30:00Z", home: "ADL", away: "BRI", venue: "Coopers Stadium", note: "Rescheduled Matchweek 1 fixture" }
];
