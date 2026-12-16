/* Сторінка підпису. Даних акта нема: з URL беремо лише nonce (n), код пакета (k), версію згоди (cv),
 * номер місця (s), скільки всього (of) і код ролі (r). Імена людей сюди НЕ передаються. */
(function () {
  'use strict';
  // Тексти згоди зашиті й версіоновані. Номер версії шле бот (cv), сервер звіряє його зі своїм текстом.
  var CONSENT = {
    1: 'Я ознайомився(-лася) з документами ревізії цього пакета і підписую їх власноручним простим електронним підписом. ' +
       'Розумію, що такий підпис має ту саму силу, що й підпис на папері.',
    2: 'Підтверджую, що ознайомлений(а) з актом і підписую його'
  };
  var ROLE = { mvo: 'МВО', chief: 'Голова комісії', member: 'Член комісії', staff: 'Працівник магазину' };
  var MIN_PTS = 8, MIN_SPAN = 15;          // той самий поріг, що в ядрі (esign.norm_strokes)

  var WA = window.Telegram && window.Telegram.WebApp;
  var inTg = !!(WA && WA.platform && WA.platform !== 'unknown');
  var $ = function (id) { return document.getElementById(id); };
  var cv = $('pad'), cx = cv.getContext('2d'), box = $('padbox'), msg = $('msg'), ok = $('ok'), agree = $('agree');

  // ---- параметри ----
  var qs = new URLSearchParams(location.search);
  var NONCE = qs.get('n') || '', K16 = (qs.get('k') || '').toLowerCase(), CV = qs.get('cv') || '';
  var SLOT = qs.get('s') || '', OF = qs.get('of') || '', RC = qs.get('r') || '';
  var bad = !/^[A-Za-z0-9_-]{16,43}$/.test(NONCE) || !/^[0-9a-f]{16}$/.test(K16) || !CONSENT[CV];
  var who = 'Підпис';
  if (/^\d{1,2}$/.test(SLOT)) who += ' ' + SLOT + (/^\d{1,2}$/.test(OF) ? ' з ' + OF : '');
  if (ROLE[RC]) who += ' · ' + ROLE[RC];
  $('who').textContent = who;
  $('code').textContent = bad ? '' : 'Код пакета ' + K16.toUpperCase().match(/.{4}/g).join(' ');
  $('ctext').textContent = CONSENT[CV] || CONSENT[2];

  if (WA) {
    try { WA.ready(); WA.expand(); } catch (e) {}
    try { if (WA.isVersionAtLeast && WA.isVersionAtLeast('7.7')) WA.disableVerticalSwipes(); } catch (e) {}
    // поворот посеред підпису ламає масштаб поля -> фіксуємо поточну орієнтацію (Bot API 8.0+)
    try { if (WA.isVersionAtLeast && WA.isVersionAtLeast('8.0') && WA.lockOrientation) WA.lockOrientation(); } catch (e) {}
  }

  // ---- поле ----
  // Логічна система координат W*H фіксується до першого штриха. Якщо поле потім змінить розмір
  // (поворот, expand), штрихи не губляться: малюємо їх із масштабом k, а дотики ділимо на k.
  var W = 0, H = 0, k = 1, dpr = 1, strokes = [], cur = null, curId = null, t0 = null, penSeen = false, penAt = 0, sent = false;
  var PALM_MS = 2000;                      // палець після стилуса ігноруємо лише 2 с (долоня), далі — знову малює
  function fit() {
    var r = cv.getBoundingClientRect(); dpr = window.devicePixelRatio || 1;
    if (r.width < 10 || r.height < 10) return;
    cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
    if (!strokes.length) { W = Math.round(r.width); H = Math.round(r.height); k = 1; }
    else k = Math.min(r.width / W, r.height / H);
    redraw();
  }
  function width(p) { return 1.2 + 2 * (p[3] == null ? 0.5 : p[3]); }
  function seg(a, b) {
    cx.lineWidth = width(b); cx.beginPath(); cx.moveTo(a[0], a[1]); cx.lineTo(b[0], b[1]); cx.stroke();
  }
  function dot(p) { cx.beginPath(); cx.arc(p[0], p[1], width(p) / 2, 0, 2 * Math.PI); cx.fill(); }
  function redraw() {
    cx.setTransform(1, 0, 0, 1, 0, 0); cx.clearRect(0, 0, cv.width, cv.height);
    cx.setTransform(dpr * k, 0, 0, dpr * k, 0, 0);
    cx.lineCap = cx.lineJoin = 'round'; cx.strokeStyle = cx.fillStyle = '#0f173c';
    strokes.forEach(function (s) { dot(s.p[0]); for (var i = 1; i < s.p.length; i++) seg(s.p[i - 1], s.p[i]); });
  }
  function pt(e) {
    var r = cv.getBoundingClientRect();
    if (t0 === null) t0 = e.timeStamp;
    var p = [Math.min(W, Math.max(0, (e.clientX - r.left) / k)), Math.min(H, Math.max(0, (e.clientY - r.top) / k)),
             Math.max(0, Math.round(e.timeStamp - t0))];
    if (e.pointerType === 'pen') p.push(e.pressure > 0 ? e.pressure : 0.5);
    return p;
  }
  function stats() {
    var n = 0, x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    strokes.forEach(function (s) { s.p.forEach(function (p) {
      n++; if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }); });
    return { n: n, span: Math.max(x1 - x0, y1 - y0) };
  }
  // поріг рахуємо після того самого спрощення, що в кодеку (найточніший рівень): інакше «Підписати» активна,
  // а після RDP точок < MIN_PTS і сторінка відмовляє вже після натискання
  function keptPts() {
    var e0 = window.SigCodec.LADDER[0].eps, n = 0;
    strokes.forEach(function (s) { n += window.SigCodec.rdp(s.p, e0).length; });
    return n;
  }
  function enough() { var s = stats(); return s.n >= MIN_PTS && s.span >= MIN_SPAN && keptPts() >= MIN_PTS; }
  function upd() {
    box.classList.toggle('drawn', strokes.length > 0);
    ok.disabled = bad || sent || !agree.checked || !enough();
    if (WA && WA.enableClosingConfirmation) {
      try { strokes.length ? WA.enableClosingConfirmation() : WA.disableClosingConfirmation(); } catch (e) {}
    }
  }

  cv.addEventListener('pointerdown', function (e) {
    if (cur || sent) return;                                    // другий палець ігноруємо
    if (e.pointerType === 'pen') { penSeen = true; penAt = e.timeStamp; }
    else if (penSeen && e.pointerType === 'touch') {             // долоня під стилусом
      if (e.timeStamp - penAt < PALM_MS) { msg.textContent = 'Пишіть стилусом або зачекайте 2 с'; return; }
      penSeen = false;
    }
    e.preventDefault();
    try { cv.setPointerCapture(e.pointerId); } catch (x) {}
    curId = e.pointerId; msg.textContent = bad ? 'Кнопка застаріла — натисніть нову в боті' : '';   // мертва кнопка: пояснення не зникає
    var t = (e.pointerType === 'pen' || e.pointerType === 'touch') ? e.pointerType : 'mouse';
    var p = pt(e);
    cur = { t: t, p: [p] }; strokes.push(cur); dot(p); upd();
  });
  cv.addEventListener('pointermove', function (e) {
    if (!cur || e.pointerId !== curId) return;
    e.preventDefault();
    var evs = (e.getCoalescedEvents && e.getCoalescedEvents()) || [];
    if (!evs.length) evs = [e];
    for (var i = 0; i < evs.length; i++) {
      var p = pt(evs[i]), l = cur.p[cur.p.length - 1];
      if (Math.abs(p[0] - l[0]) + Math.abs(p[1] - l[1]) < 0.7) continue;
      seg(l, p); cur.p.push(p);
    }
    if (cur.t === 'pen') penAt = e.timeStamp;
    upd();
  });
  function end(e) { if (cur && e.pointerId === curId) { cur = null; curId = null; upd(); } }
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (n) { cv.addEventListener(n, end); });

  $('clr').onclick = function () {
    if (sent) return;
    strokes = []; cur = null; curId = null; t0 = null; penSeen = false; msg.textContent = ''; fit(); upd();
  };
  agree.onchange = upd;
  ok.onclick = function () {
    if (ok.disabled) return;
    if (!inTg || !WA.sendData) { msg.textContent = 'Відкрийте з кнопки в боті'; return; }
    var e = window.SigCodec.encode(strokes, W, H, { nonce: NONCE, k16: K16, cv: CV });
    if (!e) { msg.textContent = 'Підпис надто складний — розпишіться простіше'; return; }
    if (e.kept < MIN_PTS) { msg.textContent = 'Підпис закороткий — розпишіться ще раз'; return; }
    sent = true; upd();
    try { WA.disableClosingConfirmation(); } catch (x) {}
    WA.sendData(e.s);                                           // Telegram закриває вікно сам
  };

  if (bad) msg.textContent = 'Кнопка застаріла — натисніть нову в боті';
  else if (!inTg) msg.textContent = 'Відкрийте з кнопки в боті';
  window.addEventListener('resize', fit);
  if (WA && WA.onEvent) WA.onEvent('viewportChanged', function (ev) { if (!ev || ev.isStateStable) fit(); });
  fit(); upd();
})();
