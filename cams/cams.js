/* Сторінка без даних: перелік адрес приходить у частині URL після «#» (на сервер не передається).
   Для кожної адреси: торкнутись порту 1, потім порту 2 (роутер відкриває доступ мережі цього телефона), потім перевірити робочий порт.
   https навмисно: TLS на цих портах немає, але для роутера досить самої спроби зʼєднання. Швидка відмова = порт відповідає, тиша = закритий. */
(function () {
  'use strict';
  var $ = function (i) { return document.getElementById(i); }, D = null, O = {}, t0 = Date.now(), Q = [0, 0], RR = [], WK = !/Chrom(e|ium)\//.test(navigator.userAgent);
  var G = [300, 700, 1200], C = [1500, 2500, 3000];   /* G — пауза між портами: стук летить одразу, на відповідь чекати не треба */
  try {
    var m = /[#&?]d=([0-9a-f]+)\.(\d+)\.(\d+)\.(8|12)\.([A-Za-z0-9_-]+)/.exec(location.hash), z = +m[4], b = atob(m[5].replace(/-/g, '+').replace(/_/g, '/')), h = [], w = function (i) { return b.charCodeAt(i) * 256 + b.charCodeAt(i + 1); };
    for (var i = 0; i + z <= b.length; i += z) h.push([w(i), [2, 3, 4, 5].map(function (j) { return b.charCodeAt(i + j); }).join('.'), w(i + 6)].concat(z === 12 ? [w(i + 8), w(i + 10)] : []));
    if (h.length) D = { n: m[1], k: [+m[2], +m[3]], h: h };
    ((/[&?]o=([\d-]+)/.exec(location.hash) || [])[1] || '').split('-').forEach(function (x) { if (x) O[+x] = 1; });
  } catch (e) { D = null; }
  /* -> true: порт відповів (хоч відмовою) раніше за ms; false: мовчить */
  function touch(ip, port, ms) {
    return new Promise(function (ok) {
      var a = new AbortController(), done = false, end = function (v) { if (done) return; done = true; clearTimeout(t); ok(v); };
      var t = setTimeout(function () { end(false); try { a.abort(); } catch (e) {} }, ms);
      fetch('https://' + ip + ':' + port + '/', { mode: 'no-cors', cache: 'no-store', credentials: 'omit', signal: a.signal }).then(function () { end(true); }, function () { end(true); });
    });
  }
  /* стук каналом WebRTC (TURN по TCP), по 20 адрес на канал (браузер бере до 32): усі магазини отримують його в ту саму мить,
     а close() прибирає зʼєднання — звичайних «завислих» Chromium тримає не більш як 256 */
  function rtc(S, port) {
    try {
      var pc = new RTCPeerConnection({ iceServers: S.map(function (h) { return { urls: 'turn:' + h[1] + ':' + port + '?transport=tcp', username: 'x', credential: 'x' }; }), iceTransportPolicy: 'relay' });
      pc.createDataChannel('x'); pc.createOffer().then(function (o) { return pc.setLocalDescription(o); }).catch(function () {});
      setTimeout(function () { try { pc.close(); } catch (e) {} }, WK ? 1500 : 2500);
    } catch (e) {}
  }
  function knock(L, n) {
    var by = {}, R = !!window.RTCPeerConnection;
    L.forEach(function (h) { var p = h.length > 4 ? h[3 + n] : D.k[n]; (by[p] = by[p] || []).push(h); });
    Object.keys(by).forEach(function (p) { var S = by[p]; if (R) for (var i = 0; i < S.length; i += 20) rtc(S.slice(i, i + 20), p);
      /* звичайним способом — теж; у Chromium для довгих списків лише перші 12. Заодно видно, чи «мовчить» порт стуку, як має */
      S.slice(0, !R || WK || L.length <= 40 ? S.length : 12).forEach(function (h) { Q[1]++; touch(h[1], p, 1500).then(function (f) { if (f) Q[0]++; }); }); });
  }
  function wait(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }
  /* iPhone: 29.12 перевірено на живому — по одному магазину всі способи працюють (~0,45 с), а 126 одразу не відповідає ЖОДЕН.
     Тому хвилями: працює N магазинів водночас, кожне зʼєднання стуку живе лише до наступного кроку */
  function waves(L, tick, r) {
    var i = 0, bad = [], g = [350, 700, 1200][r], n = [30, 12, 6][r];
    function kn(h, x) { Q[1]++; return touch(h[1], h.length > 4 ? h[3 + x] : D.k[x], g).then(function (f) { if (f) Q[0]++; else return; return wait(g); }); }
    function nx() {
      if (i >= L.length) return Promise.resolve(); var h = L[i++];
      return kn(h, 0).then(function () { return kn(h, 1); }).then(function () { return touch(h[1], h[2], [2000, 3000, 4000][r]); }).then(function (x) { if (!x) bad.push(h); tick(x); return nx(); });
    }
    var w = []; for (var z = 0; z < Math.min(n, L.length); z++) w.push(nx());
    return Promise.all(w).then(function () { return bad; });
  }
  /* iPhone, v6 (29.12, LTE): кожен скасований «стук» звичайним запитом ще довго займає місце, і після ~60 магазинів нові зʼєднання стоять —
     звідси «не відповіли» цілими низками. Тому стук — лише каналом WebRTC (close() звільняє одразу), звичайними запитами — тільки перевірка */
  function ios(L, tick, r) {
    if (r === 2) return waves(L.slice(0, 40), tick, 1).then(function (bad) { return bad.concat(L.slice(40)); });
    var sz = [20, 10, 0, 10][r], g = [500, 900, 0, 1300][r], n = [30, 20, 0, 20][r], ms = [2500, 3000, 0, 4000][r], bad = [], i = 0;
    var kn = function (x) { for (var a = 0; a < L.length; a += sz) rtc(L.slice(a, a + sz), L[0].length > 4 ? L[0][3 + x] : D.k[x]); };
    if (!r) L.slice(0, 3).forEach(function (h) { Q[1]++; touch(h[1], D.k[0], 1200).then(function (f) { if (f) Q[0]++; }); });
    var nx = function () { if (i >= L.length) return Promise.resolve(); var h = L[i++]; return touch(h[1], h[2], ms).then(function (x) { if (!x) bad.push(h); tick(x); return nx(); }); };
    kn(0); return wait(g).then(function () { kn(1); return wait(g); }).then(function () { var w = []; for (var z = 0; z < Math.min(n, L.length); z++) w.push(nx()); return Promise.all(w); }).then(function () { return bad; });
  }
  /* порт 1 усім -> пауза -> порт 2 усім -> пауза -> перевірка всіх разом */
  function run(L, tick, r) {
    if (WK) return window.RTCPeerConnection ? ios(L, tick, r) : waves(L, tick, Math.min(r, 2));
    var bad = []; knock(L, 0);
    return wait(G[r]).then(function () { knock(L, 1); return wait(G[r]); }).then(function () {
      return Promise.all(L.map(function (h) { return touch(h[1], h[2], C[r]).then(function (x) { if (!x) bad.push(h); tick(x); }); }));
    }).then(function () { return bad; });
  }
  function plural(n) { return n % 10 === 1 && n % 100 !== 11 ? 'магазин' : [2, 3, 4].indexOf(n % 10) >= 0 && [12, 13, 14].indexOf(n % 100) < 0 ? 'магазини' : 'магазинів'; }
  function fin() { try { window.Telegram.WebApp.close(); } catch (e) { $('s').textContent = 'Можна закрити це вікно.'; } }
  function nos(L) { var o = {}; L.forEach(function (h) { o[h[0]] = 1; }); return Object.keys(o).map(Number); }
  function go() {
    Q = [0, 0]; $('c').textContent = ''; $('r').hidden = $('d').hidden = true; $('t').textContent = 'Відкриваю доступ…'; $('b').style.width = '0';
    var N = D.h.length, ok = 0, seen = 0, round = 0, _ = RR.length = 0, all = nos(D.h).length;
    var tick = function (r) { if (r) ok++; if (r || !round) seen++; $('b').style.width = Math.min(100, Math.round(seen / N * 100)) + '%'; if (ok) $('s').textContent = N > 1 ? 'є доступ: ' + ok + ' із ' + N : ''; };
    /* O — магазини, з якими зараз немає звʼязку і в сервера: пробуємо раз, але не чекаємо їх повторно */
    var ROUNDS = WK ? 4 : 3, step = function (L) { return run(L, tick, round).then(function (bad) {
      RR.push(L.length - bad.length);
      var again = bad.filter(function (h) { return !O[h[0]]; }), rest = bad.filter(function (h) { return O[h[0]]; });
      if (!again.length || ++round >= ROUNDS) return bad;
      return step(again).then(function (b) { return b.concat(rest); }); }); };
    step(D.h).then(function (bad) {
      /* порт стуку має мовчати. Якщо майже всі «відповіли» — це відповідає не роутер магазину, а посередник (немає мережі, VPN): «доступу» не вірити */
      if (Q[1] > 3 && Q[0] > Q[1] * .7 || (Q[1] <= 3 && Q[0] === Q[1] && Q[1])) { bad = D.h; ok = 0; }
      var B = nos(bad), off = B.filter(function (n) { return O[n]; }), err = B.filter(function (n) { return !O[n]; }), ls = function (A) { return '№' + A.slice(0, 20).join(', №') + (A.length > 20 ? '…' : ''); }, t = [];
      window.__res = { ok: ok, bad: err, off: off, ms: Date.now() - t0 };
      $('b').style.width = '100%'; $('d').hidden = false; $('d').onclick = fin;
      $('t').textContent = ok ? (err.length ? 'Доступ є не всюди' : '✅ Доступ є') : (err.length ? 'Доступ не відкрився' : 'Немає звʼязку з магазином');
      if (ok) t.push((all > 1 ? (all - B.length) + ' ' + plural(all - B.length) + '. ' : '') + 'Можна відкривати камери.');
      if (err.length) t.push(ok ? 'Не відкрились: ' + ls(err) + '. Спробуй ще раз.' : 'Спробуй ще раз або з іншої мережі (Wi-Fi чи мобільний).');
      if (off.length) t.push('Немає звʼязку з магазином (світло або інтернет): ' + ls(off) + '.');
      $('s').textContent = t.join('\n');
      if (err.length) $('r').hidden = false;
      { $('c').textContent = 'код ' + [WK ? 'i' : 'a', ok + '/' + N, RR.join('.'), Q.join('/'), navigator.onLine ? 1 : 0, window.RTCPeerConnection ? 1 : 0, Math.round((Date.now() - t0) / 1000)].join('-'); }
    });
  }
  $('r').onclick = function () { t0 = Date.now(); go(); };
  if (!D) { $('t').textContent = 'Кнопка застаріла'; $('s').textContent = 'Повернись у бот і натисни «Камери» ще раз.'; $('b').parentNode.hidden = true; window.__res = { err: 1 }; return; }
  go();
})();
