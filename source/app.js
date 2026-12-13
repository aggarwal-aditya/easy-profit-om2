/* =====================================================================
 * Easy Profit (web) — UI controller + canvas renderers.
 * Ports RevenueGraphPanel / PlanePanel / layout from the original Java.
 * ===================================================================== */

/* ---- configuration (verbatim from data/Configuration.txt) ---- */
const BASE_CONFIG = {
  weeks: 15, flightsForDynamicPoisson: 20,
  firstClassCost: 120, economyCost: 80, seats: 100, protectedSeats: 20,
  economyMean: 90, economyStdDev: 10, firstClassMean: 20, firstClassStdDev: 10,
  ecoLambda: [15, 15.6, 16.2, 16.8, 17.4, 18, 18, 18, 18, 18, 18, 14.8, 11.6, 8.4, 5.2],
  busLambda: [2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 3.5, 5],
  ecoPattern: [10, 8.5, 7, 5.5, 3, 1.5, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  busPattern: [0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 2, 3, 4, 5, 6],
  challenge: 1,
};

/* ---- effective preferences (Preferences.java defaults + Preferences.txt) ---- */
const PREFS = {
  percent_average_spread: 80, graph_type: 1, show_revenue_loss: false,
  x_grid: true, y_grid: true, alternate_bar_colors: false, graph_background: false,
  spread_verticals: true, connect_spread_bounds: false, show_maximum: true,
  white_background: false, show_memory: [true, true, true],
  // colors
  memory_color: ['rgb(255,150,150)', 'rgb(150,255,150)', 'rgb(150,150,255)'],
  economy_sold_color: 'rgb(0,102,255)',   // 0x0066FF
  first_class_sold_color: 'rgb(0,255,0)',  // 0x00FF00
  empty_color: 'rgb(255,255,255)',
  protected_seats_color: 'rgb(204,0,102)',
  normal_average_revenue_color: 'rgb(255,255,255)',
};

const CHALLENGE_NAMES = ['', 'Static Booking Limit Challenge',
  'Dynamic & Multiple Booking Limits Challenge', 'Sensitivity Analysis'];
const REVENUE_TO_BEAT = 9000;
// "SUPER USER MODE ACTIVATED" (ConfigurationProf.txt) gates Memory + Edit Configuration.
// Default to the professor/super-user config so all features are available.
let SUPER_USER = true;
// Memory tab + Memory Graph exist only in super-user mode and only when challenge != 2
function memoryEnabled() { return SUPER_USER && S.challenge !== 2; }

const S = {
  screen: 'chooser', challenge: 1, sim: null,
  bookingLimit: 80,              // = seats - protectedSeats
  perWeekLimit: null,            // challenge 2: booking limit per week
  tab: 'flight', topTab: 'run',
  ranSweep: false,
  memories: [null, null, null],  // saved curves {comment, rows:[[k,avg,spr,loss]]}
};

/* seed memory slots with the original shipped Memory_1/2/3 data */
const MEM_KEY = 'easyprofit.memory.';
function seedMemories() {
  for (let i = 1; i <= 3; i++) {
    // prefer a browser-persisted save; fall back to the original shipped Memory_i.txt
    let loaded = null;
    try { const raw = localStorage.getItem(MEM_KEY + i); if (raw) loaded = JSON.parse(raw); } catch (e) {}
    if (loaded && loaded.rows) { S.memories[i - 1] = loaded; continue; }
    const m = GAME_DATA['memory' + i];
    if (m && m.rows && m.rows.length) S.memories[i - 1] = { comment: m.comment, rows: m.rows };
  }
}
function persistMemory(i) {
  try { localStorage.setItem(MEM_KEY + i, JSON.stringify(S.memories[i - 1])); } catch (e) {}
}

const $ = (sel, root = document) => root.querySelector(sel);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const fmtThousands = n => { const s = Math.abs(n).toString(); let o = ''; for (let i = 0; i < s.length; i++) { if (i > 0 && (s.length - i) % 3 === 0) o += ','; o += s[i]; } return (n < 0 ? '-' : '') + o; };

/* ===================== CHOOSER SCREEN ===================== */
function renderChooser() {
  const root = $('#app'); root.innerHTML = '';
  const wrap = el('div', 'chooser');

  // menu bar (File: Edit Configuration / Set random seed ; About: Credits / Welcome)
  const menu = el('div', 'chooser-menu');
  const mkMenuBtn = (label, icon, fn) => { const b = el('button', 'chooser-menubtn', (icon ? `<img src="${ASSETS[icon]}">` : '') + label); b.onclick = fn; return b; };
  menu.appendChild(mkMenuBtn('Set random seed', 'random_seed.png', setRandomSeed));
  menu.appendChild(mkMenuBtn('Edit Configuration', 'config.png', showConfigEditor));
  menu.appendChild(mkMenuBtn('Credits', 'world.png', showCredits));
  menu.appendChild(mkMenuBtn('Welcome', 'help.gif', () => showHelpHtml(GAME_DATA.help.welcome, 'Welcome')));
  wrap.appendChild(menu);

  wrap.appendChild(el('img', 'splash', '')).src = ASSETS['EasyProfit_Reloaded.png'];
  wrap.appendChild(el('div', 'chooser-sub', 'A Revenue Management Pilot'));
  wrap.appendChild(el('div', 'chooser-title', '*** Please choose a Challenge ***'));

  const row = el('div', 'challenge-row');
  for (let c = 1; c <= 3; c++) {
    const card = el('div', 'challenge-card');          // whole card is clickable
    // original: default icon = *_black_niko, rollover icon = *_white_nico
    const img = el('img', 'challenge-btn'); img.src = ASSETS[`challenge_${c}_black_niko.png`];
    card.onmouseenter = () => { img.src = ASSETS[`challenge_${c}_white_nico.png`]; card.classList.add('hover'); };
    card.onmouseleave = () => { img.src = ASSETS[`challenge_${c}_black_niko.png`]; card.classList.remove('hover'); };
    card.onclick = () => startChallenge(c);
    card.appendChild(img);
    card.appendChild(el('div', 'challenge-name', CHALLENGE_NAMES[c]));
    const desc = ['', 'Set one booking limit for the whole sales horizon and maximize revenue.',
      'Revise the leisure booking limit week by week as demand unfolds.',
      'Explore how demand (Normal) and prices change the optimal booking limit.'][c];
    card.appendChild(el('div', 'challenge-desc', desc));
    row.appendChild(card);
  }
  wrap.appendChild(row);

  wrap.appendChild(el('div', 'chooser-seed', seedLabel()));
  wrap.appendChild(el('div', 'chooser-foot',
    'Easy Profit v1.1 &nbsp;·&nbsp; © 2005 Marcello Vena &amp; Vincenzo Carabillò (INSEAD) &nbsp;·&nbsp; web port'));
  root.appendChild(wrap);
}

/* ---- seed (mirrors ChallengeChooser "Set random seed" via java.util.Random) ---- */
const DEFAULT_SEEDS = [291, 564, 837, 1110, 1383, 1656, 1929];
S.seedMaster = null; // null = original fixed seeds
function seedLabel() {
  return S.seedMaster == null
    ? 'Seed: default (fixed) — runs are reproducible. "Set random seed" to randomize.'
    : `Seed: ${S.seedMaster} (custom)`;
}
// java.util.Random (48-bit LCG) so a given master reproduces the Java-derived seeds exactly
class JavaRandom {
  constructor(seed) { this.seed = (BigInt(seed) ^ 0x5DEECE66Dn) & ((1n << 48n) - 1n); }
  next(bits) { this.seed = (this.seed * 0x5DEECE66Dn + 0xBn) & ((1n << 48n) - 1n); return Number(BigInt.asIntN(32, this.seed >> BigInt(48 - bits))); }
  // low 32 bits of nextLong() (which is what MT init_by_array actually uses after masking)
  nextLongLow32() { this.next(32); const lo = this.next(32); return lo >>> 0; }
}
function applySeeds() {
  if (S.seedMaster == null) { VeryRandom.SEEDS = DEFAULT_SEEDS.slice(); return; }
  const r = new JavaRandom(S.seedMaster);
  VeryRandom.SEEDS = [0, 0, 0, 0, 0, 0, 0].map(() => r.nextLongLow32());
}
function setRandomSeed() {
  // original uses new Random().nextLong() as the master; pick a random 53-bit master here
  S.seedMaster = Math.floor(Math.random() * 9007199254740991);
  applySeeds();
  if (S.sim) { S.sim.resetSimulation(); S.sim.totalFlights = 0; S.ranSweep = false; }
  if (S.screen === 'sim') renderSimulator(); else renderChooser();
}

/* ===================== START A CHALLENGE ===================== */
function startChallenge(ch) {
  S.challenge = ch;
  const cfg = Object.assign({}, BASE_CONFIG, { challenge: ch });
  S.sim = new AeroSimulator(cfg);
  S.bookingLimit = cfg.seats - cfg.protectedSeats; // 80
  S.sim.protectedSeats = cfg.seats - S.bookingLimit;
  S.perWeekLimit = new Array(cfg.weeks).fill(S.bookingLimit);
  S.ranSweep = false;
  S.tab = 'flight'; S.topTab = 'run';
  S.screen = 'sim';
  renderSimulator();
}

/* ===================== SIMULATOR SCREEN ===================== */
function renderSimulator() {
  const root = $('#app'); root.innerHTML = '';
  const sim = S.sim;
  const shell = el('div', 'sim-shell');

  // header
  const header = el('div', 'sim-header');
  const logo = el('img', 'sim-logo'); logo.src = ASSETS['EasyProfit_Reloaded.png']; header.appendChild(logo);
  const hinfo = el('div', 'sim-headinfo');
  hinfo.appendChild(el('div', 'sim-challenge', CHALLENGE_NAMES[S.challenge]));
  hinfo.appendChild(el('div', 'sim-capacity',
    `Cabin capacity ${sim.seats} seats &nbsp;·&nbsp; ${sim.weeksToSell} weeks to sell &nbsp;·&nbsp; ` +
    `Leisure €${sim.economyCost} / Business €${sim.firstClassCost}`));
  header.appendChild(hinfo);
  const btnBack = el('button', 'btn-plain', 'Challenges'); btnBack.onclick = () => { S.screen = 'chooser'; renderChooser(); };
  const btnHelp = el('button', 'btn-plain', 'Help'); btnHelp.onclick = showHelp;
  const hbtns = el('div', 'sim-headbtns'); hbtns.appendChild(btnHelp); hbtns.appendChild(btnBack);
  header.appendChild(hbtns);
  shell.appendChild(header);

  // menu bar (File / Graph style / Spread / Help)
  shell.appendChild(buildMenuBar());

  // top control tabs
  shell.appendChild(buildTopTabs());
  // bottom content tabs
  shell.appendChild(buildContentTabs());

  root.appendChild(shell);
  refreshAll();
}

function tabBar(tabs, active, onClick) {
  const bar = el('div', 'tabbar');
  tabs.forEach(t => {
    const tab = el('div', 'tab' + (t.id === active ? ' active' : ''), t.label);
    tab.onclick = () => onClick(t.id);
    bar.appendChild(tab);
  });
  return bar;
}

function buildTopTabs() {
  const box = el('div', 'panel top-panel');
  const tabs = [{ id: 'run', label: 'Run' }, { id: 'params', label: 'Parameters' }];
  if (memoryEnabled()) tabs.push({ id: 'memory', label: 'Memory' });
  if (S.topTab === 'memory' && !memoryEnabled()) S.topTab = 'run';
  box.appendChild(tabBar(tabs, S.topTab, id => { S.topTab = id; renderSimulator(); }));
  const body = el('div', 'tab-body top-body');
  if (S.topTab === 'run') body.appendChild(buildRunPanel());
  else if (S.topTab === 'params') body.appendChild(buildParamsPanel());
  else body.appendChild(buildMemoryPanel());
  box.appendChild(body);
  return box;
}

function buildRunPanel() {
  // Mirrors the original Run tab: buttons on the left, the wide plane on the right.
  const p = el('div', 'run-panel');
  const left = el('div', 'run-left');

  // run buttons (One week / One flight / 100x Flights / Restart Challenge)
  const btns = el('div', 'run-btns');
  const bWeek = el('button', 'btn-run btn-week', 'One<br>week');
  const bFlight = el('button', 'btn-run', 'One flight');
  const b100 = el('button', 'btn-run', '100× Flights<br><span class="sub">(sweep all limits)</span>');
  bWeek.onclick = doOneWeek; bFlight.onclick = doOneFlight; b100.onclick = doSweep;
  btns.appendChild(bWeek);
  const col = el('div', 'run-btncol'); col.appendChild(bFlight); col.appendChild(b100); btns.appendChild(col);
  left.appendChild(btns);

  // booking-limit control: a single limit (sets all weeks) + a per-week editor.
  const s0 = sim();
  const ctl = el('div', 'bl-ctl');
  ctl.appendChild(el('div', 'bl-label', 'Leisure booking limit'));
  const row = el('div', 'bl-row');
  const slider = el('input'); slider.type = 'range'; slider.min = 0; slider.max = s0.seats; slider.value = S.bookingLimit;
  const num = el('input', 'bl-num'); num.type = 'number'; num.min = 0; num.max = s0.seats; num.value = S.bookingLimit;
  const setAll = v => {
    v = Math.max(0, Math.min(s0.seats, parseInt(v) || 0));
    S.bookingLimit = v; slider.value = v; num.value = v;
    for (let w = 0; w < s0.weeksToSell; w++) S.perWeekLimit[w] = v;
    s0.setUniformProtected(s0.seats - v);
    const b = $('#bl-prot'); if (b) b.textContent = s0.seats - v;
    syncWeekInputs(); liveRedraw();
  };
  slider.oninput = () => setAll(slider.value); num.oninput = () => setAll(num.value);
  row.appendChild(slider); row.appendChild(num);
  ctl.appendChild(row);
  ctl.appendChild(el('div', 'bl-prot', `Protected (business) seats: <b id="bl-prot">${s0.seats - S.bookingLimit}</b>`));

  // per-week editor (available in every challenge; essential for the booking curve in challenge 2)
  ctl.appendChild(el('div', 'bl-sub', S.challenge === 2
    ? 'Booking curve — set the leisure limit for each week:'
    : 'Per-week booking limits (optional — vary the limit week by week):'));
  const grid = el('div', 'week-grid');
  for (let w = 1; w <= s0.weeksToSell; w++) {
    const cell = el('div', 'week-cell');
    cell.appendChild(el('div', 'week-no', 'W' + w));
    const inp = el('input', 'week-input week-w' + w); inp.type = 'number'; inp.min = 0; inp.max = s0.seats; inp.value = S.perWeekLimit[w - 1];
    inp.onchange = () => {
      let v = Math.max(0, Math.min(s0.seats, parseInt(inp.value) || 0));
      inp.value = v; S.perWeekLimit[w - 1] = v; s0.protectedSeatsPerWeek[w - 1] = s0.seats - v;
      liveRedraw();
    };
    cell.appendChild(inp); grid.appendChild(cell);
  }
  ctl.appendChild(grid);
  left.appendChild(ctl);

  const restart = el('button', 'btn-plain btn-restart', '↻ Restart Challenge');
  restart.onclick = doRestartChallenge;
  left.appendChild(restart);
  p.appendChild(left);

  // right: the wide plane (original PlanePanel lives in the Run tab)
  const right = el('div', 'run-plane');
  const planeCv = el('canvas', 'plane-canvas'); planeCv.id = 'plane-cv';
  right.appendChild(planeCv);
  const lg = el('div', 'legend');
  lg.innerHTML =
    `<span class="dot" style="background:${PREFS.economy_sold_color}"></span>Leisure sold` +
    `<span class="dot" style="background:${PREFS.first_class_sold_color}"></span>Business sold` +
    `<span class="dot" style="background:${PREFS.empty_color};border:1px solid #777"></span>Empty` +
    `<span class="dot" style="background:${PREFS.protected_seats_color}"></span>Protected zone`;
  right.appendChild(lg);
  p.appendChild(right);

  return p;
}

function doRestartChallenge() {
  sim().resetSimulation();
  sim().totalFlights = 0;
  S.ranSweep = false;
  S.perWeekLimit = new Array(sim().weeksToSell).fill(S.bookingLimit);
  renderSimulator();
}

// push the per-week booking curve (and single limit) into the simulator
function applyPerWeekToSim() {
  const s = sim();
  for (let w = 0; w < s.weeksToSell; w++) s.protectedSeatsPerWeek[w] = s.seats - S.perWeekLimit[w];
  s.protectedSeats = s.seats - S.bookingLimit;
}
// refresh the per-week input boxes from S.perWeekLimit (after "set all")
function syncWeekInputs() {
  const s = sim();
  for (let w = 1; w <= s.weeksToSell; w++) { const inp = $('.week-w' + w); if (inp) inp.value = S.perWeekLimit[w - 1]; }
}
// live redraw of the visible plane + weekly graph as limits change
function liveRedraw() {
  if (S.topTab === 'run') drawPlane();
  if (S.tab === 'flight') drawWeeklyWrap();
}

function buildParamsPanel() {
  const s = sim();
  const p = el('div', 'params-panel');

  // left: demand-profile plot (NValuesPanel.twin_plot of the weekly parameters)
  const plot = el('div', 'nvalues-host');
  const cv = el('canvas', 'graph-canvas'); cv.id = 'graph-nvalues';
  plot.appendChild(cv);
  p.appendChild(plot);

  // right: editable parameters (challenge 3 lets you change means / std devs / prices)
  const ctr = el('div', 'params-controls');
  const mk = (label, val, set) => {
    const row = el('div', 'param-row');
    row.appendChild(el('label', 'param-label', label));
    const inp = el('input', 'param-input'); inp.type = 'number'; inp.value = val; inp.disabled = (S.challenge !== 3);
    inp.onchange = () => { set(parseFloat(inp.value) || 0); s.resetSimulation(); s.totalFlights = 0; S.ranSweep = false; refreshAll(); };
    row.appendChild(inp); return row;
  };
  const colE = el('div', 'param-col'); colE.appendChild(el('div', 'param-head', 'Leisure (economy)'));
  if (S.challenge === 3) { colE.appendChild(mk('Demand mean', s.economyMean, v => s.economyMean = v)); colE.appendChild(mk('Demand std. dev.', s.economyStdDev, v => s.economyStdDev = v)); }
  colE.appendChild(mk('Ticket price', s.economyCost, v => s.economyCost = v));
  const colB = el('div', 'param-col'); colB.appendChild(el('div', 'param-head', 'Business (first class)'));
  if (S.challenge === 3) { colB.appendChild(mk('Demand mean', s.firstClassMean, v => s.firstClassMean = v)); colB.appendChild(mk('Demand std. dev.', s.firstClassStdDev, v => s.firstClassStdDev = v)); }
  colB.appendChild(mk('Ticket price', s.firstClassCost, v => s.firstClassCost = v));
  ctr.appendChild(colE); ctr.appendChild(colB);
  const settings = el('div', 'settings-box');
  settings.innerHTML = `<div class="settings-title">Settings</div><div>Cabin capacity ${s.seats} seats</div><div>Selling horizon ${s.weeksToSell} weeks</div>`;
  ctr.appendChild(settings);
  p.appendChild(ctr);
  return p;
}

function buildMemoryPanel() {
  const p = el('div', 'memory-panel');
  for (let i = 1; i <= 3; i++) {
    const col = el('div', 'mem-col');
    col.appendChild(el('div', 'mem-title', `Memory ${i}`));
    const cur = S.memories[i - 1];
    col.appendChild(el('div', 'mem-status', cur ? (cur.comment || `(${cur.rows.length} points)`) : '[empty]'));
    const save = el('button', 'btn-plain', `Save to Memory ${i}`);
    save.onclick = () => saveMemory(i);
    const view = el('button', 'btn-plain', `View Memory ${i}`);
    view.onclick = () => { S.tab = 'memgraph'; renderSimulator(); };
    col.appendChild(save); col.appendChild(view);
    p.appendChild(col);
  }
  return p;
}

function buildContentTabs() {
  const box = el('div', 'panel content-panel');
  const tabs = [{ id: 'flight', label: 'Flight Status' }];
  if (S.challenge === 2) tabs.push({ id: 'perflight', label: 'Revenue per Flight' });
  else tabs.push({ id: 'revenue', label: 'Revenue Report' });
  if (memoryEnabled()) tabs.push({ id: 'memgraph', label: 'Memory Graph' });
  if ((S.tab === 'memgraph' && !memoryEnabled()) || (S.tab === 'perflight' && S.challenge !== 2) || (S.tab === 'revenue' && S.challenge === 2)) S.tab = 'flight';
  box.appendChild(tabBar(tabs, S.tab, id => { S.tab = id; renderSimulator(); }));
  const body = el('div', 'tab-body content-body');
  if (S.tab === 'flight') body.appendChild(buildCanvasHost('weekly'));
  else if (S.tab === 'revenue') body.appendChild(buildCanvasHost('revenue'));
  else if (S.tab === 'perflight') body.appendChild(buildCanvasHost('perflight'));
  else body.appendChild(buildCanvasHost('memgraph'));
  box.appendChild(body);
  return box;
}

function buildCanvasHost(kind) {
  const host = el('div', 'canvas-host');
  const cv = el('canvas', 'graph-canvas'); cv.id = 'graph-' + kind;
  host.appendChild(cv);
  return host;
}

/* ===================== ACTIONS ===================== */
function sim() { return S.sim; }

// challenge 2 is limited to flights_for_dynamic_poisson (20) flights (FlightLog.MAX_FLIGHTS)
function ch2Done() { return S.challenge === 2 && FlightLog.flightsLoaded >= sim().flightsForDynamicPoisson; }
function ch2CapHit() { if (ch2Done()) { alert('Maximum number of flights ' + sim().flightsForDynamicPoisson + ' reached!'); return true; } return false; }

function doOneWeek() {
  if (ch2CapHit()) return;
  applyPerWeekToSim();
  sim().oneStep();
  S.tab = 'flight';
  renderSimulator();
}
function doOneFlight() {
  if (ch2CapHit()) return;
  applyPerWeekToSim();
  sim().flight();
  renderSimulator();
}
function doSweep() {
  if (ch2CapHit()) return;
  const s = sim();
  const title = $('.sim-challenge'); const old = title ? title.textContent : '';
  if (title) title.textContent = '*** PLEASE WAIT ***';
  setTimeout(() => {
    s.kSpan(100);                 // original K_span APPENDS to the log (no reset, no tab switch)
    S.ranSweep = true;
    if (title) title.textContent = old;
    renderSimulator();
  }, 20);
}

function saveMemory(i) {
  // build current curve from FlightLog (same as FlightLog.save_memory)
  if (FlightLog.flightsLoaded === 0) { alert('Run some flights first.'); return; }
  const rows = [];
  for (let k = 0; k <= FlightLog.seats; k++) {
    if (FlightLog.numberOfFlightsWithK(k) !== 0)
      rows.push([k, FlightLog.averageRevenueK(k), FlightLog.spread(k, 80), FlightLog.averageLossK(k)]);
  }
  const comment = prompt('Comment for Memory ' + i + ':', 'Saved ' + new Date().toLocaleString());
  S.memories[i - 1] = { comment: comment || 'Saved curve', rows };
  persistMemory(i);
  renderSimulator();
}

/* ===================== REFRESH / RENDER ===================== */
function refreshAll() {
  // top control-tab canvases
  if (S.topTab === 'run') drawPlane();
  else if (S.topTab === 'params') drawNValuesWrap();
  // bottom content-tab canvases
  if (S.tab === 'flight') drawWeeklyWrap();
  else if (S.tab === 'revenue') drawRevenueGraph($('#graph-revenue'));
  else if (S.tab === 'memgraph') drawMemoryGraph($('#graph-memgraph'));
  else if (S.tab === 'perflight') drawFlightResultsWrap();
}

function noWeeksNow() { return sim().currentWeek === 0; }

/* sizing helper for hi-dpi canvases */
function fitCanvas(cv, w, h) {
  const dpr = window.devicePixelRatio || 1;
  cv.width = w * dpr; cv.height = h * dpr; cv.style.width = w + 'px'; cv.style.height = h + 'px';
  const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); return ctx;
}

/* wrappers that size the canvas then call the ported panel renderers */
function drawWeeklyWrap() {
  const cv = $('#graph-weekly'); if (!cv) return;
  const host = cv.parentElement;
  const W = Math.max(600, host.clientWidth - 6), H = Math.max(400, host.clientHeight - 6);
  const ctx = fitCanvas(cv, W, H);
  if (typeof drawWeeklyStatus === 'function') drawWeeklyStatus(ctx, W, H, sim(), FlightLog.flightsLoaded, noWeeksNow(), PREFS);
  else { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); ctx.fillStyle = '#888'; ctx.fillText('Weekly Status loading…', 20, 24); }
  // drag the magenta protected-seats line to set the booking limit (per week in challenge 2)
  cv._wgeom = { W, H };
  const applyDrag = ev => {
    if (typeof weeklyStatusProtectedFromMouse !== 'function') return;
    const r = cv.getBoundingClientRect();
    const hit = weeklyStatusProtectedFromMouse(ev.clientX - r.left, ev.clientY - r.top, sim(), W, H);
    if (!hit) return;
    const s = sim(); const prot = Math.max(0, Math.min(s.seats, hit.protected));
    const wk = Math.max(1, Math.min(s.weeksToSell, hit.week || 1));
    s.protectedSeatsPerWeek[wk - 1] = prot;
    if (s.challenge === 2) { S.perWeekLimit[wk - 1] = s.seats - prot; }
    else { for (let i = 0; i < s.weeksToSell; i++) s.protectedSeatsPerWeek[i] = prot; s.protectedSeats = prot; S.bookingLimit = s.seats - prot; }
    drawWeeklyWrap();
  };
  cv.onmousedown = ev => { cv._dragging = true; applyDrag(ev); };
  cv.onmousemove = ev => { if (cv._dragging) applyDrag(ev); };
  window.addEventListener('mouseup', () => { cv._dragging = false; });
}
function drawNValuesWrap() {
  const cv = $('#graph-nvalues'); if (!cv) return;
  const host = cv.parentElement;
  const W = Math.max(420, host.clientWidth - 6), H = Math.max(150, host.clientHeight - 6);
  const ctx = fitCanvas(cv, W, H);
  const s = sim();
  if (typeof drawNValues === 'function') drawNValues(ctx, W, H, s.economyParameters(), PREFS.economy_sold_color, s.firstClassParameters(), PREFS.first_class_sold_color, s.weeksToSell, PREFS);
  else { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); }
}
function drawFlightResultsWrap() {
  const cv = $('#graph-perflight'); if (!cv) return;
  const host = cv.parentElement;
  const W = Math.max(520, host.clientWidth - 6), H = Math.max(380, host.clientHeight - 6);
  const ctx = fitCanvas(cv, W, H);
  const revs = []; for (let i = 0; i < FlightLog.flightsLoaded; i++) revs.push(FlightLog.flightRevenue(i));
  const avg = FlightLog.flightsLoaded ? FlightLog.averageRevenue() : 0;
  if (typeof drawFlightResults === 'function') drawFlightResults(ctx, W, H, sim().flightsForDynamicPoisson, revs, FlightLog.flightsLoaded, avg, REVENUE_TO_BEAT, sim().challenge, PREFS);
  else { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); }
}

/* -------- Revenue graph (port of RevenueGraphPanel.draw_image) -------- */
function computeCurve() {
  const seats = FlightLog.seats || sim().seats;
  const avg = new Array(seats + 1).fill(-1);
  const spr = new Array(seats + 1).fill(-1);
  const loss = new Array(seats + 1).fill(-1);
  let hmax = 0, argmax = -1, maxAvg = -1;
  for (let k = 0; k <= seats; k++) {
    const cnt = FlightLog.numberOfFlightsWithK(k);
    if (cnt > 0) {
      avg[k] = FlightLog.averageRevenueK(k);
      spr[k] = FlightLog.spread(k, PREFS.percent_average_spread);
      loss[k] = FlightLog.averageLossK(k);
      if (avg[k] > maxAvg) { maxAvg = avg[k]; argmax = k; }
      let top = avg[k];
      if (PREFS.spread_verticals || PREFS.connect_spread_bounds) top += spr[k] / 2;
      if (top > hmax) hmax = top;
    }
  }
  return { seats, avg, spr, loss, hmax, argmax };
}

function drawRevenueGraph(cv) {
  if (!cv) return;
  const host = cv.parentElement;
  const W = Math.max(520, host.clientWidth - 6), H = Math.max(360, host.clientHeight - 6);
  const ctx = fitCanvas(cv, W, H);
  const c = computeCurve();
  drawGraphFrame(ctx, W, H, c.seats, c.hmax, FlightLog.flightsLoaded > 0);
  if (FlightLog.flightsLoaded > 0 && c.hmax > 0)
    drawCurve(ctx, W, H, c, c.avg, c.spr, c.loss, 1.0, PREFS.normal_average_revenue_color, true);
  // title
  ctx.fillStyle = '#000'; ctx.font = 'bold 12px Dialog, Arial, sans-serif'; ctx.textAlign = 'center';
  let title;
  if (FlightLog.flightsLoaded > 0) {
    title = `Revenue averages on ${FlightLog.flightsLoaded} flight${FlightLog.flightsLoaded > 1 ? 's' : ''}` +
      ` - global avg.=${fmtThousands(FlightLog.averageRevenue())} - max avg.=${fmtThousands(c.argmax >= 0 ? c.avg[c.argmax] : 0)}` +
      ` obtained for booking limit=${c.seats - c.argmax}`;
  } else title = ' NO FLIGHT LOADED YET';
  ctx.fillText(title, W / 2, 16);
  ctx.textAlign = 'left';

  // mouse crosshair readout (revenue + booking limit at cursor) — like the original
  cv._geom = { W, H, seats: c.seats, hmax: c.hmax, haveData: FlightLog.flightsLoaded > 0 };
  cv.onmousemove = ev => {
    const geo = cv._geom; if (!geo || !geo.haveData) return;
    const r = cv.getBoundingClientRect();
    const mx = ev.clientX - r.left, my = ev.clientY - r.top;
    drawRevenueGraphBase(cv); // repaint clean
    const cx = cv.getContext('2d');
    const d = geo.W - 100, e = geo.H - 100, f = 50, g = 50;
    let x = Math.max(f, Math.min(f + d, mx)), y = Math.max(g, Math.min(g + e, my));
    const bl = Math.max(0, Math.min(geo.seats, Math.round((x - f) / d * geo.seats)));
    const rev = Math.max(0, Math.round((e - (y - g)) / e * geo.hmax));
    cx.save(); cx.strokeStyle = 'rgba(0,0,0,0.5)'; cx.setLineDash([3, 3]);
    cx.beginPath(); cx.moveTo(f, y); cx.lineTo(f + d, y); cx.moveTo(x, g); cx.lineTo(x, g + e); cx.stroke();
    cx.setLineDash([]); cx.font = 'bold 10px Arial';
    cx.fillStyle = '#fff'; cx.fillRect(52, y - 11, cx.measureText(fmtThousands(rev)).width + 8, 13);
    cx.fillStyle = '#000'; cx.fillText(fmtThousands(rev), 55, y - 1);
    cx.fillStyle = '#000'; cx.fillRect(x - 10, g, 22, 13); cx.fillStyle = '#fff'; cx.textAlign = 'center'; cx.fillText('' + bl, x, g + 10); cx.textAlign = 'left';
    cx.restore();
  };
  cv.onmouseleave = () => drawRevenueGraphBase(cv);
}
// repaint without re-attaching handlers (used by crosshair)
function drawRevenueGraphBase(cv) {
  const geo = cv._geom; if (!geo) return;
  const ctx = fitCanvas(cv, geo.W, geo.H);
  const c = computeCurve();
  drawGraphFrame(ctx, geo.W, geo.H, c.seats, c.hmax, FlightLog.flightsLoaded > 0);
  if (FlightLog.flightsLoaded > 0 && c.hmax > 0) drawCurve(ctx, geo.W, geo.H, c, c.avg, c.spr, c.loss, 1.0, PREFS.normal_average_revenue_color, true);
  ctx.fillStyle = '#000'; ctx.font = 'bold 12px Dialog, Arial, sans-serif'; ctx.textAlign = 'center';
  let title;
  if (FlightLog.flightsLoaded > 0)
    title = `Revenue averages on ${FlightLog.flightsLoaded} flight${FlightLog.flightsLoaded > 1 ? 's' : ''}` +
      ` - global avg.=${fmtThousands(FlightLog.averageRevenue())} - max avg.=${fmtThousands(c.argmax >= 0 ? c.avg[c.argmax] : 0)}` +
      ` obtained for booking limit=${c.seats - c.argmax}`;
  else title = ' NO FLIGHT LOADED YET';
  ctx.fillText(title, geo.W / 2, 16); ctx.textAlign = 'left';
}

function drawGraphFrame(ctx, W, H, seats, hmax, haveData) {
  const sp = 50, d = W - 100, e = H - 100, f = 50, g = 50;
  // background gradient white -> light gray
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#ffffff'); grad.addColorStop(1, PREFS.white_background ? '#ffffff' : 'rgb(156,156,156)');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'gray'; ctx.strokeRect(0.5, 0.5, W - 1, H - 1);
  ctx.font = '12px Arial, sans-serif';
  const cell = d / seats;
  // X axis (booking limit) ticks every 10 + at 1
  ctx.textAlign = 'center';
  for (let k = 0; k <= seats; k++) {
    const x0 = k * (d - cell) / seats + f;
    const x1 = (k + 1) * (d - cell) / seats + f;
    const bw = x1 - x0;
    if (PREFS.y_grid && (k % 10 === 0 || k === 1)) {
      ctx.strokeStyle = 'gray'; ctx.beginPath(); ctx.moveTo(x0 + bw / 2, 50); ctx.lineTo(x0 + bw / 2, e + 50); ctx.stroke();
      ctx.fillStyle = '#000'; ctx.fillText('' + k, x0 + bw / 2, e + 50 + 18);
    }
  }
  // Y axis (revenue) labels, ~6.5 divisions
  ctx.textAlign = 'right';
  for (let y = 0; y <= e; y += Math.max(1, e / 6.5)) {
    const val = Math.round(hmax * (e - y) / e);
    if (PREFS.x_grid) { ctx.strokeStyle = '#bdbdbd'; ctx.beginPath(); ctx.moveTo(50, y + 50 + 0.5); ctx.lineTo(W - 50, y + 50 + 0.5); ctx.stroke(); }
    if (haveData || hmax > 0) { ctx.fillStyle = '#000'; ctx.fillText(fmtThousands(val), 46, y + 50 - 1); }
  }
  if (PREFS.x_grid) { ctx.strokeStyle = 'gray'; ctx.beginPath(); ctx.moveTo(50, e + 50 + 0.5); ctx.lineTo(W - 50, e + 50 + 0.5); ctx.stroke(); }
  if (haveData || hmax > 0) { ctx.fillStyle = '#000'; ctx.fillText('0', 46, e + 50); }
  // (no "revenue to beat" line here — the original only shows the target on the
  //  challenge-2 "Revenue per Flight" panel, not on the Revenue Report graph)
  // axis titles
  ctx.fillStyle = '#000'; ctx.textAlign = 'left'; ctx.font = 'bold 10px Arial';
  ctx.fillText('Revenue', 12, 10); ctx.fillText('average', 12, 20);
  ctx.textAlign = 'right'; ctx.fillText('Booking limit', W - 52, H - 20);
  ctx.textAlign = 'left'; ctx.font = '12px Arial';
}

function drawCurve(ctx, W, H, c, avg, spr, loss, alpha, color, isCurrent) {
  // faithful port of RevenueGraphPanel.draw_image (all 5 graph types, loss edges, max highlight)
  const d = W - 100, e = H - 100, f = 50, g = 50, seats = c.seats, h = c.hmax;
  if (h <= 0 || !avg) return;
  const cell = d / seats;
  const gt = PREFS.graph_type, alt = 'rgb(221,221,255)';
  const xOf = k => (seats - k) * (d - cell) / seats + f;
  let px = -1, py = -1, psh = -1;
  for (let k = 0; k <= seats; k++) {
    const x0 = xOf(k), x1 = (seats - k + 1) * (d - cell) / seats + f, bw = x1 - x0;
    if (avg[k] == null || avg[k] <= 0) { px = py = psh = -1; continue; }
    const top = e - Math.trunc(avg[k] * e / h) + g;          // n8
    const bh = e - top + g;                                   // n9 (bar height)
    const lossY = e - Math.trunc((loss && loss[k] > 0 ? loss[k] : 0) * e / h) + g; // n10
    const sh = (spr && spr[k] > 0 ? spr[k] : 0) * e / h;      // n11
    const col = (PREFS.alternate_bar_colors && (k % 10 === 0 || k === 1)) ? alt : color;
    ctx.save(); ctx.globalAlpha = alpha;
    if (gt === 1) {                                           // Bar
      ctx.strokeStyle = 'gray'; ctx.strokeRect(x0, top, bw, bh);
      ctx.fillStyle = col; ctx.fillRect(x0 + 1, top + 1, bw - 1, bh - 1);
    } else if (gt === 2) {                                    // Line
      if (py !== -1) {
        ctx.lineWidth = 4; ctx.strokeStyle = '#000'; ctx.beginPath(); ctx.moveTo(px + bw / 2 + 2, py + 2); ctx.lineTo(x0 + bw / 2 + 2, top + 2); ctx.stroke();
        ctx.lineWidth = 1; ctx.strokeStyle = col; ctx.beginPath(); ctx.moveTo(px + bw / 2, py); ctx.lineTo(x0 + bw / 2, top); ctx.stroke();
      }
    } else if (gt === 3) {                                    // Delta (vertical stems)
      if (py !== -1) {
        ctx.lineWidth = 4; ctx.strokeStyle = '#000'; ctx.beginPath(); ctx.moveTo(x0 + bw / 2, top); ctx.lineTo(x0 + bw / 2, py); ctx.stroke();
        ctx.lineWidth = 2; ctx.strokeStyle = col; ctx.beginPath(); ctx.moveTo(x0 + bw / 2, top); ctx.lineTo(x0 + bw / 2, py); ctx.stroke();
      }
    } else if (gt === 4) {                                    // Dot
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x0 + bw / 2, top, bw / 2, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#000'; ctx.stroke();
    } else if (gt === 5) {                                    // Span (squares)
      ctx.fillStyle = col; ctx.fillRect(x0 + 1, top - bw / 2 + 1, bw - 2, bw - 2);
      ctx.strokeStyle = '#000'; ctx.strokeRect(x0 + 1, top - bw / 2 + 1, bw - 2, bw - 2);
    }
    // spread verticals (red)
    if (PREFS.percent_average_spread !== 0 && PREFS.spread_verticals && sh > 0) {
      ctx.globalAlpha = alpha / 2; ctx.strokeStyle = 'red'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x0 + bw / 2, top - sh / 2); ctx.lineTo(x0 + bw / 2, top + sh / 2); ctx.stroke();
      ctx.globalAlpha = alpha;
    }
    // revenue-loss edges (blue)
    if (PREFS.show_revenue_loss) {
      ctx.fillStyle = 'blue';
      ctx.globalAlpha = alpha / 10; ctx.fillRect(x0 + 1, lossY - 1, bw - 1, 3);
      ctx.globalAlpha = alpha / 3; ctx.fillRect(x0 + 1, lossY, bw - 1, 1);
      ctx.globalAlpha = alpha;
    }
    ctx.restore();
    px = x0; py = top; psh = sh;
  }
  // max highlight (orange column) — drawn last, like the original
  if (PREFS.show_maximum && isCurrent && c.argmax >= 0) {
    const x0 = xOf(c.argmax), x1 = (seats - c.argmax + 1) * (d - cell) / seats + f;
    ctx.save(); ctx.globalAlpha = alpha / 2; ctx.fillStyle = 'orange';
    ctx.fillRect(x0, g - 10, (x1 - x0) + 1, e + 30); ctx.restore();
  }
}

function drawMemoryGraph(cv) {
  if (!cv) return;
  const host = cv.parentElement;
  const W = Math.max(520, host.clientWidth - 6), H = Math.max(360, host.clientHeight - 6);
  const ctx = fitCanvas(cv, W, H);
  // Y scale from memory_top_value()/memory_top_seat(): scan ALL three memories
  // regardless of show flags (matches RevenueGraphPanel.draw_memories)
  let seats = sim().seats, hmax = 0;
  for (let i = 0; i < 3; i++) {
    const m = S.memories[i]; if (!m) continue;
    for (const r of m.rows) { if (r[0] > seats) seats = r[0]; const v = r[1] + Math.trunc(r[2] / 2); if (v > hmax) hmax = v; }
  }
  drawGraphFrame(ctx, W, H, seats, hmax, hmax > 0);
  // draw the shown memories at alpha 0.3 (original)
  for (let i = 0; i < 3; i++) {
    const m = S.memories[i]; if (!m || !PREFS.show_memory[i]) continue;
    const avg = new Array(seats + 1).fill(-1), spr = new Array(seats + 1).fill(-1), loss = new Array(seats + 1).fill(-1);
    for (const r of m.rows) { avg[r[0]] = r[1]; spr[r[0]] = r[2]; loss[r[0]] = r[3]; }
    drawCurve(ctx, W, H, { seats, hmax, argmax: -1 }, avg, spr, loss, 0.3, PREFS.memory_color[i], false);
  }
  // original memory graph has no title
}

/* -------- Plane (port of PlanePanel.draw_plane) -------- */
function drawPlane() {
  const cv = $('#plane-cv'); if (!cv) return;
  const host = cv.parentElement;
  const W = Math.max(360, host.clientWidth - 6), H = 300;
  const ctx = fitCanvas(cv, W, H);
  const s = sim();

  // Before any flight: PlanePanel.empty_graph — blue gradient + "Easy Profit V1.1"
  if (s.currentWeek === 0) {
    const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgb(102,102,255)'); g.addColorStop(1, 'rgb(0,0,139)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.strokeStyle = '#000'; ctx.strokeRect(0.5, 0.5, W - 1, H - 1);
    ctx.font = 'bold 50px Tahoma, sans-serif'; ctx.textAlign = 'center';
    const str = 'Easy Profit V1.1';
    ctx.fillStyle = '#000'; for (const [dx, dy] of [[6, 6], [-2, -2], [-2, 2], [2, -2], [2, 2]]) ctx.fillText(str, W / 2 + dx, H / 2 + 16 + dy);
    ctx.fillStyle = '#fff'; ctx.fillText(str, W / 2, H / 2 + 16);
    ctx.textAlign = 'left'; return;
  }

  // background gradient (0xAACCFF -> white)
  const grad = ctx.createLinearGradient(0, 0, 0, H); grad.addColorStop(0, 'rgb(170,204,255)'); grad.addColorStop(1, '#fff');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H); ctx.strokeStyle = '#000'; ctx.strokeRect(0.5, 0.5, W - 1, H - 1);

  const n = (Math.floor(s.seats / 4) + 4) * 10; // fuselage length in model units
  const bodyH = 53;
  const scale = Math.min((W - 30) / (n + 6), (H - 30) / (n * 1.1));
  ctx.save();
  ctx.translate(W / 2 - (n / 2) * scale, H / 2 - (bodyH / 2) * scale);
  ctx.scale(scale, scale);
  ctx.lineWidth = 1 / scale; ctx.strokeStyle = '#000';
  const greyWhite = ctx.createLinearGradient(0, 0, 0, bodyH); greyWhite.addColorStop(0, 'gray'); greyWhite.addColorStop(1, '#fff');

  // wings (GeneralPath from PlanePanel.wings_shape(n, 53, n))
  const wingGrad = ctx.createLinearGradient(0, 0, n / 2, 0); wingGrad.addColorStop(0, '#fff'); wingGrad.addColorStop(1, 'gray');
  ctx.fillStyle = wingGrad; ctx.beginPath();
  ctx.moveTo(n * 2 / 3, 0); ctx.lineTo(n / 6, -n / 2); ctx.lineTo(n / 6 - n / 12, -n / 2); ctx.lineTo(n / 3, 0);
  ctx.lineTo(n / 3, bodyH); ctx.lineTo(n / 12, n / 2 + bodyH); ctx.lineTo(n / 6, n / 2 + bodyH); ctx.lineTo(n * 2 / 3, bodyH); ctx.closePath();
  ctx.fill(); ctx.stroke();

  const halfR = (cx, cy, rx, ry) => { ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, -Math.PI / 2, Math.PI / 2); ctx.closePath(); };
  const halfL = (cx, cy, rx, ry) => { ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, Math.PI / 2, Math.PI * 1.5); ctx.closePath(); };
  // nose (right): grey cone, orange cockpit, inner grey
  ctx.fillStyle = greyWhite; halfR(n, 24, n / 4, 26.5); ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'orange'; halfR(n - n / 3.3 + n / 4, 24.5, n / 4, 19.5); ctx.fill(); ctx.stroke();
  ctx.fillStyle = greyWhite; halfR(n - n / 12, 24.5, n / 4, 13.5); ctx.fill(); ctx.stroke();
  // tail (left): grey cone + orange fin + blue cone
  ctx.fillStyle = greyWhite; halfL(0, 24, n / 10, 26.5); ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'orange'; halfR((-n / 10) * 2.7 - n / 20 + (n / 10 + n / 20), 24.5, n / 10 + n / 20, 16.5); ctx.fill(); ctx.stroke();
  const blueGrad = ctx.createLinearGradient(-(n / 2 - n / 2), -24, -(n / 2 - n / 2), bodyH - 24); blueGrad.addColorStop(0, 'rgb(170,204,255)'); blueGrad.addColorStop(1, '#fff');
  ctx.fillStyle = blueGrad; halfR((-n / 10) * 2.7 + n / 10, 24.5, n / 10, 16.5); ctx.fill(); ctx.stroke();
  // fuselage body
  ctx.fillStyle = greyWhite; ctx.fillRect(-2, -2, n + 3, bodyH); ctx.strokeStyle = '#000'; ctx.strokeRect(-2, -2, n + 3, bodyH);

  // seats (4 across with an aisle; protected block shifted +2 rows) — PlanePanel.java:109-161
  const color = PREFS.economy_sold_color, color2 = PREFS.first_class_sold_color, color3 = PREFS.empty_color;
  const seats = s.seats, ecoSold = s.economySold, fcSold = s.firstClassSold;
  const prot = s.thisWeekProtectedSeats != null ? s.thisWeekProtectedSeats : (s.seats - S.bookingLimit);
  let cEco = 0, cFc = 0;
  for (let i = 0; i < seats; i++) {
    let col, row;
    if (i < seats - prot) {
      col = i % 4; row = Math.floor(i / 4);
      if (i + 1 > ecoSold) {
        const over = fcSold - prot;
        if (over > 0 && seats - prot - i <= over) { ctx.fillStyle = color2; cFc++; }
        else ctx.fillStyle = color3;
      } else { ctx.fillStyle = color; cEco++; }
    } else {
      col = (i - (seats - prot)) % 4; row = Math.floor((i - (seats - prot)) / 4) + Math.floor((seats - prot) / 4) + 2;
      if (cEco < ecoSold) { ctx.fillStyle = color; cEco++; }
      else if (cFc < fcSold) { ctx.fillStyle = color2; cFc++; }
      else ctx.fillStyle = color3;
    }
    let cc = col; if (cc >= 2) cc++;
    ctx.beginPath(); ctx.arc(row * 10 + 4.5, cc * 10 + 4.5, 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#000'; ctx.stroke();
  }
  ctx.restore();
}

/* -------- Weekly status readout -------- */
/* ===================== MENU BAR (File / Graph style / Spread / Help) ===================== */
function buildMenuBar() {
  const bar = el('div', 'menubar');
  const menu = (label, items) => {
    const m = el('div', 'menu'); m.appendChild(el('div', 'menu-label', label));
    const drop = el('div', 'menu-drop');
    items.forEach(it => {
      if (it === '-') { drop.appendChild(el('div', 'menu-sep')); return; }
      const mi = el('div', 'menu-item' + (it.checked ? ' checked' : '') + (it.radio && it.on ? ' radio-on' : ''),
        (it.checked != null ? (it.checked ? '☑ ' : '☐ ') : (it.radio ? (it.on ? '◉ ' : '○ ') : '')) + it.label);
      mi.onclick = () => { it.fn(); closeMenus(); };
      drop.appendChild(mi);
    });
    m.appendChild(drop);
    m.onclick = e => { e.stopPropagation(); const open = m.classList.contains('open'); closeMenus(); if (!open) m.classList.add('open'); };
    return m;
  };
  const gt = PREFS.graph_type;
  bar.appendChild(menu('File', [
    { label: 'Reload (reset to defaults)', fn: reloadConfig },
    { label: 'Save graph image (PNG)', fn: () => saveGraphImage('png') },
    { label: 'Save graph image (JPG)', fn: () => saveGraphImage('jpg') },
    '-',
    { label: 'Leave challenge', fn: () => { S.screen = 'chooser'; renderChooser(); } },
  ]));
  bar.appendChild(menu('Graph style', [
    { label: 'Bar', radio: true, on: gt === 1, fn: () => setGraphType(1) },
    { label: 'Line', radio: true, on: gt === 2, fn: () => setGraphType(2) },
    { label: 'Delta', radio: true, on: gt === 3, fn: () => setGraphType(3) },
    { label: 'Dot', radio: true, on: gt === 4, fn: () => setGraphType(4) },
    { label: 'Span', radio: true, on: gt === 5, fn: () => setGraphType(5) },
    '-',
    { label: 'Alternate Colors (10)', checked: PREFS.alternate_bar_colors, fn: () => togglePref('alternate_bar_colors') },
    { label: 'Hilight Maximum', checked: PREFS.show_maximum, fn: () => togglePref('show_maximum') },
    { label: 'Show Edges (loss)', checked: PREFS.show_revenue_loss, fn: () => togglePref('show_revenue_loss') },
    { label: 'Show Grids', checked: PREFS.x_grid, fn: () => { PREFS.x_grid = PREFS.y_grid = !PREFS.x_grid; refreshAll(); } },
    { label: 'Show Verticals', checked: PREFS.spread_verticals, fn: () => togglePref('spread_verticals') },
    { label: 'White Background', checked: PREFS.white_background, fn: () => togglePref('white_background') },
  ]));
  bar.appendChild(menu('Spread', [
    { label: '99%', radio: true, on: PREFS.percent_average_spread === 99, fn: () => setSpread(99) },
    { label: '80%', radio: true, on: PREFS.percent_average_spread === 80, fn: () => setSpread(80) },
    { label: '60%', radio: true, on: PREFS.percent_average_spread === 60, fn: () => setSpread(60) },
  ]));
  bar.appendChild(menu('Help', [
    { label: 'About Challenge ' + S.challenge, fn: showHelp },
    { label: 'Credits', fn: showCredits },
  ]));
  return bar;
}
function closeMenus() { document.querySelectorAll('.menu.open').forEach(m => m.classList.remove('open')); }
document.addEventListener('click', closeMenus);
function setGraphType(t) { PREFS.graph_type = t; renderSimulator(); }
function togglePref(k) { PREFS[k] = !PREFS[k]; renderSimulator(); }
function setSpread(p) { PREFS.percent_average_spread = p; renderSimulator(); }
function reloadConfig() {
  const cfg = Object.assign({}, BASE_CONFIG, { challenge: S.challenge });
  S.sim = new AeroSimulator(cfg); S.bookingLimit = cfg.seats - cfg.protectedSeats;
  S.perWeekLimit = new Array(cfg.weeks).fill(S.bookingLimit); S.ranSweep = false;
  renderSimulator();
}
function saveGraphImage(fmt) {
  const cv = $('#graph-revenue') || $('#graph-weekly') || $('#graph-perflight') || $('#graph-memgraph');
  if (!cv) { alert('Open a graph tab first.'); return; }
  const a = document.createElement('a');
  a.href = cv.toDataURL(fmt === 'jpg' ? 'image/jpeg' : 'image/png');
  a.download = 'EasyProfit_' + (S.tab) + '.' + fmt;
  a.click();
}

/* ---- dialogs ---- */
function overlay(contentNode, cls) {
  const ov = el('div', 'help-overlay');
  const win = el('div', 'help-win ' + (cls || ''));
  win.appendChild(contentNode);
  const close = el('button', 'btn-plain help-close', 'Close'); close.onclick = () => ov.remove();
  win.appendChild(close);
  ov.appendChild(win); ov.onclick = e => { if (e.target === ov) ov.remove(); };
  document.body.appendChild(ov); return ov;
}
function showHelpHtml(html, title) { const c = el('div', 'help-body'); c.innerHTML = html; overlay(c); }
function showHelp() {
  // in-sim Help opens the on-game variant (HelpN_ongame.htm — includes practical tips)
  const key = ['', 'c1g', 'c2g', 'c3g'][S.challenge];
  showHelpHtml(GAME_DATA.help[key] || GAME_DATA.help.general || '', CHALLENGE_NAMES[S.challenge]);
}
function showCredits() {
  const c = el('div', 'credits-body');
  const img = el('img'); img.src = ASSETS['Credits2_trasp_gmail.png']; img.style.maxWidth = '100%';
  c.appendChild(img);
  c.appendChild(el('div', '', 'Easy Profit v1.1 — © 2005 Marcello Vena & Vincenzo Carabillò (INSEAD).'));
  overlay(c);
}
function showConfigEditor() {
  const c = el('div', 'config-body');
  c.appendChild(el('div', 'config-title', 'Edit Configuration'));
  const ta = el('textarea', 'config-text'); ta.value = configToText();
  c.appendChild(ta);
  const apply = el('button', 'btn-plain', 'Save & Close');
  apply.onclick = () => { applyConfigText(ta.value); document.querySelectorAll('.help-overlay').forEach(o => o.remove()); };
  c.appendChild(apply);
  overlay(c, 'config-win');
}
function configToText() {
  const c = BASE_CONFIG;
  return `// GENERAL PARAMETERS
DEFAULT PROTECTED SEATS ; ${c.protectedSeats}
WEEKS TO SELL A FLIGHT  ; ${c.weeks}
FIRST CLASS TICKET COST ; ${c.firstClassCost}
ECONOMY TICKET COST     ; ${c.economyCost}
SEATS ON THE PLANE      ; ${c.seats}
FLIGHTS FOR DYNAMIC POISSON ; ${c.flightsForDynamicPoisson}
AVERAGE REVENUE TO BEAT ; ${REVENUE_TO_BEAT}

ECONOMY LAMBDAS     ; ${c.ecoLambda.join('; ')}
FIRST CLASS LAMBDAS ; ${c.busLambda.join('; ')}
ECONOMY MEAN ; ${c.economyMean}
ECONOMY STANDARD DEVIATION ; ${c.economyStdDev}
FIRST CLASS MEAN ; ${c.firstClassMean}
FIRST CLASS STANDARD DEVIATION ; ${c.firstClassStdDev}
ECONOMY PATTERN     ; ${c.ecoPattern.join('; ')}
FIRST CLASS PATTERN ; ${c.busPattern.join('; ')}`;
}
function applyConfigText(txt) {
  const peek = (name, arr) => {
    const re = new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*;\\s*(.+)');
    const m = txt.match(re); if (!m) return null;
    const vals = m[1].split(';').map(x => parseFloat(x.trim())).filter(x => !isNaN(x));
    return arr ? vals : vals[0];
  };
  const setN = (k, v) => { if (v != null && !isNaN(v)) BASE_CONFIG[k] = v; };
  setN('protectedSeats', peek('DEFAULT PROTECTED SEATS'));
  setN('weeks', peek('WEEKS TO SELL A FLIGHT'));
  setN('firstClassCost', peek('FIRST CLASS TICKET COST'));
  setN('economyCost', peek('ECONOMY TICKET COST'));
  setN('seats', peek('SEATS ON THE PLANE'));
  setN('flightsForDynamicPoisson', peek('FLIGHTS FOR DYNAMIC POISSON'));
  setN('economyMean', peek('ECONOMY MEAN'));
  setN('economyStdDev', peek('ECONOMY STANDARD DEVIATION'));
  setN('firstClassMean', peek('FIRST CLASS MEAN'));
  setN('firstClassStdDev', peek('FIRST CLASS STANDARD DEVIATION'));
  const el2 = peek('ECONOMY LAMBDAS', true); if (el2 && el2.length) BASE_CONFIG.ecoLambda = el2;
  const bl = peek('FIRST CLASS LAMBDAS', true); if (bl && bl.length) BASE_CONFIG.busLambda = bl;
  const ep = peek('ECONOMY PATTERN', true); if (ep && ep.length) BASE_CONFIG.ecoPattern = ep;
  const bp = peek('FIRST CLASS PATTERN', true); if (bp && bp.length) BASE_CONFIG.busPattern = bp;
  if (S.screen === 'sim') reloadConfig();
}

window.addEventListener('resize', () => { if (S.screen === 'sim') refreshAll(); });
window.addEventListener('load', () => {
  seedMemories();
  // optional deep-link / auto-demo:  #c=1&do=sweep&tab=revenue
  const h = location.hash.replace(/^#/, '');
  if (h) {
    const p = Object.fromEntries(h.split('&').map(kv => kv.split('=')));
    if (p.c) {
      startChallenge(parseInt(p.c));
      if (p.do === 'sweep') doSweep();
      else if (p.do === 'flight') { doOneFlight(); }
      else if (p.do === 'week') { doOneWeek(); }
      if (p.tab) S.tab = p.tab;
      if (p.tt) S.topTab = p.tt;
      if (p.tab || p.tt) renderSimulator();
      return;
    }
  }
  renderChooser();
});
