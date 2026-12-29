/* Сторінка без даних: перелік адрес приходить у частині URL після «#» (на сервер не передається).
   Для кожної адреси: торкнутись порту 1, потім порту 2 (роутер відкриває доступ мережі цього телефона), потім перевірити робочий порт.
   https навмисно: TLS на цих портах немає, але для роутера досить самої спроби зʼєднання. Швидка відмова = порт відповідає, тиша = закритий. */
(function () {
  'use strict';
  var tg = window.Telegram && Telegram.WebApp, $ = function (i) { return document.getElementById(i); }, D = null, t0 = Date.now();
  var P = 63, K = 800, C = 2600, ROUNDS = 3;
  try { tg.ready(); tg.expand(); } catch (e) {}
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
  /* стук каналом WebRTC (TURN по TCP): браузер тримає не більш як 256 «завислих» звичайних зʼєднань, а тут close() прибирає їх одразу */
  function rtc(ip, port, ms) {
    return new Promise(function (ok) {
      var pc = null, end = function () { try { pc.close(); } catch (e) {} ok(); };
      try {
        pc = new RTCPeerConnection({ iceServers: [{ urls: 'turn:' + ip + ':' + port + '?transport=tcp', username: 'x', credential: 'x' }], iceTransportPolicy: 'relay' });
        pc.createDataChannel('x'); pc.createOffer().then(function (o) { return pc.setLocalDescription(o); }).catch(function () {});
      } catch (e) {}
      setTimeout(end, ms);
    });
  }
  function knock(ip, port) {
    var A = []; if (window.RTCPeerConnection) A.push(rtc(ip, port, K)); if (!A.length || D.h.length <= 40) A.push(touch(ip, port, K));
    return Promise.all(A);
  }
  function one(h) {
    var k = h.length > 4 ? [h[3], h[4]] : D.k;
    return knock(h[1], k[0]).then(function () { return knock(h[1], k[1]); }).then(function () { return touch(h[1], h[2], C); });
  }
  function run(L, tick) {
    var i = 0, bad = [];
    function next() { if (i >= L.length) return Promise.resolve(); var h = L[i++]; return one(h).then(function (r) { if (!r) bad.push(h); tick(r); return next(); }); }
    var w = []; for (var z = 0; z < Math.min(P, L.length); z++) w.push(next());
    return Promise.all(w).then(function () { return bad; });
  }
  function plural(n) { return n % 10 === 1 && n % 100 !== 11 ? 'магазин' : [2, 3, 4].indexOf(n % 10) >= 0 && [12, 13, 14].indexOf(n % 100) < 0 ? 'магазини' : 'магазинів'; }
  function send(bad) { try { tg.sendData(JSON.stringify({ t: 'cam', n: D.n, b: bad, ms: Date.now() - t0 })); } catch (e) { $('s').textContent = 'Закрий це вікно і відкрий кнопку з бота ще раз.'; } }
  function nos(L) { var o = {}; L.forEach(function (h) { o[h[0]] = 1; }); return Object.keys(o).map(Number); }
  function go() {
    $('r').hidden = $('d').hidden = true; $('t').textContent = 'Відкриваю доступ…'; $('b').style.width = '0';
    var N = D.h.length, ok = 0, round = 0, all = nos(D.h).length;
    var tick = function (r) { if (r) ok++; $('b').style.width = Math.round(ok / N * 100) + '%'; $('s').textContent = N > 1 ? 'є доступ: ' + ok + ' із ' + N : ''; };
    var step = function (L) { return run(L, tick).then(function (bad) { return bad.length && ++round < ROUNDS ? step(bad) : bad; }); };
    /* 203.0.113.0/24 — адреса з документації, там ніхто не відповідає. «Відповіла» = немає мережі або VPN у телефоні: тоді й решті відповідей не вірити */
    touch('203.0.113.1', 8100, 900).then(function (fake) { return fake || navigator.onLine === false ? D.h : step(D.h); }).then(function (bad) {
      var B = nos(bad); window.__res = { ok: ok, bad: B, ms: Date.now() - t0 };
      if (!bad.length) { $('t').textContent = 'Доступ є'; $('s').textContent = all > 1 ? all + ' ' + plural(all) : ''; setTimeout(function () { send([]); }, 500); return; }
      $('t').textContent = ok ? 'Доступ є не всюди' : 'Доступ не відкрився';
      $('s').textContent = ok ? 'не відповіли: №' + B.slice(0, 20).join(', №') + (B.length > 20 ? '…' : '') : 'Перевір інтернет і вимкни VPN на телефоні.';
      $('r').hidden = false; $('d').hidden = false; $('d').onclick = function () { send(B); };
    });
  }
  $('r').onclick = function () { t0 = Date.now(); go(); };
  if (!D) { $('t').textContent = 'Кнопка застаріла'; $('s').textContent = 'Повернись у бот і натисни «Камери» ще раз.'; $('b').parentNode.hidden = true; window.__res = { err: 1 }; return; }
  go();
})();
