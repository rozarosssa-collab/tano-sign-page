/* Сторінка без даних: перелік адрес приходить у частині URL після «#» (на сервер не передається).
   Для кожної адреси: торкнутись порту 1, потім порту 2 (роутер відкриває доступ мережі цього телефона), потім перевірити робочий порт.
   https навмисно: TLS на цих портах немає, але для роутера досить самої спроби зʼєднання. Швидка відмова = порт відповідає, тиша = закритий. */
(function () {
  'use strict';
  var $ = function (i) { return document.getElementById(i); }, D = null, t0 = Date.now(), Q = [0, 0], WK = !/Chrom(e|ium)\//.test(navigator.userAgent);
  var ROUNDS = 3, G = [300, 700, 1200], C = [1500, 2500, 3000];   /* G — пауза між портами: стук летить одразу, на відповідь чекати не треба */
  try {
    var m = /[#&?]d=([0-9a-f]+)\.(\d+)\.(\d+)\.(8|12)\.([A-Za-z0-9_-]+)/.exec(location.hash), z = +m[4], b = atob(m[5].replace(/-/g, '+').replace(/_/g, '/')), h = [], w = function (i) { return b.charCodeAt(i) * 256 + b.charCodeAt(i + 1); };
    for (var i = 0; i + z <= b.length; i += z) h.push([w(i), [2, 3, 4, 5].map(function (j) { return b.charCodeAt(i + j); }).join('.'), w(i + 6)].concat(z === 12 ? [w(i + 8), w(i + 10)] : []));
    if (h.length) D = { n: m[1], k: [+m[2], +m[3]], h: h };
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
      setTimeout(function () { try { pc.close(); } catch (e) {} }, 2500);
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
  /* порт 1 усім -> пауза -> порт 2 усім -> пауза -> перевірка всіх разом */
  function run(L, tick, r) {
    if (WK) return waves(L, tick, r);
    var bad = []; knock(L, 0);
    return wait(G[r]).then(function () { knock(L, 1); return wait(G[r]); }).then(function () {
      return Promise.all(L.map(function (h) { return touch(h[1], h[2], C[r]).then(function (x) { if (!x) bad.push(h); tick(x); }); }));
    }).then(function () { return bad; });
  }
  function plural(n) { return n % 10 === 1 && n % 100 !== 11 ? 'магазин' : [2, 3, 4].indexOf(n % 10) >= 0 && [12, 13, 14].indexOf(n % 100) < 0 ? 'магазини' : 'магазинів'; }
  function fin() { try { window.Telegram.WebApp.close(); } catch (e) { $('s').textContent = 'Можна закрити це вікно.'; } }
  function nos(L) { var o = {}; L.forEach(function (h) { o[h[0]] = 1; }); return Object.keys(o).map(Number); }
  function go() {
    window.__fast = null; Q = [0, 0]; $('c').textContent = ''; $('r').hidden = $('d').hidden = true; $('t').textContent = 'Відкриваю доступ…'; $('b').style.width = '0';
    var N = D.h.length, ok = 0, round = 0, all = nos(D.h).length;
    var tick = function (r) { if (r) ok++; $('b').style.width = Math.round(ok / N * 100) + '%'; if (r && ok > N * .8 && !window.__fast) { window.__fast = [ok, Date.now() - t0]; $('t').textContent = 'Можна відкривати камери'; $('d').hidden = false; $('d').onclick = fin; }
      if (!round) $('s').textContent = N > 1 ? 'є доступ: ' + ok + ' із ' + N : ''; };
    var step = function (L) { return run(L, tick, round).then(function (bad) {
      if (!bad.length || ++round >= ROUNDS) return bad;
      if (ok > N * .6) { window.__fast = window.__fast || [ok, Date.now() - t0]; $('t').textContent = 'Можна відкривати камери'; $('s').textContent = 'є доступ: ' + ok + ' із ' + N + ', добираю решту…'; $('d').hidden = false; $('d').onclick = fin; }
      return step(bad); }); };
    step(D.h).then(function (bad) {
      /* порт стуку має мовчати. Якщо майже всі «відповіли» — це відповідає не роутер магазину, а посередник (немає мережі, VPN): «доступу» не вірити */
      if (Q[1] > 3 && Q[0] > Q[1] * .7 || (Q[1] <= 3 && Q[0] === Q[1] && Q[1])) { bad = D.h; ok = 0; }
      var B = nos(bad); window.__res = { ok: ok, bad: B, ms: Date.now() - t0 };
      $('d').hidden = false; $('d').onclick = function () { fin(bad.length ? B : []); };
      if (!bad.length) { $('t').textContent = '✅ Доступ є'; $('s').textContent = (all > 1 ? all + ' ' + plural(all) + '. ' : '') + 'Можна відкривати камери.'; return; }
      $('t').textContent = ok ? 'Доступ є не всюди' : 'Доступ не відкрився';
      $('s').textContent = ok ? 'не відповіли: №' + B.slice(0, 20).join(', №') + (B.length > 20 ? '…' : '') : 'Спробуй ще раз або з іншої мережі (Wi-Fi чи мобільний).';
      $('r').hidden = false; $('c').textContent = 'код ' + [WK ? 'i' : 'a', ok + '/' + N, Q.join('/'), navigator.onLine ? 1 : 0, window.RTCPeerConnection ? 1 : 0, Math.round((Date.now() - t0) / 1000)].join('-');
    });
  }
  $('r').onclick = function () { t0 = Date.now(); go(); };
  if (!D) { $('t').textContent = 'Кнопка застаріла'; $('s').textContent = 'Повернись у бот і натисни «Камери» ще раз.'; $('b').parentNode.hidden = true; window.__res = { err: 1 }; return; }
  go();
})();
