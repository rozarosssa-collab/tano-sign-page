/* Кодек підпису v1 для Telegram.WebApp.sendData.
 * Рядок: "S1.<nonce>.<k16>.<cv>.<b64url(binary)>", увесь рядок <= LIMIT байт (ASCII).
 * binary: [ver=1][flags: bit0 = без тиску][W][H][q][tq][nStrokes]  (varint)
 *   штрих: [тип 0 pen / 1 touch / 2 mouse | hasP<<2][nPts]
 *     точка 0: dt від кінця попереднього штриха (/tq), x, y (zigzag, крок q/10 px)
 *     точки 1..: dx, dy (zigzag), dt (/tq); тиск 1 байт 0..255, якщо hasP
 * Спрощення RDP по (x,y) з eps px; точки, що лишились, зберігають свій справжній час.
 * Даних акта тут нема: лише штрихи, розмір поля, nonce від бота, код пакета, версія згоди.
 */
(function (root) {
  'use strict';
  var LIMIT = 4040;                        // sendData = 4096 Б мінус запас на службове
  var LADDER = [                           // від найточнішого до найгрубшого
    { eps: 0.35, q: 5,  tq: 1 },  { eps: 0.6, q: 5,  tq: 2 },  { eps: 0.9, q: 10, tq: 4 },
    { eps: 1.4,  q: 10, tq: 8 },  { eps: 2.0, q: 15, tq: 16 }, { eps: 3.0, q: 20, tq: 32 },
    { eps: 4.5,  q: 20, tq: 64, noP: 1 }, { eps: 6.0, q: 30, tq: 128, noP: 1 } ];
  var TY = { pen: 0, touch: 1, mouse: 2 };

  function rdp(pts, eps) {
    var n = pts.length;
    if (n < 3) return pts.slice();
    var keep = new Uint8Array(n); keep[0] = keep[n - 1] = 1;
    var st = [[0, n - 1]];
    while (st.length) {
      var ab = st.pop(), a = ab[0], b = ab[1];
      var ax = pts[a][0], ay = pts[a][1], bx = pts[b][0], by = pts[b][1];
      var dx = bx - ax, dy = by - ay, L = Math.sqrt(dx * dx + dy * dy);
      var md = -1, mi = -1;
      for (var i = a + 1; i < b; i++) {
        var d = L < 1e-6 ? Math.sqrt((pts[i][0] - ax) * (pts[i][0] - ax) + (pts[i][1] - ay) * (pts[i][1] - ay))
                         : Math.abs(dy * pts[i][0] - dx * pts[i][1] + bx * ay - by * ax) / L;
        if (d > md) { md = d; mi = i; }
      }
      if (md > eps) { keep[mi] = 1; st.push([a, mi], [mi, b]); }
    }
    var out = [];
    for (var j = 0; j < n; j++) if (keep[j]) out.push(pts[j]);
    return out;
  }

  function Wr() {
    var a = [];
    return {
      u: function (v) { v = Math.max(0, Math.round(v)); while (v >= 128) { a.push((v & 127) | 128); v = Math.floor(v / 128); } a.push(v); },
      z: function (v) { v = Math.round(v); this.u(v >= 0 ? v * 2 : -v * 2 - 1); },
      b: function (v) { a.push(v & 255); },
      bytes: function () { return Uint8Array.from(a); }
    };
  }

  // strokes: [{t:'pen'|'touch'|'mouse', p:[[x,y,ms,pr?],...]}] у логічних px поля w*h, ms від першого торкання
  function encodeOnce(strokes, w, h, o) {
    var q = o.q, tq = o.tq, wr = Wr(), kept = 0;
    wr.b(1); wr.b(o.noP ? 1 : 0); wr.u(w); wr.u(h); wr.u(q); wr.u(tq); wr.u(strokes.length);
    var lastT = 0;
    strokes.forEach(function (s) {
      var p = rdp(s.p, o.eps);
      var hasP = !o.noP && s.t === 'pen' && p.some(function (r) { return r.length > 3 && r[3] != null; });
      wr.b((TY[s.t] !== undefined ? TY[s.t] : 2) | (hasP ? 4 : 0)); wr.u(p.length); kept += p.length;
      var px = 0, py = 0, pt = lastT;
      p.forEach(function (r, i) {
        var x = Math.round(Math.min(w, Math.max(0, r[0])) * 10 / q);
        var y = Math.round(Math.min(h, Math.max(0, r[1])) * 10 / q);
        var t = Math.max(pt, Math.round(Math.min(3599000, Math.max(0, r[2])) / tq)); // час не йде назад
        if (i === 0) { wr.u(t - pt); wr.z(x); wr.z(y); }
        else { wr.z(x - px); wr.z(y - py); wr.u(t - pt); }
        if (hasP) wr.b(Math.round(Math.min(1, Math.max(0, r[3] == null ? 0.5 : r[3])) * 255));
        px = x; py = y; pt = t;
      });
      lastT = pt;
    });
    return { bytes: wr.bytes(), kept: kept };
  }

  function b64u(u8) {
    var s = '';
    for (var i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]);
    var b = typeof btoa === 'function' ? btoa(s) : Buffer.from(u8).toString('base64');
    return b.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  // head = {nonce, k16, cv}. Повертає {s, level, bytes, kept} або null (не влазить навіть на найгрубшому рівні).
  function encode(strokes, w, h, head, limit) {
    limit = limit || LIMIT;
    var pre = 'S1.' + head.nonce + '.' + head.k16 + '.' + head.cv + '.';
    for (var i = 0; i < LADDER.length; i++) {
      var e = encodeOnce(strokes, w, h, LADDER[i]);
      var s = pre + b64u(e.bytes);
      if (s.length <= limit) return { s: s, level: i, bytes: s.length, kept: e.kept };
    }
    return null;
  }

  var api = { encode: encode, encodeOnce: encodeOnce, rdp: rdp, LADDER: LADDER, LIMIT: LIMIT };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SigCodec = api;
})(this);
