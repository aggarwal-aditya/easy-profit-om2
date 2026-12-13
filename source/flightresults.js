// FlightResultsPanel -> HTML5 Canvas port ("Revenue per Flight" tab, Challenge 2).
// Faithful re-implementation of FlightResultsPanel.draw() + level_lines() + scores().
//
// Obfuscated-field decoding used here (AffineTransform is IDENTITY at rest:
// scale = 1, no translation -> drawn directly in logical pixels):
//   this.h = W (width), this.i = H (height), this.f = n (flights),
//   this.g = target (9000), dArray = per-flight revenue,
//   int this.a = plot margin/spacing = 50 (hardcoded "+50" appears literally in
//     level_lines: `drawLine(this.d+20, n, this.b+50, n)` == x goes to pw + 50 == W - m,
//     which only closes to the right edge when m == 50; matches RevenueGraphPanel's
//     spacing = 50),
//   this.b = plot width  = W - 2*m,  this.c = plot height = H - 2*m,
//   this.d = left offset = m,        this.e = top offset  = m,
//   double this.a (axis math) = vmax = max(target, max(revenue)).
//   Colors: a,b = white (bar fills), c = rgb(85,136,255) target blue,
//           d = gray (128,128,128), e = black.
//
// Font quirk reproduced faithfully: grid-value labels and flight numbers are
// MEASURED with the local `font` variable (bold 10px Arial, left unchanged after
// line 158) but DRAWN with the then-current graphics font (plain 12px Arial set at
// line 169). See mw()/gridDrawFont below.

function drawFlightResults(ctx, W, H, nFlights, revenueArray, flightsLoaded, avgRevenue, target, myChallenge, PREFS) {
  var T = Math.trunc;
  var n = nFlights;
  var g = target;
  var m = 50; // plot margin / spacing (int this.a)
  var dArray = revenueArray || [];
  var avg = avgRevenue;
  PREFS = PREFS || {};

  // Colors
  var COL_TARGET = 'rgb(85,136,255)';   // new Color(0x5588FF)
  var COL_GRAY   = 'rgb(128,128,128)';  // Color.gray / Color.GRAY
  var COL_BLACK  = 'rgb(0,0,0)';
  var COL_WHITE  = 'rgb(255,255,255)';
  var COL_GREEN_BANNER = 'rgb(0,255,0)'; // Color.GREEN (banner win)
  var COL_RED    = 'rgb(255,0,0)';       // Color.red / Color.RED
  var COL_POS    = 'rgb(0,170,0)';       // new Color(43520) == 0x00AA00

  // Helpers -----------------------------------------------------------------
  function fmtInt(x) { // format_int_thousands
    x = Math.trunc(x);
    var neg = x < 0;
    var s = Math.abs(x).toString();
    s = s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return neg ? '-' + s : s;
  }
  function fh(sizePx) { return Math.round(sizePx * 1.15); } // FontMetrics.getHeight()
  function mw(font, s) { // stringWidth measured with the given font (int)
    ctx.font = font;
    return Math.round(ctx.measureText(s).width);
  }
  function line(x1, y1, x2, y2) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }
  function roundRectPath(x, y, w, h, arcW, arcH) {
    var rx = arcW / 2, ry = arcH / 2; // Java arc diameters -> radii
    if (rx > w / 2) rx = w / 2;
    if (ry > h / 2) ry = h / 2;
    ctx.beginPath();
    ctx.moveTo(x + rx, y);
    ctx.lineTo(x + w - rx, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + ry);
    ctx.lineTo(x + w, y + h - ry);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rx, y + h);
    ctx.lineTo(x + rx, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - ry);
    ctx.lineTo(x, y + ry);
    ctx.quadraticCurveTo(x, y, x + rx, y);
    ctx.closePath();
  }

  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'miter';
  ctx.globalAlpha = 1;

  if (!(W > 0 && H > 0) || n < 1) { ctx.restore(); return; }

  // Background gradient (white -> Color(0xDFDFDF).darker() == rgb(156,156,156)),
  // or solid white when Preferences.white_background.
  if (PREFS.white_background) {
    ctx.fillStyle = COL_WHITE;
  } else {
    var grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, COL_WHITE);
    grad.addColorStop(1, 'rgb(156,156,156)');
    ctx.fillStyle = grad;
  }
  ctx.fillRect(0, 0, W, H);

  // Border
  ctx.strokeStyle = COL_BLACK;
  ctx.lineWidth = 1;
  ctx.setLineDash([]);
  ctx.strokeRect(0, 0, W - 1, H - 1);

  // ---- Banner (all flights done) or status line ----------------------------
  if (flightsLoaded === n) {
    var bStr, bCol;
    if (avg > g) { bStr = 'YOU WIN!'; bCol = COL_GREEN_BANNER; }
    else if (avg < g) { bStr = 'YOU LOOSE'; bCol = COL_RED; }
    else { bStr = 'DRAW'; bCol = COL_GRAY; } // Color.GRAY
    var bFont = 'bold 20px ARIAL';
    var bSw = mw(bFont, bStr);
    var bH = fh(20); // 23
    ctx.font = bFont;
    ctx.fillStyle = COL_BLACK;
    ctx.fillText(bStr, T(W / 2) - T(bSw / 2) + 1, bH - 7 + 1);
    ctx.fillStyle = bCol;
    ctx.fillText(bStr, T(W / 2) - T(bSw / 2), bH - 7);
  } else {
    var sFont = 'bold 12px Dialog';
    var sStr = (flightsLoaded === 0 ? 'No' : '' + flightsLoaded);
    sStr += ' flight';
    if (flightsLoaded > 1) sStr += 's';
    sStr += ' sold, ' + (n - flightsLoaded) + ' remaining';
    var sSw = mw(sFont, sStr);
    ctx.font = sFont;
    ctx.fillStyle = COL_BLACK;
    ctx.fillText(sStr, T(W / 2) - T(sSw / 2), fh(12)); // 14
  }

  // ---- Axis labels + arrows (bold 10px Arial, solid 1px) --------------------
  var axisFont = 'bold 10px Arial';
  ctx.font = axisFont;
  ctx.fillStyle = COL_BLACK;
  ctx.fillText('Revenue', 14, 13);
  var wFlight = mw(axisFont, 'Flight');
  ctx.font = axisFont;
  ctx.fillText('Flight', W - m - wFlight + 10, H - 19 - 14);

  ctx.strokeStyle = COL_BLACK;
  ctx.lineWidth = 1;
  ctx.setLineDash([]);
  line(7, 1, 7, 17);
  line(7, 1, 4, 7);
  line(7, 1, 10, 7);
  line(W - m - 18, H - 15 - 14, W - m + 17, H - 15 - 14);
  line(W - m + 17, H - 15 - 14, W - m + 17 - 6, H - 15 + 3 - 14);
  line(W - m + 17, H - 15 - 14, W - m + 17 - 6, H - 15 - 3 - 14);

  // ---- Plot geometry --------------------------------------------------------
  var pw = W - m * 2;   // this.b
  var ph = H - m * 2;   // this.c
  var left = m;         // this.d
  var top = m;          // this.e
  var d2 = pw / n;      // bar-group spacing (double)

  var vmax = g;         // double this.a
  for (var k = 0; k < n; k++) {
    if (k >= dArray.length) break;
    if (vmax < dArray[k]) vmax = dArray[k];
  }

  // Fonts for value/number labels: MEASURE with bold 10px Arial, DRAW with 12px Arial.
  var measureFont = 'bold 10px Arial';
  var gridDrawFont = '12px Arial';

  // ---- Horizontal grid lines + value labels (dashed gray) -------------------
  var d3 = 0.0;
  while (d3 <= vmax) {
    var gy = ph - T(d3 * ph / vmax) + top;
    ctx.strokeStyle = COL_GRAY;
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 2]);
    line(0, gy, W - m, gy);
    var gStr = fmtInt(T(d3));
    var gSw = mw(measureFont, gStr);
    ctx.font = gridDrawFont;
    ctx.fillStyle = COL_BLACK;
    ctx.fillText(gStr, m - gSw - 4, gy - 1);
    d3 += vmax / 5.0;
  }

  // ---- Vertical flight separators, base ticks, flight numbers ---------------
  for (var i = 0; i < n; i++) {
    var sx = T(i * (pw - d2) / n + left + d2);
    ctx.strokeStyle = COL_GRAY;
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 2]);
    line(sx, top, sx, ph + top);

    ctx.strokeStyle = COL_BLACK;
    ctx.setLineDash([]);
    line(sx + 1, ph + m + 2, sx, ph + m + 4 + 2);
    line(sx, ph + m + 4 + 2, sx - 1, ph + m + 2);
    line(sx + 1, ph + m + 2, sx - 1, ph + m + 2);

    var fnStr = '' + (i + 1);
    var fnSw = mw(measureFont, fnStr);
    ctx.font = gridDrawFont;
    ctx.fillStyle = COL_BLACK;
    ctx.fillText(fnStr, sx - T(fnSw / 2), ph + m + 18);
  }

  // ---- Bars (white fill, black outline) -------------------------------------
  ctx.setLineDash([]);
  ctx.lineWidth = 1;
  for (var j = 0; j < n; j++) {
    var x1 = T(j * (pw - d2) / n + left + d2 / 2.0);
    var x2 = T((j + 1) * (pw - d2) / n + left + d2 / 2.0);
    var bw = x2 - x1;
    var d4 = (j >= dArray.length) ? 0.0 : dArray[j];
    if (d4 !== 0.0) {
      var by = ph - T(d4 * ph / vmax) + top;
      var bh = ph - by + top;
      ctx.strokeStyle = COL_BLACK;
      ctx.strokeRect(x1, by, bw, bh);
      ctx.fillStyle = COL_WHITE; // both above/below target use white
      ctx.fillRect(x1 + 1, by + 1, bw - 1, bh - 1);
    }
  }

  // ---- level_lines() --------------------------------------------------------
  // Guard: this.b (empty flag) is false during a real draw, so only skip when
  // no flights are loaded.
  if (flightsLoaded !== 0) {
    var nL = ph - T((g * ph) / vmax) + top;   // target-line y
    var n2L = ph - T(avg * ph / vmax) + top;  // average-line y
    if (nL === n2L) {
      if (avg < g) nL -= 1;
      if (avg > g) nL += 1;
    }

    // dashed blue target line (width 3, dash 6), full alpha
    ctx.globalAlpha = 1;
    ctx.strokeStyle = COL_TARGET;
    ctx.lineWidth = 3;
    ctx.setLineDash([6, 6]);
    line(left + 20, nL, pw + 50, nL);

    // average level: color by sign of (avg - target)
    var d3b = avg - g;
    var lCol = COL_RED;
    if (d3b === 0.0) lCol = COL_GRAY;
    if (d3b > 0.0) lCol = COL_POS;

    // everything from here (bar, outline, bubble, bubble text) is at alpha 0.2
    ctx.setLineDash([]);
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.2;

    ctx.fillStyle = lCol;
    ctx.fillRect(left + 13, n2L - 1, pw - 3 - 15, 2);
    ctx.strokeStyle = COL_BLACK;
    ctx.strokeRect(left + 13, n2L - 1, pw - 3 - 15, 2);

    var avgBubbleFont = '10px Tahoma';
    var avgStr = 'average';
    var an3 = mw(avgBubbleFont, avgStr);
    var an4 = fh(10); // 12
    ctx.fillStyle = lCol;
    roundRectPath(14 + T(m / 2) - T((an3 + 10) / 2), 17 + n2L - an4 * 2 + 3, an3 + 10, an4, 10, 10);
    ctx.fill();
    ctx.strokeStyle = COL_BLACK;
    roundRectPath(14 + T(m / 2) - T((an3 + 10) / 2), 17 + n2L - an4 * 2 + 3, an3 + 10, an4, 10, 10);
    ctx.stroke();
    ctx.fillStyle = COL_BLACK;
    ctx.font = avgBubbleFont;
    ctx.fillText(avgStr, 15 + T(m / 2) - T(an3 / 2), 8 + n2L - T(an4 / 2) + 1);

    ctx.globalAlpha = 1;
  }

  // ---- scores() -------------------------------------------------------------
  if (flightsLoaded !== 0) {
    // White band behind the scores row (alpha 0.9)
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = COL_WHITE;
    ctx.fillRect(0, H - m + 20 + 5, W, m - 20 - 4);
    ctx.globalAlpha = 1.0;

    ctx.strokeStyle = COL_BLACK;
    ctx.lineWidth = 1;
    ctx.setLineDash([]);
    line(0, H - m + 20 + 5, W, H - m + 20 + 5);

    var scFont = 'bold 12px Tahoma';
    var scH = fh(12); // 14
    var caStr = 'Current average= ' + fmtInt(avg);
    ctx.font = scFont;
    ctx.fillStyle = COL_BLACK;
    ctx.fillText(caStr, 10, 5 + H - scH);

    if (myChallenge === 2) {
      var tgStr = 'Target= ' + fmtInt(g);
      var tgW = mw(scFont, tgStr);
      scH = fh(12); // 14
      ctx.font = scFont;
      ctx.fillStyle = COL_TARGET;
      ctx.fillText(tgStr, W - tgW - 10, 5 + H - scH);

      var scoreFont = 'bold 14px Tahoma';
      var f2 = -100 + (100 * avg) / g;
      var scCol = COL_RED;
      if (f2 === 0.0) scCol = COL_GRAY;
      if (f2 > 0.0) scCol = COL_POS;
      var scStr = 'Your score: ';
      if (f2 > 0.0) scStr += '+';
      scStr += f2.toFixed(2) + '%';
      var scW = mw(scoreFont, scStr);
      var scoreH = fh(14); // 16

      // shadow bubble (black, offset +1,+1) then colored bubble
      ctx.fillStyle = COL_BLACK;
      roundRectPath(T(W / 2) - T((scW + 10) / 2) + 1, 8 + H - scoreH * 2 + 3 + 1, scW + 10, scoreH, 10, 10);
      ctx.fill();
      ctx.fillStyle = scCol;
      roundRectPath(T(W / 2) - T((scW + 10) / 2), 8 + H - scoreH * 2 + 3, scW + 10, scoreH, 10, 10);
      ctx.fill();

      // shadow text (black) then white text
      ctx.font = scoreFont;
      ctx.fillStyle = COL_BLACK;
      ctx.fillText(scStr, T(W / 2) - T(scW / 2) + 1, 8 + H - scoreH + 1);
      ctx.fillStyle = COL_WHITE;
      ctx.fillText(scStr, T(W / 2) - T(scW / 2), 8 + H - scoreH);
    }
  }

  ctx.restore();
}
