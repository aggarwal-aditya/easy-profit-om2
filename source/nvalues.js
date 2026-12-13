'use strict';

/*
 * Faithful port of INSEAD "Easy Profit v1.1" NValuesPanel (ProGuard-obfuscated Java).
 *
 * Renders at scale 1, no translation, directly onto the passed 2D context in
 * logical pixels. Coordinates, colors, fonts and labels mirror the Java exactly.
 *
 * Java field disambiguation (duplicate obfuscated names):
 *   this.a (int)          -> panel width  (W)
 *   this.b (int)          -> panel height (H)
 *   static Color a        -> Color.white  (single-series main line in plot())
 *   static Color b        -> Color.black  (drop-shadow lines)
 *   static int   c        -> 2            (shadow pixel offset)
 *   static Color c        -> Color.gray   (grid/axis/tick/label color)  == rgb(128,128,128)
 *
 * Fonts: new Font("Arial",style,size) -> `${style==1?'bold ':''}${size}px Arial`.
 *        FontMetrics height ~ Math.round(size*1.15).  Only the title uses getHeight().
 */

/* Java FontMetrics.stringWidth is an int; mimic with a rounded measureText. */
function _tw(ctx, s) { return Math.round(ctx.measureText('' + s).width); }
/* Java FontMetrics.getHeight() ~ round(size*1.15). */
function _fh(size) { return Math.round(size * 1.15); }

var _GRAY = 'rgb(128,128,128)';   // java.awt.Color.gray  (static Color c)
var _BLACK = 'rgb(0,0,0)';        // java.awt.Color.black (static Color b)
var _SHADOW = 2;                  // static int c

/*
 * twin_plot(double[] eco, Color ecoColor, double[] bus, Color busColor, int weeks)
 * Demand-profile plot: two weekly series as per-segment round-capped lines over a
 * dashed grid, each with a 1px/offset(2,2) black drop-shadow, a right-aligned Y axis
 * (0, d3/3, 2d3/3, d3 -> 2 decimals) and week-number ticks (1..weeks) along the bottom.
 */
function drawNValues(ctx, W, H, ecoParams, ecoColor, busParams, busColor, weeks, PREFS) {
  PREFS = PREFS || {};
  if (W === 0 || H === 0) return;            // Java: if (this.a == 0 || this.b == 0) return;

  var n = weeks;
  var trunc = Math.trunc;                    // Java (int) cast truncates toward zero

  ctx.save();

  // --- Background gradient (white -> rgb(156,156,156), i.e. new Color(0xDFDFDF).darker())
  //     Decompiled source literally shows new Color(0xDFDFDF) without .darker(); the
  //     task specifies the darker end color rgb(156,156,156), which is used here.
  if (PREFS.white_background) {
    ctx.fillStyle = 'rgb(255,255,255)';
  } else {
    var grad = ctx.createLinearGradient(0, 0, 0, H);   // GradientPaint(0,0,...,0,this.b,...)
    grad.addColorStop(0, 'rgb(255,255,255)');
    grad.addColorStop(1, 'rgb(156,156,156)');
    ctx.fillStyle = grad;
  }
  ctx.fillRect(0, 0, W, H);                   // fillRect(0,0,this.a,this.b)

  // --- Border: Color.gray, drawRect(0,0,this.a-1,this.b-1)
  ctx.setLineDash([]);
  ctx.lineWidth = 1;
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'miter';
  ctx.strokeStyle = _GRAY;
  ctx.strokeRect(0, 0, W - 1, H - 1);

  // --- Axis font: new Font("Arial",0,8)
  var axisFont = '8px Arial';
  ctx.font = axisFont;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';           // Java drawString y == baseline

  var d2 = W / n;                            // double d2 = (double)this.a / (double)n
  var n4 = W - 40;                           // int n4 = this.a - 40
  var n5 = H - 40;                           // int n5 = this.b - 40

  // --- Max value over BOTH series (Y scale)
  var d3 = -2147483648.0;                     // double d3 = -2.147483648E9
  for (var i = 0; i < n; i++) {
    if (d3 < ecoParams[i]) d3 = ecoParams[i];
    if (d3 < busParams[i]) d3 = busParams[i];
  }

  // Shared geometry
  function xAt(idx) {                         // (int)(idx*(n4-d2)/n + 20 + d2)
    return trunc(idx * (n4 - d2) / n + 20 + d2);
  }
  function yAt(v) {                           // n5 - (int)(v*n5/d3) + 20
    return n5 - trunc(v * n5 / d3) + 20;
  }

  // Draw a series as individual round-capped segments (BasicStroke(3.0f, CAP_ROUND, JOIN_BEVEL)).
  // Each drawLine is its own path so overlapping round caps form the per-week markers.
  function series(data, color, dx, dy) {
    ctx.setLineDash([]);
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';                    // cap == 1 (CAP_ROUND)
    ctx.lineJoin = 'bevel';                   // join == 2 (JOIN_BEVEL)
    var px = -1, py = -1;
    for (var k = 0; k < n; k++) {
      var x = xAt(k);
      var y = yAt(data[k]);
      if (py !== -1) {                        // Java: if (n8 != -1)
        ctx.beginPath();
        ctx.moveTo(px + dx, py + dy);
        ctx.lineTo(x + dx, y + dy);
        ctx.stroke();
      }
      px = x; py = y;
    }
  }

  // --- Drop shadows (black, offset +2,+2): eco first, then bus
  series(ecoParams, _BLACK, _SHADOW, _SHADOW);
  series(busParams, _BLACK, _SHADOW, _SHADOW);

  // --- Horizontal gridlines + right-aligned Y labels (dashed, gray)
  ctx.setLineDash([2, 2]);                     // BasicStroke(1, CAP_BUTT, JOIN_MITER, 10, {2}, 0)
  ctx.lineWidth = 1;
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'miter';
  ctx.strokeStyle = _GRAY;
  ctx.fillStyle = _GRAY;
  ctx.font = axisFont;
  var step = d3 / 3.0;
  for (var d4 = 0.0; d4 <= d3; d4 += step) {
    var gy = n5 - trunc(d4 * n5 / d3) + 20;
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(W, gy);                         // drawLine(0, n2, this.a, n2)
    ctx.stroke();
    var lbl = d4.toFixed(2);                   // a.format_float_2aftercomma((float)d4)
    var lw = _tw(ctx, lbl);
    ctx.fillText(lbl, 20 - lw - 4, gy - 1);    // drawString(s, 20 - stringWidth - 4, n2 - 1)
    if (step <= 0) break;                      // guard: d3<=0 would otherwise never advance
  }

  // --- Week ticks: vertical dashed gridline, small down-triangle, centered week number
  ctx.fillStyle = _GRAY;
  for (var w = 0; w < n; w++) {
    var x = xAt(w);
    var x10 = trunc(w * (n4 - d2) / n + 20 + d2);  // identical expression -> bw == 0
    var bw = x - x10;                              // n11 (always 0 in the original)
    var half = trunc(bw / 2);

    // vertical dashed gridline (dashed stroke), full plot height 20 .. n5+20
    ctx.setLineDash([2, 2]);
    ctx.lineWidth = 1;
    ctx.lineCap = 'butt';
    ctx.lineJoin = 'miter';
    ctx.strokeStyle = _GRAY;
    ctx.beginPath();
    ctx.moveTo(x + half, 20);
    ctx.lineTo(x + half, n5 + 20);
    ctx.stroke();

    // down-pointing triangle tick just below the axis (solid stroke)
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(x + 1, n5 + 20 + 2);
    ctx.lineTo(x + half, n5 + 20 + 4 + 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + half, n5 + 20 + 4 + 2);
    ctx.lineTo(x + bw - 1, n5 + 20 + 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + 1, n5 + 20 + 2);
    ctx.lineTo(x + bw - 1, n5 + 20 + 2);
    ctx.stroke();

    // week number (1..weeks), centered on the tick
    var wl = '' + (w + 1);
    var wlw = _tw(ctx, wl);
    ctx.fillText(wl, x - trunc(wlw / 2) + half, n5 + 20 + 18);
  }

  // --- Main series, drawn over the grid, in their colors (no shadow offset)
  series(ecoParams, ecoColor, 0, 0);
  series(busParams, busColor, 0, 0);

  // --- Title: new Font("Arial",1,10), black, centered, baseline at getHeight()
  var titleFont = 'bold 10px Arial';
  ctx.font = titleFont;
  ctx.fillStyle = _BLACK;
  ctx.setLineDash([]);
  var title = 'Customer Demand Rate';
  var tW = _tw(ctx, title);
  ctx.fillText(title, trunc(W / 2) - trunc(tW / 2), _fh(10));

  ctx.restore();
}

/*
 * empty_graph(): idle state. Solid rgb(220,220,220) fill with a 1px gray border.
 * (Java empty_graph ignores any preference; kept faithful.)
 */
function drawNValuesEmpty(ctx, W, H, PREFS) {
  if (W === 0 || H === 0) return;            // Java: if (this.a == 0 || this.b == 0) return;
  ctx.save();
  ctx.fillStyle = 'rgb(220,220,220)';        // new Color(220,220,220)
  ctx.fillRect(0, 0, W, H);
  ctx.setLineDash([]);
  ctx.lineWidth = 1;
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'miter';
  ctx.strokeStyle = _GRAY;                   // Color.gray
  ctx.strokeRect(0, 0, W - 1, H - 1);        // drawRect(0,0,this.a-1,this.b-1)
  ctx.restore();
}

/*
 * plot(int n, double[] data): single-series mode (plot_list -> plot, n == data.length).
 * Background gradient rgb(170,204,255) -> white (new Color(0xAACCFF) top, white bottom),
 * black border, black drop-shadow, gray dashed grid with raw-number Y labels, white main
 * line (static Color a). BasicStroke(4.0f, CAP_ROUND, JOIN_BEVEL) for the data lines.
 * No title. (Included because the task asked for it; not part of the Parameters-tab contract.)
 */
function drawNValuesSingle(ctx, W, H, data) {
  if (W === 0 || H === 0) return;
  var n = data.length;
  var trunc = Math.trunc;

  ctx.save();

  // Background: GradientPaint(0,0, new Color(0xAACCFF), 0, this.b, Color.white)
  var grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, 'rgb(170,204,255)');
  grad.addColorStop(1, 'rgb(255,255,255)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Border: black
  ctx.setLineDash([]);
  ctx.lineWidth = 1;
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'miter';
  ctx.strokeStyle = _BLACK;
  ctx.strokeRect(0, 0, W - 1, H - 1);

  var axisFont = '8px Arial';
  ctx.font = axisFont;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  var d2 = W / n;
  var n4 = W - 40;
  var n5 = H - 40;

  var d3 = -2147483648.0;
  for (var i = 0; i < n; i++) if (d3 < data[i]) d3 = data[i];

  function xAt(idx) { return trunc(idx * (n4 - d2) / n + 20 + d2); }
  function yAt(v) { return n5 - trunc(v * n5 / d3) + 20; }

  function series(color, dx, dy) {
    ctx.setLineDash([]);
    ctx.strokeStyle = color;
    ctx.lineWidth = 4;                        // BasicStroke(4.0f, CAP_ROUND, JOIN_BEVEL)
    ctx.lineCap = 'round';
    ctx.lineJoin = 'bevel';
    var px = -1, py = -1;
    for (var k = 0; k < n; k++) {
      var x = xAt(k), y = yAt(data[k]);
      if (py !== -1) {
        ctx.beginPath();
        ctx.moveTo(px + dx, py + dy);
        ctx.lineTo(x + dx, y + dy);
        ctx.stroke();
      }
      px = x; py = y;
    }
  }

  // Drop shadow (black, +2,+2)
  series(_BLACK, _SHADOW, _SHADOW);

  // Horizontal gridlines + raw Y labels (dashed, gray)
  ctx.setLineDash([2, 2]);
  ctx.lineWidth = 1;
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'miter';
  ctx.strokeStyle = _GRAY;
  ctx.fillStyle = _GRAY;
  ctx.font = axisFont;
  var step = d3 / 3.0;
  for (var d4 = 0.0; d4 <= d3; d4 += step) {
    var gy = n5 - trunc(d4 * n5 / d3) + 20;
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(W, gy);
    ctx.stroke();
    var lbl = '' + d4;                        // plot() uses raw ("" + d4), not 2 decimals
    ctx.fillText(lbl, 20 - _tw(ctx, lbl) - 4, gy - 1);
    if (step <= 0) break;
  }

  // Week ticks
  ctx.fillStyle = _GRAY;
  for (var w = 0; w < n; w++) {
    var x = xAt(w);
    var bw = x - trunc(w * (n4 - d2) / n + 20 + d2);  // 0
    var half = trunc(bw / 2);

    ctx.setLineDash([2, 2]);
    ctx.lineWidth = 1;
    ctx.lineCap = 'butt';
    ctx.lineJoin = 'miter';
    ctx.strokeStyle = _GRAY;
    ctx.beginPath();
    ctx.moveTo(x + half, 20);
    ctx.lineTo(x + half, n5 + 20);
    ctx.stroke();

    ctx.setLineDash([]);
    ctx.beginPath(); ctx.moveTo(x + 1, n5 + 20 + 2); ctx.lineTo(x + half, n5 + 20 + 4 + 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + half, n5 + 20 + 4 + 2); ctx.lineTo(x + bw - 1, n5 + 20 + 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + 1, n5 + 20 + 2); ctx.lineTo(x + bw - 1, n5 + 20 + 2); ctx.stroke();

    var wl = '' + (w + 1);
    ctx.fillText(wl, x - trunc(_tw(ctx, wl) / 2) + half, n5 + 20 + 18);
  }

  // Main line: static Color a == Color.white
  series('rgb(255,255,255)', 0, 0);

  ctx.restore();
}
