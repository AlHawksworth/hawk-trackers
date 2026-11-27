// Temporary verification harness (deleted after use).
const fs = require("fs"), vm = require("vm"), path = require("path");
const ctx = { console, Math, Date, JSON, Object, Array, Set, Intl, setTimeout, localStorage: { getItem: () => null, setItem() {} } };
vm.createContext(ctx);
for (const f of ["data.js", "model.js", "sync.js"]) vm.runInContext(fs.readFileSync(path.join(__dirname, f), "utf8") + "\nthis.TEAMS=TEAMS;this.SNAPSHOT_MATCHES=SNAPSHOT_MATCHES;this.Model=Model;this.SEASON=SEASON;", ctx, { filename: f });
// app.js syntax only
new vm.Script(fs.readFileSync(path.join(__dirname, "app.js"), "utf8"), { filename: "app.js" });

const { Model, SNAPSHOT_MATCHES: M } = ctx;
const res = M.filter(m => m.status === "post");
const up = M.filter(m => m.status === "pre" || m.status === "in");
// ladder check vs Wikipedia
const tab = {};
Object.keys(ctx.TEAMS).forEach(t => (tab[t] = { P: 0, GF: 0, GA: 0, Pts: 0 }));
res.forEach(m => { const h = tab[m.home], a = tab[m.away]; h.P++; a.P++; h.GF += m.hg; h.GA += m.ag; a.GF += m.ag; a.GA += m.hg;
  if (m.hg > m.ag) h.Pts += 3; else if (m.hg < m.ag) a.Pts += 3; else { h.Pts++; a.Pts++; }
  const gh = m.goals.filter(g => g[0] === m.home).length, ga = m.goals.filter(g => g[0] === m.away).length;
  if (gh !== m.hg || ga !== m.ag) console.log("GOAL MISMATCH", m.id); });
const wiki = { WEL: [3, 7, 1, 9], WSW: [2, 5, 2, 4], MAC: [2, 3, 2, 4], BRI: [2, 3, 2, 4], SYD: [3, 3, 3, 4], AUC: [3, 6, 7, 4], MCY: [3, 4, 5, 4], NEW: [3, 3, 6, 2], MVC: [2, 2, 3, 1], CCM: [2, 2, 4, 1], ADL: [1, 1, 2, 0], PER: [2, 2, 4, 0] };
let ok = true;
for (const [t, [P, GF, GA, Pts]] of Object.entries(wiki)) { const r = tab[t]; if (r.P !== P || r.GF !== GF || r.GA !== GA || r.Pts !== Pts) { ok = false; console.log("LADDER MISMATCH", t, r); } }
console.log("ladder matches wikipedia:", ok, "matches", res.length, "goals", res.reduce((s, m) => s + m.hg + m.ag, 0));

const fit = Model.fit(res, {});
console.log("base", fit.base.toFixed(3));
Object.entries(fit.ratings).sort((a, b) => b[1].net - a[1].net).forEach(([t, r]) => console.log(t, r.att.toFixed(2), r.def.toFixed(2), r.net.toFixed(2)));
up.forEach(m => { const { lh, la } = Model.lambdas(fit, m.home, m.away); const k = Model.markets(lh, la, -0.08);
  const sum = k.H + k.D + k.A;
  console.log(m.home, "v", m.away, lh.toFixed(2), la.toFixed(2), "H", (1 / k.H).toFixed(2), "D", (1 / k.D).toFixed(2), "A", (1 / k.A).toFixed(2), "O2.5", (k.ou[2].over * 100).toFixed(0) + "%", "sum", sum.toFixed(4)); });
const rs = Model.remainingSchedule(res, up);
console.log("remaining fixed", rs.fixed.length, "extras", JSON.stringify(rs.extras), "total season", res.length + rs.fixed.length + Object.values(rs.extras).reduce((a, b) => a + b, 0) / 2);
const t0 = Date.now(); const sim = Model.simulate(fit, res, up, 10000); console.log("sim ms", Date.now() - t0);
let s1 = 0, s6 = 0; Object.entries(sim.teams).forEach(([t, s]) => { s1 += s.premiers; s6 += s.top6; console.log(t, (s.premiers * 100).toFixed(1), (s.top6 * 100).toFixed(1), s.xPts.toFixed(1)); });
console.log("sum premiers", s1.toFixed(3), "sum top6", s6.toFixed(3));
console.log("am->dec", Model.americanToDecimal("-230").toFixed(3), Model.americanToDecimal("+550"));
