/* A-League Quant — UI and analytics. Depends on data.js, model.js, sync.js. */
(() => {
  const OPTS_KEY = "aleague-quant:opts";
  const TZ = "Australia/Sydney";
  const T = Object.keys(TEAMS);

  const state = {
    matches: SNAPSHOT_MATCHES,
    source: "snapshot",
    dataAt: SNAPSHOT_AT,
    opts: loadOpts(),
    teamSel: "WEL",
    open: new Set(),
    refreshTimer: null
  };

  /* ── helpers ─────────────────────────────────────── */
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const pct = (x, d = 0) => (isFinite(x) ? (x * 100).toFixed(d) + "%" : "—");
  const odds = x => (isFinite(x) && x > 0 ? x.toFixed(2) : "—");
  const num = (x, d = 2) => (isFinite(x) ? x.toFixed(d) : "—");
  const sgn = (x, d = 2) => (isFinite(x) ? (x > 0 ? "+" : "") + x.toFixed(d) : "—");
  const badge = t => `<span class="badge" style="background:${TEAMS[t].bg};color:${TEAMS[t].fg}">${t}</span>`;
  const teamCell = t => `<span class="team-cell">${badge(t)}${esc(TEAMS[t].short)}</span>`;
  const fmtDate = (iso, withTime = true) => new Intl.DateTimeFormat("en-AU", {
    timeZone: TZ, weekday: "short", day: "numeric", month: "short",
    ...(withTime ? { hour: "numeric", minute: "2-digit", timeZoneName: "short" } : {})
  }).format(new Date(iso));
  const minKey = g => g[2] * 100 + (g[3] || 0);
  const mean = a => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN);

  function loadOpts() {
    try { return { ...Model.DEFAULTS, ...JSON.parse(localStorage.getItem(OPTS_KEY) || "{}") }; }
    catch (_) { return { ...Model.DEFAULTS }; }
  }
  function saveOpts() { try { localStorage.setItem(OPTS_KEY, JSON.stringify(state.opts)); } catch (_) {} }

  /* ── derived data ────────────────────────────────── */
  const results = () => state.matches.filter(m => m.status === "post").sort((a, b) => a.date.localeCompare(b.date));
  const upcoming = () => state.matches.filter(m => m.status === "pre" || m.status === "in").sort((a, b) => a.date.localeCompare(b.date));
  const postponed = () => state.matches.filter(m => m.status === "off");

  function ladder(res) {
    const rows = {};
    T.forEach(t => (rows[t] = { t, P: 0, W: 0, D: 0, L: 0, GF: 0, GA: 0, Pts: 0, form: [] }));
    res.forEach(m => {
      const h = rows[m.home], a = rows[m.away];
      h.P++; a.P++; h.GF += m.hg; h.GA += m.ag; a.GF += m.ag; a.GA += m.hg;
      if (m.hg > m.ag) { h.W++; a.L++; h.Pts += 3; h.form.push("W"); a.form.push("L"); }
      else if (m.hg < m.ag) { a.W++; h.L++; a.Pts += 3; h.form.push("L"); a.form.push("W"); }
      else { h.D++; a.D++; h.Pts++; a.Pts++; h.form.push("D"); a.form.push("D"); }
    });
    return Object.values(rows)
      .map(r => ({ ...r, GD: r.GF - r.GA }))
      .sort((x, y) => y.Pts - x.Pts || y.GD - x.GD || y.GF - x.GF || y.W - x.W || x.t.localeCompare(y.t));
  }

  const BUCKETS = ["0-15", "16-30", "31-45+", "46-60", "61-75", "76-90+"];
  function bucket(g) {
    const m = g[2];
    if (m <= 15) return 0; if (m <= 30) return 1; if (m <= 45) return 2;
    if (m <= 60) return 3; if (m <= 75) return 4; return 5;
  }
  const htScore = m => {
    let h = 0, a = 0;
    m.goals.forEach(g => { if (g[2] <= 45) { if (g[0] === m.home) h++; else if (g[0] === m.away) a++; } });
    return [h, a];
  };

  function teamProfile(t, res) {
    const ms = res.filter(m => m.home === t || m.away === t);
    const p = {
      n: ms.length, home: { P: 0, W: 0, D: 0, L: 0, GF: 0, GA: 0 }, away: { P: 0, W: 0, D: 0, L: 0, GF: 0, GA: 0 },
      o25: 0, o15: 0, btts: 0, cs: 0, fts: 0, sf: 0, sfPts: 0, cf: 0, cfPts: 0, htLead: 0, htW: 0,
      forB: new Array(6).fill(0), agB: new Array(6).fill(0), pens: 0, og: 0,
      stats: { n: 0, shots: 0, sot: 0, shotsA: 0, sotA: 0, corners: 0, cornersA: 0, poss: 0 },
      cards: { n: 0, y: 0, r: 0 }
    };
    ms.forEach(m => {
      const isH = m.home === t, gf = isH ? m.hg : m.ag, ga = isH ? m.ag : m.hg, side = isH ? p.home : p.away;
      const pts = gf > ga ? 3 : gf === ga ? 1 : 0;
      side.P++; side.GF += gf; side.GA += ga; side[gf > ga ? "W" : gf === ga ? "D" : "L"]++;
      if (gf + ga > 2.5) p.o25++; if (gf + ga > 1.5) p.o15++;
      if (gf > 0 && ga > 0) p.btts++; if (ga === 0) p.cs++; if (gf === 0) p.fts++;
      const gs = [...m.goals].sort((a, b) => minKey(a) - minKey(b));
      if (gs.length) { if (gs[0][0] === t) { p.sf++; p.sfPts += pts; } else { p.cf++; p.cfPts += pts; } }
      const [hh, ha] = htScore(m); const htf = isH ? hh : ha, hta = isH ? ha : hh;
      if (htf > hta) { p.htLead++; if (pts === 3) p.htW++; }
      m.goals.forEach(g => {
        if (g[0] === t) { p.forB[bucket(g)]++; if (g[4] === "pen") p.pens++; if (g[4] === "og") p.og++; }
        else p.agB[bucket(g)]++;
      });
      if (m.stats) {
        const me = isH ? m.stats.home : m.stats.away, op = isH ? m.stats.away : m.stats.home;
        p.stats.n++; p.stats.shots += me.shots; p.stats.sot += me.sot; p.stats.shotsA += op.shots; p.stats.sotA += op.sot;
        p.stats.corners += me.corners; p.stats.cornersA += op.corners; p.stats.poss += me.poss;
      }
      if (m.cards) { p.cards.n++; m.cards.forEach(c => { if (c[0] === t) c[4] === "R" ? p.cards.r++ : p.cards.y++; }); }
    });
    return p;
  }

  function leagueSummary(res) {
    const n = res.length, goals = res.reduce((s, m) => s + m.hg + m.ag, 0);
    const c = f => res.filter(f).length;
    const allGoals = res.flatMap(m => m.goals);
    const withCards = res.filter(m => m.cards);
    const withStats = res.filter(m => m.stats);
    const b = new Array(6).fill(0); allGoals.forEach(g => b[bucket(g)]++);
    return {
      n, goals, gpm: goals / n,
      home: c(m => m.hg > m.ag) / n, draw: c(m => m.hg === m.ag) / n, away: c(m => m.hg < m.ag) / n,
      o15: c(m => m.hg + m.ag > 1.5) / n, o25: c(m => m.hg + m.ag > 2.5) / n, o35: c(m => m.hg + m.ag > 3.5) / n,
      btts: c(m => m.hg > 0 && m.ag > 0) / n, nil: c(m => m.hg + m.ag === 0) / n,
      homeGpm: res.reduce((s, m) => s + m.hg, 0) / n, awayGpm: res.reduce((s, m) => s + m.ag, 0) / n,
      pens: allGoals.filter(g => g[4] === "pen").length, ogs: allGoals.filter(g => g[4] === "og").length,
      late: b[5], buckets: b, totalGoals: allGoals.length,
      cardsPm: withCards.length ? withCards.reduce((s, m) => s + m.cards.length, 0) / withCards.length : NaN, cardsN: withCards.length,
      shotsPm: withStats.length ? withStats.reduce((s, m) => s + m.stats.home.shots + m.stats.away.shots, 0) / withStats.length : NaN, statsN: withStats.length,
      cornersPm: withStats.length ? withStats.reduce((s, m) => s + m.stats.home.corners + m.stats.away.corners, 0) / withStats.length : NaN
    };
  }

  /* ── model computation ───────────────────────────── */
  let FIT, PRIOR_FIT, SIM, MK = {}, simToken = 0;
  function recompute(runSim = true) {
    const res = results();
    FIT = Model.fit(res, state.opts);
    PRIOR_FIT = Model.fit([], state.opts);
    MK = {};
    upcoming().forEach(m => {
      const { lh, la } = Model.lambdas(FIT, m.home, m.away);
      MK[m.id] = Model.markets(lh, la, state.opts.rho);
    });
    if (runSim) {
      SIM = null;
      const token = ++simToken, fit = FIT, up = upcoming();
      setTimeout(() => {
        if (token !== simToken) return; // superseded by a newer recompute
        SIM = Model.simulate(fit, res, up, state.opts.sims);
        renderLadder(); renderOutrights(); renderOverview(); renderTeams();
      }, 30);
    }
  }

  /* expected points for played games using pre-season (prior-only) ratings */
  function preseasonXPts(t, res) {
    let x = 0;
    res.forEach(m => {
      if (m.home !== t && m.away !== t) return;
      const { lh, la } = Model.lambdas(PRIOR_FIT, m.home, m.away);
      const k = Model.markets(lh, la, state.opts.rho);
      x += m.home === t ? 3 * k.H + k.D : 3 * k.A + k.D;
    });
    return x;
  }

  /* model vs market edges for one fixture */
  function edges(m) {
    const k = MK[m.id], o = m.odds;
    if (!k || !o || m.status !== "pre") return [];
    const out = [];
    const add = (sel, p, price) => { if (price) out.push({ m, sel, p, price, edge: p * price - 1 }); };
    add(`${m.home} win`, k.H, o.h); add("Draw", k.D, o.d); add(`${m.away} win`, k.A, o.a);
    const line = k.ou.find(x => x.line === o.ouLine);
    if (line) { add(`Over ${o.ouLine}`, line.over, o.over); add(`Under ${o.ouLine}`, 1 - line.over, o.under); }
    return out;
  }

  /* ── rendering: overview ─────────────────────────── */
  function renderOverview() {
    const res = results(), L = leagueSummary(res), lad = ladder(res);
    const up = upcoming(), live = up.filter(m => m.status === "in");
    const pr = T.map(t => ({ t, ...FIT.ratings[t] })).sort((a, b) => b.net - a.net);

    const dataLine = state.source === "espn"
      ? `Live ESPN data, synced ${fmtDate(state.dataAt)}.`
      : `Showing the verified snapshot from ${fmtDate(state.dataAt)}. Press Sync to pull the latest results and odds.`;

    $("#view-overview").innerHTML = `
      <div class="banner ${state.source === "espn" ? "" : "warn"}">${dataLine}
        ${L.n} of ${SEASON.totalMatches} regular-season matches played.
        ${live.length ? `<strong>${live.length} match${live.length > 1 ? "es" : ""} in play.</strong>` : ""}
        ${postponed().length ? ` ${postponed().length} postponed.` : ""}</div>

      <div class="kpis">
        ${kpi(num(L.gpm), "Goals / match", `2025-26: ${num(FIT.opts && priorGpm())}`)}
        ${kpi(pct(L.home), "Home win", `Draw ${pct(L.draw)} · Away ${pct(L.away)}`)}
        ${kpi(pct(L.o25), "Over 2.5", `O1.5 ${pct(L.o15)} · O3.5 ${pct(L.o35)}`)}
        ${kpi(pct(L.btts), "BTTS", `0-0s: ${pct(L.nil)}`)}
        ${kpi(pct(L.late / L.totalGoals), "Goals 76'+", `${L.late} of ${L.totalGoals} goals`)}
        ${kpi(`${L.pens}`, "Penalties scored", `${L.ogs} own goals`)}
        ${kpi(num(L.cardsPm, 1), "Cards / match", `sample: ${L.cardsN} match${L.cardsN === 1 ? "" : "es"}`)}
        ${kpi(num(L.shotsPm, 1), "Shots / match", `sample: ${L.statsN} match${L.statsN === 1 ? "" : "es"}`)}
      </div>

      <div class="panel">
        <div class="panel-head"><h2>Trading insights</h2><span class="sub">Generated from current data and model</span></div>
        <div class="insights">${insights(res, L, lad, pr).join("")}</div>
      </div>

      <div class="grid2">
        <div class="panel">
          <div class="panel-head"><h2>Power ratings</h2><span class="sub">Expected goal difference per game vs an average side, neutral venue</span></div>
          ${pr.map(r => {
            const w = Math.min(50, Math.abs(r.net) * 50);
            return `<div class="hbar-row">${teamCell(r.t)}<div class="bar center"><i class="${r.net >= 0 ? "p" : "n"}" style="width:${w}%"></i></div><span class="mono ${r.net >= 0 ? "pos" : "neg"}">${sgn(r.net)}</span></div>`;
          }).join("")}
        </div>
        <div class="panel">
          <div class="panel-head"><h2>Next fixtures</h2><span class="sub">Model fair odds (no margin)</span></div>
          <table><thead><tr><th class="l">Match</th><th>1</th><th>X</th><th>2</th><th>O2.5</th><th>BTTS</th></tr></thead><tbody>
          ${up.slice(0, 8).map(m => {
            const k = MK[m.id];
            return `<tr><td class="l">${badge(m.home)}v ${badge(m.away)}${m.status === "in" ? '<span class="live-pill">LIVE</span>' : ""}<div class="sub">${fmtDate(m.date)}</div></td>
              <td class="num">${odds(Model.fair(k.H))}</td><td class="num">${odds(Model.fair(k.D))}</td><td class="num">${odds(Model.fair(k.A))}</td>
              <td class="num">${odds(Model.fair(k.ou[2].over))}</td><td class="num">${odds(Model.fair(k.btts))}</td></tr>`;
          }).join("")}
          </tbody></table>
        </div>
      </div>

      <div class="panel">
        <div class="panel-head"><h2>When goals are scored</h2><span class="sub">All ${L.totalGoals} league goals, 15-minute bands</span></div>
        ${L.buckets.map((c, i) => `<div class="hbar-row"><span>${BUCKETS[i]}'</span><div class="bar"><i style="width:${(c / Math.max(...L.buckets)) * 100}%"></i></div><span class="mono">${c} · ${pct(c / L.totalGoals)}</span></div>`).join("")}
      </div>`;
  }
  const kpi = (v, l, d) => `<div class="kpi"><div class="v">${v}</div><div class="l">${l}</div>${d ? `<div class="d">${d}</div>` : ""}</div>`;
  function priorGpm() {
    let gf = 0, p = 0; T.forEach(t => { gf += TEAMS[t].prior.GF; p += TEAMS[t].prior.P; });
    return (gf / p) * 2;
  }

  function insights(res, L, lad, pr) {
    const out = [];
    const card = (cls, tag, t, b) => `<div class="insight ${cls}"><div class="tag">${tag}</div><div class="t">${t}</div><div class="b">${b}</div></div>`;

    // risers / fallers vs last season
    const delta = T.map(t => ({ t, d: FIT.ratings[t].net - PRIOR_FIT.ratings[t].net, xp: preseasonXPts(t, res), pts: lad.find(r => r.t === t).Pts }))
      .sort((a, b) => b.d - a.d);
    const up = delta[0], dn = delta[delta.length - 1];
    out.push(card("", "Rating move", `${TEAMS[up.t].name} up ${sgn(up.d)} goals/game`,
      `${up.pts} pts from games where pre-season ratings expected ${num(up.xp, 1)}. Prices built off last season's numbers will be too long on them.`));
    out.push(card("risk", "Rating move", `${TEAMS[dn.t].name} down ${sgn(dn.d)} goals/game`,
      `${dn.pts} pts against a pre-season expectation of ${num(dn.xp, 1)}. Watch for the market still respecting their reputation.`));

    // value vs market
    const all = upcoming().flatMap(edges).sort((a, b) => b.edge - a.edge);
    if (all.length) {
      const best = all[0];
      out.push(card(best.edge > 0 ? "value" : "", "Model vs market",
        `${badge(best.m.home)}v ${badge(best.m.away)} ${esc(best.sel)} @ ${odds(best.price)}`,
        `Model ${pct(best.p, 1)} vs market implied ${pct(1 / best.price, 1)} → ${sgn(best.edge * 100, 1)}% EV for a backer. ${best.edge > 0 ? "Market price looks too big; expect support here." : "No positive-EV selections at current prices."}`));
      const worst = all[all.length - 1];
      out.push(card("risk", "Market shorter than model",
        `${badge(worst.m.home)}v ${badge(worst.m.away)} ${esc(worst.sel)} @ ${odds(worst.price)}`,
        `Model makes this ${pct(worst.p, 1)} (fair ${odds(1 / worst.p)}). The market has it at ${pct(1 / worst.price, 1)} implied. Either the market knows something (team news) or there is room to lay it.`));
      // line movement
      const mv = upcoming().filter(m => m.odds && m.odds.hOpen && m.odds.h).map(m => ({ m, d: 1 / m.odds.h - 1 / m.odds.hOpen }))
        .sort((a, b) => Math.abs(b.d) - Math.abs(a.d))[0];
      if (mv && Math.abs(mv.d) > 0.005) {
        const o = mv.m.odds;
        out.push(card("", "Line movement", `${badge(mv.m.home)} ${mv.d > 0 ? "shortened" : "drifted"} ${odds(o.hOpen)} → ${odds(o.h)}`,
          `${TEAMS[mv.m.home].name} v ${TEAMS[mv.m.away].name}: home implied probability moved ${sgn(mv.d * 100, 1)} pts since open (away ${odds(o.aOpen)} → ${odds(o.a)}). Model has the home side at ${pct(MK[mv.m.id].H, 1)}.`));
      }
    }

    // goals
    out.push(card("", "Goal timing", `${pct(L.late / L.totalGoals)} of goals arrive after 75'`,
      `${L.late} of ${L.totalGoals}. In-play unders priced off a flat Poisson rate will be too short late in games; consider a time-weighted goal rate.`));
    const overs = upcoming().filter(m => MK[m.id].ou[2].over > 0.6);
    if (overs.length) out.push(card("", "Goals markets", `${overs.length} upcoming fixture${overs.length > 1 ? "s" : ""} rated >60% Over 2.5`,
      overs.map(m => `${m.home} v ${m.away} ${pct(MK[m.id].ou[2].over)}`).join(" · ")));

    // standout team streaks
    const leader = lad[0];
    if (leader.W === leader.P && leader.P >= 3) {
      const p = teamProfile(leader.t, res);
      out.push(card("", "Form", `${TEAMS[leader.t].name}: ${leader.W} from ${leader.P}, ${p.cs} clean sheets`,
        `${leader.GF}-${leader.GA} aggregate. Model still regresses them toward their 2025-26 level (${TEAMS[leader.t].prior.pos}th), so its prices are more cautious than raw form.`));
    }
    const fts = T.map(t => ({ t, p: teamProfile(t, res) })).filter(x => x.p.n >= 2 && x.p.fts / x.p.n >= 0.5);
    if (fts.length) out.push(card("risk", "Failed to score", fts.map(x => `${x.t} ${x.p.fts}/${x.p.n}`).join(" · "),
      "Teams blanking in at least half their games. Check 'to score' and BTTS prices against these."));
    return out;
  }

  /* ── rendering: pricing ──────────────────────────── */
  function renderPricing() {
    const up = upcoming(), mg = state.opts.margin;
    $("#view-pricing").innerHTML = `
      <div class="controls panel">
        <label class="control">Book margin (overround)
          <input type="range" id="margin" min="0" max="0.15" step="0.005" value="${mg}"><output>${pct(mg, 1)}</output></label>
        <div class="note">Fair = 1 / model probability. Our price = fair with the margin applied proportionally across outcomes.
          EV = model probability × market price − 1, from a backer's point of view: positive means the market price is bigger than the model says it should be.</div>
      </div>
      ${up.length ? up.map(fixtureCard).join("") : '<div class="panel">No upcoming fixtures loaded.</div>'}`;
    $("#margin").addEventListener("input", e => {
      state.opts.margin = parseFloat(e.target.value); saveOpts(); renderPricing(); renderOutrights();
    });
    document.querySelectorAll(".fx-head").forEach(h => h.addEventListener("click", () => {
      const id = h.dataset.id; state.open.has(id) ? state.open.delete(id) : state.open.add(id);
      h.parentElement.classList.toggle("open");
    }));
  }

  function fixtureCard(m) {
    const k = MK[m.id], mg = state.opts.margin, o = m.odds;
    const P = p => Model.priced(p, mg);
    const lad = ladder(results()), rk = t => lad.findIndex(r => r.t === t) + 1;
    const form = t => lad.find(r => r.t === t).form.slice(-5).map(x => `<span class="${x}">${x}</span>`).join("");
    const mkt = o ? Model.devig([o.h, o.d, o.a]) : null;
    const row = (label, p, price, nv) => {
      const e = price ? p * price - 1 : NaN;
      return `<tr><td class="l">${label}</td><td class="num">${pct(p, 1)}</td><td class="num">${odds(1 / p)}</td><td class="num"><strong>${odds(P(p))}</strong></td>
        <td class="num">${price ? odds(price) : "—"}</td><td class="num">${nv !== undefined ? pct(nv, 1) : "—"}</td>
        <td class="num ${e > 0 ? "edge-pos" : "edge-neg"}">${isFinite(e) ? sgn(e * 100, 1) + "%" : "—"}</td></tr>`;
    };
    const head = `<tr><th class="l">Sel</th><th>Model</th><th>Fair</th><th>Ours</th><th>Mkt</th><th>Mkt NV</th><th>EV</th></tr>`;
    const oLine = o && k.ou.find(x => x.line === o.ouLine);
    const ouMkt = o && o.over && o.under ? Model.devig([o.over, o.under]) : null;

    const max = Math.max(...k.cs.map(c => c.p));
    let grid = `<div class="hd"></div>${[0, 1, 2, 3, 4, 5].map(j => `<div class="hd">${j}</div>`).join("")}`;
    for (let i = 0; i <= 5; i++) {
      grid += `<div class="hd">${i}</div>`;
      for (let j = 0; j <= 5; j++) {
        const p = k.M[i][j], a = (p / max) * 0.85;
        const col = i > j ? `rgba(34,197,94,${a})` : i < j ? `rgba(56,189,248,${a})` : `rgba(161,161,170,${a})`;
        grid += `<div style="background:${col}" title="${i}-${j}: fair ${odds(1 / p)}">${(p * 100).toFixed(1)}</div>`;
      }
    }

    return `<div class="fx ${state.open.has(m.id) ? "open" : ""}">
      <div class="fx-head" data-id="${m.id}">
        <div class="fx-teams">${teamCell(m.home)} <span class="muted">v</span> ${teamCell(m.away)}
          ${m.status === "in" ? `<span class="live-pill">LIVE ${esc(m.clock || "")} ${m.hg}-${m.ag}</span>` : ""}</div>
        <div class="fx-quick"><span>1 ${odds(P(k.H))}</span><span>X ${odds(P(k.D))}</span><span>2 ${odds(P(k.A))}</span><span>O2.5 ${odds(P(k.ou[2].over))}</span></div>
        <div class="fx-meta">${fmtDate(m.date)}<br>${esc(m.venue || TEAMS[m.home].venue)}${m.note ? ` · ${esc(m.note)}` : ""}</div>
      </div>
      <div class="fx-body">
        ${m.status === "in" ? '<div class="banner warn">In play. Prices below are pre-match model prices and ignore the current score and clock.</div>' : ""}
        <div class="note" style="margin:0 0 12px">Expected goals: <strong class="mono">${num(k.lh)} – ${num(k.la)}</strong> (total ${num(k.lh + k.la)}) ·
          Ladder ${rk(m.home)} v ${rk(m.away)} · Form <span class="form">${form(m.home)}</span> v <span class="form">${form(m.away)}</span>
          ${o ? ` · Market: ${esc(o.provider)}, book ${pct(mkt.book, 1)}` : " · No market odds loaded"}</div>
        <div class="mk-grid">
          <div class="mk"><h4>Match result</h4><table><thead>${head}</thead><tbody>
            ${row(m.home, k.H, o?.h, mkt?.fair[0])}${row("Draw", k.D, o?.d, mkt?.fair[1])}${row(m.away, k.A, o?.a, mkt?.fair[2])}
          </tbody></table>
          ${o && o.hOpen ? `<div class="note">Opened ${odds(o.hOpen)} / ${odds(o.dOpen)} / ${odds(o.aOpen)} → now ${odds(o.h)} / ${odds(o.d)} / ${odds(o.a)}</div>` : ""}</div>

          <div class="mk"><h4>Totals</h4><table><thead><tr><th class="l">Line</th><th>Over</th><th>Fair</th><th>Ours</th><th>Under</th><th>Fair</th><th>Ours</th></tr></thead><tbody>
            ${k.ou.map(x => `<tr><td class="l">${x.line}</td><td class="num">${pct(x.over)}</td><td class="num">${odds(1 / x.over)}</td><td class="num"><strong>${odds(P(x.over))}</strong></td>
              <td class="num">${pct(1 - x.over)}</td><td class="num">${odds(1 / (1 - x.over))}</td><td class="num"><strong>${odds(P(1 - x.over))}</strong></td></tr>`).join("")}
          </tbody></table>
          ${oLine ? `<table style="margin-top:8px"><thead>${head}</thead><tbody>${row(`Over ${o.ouLine}`, oLine.over, o.over, ouMkt.fair[0])}${row(`Under ${o.ouLine}`, 1 - oLine.over, o.under, ouMkt.fair[1])}</tbody></table>` : ""}</div>

          <div class="mk"><h4>Asian handicap (${m.home})</h4><table><thead><tr><th class="l">Line</th><th>Win</th><th>Push</th><th>Fair ${m.home}</th><th>Fair ${m.away}</th></tr></thead><tbody>
            ${k.ah.map(x => `<tr><td class="l">${sgn(x.line, 1)}</td><td class="num">${pct(x.win)}</td><td class="num">${x.push > 0.0005 ? pct(x.push) : "—"}</td>
              <td class="num">${odds(Model.fairAH(x))}</td><td class="num">${odds(x.lose > 0 ? (1 - x.push) / x.lose : Infinity)}</td></tr>`).join("")}
          </tbody></table></div>

          <div class="mk"><h4>Specials</h4><table><thead><tr><th class="l">Market</th><th>Model</th><th>Fair</th><th>Ours</th></tr></thead><tbody>
            ${[["BTTS yes", k.btts], ["BTTS no", 1 - k.btts], [`${m.home} or draw`, k.H + k.D], [`${m.away} or draw`, k.A + k.D],
               [`DNB ${m.home}`, k.dnbH], [`DNB ${m.away}`, k.dnbA], [`${m.home} clean sheet`, k.hCS], [`${m.away} clean sheet`, k.aCS],
               [`${m.home} win to nil`, k.hWtn], [`${m.away} win to nil`, k.aWtn], [`${m.home} over 1.5 goals`, k.hOver15], [`${m.away} over 1.5 goals`, k.aOver15]]
              .map(([l, p]) => `<tr><td class="l">${l}</td><td class="num">${pct(p, 1)}</td><td class="num">${odds(1 / p)}</td><td class="num"><strong>${odds(P(p))}</strong></td></tr>`).join("")}
          </tbody></table></div>

          <div class="mk"><h4>Correct score % (rows ${m.home}, cols ${m.away})</h4><div class="cs-grid">${grid}</div>
            <div class="note">Top: ${k.cs.slice(0, 5).map(c => `${c.h}-${c.a} @ ${odds(P(c.p))}`).join(" · ")}</div></div>
        </div>
      </div>
    </div>`;
  }

  /* ── rendering: ladder ───────────────────────────── */
  function renderLadder() {
    const res = results(), lad = ladder(res);
    $("#view-ladder").innerHTML = `<div class="panel">
      <div class="panel-head"><h2>Ladder</h2><span class="sub">Computed from results. Dashed line = finals cut-off (top ${SEASON.finalsSpots}).</span></div>
      <table><thead><tr><th class="l">#</th><th class="l">Team</th><th>P</th><th>W</th><th>D</th><th>L</th><th>GF</th><th>GA</th><th>GD</th><th>Pts</th>
        <th>PPG</th><th class="l">Form</th><th title="Expected points from these fixtures using pre-season ratings">Pre-season xPts</th><th>+/−</th><th>Rating</th><th>Proj pts</th><th>Top 6</th></tr></thead><tbody>
      ${lad.map((r, i) => {
        const xp = preseasonXPts(r.t, res), s = SIM && SIM.teams[r.t];
        return `<tr class="${i === SEASON.finalsSpots - 1 ? "finals-line" : ""}"><td class="l">${i + 1}</td><td class="l">${teamCell(r.t)}</td>
          <td class="num">${r.P}</td><td class="num">${r.W}</td><td class="num">${r.D}</td><td class="num">${r.L}</td><td class="num">${r.GF}</td><td class="num">${r.GA}</td>
          <td class="num ${r.GD > 0 ? "pos" : r.GD < 0 ? "neg" : ""}">${sgn(r.GD, 0)}</td><td class="num"><strong>${r.Pts}</strong></td>
          <td class="num">${r.P ? num(r.Pts / r.P) : "—"}</td><td class="l"><span class="form">${r.form.slice(-5).map(x => `<span class="${x}">${x}</span>`).join("")}</span></td>
          <td class="num">${num(xp, 1)}</td><td class="num ${r.Pts - xp > 0 ? "pos" : "neg"}">${sgn(r.Pts - xp, 1)}</td>
          <td class="num">${sgn(FIT.ratings[r.t].net)}</td><td class="num">${s ? num(s.xPts, 1) : "…"}</td><td class="num">${s ? pct(s.top6) : "…"}</td></tr>`;
      }).join("")}
      </tbody></table>
      <p class="note">Tiebreakers in order: points, goal difference, goals scored, wins. "+/−" is actual points minus what pre-season ratings expected from the same fixtures.
      Projections come from ${state.opts.sims.toLocaleString()} season simulations (Outrights tab).</p></div>`;
  }

  /* ── rendering: teams ────────────────────────────── */
  function renderTeams() {
    const res = results(), t = state.teamSel, p = teamProfile(t, res), r = FIT.ratings[t], pr = TEAMS[t].prior;
    const ms = res.filter(m => m.home === t || m.away === t).reverse();
    const nxt = upcoming().filter(m => m.home === t || m.away === t).slice(0, 3);
    const rate = (a, n) => (n ? `${a}/${n} · ${pct(a / n)}` : "—");
    const split = (s, l) => `<tr><td class="l">${l}</td><td class="num">${s.P}</td><td class="num">${s.W}-${s.D}-${s.L}</td><td class="num">${s.GF}-${s.GA}</td><td class="num">${s.P ? num((s.W * 3 + s.D) / s.P) : "—"}</td></tr>`;
    const maxB = Math.max(1, ...p.forB, ...p.agB);
    const st = p.stats;

    $("#view-teams").innerHTML = `
      <div class="controls"><label class="control">Team <select id="team-sel">${T.map(x => `<option value="${x}" ${x === t ? "selected" : ""}>${esc(TEAMS[x].name)}</option>`).join("")}</select></label></div>
      <div class="kpis">
        ${kpi(sgn(r.net), "Power rating", `2025-26 basis: ${sgn(r.priorNet)}`)}
        ${kpi(num(r.xgf), "Model goals for / game", `attack ×${num(r.att)}`)}
        ${kpi(num(r.xga), "Model goals against / game", `defence ×${num(r.def)}`)}
        ${kpi(`${pr.pos}${["th", "st", "nd", "rd"][pr.pos % 10 > 3 || [11, 12, 13].includes(pr.pos) ? 0 : pr.pos % 10]}`, "2025-26 finish", `${pr.Pts} pts, ${pr.GF}-${pr.GA}`)}
        ${SIM ? kpi(pct(SIM.teams[t].top6), "Finals chance", `Premiers ${pct(SIM.teams[t].premiers, 1)}`) : ""}
      </div>
      <div class="grid2">
        <div class="panel"><div class="panel-head"><h2>${esc(TEAMS[t].name)}</h2><span class="sub">Coach ${esc(TEAMS[t].coach)} · ${esc(TEAMS[t].venue)}</span></div>
          <table><thead><tr><th class="l">Split</th><th>P</th><th>W-D-L</th><th>Goals</th><th>PPG</th></tr></thead><tbody>${split(p.home, "Home")}${split(p.away, "Away")}</tbody></table>
          <h3>Betting profile</h3>
          <table><tbody>
            <tr><td class="l">Over 2.5</td><td class="num">${rate(p.o25, p.n)}</td></tr>
            <tr><td class="l">Over 1.5</td><td class="num">${rate(p.o15, p.n)}</td></tr>
            <tr><td class="l">BTTS</td><td class="num">${rate(p.btts, p.n)}</td></tr>
            <tr><td class="l">Clean sheets</td><td class="num">${rate(p.cs, p.n)}</td></tr>
            <tr><td class="l">Failed to score</td><td class="num">${rate(p.fts, p.n)}</td></tr>
            <tr><td class="l">Scored first</td><td class="num">${rate(p.sf, p.n)} · ${p.sf ? num(p.sfPts / p.sf) : "—"} PPG</td></tr>
            <tr><td class="l">Conceded first</td><td class="num">${rate(p.cf, p.n)} · ${p.cf ? num(p.cfPts / p.cf) : "—"} PPG</td></tr>
            <tr><td class="l">Led at HT → won</td><td class="num">${p.htLead ? `${p.htW}/${p.htLead}` : "—"}</td></tr>
            <tr><td class="l">Penalties scored</td><td class="num">${p.pens}</td></tr>
          </tbody></table>
          <h3>Match stats ${st.n ? `(${st.n} match${st.n > 1 ? "es" : ""} with data)` : ""}</h3>
          ${st.n ? `<table><tbody>
            <tr><td class="l">Shots for / against per game</td><td class="num">${num(st.shots / st.n, 1)} / ${num(st.shotsA / st.n, 1)}</td></tr>
            <tr><td class="l">On target for / against</td><td class="num">${num(st.sot / st.n, 1)} / ${num(st.sotA / st.n, 1)}</td></tr>
            <tr><td class="l">Corners for / against</td><td class="num">${num(st.corners / st.n, 1)} / ${num(st.cornersA / st.n, 1)}</td></tr>
            <tr><td class="l">Possession</td><td class="num">${num(st.poss / st.n, 1)}%</td></tr>
            ${p.cards.n ? `<tr><td class="l">Cards per game (Y/R)</td><td class="num">${num((p.cards.y + p.cards.r) / p.cards.n, 1)} (${p.cards.y}/${p.cards.r})</td></tr>` : ""}
          </tbody></table>` : '<p class="note">Shot, corner and card data comes from ESPN. Press Sync to load it.</p>'}
        </div>
        <div class="panel"><div class="panel-head"><h2>Goal timing</h2><span class="sub">Green = scored, red = conceded</span></div>
          ${BUCKETS.map((b, i) => `<div class="hbar-row"><span>${b}'</span><div>
            <div class="bar"><i style="width:${(p.forB[i] / maxB) * 100}%;background:var(--pos)"></i></div>
            <div class="bar" style="margin-top:3px"><i style="width:${(p.agB[i] / maxB) * 100}%;background:var(--neg)"></i></div></div>
            <span class="mono">${p.forB[i]} / ${p.agB[i]}</span></div>`).join("")}
          <h3>Results</h3>
          ${ms.map(m => { const isH = m.home === t, o = isH ? m.away : m.home, gf = isH ? m.hg : m.ag, ga = isH ? m.ag : m.hg, res = gf > ga ? "W" : gf === ga ? "D" : "L";
            return `<div class="hbar-row"><span class="sub">${fmtDate(m.date, false)}</span><span>${isH ? "v" : "@"} ${teamCell(o)}</span><span class="form"><span class="${res}">${res}</span> <span class="mono" style="width:auto;background:none;color:var(--text)">${gf}-${ga}</span></span></div>`; }).join("") || '<p class="note">No matches yet.</p>'}
          <h3>Next up</h3>
          ${nxt.map(m => { const k = MK[m.id], isH = m.home === t, win = isH ? k.H : k.A;
            return `<div class="hbar-row"><span class="sub">${fmtDate(m.date, false)}</span><span>${isH ? "v" : "@"} ${teamCell(isH ? m.away : m.home)}</span><span class="mono">${pct(win)} win</span></div>`; }).join("") || '<p class="note">No fixtures loaded.</p>'}
        </div>
      </div>`;
    $("#team-sel").addEventListener("change", e => { state.teamSel = e.target.value; renderTeams(); });
  }

  /* ── rendering: players ──────────────────────────── */
  function renderPlayers() {
    const res = results(), map = {};
    res.forEach(m => m.goals.forEach(g => {
      if (g[4] === "og") return;
      const k = g[0] + "|" + g[1];
      map[k] ||= { t: g[0], name: g[1], g: 0, pen: 0, first: 0, late: 0, matches: new Set() };
      const r = map[k]; r.g++; if (g[4] === "pen") r.pen++; if (g[2] > 75) r.late++; r.matches.add(m.id);
    }));
    res.forEach(m => {
      const f = [...m.goals].sort((a, b) => minKey(a) - minKey(b))[0];
      if (f && f[4] !== "og") { const r = map[f[0] + "|" + f[1]]; if (r) r.first++; }
    });
    const rows = Object.values(map).sort((a, b) => b.g - a.g || a.pen - b.pen || b.first - a.first || a.name.localeCompare(b.name));
    const ogs = res.flatMap(m => m.goals.filter(g => g[4] === "og").map(g => ({ g, m })));
    const L = leagueSummary(res);
    $("#view-players").innerHTML = `<div class="panel">
      <div class="panel-head"><h2>Goalscorers</h2><span class="sub">${L.totalGoals} goals · ${rows.length} scorers</span></div>
      <table><thead><tr><th class="l">#</th><th class="l">Player</th><th class="l">Team</th><th>Goals</th><th>Pens</th><th>Non-pen</th><th>First goal of game</th><th>After 75'</th><th>Games scored in</th><th>Share of team goals</th></tr></thead><tbody>
      ${rows.map((r, i) => { const tg = ladder(res).find(x => x.t === r.t).GF;
        return `<tr><td class="l">${i + 1}</td><td class="l">${esc(r.name)}</td><td class="l">${teamCell(r.t)}</td><td class="num"><strong>${r.g}</strong></td><td class="num">${r.pen}</td>
        <td class="num">${r.g - r.pen}</td><td class="num">${r.first}</td><td class="num">${r.late}</td><td class="num">${r.matches.size}</td><td class="num">${pct(r.g / tg)}</td></tr>`; }).join("")}
      </tbody></table>
      ${ogs.length ? `<p class="note">Own goals (credited to the benefiting team): ${ogs.map(({ g, m }) => `${esc(g[1])} (${m.home} v ${m.away}, ${g[2]}')`).join(" · ")}</p>` : ""}
      <p class="note">Anytime-scorer pricing tip: a player's share of team goals × the team's expected goals in a fixture (Pricing tab) gives a quick λ for that player. With three rounds played, shrink shares heavily toward the squad average.</p></div>`;
  }

  /* ── rendering: outrights ────────────────────────── */
  function renderOutrights() {
    const el = $("#view-outrights");
    if (!SIM) { el.innerHTML = '<div class="panel">Simulating season…</div>'; return; }
    const mg = state.opts.margin, lad = ladder(results());
    const rows = T.map(t => ({ t, ...SIM.teams[t], pts: lad.find(r => r.t === t).Pts })).sort((a, b) => b.premiers - a.premiers || b.xPts - a.xPts);
    const o = p => (p > 0.0005 ? odds(Model.priced(p, mg)) : "500+");
    el.innerHTML = `<div class="panel">
      <div class="panel-head"><h2>Season simulation</h2><span class="sub">${SIM.sims.toLocaleString()} sims · our prices include ${pct(mg, 1)} margin per selection</span></div>
      <table><thead><tr><th class="l">Team</th><th>Pts now</th><th>Proj pts</th><th>Avg pos</th><th>Premiers</th><th>Price</th><th>Top 2</th><th>Price</th><th>Top 6</th><th>Price</th><th>Last</th><th>Price</th><th class="l">Finish distribution</th></tr></thead><tbody>
      ${rows.map(r => `<tr><td class="l">${teamCell(r.t)}</td><td class="num">${r.pts}</td><td class="num">${num(r.xPts, 1)}</td><td class="num">${num(r.xPos, 1)}</td>
        <td class="num">${pct(r.premiers, 1)}</td><td class="num"><strong>${o(r.premiers)}</strong></td>
        <td class="num">${pct(r.top2, 1)}</td><td class="num">${o(r.top2)}</td>
        <td class="num">${pct(r.top6, 1)}</td><td class="num">${o(r.top6)}</td>
        <td class="num">${pct(r.spoon, 1)}</td><td class="num">${o(r.spoon)}</td>
        <td class="l">${dist(r.dist)}</td></tr>`).join("")}
      </tbody></table>
      <p class="note">The full 2026-27 draw is not loaded, so the simulator plays every home/away pairing not yet seen once, then fills each club's 4 extra rounds with random opponents each run (${SIM.extraGames} games per season).
      Known fixtures are used where available. Ratings stay fixed through the simulated season, which slightly understates the spread of outcomes; widen prices on long shots.
      Premiership is the regular-season title. The Championship (Grand Final) is not modelled.</p></div>`;
  }
  function dist(d) {
    const max = Math.max(...d);
    return `<span style="display:inline-flex;gap:1px;align-items:flex-end;height:22px">${d.map((p, i) =>
      `<i title="${i + 1}: ${pct(p, 1)}" style="display:inline-block;width:6px;height:${Math.max(1, (p / max) * 22)}px;background:${i < SEASON.finalsSpots ? "var(--accent)" : "#52525b"}"></i>`).join("")}</span>`;
  }

  /* ── rendering: results ──────────────────────────── */
  function renderResults() {
    const res = results().reverse();
    const off = postponed();
    $("#view-results").innerHTML = `<div class="panel">
      <div class="panel-head"><h2>Results</h2><span class="sub">${res.length} matches · goal timeline, HT score</span></div>
      ${off.length ? `<div class="banner warn">Postponed: ${off.map(m => `${m.home} v ${m.away}`).join(", ")}</div>` : ""}
      ${res.map(m => {
        const [hh, ha] = htScore(m);
        const sc = g => `${esc(g[1])} ${g[2]}'${g[3] ? "+" + g[3] : ""}${g[4] === "pen" ? " (pen)" : g[4] === "og" ? " (og)" : ""}`;
        const tl = m.goals.map(g => { const x = Math.min(100, ((g[2] + Math.min(g[3] || 0, 5)) / 95) * 100), t = g[0];
          return `<span class="g" style="left:${x}%;background:${TEAMS[t].bg};color:${TEAMS[t].fg}" title="${sc(g)}">${g[2]}</span>`; }).join("");
        return `<div class="result-row"><div class="date sub">${fmtDate(m.date, false)}${m.att ? `<br>${m.att.toLocaleString()} att` : ""}</div>
          <div class="team-cell r">${esc(TEAMS[m.home].short)} ${badge(m.home)}</div>
          <div class="score">${m.hg} – ${m.ag}<div class="sub">HT ${hh}-${ha}</div></div>
          <div class="team-cell">${badge(m.away)}${esc(TEAMS[m.away].short)}</div>
          <div style="grid-column:1/-1"><div class="timeline"><span class="ht"></span>${tl}</div>
          <div class="scorers">${m.goals.filter(g => g[0] === m.home).map(sc).join(", ") || "—"} | ${m.goals.filter(g => g[0] === m.away).map(sc).join(", ") || "—"}${m.stats ? ` · Shots ${m.stats.home.shots}-${m.stats.away.shots} (SOT ${m.stats.home.sot}-${m.stats.away.sot})` : ""}</div></div></div>`;
      }).join("")}</div>`;
  }

  /* ── rendering: model ────────────────────────────── */
  function renderModel() {
    const o = state.opts;
    const slider = (id, label, min, max, step, val, fmt) =>
      `<label class="control">${label}<input type="range" data-opt="${id}" min="${min}" max="${max}" step="${step}" value="${val}"><output>${fmt(val)}</output></label>`;
    const rows = T.map(t => ({ t, ...FIT.ratings[t], p: PRIOR_FIT.ratings[t] })).sort((a, b) => b.net - a.net);
    $("#view-model").innerHTML = `
      <div class="panel"><div class="panel-head"><h2>Model settings</h2><button class="btn" id="reset-opts">Reset defaults</button></div>
        <div class="controls">
          ${slider("priorWeight", "Prior weight (matches)", 0, 20, 1, o.priorWeight, v => v)}
          ${slider("priorRegress", "Regress 2025-26 to mean", 0, 1, 0.05, o.priorRegress, v => pct(+v))}
          ${slider("homeAdv", "Home advantage", 0, 0.5, 0.01, o.homeAdv, v => pct(+v))}
          ${slider("rho", "Dixon-Coles ρ", -0.2, 0.1, 0.01, o.rho, v => (+v).toFixed(2))}
          <label class="control">Simulations <select data-opt="sims">${[2000, 10000, 25000].map(n => `<option ${n === o.sims ? "selected" : ""} value="${n}">${n.toLocaleString()}</option>`).join("")}</select></label>
        </div>
        <p class="note">Changes reprice every fixture and rerun the season simulation. Settings are saved in this browser.</p></div>

      <div class="panel"><div class="panel-head"><h2>Team ratings</h2><span class="sub">League base rate ${num(FIT.base)} goals per team per game</span></div>
        <table><thead><tr><th class="l">Team</th><th>Attack</th><th>Defence</th><th>xGF</th><th>xGA</th><th>Net</th><th>Pre-season net</th><th>Change</th></tr></thead><tbody>
        ${rows.map(r => `<tr><td class="l">${teamCell(r.t)}</td><td class="num">${num(r.att)}</td><td class="num">${num(r.def)}</td><td class="num">${num(r.xgf)}</td><td class="num">${num(r.xga)}</td>
          <td class="num"><strong>${sgn(r.net)}</strong></td><td class="num">${sgn(r.p.net)}</td><td class="num ${r.net - r.p.net >= 0 ? "pos" : "neg"}">${sgn(r.net - r.p.net)}</td></tr>`).join("")}
        </tbody></table></div>

      <div class="panel"><h2>Method</h2>
        <p class="note"><strong>Ratings.</strong> Each club has an attack and a defence multiplier. Expected home goals = base × home attack × away defence × √(1+home advantage); away goals use the inverse home factor.
        Ratings are fitted by iterating the Poisson maximum-likelihood update over this season's results, so they adjust for opponent strength.</p>
        <p class="note"><strong>Prior.</strong> Each team starts with "prior weight" pseudo-matches at its 2025-26 scoring and conceding rates, regressed toward the league average.
        As real matches accumulate they outweigh the prior. Three rounds in, the prior still carries most of the weight, which is deliberate: early-season tables are noisy.</p>
        <p class="note"><strong>Prices.</strong> A Dixon-Coles adjusted bivariate Poisson score matrix (0-10 goals each side) gives every market: 1X2, totals, BTTS, Asian handicaps, clean sheets, correct score.
        Our price applies the margin proportionally (implied probability × (1 + margin)).</p>
        <p class="note"><strong>Not modelled.</strong> Team news, injuries, suspensions, weather, travel (e.g. trans-Tasman trips), fixture congestion and in-play state. The model uses goals only. Shots-based (xG) ratings would be more stable this early in the season, but full shot data isn't available for every match.</p>
        <p class="note"><strong>Data.</strong> Sync reads ESPN's public scoreboard feed (results, goal events, cards, team stats, DraftKings odds with open/current lines). If it fails, the dashboard falls back to the snapshot in data.js, captured ${fmtDate(SNAPSHOT_AT)} and cross-checked against the Wikipedia ladder.</p>
      </div>`;
    document.querySelectorAll("[data-opt]").forEach(inp => inp.addEventListener("change", e => {
      const k = e.target.dataset.opt; state.opts[k] = parseFloat(e.target.value); saveOpts(); recompute(); renderAll();
    }));
    document.querySelectorAll("input[data-opt]").forEach(inp => inp.addEventListener("input", e => {
      e.target.nextElementSibling.textContent = { priorWeight: v => v, priorRegress: v => pct(+v), homeAdv: v => pct(+v), rho: v => (+v).toFixed(2) }[e.target.dataset.opt](e.target.value);
    }));
    $("#reset-opts").addEventListener("click", () => { state.opts = { ...Model.DEFAULTS }; saveOpts(); recompute(); renderAll(); });
  }

  /* ── orchestration ───────────────────────────────── */
  function renderAll() {
    renderOverview(); renderPricing(); renderLadder(); renderTeams(); renderPlayers(); renderOutrights(); renderResults(); renderModel();
  }

  function setSync(cls, text) {
    $("#sync-dot").className = "sync-dot " + cls;
    $("#sync-text").textContent = text;
  }

  function applySync(payload) {
    const done = payload.matches.filter(m => m.status === "post").length;
    const snapDone = SNAPSHOT_MATCHES.filter(m => m.status === "post").length;
    if (done < snapDone) return false; // feed incomplete; keep the verified snapshot
    state.matches = payload.matches; state.source = "espn"; state.dataAt = payload.at;
    return true;
  }

  async function doSync() {
    setSync("busy", "Syncing…");
    try {
      const payload = await Sync.run((d, n) => setSync("busy", `Syncing ${d}/${n}`));
      if (!applySync(payload)) throw new Error("ESPN feed returned fewer results than the snapshot");
      recompute(); renderAll();
      const live = upcoming().some(m => m.status === "in");
      setSync("ok", `ESPN · ${new Intl.DateTimeFormat("en-AU", { timeZone: TZ, hour: "numeric", minute: "2-digit" }).format(new Date(payload.at))}${live ? " · live" : ""}`);
      clearTimeout(state.refreshTimer);
      if (live) state.refreshTimer = setTimeout(doSync, 90_000);
    } catch (err) {
      console.warn("Sync failed:", err);
      setSync("err", state.source === "espn" ? "Sync failed · using last sync" : "Offline · snapshot 31 Oct");
    }
  }

  function init() {
    const c = Sync.cached();
    if (c && Date.parse(c.at) > Date.parse(SNAPSHOT_AT)) applySync(c);
    recompute(); renderAll();
    setSync(state.source === "espn" ? "ok" : "", state.source === "espn" ? "Cached ESPN data" : "Snapshot 31 Oct");

    document.querySelectorAll(".tab").forEach(b => b.addEventListener("click", () => {
      document.querySelectorAll(".tab").forEach(x => x.classList.toggle("active", x === b));
      document.querySelectorAll(".view").forEach(v => v.classList.toggle("active", v.id === "view-" + b.dataset.view));
      window.scrollTo({ top: 0 });
    }));
    $("#btn-sync").addEventListener("click", doSync);
    doSync();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
