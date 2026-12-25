"use strict";
const $ = (id) => document.getElementById(id);
const app = $("app"), KEY = "rgm-fest-guest";
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
const icon = (n) => `<svg class="i" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const cap = (s) => s[0].toUpperCase() + s.slice(1);
let guests = [], event = { sessions: [], places: [], menu: { courses: [] } }, me = null, tab = "";

/* ================= star tunnel ("a Bucketverse full of stars") ================= */
const sky = (() => {
  const c = $("stars"), x = c.getContext("2d");
  let W = 0, H = 0, raf = 0, speed = 0.0009, goal = 0.0009, last = 0;
  const S = Array.from({ length: 150 }, () => ({ a: Math.random() * 6.283, r: 0.12 + Math.random() * 0.9, z: Math.random(), s: Math.random() }));
  function size() {
    const d = Math.min(devicePixelRatio || 1, 2);
    W = c.clientWidth;
    H = c.clientHeight;
    c.width = W * d;
    c.height = H * d;
    x.setTransform(d, 0, 0, d, 0, 0);
  }
  function star(px, py, r) {
    x.beginPath();
    for (let i = 0; i < 10; i++) {
      const q = i % 2 ? r * 0.45 : r, a = (i * Math.PI) / 5 - Math.PI / 2;
      x.lineTo(px + Math.cos(a) * q, py + Math.sin(a) * q);
    }
    x.fill();
  }
  function draw(step) {
    x.clearRect(0, 0, W, H);
    const cx = W / 2, cy = H * 0.3, R = Math.max(W, H) * 0.62;
    for (const s of S) {
      const was = s.z;
      s.z -= speed * step * (0.6 + s.s);
      if (s.z < 0.06) {
        s.z = 1;
        s.a = Math.random() * 6.283;
        continue;
      }
      const k = (s.r * R * 0.28) / s.z, px = cx + Math.cos(s.a) * k, py = cy + Math.sin(s.a) * k;
      if (px < -20 || px > W + 20 || py < -20 || py > H + 20) {
        s.z = 1;
        continue;
      }
      const near = 1 - s.z;
      x.globalAlpha = Math.min(1, near * 1.6 + 0.12);
      x.fillStyle = x.strokeStyle = s.s > 0.75 ? "#fff1c4" : "#f0bd3c";
      if (speed > 0.006) {
        const o = (s.r * R * 0.28) / Math.min(1, was + speed * 2.5);
        x.lineWidth = 0.6 + near * 2.6;
        x.beginPath();
        x.moveTo(cx + Math.cos(s.a) * o, cy + Math.sin(s.a) * o);
        x.lineTo(px, py);
        x.stroke();
      } else star(px, py, 0.8 + near * 3.6);
    }
    x.globalAlpha = 1;
  }
  function loop(t) {
    const step = Math.min(3, (t - last) / 16.7 || 1);
    last = t;
    speed += (goal - speed) * 0.09 * step;
    draw(step);
    raf = requestAnimationFrame(loop);
  }
  addEventListener("resize", () => (size(), draw(0)));
  size();
  draw(0);
  return {
    run(on) {
      cancelAnimationFrame(raf);
      raf = 0;
      if (on && !calm) raf = requestAnimationFrame(loop);
    },
    warp(on) {
      goal = on ? 0.028 : 0.0009;
    },
  };
})();

/* ================= data ================= */
// accents, case and dotless i do not matter when searching
const norm = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ı/g, "i").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
// guests.csv straight from Excel: comma or semicolon, optional quotes
function parseCSV(t) {
  t = t.replace(/^﻿/, "");
  const head = t.split(/\r?\n/, 1)[0], sep = head.includes(";") && !head.includes(",") ? ";" : ",";
  const rows = [[""]];
  let quoted = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i], r = rows[rows.length - 1];
    if (quoted) {
      if (c === '"' && t[i + 1] === '"') (r[r.length - 1] += '"'), i++;
      else if (c === '"') quoted = false;
      else r[r.length - 1] += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) r.push("");
    else if (c === "\n") rows.push([""]);
    else if (c !== "\r") r[r.length - 1] += c;
  }
  const cols = rows.shift().map((c) => c.trim().toLowerCase());
  const at = (r, k) => (r[cols.indexOf(k)] || "").trim();
  return rows
    .map((r) => ({ name: at(r, "name"), market: at(r, "market"), table: +at(r, "table") }))
    .filter((g) => g.name && g.table)
    .map((g) => ({ ...g, words: norm(g.name).split(" ") }));
}
const initials = (n) => n.split(/\s+/).filter(Boolean).map((w) => w[0]).filter((_, i, a) => !i || i === a.length - 1).join("").toUpperCase();
const placeOf = (id) => event.places.find((p) => p.id === id);

/* ================= search ================= */
let hits = [], sel = -1;
function find(q) {
  const parts = norm(q).split(" ").filter(Boolean);
  if (parts.join("").length < 2) return null;
  return guests
    .filter((g) => {
      const left = [...g.words];
      return parts.every((p) => {
        const i = left.findIndex((w) => w.startsWith(p));
        return i >= 0 && left.splice(i, 1);
      });
    })
    .sort((a, b) => b.words[0].startsWith(parts[0]) - a.words[0].startsWith(parts[0]) || a.name.localeCompare(b.name))
    .slice(0, 8);
}
function glow(name, q) {
  const parts = norm(q).split(" ").filter(Boolean);
  return name
    .split(/(\s+)/)
    .map((w) => {
      const p = parts.find((x) => norm(w).startsWith(x));
      return p ? `<mark>${esc(w.slice(0, p.length))}</mark>${esc(w.slice(p.length))}` : esc(w);
    })
    .join("");
}
function results() {
  const q = $("q").value, r = find(q);
  hits = r || [];
  sel = -1;
  $("list").innerHTML = hits
    .map((g, i) => `<li role="option" id="o${i}" data-i="${i}" aria-selected="false"><i aria-hidden="true">${esc(initials(g.name))}</i><span><b>${glow(g.name, q)}</b><small>${esc(g.market)}</small></span>${icon("next")}</li>`)
    .join("");
  $("q").setAttribute("aria-expanded", !!hits.length);
  $("q").removeAttribute("aria-activedescendant");
  $("none").innerHTML = !r ? "Type at least two letters of your name." : hits.length ? "" : `<b>No guest called “${esc(q.trim())}”</b>Try only your first or last name, or ask at the registration desk.`;
}
function mark(i) {
  sel = (i + hits.length) % hits.length;
  [...$("list").children].forEach((li, k) => li.setAttribute("aria-selected", k === sel));
  $("q").setAttribute("aria-activedescendant", "o" + sel);
}
$("q").addEventListener("input", results);
$("q").addEventListener("keydown", (e) => {
  if (!hits.length) return;
  if (e.key === "ArrowDown") e.preventDefault(), mark(sel + 1);
  if (e.key === "ArrowUp") e.preventDefault(), mark(sel < 0 ? hits.length - 1 : sel - 1);
});
$("form").addEventListener("submit", (e) => {
  e.preventDefault();
  if (hits.length && (sel >= 0 || hits.length === 1)) choose(hits[Math.max(sel, 0)]);
});
$("list").addEventListener("click", (e) => {
  const li = e.target.closest("li");
  if (li) choose(hits[+li.dataset.i]);
});
function openSearch() {
  if ($("sheet").open) $("sheet").close();
  $("q").value = "";
  results();
  $("search").showModal();
  $("q").focus();
}

/* ================= finding your table ================= */
function store(v) {
  try {
    v ? localStorage.setItem(KEY, JSON.stringify(v)) : localStorage.removeItem(KEY);
  } catch (e) {}
}
async function choose(g) {
  $("q").blur();
  $("search").close();
  navigator.vibrate?.(12);
  me = g;
  store({ name: g.name, market: g.market });
  if (!calm) {
    $("warptext").textContent = `This way, ${g.name.split(" ")[0]}`;
    app.classList.add("flying");
    sky.run(true);
    sky.warp(true);
    await wait(1550);
    sky.warp(false);
  }
  enter("home");
  app.classList.add("arrive");
  app.classList.remove("flying");
  $("live").textContent = `${g.name}, you are at table ${g.table}. ${where(g.table)}`;
  navigator.vibrate?.([18, 40, 30]);
  setTimeout(() => app.classList.remove("arrive"), 1100);
}
function enter(to) {
  $("welcome").hidden = true;
  $("tabs").hidden = $("bar").hidden = false;
  home();
  drawMap();
  if (location.hash === "#" + to) go(to);
  else location.hash = to;
}

/* ================= tabs ================= */
// Menu and Photos are off for now. To bring them back: add "menu", "photos" here,
// uncomment their links in index.html, the photo invite in home() and the two calls at the start.
const TABS = ["home", "map", "agenda" /* , "menu", "photos" */];
function go(t) {
  if (!TABS.includes(t)) t = "home";
  const again = t === tab;
  tab = t;
  for (const s of TABS) {
    $("s-" + s).classList.toggle("on", s === t);
    const a = $("bar").querySelector(`[href="#${s}"]`);
    s === t ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current");
  }
  document.title = (t === "home" ? "" : cap(t) + " | ") + "RGM FEST 2027";
  sky.run(t === "home");
  if (t === "map") fitMap();
  if (t === "agenda") agenda(day);
  if (t === "photos") frame();
  if (again) $("s-" + t).scrollTo({ top: 0, behavior: calm ? "auto" : "smooth" });
}
addEventListener("hashchange", () => {
  if ($("sheet").open) $("sheet").close();
  if (!$("tabs").hidden) go(location.hash.slice(1));
});
$("bar").addEventListener("click", (e) => {
  const a = e.target.closest("a");
  if (a && a.hash.slice(1) === tab) e.preventDefault(), go(tab);
});

/* ================= home ================= */
const mins = (t) => +t.slice(0, 2) * 60 + +t.slice(3);
function clock() {
  const d = new Date(), p = (n) => String(n).padStart(2, "0");
  return { day: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`, m: d.getHours() * 60 + d.getMinutes() };
}
// what is on now and what follows; before the event (or while times are drafts) the gala's first stop
function upNext() {
  const { day, m } = clock(), today = event.sessions.filter((s) => s.date === day);
  if (!event.draft && today.length) {
    const all = today.flatMap((s) => s.items.map((it, i) => ({ s: s.id, i, it })));
    const on = all.filter((x) => mins(x.it.time) <= m).pop(), then = all.find((x) => mins(x.it.time) > m);
    if (then) return { label: "Up next", ...then, on };
    if (on) return { label: "On now", ...on, on };
  }
  const g = event.sessions.find((s) => s.id === "gala") || event.sessions[0];
  return g && { label: "First up at the gala", s: g.id, i: 0, it: g.items[0] };
}
function home() {
  $("s-home").innerHTML = `
    <div class="head"><img src="assets/lettering.webp" alt="RGM FEST 2027" width="95" height="46">${me ? `<button class="me" type="button" data-do="me" aria-label="${esc(me.name)}, my details">${esc(initials(me.name))}</button>` : ""}</div>
    <div class="hero">
      ${
        me
          ? `<div class="badge" id="pass"><img src="assets/badge-blank.webp" alt="Table ${me.table}"><div class="num" aria-hidden="true"><span class="w">TABLE</span><span class="n">${me.table}</span></div></div>
             <h1><span style="white-space:nowrap">Welcome to the Gala,</span> ${esc(me.name.split(" ")[0])}!</h1>
             <p class="yours">Your table number is<b>${me.table}</b></p><p class="hint">${where(me.table)}</p>
             <button class="btn foil" type="button" data-do="route">${icon("map")}Take Me to My Table</button>
             <button class="text again" type="button" data-do="search">Search another name</button>`
          : `<div class="badge" id="pass"><img src="assets/badge.webp" alt=""></div>
             <h1>Welcome to <span style="white-space:nowrap">RGM FEST 2027 Gala</span></h1><p>A Bucketverse full of stars</p><p class="hint">Enter your name to find your table.</p>
             <button class="btn foil" type="button" data-do="search">${icon("search")}Find My Table</button>`
      }
    </div>
    <p class="by">Event by <img src="assets/pangea.webp" alt="Pangea Events"></p>`;
}
// the pass leans towards the finger
if (!calm)
  $("s-home").addEventListener("pointermove", (e) => {
    const p = $("pass");
    if (!p) return;
    const b = p.getBoundingClientRect(), f = (v) => Math.max(-1, Math.min(1, v));
    p.style.setProperty("--ry", f((e.clientX - b.left - b.width / 2) / b.width) * 14 + "deg");
    p.style.setProperty("--rx", f((b.top + b.height / 2 - e.clientY) / b.height) * 10 + "deg");
  });

/* ================= sheets ================= */
function sheet(html) {
  $("sheetbody").innerHTML = html;
  $("sheet").style.translate = "";
  if (!$("sheet").open) $("sheet").showModal();
  $("sheet").scrollTop = 0;
}
$("sheet").addEventListener("click", (e) => e.target === $("sheet") && $("sheet").close());
{
  let y0 = null, dy = 0;
  const g = $("grip"), s = $("sheet");
  g.onpointerdown = (e) => ((y0 = e.clientY), (dy = 0), g.setPointerCapture(e.pointerId));
  g.onpointermove = (e) => {
    if (y0 === null) return;
    dy = Math.max(0, e.clientY - y0);
    s.style.translate = `0 ${dy}px`;
  };
  g.onpointerup = g.onpointercancel = () => {
    if (y0 === null) return;
    y0 = null;
    if (dy > 90) s.close();
    s.style.translate = "";
  };
}
function placeSheet(id, onMap) {
  const p = placeOf(id);
  if (!p) return;
  sheet(`<img class="pic" src="assets/${p.img}.webp" alt=""><div class="in"><h2 id="sheet-t">${esc(p.name)}</h2><p>${esc(p.text)}</p>${onMap ? "" : `<button class="btn foil" type="button" data-find="${p.id}">${icon("map")}Show on the map</button>`}<button class="${onMap ? "btn" : "text"}" type="button" data-do="close">Close</button></div>`);
}
function tableSheet(t) {
  const mine = me && me.table === t;
  sheet(`<div class="in bare"><h2 id="sheet-t">${mine ? "Your table, number " + t : "Table " + t}</h2><p>${where(t)}</p><button class="btn" type="button" data-do="close">Close</button></div>`);
}

/* ================= map: real positions in metres from the 3D venue model, seen facing the stage ================= */
const HERE = [4.4, -21]; // the seating chart with the QR code
const DOOR = [8.6, -19.6]; // the star tunnel
const X = (z) => (z + 30) * 10, Y = (x) => (45 - x) * 10;
const MW = 402, MH = 545;
// the 43 gala tables, one line per row from the stage: distance, then positions left and right of the carpet
const HALL = [
  [32.5, [-23.1, -19.4, -15.9], [-3.9, -0.3, 3.2]],
  [29.2, [-24.5, -21.1, -17.5, -14], [-5.4, -2, 1.7, 5.1]],
  [26, [-23.1, -19.4, -15.9], [-3.9, -0.3, 3.2]],
  [22.8, [-24.5, -21.1, -17.5, -14], [-5.4, -2, 1.7, 5.1]],
  [19.5, [-23.1, -19.4, -15.9], [-6.5, -3, 0.5, 4]],
  [16.3, [-24.5, -21.1, -17.5, -14], [-5.7, -2.2, 1.4, 5]],
];
// numbered left to right, row by row from the stage, as on the seating chart
const TABLES = HALL.flatMap(([x, l, r], row) => [...l.map((z) => ({ x, z, row, side: "left" })), ...r.map((z) => ({ x, z, row, side: "right" }))]);
const SEATS = 7; // at each table
const seatOf = (t) => TABLES[t - 1] || null;
const ROWNAME = ["First row", "Second row", "Third row", "Fourth row", "Fifth row", "Sixth row"];
const CARPET = [[8.4, -19.6], [13.1, -19.6], [13.1, -11.1], [14.8, -9.6], [31.7, -9.6], [34.4, -12.6], [35.3, -18.9]]; // door to stage
function where(t) {
  const p = seatOf(t);
  return p ? `${ROWNAME[p.row]} from the stage, on your ${p.side}.` : "Our team at the registration desk will show you the way.";
}
function routeTo(t) {
  const p = seatOf(t);
  if (!p) return "";
  // along the red carpet, then in behind the row to the table
  const tx = X(p.z), ty = Y(p.x), aisle = X(-9.6), gap = ty + 16;
  const pts = [[X(HERE[1]), Y(HERE[0])], [X(DOOR[1]), Y(HERE[0])], [X(DOOR[1]), Y(13.1)], [aisle, Y(13.1)], [aisle, gap], [tx, gap], [tx, ty + 9]];
  let d = "M" + pts[0];
  for (let i = 1; i < pts.length - 1; i++) {
    const b = pts[i];
    const cut = (o) => {
      const l = Math.hypot(o[0] - b[0], o[1] - b[1]), k = Math.min(9, l / 2) / (l || 1);
      return [b[0] + (o[0] - b[0]) * k, b[1] + (o[1] - b[1]) * k];
    };
    d += "L" + cut(pts[i - 1]) + "Q" + b + " " + cut(pts[i + 1]);
  }
  return d + "L" + pts[pts.length - 1];
}
function drawMap() {
  const mine = me && seatOf(me.table) ? me.table : 0, r = mine ? routeTo(mine) : "";
  const table = (t) => {
    const p = seatOf(t), x = X(p.z), y = Y(p.x), on = t === mine;
    let chairs = "";
    for (let i = 0; i < SEATS; i++) {
      const a = (i * 2 * Math.PI) / SEATS - Math.PI / 2;
      chairs += `<circle class="seat" cx="${(x + Math.cos(a) * 11.8).toFixed(1)}" cy="${(y + Math.sin(a) * 11.8).toFixed(1)}" r="2.1"/>`;
    }
    return `<g class="t${on ? " on" : ""}" data-t="${t}">${on ? `<circle class="halo" cx="${x}" cy="${y}" r="13"/>` : ""}<circle cx="${x}" cy="${y}" r="15" fill="transparent"/>${chairs}<circle class="top0" cx="${x}" cy="${y}" r="9.2"/><text x="${x}" y="${y + 0.4}">${t}</text></g>`;
  };
  const pin = (p) => {
    const x = X(p.at[1]), y = Y(p.at[0]);
    return `<g class="pin" data-p="${p.id}" tabindex="0" role="button" aria-label="${esc(p.name)}"><circle cx="${x}" cy="${y}" r="12"/><svg class="i" x="${x - 7}" y="${y - 7}" width="14" height="14" style="width:14px;height:14px"><use href="#i-${p.icon}"/></svg>${p.id === "stage" ? "" : `<text class="lbl" x="${p.id === "tunnel" ? x - 51 : x}" y="${y + (p.id === "tunnel" ? -26 : 24)}">${esc(p.name.replace("Gold photo", "Photo").replace("Chicken mascot", "Mascot"))}</text>`}</g>`;
  };
  let g = `<defs><radialGradient id="lamp" cx=".5" cy=".1" r=".95"><stop stop-color="#4a3112"/><stop offset=".55" stop-color="#221a14"/><stop offset="1" stop-color="#161416"/></radialGradient></defs><path class="floor" d="M${X(-27.6)} ${Y(7.8)}H${X(8)}V${Y(-8)}H${X(-27.6)}Z"/><path class="floor" d="M${X(-27.6)} ${Y(43.6)}H${X(8)}V${Y(8.6)}H${X(-27.6)}Z"/>
    <path class="stage-s" d="M${X(-24.5)} ${Y(43)}H${X(5.1)}V${Y(39.5)}Q${X(-9.7)} ${Y(33.7)} ${X(-24.5)} ${Y(39.5)}Z"/>
    <text class="lbl dim" x="${X(-4)}" y="${Y(34.9)}">Ballroom</text><text class="lbl dim" x="${X(-24.4)}" y="${Y(-6.4)}">Foyer</text>
    <path class="carpet" d="M${CARPET.map((c) => X(c[1]) + " " + Y(c[0])).join("L")}"/><path class="hoops" d="M${X(-19.6)} ${Y(8.8)}V${Y(13.1)}H${X(-17.2)}"/>
    <rect class="desk" x="${X(-13.6)}" y="${Y(11)}" width="80" height="13" rx="2"/>`;
  g += `<text class="lbl" x="${X(-9.8)}" y="${Y(38.7)}">Stage</text>`;
  for (let t = 1; t <= TABLES.length; t++) if (t !== mine) g += table(t);
  if (r) g += `<path class="route-b" d="${r}"/><path class="route" d="${r}"/>`;
  if (mine) g += table(mine);
  g += event.places.map(pin).join("");
  g += `<g><circle cx="${X(HERE[1])}" cy="${Y(HERE[0])}" r="6" fill="#fff"/><circle cx="${X(HERE[1])}" cy="${Y(HERE[0])}" r="3.6" fill="#2f7bff"/><text class="lbl" x="${X(HERE[1])}" y="${Y(HERE[0]) + 18}">You scanned here</text></g>`;
  $("world").innerHTML = g;
  $("chips").innerHTML = (mine ? `<button class="foil" type="button" data-focus="me">My table</button>` : `<button class="foil" type="button" data-do="search">Find my table</button>`) + event.places.map((p) => `<button type="button" data-focus="${p.id}">${esc(p.name)}</button>`).join("");
}
const cam = { x: 0, y: 0, k: 1, min: 1, W: 0, H: 0, top: 0, bot: 0, anim: 0, set: false };
function paint() {
  const { W, H, top, bot } = cam, mw = MW * cam.k, mh = MH * cam.k, vh = H - top - bot;
  // keep the plan on screen
  const lock = (v, m, a, l) => (m <= l ? a + (l - m) / 2 : Math.min(a + 60, Math.max(a + l - m - 60, v)));
  cam.x = lock(cam.x, mw, 0, W);
  cam.y = lock(cam.y, mh, top, vh);
  $("world").setAttribute("transform", `translate(${cam.x.toFixed(2)} ${cam.y.toFixed(2)}) scale(${cam.k.toFixed(4)})`);
}
function fitMap() {
  const b = $("mapview"), W = b.clientWidth, H = b.clientHeight;
  if (!W || (cam.set && cam.W === W && cam.H === H)) return;
  Object.assign(cam, { W, H, top: document.querySelector(".maphead").offsetHeight - 14, bot: $("bar").offsetHeight + 8 });
  $("plan").setAttribute("viewBox", `0 0 ${W} ${H}`);
  cam.min = Math.min(W / MW, (H - cam.top - cam.bot) / MH);
  cam.k = cam.min;
  cam.set = true;
  paint();
}
function fly(mx, my, k) {
  cancelAnimationFrame(cam.anim);
  clearTimeout(cam.late);
  k = Math.max(cam.min, Math.min(cam.min * 5, k));
  const from = { x: cam.x, y: cam.y, k: cam.k }, cx = cam.W / 2, cy = cam.top + (cam.H - cam.top - cam.bot) / 2;
  const to = { x: cx - mx * k, y: cy - my * k, k };
  const end = () => {
    cancelAnimationFrame(cam.anim);
    Object.assign(cam, to);
    paint();
  };
  if (calm) return end();
  const t0 = performance.now(), T = 650;
  const tick = (t) => {
    const p = Math.min(1, (t - t0) / T), e = 1 - Math.pow(1 - p, 3);
    for (const a of ["x", "y", "k"]) cam[a] = from[a] + (to[a] - from[a]) * e;
    paint();
    if (p < 1) cam.anim = requestAnimationFrame(tick);
    else clearTimeout(cam.late);
  };
  cam.anim = requestAnimationFrame(tick);
  cam.late = setTimeout(end, T + 150);
}
function focusMap(id) {
  const later = tab !== "map";
  if (later) location.hash = "map";
  setTimeout(
    () => {
      fitMap();
      if (id === "me") {
        const p = seatOf(me.table);
        if (!p) return;
        // frame the whole walk, from the seating chart to the table
        const xs = [X(HERE[1]), X(-9.6), X(p.z)], x1 = Math.min(...xs), x2 = Math.max(...xs), y1 = Y(HERE[0]), y2 = Y(p.x);
        const k = Math.min(cam.W / (x2 - x1 + 70), (cam.H - cam.top - cam.bot) / (Math.abs(y1 - y2) + 100));
        fly((x1 + x2) / 2, (y1 + y2) / 2, k);
      } else {
        const p = placeOf(id);
        fly(X(p.at[1]), Y(p.at[0]), cam.min * 2.1);
      }
    },
    later ? 260 : 0,
  );
}
{
  const v = $("mapview"), pts = new Map();
  let moved = 0, hit = null, gap = 0;
  const pos = (e) => {
    const b = v.getBoundingClientRect();
    return [e.clientX - b.left, e.clientY - b.top];
  };
  const zoomAt = (px, py, f) => {
    const k = Math.max(cam.min, Math.min(cam.min * 5, cam.k * f));
    cam.x = px - ((px - cam.x) * k) / cam.k;
    cam.y = py - ((py - cam.y) * k) / cam.k;
    cam.k = k;
    paint();
  };
  v.addEventListener("pointerdown", (e) => {
    cancelAnimationFrame(cam.anim);
    clearTimeout(cam.late);
    if (!pts.size) (moved = 0), (hit = e.target.closest("[data-t],[data-p]"));
    pts.set(e.pointerId, pos(e));
    v.setPointerCapture(e.pointerId);
    if (pts.size === 2) {
      const [a, b] = [...pts.values()];
      gap = Math.hypot(a[0] - b[0], a[1] - b[1]);
      moved = 99;
    }
  });
  v.addEventListener("pointermove", (e) => {
    const was = pts.get(e.pointerId);
    if (!was) return;
    const now = pos(e);
    pts.set(e.pointerId, now);
    const n = pts.size;
    cam.x += (now[0] - was[0]) / n;
    cam.y += (now[1] - was[1]) / n;
    moved += Math.hypot(now[0] - was[0], now[1] - was[1]);
    if (n === 2) {
      const [a, b] = [...pts.values()], g = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (gap) zoomAt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, g / gap);
      gap = g;
    } else paint();
  });
  const up = (e) => {
    if (!pts.delete(e.pointerId)) return;
    if (e.type === "pointerup" && moved < 8 && hit) hit.dataset.t ? tableSheet(+hit.dataset.t) : placeSheet(hit.dataset.p, true);
    if (!pts.size) hit = null;
  };
  v.addEventListener("pointerup", up);
  v.addEventListener("pointercancel", up);
  v.addEventListener("wheel", (e) => (e.preventDefault(), zoomAt(...pos(e), Math.exp(-e.deltaY * 0.0016))), { passive: false });
  v.addEventListener("keydown", (e) => {
    const p = e.target.closest("[data-p]");
    if (p && (e.key === "Enter" || e.key === " ")) e.preventDefault(), placeSheet(p.dataset.p, true);
  });
  addEventListener("resize", () => tab === "map" && fitMap());
}

/* ================= agenda ================= */
let day = "gala";
// "18:30" and "19:00" read as "6:30 – 7:00 PM"
const hour = (t) => `${+t.slice(0, 2) % 12 || 12}${t.slice(2)}`;
const span = (it) => `${hour(it.time)}${it.end ? " – " + hour(it.end) : ""} ${(it.end || it.time) < "12" ? "AM" : "PM"}`;
function agenda(id, focus) {
  const s = event.sessions.find((x) => x.id === id) || event.sessions[event.sessions.length - 1];
  if (!s) return;
  day = s.id;
  const on = event.draft ? null : (upNext() || {}).on;
  $("days").hidden = event.sessions.length < 2; // one session needs no tabs
  $("days").innerHTML = event.sessions.map((x) => `<button type="button" role="tab" id="tab-${x.id}" data-s="${x.id}" aria-selected="${x === s}" aria-controls="sess" tabindex="${x === s ? 0 : -1}">${esc(x.tab)}</button>`).join("");
  $("sess").setAttribute("aria-labelledby", "tab-" + s.id);
  $("sess").innerHTML =
    `<h2>${esc(s.name)}</h2><ol class="dunes">` +
    s.items
      .map((it, i) => {
        const now = on && on.s === s.id && on.i === i;
        return `<li class="${it.img ? "" : "plain"}"><div><time datetime="${s.date}T${it.time}">${span(it)}</time>${now ? '<span class="now">Now</span>' : ""}<h3>${esc(it.title)}</h3>${it.text ? `<p>${esc(it.text)}</p>` : ""}${it.place ? `<button class="text" type="button" data-find="${it.place}">Show on the map</button>` : ""}</div>${it.img ? `<img class="thumb" src="assets/${esc(it.img)}.webp" alt="" loading="lazy">` : ""}</li>`;
      })
      .join("") +
    "</ol>";
  dune();
  if (focus) $("tab-" + s.id).focus({ preventScroll: true });
}
// golden line like the dunes on the badge, swinging from stop to stop
function dune() {
  const ol = document.querySelector(".dunes");
  if (!ol || !ol.offsetHeight) return;
  ol.querySelector(":scope > svg")?.remove();
  const pts = [...ol.querySelectorAll("li")].map((li, i) => [i % 2 ? 32 : 12, li.offsetTop + li.offsetHeight / 2]);
  const run = (list, w, dir) =>
    list.slice(1).map((b, i) => {
      const a = list[i], h = (Math.abs(b[1] - a[1]) / 2) * dir;
      return `C${a[0] + w} ${a[1] + h} ${b[0] + w} ${b[1] - h} ${b}`;
    }).join("");
  ol.insertAdjacentHTML("afterbegin", `<svg aria-hidden="true"><path d="M${pts[0]}${run(pts, 3, 1)}${run(pts.slice().reverse(), -2, -1)}Z" fill="#c9a24a"/>${pts.map((p) => `<circle cx="${p[0]}" cy="${p[1]}" r="6.500" fill="#f4c542" stroke="#0b0b0c" stroke-width="3"/>`).join("")}</svg>`);
}
$("days").addEventListener("click", (e) => e.target.dataset.s && agenda(e.target.dataset.s, true));
$("days").addEventListener("keydown", (e) => {
  const k = { ArrowRight: 1, ArrowLeft: -1 }[e.key], n = event.sessions.length;
  if (k) agenda(event.sessions[(event.sessions.findIndex((s) => s.id === day) + k + n) % n].id, true);
});
addEventListener("resize", dune);

/* ================= menu ================= */
function menu(veg) {
  const m = event.menu;
  $("s-menu").innerHTML = `
    <header class="platter"><img src="assets/p-dinner.webp" alt=""><div><h1>Gala dinner</h1><p>${m.draft ? "Sample menu, still to be confirmed." : "Served at your table."}</p></div></header>
    <label class="veg">Vegetarian only<input type="checkbox" role="switch" id="veg" ${veg ? "checked" : ""}></label>
    ${m.courses
      .map((c) => ({ ...c, items: c.items.filter((i) => !veg || i.veg) }))
      .filter((c) => c.items.length)
      .map((c) => `<section class="course"><h2>${esc(c.name)}<svg viewBox="0 0 200 12" preserveAspectRatio="none" aria-hidden="true"><path d="M0 7Q50 -3 100 6T200 3Q150 12 100 8T0 7Z" fill="#c9a24a"/></svg></h2><ul>${c.items.map((i) => `<li><b>${esc(i.name)}</b>${i.veg ? '<span class="leaf">Vegetarian</span>' : ""}<p>${esc(i.text || "")}</p></li>`).join("")}</ul></section>`)
      .join("")}`;
  $("veg").onchange = (e) => {
    const top = $("s-menu").scrollTop;
    menu(e.target.checked);
    $("s-menu").scrollTop = top;
    $("veg").focus({ preventScroll: true });
  };
}

/* ================= photos: made on the phone, nothing is uploaded ================= */
const pic = { img: null, x: 0, y: 0, z: 1, style: "bucket" };
const art = {};
const load = (src) => new Promise((ok, no) => {
  const i = new Image();
  i.onload = () => ok(i);
  i.onerror = no;
  i.src = src;
});
function bucketPath(c, x, y, w, h) {
  const p = (a, b) => [x + a * w, y + b * h];
  c.beginPath();
  c.moveTo(...p(0.004, 0.1));
  c.quadraticCurveTo(...p(0, 0.06), ...p(0.06, 0.045));
  c.quadraticCurveTo(...p(0.5, -0.045), ...p(0.94, 0.045));
  c.quadraticCurveTo(...p(1, 0.06), ...p(0.996, 0.1));
  c.lineTo(...p(0.868, 0.93));
  c.quadraticCurveTo(...p(0.855, 0.975), ...p(0.8, 0.982));
  c.quadraticCurveTo(...p(0.5, 1.018), ...p(0.2, 0.982));
  c.quadraticCurveTo(...p(0.145, 0.975), ...p(0.132, 0.93));
  c.closePath();
}
const BOX = { bucket: [70, 60, 940, 930], full: [0, 0, 1080, 1350] };
async function frame() {
  if (!art.word) {
    const get = (n) => load(`assets/${n}.webp`);
    const [word, sky2, lands] = await Promise.all([get("lettering"), get("skyline-a"), get("skyline-c")]);
    // skylines tinted bronze
    const tint = (im, col) => {
      const c = document.createElement("canvas"), x = c.getContext("2d");
      c.width = 1080;
      c.height = Math.round((1080 * im.naturalHeight) / im.naturalWidth);
      x.drawImage(im, 0, 0, c.width, c.height);
      x.globalCompositeOperation = "source-in";
      x.fillStyle = col;
      x.fillRect(0, 0, c.width, c.height);
      return c;
    };
    Object.assign(art, { word, low: tint(lands, "#4c3412"), high: tint(sky2, "#2f2214") });
    await document.fonts.load("600 34px Outfit").catch(() => {});
  }
  const c = $("card").getContext("2d"), full = pic.style === "full" && pic.img, [x, y, w, h] = BOX[full ? "full" : "bucket"];
  const bg = c.createRadialGradient(540, 420, 60, 540, 560, 1000);
  bg.addColorStop(0, "#4a2c10");
  bg.addColorStop(1, "#0b0908");
  c.fillStyle = bg;
  c.fillRect(0, 0, 1080, 1350);
  if (!full) c.drawImage(art.low, 0, 1350 - art.low.height + 6);
  c.save();
  if (!full) bucketPath(c, x, y, w, h), c.clip();
  c.fillStyle = "#08080a";
  c.fillRect(x, y, w, h);
  if (pic.img) {
    const s = Math.max(w / pic.img.width, h / pic.img.height) * pic.z, iw = pic.img.width * s, ih = pic.img.height * s;
    const mx = (iw - w) / 2, my = (ih - h) / 2;
    pic.x = Math.max(-mx, Math.min(mx, pic.x));
    pic.y = Math.max(-my, Math.min(my, pic.y));
    c.drawImage(pic.img, x + w / 2 - iw / 2 + pic.x, y + h / 2 - ih / 2 + pic.y, iw, ih);
  } else {
    c.drawImage(art.high, 0, 110);
    // a guest-shaped space, waiting
    c.fillStyle = "#3a2a14";
    c.beginPath();
    c.arc(540, 480, 128, 0, 7);
    c.fill();
    c.beginPath();
    c.ellipse(540, 860, 262, 230, 0, Math.PI, 0);
    c.fill();
  }
  const sh = c.createLinearGradient(0, y + h * (full ? 0.6 : 0.62), 0, y + h);
  sh.addColorStop(0, "rgba(6,5,5,0)");
  sh.addColorStop(1, full ? "rgba(6,5,5,.95)" : "rgba(6,5,5,.8)");
  c.fillStyle = sh;
  c.fillRect(x, y, w, h);
  c.restore();
  const gold = c.createLinearGradient(0, 0, 260, 1350);
  ["#ffdf6b", "#e3a51c", "#ffd95c", "#d99a16"].forEach((k, i) => gold.addColorStop(i / 3, k));
  c.strokeStyle = gold;
  c.lineJoin = "round";
  if (full) {
    c.lineWidth = 16;
    c.strokeRect(30, 30, 1020, 1290);
  } else {
    c.lineWidth = 24;
    c.save();
    c.shadowColor = "rgba(244,180,50,.55)";
    c.shadowBlur = 46;
    bucketPath(c, x, y, w, h);
    c.stroke();
    c.restore();
  }
  const ww = full ? 720 : 800, wh = (ww * art.word.naturalHeight) / art.word.naturalWidth, wy = full ? 910 : 826;
  c.save();
  c.shadowColor = "rgba(0,0,0,.85)";
  c.shadowBlur = 30;
  c.drawImage(art.word, 540 - ww / 2, wy, ww, wh);
  c.shadowBlur = 12;
  c.fillStyle = "#f7ecd2";
  c.font = "600 38px Outfit, sans-serif";
  c.textAlign = "center";
  c.fillText("Gala night, 20 April 2027", 540, full ? 1252 : 1190);
  c.restore();
}
function editing(on) {
  $("s-photos").classList.toggle("editing", on);
  $("snap").hidden = on;
  $("edit").hidden = !on;
  $("card").setAttribute("aria-label", on ? "Your framed photo" : "Photo frame");
}
for (const f of $("snap").querySelectorAll("input"))
  f.onchange = async () => {
    const file = f.files[0];
    f.value = "";
    if (!file) return;
    try {
      const url = URL.createObjectURL(file), i = await load(url);
      // a smaller copy keeps dragging smooth
      const s = Math.min(1, 2000 / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement("canvas");
      c.width = Math.round(i.naturalWidth * s);
      c.height = Math.round(i.naturalHeight * s);
      c.getContext("2d").drawImage(i, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      Object.assign(pic, { img: c, x: 0, y: 0, z: 1 });
      $("pz").value = 1;
      editing(true);
      frame();
    } catch (e) {
      sheet(`<div class="in bare"><h2 id="sheet-t">That photo didn’t open</h2><p>Choose a JPG or PNG picture, or take a new photo.</p><button class="btn foil" type="button" data-do="close">OK</button></div>`);
    }
  };
$("pz").oninput = (e) => ((pic.z = +e.target.value), frame());
$("styles").onclick = (e) => {
  if (!e.target.dataset.style) return;
  pic.style = e.target.dataset.style;
  for (const b of $("styles").children) b.setAttribute("aria-pressed", b === e.target);
  frame();
};
{
  const c = $("card");
  let at = null;
  c.onpointerdown = (e) => pic.img && ((at = [e.clientX, e.clientY]), c.setPointerCapture(e.pointerId));
  c.onpointermove = (e) => {
    if (!at) return;
    const k = 1080 / c.clientWidth;
    pic.x += (e.clientX - at[0]) * k;
    pic.y += (e.clientY - at[1]) * k;
    at = [e.clientX, e.clientY];
    frame();
  };
  c.onpointerup = c.onpointercancel = () => (at = null);
}
$("redo").onclick = () => {
  pic.img = null;
  editing(false);
  frame();
};
// my photos live in this browser's own storage
const db = () => new Promise((ok, no) => {
  const r = indexedDB.open("rgm-fest", 1);
  r.onupgradeneeded = () => r.result.createObjectStore("photos", { autoIncrement: true });
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
});
async function photos(mode, fn) {
  const d = await db();
  return new Promise((ok, no) => {
    const t = d.transaction("photos", mode), r = fn(t.objectStore("photos"));
    t.oncomplete = () => (d.close(), ok(r && r.result));
    t.onerror = () => no(t.error);
  });
}
let mine = [];
async function gallery() {
  try {
    const [keys, blobs] = [await photos("readonly", (s) => s.getAllKeys()), await photos("readonly", (s) => s.getAll())];
    mine.forEach((m) => URL.revokeObjectURL(m.url));
    mine = keys.map((k, i) => ({ k, blob: blobs[i], url: URL.createObjectURL(blobs[i]) })).reverse();
  } catch (e) {
    mine = [];
  }
  $("mine").hidden = !mine.length;
  $("grid").innerHTML = mine.map((m, i) => `<button type="button" data-photo="${i}" aria-label="Open photo ${i + 1}"><img src="${m.url}" alt=""></button>`).join("");
}
async function send(blob) {
  const file = new File([blob], "rgm-fest-2027.jpg", { type: "image/jpeg" });
  if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
    try {
      return await navigator.share({ files: [file] });
    } catch (e) {
      if (e.name === "AbortError") return;
    }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
$("share").onclick = async () => {
  const blob = await new Promise((r) => $("card").toBlob(r, "image/jpeg", 0.92));
  const keep = photos("readwrite", (s) => s.add(blob)).then(gallery).catch(() => {});
  await send(blob);
  await keep;
};

/* ================= taps ================= */
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-do],[data-place],[data-find],[data-focus],[data-agenda],[data-zoom],[data-photo]");
  if (!b) return;
  const d = b.dataset;
  if (d.place) placeSheet(d.place);
  if (d.find) $("sheet").open && $("sheet").close(), focusMap(d.find);
  if (d.focus) focusMap(d.focus);
  if (d.agenda) agenda(d.agenda), (location.hash = "agenda");
  if (d.zoom) {
    const cx = (cam.W / 2 - cam.x) / cam.k, cy = (cam.top + (cam.H - cam.top - cam.bot) / 2 - cam.y) / cam.k;
    fly(cx, cy, cam.k * +d.zoom);
  }
  if (d.photo) {
    const m = mine[+d.photo];
    sheet(`<img class="full" src="${m.url}" alt="Your framed photo"><div class="in"><h2 id="sheet-t" class="sr">My photo</h2><button class="btn foil" type="button" data-do="resend" data-i="${d.photo}">${icon("share")}Save or share</button><button class="text" type="button" data-do="remove" data-i="${d.photo}">Delete this photo</button></div>`);
  }
  if (d.do === "search") openSearch();
  if (d.do === "cancel") $("search").close();
  if (d.do === "close") $("sheet").close();
  if (d.do === "look") enter("home");
  if (d.do === "route") focusMap("me");
  if (d.do === "resend") send(mine[+d.i].blob);
  if (d.do === "remove") {
    $("sheet").close();
    photos("readwrite", (s) => s.delete(mine[+d.i].k)).then(gallery);
  }
  if (d.do === "me")
    sheet(`<div class="in bare"><h2 id="sheet-t">${esc(me.name)}</h2><p>${esc([me.market, "Table " + me.table].filter(Boolean).join(", "))}</p><button class="btn foil" type="button" data-do="search">${icon("search")}Search another name</button><button class="text" type="button" data-do="close">Close</button></div>`);
});

/* ================= start ================= */
(async () => {
  const get = async (u) => {
    const r = await fetch(u, { cache: "no-cache" });
    if (!r.ok) throw new Error(u + " " + r.status);
    return r;
  };
  try {
    const [g, e] = await Promise.all([get("data/guests.csv").then((r) => r.text()), get("data/event.json").then((r) => r.json())]);
    guests = parseCSV(g);
    event = e;
  } catch (err) {
    console.error(err);
    $("welcome").hidden = false;
    $("welcome").querySelector("h1").textContent = "The app didn’t load";
    $("welcome").querySelector("p").textContent = "Check your connection and refresh, or ask at the registration desk.";
    $("welcome").querySelectorAll("button").forEach((b) => (b.hidden = true));
    return;
  }
  $("adraft").hidden = !event.draft;
  const n = upNext();
  agenda(n ? n.s : "gala");
  // menu(false);
  // gallery();
  // same phone again: go straight back to the guest's table, read from the current list
  try {
    const was = JSON.parse(localStorage.getItem(KEY)), g = was ? guests.filter((x) => x.name === was.name && x.market === was.market) : [];
    if (g.length === 1) me = g[0];
  } catch (e) {}
  const to = location.hash.slice(1);
  if (me || TABS.includes(to)) return enter(TABS.includes(to) ? to : "home");
  $("welcome").hidden = false;
  sky.run(true);
})();
