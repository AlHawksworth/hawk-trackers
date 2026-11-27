/* Live data sync from ESPN's public scoreboard API (no key needed).
 * The API only accepts a single date per request, so we read the season
 * calendar from the default response and fetch each match date up to the
 * look-ahead horizon. */
const Sync = (() => {
  const BASE = "https://site.api.espn.com/apis/site/v2/sports/soccer/aus.1/scoreboard";
  const HORIZON_DAYS = 21;
  const CACHE_KEY = "aleague-quant:sync";

  const NAME_MAP = [
    [/adelaide/i, "ADL"], [/auckland/i, "AUC"], [/brisbane/i, "BRI"], [/central coast|mariners/i, "CCM"],
    [/macarthur/i, "MAC"], [/melbourne city/i, "MCY"], [/melbourne victory/i, "MVC"], [/newcastle/i, "NEW"],
    [/perth/i, "PER"], [/sydney fc/i, "SYD"], [/wellington/i, "WEL"], [/western sydney|wanderers/i, "WSW"]
  ];
  const code = name => (NAME_MAP.find(([re]) => re.test(name || "")) || [])[1] || null;

  async function getJSON(url) {
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) throw new Error(`ESPN ${res.status}`);
    return res.json();
  }

  function parseMinute(display) {
    // "14'", "90'+3'", "45'+2'"
    const m = String(display || "").match(/(\d+)'?(?:\+(\d+))?/);
    return m ? [parseInt(m[1], 10), m[2] ? parseInt(m[2], 10) : 0] : [0, 0];
  }

  function stat(comp, name) {
    const s = (comp.statistics || []).find(x => x.name === name);
    return s ? parseFloat(s.displayValue) : null;
  }

  function parseOdds(o) {
    if (!o || !o.moneyline) return null;
    const d = Model.americanToDecimal;
    const ml = o.moneyline, tot = o.total || {};
    const line = tot.over && tot.over.close && tot.over.close.line ? parseFloat(tot.over.close.line.replace(/[ou]/, "")) : o.overUnder;
    return {
      provider: (o.provider && (o.provider.displayName || o.provider.name)) || "Market",
      h: d(ml.home?.close?.odds), d: d(ml.draw?.close?.odds), a: d(ml.away?.close?.odds),
      hOpen: d(ml.home?.open?.odds), dOpen: d(ml.draw?.open?.odds), aOpen: d(ml.away?.open?.odds),
      ouLine: line,
      over: d(tot.over?.close?.odds), under: d(tot.under?.close?.odds),
      overOpen: d(tot.over?.open?.odds), underOpen: d(tot.under?.open?.odds)
    };
  }

  function parseEvent(ev) {
    const c = ev.competitions && ev.competitions[0];
    if (!c) return null;
    const hc = c.competitors.find(x => x.homeAway === "home"), ac = c.competitors.find(x => x.homeAway === "away");
    const home = code(hc?.team?.displayName), away = code(ac?.team?.displayName);
    if (!home || !away) return null;
    const st = c.status?.type || ev.status?.type || {};
    let status = st.state === "in" ? "in" : st.state === "post" ? (st.completed ? "post" : "off") : "pre";
    if (/POSTPONED|CANCELED|CANCELLED|SUSPENDED/i.test(st.name || "")) status = "off";

    const goals = [], cards = [];
    (c.details || []).forEach(d => {
      const t = d.team && d.team.id === hc.id ? home : d.team && d.team.id === ac.id ? away : null;
      const [min, add] = parseMinute(d.clock?.displayValue);
      const who = d.athletesInvolved?.[0]?.shortName || d.athletesInvolved?.[0]?.displayName || "—";
      if (d.scoringPlay && !d.shootout) goals.push([t, who, min, add, d.ownGoal ? "og" : d.penaltyKick ? "pen" : undefined]);
      else if (d.redCard || d.yellowCard) cards.push([t, who, min, add, d.redCard ? "R" : "Y"]);
    });

    const m = {
      id: ev.id, status, date: ev.date, home, away,
      venue: c.venue?.fullName || "", att: c.attendance || undefined,
      clock: c.status?.displayClock, goals
    };
    if (status === "post" || status === "in") {
      m.hg = parseInt(hc.score, 10) || 0; m.ag = parseInt(ac.score, 10) || 0;
      if (status === "post") m.cards = cards;
      const sh = stat(hc, "totalShots");
      if (sh !== null) {
        const side = x => ({ shots: stat(x, "totalShots"), sot: stat(x, "shotsOnTarget"), corners: stat(x, "wonCorners"), poss: stat(x, "possessionPct"), fouls: stat(x, "foulsCommitted") });
        m.stats = { home: side(hc), away: side(ac) };
      }
    }
    const odds = parseOdds((c.odds || []).find(Boolean));
    if (odds) m.odds = odds;
    return m;
  }

  async function run(onProgress) {
    const first = await getJSON(BASE);
    const cal = (first.leagues?.[0]?.calendar || []).map(s => (typeof s === "string" ? s : s.value || s.startDate));
    const horizon = Date.now() + HORIZON_DAYS * 864e5;
    const dates = [...new Set(cal.filter(s => s && Date.parse(s) <= horizon && s >= SEASON.start).map(s => s.slice(0, 10).replace(/-/g, "")))];
    const byId = {};
    (first.events || []).forEach(ev => { const m = parseEvent(ev); if (m) byId[m.id] = m; });

    let done = 0;
    const queue = [...dates];
    async function worker() {
      while (queue.length) {
        const d = queue.shift();
        const j = await getJSON(`${BASE}?dates=${d}`);
        (j.events || []).forEach(ev => { const m = parseEvent(ev); if (m) byId[m.id] = m; });
        onProgress && onProgress(++done, dates.length);
      }
    }
    await Promise.all([worker(), worker(), worker(), worker()]);

    // Calendar dates beyond the horizon still matter for fixture count; keep the next scheduled date visible.
    const matches = Object.values(byId).sort((a, b) => a.date.localeCompare(b.date));
    const payload = { at: new Date().toISOString(), matches };
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(payload)); } catch (_) {}
    return payload;
  }

  function cached() {
    try { return JSON.parse(localStorage.getItem(CACHE_KEY) || "null"); } catch (_) { return null; }
  }

  return { run, cached };
})();
