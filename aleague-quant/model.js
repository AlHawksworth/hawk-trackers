/* Pricing model: opponent-adjusted Poisson ratings with a prior from last season,
 * Dixon-Coles low-score correction, derived markets and a season Monte Carlo. */
const Model = (() => {
  const DEFAULTS = {
    priorWeight: 8,      // pseudo-matches of 2025-26 form each team starts with
    priorRegress: 0.35,  // pull last season's ratings 35% toward average (off-season turnover)
    homeAdv: 0.18,       // home/away scoring ratio - 1 (A-League long-run ~1.15-1.25)
    rho: -0.08,          // Dixon-Coles dependence for 0-0 / 1-0 / 0-1 / 1-1
    margin: 0.06,        // overround applied to trading prices
    sims: 10000
  };

  const codes = () => Object.keys(TEAMS);

  /* ── Ratings ─────────────────────────────────────────── */
  function fit(results, opts) {
    const o = { ...DEFAULTS, ...opts };
    const T = codes();
    const H = Math.sqrt(1 + o.homeAdv), A = 1 / H;

    let pGF = 0, pP = 0;
    T.forEach(t => { pGF += TEAMS[t].prior.GF; pP += TEAMS[t].prior.P; });
    const priorAvg = pGF / pP;
    const priorAtt = {}, priorDef = {};
    T.forEach(t => {
      const p = TEAMS[t].prior;
      priorAtt[t] = 1 + (1 - o.priorRegress) * ((p.GF / p.P) / priorAvg - 1);
      priorDef[t] = 1 + (1 - o.priorRegress) * ((p.GA / p.P) / priorAvg - 1);
    });

    const curGoals = results.reduce((s, m) => s + m.hg + m.ag, 0);
    const curN = results.length * 2;
    const PRIOR_GAMES = 60; // league-wide scoring prior, in team-games
    const base = (priorAvg * PRIOR_GAMES + curGoals) / (PRIOR_GAMES + curN);

    const att = { ...priorAtt }, def = { ...priorDef };
    const K = o.priorWeight;
    for (let it = 0; it < 80; it++) {
      const nAtt = {}, nDef = {};
      T.forEach(t => {
        let aNum = K * base * priorAtt[t], aDen = K * base;
        let dNum = K * base * priorDef[t], dDen = K * base;
        results.forEach(m => {
          if (m.home === t) {
            aNum += m.hg; aDen += base * def[m.away] * H;
            dNum += m.ag; dDen += base * att[m.away] * A;
          } else if (m.away === t) {
            aNum += m.ag; aDen += base * def[m.home] * A;
            dNum += m.hg; dDen += base * att[m.home] * H;
          }
        });
        nAtt[t] = aNum / aDen; nDef[t] = dNum / dDen;
      });
      const ma = mean(Object.values(nAtt)), md = mean(Object.values(nDef));
      T.forEach(t => { att[t] = nAtt[t] / ma; def[t] = nDef[t] / md; });
    }

    const ratings = {};
    T.forEach(t => {
      ratings[t] = {
        att: att[t], def: def[t],
        xgf: base * att[t], xga: base * def[t],          // per game vs average opponent, neutral venue
        net: base * (att[t] - def[t]),
        priorNet: priorAvg * (priorAtt[t] - priorDef[t])
      };
    });
    return { ratings, base, H, A, opts: o };
  }

  function lambdas(fitRes, home, away) {
    const r = fitRes.ratings;
    return {
      lh: fitRes.base * r[home].att * r[away].def * fitRes.H,
      la: fitRes.base * r[away].att * r[home].def * fitRes.A
    };
  }

  /* ── Score matrix & markets ─────────────────────────── */
  const MAXG = 10;
  function pois(k, l) { let p = Math.exp(-l); for (let i = 1; i <= k; i++) p *= l / i; return p; }

  function matrix(lh, la, rho) {
    const M = []; let tot = 0;
    for (let i = 0; i <= MAXG; i++) {
      M[i] = [];
      for (let j = 0; j <= MAXG; j++) {
        let p = pois(i, lh) * pois(j, la);
        if (i === 0 && j === 0) p *= 1 - lh * la * rho;
        else if (i === 0 && j === 1) p *= 1 + lh * rho;
        else if (i === 1 && j === 0) p *= 1 + la * rho;
        else if (i === 1 && j === 1) p *= 1 - rho;
        M[i][j] = Math.max(p, 0); tot += M[i][j];
      }
    }
    for (let i = 0; i <= MAXG; i++) for (let j = 0; j <= MAXG; j++) M[i][j] /= tot;
    return M;
  }

  function sumWhere(M, f) {
    let s = 0;
    for (let i = 0; i <= MAXG; i++) for (let j = 0; j <= MAXG; j++) if (f(i, j)) s += M[i][j];
    return s;
  }

  function markets(lh, la, rho) {
    const M = matrix(lh, la, rho);
    const S = f => sumWhere(M, f);
    const H = S((i, j) => i > j), D = S((i, j) => i === j), A = S((i, j) => i < j);
    const ou = [0.5, 1.5, 2.5, 3.5, 4.5].map(l => ({ line: l, over: S((i, j) => i + j > l) }));
    const btts = S((i, j) => i > 0 && j > 0);
    // Asian handicap, home perspective. Returns win / push / lose probabilities.
    const ah = [-1.5, -1, -0.5, 0, 0.5, 1, 1.5].map(line => {
      const win = S((i, j) => i - j + line > 0), push = S((i, j) => i - j + line === 0);
      return { line, win, push, lose: 1 - win - push };
    });
    const cs = [];
    for (let i = 0; i <= 5; i++) for (let j = 0; j <= 5; j++) cs.push({ h: i, a: j, p: M[i][j] });
    cs.sort((x, y) => y.p - x.p);
    return {
      M, lh, la, H, D, A, ou, btts, ah, cs,
      hCS: S((i, j) => j === 0), aCS: S((i, j) => i === 0),
      hWtn: S((i, j) => i > 0 && j === 0), aWtn: S((i, j) => j > 0 && i === 0),
      hOver15: S(i => i > 1.5), aOver15: S((i, j) => j > 1.5),
      dnbH: H / (H + A), dnbA: A / (H + A)
    };
  }

  /* fair decimal odds; for AH lines with a push the stake is returned on the push */
  const fair = p => (p > 0 ? 1 / p : Infinity);
  const fairAH = x => (x.win > 0 ? (1 - x.push) / x.win : Infinity);
  /* proportional margin: each outcome's implied probability scaled by (1 + margin) */
  const priced = (p, m) => (p > 0 ? 1 / (p * (1 + m)) : Infinity);

  /* ── Market odds helpers ───────────────────────────── */
  function americanToDecimal(s) {
    const n = parseFloat(String(s).replace("+", ""));
    if (!isFinite(n) || n === 0) return null;
    return n > 0 ? 1 + n / 100 : 1 + 100 / Math.abs(n);
  }
  function devig(prices) {
    const imp = prices.map(o => (o ? 1 / o : 0));
    const book = imp.reduce((a, b) => a + b, 0);
    return { book, overround: book - 1, fair: imp.map(p => p / book) };
  }

  /* ── Season Monte Carlo ─────────────────────────────── */
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function samplePois(l, r) {
    const L = Math.exp(-l); let k = 0, p = 1;
    do { k++; p *= r(); } while (p > L);
    return k - 1;
  }

  /* The full 2026-27 draw isn't in the snapshot, so the remaining schedule is
   * rebuilt from the format: every ordered home/away pair once (22 games each),
   * plus 4 extra games per team drawn at random each simulation. Known fixtures
   * are used where we have them. */
  function remainingSchedule(results, upcoming) {
    const T = codes();
    const seen = new Set();
    const known = [];
    [...results, ...upcoming].forEach(m => {
      const k = m.home + ">" + m.away;
      if (!seen.has(k)) seen.add(k);
    });
    upcoming.forEach(m => known.push([m.home, m.away]));
    const rr = [];
    T.forEach(h => T.forEach(a => { if (h !== a && !seen.has(h + ">" + a)) rr.push([h, a]); }));
    const count = {};
    T.forEach(t => (count[t] = 0));
    [...results, ...upcoming].forEach(m => { count[m.home]++; count[m.away]++; });
    rr.forEach(([h, a]) => { count[h]++; count[a]++; });
    const extras = {};
    T.forEach(t => (extras[t] = Math.max(0, SEASON.matchesPerTeam - count[t])));
    return { fixed: [...known, ...rr], extras };
  }

  function pairExtras(extras, r) {
    const slots = [];
    Object.entries(extras).forEach(([t, n]) => { for (let i = 0; i < n; i++) slots.push(t); });
    for (let attempt = 0; attempt < 50; attempt++) {
      for (let i = slots.length - 1; i > 0; i--) {
        const j = Math.floor(r() * (i + 1)); [slots[i], slots[j]] = [slots[j], slots[i]];
      }
      let ok = true;
      for (let i = 0; i + 1 < slots.length; i += 2) if (slots[i] === slots[i + 1]) { ok = false; break; }
      if (ok) break;
    }
    const out = [];
    for (let i = 0; i + 1 < slots.length; i += 2) {
      if (slots[i] !== slots[i + 1]) out.push(r() < 0.5 ? [slots[i], slots[i + 1]] : [slots[i + 1], slots[i]]);
    }
    return out;
  }

  function simulate(fitRes, results, upcoming, nSims, seed = 20261031) {
    const T = codes();
    const r = rng(seed);
    const { fixed, extras } = remainingSchedule(results, upcoming);
    const lamCache = {};
    const lam = (h, a) => (lamCache[h + a] ||= lambdas(fitRes, h, a));

    const base = {};
    T.forEach(t => (base[t] = { pts: 0, gd: 0, gf: 0 }));
    results.forEach(m => {
      const h = base[m.home], a = base[m.away];
      h.gf += m.hg; a.gf += m.ag; h.gd += m.hg - m.ag; a.gd += m.ag - m.hg;
      if (m.hg > m.ag) h.pts += 3; else if (m.hg < m.ag) a.pts += 3; else { h.pts++; a.pts++; }
    });

    const pos = {}, ptsSum = {};
    T.forEach(t => { pos[t] = new Array(T.length).fill(0); ptsSum[t] = 0; });

    for (let s = 0; s < nSims; s++) {
      const tab = {};
      T.forEach(t => (tab[t] = { ...base[t], t, tie: r() }));
      const games = fixed.concat(pairExtras(extras, r));
      for (const [h, a] of games) {
        const { lh, la } = lam(h, a);
        const hg = samplePois(lh, r), ag = samplePois(la, r);
        const th = tab[h], ta = tab[a];
        th.gf += hg; ta.gf += ag; th.gd += hg - ag; ta.gd += ag - hg;
        if (hg > ag) th.pts += 3; else if (hg < ag) ta.pts += 3; else { th.pts++; ta.pts++; }
      }
      const order = Object.values(tab).sort((x, y) => y.pts - x.pts || y.gd - x.gd || y.gf - x.gf || y.tie - x.tie);
      order.forEach((row, i) => { pos[row.t][i]++; ptsSum[row.t] += row.pts; });
    }

    const out = {};
    T.forEach(t => {
      const p = pos[t].map(c => c / nSims);
      out[t] = {
        dist: p,
        premiers: p[0],
        top2: p[0] + p[1],
        top6: p.slice(0, SEASON.finalsSpots).reduce((a, b) => a + b, 0),
        spoon: p[T.length - 1],
        xPts: ptsSum[t] / nSims,
        xPos: p.reduce((s, v, i) => s + v * (i + 1), 0)
      };
    });
    return { teams: out, sims: nSims, scheduled: fixed.length, extraGames: Object.values(extras).reduce((a, b) => a + b, 0) / 2 };
  }

  function mean(a) { return a.reduce((s, x) => s + x, 0) / a.length; }

  return { DEFAULTS, fit, lambdas, markets, fair, fairAH, priced, americanToDecimal, devig, simulate, remainingSchedule };
})();
