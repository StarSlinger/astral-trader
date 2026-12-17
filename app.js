"use strict";

const ACCENT = {
  green: ["#145234", "#07140e"],
  cyan: ["#0c4a58", "#071014"],
  yellow: ["#4a3810", "#120e08"],
  white: ["#323848", "#0c0e12"],
  red: ["#5a2420", "#140808"],
  blue: ["#1a3c6e", "#070b14"],
  magenta: ["#5a2050", "#120810"],
};

const FAMILIES = [
  "cradle", "yard", "haven", "hub", "intake", "works",
  "cells", "harvest", "crossroad", "debris", "void", "veil",
];

const EDGE = {
  two: "#7f93a8",
  one: "#d5dde6",
  fog: "#3d4a5c",
  portal: "#d7b56a",
  current: "#9b8cff",
  void: "#e08aa0",
};

const EDGE_GLYPH = { portal: "=", current: "»", void: "~", one: ">", fog: "" };

const ui = {
  meta: null,
  view: null,
  screen: "here",
  depth: 2,
  map: null,
  flash: "",
  error: "",
  qty: {},
  offers: {},
  quotes: {},
  busy: false,
  modal: null,
};

const main = document.getElementById("main");

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[ch]));
}

function count(n, word) {
  return n + " " + word + (n === 1 ? "" : "s");
}

function money(n) {
  return Number(n || 0).toLocaleString("en-GB");
}

async function api(method, path, body) {
  if (window.ASTRAL_STATIC) {
    if (typeof window.astralStaticApi !== "function") {
      throw new Error("The game is still starting.");
    }
    return window.astralStaticApi(method, path, body);
  }
  const opts = { method, headers: {} };
  if (body !== undefined) {
    opts.headers["Content-Type"] = "application/json";
    opts.body = JSON.stringify(body);
  }
  const res = await fetch(path, opts);
  let data = {};
  try {
    data = await res.json();
  } catch (_err) {
    data = {};
  }
  if (!res.ok) {
    const err = new Error(data.error || "The game could not do that.");
    err.data = data;
    throw err;
  }
  return data;
}

function apply(data) {
  if (data.state) ui.view = data.state;
  if (data.flash) ui.flash = data.flash;
  if (data.map) ui.map = data.map;
  if (data.quotes) {
    ui.quotes = {};
    data.quotes.forEach((row) => { ui.quotes[row.commodity] = row; });
  }
  if (Array.isArray(data.slots)) ui.slots = data.slots;
  ui.error = "";
}

function run(work) {
  if (ui.busy) return Promise.resolve();
  ui.busy = true;
  return Promise.resolve()
    .then(work)
    .catch((err) => {
      ui.error = err.message || "The game could not do that.";
      if (err.data && err.data.state) ui.view = err.data.state;
      render();
    })
    .finally(() => { ui.busy = false; });
}

function readOffers() {
  document.querySelectorAll("[data-offer]").forEach((el) => {
    ui.offers[el.dataset.offer] = el.value;
  });
}

function ensureQty() {
  const port = ui.view && ui.view.here && ui.view.here.port;
  if (!port) return;
  port.goods.forEach((good) => {
    if (ui.qty[good.id] == null) ui.qty[good.id] = good.max;
    if (ui.qty[good.id] > good.max) ui.qty[good.id] = good.max;
  });
}

function banner() {
  let html = "";
  if (ui.error) html += `<p class="error" role="alert">${esc(ui.error)}</p>`;
  if (ui.flash) html += `<p class="flash" role="status">${esc(ui.flash)}</p>`;
  return html;
}

function renderStatus() {
  const status = document.getElementById("status");
  const tabs = document.getElementById("tabs");
  const qa = document.getElementById("qa");
  if (!ui.view) {
    status.hidden = true;
    tabs.hidden = true;
    qa.hidden = true;
    return;
  }
  status.hidden = false;
  tabs.hidden = false;
  qa.hidden = false;
  const player = ui.view.player;
  const here = ui.view.here;
  document.getElementById("st-sector").textContent = String(player.sector);
  document.getElementById("st-plane").textContent = here.plane_name;
  document.getElementById("st-marks").textContent = money(player.marks);
  document.getElementById("st-holds").textContent = player.holds_used + "/" + player.holds;
  document.getElementById("st-turns").textContent = player.turns + "/" + player.turns_cap;
  document.getElementById("qa-version").textContent = "Version " + ui.view.version;
  document.getElementById("qa-seed").textContent = "Seed " + ui.view.seed;
  document.getElementById("qa-plane").textContent = here.plane_name;
  tabs.querySelectorAll("button").forEach((button) => {
    const on = button.dataset.screen === ui.screen;
    button.setAttribute("aria-current", on ? "page" : "false");
  });
}

function render() {
  readOffers();
  ensureQty();
  renderStatus();
  if (!ui.view) {
    main.innerHTML = gateHtml();
    return;
  }
  const screens = {
    here: hereHtml,
    trade: tradeHtml,
    map: mapHtml,
    land: landHtml,
    yard: yardHtml,
    more: moreHtml,
  };
  const draw = screens[ui.screen] || hereHtml;
  main.innerHTML = banner() + draw();
}

function gateHtml() {
  const meta = ui.meta || {};
  const min = meta.sectors_min || 200;
  const max = meta.sectors_max || 1000;
  const sectors = meta.sectors_default || 200;
  const seed = meta.seed_hint || 424242;
  const species = (meta.species && meta.species[0]) || { id: "human", summary: "Humans start on Terra." };
  return banner() + `
    <form id="gate" class="card">
      <h1>Astral Trader</h1>
      <p>${esc(species.summary)}</p>
      <input type="hidden" name="species" value="${esc(species.id)}">
      <label>Captain <input name="captain" maxlength="24" value="Independent" autocomplete="off"></label>
      <label>Ship <input name="ship" maxlength="24" value="Tin Sparrow" autocomplete="off"></label>
      <label>Sectors (${min} to ${max})
        <input name="sectors" inputmode="numeric" value="${sectors}">
      </label>
      <label>Seed <input name="seed" inputmode="numeric" value="${seed}" placeholder="Blank for a new universe"></label>
      <button class="primary" type="submit">New game</button>
    </form>`;
}

function skyStyle(sky) {
  const pair = ACCENT[sky.accent] || ACCENT.blue;
  const family = FAMILIES.indexOf(sky.family) >= 0 ? sky.family : "void";
  return { pair, family };
}

function craftSvg(feature) {
  const marks = {
    planet: `<circle cx="58" cy="14" r="7" fill="#d7e6c8"/>`,
    comet: `<path d="M50 10l16 6-16 2z" fill="#f2e2b0"/>`,
    station: `<rect x="50" y="8" width="16" height="8" fill="#d5dde6"/>`,
    scaffold: `<path d="M50 8h16M50 16h16M54 8v8M62 8v8" stroke="#e4b15a" fill="none"/>`,
    plume: `<path d="M52 18c6-10 14-8 16-2-8 2-12 6-16 2z" fill="#e08aa0"/>`,
  };
  return `<svg class="craft" viewBox="0 0 72 48" aria-hidden="true">
    <polygon points="6,26 34,10 28,26 34,40" fill="#f7f1e4"/>
    ${marks[feature] || ""}
  </svg>`;
}

function hereHtml() {
  const here = ui.view.here;
  const sky = skyStyle(here.sky);
  const exits = here.exits.map((exit) => `
    <button type="button" class="chip ${esc(exit.kind)}" data-act="lane" data-dest="${exit.dest}" data-kind="${esc(exit.kind)}">
      ${esc(exit.label)}
      <small>${count(exit.turns, "turn")}</small>
    </button>`).join("");
  const news = ui.view.bulletin.map((row) => `<li>${esc(row.note)}</li>`).join("");
  const log = ui.view.flash_log.map((line) => `<li>${esc(line)}</li>`).join("");
  const port = here.port
    ? `<p>${esc(here.port.name)}, class ${here.port.class} (${esc(here.port.pattern)}).</p>`
    : (here.anchorage ? "<p>Anchorage sells hulls and cargo holds. It does not trade goods.</p>" : "<p>No port in this sector.</p>");
  const yard = here.anchorage
    ? `<button type="button" class="primary" data-act="tab" data-screen="yard">Shipyard</button>`
    : "";
  return `
    <section class="sky ${sky.family}" style="--sky-a:${sky.pair[0]};--sky-b:${sky.pair[1]}">
      ${craftSvg(here.sky.feature)}
      <p class="sky-label">${esc(here.sky.label)}</p>
      <h1>${esc(here.name)}</h1>
      <p class="meta">Sector ${here.id} · ${esc(here.region)} · ${esc(here.plane_name)}</p>
    </section>
    <p class="beacon">${esc(here.beacon)}</p>
    ${port}
    ${yard}
    <h2>Lanes</h2>
    <div class="chips">${exits || "<p>No lane leaves this sector.</p>"}</div>
    ${plotHtml()}
    <h2>Bulletin</h2>
    <ul class="news">${news}</ul>
    <h2>News</h2>
    <ul class="news">${log}</ul>`;
}

function plotHtml() {
  const picks = (ui.view.charted || []).slice(0, 40).map((row) => `
    <button type="button" data-act="plot" data-dest="${row.id}">${row.id} ${esc(row.name)}</button>
  `).join("");
  return `<h2>Plot course</h2>
    <form id="plot-form" class="card">
      <label>Sector number <input name="dest" inputmode="numeric" placeholder="Sector"></label>
      <button type="submit">Plot</button>
    </form>
    <div class="chips">${picks}</div>`;
}

function tradeHtml() {
  const here = ui.view.here;
  const player = ui.view.player;
  if (!here.port) {
    const note = here.anchorage
      ? "Anchorage does not trade goods. The yard fits hulls and holds."
      : "There is no port in this sector.";
    return `<section class="card"><h2>Trade</h2><p>${note}</p>
      ${here.anchorage ? `<button type="button" data-act="tab" data-screen="yard">Shipyard</button>` : ""}
    </section>`;
  }
  if (!player.docked) {
    return `<section class="card"><h2>${esc(here.port.name)}</h2>
      <p>Class ${here.port.class} (${esc(here.port.pattern)}). Dock to buy or sell.</p>
      <button type="button" class="primary" data-act="dock">Dock</button>
      ${goodsHtml(false)}
    </section>`;
  }
  return `<section class="card"><h2>${esc(here.port.name)}</h2>
    <p>Docked. ${player.holds_free} empty ${player.holds_free === 1 ? "hold" : "holds"}.</p>
    <button type="button" data-act="cast-off">Cast off</button>
    ${goodsHtml(true)}
  </section>`;
}

function goodsHtml(live) {
  return ui.view.here.port.goods.map((good) => {
    const qty = ui.qty[good.id] || 0;
    const quote = ui.quotes[good.id];
    const verb = good.side === "selling" ? "Buy" : "Sell";
    const band = quote && quote.qty === qty
      ? `Fair ${money(quote.fair)} marks for ${qty}. Band ${money(quote.low)} to ${money(quote.high)}.`
      : `${money(good.unit)} marks each.`;
    const offer = ui.offers[good.id] || "";
    const controls = live ? `
      <div class="row">
        <button type="button" data-act="qty" data-good="${esc(good.id)}" data-step="-5">−5</button>
        <button type="button" data-act="qty" data-good="${esc(good.id)}" data-step="5">+5</button>
        <button type="button" data-act="qty" data-good="${esc(good.id)}" data-step="max">Max</button>
      </div>
      <p class="qty">${qty}</p>
      <label>Haggle total, or leave blank for the fair price
        <input data-offer="${esc(good.id)}" id="offer-${esc(good.id)}" inputmode="numeric" value="${esc(offer)}">
      </label>
      <button type="button" class="primary" data-act="trade" data-good="${esc(good.id)}" ${qty < 1 ? "disabled" : ""}>${verb}</button>
    ` : "";
    return `<article class="good">
      <h3>${esc(good.name)}</h3>
      <p>${good.side === "selling" ? "Port sells" : "Port buys"} · stock ${good.stock} · aboard ${good.aboard} · max ${good.max}</p>
      <p>${band}</p>
      ${controls}
    </article>`;
  }).join("");
}

function mapHtml() {
  const depths = [1, 2, 3, 4, 5, 6].map((depth) => `
    <button type="button" data-act="depth" data-depth="${depth}" ${depth === ui.depth ? 'class="primary"' : ""}>${depth}</button>
  `).join("");
  if (!ui.map) return `<h2>Map</h2><div class="depths">${depths}</div><p>Drawing the chart.</p>`;
  const map = ui.map;
  const boxW = 104;
  const boxH = 72;
  const gapX = 36;
  const gapY = 28;
  let width = boxW;
  let height = boxH;
  const placed = map.nodes.map((node) => {
    const x = node.column * (boxW + gapX);
    const y = node.row * (boxH + gapY);
    width = Math.max(width, x + boxW + 8);
    height = Math.max(height, y + boxH + 8);
    return { node, x, y };
  });
  const byId = {};
  placed.forEach((item) => { byId[item.node.id] = item; });
  const lines = map.edges.map((edge) => {
    const a = byId[edge.source];
    const b = byId[edge.target];
    if (!a || !b) return "";
    const x1 = a.x + boxW / 2;
    const y1 = a.y + boxH / 2;
    const x2 = b.x + boxW / 2;
    const y2 = b.y + boxH / 2;
    const colour = EDGE[edge.kind] || EDGE.two;
    const dash = edge.kind === "fog" || edge.kind === "void" ? 'stroke-dasharray="4 4"' : "";
    const glyph = EDGE_GLYPH[edge.kind] || "";
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    const label = glyph
      ? `<text x="${mx}" y="${my}" fill="${colour}" font-size="14" text-anchor="middle">${glyph}</text>`
      : "";
    return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${colour}" stroke-width="${edge.on_course ? 3 : 1.5}" ${dash}/>${label}`;
  }).join("");
  const nodes = placed.map(({ node, x, y }) => {
    const here = node.here ? "► " : "";
    const title = node.visibility === "fog" ? "?" : (here + node.id);
    const plane = node.plane ? String(node.plane).replace(" Plane", "") : "";
    const sub = node.visibility === "fog" ? "not visited" : (node.marker + (plane ? " · " + plane : ""));
    const name = node.name || "";
    return `<button type="button" class="node ${node.visibility === "fog" ? "fog" : "full"} ${node.here ? "here" : ""} ${node.on_course ? "on-course" : ""}"
      style="left:${x}px;top:${y}px" data-act="node" data-dest="${node.id}">
      <b>${esc(title)}</b>
      <small>${esc(sub)}</small>
      <em>${esc(name)}</em>
    </button>`;
  }).join("");
  const legend = (map.legend || []).map((item) => `<span><b>${esc(item.glyph)}</b>${esc(item.label)}</span>`).join("");
  return `
    <h2>Map from sector ${map.origin}</h2>
    <p>${esc(map.plane)} · ${count(map.depth, "hop")} · ${map.sectors_in_view} in view</p>
    <div class="depths">${depths}</div>
    <div class="map-scroll">
      <div class="map-board" style="width:${width}px;height:${height}px">
        <svg class="map-lines" width="${width}" height="${height}" aria-hidden="true">${lines}</svg>
        ${nodes}
      </div>
    </div>
    <div class="legend">${legend}</div>`;
}

function landHtml() {
  const planet = ui.view.here.planet;
  if (!planet) return `<section class="card"><h2>Land</h2><p>No planet in this sector.</p></section>`;
  if (!planet.claimable) {
    return `<section class="card"><h2>${esc(planet.name)}</h2>
      <p>Terra is the Meridian Compact homeworld. It cannot be claimed.</p>
    </section>`;
  }
  if (!planet.claimed) {
    return `<section class="card"><h2>${esc(planet.name)}</h2>
      <p>Unclaimed. It can produce ${esc(planet.output)}.</p>
      <button type="button" class="primary" data-act="claim">Claim for ${money(planet.claim_cost)} marks</button>
    </section>`;
  }
  const stock = Object.entries(planet.stock).map(([key, qty]) => `${qty} ${key}`).join(", ");
  const ready = [planet.marks ? money(planet.marks) + " marks" : "", stock].filter(Boolean).join(", ") || "nothing waiting";
  const upgrades = planet.upgrades.map((row) => {
    if (row.maxed) return `<p>${esc(row.label)} is at its limit, level ${row.level}.</p>`;
    return `<button type="button" data-act="upgrade" data-which="${esc(row.which)}">Improve ${esc(row.label)} · ${money(row.cost)} marks</button>`;
  }).join("");
  return `<section class="card"><h2>${esc(planet.name)}</h2>
    <p>Your holding. ${planet.rate} ${esc(planet.output)} each hour. Vault ${planet.vault_cap}.</p>
    <p>Ready: ${esc(planet.waiting || ready)}.</p>
    <button type="button" class="primary" data-act="collect">Collect</button>
    ${upgrades}
  </section>`;
}

function yardHtml() {
  const yard = ui.view.yard;
  const note = yard.here
    ? "You are at the yard."
    : `The shipyard is at Anchorage, sector ${yard.sector}.`;
  const five = yard.room >= 5
    ? `<button type="button" data-act="holds" data-count="5">Fit 5 holds</button>`
    : "";
  const holds = yard.here && yard.room > 0
    ? `<button type="button" data-act="holds" data-count="1">Fit 1 hold · ${money(yard.hold_cost)} marks</button>${five}`
    : `<p>Holds ${yard.holds}/${yard.max_holds}.</p>`;
  const ships = yard.ships.map((ship) => {
    let price = "Not sold here.";
    if (ship.current) price = "Your hull.";
    else if (ship.for_sale && ship.net != null) price = money(ship.net) + " marks after trade-in.";
    else if (ship.note) price = ship.note + ".";
    const buy = yard.here && ship.for_sale && !ship.current
      ? `<button type="button" class="primary" data-act="buy-ship" data-ship="${esc(ship.id)}" data-name="${esc(ship.name)}" data-net="${ship.net}">Buy</button>`
      : "";
    return `<article class="ship">
      <h3>${esc(ship.name)}</h3>
      <p>${ship.turns_per_jump} turns a jump · bay ${ship.max_holds} · ${price}</p>
      <p>${esc(ship.role)}</p>
      ${buy}
    </article>`;
  }).join("");
  return `<section class="card"><h2>Shipyard</h2><p>${note}</p>${yard.here ? holds : ""}</section>${ships}`;
}

function moreHtml() {
  const meta = ui.meta || {};
  const slots = ui.slots || [];
  const slotButtons = slots.length
    ? slots.map((name) => `<button type="button" data-act="load" data-name="${esc(name)}">${esc(name)}</button>`).join("")
    : "<p>No named slots yet.</p>";
  return `
    <form id="again" class="card">
      <h2>New game</h2>
      <label>Captain <input name="captain" maxlength="24" value="${esc(ui.view.player.captain)}"></label>
      <label>Ship <input name="ship" maxlength="24" value="${esc(ui.view.player.ship_name)}"></label>
      <label>Sectors <input name="sectors" inputmode="numeric" value="${ui.view.sector_count}"></label>
      <label>Seed <input name="seed" inputmode="numeric" value="${ui.view.seed}"></label>
      <input type="hidden" name="species" value="${esc(ui.view.player.species)}">
      <button class="primary" type="submit">Start again</button>
    </form>
    <form id="save-form" class="card">
      <h2>Save</h2>
      <label>Slot <input name="slot" maxlength="40" placeholder="phone"></label>
      <button type="submit">Save slot</button>
    </form>
    <section class="card">
      <h2>Load</h2>
      <div class="chips">${slotButtons}</div>
    </section>
    <section class="card">
      <h2>Shipyard</h2>
      <button type="button" data-act="tab" data-screen="yard">Inspect the yard</button>
      <p>${esc(meta.title || "Astral Trader")} ${esc((ui.view && ui.view.version) || "")}</p>
    </section>`;
}

function formBody(form) {
  const data = new FormData(form);
  const body = {
    sectors: Number(data.get("sectors")),
    captain: String(data.get("captain") || ""),
    ship: String(data.get("ship") || ""),
    species: String(data.get("species") || "human"),
  };
  const seed = String(data.get("seed") || "").trim();
  if (seed) body.seed = Number(seed);
  return body;
}

async function startFrom(form) {
  const data = await api("POST", "/api/new", formBody(form));
  ui.qty = {};
  ui.quotes = {};
  ui.map = null;
  ui.screen = "here";
  apply(data);
  render();
}

async function saveSlot(form) {
  const name = String(new FormData(form).get("slot") || "");
  const data = await api("POST", "/api/save", { name });
  apply(data);
  render();
}

async function jump(dest, confirm) {
  const data = await api("POST", "/api/jump", { dest: Number(dest), confirm_void: confirm === true });
  apply(data);
  if (data.needs_void_confirm && data.course) {
    openVoid(data.course);
    render();
    return;
  }
  if (ui.screen === "map") {
    const map = await api("GET", "/api/map?depth=" + ui.depth);
    apply(map);
  }
  render();
}

async function preview(dest) {
  const data = await api("POST", "/api/course", { dest: Number(dest) });
  apply(data);
  if (!data.course) {
    render();
    return;
  }
  if (data.course.crosses_void) openVoid(data.course);
  else openEngage(data.course);
  render();
}

function courseBlurb(course) {
  const path = course.path.join(" > ");
  let text = "Course " + path + ". " + count(course.hops, "hop") + ", " + count(course.turn_cost, "turn") + ".";
  if (course.warning) text += " " + course.warning;
  return text;
}

function openEngage(course) {
  openModal({
    title: "Engage autopilot?",
    body: courseBlurb(course),
    yes: "Engage",
    no: "Stay",
    action: () => jump(course.path[course.path.length - 1], false),
  });
}

function openVoid(course) {
  openModal({
    title: "Enter the Void Sea?",
    body: course.warning || courseBlurb(course),
    yes: "Enter",
    no: "Stay",
    action: () => jump(course.path[course.path.length - 1], true),
  });
}

function openModal(spec) {
  ui.modal = spec;
  document.getElementById("modal-title").textContent = spec.title;
  document.getElementById("modal-body").textContent = spec.body;
  document.getElementById("modal-yes").textContent = spec.yes;
  document.getElementById("modal-no").textContent = spec.no;
  document.getElementById("modal").hidden = false;
}

function closeModal() {
  ui.modal = null;
  document.getElementById("modal").hidden = true;
}

async function refreshQuotes() {
  const port = ui.view && ui.view.here.port;
  if (!port || !ui.view.player.docked) return;
  const lines = port.goods
    .filter((good) => (ui.qty[good.id] || 0) > 0)
    .map((good) => ({ commodity: good.id, qty: ui.qty[good.id] }));
  if (!lines.length) return;
  const data = await api("POST", "/api/quotes", { lines });
  apply(data);
  render();
}

async function openTab(screen) {
  ui.screen = screen;
  if (screen === "map") {
    const data = await api("GET", "/api/map?depth=" + ui.depth);
    apply(data);
  }
  render();
  if (screen === "trade") await refreshQuotes();
}

document.body.addEventListener("submit", (event) => {
  const form = event.target;
  if (!(form instanceof HTMLFormElement)) return;
  if (form.id === "plot-form") {
    event.preventDefault();
    const dest = Number(new FormData(form).get("dest"));
    run(() => preview(dest));
    return;
  }
  if (form.id === "gate" || form.id === "again" || form.id === "save-form") {
    event.preventDefault();
    if (form.id === "save-form") run(() => saveSlot(form));
    else run(() => startFrom(form));
  }
});

document.body.addEventListener("click", (event) => {
  const btn = event.target.closest("[data-act]");
  if (!btn || ui.busy) return;
  const act = btn.dataset.act;
  if (act === "modal-no") {
    closeModal();
    return;
  }
  if (act === "modal-yes") {
    const action = ui.modal && ui.modal.action;
    closeModal();
    if (action) run(() => action());
    return;
  }
  if (act === "tab") {
    run(() => openTab(btn.dataset.screen));
    return;
  }
  if (act === "lane") {
    const dest = Number(btn.dataset.dest);
    if (btn.dataset.kind === "lane") run(() => jump(dest, false));
    else run(() => preview(dest));
    return;
  }
  if (act === "node") {
    const dest = Number(btn.dataset.dest);
    if (ui.view && dest === ui.view.player.sector) return;
    run(async () => {
      const data = await api("POST", "/api/course", { dest });
      apply(data);
      const course = data.course;
      if (!course) {
        render();
        return;
      }
      if (course.adjacent && !course.crosses_void) {
        await jump(dest, false);
        return;
      }
      if (course.crosses_void) openVoid(course);
      else openEngage(course);
      render();
    });
    return;
  }
  if (act === "plot") {
    run(() => preview(Number(btn.dataset.dest)));
    return;
  }
  if (act === "depth") {
    ui.depth = Number(btn.dataset.depth);
    run(() => openTab("map"));
    return;
  }
  if (act === "dock") {
    run(async () => {
      apply(await api("POST", "/api/dock"));
      ui.screen = "trade";
      render();
      await refreshQuotes();
    });
    return;
  }
  if (act === "cast-off") {
    run(async () => {
      apply(await api("POST", "/api/cast-off"));
      render();
    });
    return;
  }
  if (act === "qty") {
    const id = btn.dataset.good;
    const good = ui.view.here.port.goods.find((row) => row.id === id);
    const max = good ? good.max : 0;
    let qty = ui.qty[id] || 0;
    if (btn.dataset.step === "max") qty = max;
    else qty = Math.max(0, Math.min(max, qty + Number(btn.dataset.step)));
    ui.qty[id] = qty;
    run(async () => {
      render();
      await refreshQuotes();
    });
    return;
  }
  if (act === "trade") {
    const id = btn.dataset.good;
    run(async () => {
      readOffers();
      const raw = (ui.offers[id] || "").trim();
      const body = { commodity: id, qty: ui.qty[id] || 0 };
      if (raw) body.offer = Number(raw);
      apply(await api("POST", "/api/trade", body));
      ui.quotes = {};
      render();
      await refreshQuotes();
    });
    return;
  }
  if (act === "buy-ship") {
    openModal({
      title: "Buy this hull?",
      body: "Buy the " + btn.dataset.name + " for " + money(btn.dataset.net) + " marks?",
      yes: "Buy",
      no: "No sale",
      action: async () => {
        apply(await api("POST", "/api/ship", { ship_id: btn.dataset.ship }));
        render();
      },
    });
    return;
  }
  if (act === "holds") {
    run(async () => {
      apply(await api("POST", "/api/holds", { count: Number(btn.dataset.count) }));
      render();
    });
    return;
  }
  if (act === "claim") {
    const planet = ui.view.here.planet;
    openModal({
      title: "Claim this planet?",
      body: "A claim costs " + money(planet.claim_cost) + " marks.",
      yes: "Claim",
      no: "Not now",
      action: async () => {
        apply(await api("POST", "/api/planet", { action: "claim" }));
        render();
      },
    });
    return;
  }
  if (act === "collect" || act === "upgrade") {
    const body = { action: act };
    if (act === "upgrade") body.which = btn.dataset.which;
    run(async () => {
      apply(await api("POST", "/api/planet", body));
      render();
    });
    return;
  }
  if (act === "load") {
    run(async () => {
      const data = await api("POST", "/api/load", { name: btn.dataset.name });
      ui.map = null;
      ui.qty = {};
      ui.screen = "here";
      apply(data);
      render();
    });
    return;
  }
  if (act === "reset") {
    openModal({
      title: "Reset this game?",
      body: "The same seed starts again. Named slots stay on the server.",
      yes: "Reset",
      no: "Keep playing",
      action: async () => {
        const data = await api("POST", "/api/reset");
        ui.map = null;
        ui.qty = {};
        ui.screen = "here";
        apply(data);
        render();
      },
    });
  }
});

document.getElementById("modal").addEventListener("click", (event) => {
  if (event.target.id === "modal") closeModal();
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && ui.modal) closeModal();
});

function waitForEngine() {
  if (typeof window.astralStaticApi === "function") return Promise.resolve();
  return new Promise((resolve, reject) => {
    window.addEventListener("astral-ready", () => resolve(), { once: true });
    window.addEventListener("astral-failed", (event) => {
      reject(new Error(event.detail || "Astral Trader could not start."));
    }, { once: true });
  });
}

async function boot() {
  if (window.ASTRAL_STATIC) {
    try {
      await waitForEngine();
    } catch (_err) {
      return;
    }
  }
  try {
    ui.meta = await api("GET", "/api/meta");
  } catch (err) {
    ui.error = err.message;
  }
  try {
    const data = await api("GET", "/api/state");
    if (data.need_game) ui.view = null;
    else {
      apply(data);
      ui.screen = "here";
    }
  } catch (err) {
    if (!(err.data && err.data.need_game)) ui.error = err.message;
    ui.view = null;
  }
  render();
  const splash = document.getElementById("splash");
  if (splash && splash.dataset.hold !== "1") splash.hidden = true;
}

const pending = boot();
if (window.ASTRAL_STATIC) {
  pending.catch((err) => {
    const splash = document.getElementById("splash");
    const text = document.getElementById("splash-text");
    if (splash) {
      splash.hidden = false;
      splash.dataset.hold = "1";
    }
    if (text && err && err.message) text.textContent = err.message;
  });
}
