/*
 * weeklystatus.js
 *
 * Faithful HTML5 Canvas port of the Java Swing class WeeklyStatusGraph
 * ("Flight Status" tab -- "Weekly demand and sales overview") from the 2005
 * INSEAD "Easy Profit v1.1" airline revenue-management simulator.
 *
 * Ported from src/WeeklyStatusGraph.java (ProGuard-obfuscated decompile).
 * Rendered at scale 1 with no translation (the lens/shake zoom AffineTransform
 * is identity at rest and is intentionally ignored). Interaction-only hover /
 * drag decorations are omitted because their enabling booleans are false in a
 * static render.
 *
 * Coordinates, colors, fonts, text strings and layout mirror the Java exactly.
 * Loaded as a classic <script> global -- no module.exports.
 */

/* Java integer division truncates toward zero. */
function _wsDiv(a, b) {
  return Math.trunc(a / b);
}

/* format_int_thousands(n): integer with comma thousands separators; sign kept. */
function _wsFmtThousands(n) {
  n = Math.trunc(n);
  var neg = n < 0;
  var s = Math.abs(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return neg ? '-' + s : s;
}

/* Approx of java.awt.getFontMetrics(font).getHeight() for a px size. */
function _wsFontHeight(sizePx) {
  return Math.round(sizePx * 1.15);
}

/*
 * Replicates WeeklyStatusGraph.a(String,x,y,font,g,color,color2,alpha,outlined):
 * draws `str` CENTERED at (x, y + fontHeight/2). When `outlined`, first lays a
 * 1px halo of color2 (four +/-1 offset copies at 0.5*alpha), then the main text
 * in `color` at 1.0*alpha.
 */
function _wsCenteredText(ctx, str, x, y, fontCss, sizePx, color, color2, alpha, outlined) {
  var h = _wsFontHeight(sizePx);
  var by = y + _wsDiv(h, 2);
  ctx.font = fontCss;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  if (outlined && color2) {
    ctx.globalAlpha = 0.5 * alpha;
    ctx.fillStyle = color2;
    ctx.fillText(str, x + 1, by + 1);
    ctx.fillText(str, x + 1, by - 1);
    ctx.fillText(str, x - 1, by + 1);
    ctx.fillText(str, x - 1, by - 1);
  }
  ctx.globalAlpha = 1.0 * alpha;
  ctx.fillStyle = color;
  ctx.fillText(str, x, by);
  ctx.globalAlpha = 1.0;
}

function drawWeeklyStatus(ctx, W, H, sim, flightsLoaded, noWeeks, PREFS) {
  PREFS = PREFS || {};
  var div = _wsDiv;

  /* --- palette (CSS) --- */
  var ECONOMY_SOLD = 'rgb(0,102,255)';
  var ECONOMY_DENIED = 'rgb(255,255,0)';
  var FIRST_CLASS_SOLD = 'rgb(0,255,0)';
  var FIRST_CLASS_DENIED = 'rgb(255,0,0)';
  var EMPTY = 'rgb(255,255,255)';
  var PROTECTED = 'rgb(204,0,102)';
  var LIGHT_GRAY = 'rgb(192,192,192)';
  var GRAY = 'rgb(128,128,128)';
  var BLACK = 'rgb(0,0,0)';
  var WHITE = 'rgb(255,255,255)';
  var RED = 'rgb(255,0,0)';
  /*
   * Stand-in for the TexturePaint built from /images/dollars.jpg (a scan of
   * dollar bills) used behind the revenue progress bar. The image is not part
   * of this port, so a representative dollar-green is substituted.
   */
  var DOLLARS = 'rgb(126,148,92)';

  /* Java Color.darker() = each channel * 0.7, floored. */
  var ECONOMY_DENIED_DARK = 'rgb(178,178,0)';   /* yellow.darker()  */
  var FIRST_CLASS_DENIED_DARK = 'rgb(178,0,0)'; /* red.darker()     */

  var cy = Math.floor(H / 2);          /* this.c / 2             */
  var halfRange = cy - 30 - 20;        /* this.c/2 - 30 - 20     */
  var chartRight = W - 30 - 220;       /* this.b - 30 - 220      */
  var barUnit = div(W - 60 - 220, sim.weeksToSell * 2 + 1); /* this.a() */

  /* user_wants_to_change_protected_seats_at_end_of_flight: only true mid-drag. */
  var uwc = false;

  ctx.save();
  ctx.lineJoin = 'miter';
  ctx.lineCap = 'butt';

  /* =========================================================================
   * e() + f(): background gradient
   * ========================================================================= */
  ctx.globalAlpha = 1.0;
  ctx.fillStyle = WHITE;
  ctx.fillRect(0, 0, W, H);
  var bg = ctx.createLinearGradient(0, 0, 0, H);
  if (PREFS.white_background) {
    bg.addColorStop(0, WHITE);
    bg.addColorStop(1, WHITE);
  } else {
    bg.addColorStop(0, WHITE);
    bg.addColorStop(1, 'rgb(156,156,156)'); /* new Color(0xDFDFDF).darker() */
  }
  ctx.fillStyle = bg;
  ctx.fillRect(1, 1, W - 1, H - 1);

  /* =========================================================================
   * draw_image(1): main chart
   * ========================================================================= */

  /* axes */
  ctx.strokeStyle = LIGHT_GRAY;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(30, 50); ctx.lineTo(chartRight, 50);               /* top axis   */
  ctx.moveTo(30, H - 30 - 20); ctx.lineTo(chartRight, H - 30 - 20); /* bottom  */
  ctx.stroke();

  ctx.strokeStyle = BLACK;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(30, cy); ctx.lineTo(chartRight, cy);               /* centre     */
  ctx.moveTo(30, 30); ctx.lineTo(30, H - 30);                   /* vertical   */
  ctx.stroke();

  /* capacity labels at the two axes */
  _wsCenteredText(ctx, '' + sim.seats, 15, 45, 'bold 14px Arial', 14, ECONOMY_SOLD, WHITE, 1.0, true);
  _wsCenteredText(ctx, '' + sim.seats, 15, H - 30 - 20 - 2, 'bold 14px Arial', 14, FIRST_CLASS_SOLD, BLACK, 1.0, true);

  /* big faded "Leisure" / "Business" watermark */
  var f2 = 0.02;
  if (sim.currentWeek === sim.weeksToSell) f2 = 0.0;
  if (noWeeks) f2 = 1.0;
  var bigX = div(W - 220 - 30, 2) + 15;
  _wsCenteredText(ctx, 'Leisure', bigX, Math.floor(H / 4), 'bold 80px Arial', 80, ECONOMY_SOLD, BLACK, f2, true);
  _wsCenteredText(ctx, 'Business', bigX, H - Math.floor(H / 3), 'bold 80px Arial', 80, FIRST_CLASS_SOLD, BLACK, f2, true);

  /* "Weeks" label on the centre line */
  f2 = 1.0;
  if (sim.currentWeek === sim.weeksToSell) f2 = 0.0;
  if (noWeeks) f2 = 1.0;
  _wsCenteredText(ctx, 'Weeks', W - 220 - 80 + 23, cy + 5, 'bold 12px Tahoma', 12, WHITE, BLACK, f2, true);

  /* arrow heads (right of centre line, top & bottom of vertical axis) */
  ctx.globalAlpha = 1.0;
  ctx.strokeStyle = BLACK;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(chartRight - 8, cy - 3); ctx.lineTo(chartRight - 8, cy + 3);
  ctx.moveTo(chartRight - 8, cy + 3); ctx.lineTo(chartRight, cy);
  ctx.moveTo(chartRight, cy); ctx.lineTo(chartRight - 8, cy - 3);
  ctx.moveTo(30, 30); ctx.lineTo(27, 38);
  ctx.moveTo(27, 38); ctx.lineTo(33, 38);
  ctx.moveTo(33, 38); ctx.lineTo(30, 30);
  ctx.moveTo(30, H - 30); ctx.lineTo(27, H - 30 - 8);
  ctx.moveTo(27, H - 30 - 8); ctx.lineTo(33, H - 30 - 8);
  ctx.moveTo(33, H - 30 - 8); ctx.lineTo(30, H - 30);
  ctx.stroke();

  /* faint week ticks around the centre line */
  ctx.globalAlpha = 0.1;
  ctx.strokeStyle = BLACK;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (var t = 1; t <= sim.weeksToSell * 2; t++) {
    ctx.moveTo(30 + barUnit * t, cy - 5);
    ctx.lineTo(30 + barUnit * t, cy + 5);
  }
  ctx.stroke();

  /* status panel background box + border */
  ctx.globalAlpha = 0.1;
  ctx.fillStyle = BLACK;
  ctx.fillRect(chartRight, 30, 219, H - 60);
  ctx.globalAlpha = 1.0;
  ctx.lineWidth = 1;
  ctx.strokeStyle = BLACK;
  ctx.strokeRect(chartRight, 30, 219, H - 60);

  /* ----- weekly bars ----- */
  var soldOutWeek = -1;
  if (!noWeeks) {
    for (var w = 1; w <= sim.currentWeek; w++) {
      var barX = (w - 1) * (barUnit * 2) + barUnit + 30;

      var n4 = cy - div(sim.economySoldOnWeek[w] * halfRange, sim.seats);
      if (soldOutWeek === -1 &&
          sim.firstClassSoldOnWeek[w] - sim.firstClassRequestsOnWeek[w] < 0) {
        soldOutWeek = w;
      }

      /* economy: empty backdrop, then sold (blue) from n4 down to centre */
      ctx.globalAlpha = 1.0;
      ctx.fillStyle = EMPTY;
      ctx.fillRect(barX, n4, barUnit, halfRange);
      ctx.fillStyle = ECONOMY_SOLD;
      ctx.fillRect(barX, n4, barUnit, cy - n4);
      ctx.strokeStyle = BLACK;
      ctx.lineWidth = 1;
      ctx.strokeRect(barX, n4, barUnit, cy - n4);

      /* economy denied (yellow) stacked above the sold bar */
      var n8 = div((sim.economyRequestsOnWeek[w] - sim.economySoldOnWeek[w]) * halfRange, sim.seats);
      if (n4 - n8 < 30) n8 = n4 - 30;
      ctx.fillStyle = ECONOMY_DENIED;
      ctx.fillRect(barX, n4 - n8, barUnit, n8);
      ctx.strokeStyle = BLACK;
      ctx.strokeRect(barX, n4 - n8, barUnit, n8);
      if (n8 === n4 - 30) {
        var gA = ctx.createLinearGradient(0, 30, 0, 50);
        gA.addColorStop(0, ECONOMY_DENIED_DARK);
        gA.addColorStop(1, ECONOMY_DENIED);
        ctx.fillStyle = gA;
        ctx.fillRect(barX + 1, 29, barUnit - 1, 21);
      }

      /* business sold (green) from centre down to n3 */
      var n3 = cy + div(sim.firstClassSoldOnWeek[w] * halfRange, sim.seats);
      ctx.fillStyle = FIRST_CLASS_SOLD;
      ctx.fillRect(barX, cy, barUnit, n3 - cy);
      ctx.strokeStyle = BLACK;
      ctx.strokeRect(barX, cy, barUnit, n3 - cy);

      /* business denied (red) stacked below the sold bar */
      var n2 = div((sim.firstClassRequestsOnWeek[w] - sim.firstClassSoldOnWeek[w]) * halfRange, sim.seats);
      if (n3 + n2 > H - 30) n2 = H - 30 - n3;
      ctx.fillStyle = FIRST_CLASS_DENIED;
      ctx.fillRect(barX, n3, barUnit, n2);
      ctx.strokeStyle = BLACK;
      ctx.strokeRect(barX, n3, barUnit, n2);
      if (n2 === H - 30 - n3) {
        var gB = ctx.createLinearGradient(0, H - 30 - 20, 0, H - 30 + 1);
        gB.addColorStop(0, FIRST_CLASS_DENIED);
        gB.addColorStop(1, FIRST_CLASS_DENIED_DARK);
        ctx.fillStyle = gB;
        ctx.fillRect(barX + 1, H - 30 - 20, barUnit - 1, 21);
      }

      /* 2px outline around the whole economy column */
      ctx.lineWidth = 2;
      ctx.strokeStyle = BLACK;
      ctx.strokeRect(barX, n4, barUnit, halfRange - 1);
      ctx.lineWidth = 1;
    }
  }
  if (noWeeks) soldOutWeek = -1;

  /* ----- "next week to sell" highlight column ----- */
  var hw = noWeeks ? 0 : sim.currentWeek;
  if (hw !== sim.weeksToSell) {
    var hx = hw * (barUnit * 2) + 30 + barUnit;
    ctx.globalAlpha = 0.1;
    ctx.lineWidth = 1;
    ctx.strokeStyle = BLACK;
    ctx.strokeRect(hx - 1, 29, barUnit, H - 60);
    ctx.strokeRect(hx - 1, 31, barUnit, H - 60);
    ctx.strokeRect(hx + 1, 29, barUnit, H - 60);
    ctx.strokeRect(hx + 1, 31, barUnit, H - 60);
    ctx.globalAlpha = 1.0;
    ctx.strokeStyle = WHITE;
    ctx.strokeRect(hx, 30, barUnit, H - 60);

    var ord = '' + (hw + 1);
    ord = (hw + 1 === 1) ? ord + 'st'
        : (hw + 1 === 2) ? ord + 'nd'
        : (hw + 1 === 3) ? ord + 'rd'
        : ord + 'th';
    ctx.font = 'bold 10px Tahoma';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    var ordX = hx + div(barUnit, 2);
    var ordY = H - 15 - 10;
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = WHITE;
    ctx.fillText(ord, ordX + 1, ordY + 1);
    ctx.fillText(ord, ordX + 1, ordY - 1);
    ctx.fillText(ord, ordX - 1, ordY + 1);
    ctx.fillText(ord, ordX - 1, ordY - 1);
    ctx.globalAlpha = 1.0;
    ctx.fillStyle = BLACK;
    ctx.fillText(ord, ordX, ordY);
  }

  /* =========================================================================
   * d(): status / legend panel on the right
   * ========================================================================= */
  _wsDrawStatusPanel(ctx, W, H, sim, flightsLoaded, noWeeks, soldOutWeek, {
    ECONOMY_SOLD: ECONOMY_SOLD, ECONOMY_DENIED: ECONOMY_DENIED,
    FIRST_CLASS_SOLD: FIRST_CLASS_SOLD, FIRST_CLASS_DENIED: FIRST_CLASS_DENIED,
    EMPTY: EMPTY, GRAY: GRAY, BLACK: BLACK, WHITE: WHITE, RED: RED, DOLLARS: DOLLARS
  });

  /* =========================================================================
   * protected-seats line (drawn after the status panel), alpha 0.4
   * ========================================================================= */
  ctx.globalAlpha = 0.4;
  ctx.strokeStyle = PROTECTED;
  ctx.fillStyle = PROTECTED;
  if (sim.challenge === 2) {
    var px = -1, py = -1;
    for (var pw = 1; pw <= sim.weeksToSell; pw++) {
      var prot = (pw > sim.currentWeek) ? sim.protectedSeatsPerWeek[pw - 1] : sim.protectedSeatsOnWeek[pw];
      var pcx = (pw - 1) * (barUnit * 2) + 30 + barUnit + div(barUnit, 2);
      var pyy = cy - div((sim.seats - prot) * halfRange, sim.seats);
      if (px === -1) px = pcx - barUnit - div(barUnit, 2);
      if (py === -1) py = pyy;
      ctx.lineWidth = (pw <= sim.currentWeek && !noWeeks && !uwc) ? 5.5 : 1;
      ctx.strokeStyle = PROTECTED;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(pcx, pyy);
      ctx.stroke();
      ctx.lineWidth = 1;
      ctx.fillRect(pcx - 3, pyy - 3, 6, 6);
      ctx.strokeRect(pcx - 3, pyy - 3, 6, 6);
      px = pcx;
      py = pyy;
    }
    ctx.lineWidth = (sim.currentWeek >= sim.weeksToSell && !noWeeks && !uwc) ? 5.5 : 1;
    ctx.strokeStyle = PROTECTED;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + barUnit + div(barUnit, 2), py);
    ctx.stroke();
  } else {
    ctx.lineWidth = (noWeeks || uwc) ? 1 : 5.5;
    var fy = cy - div((sim.seats - sim.protectedSeats) * halfRange, sim.seats);
    ctx.beginPath();
    ctx.moveTo(30, fy);
    ctx.lineTo(30 + W - 60 - 220 - 10, fy);
    ctx.stroke();
  }
  ctx.globalAlpha = 1.0;
  ctx.lineWidth = 1;

  /* outer frame */
  ctx.strokeStyle = GRAY;
  ctx.strokeRect(0, 0, W - 1, H - 1);

  /* =========================================================================
   * c(): title
   * ========================================================================= */
  ctx.globalAlpha = 1.0;
  ctx.fillStyle = BLACK;
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('Weekly demand and sales overview', 140, _wsFontHeight(12));

  ctx.restore();
}

function _wsDrawStatusPanel(ctx, W, H, sim, flightsLoaded, noWeeks, soldOutWeek, C) {
  var div = _wsDiv;

  var base = W - 30 - 220;   /* n2 */
  var es = 0, fs = 0, er = 0, fr = 0;
  if (!noWeeks) {
    es = sim.economySold;
    fs = sim.firstClassSold;
    er = sim.economyRequests;
    fr = sim.firstClassRequests;
  }

  var n7 = base + 60 + 3;        /* economy-sold swatch x   */
  var n8 = n7 + 44 + 6;          /* economy-denied swatch x */
  var n9 = n7;                   /* business-sold swatch x  */
  var n10 = n8;                  /* business-denied swatch x*/
  var n11 = base + 110 - 22;     /* empty-seats swatch x    */

  /* swatches */
  ctx.globalAlpha = 1.0;
  ctx.fillStyle = C.ECONOMY_SOLD;     ctx.fillRect(n7, 215, 44, 34);
  ctx.fillStyle = C.ECONOMY_DENIED;   ctx.fillRect(n8, 215, 44, 34);
  ctx.fillStyle = C.FIRST_CLASS_SOLD; ctx.fillRect(n9, 255, 44, 34);
  ctx.fillStyle = C.FIRST_CLASS_DENIED; ctx.fillRect(n10, 255, 44, 34);
  ctx.fillStyle = C.EMPTY;            ctx.fillRect(n11, 328, 44, 34);
  ctx.strokeStyle = C.BLACK;
  ctx.lineWidth = 1;
  ctx.strokeRect(n7, 215, 44, 34);
  ctx.strokeRect(n8, 215, 44, 34);
  ctx.strokeRect(n9, 255, 44, 34);
  ctx.strokeRect(n10, 255, 44, 34);
  ctx.strokeRect(n11, 328, 44, 34);

  /* swatch labels (Arial bold 11) */
  var n12 = n7 + 22;
  var n13 = n8 + 22;
  var nLeft = base + 30;         /* "Leisure" / "Business" label x */
  var n15 = n11 + 22;
  _wsCenteredText(ctx, 'Sold', n12 + 2, 203, 'bold 11px Arial', 11, C.BLACK, null, 1.0, false);
  _wsCenteredText(ctx, 'Denied', n13 + 2, 203, 'bold 11px Arial', 11, C.BLACK, null, 1.0, false);
  _wsCenteredText(ctx, 'Leisure', nLeft + 2, 232, 'bold 11px Arial', 11, C.BLACK, null, 1.0, false);
  _wsCenteredText(ctx, 'Business', nLeft + 2, 272, 'bold 11px Arial', 11, C.BLACK, null, 1.0, false);
  _wsCenteredText(ctx, 'Empty seats', n15 + 2, 316, 'bold 11px Arial', 11, C.BLACK, null, 1.0, false);

  /* swatch counts (Tahoma bold 20, outlined) */
  _wsCenteredText(ctx, '' + es, n7 + 22, 229, 'bold 20px Tahoma', 20, C.BLACK, C.WHITE, 1.0, true);
  _wsCenteredText(ctx, '' + (er - es), n8 + 22, 229, 'bold 20px Tahoma', 20, C.BLACK, C.WHITE, 1.0, true);
  _wsCenteredText(ctx, '' + fs, n9 + 22, 269, 'bold 20px Tahoma', 20, C.BLACK, C.WHITE, 1.0, true);
  _wsCenteredText(ctx, '' + (fr - fs), n10 + 22, 269, 'bold 20px Tahoma', 20, C.BLACK, C.WHITE, 1.0, true);
  _wsCenteredText(ctx, '' + (sim.seats - es - fs), n11 + 22, 342, 'bold 20px Tahoma', 20, C.BLACK, C.WHITE, 1.0, true);

  /* flight number heading */
  var flightFont = 'bold 20px Tahoma';
  var flightSize = 20;
  var n16 = flightsLoaded;
  if (sim.currentWeek === sim.weeksToSell && !noWeeks) n16--;
  var flightStr = (n16 === 0) ? 'First flight'
                : (n16 === 1) ? 'Second flight'
                : (n16 === 2) ? 'Third flight'
                : 'Flight no.' + (n16 + 1);
  if (sim.challenge === 2 && flightsLoaded === sim.flightsForDynamicPoisson) {
    flightFont = 'bold 16px Tahoma';
    flightSize = 16;
    flightStr = 'All ' + sim.flightsForDynamicPoisson + ' flights are sold';
  }
  _wsCenteredText(ctx, flightStr, base + 110, 47, flightFont, flightSize, C.BLACK, null, 1.0, false);

  /* week sub-heading (Tahoma bold 20, grey) */
  var weekStr = noWeeks ? '' : 'Week ' + sim.currentWeek;
  if (!(sim.challenge === 2 && flightsLoaded === sim.flightsForDynamicPoisson)) {
    _wsCenteredText(ctx, weekStr, base + 110, 72, 'bold 20px Tahoma', 20, C.GRAY, null, 1.0, false);
  }

  /* pie clock */
  if (!(sim.currentWeek <= 0 || noWeeks ||
        (sim.challenge === 2 && flightsLoaded === sim.flightsForDynamicPoisson))) {
    var n17 = div(-(sim.currentWeek * 360), sim.weeksToSell);
    var n18 = base + 110;
    var pieAlpha = (sim.currentWeek === sim.weeksToSell) ? 0.2 : 1.0;
    var grad = ctx.createLinearGradient(n18, 415, n18 + 50, 465);
    grad.addColorStop(0, C.GRAY);
    grad.addColorStop(1, C.BLACK);

    var startRad = -Math.PI / 2;                         /* Java 90 deg (top) */
    var endRad = (-90 - n17) * Math.PI / 180;            /* clockwise sweep   */

    ctx.globalAlpha = pieAlpha;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(n18, 415);
    ctx.arc(n18, 415, 25, startRad, endRad, false);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.strokeStyle = C.GRAY;
    ctx.beginPath();
    ctx.arc(n18, 415, 25, startRad, endRad, false);
    ctx.stroke();

    if (sim.currentWeek !== sim.weeksToSell) {
      ctx.beginPath();
      ctx.moveTo(n18, 390);
      ctx.lineTo(n18, 415);
      var d2 = Math.PI * 2 * ((-90 - n17) / 360.0);
      var n19 = Math.trunc(25 * Math.cos(d2));
      var n20 = Math.trunc(25 * Math.sin(d2));
      ctx.moveTo(n18, 415);
      ctx.lineTo(n18 + n19, 415 + n20);
      ctx.stroke();
    }
    ctx.globalAlpha = 1.0;
  }

  /* rounded revenue box */
  ctx.globalAlpha = 1.0;
  ctx.strokeStyle = C.GRAY;
  ctx.lineWidth = 1.5;
  _wsRoundRect(ctx, base + 4, 111, 212, 64, 30);
  ctx.stroke();

  /* revenue / forgone / sold-out text (Arial bold 14) */
  _wsCenteredText(ctx, 'Revenue: ' + _wsFmtThousands(sim.revenue),
    base + 110, H - 30 - 60 - 315, 'bold 14px Arial', 14, C.BLACK, C.WHITE, 1.0, false);
  if (sim.currentWeek === sim.weeksToSell && !noWeeks) {
    _wsCenteredText(ctx, 'Forgone Revenue: ' + _wsFmtThousands(sim.loss),
      base + 110, H - 30 - 40 - 315, 'bold 14px Arial', 14, C.BLACK, C.WHITE, 1.0, false);
  }
  if (soldOutWeek !== -1) {
    _wsCenteredText(ctx, 'Sold out on week ' + soldOutWeek,
      base + 110, H - 30 - 20 - 315, 'bold 14px Arial', 14, C.BLACK, C.WHITE, 1.0, false);
  }

  /* revenue / forgone progress bar (only at end of flight) */
  if (sim.currentWeek === sim.weeksToSell && !noWeeks) {
    var denom = sim.revenue + sim.loss;
    var n21 = denom > 0 ? div(200 * sim.revenue, denom) : 0;
    var barY = H - 30 - 103 + 70;
    ctx.globalAlpha = 1.0;
    ctx.fillStyle = C.DOLLARS;   /* placeholder for dollars.jpg TexturePaint */
    ctx.fillRect(base + 10, barY, 200, 20);
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = C.RED;
    ctx.fillRect(base + 10 + n21, barY, 200 - n21, 20);
    ctx.globalAlpha = 1.0;
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = C.BLACK;
    ctx.strokeRect(base + 10 + n21, barY, 200 - n21, 20);
    ctx.strokeRect(base + 10, barY, 200, 20);
  }
  ctx.globalAlpha = 1.0;
  ctx.lineWidth = 1;
}

function _wsRoundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/*
 * Derived from WeeklyStatusGraph.shake_protected_seats: maps a mouse (x,y) to
 * the per-week protected-seats drag target. Returns { week, protected } where
 * `week` is the 1-based week column under the cursor and `protected` is the
 * seat count implied by the cursor height. Returns null when the point is
 * outside the chart drawing area.
 */
function weeklyStatusProtectedFromMouse(x, y, sim, W, H) {
  var div = _wsDiv;
  var cy = Math.floor(H / 2);
  var chartRight = W - 30 - 220;

  /* outside the chart (left/vertical axis at x=30, right edge at chartRight,
   * economy band between the top axis y=50 and the centre line y=cy) */
  if (x < 30 || x > chartRight || y < 50 || y > cy) return null;

  var n4 = div(W - 60 - 220, sim.weeksToSell * 2 + 1);

  var ny = y;
  if (ny < 50) ny = 50;
  if (ny > cy) ny = cy;
  var nx = x;
  if (nx < 0) nx = 0;
  if (nx > chartRight) nx = chartRight;
  nx -= 30;
  ny -= 50;
  var prot = div(ny * sim.seats, cy - 30 - 20);

  var n5 = -5;
  while (n5 < sim.weeksToSell - 1) {
    if (nx >= div(n4 * (n5 * 4 + 1), 2) && nx < div(n4 * ((n5 + 1) * 4 + 1), 2)) break;
    n5++;
  }
  n5 = n5 + 1; /* ++n5 -> this.g (week number) */

  return { week: n5, protected: prot };
}
