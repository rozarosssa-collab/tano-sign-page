/* діагностика: який спосіб стуку і перевірки працює на цьому телефоні. Адреси — лише в частині URL після «#» */
(function () {
  'use strict';
  var o = document.getElementById('o'), n = 0, say = function (s) { o.textContent += (++n) + '. ' + s + '\n'; };
  var m = /[#&?]d=([0-9a-f]+)\.(\d+)\.(\d+)\.8\.([A-Za-z0-9_-]+)/.exec(location.hash); if (!m) { say('немає адрес'); return; }
  var b = atob(m[4].replace(/-/g, '+').replace(/_/g, '/')), H = [], k1 = +m[2], k2 = +m[3];
  for (var i = 0; i + 8 <= b.length; i += 8) H.push([b.charCodeAt(i) * 256 + b.charCodeAt(i + 1), [2, 3, 4, 5].map(function (j) { return b.charCodeAt(i + j); }).join('.'), b.charCodeAt(i + 6) * 256 + b.charCodeAt(i + 7)]);
  var W = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  function F(u, ms) { return new Promise(function (r) { var a = new AbortController(), t0 = performance.now(), d = 0, e = function (x) { if (d) return; d = 1; clearTimeout(t); r(x + ' ' + Math.round(performance.now() - t0)); }, t = setTimeout(function () { e('тиша'); a.abort(); }, ms); fetch(u, { mode: 'no-cors', cache: 'no-store', credentials: 'omit', signal: a.signal }).then(function () { e('ок'); }, function (x) { e('відмова'); }); }); }
  function I(u, ms) { return new Promise(function (r) { var t0 = performance.now(), g = new Image(), e = function (x) { r(x + ' ' + Math.round(performance.now() - t0)); }; g.onload = function () { e('ок'); }; g.onerror = function () { e('відмова'); }; setTimeout(function () { e('тиша'); }, ms); g.src = u; }); }
  function S(u, ms) { return new Promise(function (r) { var t0 = performance.now(), w, e = function (x) { r(x + ' ' + Math.round(performance.now() - t0)); }; try { w = new WebSocket(u); w.onerror = w.onclose = function () { e('відмова'); }; w.onopen = function () { e('ок'); }; } catch (x) { e('виняток'); } setTimeout(function () { e('тиша'); try { w.close(); } catch (x) {} }, ms); }); }
  function R(L, p) { try { var c = new RTCPeerConnection({ iceServers: L.map(function (h) { return { urls: 'turn:' + h[1] + ':' + p + '?transport=tcp', username: 'x', credential: 'x' }; }), iceTransportPolicy: 'relay' }); c.createDataChannel('x'); c.createOffer().then(function (q) { return c.setLocalDescription(q); }).catch(function () {}); setTimeout(function () { c.close(); }, 2500); } catch (x) { say('rtc ' + x.name); } }
  var u = function (h, p) { return 'https://' + h[1] + ':' + (p || h[2]) + '/'; }, h = function (x) { return H[x % H.length]; };
  var A = h(1), B = h(2), C = h(4), D = h(6), E = h(7), G = h(8);
  (async function () {
    say((navigator.userAgent.match(/OS [\d_]+|Android [\d.]+|Mac OS X [\d_]+/) || ['?'])[0]);
    try { var t = await (await fetch('https://www.cloudflare.com/cdn-cgi/trace', { cache: 'no-store' })).text(); say('моя адреса ' + ((/ip=(.*)/.exec(t) || [])[1]) + ' warp ' + ((/warp=(.*)/.exec(t) || [])[1])); } catch (x) { say('адреса: ' + x.name); }
    say('звичайний сайт: ' + await F('https://1.1.1.1/', 5000)); say('чужий порт 8443: ' + await F('https://1.1.1.1:8443/', 5000));
    say('№' + A[0] + ' без стуку: ' + await F(u(A), 6000));
    F(u(A, k1), 3000); await W(400); F(u(A, k2), 3000); await W(400); say('№' + A[0] + ' стук fetch: ' + await F(u(A), 6000));
    I(u(B, k1), 3000); await W(400); I(u(B, k2), 3000); await W(400); say('№' + B[0] + ' стук img: ' + await I(u(B), 6000));
    R([C], k1); await W(500); R([C], k2); await W(500); say('№' + C[0] + ' стук rtc: ' + await F(u(C), 6000));
    S('wss://' + D[1] + ':' + k1, 3000); await W(400); S('wss://' + D[1] + ':' + k2, 3000); await W(400); say('№' + D[0] + ' стук ws: ' + await S('wss://' + D[1] + ':' + D[2], 6000));
    await F(u(E, k1), 5000); await F(u(E, k2), 5000); say('№' + E[0] + ' повільний стук: ' + await F(u(E), 6000));
    H.slice(10, 70).forEach(function (x) { F(u(x, k1), 4000); }); await W(300); say('під навантаженням №' + A[0] + ': ' + await F(u(A), 6000));
    document.getElementById('t').textContent = 'Готово, зроби скрін';
  })();
})();
