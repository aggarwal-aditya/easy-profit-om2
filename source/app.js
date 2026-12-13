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

const S = {
  screen: 'chooser', challenge: 1, sim: null,
  bookingLimit: 80,              // = seats - protectedSeats
  perWeekLimit: null,            // challenge 2: booking limit per week
  tab: 'flight', topTab: 'run',
  ranSweep: false,
  memories: [null, null, null],  // saved curves {comment, rows:[[k,avg,spr,loss]]}
};

/* seed memory slots with the original shipped Memory_1/2/3 data */
function seedMemories() {
  for (let i = 1; i <= 3; i++) {
    const m = GAME_DATA['memory' + i];
    if (m && m.rows && m.rows.length) S.memories[i - 1] = { comment: m.comment, rows: m.rows };
  }
}

const $ = (sel, root = document) => root.querySelector(sel);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const fmtThousands = n => { const s = Math.abs(n).toString(); let o = ''; for (let i = 0; i < s.length; i++) { if (i > 0 && (s.length - i) % 3 === 0) o += ','; o += s[i]; } return (n < 0 ? '-' : '') + o; };

/* ===================== CHOOSER SCREEN ===================== */
function renderChooser() {
  const root = $('#app'); root.innerHTML = '';
  const wrap = el('div', 'chooser');
  wrap.appendChild(el('img', 'splash', '')).src = ASSETS['EasyProfit_Reloaded.png'];
  const sub = el('div', 'chooser-sub', 'A Revenue Management Pilot');
  wrap.appendChild(sub);
  const row = el('div', 'challenge-row');
  for (let c = 1; c <= 3; c++) {
    const card = el('div', 'challenge-card');
    const img = el('img', 'challenge-btn'); img.src = ASSETS[`challenge_${c}_white_nico.png`];
    img.onmouseenter = () => img.src = ASSETS[`challenge_${c}_black_niko.png`];
    img.onmouseleave = () => img.src = ASSETS[`challenge_${c}_white_nico.png`];
    img.onclick = () => startChallenge(c);
    card.appendChild(img);
    card.appendChild(el('div', 'challenge-name', CHALLENGE_NAMES[c]));
    const desc = ['', 'Set one booking limit for the whole sales horizon and maximize revenue.',
      'Revise the leisure booking limit week by week as demand unfolds.',
      'Explore how demand (Normal) and prices change the optimal booking limit.'][c];
    card.appendChild(el('div', 'challenge-desc', desc));
    row.appendChild(card);
  }
  wrap.appendChild(row);
  const foot = el('div', 'chooser-foot',
    'Easy Profit v1.1 &nbsp;·&nbsp; © 2005 Marcello Vena &amp; Vincenzo Carabillò (INSEAD) &nbsp;·&nbsp; web port');
  wrap.appendChild(foot);
  root.appendChild(wrap);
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
  const tabs = [{ id: 'run', label: 'Run' }];
  if (S.challenge === 3) tabs.push({ id: 'params', label: 'Parameters' });
  tabs.push({ id: 'memory', label: 'Memory' });
  box.appendChild(tabBar(tabs, S.topTab, id => { S.topTab = id; renderSimulator(); }));
  const body = el('div', 'tab-body top-body');
  if (S.topTab === 'run') body.appendChild(buildRunPanel());
  else if (S.topTab === 'params') body.appendChild(buildParamsPanel());
  else body.appendChild(buildMemoryPanel());
  box.appendChild(body);
  return box;
}

function buildRunPanel() {
  const p = el('div', 'run-panel');

  // run buttons
  const btns = el('div', 'run-btns');
  const bWeek = el('button', 'btn-run btn-week', 'One<br>week');
  const bFlight = el('button', 'btn-run', 'One flight');
  const b100 = el('button', 'btn-run', '100× Flights<br><span class="sub">(sweep all limits)</span>');
  bWeek.onclick = doOneWeek; bFlight.onclick = doOneFlight; b100.onclick = doSweep;
  btns.appendChild(bWeek); const col = el('div', 'run-btncol'); col.appendChild(bFlight); col.appendChild(b100); btns.appendChild(col);
  p.appendChild(btns);

  // booking-limit control
  const ctl = el('div', 'bl-ctl');
  if (S.challenge === 2) {
    ctl.appendChild(el('div', 'bl-label', 'Leisure booking limit is set per week — use the Weekly Status tab.'));
  } else {
    ctl.appendChild(el('div', 'bl-label', 'Leisure booking limit'));
    const row = el('div', 'bl-row');
    const slider = el('input'); slider.type = 'range'; slider.min = 0; slider.max = sim().seats; slider.value = S.bookingLimit;
    const num = el('input', 'bl-num'); num.type = 'number'; num.min = 0; num.max = sim().seats; num.value = S.bookingLimit;
    const sync = v => { v = Math.max(0, Math.min(sim().seats, parseInt(v) || 0)); S.bookingLimit = v; slider.value = v; num.value = v; sim().protectedSeats = sim().seats - v; $('#bl-prot').textContent = sim().protectedSeats; };
    slider.oninput = () => sync(slider.value); num.oninput = () => sync(num.value);
    row.appendChild(slider); row.appendChild(num);
    ctl.appendChild(row);
    ctl.appendChild(el('div', 'bl-prot', `Protected (business) seats: <b id="bl-prot">${sim().seats - S.bookingLimit}</b>`));
  }
  p.appendChild(ctl);

  // reset
  const reset = el('button', 'btn-plain btn-reset', 'Reset simulation');
  reset.onclick = () => { sim().resetSimulation(); sim().totalFlights = 0; S.ranSweep = false; refreshAll(); };
  p.appendChild(reset);

  return p;
}

function buildParamsPanel() {
  const s = sim();
  const p = el('div', 'params-panel');
  const mk = (label, val, set) => {
    const row = el('div', 'param-row');
    row.appendChild(el('label', 'param-label', label));
    const inp = el('input', 'param-input'); inp.type = 'number'; inp.value = val;
    inp.onchange = () => { set(parseFloat(inp.value) || 0); s.resetSimulation(); S.ranSweep = false; refreshAll(); };
    row.appendChild(inp); return row;
  };
  const colE = el('div', 'param-col'); colE.appendChild(el('div', 'param-head', 'Leisure (economy)'));
  colE.appendChild(mk('Demand mean', s.economyMean, v => s.economyMean = v));
  colE.appendChild(mk('Demand std. dev.', s.economyStdDev, v => s.economyStdDev = v));
  colE.appendChild(mk('Ticket price', s.economyCost, v => s.economyCost = v));
  const colB = el('div', 'param-col'); colB.appendChild(el('div', 'param-head', 'Business (first class)'));
  colB.appendChild(mk('Demand mean', s.firstClassMean, v => s.firstClassMean = v));
  colB.appendChild(mk('Demand std. dev.', s.firstClassStdDev, v => s.firstClassStdDev = v));
  colB.appendChild(mk('Ticket price', s.firstClassCost, v => s.firstClassCost = v));
  p.appendChild(colE); p.appendChild(colB);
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
  tabs.push({ id: 'memgraph', label: 'Memory Graph' });
  box.appendChild(tabBar(tabs, S.tab, id => { S.tab = id; renderSimulator(); }));
  const body = el('div', 'tab-body content-body');
  if (S.tab === 'flight') body.appendChild(buildFlightStatus());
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

function buildFlightStatus() {
  const wrap = el('div', 'flight-status');
  // left: plane
  const left = el('div', 'fs-left');
  const planeCv = el('canvas', 'plane-canvas'); planeCv.id = 'plane-cv';
  left.appendChild(planeCv);
  // legend
  const lg = el('div', 'legend');
  lg.innerHTML =
    `<span class="dot" style="background:${PREFS.economy_sold_color}"></span>Leisure sold` +
    `<span class="dot" style="background:${PREFS.first_class_sold_color}"></span>Business sold` +
    `<span class="dot" style="background:${PREFS.empty_color};border:1px solid #777"></span>Empty` +
    `<span class="dot" style="background:${PREFS.protected_seats_color}"></span>Protected zone`;
  left.appendChild(lg);
  wrap.appendChild(left);
  // right: weekly status readout
  const right = el('div', 'fs-right');
  right.id = 'fs-right';
  wrap.appendChild(right);
  return wrap;
}

/* ===================== ACTIONS ===================== */
function sim() { return S.sim; }

function doOneWeek() {
  const s = sim();
  if (S.challenge === 2) s.protectedSeatsPerWeek = S.perWeekLimit.map(bl => s.seats - bl);
  else s.protectedSeats = s.seats - S.bookingLimit;
  s.oneStep();
  S.tab = 'flight';
  refreshAll();
}
function doOneFlight() {
  const s = sim();
  if (S.challenge === 2) s.protectedSeatsPerWeek = S.perWeekLimit.map(bl => s.seats - bl);
  else s.protectedSeats = s.seats - S.bookingLimit;
  s.flight();
  refreshAll();
}
function doSweep() {
  const s = sim();
  const title = $('.sim-challenge'); const old = title ? title.textContent : '';
  if (title) title.textContent = '*** PLEASE WAIT — sweeping booking limits ***';
  setTimeout(() => {
    s.resetSimulation();
    s.kSpan(100);
    S.ranSweep = true;
    S.tab = 'revenue';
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
  renderSimulator();
}

/* ===================== REFRESH / RENDER ===================== */
function refreshAll() {
  if (S.tab === 'flight') { drawPlane(); drawWeeklyStatus(); }
  else if (S.tab === 'revenue') drawRevenueGraph($('#graph-revenue'));
  else if (S.tab === 'memgraph') drawMemoryGraph($('#graph-memgraph'));
  else if (S.tab === 'perflight') drawPerFlight($('#graph-perflight'));
}

/* sizing helper for hi-dpi canvases */
function fitCanvas(cv, w, h) {
  const dpr = window.devicePixelRatio || 1;
  cv.width = w * dpr; cv.height = h * dpr; cv.style.width = w + 'px'; cv.style.height = h + 'px';
  const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); return ctx;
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
      ` — global avg.=${fmtThousands(FlightLog.averageRevenue())} — max avg.=${fmtThousands(c.argmax >= 0 ? c.avg[c.argmax] : 0)}` +
      ` obtained for booking limit=${c.seats - c.argmax}`;
  } else title = 'NO FLIGHT RUN YET — set a booking limit and press One flight, or 100× Flights to sweep';
  ctx.fillText(title, W / 2, 16);
  ctx.textAlign = 'left';
}

function drawGraphFrame(ctx, W, H, seats, hmax, haveData) {
  const sp = 50, d = W - 100, e = H - 100, f = 50, g = 50;
  // background gradient white -> light gray
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#ffffff'); grad.addColorStop(1, PREFS.white_background ? '#ffffff' : '#c7c7c7');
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
  // "revenue to beat" reference line
  if (hmax > 0 && REVENUE_TO_BEAT < hmax) {
    const y = 50 + e - REVENUE_TO_BEAT * e / hmax;
    ctx.save(); ctx.strokeStyle = 'rgba(180,0,0,0.6)'; ctx.setLineDash([5, 4]);
    ctx.beginPath(); ctx.moveTo(50, y); ctx.lineTo(W - 50, y); ctx.stroke(); ctx.restore();
    ctx.fillStyle = 'rgba(160,0,0,0.9)'; ctx.textAlign = 'left'; ctx.font = 'bold 10px Arial';
    ctx.fillText('revenue to beat ' + fmtThousands(REVENUE_TO_BEAT), 54, y - 2); ctx.font = '12px Arial';
  }
  // axis titles
  ctx.fillStyle = '#000'; ctx.textAlign = 'left'; ctx.font = 'bold 10px Arial';
  ctx.fillText('Revenue', 12, 10); ctx.fillText('average', 12, 20);
  ctx.textAlign = 'right'; ctx.fillText('Booking limit', W - 52, H - 20);
  ctx.textAlign = 'left'; ctx.font = '12px Arial';
}

function drawCurve(ctx, W, H, c, avg, spr, loss, alpha, color, isCurrent) {
  const d = W - 100, e = H - 100, f = 50, g = 50, seats = c.seats, h = c.hmax;
  if (h <= 0 || !avg) return;
  const cell = d / seats;
  // max highlight
  if (PREFS.show_maximum && isCurrent && c.argmax >= 0) {
    const x0 = (seats - c.argmax) * (d - cell) / seats + f;
    const x1 = (seats - c.argmax + 1) * (d - cell) / seats + f;
    ctx.save(); ctx.globalAlpha = alpha / 2; ctx.fillStyle = 'orange';
    ctx.fillRect(x0, g - 10, (x1 - x0) + 1, e + 30); ctx.restore();
  }
  for (let k = 0; k <= seats; k++) {
    if (avg[k] == null || avg[k] <= 0) continue;
    const x0 = (seats - k) * (d - cell) / seats + f;
    const x1 = (seats - k + 1) * (d - cell) / seats + f;
    const bw = x1 - x0;
    const top = e - (avg[k] * e / h) + g;
    const bh = avg[k] * e / h;
    ctx.save();
    ctx.globalAlpha = alpha;
    if (PREFS.graph_type === 1) {
      ctx.strokeStyle = 'gray'; ctx.strokeRect(x0 + 0.5, top + 0.5, bw, bh);
      ctx.fillStyle = color; ctx.fillRect(x0 + 1, top + 1, bw - 1, bh - 1);
    } else {
      ctx.fillStyle = color; ctx.fillRect(x0, top - bw / 2, bw, bw);
      ctx.strokeStyle = '#000'; ctx.strokeRect(x0, top - bw / 2, bw, bw);
    }
    // spread verticals
    if (PREFS.percent_average_spread !== 0 && PREFS.spread_verticals && spr && spr[k] > 0) {
      const sh = spr[k] * e / h;
      ctx.globalAlpha = alpha / 2; ctx.strokeStyle = 'red';
      ctx.beginPath(); ctx.moveTo(x0 + bw / 2, top - sh / 2); ctx.lineTo(x0 + bw / 2, top + sh / 2); ctx.stroke();
    }
    ctx.restore();
  }
}

function drawMemoryGraph(cv) {
  if (!cv) return;
  const host = cv.parentElement;
  const W = Math.max(520, host.clientWidth - 6), H = Math.max(360, host.clientHeight - 6);
  const ctx = fitCanvas(cv, W, H);
  // find top seat and top value across memories
  let seats = sim().seats, hmax = 0;
  for (let i = 0; i < 3; i++) {
    const m = S.memories[i]; if (!m || !PREFS.show_memory[i]) continue;
    for (const r of m.rows) { if (r[0] > seats) seats = r[0]; const v = r[1] + r[2] / 2; if (v > hmax) hmax = v; }
  }
  drawGraphFrame(ctx, W, H, seats, hmax, hmax > 0);
  for (let i = 0; i < 3; i++) {
    const m = S.memories[i]; if (!m || !PREFS.show_memory[i]) continue;
    const avg = new Array(seats + 1).fill(-1), spr = new Array(seats + 1).fill(-1), loss = new Array(seats + 1).fill(-1);
    for (const r of m.rows) { avg[r[0]] = r[1]; spr[r[0]] = r[2]; loss[r[0]] = r[3]; }
    drawCurve(ctx, W, H, { seats, hmax, argmax: -1 }, avg, spr, loss, 0.4, PREFS.memory_color[i], false);
  }
  ctx.fillStyle = '#000'; ctx.font = 'bold 12px Dialog'; ctx.textAlign = 'center';
  ctx.fillText(hmax > 0 ? 'Saved memory curves (red=1, green=2, blue=3)' : 'No memory saved yet', W / 2, 16);
  ctx.textAlign = 'left';
}

function drawPerFlight(cv) {
  if (!cv) return;
  const host = cv.parentElement;
  const W = Math.max(520, host.clientWidth - 6), H = Math.max(360, host.clientHeight - 6);
  const ctx = fitCanvas(cv, W, H);
  const grad = ctx.createLinearGradient(0, 0, 0, H); grad.addColorStop(0, '#fff'); grad.addColorStop(1, '#c7c7c7');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H); ctx.strokeStyle = 'gray'; ctx.strokeRect(0.5, 0.5, W - 1, H - 1);
  const revs = []; for (let i = 0; i < FlightLog.flightsLoaded; i++) revs.push(FlightLog.flightRevenue(i));
  ctx.fillStyle = '#000'; ctx.font = 'bold 12px Dialog'; ctx.textAlign = 'center';
  ctx.fillText(revs.length ? `Revenue per flight (${revs.length} flights)` : 'Run flights to see per-flight revenue', W / 2, 16);
  ctx.textAlign = 'left';
  if (!revs.length) return;
  const d = W - 100, e = H - 100, f = 50, g = 50; const hmax = Math.max(...revs, REVENUE_TO_BEAT);
  ctx.strokeStyle = '#43a047'; ctx.beginPath();
  revs.forEach((r, i) => { const x = f + (revs.length === 1 ? d / 2 : i * d / (revs.length - 1)); const y = g + e - r * e / hmax; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
  ctx.stroke();
  const y = g + e - REVENUE_TO_BEAT * e / hmax;
  ctx.save(); ctx.strokeStyle = 'rgba(180,0,0,0.6)'; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.moveTo(f, y); ctx.lineTo(f + d, y); ctx.stroke(); ctx.restore();
}

/* -------- Plane (port of PlanePanel.draw_plane) -------- */
function drawPlane() {
  const cv = $('#plane-cv'); if (!cv) return;
  const host = cv.parentElement;
  const W = Math.max(360, host.clientWidth - 6), H = 300;
  const ctx = fitCanvas(cv, W, H);
  const s = sim();
  // background gradient (0xAACCFF -> white)
  const grad = ctx.createLinearGradient(0, 0, 0, H); grad.addColorStop(0, 'rgb(170,204,255)'); grad.addColorStop(1, '#fff');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H); ctx.strokeStyle = '#000'; ctx.strokeRect(0.5, 0.5, W - 1, H - 1);

  const n = (Math.floor(s.seats / 4) + 4) * 10; // fuselage length in model units
  const rows = Math.ceil(s.seats / 4);
  const modelW = (rows + 4) * 10;
  const scale = Math.min((W - 40) / modelW, (H - 60) / 60);
  ctx.save();
  ctx.translate(20, H / 2 - 26 * scale);
  ctx.scale(scale, scale);

  // fuselage body
  ctx.fillStyle = '#cccccc'; ctx.strokeStyle = '#000'; ctx.lineWidth = 1 / scale;
  roundBody(ctx, -2, -2, n + 3, 53);
  // nose (orange cockpit) at right
  ctx.fillStyle = 'orange'; ctx.beginPath(); ctx.ellipse(n, 24, n / 6, 22, 0, -Math.PI / 2, Math.PI / 2); ctx.fill(); ctx.stroke();
  // tail at left
  ctx.fillStyle = '#dddddd'; ctx.beginPath(); ctx.moveTo(-n / 10, 24); ctx.lineTo(-n / 4, -6); ctx.lineTo(-n / 4, 54); ctx.closePath(); ctx.fill(); ctx.stroke();

  // seats
  const color = PREFS.economy_sold_color, color2 = PREFS.first_class_sold_color, color3 = PREFS.empty_color;
  const seats = s.seats, ecoSold = s.economySold, fcSold = s.firstClassSold;
  const prot = (s.thisWeekProtectedSeats != null && s.currentWeek > 0) ? s.thisWeekProtectedSeats : (s.seats - S.bookingLimit);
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
  // protected-zone marker line
  if (prot > 0) {
    const xr = (seats - prot) / 4;
    ctx.strokeStyle = PREFS.protected_seats_color; ctx.lineWidth = 2 / scale;
    ctx.beginPath(); ctx.moveTo(xr * 10 + 9.5, -4); ctx.lineTo(xr * 10 + 9.5, 56); ctx.stroke();
  }
  ctx.restore();

  // caption
  ctx.fillStyle = '#003'; ctx.font = 'bold 13px Tahoma, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(s.currentWeek > 0 ? `Week ${s.currentWeek} of ${s.weeksToSell}` : 'Easy Profit V1.1', W / 2, H - 10);
  ctx.textAlign = 'left';
}
function roundBody(ctx, x, y, w, h) {
  const r = h / 2; ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y);
  ctx.arc(x + w - r, y + r, r, -Math.PI / 2, Math.PI / 2);
  ctx.lineTo(x + r, y + h); ctx.arc(x + r, y + r, r, Math.PI / 2, -Math.PI / 2);
  ctx.closePath(); ctx.fill(); ctx.stroke();
}

/* -------- Weekly status readout -------- */
function drawWeeklyStatus() {
  const box = $('#fs-right'); if (!box) return;
  const s = sim(); box.innerHTML = '';
  box.appendChild(el('div', 'ws-title', 'Flight status'));
  const beat = s.revenue >= REVENUE_TO_BEAT;
  const big = el('div', 'ws-revenue' + (s.currentWeek ? '' : ' muted'),
    s.currentWeek ? `€ ${fmtThousands(s.revenue || 0)}` : '€ —');
  box.appendChild(big);
  box.appendChild(el('div', 'ws-beat', s.currentWeek ? (beat ? '✓ above target (' + fmtThousands(REVENUE_TO_BEAT) + ')' : 'target ' + fmtThousands(REVENUE_TO_BEAT)) : 'press One week / One flight'));

  const grid = el('div', 'ws-grid');
  const cell = (label, val, cls) => { const c = el('div', 'ws-cell ' + (cls || '')); c.appendChild(el('div', 'ws-k', label)); c.appendChild(el('div', 'ws-v', val)); return c; };
  grid.appendChild(cell('Week', s.currentWeek ? `${s.currentWeek} / ${s.weeksToSell}` : '0'));
  grid.appendChild(cell('Booking limit', '' + (s.challenge === 2 ? (S.perWeekLimit[(s.currentWeek || 1) - 1]) : S.bookingLimit)));
  grid.appendChild(cell('Leisure sold', '' + (s.economySold || 0), 'eco'));
  grid.appendChild(cell('Business sold', '' + (s.firstClassSold || 0), 'biz'));
  grid.appendChild(cell('Leisure req.', '' + (s.economyRequests || 0)));
  grid.appendChild(cell('Business req.', '' + (s.firstClassRequests || 0)));
  grid.appendChild(cell('Seats filled', `${(s.economySold || 0) + (s.firstClassSold || 0)} / ${s.seats}`));
  grid.appendChild(cell('Forgone rev.', '€ ' + fmtThousands(s.loss || 0)));
  box.appendChild(grid);

  box.appendChild(el('div', 'ws-sub', `Total flights logged: ${s.totalFlights} &nbsp;·&nbsp; records: ${FlightLog.flightsLoaded}`));

  // per-week mini table
  if (s.currentWeek > 0) {
    const t = el('table', 'ws-weektable');
    t.innerHTML = '<tr><th>wk</th><th>leisure sold</th><th>business sold</th><th>protected</th></tr>';
    for (let w = 1; w <= s.currentWeek; w++) {
      const tr = el('tr');
      tr.innerHTML = `<td>${w}</td><td>${s.economySoldOnWeek[w]}</td><td>${s.firstClassSoldOnWeek[w]}</td><td>${s.protectedSeatsOnWeek[w] < 0 ? '-' : s.protectedSeatsOnWeek[w]}</td>`;
      t.appendChild(tr);
    }
    box.appendChild(t);
  }

  if (s.challenge === 2) {
    const dyn = el('div', 'ws-dyn');
    dyn.appendChild(el('div', 'ws-k', 'Next-week leisure booking limit'));
    const wk = Math.min((s.currentWeek || 0) + 1, s.weeksToSell);
    const row = el('div', 'bl-row');
    const num = el('input', 'bl-num'); num.type = 'number'; num.min = 0; num.max = s.seats; num.value = S.perWeekLimit[wk - 1];
    num.onchange = () => { const v = Math.max(0, Math.min(s.seats, parseInt(num.value) || 0)); for (let w = wk - 1; w < s.weeksToSell; w++) S.perWeekLimit[w] = v; };
    row.appendChild(el('span', '', `week ${wk}: `)); row.appendChild(num);
    dyn.appendChild(row);
    box.appendChild(dyn);
  }
}

/* ---- help ---- */
function showHelp() {
  const key = ['', 'c1', 'c2', 'c3'][S.challenge];
  const html = (GAME_DATA.help[key] || GAME_DATA.help.general || '');
  const ov = el('div', 'help-overlay');
  const win = el('div', 'help-win');
  win.innerHTML = html;
  const close = el('button', 'btn-plain help-close', 'Close'); close.onclick = () => ov.remove();
  win.appendChild(close);
  ov.appendChild(win); ov.onclick = e => { if (e.target === ov) ov.remove(); };
  document.body.appendChild(ov);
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
      if (p.tab) { S.tab = p.tab; renderSimulator(); }
      return;
    }
  }
  renderChooser();
});
