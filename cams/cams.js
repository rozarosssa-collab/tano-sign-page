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
      setTimeout(function () { try { pc.close(); } catch (e) {} }, WK ? 800 : 2500);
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
  /* iPhone, v7 (29.12). Чотири скріни з живого телефона: той самий Wi-Fi і LTE дають то 123, то 3 магазини — отримавши забагато «завислих» зʼєднань,
     iPhone на якийсь час перестає відкривати будь-які нові. Тому: малі порції; порція провалилась -> чекаємо, доки телефон «дихає» (канарка — магазин,
     що вже відповідав), і повторюємо меншою порцією та іншим способом стуку. Нічого не відкидаємо, доки не було 4 чесних спроб */
  function phone(L, tick) {
    var q = [], late = [], bad = [], good = [], b = 14, nb = 0, T0 = Date.now(), fly = 0, stop = false, cold = /[&?]c=1/.test(location.hash);
    L.forEach(function (h) { (O[h[0]] ? late : q).push({ h: h, n: 0 }); });
    function kn(B, x, m) {
      var by = {}; B.forEach(function (o) { var p = o.h.length > 4 ? o.h[3 + x] : D.k[x]; (by[p] = by[p] || []).push(o.h); });
      Object.keys(by).forEach(function (p) { if (m % 2 && window.RTCPeerConnection) rtc(by[p], p); else by[p].forEach(function (h) { Q[1]++; touch(h[1], p, 400).then(function (f) { if (f) Q[0]++; }); }); });
    }
    function probe(B, ms) { return Promise.all(B.map(function (o) { return touch(o.h[1], o.h[2], ms).then(function (x) { o.ok = x; if (x) { good.push(o.h); tick(true); } }); })); }
    function alive(k) {                                      /* чи телефон знову відкриває зʼєднання: магазин, що вже відповідав, або звичайний сайт */
      if (k > 30) return Promise.resolve();
      var g = good.length ? good[(k * 7) % good.length] : null, t = g ? touch(g[1], g[2], 1000) : touch(['1.1.1.1', '1.0.0.1'][k % 2], [8443, 2053, 2083, 2087, 2096][k % 5], 1000);
      return t.then(function (x) { return x ? null : wait(300).then(function () { return alive(k + 1); }); });
    }
    /* порція: порт 1 -> 0,35 с -> порт 2 -> 0,35 с -> перевірка. Наступна порція стартує, не чекаючи кінця попередньої */
    function batch(B, m, g) {
      fly++; kn(B, 0, m);
      return wait(g).then(function () { kn(B, 1, m); return wait(g); }).then(function () { return probe(B, 1500 + 500 * Math.min(2, B[0].n)); }).then(function () {
        fly--; var no = B.filter(function (o) { return !o.ok; }); RR.push('fr'.charAt(m % 2) + (B.length - no.length) + (no.length ? '/' + B.length : ''));
        no.forEach(function (o) { if (++o.n >= 4) { bad.push(o.h); tick(false); } else q.push(o); });
        if (no.length > 1 && no.length >= B.length * .5) { stop = true; b = Math.max(5, b >> 1); }
      });
    }
    function loop() {
      if (Date.now() - T0 > 60000) { q.splice(0).forEach(function (o) { bad.push(o.h); tick(false); }); }
      if (stop) return alive(0).then(function () { stop = false; RR.push('~' + Math.round((Date.now() - T0) / 1000)); return loop(); });
      if (!q.length) return fly ? wait(100).then(loop) : Promise.resolve();
      var B = q.splice(0, b); batch(B, nb++, B[0].n ? 600 : 350); return wait(B[0].n ? 700 : 450).then(loop);
    }
    /* без звʼязку й для сервера: одна спроба збоку, нікого не тримає */
    var side = late.length ? (function () { kn(late, 0, 1); return wait(400).then(function () { kn(late, 1, 1); return wait(400); }).then(function () { return probe(late, 1500); }); })() : Promise.resolve();
    /* уже відкрито з минулого разу? 4 на пробу; так — решту перевірити без стуку, потоком */
    var F = q.slice(0, 4), go1 = cold ? Promise.resolve(false) : probe(F, 1000).then(function () {
      var yes = F.length && F.every(function (o) { return o.ok; }); if (F.some(function (o) { return o.ok; })) q = q.filter(function (o) { return !o.ok; });
      if (!yes || !q.length) return;
      var R = q.splice(0), i = 0, nx = function () { if (i >= R.length) return Promise.resolve(); return probe([R[i++]], 1000).then(nx); }, w = [];
      for (var z = 0; z < 24; z++) w.push(nx());
      return Promise.all(w).then(function () { q = R.filter(function (o) { return !o.ok; }); RR.push('p' + (R.length - q.length) + '/' + R.length); });
    });
    return go1.then(loop).then(function () { return side; }).then(function () { late.forEach(function (o) { if (!o.ok) { bad.push(o.h); tick(false); } }); return bad; });
  }
  /* порт 1 усім -> пауза -> порт 2 усім -> пауза -> перевірка всіх разом */
  function run(L, tick, r) {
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
    var tick = function (r) { if (r) ok++; if (r || WK || !round) seen++; $('b').style.width = Math.min(100, Math.round(seen / N * 100)) + '%'; if (ok) $('s').textContent = N > 1 ? 'є доступ: ' + ok + ' із ' + N : ''; };
    /* O — магазини, з якими зараз немає звʼязку і в сервера: пробуємо раз, але не чекаємо їх повторно */
    var ROUNDS = 3, step = function (L) { return run(L, tick, round).then(function (bad) {
      RR.push('a' + (L.length - bad.length) + '/' + L.length);
      var again = bad.filter(function (h) { return !O[h[0]]; }), rest = bad.filter(function (h) { return O[h[0]]; });
      if (!again.length || ++round >= ROUNDS) return bad;
      return step(again).then(function (b) { return b.concat(rest); }); }); };
    (WK ? phone(D.h, function (x) { if (!x) round = 1; tick(x); }) : step(D.h)).then(function (bad) {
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
      { $('c').textContent = 'код ' + [WK ? 'i' : 'a', ok + '/' + N, RR.join(' '), Q.join('/'), navigator.onLine ? 1 : 0, window.RTCPeerConnection ? 1 : 0, Math.round((Date.now() - t0) / 1000)].join('-'); }
    });
  }
  $('r').onclick = function () { t0 = Date.now(); go(); };
  if (!D) { $('t').textContent = 'Кнопка застаріла'; $('s').textContent = 'Повернись у бот і натисни «Камери» ще раз.'; $('b').parentNode.hidden = true; window.__res = { err: 1 }; return; }
  go();
})();
