/* Energy-Based Memory for JEPA World Models: the page's figures. Every element with data-w="<name>" becomes the widget of that name. */
(() => {
  "use strict";
  const ROOT = document.currentScript.src.replace(/main\.js.*$/, "");
  const NAME = { ours: "Energy-based memory (ours)", emptied: "Ours, memory emptied", none: "No memory", ctx: "Full context", gru: "GRU", ssm: "State-space model",
    rmt: "Recurrent memory transformer", slots: "Key-value slots", titans: "Titans-style" };
  const SHORT = { ...NAME, ours: "Ours", emptied: "Ours, emptied", rmt: "RMT", ssm: "State-space" };
  const COLOR = { ours: "#1f5aa6", emptied: "#7fa7d9", none: "#7d858e", ctx: "#d9730d", gru: "#9c755f", ssm: "#a23b72", rmt: "#8e5aa8", slots: "#a87b00", titans: "#1b9e77" };
  const ORDER = ["ours", "none", "ctx", "gru", "ssm", "rmt", "slots", "titans", "emptied"];
  const INK = "#222831", SOFT = "#5b6470", WALL = "#18191c", FLOOR = "#f4f5f1", TUNNEL = "#3e5e70", RED = "#d5262d", STAR = "#f0a800";
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const cache = {};
  const load = (f) => (cache[f] ||= fetch(ROOT + "data/" + f + "?v=1").then((r) => { if (!r.ok) throw Error(f); return r.json(); }));
  const image = (f) => (cache[f] ||= new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = ROOT + "data/" + f + "?v=1"; }));
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const at = (P, t) => [P[2 * t] / 10, P[2 * t + 1] / 10];

  /* ------------------------------------------------------------------ canvas basics (units: the 224 px of a frame) */
  function board(parent, label, w = 224, h = 224) {
    const c = el("canvas"); c.width = w * 2; c.height = h * 2; c.style.aspectRatio = w + "/" + h; c.setAttribute("role", "img"); c.setAttribute("aria-label", label); parent.append(c);
    return () => { // -> a context in frame units, at the screen's own resolution
      const W = Math.round((c.clientWidth || w) * Math.min(devicePixelRatio || 1, 2.5));
      if (Math.abs(c.width - W) > 1) { c.width = W; c.height = Math.round((W * h) / w); }
      const g = c.getContext("2d"); g.setTransform(c.width / w, 0, 0, c.width / w, 0, 0); g.lineJoin = g.lineCap = "round"; return g;
    };
  }
  const disc = (g, x, y, r, fill, stroke, w = 1) => { g.beginPath(); g.arc(x, y, r, 0, 7); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = w; g.stroke(); } };
  function star(g, x, y, r) {
    g.beginPath();
    for (let i = 0; i < 10; i++) { const q = i % 2 ? 0.46 * r : r, a = (i * Math.PI) / 5; g.lineTo(x + q * Math.sin(a), y - q * Math.cos(a)); }
    g.closePath(); g.fillStyle = STAR; g.fill(); g.strokeStyle = INK; g.lineWidth = 1; g.stroke();
  }
  const text = (g, s, x, y, px, fill, weight = 700, align = "center") => { g.font = `${weight} ${px}px "Google Sans", "Noto Sans", Arial, sans-serif`; g.textAlign = align; g.textBaseline = "middle"; g.fillStyle = fill; g.fillText(s, x, y); };
  function agent(g, x, y, r = 6) { disc(g, x, y, r, RED, "#5b0f13", 1); disc(g, x - r / 3, y - r / 3, r / 4.5, "#ffd9d6"); }

  /* ------------------------------------------------------------------ Tunnel Rooms */
  const inRoom = (L, x, y) => L.rooms.findIndex(([a, b, w, h]) => x >= a && x <= a + w && y >= b && y <= b + h);
  function rooms(g, L) { g.fillStyle = WALL; g.fillRect(0, 0, 224, 224); g.fillStyle = FLOOR; for (const r of L.rooms) g.fillRect(...r); }
  const tunnels = (g, L) => { g.fillStyle = TUNNEL; for (const [x, y] of L.ends) g.fillRect(x - L.marker / 2, y - L.marker / 2, L.marker, L.marker); };
  function secret(g, L, goal, alpha) { // which tunnel leads where: drawn for the reader, never in the frame
    const n = L.pairing.length; g.save(); g.globalAlpha = alpha;
    L.pairing.forEach((leaf, i) => {
      const [x, y] = L.ends[i], [u, v] = L.ends[n + leaf], right = leaf === goal; g.strokeStyle = right ? STAR : "#8fa3b0"; g.lineWidth = right ? 3 : 1.6; g.setLineDash(right ? [] : [4, 4]);
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo((x + u) / 2 + (v - y) * 0.16, (y + v) / 2 - (u - x) * 0.16, u, v); g.stroke();
    });
    g.restore();
  }
  function crossings(L, P) { // the hub tunnels an episode enters: [env step, tunnel, its order or 0 when entered before]
    const n = L.pairing.length, seen = [], out = []; let room = inRoom(L, ...at(P, 0));
    for (let t = 1; t < P.length / 2; t++) {
      const now = inRoom(L, ...at(P, t));
      if (now !== room && now >= 0) {
        if (room === 0) { // the leaf room holding this position names the tunnel
          let leaf = 0, d = 1e9; for (let j = 0; j < n; j++) if (inRoom(L, ...L.ends[n + j]) === now) { leaf = j; d = 0; }
          const h = L.pairing.indexOf(leaf); out.push([t, h, seen.includes(h) ? 0 : seen.push(h)]);
        }
        room = now;
      }
    }
    return out;
  }
  function trail(g, P, t, color, recent = 70) {
    const n = Math.floor(t);
    for (const [from, to, alpha] of [[1, n - recent, 0.38], [Math.max(1, n - recent + 1), n, 1]]) {
      g.beginPath(); g.strokeStyle = color; g.globalAlpha = alpha; g.lineWidth = 2;
      for (let i = from; i <= to; i++) { const [x, y] = at(P, i - 1), [u, v] = at(P, i); if (Math.hypot(u - x, v - y) < 12) { g.moveTo(x, y); g.lineTo(u, v); } }
      g.stroke();
    }
    g.globalAlpha = 1;
  }
  function spot(P, t) { const n = P.length / 2 - 1, i = Math.min(Math.floor(t), n), a = t - i, p = at(P, i); if (i >= n) return at(P, n); const q = at(P, i + 1); return Math.hypot(q[0] - p[0], q[1] - p[1]) < 12 ? [p[0] + a * (q[0] - p[0]), p[1] + a * (q[1] - p[1])] : p; }
  function tunnelFilm(g, L, f, t, color, hidden = 0) {
    const n = f.path.length / 2 - 1; t = Math.min(t, n);
    rooms(g, L); if (hidden) secret(g, L, L.leaf, hidden); trail(g, f.path, t, color); tunnels(g, L); star(g, ...L.target, 9.5);
    const count = {}; let again = 0;
    for (const [s, h, k] of f.cross) if (s <= t) { count[h] ||= [k, 0, 0]; if (!k) { count[h][1]++; again++; count[h][2] = s; } }
    for (const h in count) {
      const [x, y] = L.ends[h], [k, more, last] = count[h], r = L.marker > 14 ? 10 : 8, hot = more && t - last < 14;
      disc(g, x, y, r, hot ? "#fbdcd8" : "#fff", more ? "#c0392b" : color, 2); text(g, k, x, y + 0.6, r * 1.3, more ? "#c0392b" : color);
      if (more) { disc(g, x + r, y - r + 1, 6, "#c0392b"); text(g, "+" + more, x + r, y - r + 1.4, 7, "#fff"); }
    }
    agent(g, ...spot(f.path, t), Math.min(L.agent, 7));
    return again;
  }
  const again = (k) => (k ? ` <span class="ko rep">${k} repeat${k > 1 ? "s" : ""}</span>` : "");

  /* ------------------------------------------------------------------ Bridges */
  const GATE_Y = [30, 74, 150, 194];
  function bridgeFilm(g, bg, open, f, t, color, gates = true) {
    const n = f.path.length / 2 - 1; t = Math.min(t, n);
    g.imageSmoothingEnabled = false; g.drawImage(bg, 0, 0, 224, 224); g.imageSmoothingEnabled = true;
    if (gates) open.forEach((o, k) => { g.strokeStyle = o ? "#28b058" : "#e0322b"; g.lineWidth = 3; g.beginPath(); g.moveTo(112, GATE_Y[k] - 13); g.lineTo(112, GATE_Y[k] + 13); g.stroke(); });
    g.save(); g.shadowColor = "#fff"; g.shadowBlur = 3; trail(g, f.path, t, color, 90); g.restore();
    let i = 0, s = 0; if (f.goals) { while (i < f.goals.length - 1 && t >= s + f.goals[i][1]) s += f.goals[i++][1]; star(g, f.goals[i][2], f.goals[i][3], 10); }
    agent(g, ...spot(f.path, t), 6.5); return i;
  }

  /* ------------------------------------------------------------------ playing: one clock per figure, running only while it is on screen */
  const players = new Set(), eye = new IntersectionObserver((L) => L.forEach((e) => { const p = e.target._player, was = p.seen; p.seen = e.isIntersecting; if (p.seen && !was && p.b && p.on && document.body.dataset.deck) p.t = 0; }), { rootMargin: "60px" });
  let last = 0;
  requestAnimationFrame(function tick(now) { const dt = Math.min(0.1, (now - last) / 1000); last = now; requestAnimationFrame(tick); for (const p of players) try { p.tick(dt); } catch (e) { players.delete(p); console.error(e); } });
  const PLAY = '<svg viewBox="0 0 16 16" fill="currentColor"><path d="M4 2.5v11l9-5.5z"/></svg>', PAUSE = '<svg viewBox="0 0 16 16" fill="currentColor"><path d="M3.5 2.5h3v11h-3zm6 0h3v11h-3z"/></svg>';
  class Player { // draw(t) for t in 0 .. T; rate: units per second; hold: seconds at the end before it starts again
    constructor(host, T, draw, { rate = 42, hold = 2.6, unit = "step", controls = true, start = 0 } = {}) {
      Object.assign(this, { host, T, draw, rate, hold, unit, t: still ? T : start, on: !still, seen: false });
      if (controls) {
        const bar = el("div", "player"), b = (this.b = el("button")), r = (this.r = el("input")), o = (this.o = el("output")); b.type = "button"; r.type = "range"; r.min = 0; r.max = T; r.step = "any"; r.setAttribute("aria-label", "Position in the episode");
        b.onclick = () => { this.on = !this.on; if (this.on && this.t >= T) this.t = 0; this.show(); }; r.oninput = () => { this.t = +r.value; this.on = false; this.show(); }; bar.append(b, r, o); host.append(bar);
      }
      host._player = this; eye.observe(host); players.add(this); this.ro = new ResizeObserver(() => this.show()); this.ro.observe(host); this.show();
    }
    tick(dt) { if (!this.on || !this.seen) return; this.t += dt * this.rate; if (this.t > this.T + this.hold * this.rate) this.t = 0; this.show(); }
    show() { const t = clamp(this.t, 0, this.T); this.draw(t); if (this.r) { this.r.value = t; this.o.textContent = `${this.unit} ${Math.floor(t)}`; const s = this.on ? "pause" : "play"; if (this.b.dataset.s !== s) { this.b.dataset.s = s; this.b.innerHTML = this.on ? PAUSE : PLAY; this.b.setAttribute("aria-label", this.on ? "Pause" : "Play"); } } }
    stop() { players.delete(this); eye.unobserve(this.host); this.ro.disconnect(); }
  }

  function panel(grid, key, label, color, big, alt) {
    const p = el("div", "film" + (big ? " big" : "")), n = el("div", "name", label); n.style.color = color; p.append(n); const ctx = board(p, alt); const foot = el("div", "foot"); p.append(foot); grid.append(p);
    let html; return { ctx, foot: (h) => { if (h !== html) foot.innerHTML = html = h; } };
  }

  const W = {}; // the widgets
  /* one test episode, planned by several memories: data-world, data-show (default: all), data-layout (a class for the grid) */
  W.films = async (host) => {
    const D = await load("worlds.json"), world = host.dataset.world, w = D[world], bg = world === "bridges" && (await image("bridges.png")); host._player?.stop(); host.innerHTML = "";
    const keys = (host.dataset.show ? host.dataset.show.split(" ") : ORDER).filter((k) => w.films[k]), grid = el("div", "films " + (host.dataset.layout || "")); host.append(grid);
    const P = keys.map((k) => { const f = w.films[k]; if (!bg) f.cross ||= crossings(w.layout, f.path); return { k, f, ...panel(grid, k, NAME[k], COLOR[k], k === "ours", `${NAME[k]}: ${f.done ? "reaches every goal" : "does not reach every goal"}`) }; });
    const T = Math.max(...keys.map((k) => w.films[k].path.length / 2 - 1));
    new Player(host, T, (t) => {
      for (const p of P) {
        const n = p.f.path.length / 2 - 1, over = t >= n;
        if (bg) {
          const i = bridgeFilm(p.ctx(), bg, w.open, p.f, t, COLOR[p.k]); let s = 0; const met = p.f.goals.reduce((a, q) => a + ((s += q[1]) <= t && q[0]), 0); s = 0;
          p.foot(`<span class="dots">${p.f.goals.map((q, j) => `<i class="${(s += q[1]) <= t ? (q[0] ? "y" : "n") : j === i ? "now" : ""}"></i>`).join("")}</span> ${over ? `<b class="${met === 6 ? "ok" : ""}">${met} of 6</b>` : `${met} met`}`);
        } else { const k = tunnelFilm(p.ctx(), w.layout, p.f, t, COLOR[p.k]); p.foot(over ? (p.f.done ? `<span class="ok">reached in ${p.f.steps} steps</span>` : `<span class="ko">not reached</span>`) + again(k) : `step ${Math.floor(t)}` + again(k)); }
      }
    }, { rate: bg ? 52 : 40 });
  };

  /* the four worlds: our agent exploring, with a switch that shows what is hidden */
  W.worlds = async (host) => {
    const D = await load("worlds.json"), bg = await image("bridges.png"), grid = el("div", "films n4"); let hidden = false, h = 0; host.append(grid);
    const L = [["tr3", "Tunnel Room 3", "3 tunnels: 6 ways to pair them"], ["tr5", "Tunnel Room 5", "5 tunnels: 120 ways"], ["tr8", "Tunnel Room 8", "8 tunnels: 40,320 ways"], ["bridges", "Bridges", "4 gates, one of them open"]];
    const P = L.map(([k, n, c]) => { const p = panel(grid, k, n, INK, false, n); p.foot(c); const f = D[k].films.ours; if (k !== "bridges") f.cross ||= crossings(D[k].layout, f.path); return { k, f, w: D[k], ...p }; });
    const row = el("div", "chips"), b = el("button", "chip", "Show what is hidden"); b.type = "button"; b.setAttribute("aria-pressed", "false"); row.append(b); host.append(row);
    const pl = new Player(host, 100, (u) => { h = still ? +hidden : h + (hidden - h) * 0.14; for (const p of P) { const n = p.f.path.length / 2 - 1, t = Math.min(u * 2.6, 1e9) % (n + 90); if (p.k === "bridges") bridgeFilm(p.ctx(), bg, p.w.open, p.f, Math.min(t, n), COLOR.ours, h > 0.5); else tunnelFilm(p.ctx(), p.w.layout, p.f, Math.min(t, n), COLOR.ours, h); } }, { rate: 14, hold: 0, controls: false });
    pl.T = 1e6; b.onclick = () => { hidden = !hidden; b.setAttribute("aria-pressed", hidden); b.textContent = hidden ? "Hide it again" : "Show what is hidden"; pl.show(); };
  };

  /* what the models learn from: a random policy */
  W.random = async (host) => {
    const D = await load("worlds.json"), bg = await image("bridges.png"), grid = el("div", "films n4"); host.append(grid);
    const P = [["tr3", "Tunnel Room 3"], ["tr5", "Tunnel Room 5"], ["tr8", "Tunnel Room 8"], ["bridges", "Bridges"]].map(([k, n]) => { const p = panel(grid, k, n, INK, false, n + ": a random walk"); p.foot(""); return { k, r: D[k].random, ...p }; });
    new Player(host, 300, (t) => { for (const { k, r, ctx } of P) { const g = ctx(); if (k === "bridges") bridgeFilm(g, bg, r.open, r, t, "#5a4300", false); else { rooms(g, r.layout); trail(g, r.path, t, "#7d858e", 45); tunnels(g, r.layout); agent(g, ...spot(r.path, t), Math.min(r.layout.agent, 7)); } } }, { controls: false, rate: 34, hold: 0.5 });
  };

  /* try it: the reader is the agent */
  W.game = async (host) => {
    const L0 = (await load("worlds.json")).tr8.layout, box = el("div", "game"), ctx = board(box, "Eight identical tunnels in the middle room. Click one to go through it."), say = el("div", "say"), row = el("div", "chips"), reset = el("button", "chip", "New puzzle"); reset.type = "button"; box.append(say, row); row.append(reset); host.append(box);
    let L, pos, tries, seen, busy, over, move = null, trace;
    const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const hub = () => { const [x, y, w, h] = L0.rooms[0]; return [x + w / 2 + 4, y + h - 13]; };
    const start = () => { const pairing = shuffle([...Array(8).keys()]), leaf = Math.floor(Math.random() * 8), [rx, ry, w, h] = L0.rooms[inRoom(L0, ...L0.ends[8 + leaf])], e = L0.ends[8 + leaf]; let target = e, d = 0; for (let i = 0; i < 60 && d < 18; i++) { const c = [rx + 9 + Math.random() * (w - 18), ry + 9 + Math.random() * (h - 18)], q = Math.hypot(c[0] - e[0], c[1] - e[1]); if (q > d) { target = c; d = q; } } L = { ...L0, pairing, leaf, target }; pos = hub(); tries = 0; seen = new Set(); busy = over = false; move = null; trace = []; say.innerHTML = "One of the eight tunnels in the middle room leads to the star. <b>Click a tunnel.</b>"; };
    const go = (points, done) => { move = { points: [pos, ...points], i: 0, a: 0, done }; busy = true; };
    const enter = (h) => {
      const [x, y] = L.ends[h], leaf = L.pairing[h], [u, v] = L.ends[8 + leaf], old = seen.has(h); tries++;
      go([[x, y]], () => { pos = [u, v]; const right = leaf === L.leaf; if (right) go([L.target], () => { over = true; busy = false; const extra = tries - seen.size - 1; say.innerHTML = `<b class="ok">Found it in ${tries} ${tries === 1 ? "try" : "tries"}${extra ? `, including ${extra} repeat${extra > 1 ? "s" : ""}` : ""}.</b> Never repeating a tunnel takes 4.5 on average. Our agent enters 5.0 per episode, one without memory 7.6.`; }); else { const [rx, ry, w, hh] = L.rooms[inRoom(L, u, v)]; go([[clamp(u + 9, rx + 8, rx + w - 8), clamp(v + 9, ry + 8, ry + hh - 8)], [u, v]], () => { seen.add(h); pos = [x, y]; go([hub()], () => { busy = false; say.innerHTML = old ? `<b class="ko">You had already tried that one.</b> ${tries} tries so far.` : `Wrong room. ${tries} ${tries === 1 ? "try" : "tries"} so far. Remember it: the picture will not.`; }); }); } });
    };
    box.querySelector("canvas").onclick = (e) => { if (busy || over) return; const r = e.target.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * 224, y = ((e.clientY - r.top) / r.height) * 224; let b = -1, d = 17; for (let h = 0; h < 8; h++) { const q = Math.hypot(L.ends[h][0] - x, L.ends[h][1] - y); if (q < d) { d = q; b = h; } } if (b >= 0) enter(b); };
    reset.onclick = start; start();
    let before = 0;
    const p = new Player(host, 1e9, (t) => {
      const dt = Math.min(0.1, Math.max(0, t - before)); before = t;
      if (move) { let left = dt * (still ? 1e5 : 185); while (move && left > 0) { const [a, b] = [move.points[move.i], move.points[move.i + 1]], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-6; const step = Math.min(left, len * (1 - move.a)); move.a += step / len; left -= step; pos = [a[0] + move.a * (b[0] - a[0]), a[1] + move.a * (b[1] - a[1])]; if (move.a >= 1 - 1e-6) { move.i++; move.a = 0; if (move.i >= move.points.length - 1) { const f = move.done; move = null; f(); left = 0; } } } }
      const g = ctx(); rooms(g, L); tunnels(g, L); star(g, ...L.target, 9.5); agent(g, ...pos, 6.5);
    }, { rate: 1, controls: false }); p.on = true; p.t = 0;
  };

  /* the planning horizon: circles of 1, 2, 3 imagined steps, a tunnel beyond them */
  W.horizon = (host) => {
    const ctx = board(host, "The planner imagines three steps; the tunnel that matters is farther away", 300, 210);
    new Player(host, 6, (t) => {
      const g = ctx(), x = 98, y = 106, S = 27; g.clearRect(0, 0, 300, 210); g.fillStyle = WALL; g.fillRect(6, 6, 288, 198); g.fillStyle = FLOOR; g.fillRect(14, 14, 196, 182); g.fillRect(220, 14, 66, 182);
      const far = t > 3.4; g.fillStyle = TUNNEL; g.fillRect(186, 97, 18, 18); g.fillRect(230, 97, 18, 18); star(g, 266, 164, 11);
      for (let k = 1; k <= 3; k++) { const a = clamp(t - 0.5 * k + 0.4, 0, 1); g.globalAlpha = a; g.setLineDash(k === 3 ? [5, 4] : []); disc(g, x, y, S * k * (0.75 + 0.25 * a), k === 3 ? "rgba(31,90,166,.07)" : null, COLOR.ours, 1.8); g.setLineDash([]); text(g, "h = " + k, x, y - S * k + 8, 10.5, COLOR.ours, 500); g.globalAlpha = 1; }
      agent(g, x, y, 7);
      if (far) { const a = clamp((t - 3.4) * 1.6, 0, 1); g.globalAlpha = a; disc(g, 195, 106, 17, null, "#c0392b", 2.4); text(g, "known", 206, 68, 11, "#c0392b", 700, "right"); text(g, "dead end", 206, 80, 11, "#c0392b", 700, "right"); g.globalAlpha = 1; }
    }, { rate: 1.15, hold: 3, controls: false });
  };

  /* prediction energy along one episode, with and without the memory */
  W.trace = async (host) => {
    const d = await load("trace.json"), L = d.layout, box = el("div", "cols"), a = el("div"), b = el("div"); a.style.maxWidth = "360px"; a.style.margin = "0 auto"; a.style.width = "100%"; box.append(a, b); host.append(box);
    const map = board(a, "The agent's walk in Tunnel Room 3"), plot = board(b, "Prediction energy over the episode", 460, 330), say = el("p", "event"); host.append(say);
    const T = d.on.length * d.fs, top = 1.7, X = (s) => 44 + (s / T) * 404, letter = "ABC";
    new Player(host, T, (t) => {
      const g = map(); rooms(g, L); trail(g, d.path, t, COLOR.ours, 60); tunnels(g, L); L.ends.slice(0, 3).forEach(([x, y], i) => text(g, letter[i], x, y + 0.8, 12, "#fff")); L.pairing.forEach((j, i) => text(g, letter[i], L.ends[3 + j][0], L.ends[3 + j][1] + 0.8, 12, "#fff")); agent(g, ...spot(d.path, t), 7);
      const q = plot(); q.clearRect(0, 0, 460, 330);
      [["Memory emptied", d.off, "#8a2f2f", 26], ["With energy-based memory", d.on, COLOR.ours, 184]].forEach(([name, y, color, y0], row) => {
        const Y = (v) => y0 + 112 - (Math.min(v, top) / top) * 100; text(q, name, 44, y0 - 10, 13.5, color, 700, "left");
        d.cross.forEach((c, i) => { if (c) { const a = X((d.cross[i - 1] ? i : i - 1) * d.fs), e = X((i + 1) * d.fs); q.fillStyle = c === 1 ? "#fbe3cd" : "#e9ebee"; q.fillRect(a, y0 + 4, e - a, 108); text(q, letter[d.tunnel[i]], (a + e) / 2, y0 + 14, 12, c === 1 ? "#b85c00" : "#6d757e"); } });
        q.strokeStyle = "#c9ced4"; q.lineWidth = 1; q.beginPath(); q.moveTo(44, y0 + 112.5); q.lineTo(448, y0 + 112.5); q.stroke();
        for (const v of [0, 1]) text(q, v, 36, Y(v), 11, SOFT, 400, "right");
        const n = clamp(t / d.fs, 0, y.length), P = [[X(0), Y(0)], ...y.map((v, i) => [X((i + 1) * d.fs), Y(v)])]; q.beginPath(); q.strokeStyle = color; q.lineWidth = 2.6; q.moveTo(...P[0]);
        for (let i = 1; i <= Math.floor(n); i++) q.lineTo(...P[i]); const f = n - Math.floor(n); if (f && P[Math.floor(n) + 1]) { const u = P[Math.floor(n)], v = P[Math.floor(n) + 1]; q.lineTo(u[0] + f * (v[0] - u[0]), u[1] + f * (v[1] - u[1])); } q.stroke();
      });
      q.strokeStyle = "#222831"; q.globalAlpha = 0.35; q.lineWidth = 1; q.beginPath(); q.moveTo(X(t), 28); q.lineTo(X(t), 298); q.stroke(); q.globalAlpha = 1;
      q.save(); q.translate(10, 163); q.rotate(-Math.PI / 2); text(q, "prediction energy", 0, 0, 11.5, SOFT, 400); q.restore(); for (const s of [0, 40, 80, 120]) text(q, s, X(s), 310, 11, SOFT, 400); text(q, "environment step", 246, 324, 11.5, SOFT, 400);
      const i = Math.ceil(t / d.fs) - 1, c = d.cross.map((v, j) => [v, j]).filter(([v, j]) => v && j - 1 <= i && i <= j + 1).pop(); say.className = "event" + (c && c[0] === 1 ? " hot" : "");
      say.textContent = !c ? "Walking: everything is as predicted, and almost nothing is written." : c[0] === 1 ? `Tunnel ${letter[d.tunnel[c[1]]]} for the first time: a surprise, so it is written.` : d.off[c[1]] + d.off[Math.max(0, c[1] - 1)] < 0.2 ? `Tunnel ${letter[d.tunnel[c[1]]]} again, moments later: the last frames still show it, so nobody is surprised.` : `Tunnel ${letter[d.tunnel[c[1]]]} again: without memory a surprise once more, with it hardly any.`;
    }, { rate: 13, hold: 3 });
  };

  /* the cost-to-go over the map while the agent explores */
  const STOPS = [[49, 54, 149], [69, 117, 180], [116, 173, 209], [171, 217, 233], [224, 243, 248], [255, 255, 191], [254, 224, 144], [253, 174, 97], [244, 109, 67], [215, 48, 39], [165, 0, 38]];
  const heat = (v) => { const x = clamp(v, 0, 1) * 10, i = Math.min(9, Math.floor(x)), f = x - i; return STOPS[i].map((c, k) => c + f * (STOPS[i + 1][k] - c)); };
  const LUT = Array.from({ length: 256 }, (_, i) => heat((i - 1) / 254));
  W.landscape = async (host) => {
    const world = host.dataset.world, [d, atlas] = await Promise.all([load(`land_${world}.json`), image(`land_${world}.png`)]), L = d.layout, G = d.grid, c = el("canvas"); host._player?.stop(); host.innerHTML = ""; c.width = atlas.width; c.height = atlas.height;
    const g0 = c.getContext("2d", { willReadFrequently: true }); g0.drawImage(atlas, 0, 0); const raw = g0.getImageData(0, 0, c.width, c.height).data, V = (j, k, i) => raw[4 * ((j * G + Math.floor(i / G)) * c.width + k * G + (i % G))];
    const near = new Int32Array(G * G).fill(-1), queue = []; for (let i = 0; i < G * G; i++) if (V(0, 0, i)) { near[i] = i; queue.push(i); } // fill under the walls from the nearest floor
    for (let a = 0; a < queue.length; a++) { const i = queue[a], x = i % G; for (const j of [x ? i - 1 : -1, x < G - 1 ? i + 1 : -1, i - G, i + G]) if (j >= 0 && j < G * G && near[j] < 0) { near[j] = near[i]; queue.push(j); } }
    const label = { geo: "True distance", ours: "Energy-based memory (ours)", emptied: "Ours, memory emptied" }, color = { geo: INK, ...COLOR }, grid = el("div", "films three3"); host.append(grid);
    const keys = (host.dataset.show ? host.dataset.show.split(" ") : d.names).filter((n) => d.names.includes(n)), P = keys.map((k) => ({ k, j: d.names.indexOf(k), small: Object.assign(el("canvas"), { width: G, height: G }), ...panel(grid, k, label[k] || NAME[k], color[k], false, `Cost-to-go map: ${label[k] || NAME[k]}`) }));
    const bar = el("div", "scale", `near the goal <i style="background:linear-gradient(90deg,${STOPS.map((s) => `rgb(${s})`).join()})"></i> far`), say = el("p", "event"); host.append(bar, say);
    const n = d.steps - 1;
    new Player(host, n, (t) => {
      const k = Math.min(Math.floor(t), n), f = clamp((t - k - 0.45) / 0.5, 0, 1), k2 = Math.min(k + 1, n);
      const p = at(d.pos, k), q = at(d.pos, k2), jump = inRoom(L, ...p) !== inRoom(L, ...q), pos = jump ? (f < 0.5 ? p : q) : [p[0] + f * (q[0] - p[0]), p[1] + f * (q[1] - p[1])], known = d.known[f < 0.5 ? k : k2];
      for (const { k: key, j, small, ctx, foot } of P) {
        const s = small.getContext("2d"), im = s.createImageData(G, G), o = im.data, a0 = j ? k : 0, a1 = j ? k2 : 0;
        for (let i = 0; i < G * G; i++) { const m = near[i], v = V(j, a0, m) * (1 - f) + V(j, a1, m) * f, r = LUT[Math.round(v)]; o[4 * i] = r[0]; o[4 * i + 1] = r[1]; o[4 * i + 2] = r[2]; o[4 * i + 3] = 255; }
        s.putImageData(im, 0, 0); const g = ctx(); g.fillStyle = WALL; g.fillRect(0, 0, 224, 224); g.save(); g.beginPath(); for (const r of L.rooms) g.rect(...r); g.clip(); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high"; const u = d.x0 - d.dx / 2; g.drawImage(small, u, u, G * d.dx, G * d.dx); g.restore();
        tunnels(g, L); const N = L.pairing.length; if (key !== "geo") for (const h of known) for (const [x, y] of [L.ends[h], L.ends[N + L.pairing[h]]]) { const r = L.marker / 2; g.strokeStyle = "#fff"; g.lineWidth = 1.4; g.strokeRect(x - r, y - r, 2 * r, 2 * r); g.lineWidth = 2; g.beginPath(); g.moveTo(x - r * 0.5, y); g.lineTo(x - r * 0.1, y + r * 0.45); g.lineTo(x + r * 0.55, y - r * 0.5); g.stroke(); }
        star(g, ...L.target, 9.5); if (key !== "geo") { disc(g, ...pos, 5, RED, "#fff", 1.6); }
        foot(key === "geo" ? "if you knew every tunnel" : `agreement with it: <b style="color:${INK}">${(d.rho[key][f < 0.5 ? k : k2]).toFixed(2)}</b>`);
      }
      const now = known.length, was = k ? d.known[k - 1].length : 0, N = L.pairing.length; say.className = "event" + (now > was ? " hot" : "");
      say.textContent = now > was ? (L.pairing[known[now - 1]] === L.leaf ? "The right tunnel at last." : `Tunnel ${now} leads to a wrong room: written into the memory.`) : now ? `${now} of ${N} tunnels tried.` : "Nothing known yet: every tunnel could be the one.";
    }, { rate: 1.35, hold: 4, unit: "move" });
  };

  /* six goals in a row; the tunnels are paired anew at every goal */
  W.change = async (host) => {
    const d = await load("change.json"), grid = el("div", "films duo"); host.append(grid);
    const P = [["sw", "Trained with a change", COLOR.ours], ["st", "Trained without changes", COLOR.emptied]].map(([k, n, c]) => ({ m: d[k], c, ...panel(grid, k, n, c, false, n) })), T = Math.max(...P.map((p) => p.m.end[5]));
    new Player(host, T, (t) => {
      for (const { m, c, ctx, foot } of P) {
        const u = Math.min(t, m.end[5]), i = Math.min(5, m.end.findIndex((e) => u < e) < 0 ? 5 : m.end.findIndex((e) => u < e)), from = i ? m.end[i - 1] : 0, L = { ...d.layout, pairing: m.pairing[i], target: d.goals[i] }, g = ctx();
        rooms(g, L); const hues = ["#0a8f6c", "#c99700", "#7a4fa3"]; // the same colour at both ends of a tunnel: for the reader
        g.save(); g.beginPath(); g.strokeStyle = c; g.lineWidth = 2; const last = Math.floor(u); for (let s = from + 1; s <= last; s++) { const a = at(m.path, s - 1), b = at(m.path, s); if (inRoom(L, ...a) === inRoom(L, ...b)) { g.moveTo(...a); g.lineTo(...b); } } g.stroke(); g.restore();
        L.pairing.forEach((leaf, h) => { g.fillStyle = hues[h]; for (const [x, y] of [L.ends[h], L.ends[3 + leaf]]) g.fillRect(x - 9, y - 9, 18, 18); }); star(g, ...L.target, 10);
        const p = at(m.path, last), q = at(m.path, Math.min(last + 1, m.end[5])), f = u - last, same = inRoom(L, ...p) === inRoom(L, ...q); agent(g, ...(same ? [p[0] + f * (q[0] - p[0]), p[1] + f * (q[1] - p[1])] : p), 7);
        const met = m.success.reduce((a, s, j) => a + (m.end[j] <= u && s), 0); foot(`<span class="dots">${m.success.map((s, j) => `<i class="${m.end[j] <= u ? (s ? "y" : "n") : j === i ? "now" : ""}"></i>`).join("")}</span> ${t >= m.end[5] ? `<b class="${met === 6 ? "ok" : "ko"}">${met} of 6 goals</b>` : `goal ${i + 1} of 6`}`);
      }
    }, { rate: 11, unit: "move", hold: 3 });
  };

  /* who reads the memory: two switches on the architecture */
  W.who = async (host) => {
    const S = (await load("charts.json")).who, box = el("div", "who"), state = { p: true, c: true }, row = el("div", "chips"), bars = el("div", "whobars");
    const block = (x, w, t, s, c, id = "") => `<g ${id && `id="${id}"`}><rect x="${x}" y="150" width="${w}" height="64" rx="9" fill="${c}18" stroke="${c}" stroke-width="2"/><text x="${x + w / 2}" y="${s ? 178 : 188}" text-anchor="middle" font-size="17" font-weight="700" fill="${c}">${t}</text>${s && `<text x="${x + w / 2}" y="199" text-anchor="middle" font-size="13" fill="${SOFT}">${s}</text>`}</g>`;
    const arrow = (d, c, id = "", dash = "") => `<path ${id && `id="${id}"`} d="${d}" fill="none" stroke="${c}" stroke-width="2.4" marker-end="url(#ah-${c.slice(1)})" ${dash && `stroke-dasharray="${dash}"`}/>`, tip = (c) => `<marker id="ah-${c.slice(1)}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto"><path d="M0 0L10 5L0 10z" fill="${c}"/></marker>`;
    box.innerHTML = `<svg viewBox="0 0 820 232" role="img" aria-label="Encoder, predictor, cost-to-go and planner, with a memory above that the predictor and the cost-to-go read"><defs>${["#5b6470", "#d9730d"].map(tip).join("")}</defs>
      ${block(6, 128, "Encoder", "sees", "#2e7d32")}${block(200, 170, "Predictor", "imagines 3 steps", "#1f5aa6")}${block(436, 170, "Cost-to-go", "scores the outcomes", "#7b3fa0")}${block(672, 142, "Planner", "picks the best plan", "#4d4d4d")}
      ${arrow("M134 182H194", "#5b6470")}${arrow("M370 182H430", "#5b6470")}${arrow("M606 182H666", "#5b6470")}
      <rect x="320" y="14" width="166" height="56" rx="9" fill="#fdf0e4" stroke="#d9730d" stroke-width="2"/><text x="403" y="48" text-anchor="middle" font-size="18" font-weight="700" fill="#d9730d">Memory</text>
      ${arrow("M350 70V104H285V143", "#d9730d", "who-p")}${arrow("M456 70V104H521V143", "#d9730d", "who-c")}<text x="276" y="128" text-anchor="end" font-size="14" fill="#d9730d" id="who-pt">read</text><text x="531" y="128" font-size="14" fill="#d9730d" id="who-ct">read</text></svg>`;
    const mk = (k, t) => { const b = el("button", "chip", t); b.type = "button"; b.onclick = () => { state[k] = !state[k]; show(); }; row.append(b); return b; }, bp = mk("p", "Predictor reads it"), bc = mk("c", "Cost-to-go reads it");
    const B = S.worlds.map((w) => { const e = el("div", "", `<b></b><div class="track"><i></i></div><span>${w}</span>`); bars.append(e); return [e.children[0], e.querySelector("i")]; }); host.append(box, row, bars);
    function show() { const v = S[state.p ? (state.c ? "both" : "predictor") : state.c ? "cost" : "neither"]; B.forEach(([n, i], j) => { n.textContent = Math.round(v[j]) + "%"; n.style.color = state.p && state.c ? COLOR.ours : INK; i.style.width = v[j] + "%"; }); bp.setAttribute("aria-pressed", state.p); bc.setAttribute("aria-pressed", state.c); for (const [k, on] of [["p", state.p], ["c", state.c]]) for (const s of ["", "t"]) box.querySelector(`#who-${k}${s}`).style.opacity = on ? 1 : 0.1; }
    show();
  };

  /* ------------------------------------------------------------------ charts */
  const svg = (w, h) => `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img">`;
  const sized = (host, draw) => { let w0 = 0; new ResizeObserver(() => { const w = Math.round(host.clientWidth); if (w && Math.abs(w - w0) > 2) { w0 = w; draw(w); } }).observe(host); };
  function spread(L, gap, lo, hi) { L.sort((a, b) => a.y - b.y); L.forEach((l, i) => { l.at = i ? Math.max(l.y, L[i - 1].at + gap) : Math.max(l.y, lo); }); for (let i = L.length - 1, top = hi; i >= 0; i--) { L[i].at = Math.min(L[i].at, top); top = L[i].at - gap; } return L; }
  const GREY = "#b4bbc3";
  /* lines: data-chart names an entry of charts.json {title, note, x, xlabel, ylabel, series: {memory: [..]}}; unnamed memories in grey */
  W.lines = async (host) => {
    const all = await load("charts.json"), c = all[host.dataset.chart], keys = Object.keys(c.series), named = keys.filter((k) => ["ours", "ctx", "rmt", "titans", "none"].includes(k) || c.name?.includes(k)); host.classList.add("chart"); if (c.title) host.append(el("div", "title", `${c.title}${c.note ? `<small>${c.note}</small>` : ""}`));
    const body = el("div"), tip = el("div", "tip"); host.append(body, tip); const hue = (k) => (named.includes(k) ? c.color?.[k] || COLOR[k] : GREY), nm = (k) => c.label?.[k] || SHORT[k];
    sized(body, (w) => {
      const h = Math.round(clamp(w * 0.62, 230, 330)), l = c.dec ? 54 : 46, r = Math.max(...named.map((k) => nm(k).length)) * 7.6 + 16, t = 12, b = 46, X = (i) => l + (c.pos ? c.pos[i] : i / (c.x.length - 1)) * (w - l - r), top = c.max || 100, Y = (v) => t + (1 - v / top) * (h - t - b);
      let s = svg(w, h); for (const v of c.ticks || [0, 25, 50, 75, 100]) s += `<line x1="${l}" x2="${w - r}" y1="${Y(v)}" y2="${Y(v)}" stroke="#e8ebee"/><text x="${l - 8}" y="${Y(v) + 4}" text-anchor="end" font-size="12" fill="${SOFT}">${v}</text>`;
      c.x.forEach((x, i) => { s += `<text x="${X(i)}" y="${h - b + 20}" text-anchor="middle" font-size="12" fill="${SOFT}">${x}</text>`; }); s += `<text x="${(l + w - r) / 2}" y="${h - 6}" text-anchor="middle" font-size="13" fill="${SOFT}">${c.xlabel}</text><text transform="translate(12 ${(t + h - b) / 2}) rotate(-90)" text-anchor="middle" font-size="13" fill="${SOFT}">${c.ylabel}</text>`;
      for (const k of [...keys].sort((p, q) => (named.includes(p) - named.includes(q)) || (p === "ours") - (q === "ours"))) { const y = c.series[k]; s += `<polyline fill="none" stroke="${hue(k)}" stroke-width="${k === "ours" ? 3.6 : named.includes(k) ? 2.2 : 1.5}" stroke-linejoin="round" points="${y.map((v, i) => (v == null ? "" : `${X(i)},${Y(v)}`)).join(" ")}"/>`; if (named.includes(k)) y.forEach((v, i) => { if (v != null) s += `<circle cx="${X(i)}" cy="${Y(v)}" r="${k === "ours" ? 4.6 : 3.4}" fill="${hue(k)}" stroke="#fff" stroke-width="1.4"/>`; }); }
      const ends = spread(named.map((k) => { const y = c.series[k], i = y.findLastIndex((v) => v != null); return { k, y: Y(y[i]), x: X(i) }; }), 15.5, t + 4, h - b); for (const e of ends) s += `<text x="${Math.max(e.x + 10, 0)}" y="${e.at + 4}" font-size="13" font-weight="${e.k === "ours" ? 700 : 500}" fill="${e.k === "ours" ? COLOR.ours : INK}"><tspan fill="${hue(e.k)}">● </tspan>${nm(e.k)}</text>`;
      body.innerHTML = s + `<line class="cross" y1="${t}" y2="${h - b}" stroke="#98a1ab" opacity="0"/></svg>`; const cross = body.querySelector(".cross");
      const move = (e) => { const R = body.getBoundingClientRect(), x = e.clientX - R.left; let i = 0; c.x.forEach((_, j) => { if (Math.abs(X(j) - x) < Math.abs(X(i) - x)) i = j; }); cross.setAttribute("x1", X(i)); cross.setAttribute("x2", X(i)); cross.setAttribute("opacity", 1); tip.innerHTML = `<b>${c.xlabel}: ${c.x[i]}</b><br>` + keys.filter((k) => c.series[k][i] != null).sort((p, q) => c.series[q][i] - c.series[p][i]).map((k) => `<i style="background:${hue(k)}"></i>${nm(k)} <b>${c.dec ? c.series[k][i].toFixed(c.dec) : Math.round(c.series[k][i])}</b>`).join("<br>"); tip.style.opacity = 1; const W2 = tip.offsetWidth; tip.style.left = clamp(X(i) + 14 + W2 > w ? X(i) - W2 - 14 : X(i) + 14, 0, Math.max(0, w - W2)) + "px"; tip.style.top = (host.querySelector(".title")?.offsetHeight || 0) + 16 + "px"; };
      body.onpointermove = body.onpointerdown = move; body.onpointerleave = () => { tip.style.opacity = 0; cross.setAttribute("opacity", 0); };
    });
  };
  /* horizontal bars, one series, ours highlighted */
  W.bars = async (host) => {
    const c = (await load("charts.json"))[host.dataset.chart], keys = Object.keys(c.values), max = c.max || 100; host.classList.add("chart"); host.append(el("div", "title", `${c.title}${c.note ? `<small>${c.note}</small>` : ""}`)); const body = el("div"); host.append(body);
    sized(body, (w) => { const l = Math.min(150, Math.max(...keys.map((k) => SHORT[k].length)) * 7.4 + 10), H = 27, h = keys.length * H + 4; let s = svg(w, h); keys.forEach((k, i) => { const v = c.values[k], x = (v / max) * (w - l - 46), y = i * H + 5, col = k === "ours" ? COLOR.ours : k === "emptied" ? COLOR.emptied : k === "none" ? "#7d858e" : GREY; s += `<g><title>${NAME[k]}: ${v}${c.unit || ""}</title><rect x="0" y="${i * H}" width="${w}" height="${H}" fill="transparent"/><text x="${l - 8}" y="${y + 13}" text-anchor="end" font-size="13" font-weight="${k === "ours" ? 700 : 400}" fill="${k === "ours" ? COLOR.ours : INK}">${SHORT[k]}</text><path d="M${l} ${y}h${Math.max(0, x - 4)}q4 0 4 4v9q0 4-4 4h-${Math.max(0, x - 4)}z" fill="${col}"/><text x="${l + x + 7}" y="${y + 13}" font-size="13" font-weight="${k === "ours" ? 700 : 400}" fill="${k === "ours" ? COLOR.ours : SOFT}">${v}</text></g>`; }); body.innerHTML = s + "</svg>"; });
  };
  /* grouped columns: every world, five memories */
  W.headline = async (host) => {
    const c = (await load("charts.json")).headline, keys = Object.keys(c.values), tip = el("div", "tip"), body = el("div"); host.classList.add("chart"); host.append(el("div", "legend", keys.map((k) => `<span><i style="background:${COLOR[k]}"></i>${NAME[k]}</span>`).join("")), body, tip);
    sized(body, (w) => {
      const narrow = w < 620, cols = narrow ? 2 : 4, H = 262, gh = H + (narrow ? 12 : 0), l = 34, gw = (w - l) / cols, h = (4 / cols) * gh; let s = svg(w, h);
      c.worlds.forEach((name, j) => { const x0 = l + (j % cols) * gw, y0 = Math.floor(j / cols) * gh, Y = (v) => y0 + 20 + (1 - v / 100) * (H - 64), bw = Math.min(30, (gw - 22) / keys.length - 2), off = x0 + (gw - keys.length * (bw + 2)) / 2;
        for (const v of [0, 50, 100]) s += `<line x1="${x0}" x2="${x0 + gw}" y1="${Y(v)}" y2="${Y(v)}" stroke="#e8ebee"/>` + (j % cols ? "" : `<text x="${l - 7}" y="${Y(v) + 4}" text-anchor="end" font-size="12" fill="${SOFT}">${v}</text>`);
        keys.forEach((k, i) => { const [v, sd] = c.values[k][j], x = off + i * (bw + 2), y = Y(v), b = Y(0), m = x + bw / 2; s += `<g data-t="<b>${name}</b><br><i style='background:${COLOR[k]}'></i>${NAME[k]} <b>${v.toFixed(1)}</b> ± ${sd.toFixed(1)}"><rect x="${x - 1}" y="${y0 + 14}" width="${bw + 2}" height="${b - y0 - 14}" fill="transparent"/><path d="M${x} ${b}V${y + 4}q0-4 4-4h${bw - 8}q4 0 4 4V${b}z" fill="${COLOR[k]}"/><path d="M${m} ${Y(Math.min(100, v + sd))}V${Y(v - sd)}" stroke="${INK}" stroke-opacity=".55" stroke-width="1.3"/><text x="${m}" y="${Y(Math.min(100, v + sd)) - 5}" text-anchor="middle" font-size="${k === "ours" ? 14 : 11.5}" font-weight="${k === "ours" ? 700 : 400}" fill="${k === "ours" ? COLOR.ours : SOFT}">${Math.round(v)}</text></g>`; });
        s += `<text x="${x0 + gw / 2}" y="${Y(0) + 24}" text-anchor="middle" font-size="14.5" font-weight="700" fill="${INK}">${name}</text>`; });
      body.innerHTML = s + "</svg>"; body.querySelectorAll("g[data-t]").forEach((g) => { g.onpointerenter = g.onpointerdown = () => { tip.innerHTML = g.dataset.t; tip.style.opacity = 1; const r = g.getBoundingClientRect(), R = host.getBoundingClientRect(); tip.style.left = clamp(r.left - R.left + r.width / 2 - tip.offsetWidth / 2, 0, w - tip.offsetWidth) + "px"; tip.style.top = r.top - R.top - 18 + "px"; }; g.onpointerleave = () => { tip.style.opacity = 0; }; });
    });
  };

  /* ------------------------------------------------------------------ tabs: buttons that show one of several panels, or set data-world of a widget */
  function tabs(host) {
    const B = [...host.querySelectorAll("button")], pick = (b) => { B.forEach((x) => { const on = x === b; x.setAttribute("aria-selected", on); x.tabIndex = on ? 0 : -1; const p = document.getElementById(x.dataset.panel); if (p) p.hidden = !on; }); const target = host.dataset.for && document.getElementById(host.dataset.for); if (target) { target.dataset.world = b.dataset.world; if (target._ready) start(target); } };
    host.setAttribute("role", "tablist"); B.forEach((b, i) => { b.type = "button"; b.setAttribute("role", "tab"); b.onclick = () => pick(b); b.onkeydown = (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); const n = B[(i + d + B.length) % B.length]; n.focus(); pick(n); } }; }); pick(B.find((b) => b.dataset.first != null) || B[0]);
  }
  const start = (e) => { e._ready = true; Promise.resolve(W[e.dataset.w](e)).catch((err) => { console.error(e.dataset.w, err); e.innerHTML = '<p class="note center">This figure did not load. Please reload the page.</p>'; }); };
  addEventListener("DOMContentLoaded", () => {
    document.querySelectorAll(".tabs").forEach(tabs);
    const soon = new IntersectionObserver((L) => L.forEach((e) => { if (e.isIntersecting) { soon.unobserve(e.target); start(e.target); } }), { rootMargin: "900px" });
    document.querySelectorAll("[data-w]").forEach((e) => soon.observe(e));
  });
})();
