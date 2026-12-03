/* Dr Nermeen Clinic — UI. Calculation lives in core.js (tested against WHO tables). */
(function () {
  'use strict';
  var C = NermeenCore(WHO);
  var VERSION = '1.1.0', DATA_DATE = '3/12/2026';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  function num(v) {
    if (v == null) return NaN;
    var s = String(v).trim()
      .replace(/[٠-٩]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(d); })
      .replace(/[۰-۹]/g, function (d) { return '۰۱۲۳۴۵۶۷۸۹'.indexOf(d); })
      .replace(/[٫,،]/g, '.');
    return s === '' ? NaN : parseFloat(s);
  }
  function fmt(x, d) { return (Math.round(x * Math.pow(10, d)) / Math.pow(10, d)).toFixed(d); }
  function sgn(z) { return (z > 0 ? '+' : z < 0 ? '−' : '') + Math.abs(z).toFixed(2); }
  function showErr(el, list) {
    if (!list || !list.length) { el.hidden = true; el.innerHTML = ''; return; }
    el.hidden = false;
    el.innerHTML = list.length === 1 ? list[0] : '<ul>' + list.map(function (e) { return '<li>' + e + '</li>'; }).join('') + '</ul>';
  }
  function chip(c) { return '<span class="chip ' + c.lvl + '">' + c.ar + '</span> <span class="en">' + c.en + '</span>'; }
  var shareText = { adult: '', child: '' };

  /* ---------------- tabs ---------------- */
  function setTab(name) {
    ['adult', 'child'].forEach(function (n) {
      $('#tab-' + n).setAttribute('aria-selected', n === name ? 'true' : 'false');
      $('#' + n).hidden = n !== name;
    });
    applyTheme();
  }
  $('#tab-adult').onclick = function () { setTab('adult'); };
  $('#tab-child').onclick = function () { setTab('child'); };

  /* ---------------- theme: whole screen follows the selected sex ---------------- */
  function applyTheme() {
    var adultTab = $('#tab-adult').getAttribute('aria-selected') === 'true';
    var v = $('input[name=' + (adultTab ? 'a_sex' : 'c_sex') + ']:checked').value;
    var girl = v === 'female' || v === 'girl';
    document.documentElement.setAttribute('data-sex', girl ? 'girl' : 'boy');
    $('#themeColor').setAttribute('content', girl ? '#fbd3e4' : '#bfe6f5');
  }

  /* ================= ADULT ================= */
  function syncPreg() {
    var f = $('input[name=a_sex]:checked').value === 'female';
    $('#a_preg_wrap').hidden = !f;
    if (!f) $('#a_preg').checked = false;
  }
  $$('input[name=a_sex]').forEach(function (r) { r.onchange = function () { syncPreg(); applyTheme(); }; });

  var BMI_SEG = [[14, 18.5, '#8ccbe9'], [18.5, 25, '#52c4a2'], [25, 30, '#f2c14e'], [30, 35, '#ee9b4a'], [35, 40, '#e0605e']];
  function gauge(b) {
    var lo = 14, hi = 40;
    var segs = BMI_SEG.map(function (s) { return '<i style="width:' + ((s[1] - s[0]) / (hi - lo) * 100) + '%;background:' + s[2] + '"></i>'; }).join('');
    var p = Math.max(0, Math.min(100, (b - lo) / (hi - lo) * 100));
    var ticks = [18.5, 25, 30, 35].map(function (t) { return '<span class="tk" style="left:' + ((t - lo) / (hi - lo) * 100) + '%">' + t + '</span>'; }).join('');
    return '<div class="gauge"><div class="bar">' + segs + '</div><div class="mk" style="left:' + p + '%"></div>' + ticks + '</div>';
  }
  function timeText(weeks) {
    if (weeks == null || !isFinite(weeks)) return '';
    var w = Math.max(1, Math.round(weeks));
    return w < 8 ? w + ' أسبوع' : w + ' أسبوع (حوالي ' + fmt(weeks / 4.345, 1).replace('.0', '') + ' شهر)';
  }

  $('#adultForm').onsubmit = function (e) {
    e.preventDefault();
    var o = {
      sex: $('input[name=a_sex]:checked').value, age: num($('#a_age').value), weight: num($('#a_w').value),
      height: num($('#a_h').value), activity: $('#a_act').value, rate: num($('#a_rate').value),
      target: $('#a_t').value.trim() === '' ? null : num($('#a_t').value), pregnant: $('#a_preg').checked
    };
    var err = $('#a_err');
    if ([o.age, o.weight, o.height].some(isNaN)) { showErr(err, ['املئي العمر والوزن والطول.']); $('#a_res').hidden = true; return; }
    var r = C.adult(o);
    if (r.errors.length) { showErr(err, r.errors); $('#a_res').hidden = true; return; }
    showErr(err, []);
    renderAdult(r, o);
  };

  function renderAdult(r, o) {
    var bmi = fmt(r.bmi, 1);
    $('#a_bmiCard').innerHTML =
      '<h2>مؤشر كتلة الجسم <span class="en">BMI</span></h2>' +
      '<div class="big"><div class="bignum">' + bmi + '</div><div>' + chip(r.cat) + '</div></div>' + gauge(r.bmi) +
      '<div class="rows"><div class="row"><span>الوزن الصحي لطولك<small>BMI من 18.5 لـ 24.9</small></span><b>' + fmt(r.healthy.lo, 1) + ' – ' + fmt(r.healthy.hi, 1) + ' كجم</b></div></div>';

    var h = '<h2>السعرات الحرارية</h2><div class="rows">' +
      '<div class="row"><span>سعرات الراحة <span class="en">BMR</span><small>Mifflin-St Jeor</small></span><b>' + Math.round(r.bmr) + ' kcal</b></div>' +
      '<div class="row"><span>للحفاظ على الوزن <span class="en">TDEE</span><small>BMR × ' + r.factor + ' (النشاط)</small></span><b>' + Math.round(r.tdee) + ' kcal</b></div>';
    if (r.loss) {
      var L = r.loss;
      h += '<div class="row hl"><span>للنزول ' + fmt(L.rateActual, 2).replace(/0$/, '') + ' كجم في الأسبوع<small>عجز ' + L.deficit + ' كالوري في اليوم</small></span><b>' + L.kcal + ' kcal</b></div>';
      if (L.weeks != null) {
        var wk = Math.max(1, Math.round(L.weeks));
        h += '<div class="row"><span>الوقت المتوقع للوصول لـ ' + fmt(L.target, 1) + ' كجم<small>' + (L.targetAuto ? 'أعلى وزن صحي لطولك' : 'الوزن المستهدف') + (wk >= 8 ? ' · حوالي ' + fmt(L.weeks / 4.345, 1).replace('.0', '') + ' شهر' : '') + '</small></span><b>' + wk + ' أسبوع</b></div>';
      }
    }
    h += '</div>';
    if (r.notes.length) h += '<div class="notes"><ul>' + r.notes.map(function (n) { return '<li>' + n + '</li>'; }).join('') + '</ul></div>';
    $('#a_calCard').innerHTML = h;
    $('#a_res').hidden = false;

    var t = ['Dr Nermeen Clinic', (o.sex === 'male' ? 'Male' : 'Female') + '، ' + o.age + ' سنة، ' + o.weight + ' كجم، ' + o.height + ' سم',
      'BMI: ' + bmi + ' (' + r.cat.ar + ')', 'الوزن الصحي: ' + fmt(r.healthy.lo, 1) + ' – ' + fmt(r.healthy.hi, 1) + ' كجم',
      'سعرات الحفاظ على الوزن: ' + Math.round(r.tdee) + ' kcal'];
    if (r.loss) t.push('سعرات النزول (' + fmt(r.loss.rateActual, 2) + ' كجم/أسبوع): ' + r.loss.kcal + ' kcal' + (r.loss.weeks != null ? ' — ' + timeText(r.loss.weeks) + ' للوصول لـ ' + fmt(r.loss.target, 1) + ' كجم' : ''));
    shareText.adult = t.join('\n');
    $('#a_res').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /* ================= CHILD ================= */
  var cs = { res: null, input: null, ind: 'wfa', win: 0, modeTouched: false };
  var WINS = [{ id: 0, a: 0, b: 24, l: '0–2 سنة' }, { id: 1, a: 24, b: 60, l: '2–5 سنين' }, { id: 2, a: 60, b: 228, l: '5–19 سنة' }];
  var SUM_ORDER = ['wfa', 'hfa', 'bfa'];
  var TITLE = { wfa: 'الوزن للعمر', hfa: 'الطول للعمر', bfa: 'مؤشر كتلة الجسم للعمر' };

  function childMonths() {
    var y = num($('#c_y').value), m = num($('#c_m').value);
    if (isNaN(y) && isNaN(m)) return NaN;
    return (isNaN(y) ? 0 : y) * 12 + (isNaN(m) ? 0 : m);
  }
  function syncMode() {
    var m = childMonths();
    var show = !isNaN(m) && m >= 0 && m <= 60;
    $('#c_mode_wrap').hidden = !show;
    if (show && !cs.modeTouched) {
      var v = m < 24 ? 'lying' : 'standing';
      $$('input[name=c_mode]').forEach(function (r) { r.checked = r.value === v; });
    }
  }
  $('#c_y').oninput = $('#c_m').oninput = syncMode;
  $$('input[name=c_mode]').forEach(function (r) { r.onchange = function () { cs.modeTouched = true; }; });
  $$('input[name=c_sex]').forEach(function (r) {
    r.onchange = function () { $('#c_sexseg').className = 'seg ' + r.value; applyTheme(); };
  });
  $('#c_sexseg').className = 'seg boy';

  function winRange(ind, w) { return { a: w.a, b: (ind === 'wfa' && w.id === 2) ? 120 : w.b }; }
  function defaultWin(m) { return m < 24 ? 0 : m <= 60 ? 1 : 2; }

  $('#childForm').onsubmit = function (e) {
    e.preventDefault();
    var err = $('#c_err');
    var m = childMonths(), w = num($('#c_w').value), h = num($('#c_h').value);
    if (isNaN(m) || isNaN(w) || isNaN(h)) { showErr(err, ['املئي العمر والوزن والطول.']); $('#c_res').hidden = true; return; }
    var y = num($('#c_y').value), mo = num($('#c_m').value);
    var modeEl = $('input[name=c_mode]:checked');
    var o = {
      sex: $('input[name=c_sex]:checked').value, years: isNaN(y) ? 0 : y, months: isNaN(mo) ? 0 : mo, weight: w, height: h,
      mode: (!$('#c_mode_wrap').hidden && modeEl) ? modeEl.value : null
    };
    var r = C.child(o);
    if (r.errors.length) { showErr(err, r.errors); $('#c_res').hidden = true; return; }
    showErr(err, []);
    cs.res = r; cs.input = o;
    if (!r.results[cs.ind].available) cs.ind = 'bfa';
    cs.win = defaultWin(r.m);
    renderChild();
    $('#c_res').scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  function renderChild() {
    var r = cs.res, o = cs.input;
    $('#c_res').hidden = false;

    // summary buttons
    $('#c_sum').innerHTML = SUM_ORDER.map(function (ind) {
      var x = r.results[ind];
      var body = x.available
        ? '<div class="z">' + sgn(x.z) + '</div><span class="chip ' + x.cls.lvl + '">' + x.cls.ar.replace(/\s*\(.*\)/, '') + '</span>'
        : '<div class="z">—</div><span class="en" style="font-family:inherit;direction:rtl">متاح لحد 10 سنين</span>';
      return '<button type="button" data-ind="' + ind + '" aria-pressed="' + (cs.ind === ind) + '"><div class="nm">' + C.IND_NAME[ind] + '</div>' + body + '</button>';
    }).join('');
    $$('#c_sum button').forEach(function (b) {
      b.onclick = function () {
        var ind = b.getAttribute('data-ind');
        cs.ind = ind;
        renderChild();
      };
    });

    var x = r.results[cs.ind];
    $('#c_chartTitle').innerHTML = TITLE[cs.ind] + ' <span class="en">' + C.IND_NAME[cs.ind] + ' · ' + (o.sex === 'boy' ? 'Boys' : 'Girls') + '</span>';

    if (!x.available) {
      $('#c_win').innerHTML = '';
      $('#c_chart').innerHTML = '<div style="padding:18px;direction:rtl" class="err">' + x.reason + '</div>';
      $('#c_verdict').innerHTML = '';
      buildShare();
      return;
    }

    // window chips
    $('#c_win').innerHTML = WINS.map(function (w) {
      var rg = winRange(cs.ind, w);
      var label = (cs.ind === 'wfa' && w.id === 2) ? '5–10 سنين' : w.l;
      return '<button type="button" data-w="' + w.id + '" aria-pressed="' + (cs.win === w.id) + '">' + label + '</button>';
    }).join('');
    $$('#c_win button').forEach(function (b) { b.onclick = function () { cs.win = +b.getAttribute('data-w'); renderChild(); }; });

    var win = WINS[cs.win], rg = winRange(cs.ind, win);
    $('#c_chart').innerHTML = drawChart(cs.ind, o.sex, rg.a, rg.b, win.id, r.m, x);

    // verdict
    var p = x.pct, pt = p > 99.9 ? '99.9+' : p < 0.1 ? '0.1' : (p < 10 || p > 90 ? fmt(p, 1) : fmt(p, 0));
    var h = '<div>' + chip(x.cls) + '</div>';
    var valTxt = cs.ind === 'wfa' ? 'الوزن ' + fmt(x.value, 2) + ' كجم' : cs.ind === 'hfa' ? 'الطول ' + fmt(x.value, 1) + ' سم' : 'BMI ' + fmt(x.value, 1) + ' كجم/م²';
    h += '<p style="margin:8px 0 0">' + valTxt + '، <b dir="ltr" style="unicode-bidi:isolate">Z-score = ' + sgn(x.z) + '</b>. ' +
      'الطفل أعلى من <b>' + pt + '%</b> من الأطفال في نفس السن والنوع (Percentile ' + pt + ').</p>';
    var notes = [];
    if (x.suspect) notes.push('القيمة بعيدة جدًا عن المدى المتوقع — راجعي الأرقام المُدخلة (غالبًا خطأ في القياس أو الكتابة).');
    if (cs.ind === 'wfa' && x.cls.id === 'over') notes.push('Weight-for-age مش بيفرّق بين الطويل والسمين، فيُفضَّل تأكيد زيادة الوزن بـ BMI-for-age.');
    if (cs.ind === 'hfa' && x.cls.id === 'vtall') notes.push('الطول فوق +3 SD: لو مفرط لازم تقييم طبي (هرمونات النمو).');
    if (r.heightAdj) notes.push('اتصحّح الطول ' + (r.heightAdj > 0 ? '+' : '−') + '0.7 سم حسب طريقة القياس (نايم/واقف) زي ما بتوصي WHO.');
    if (cs.ind === 'bfa' && r.m < 24) notes.push('تحت سنتين: BMI-for-age أقل استخدامًا، والمعتاد الاعتماد على Weight-for-length.');
    if (notes.length) h += '<div class="notes"><ul>' + notes.map(function (n) { return '<li>' + n + '</li>'; }).join('') + '</ul></div>';
    $('#c_verdict').innerHTML = h;
    buildShare();
  }

  function buildShare() {
    var r = cs.res, o = cs.input, ys = Math.floor(r.m / 12), ms = r.m % 12;
    var t = ['Dr Nermeen Clinic', (o.sex === 'boy' ? 'Boy' : 'Girl') + '، ' + (ys ? ys + ' سنة ' : '') + (ms ? ms + ' شهر' : (ys ? '' : '0 شهر')) + '، ' + o.weight + ' كجم، ' + o.height + ' سم'];
    SUM_ORDER.forEach(function (ind) {
      var x = r.results[ind];
      t.push(C.IND_NAME[ind] + ': ' + (x.available ? sgn(x.z) + ' SD — ' + x.cls.ar : 'غير متاح'));
    });
    t.push('(WHO Growth Standards)');
    shareText.child = t.join('\n');
  }

  /* ---------------- chart ---------------- */
  function niceStep(range, target) {
    var raw = range / target, p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p;
    return (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * p;
  }
  function drawChart(ind, sex, a, b, winId, childM, x) {
    var W = 400, H = 330, ml = 40, mr = 30, mt = 16, mb = 40;
    var steps = Math.max(40, Math.round((b - a) / (winId === 2 ? 1.5 : 0.5)));
    var cv = C.curves(ind, sex, a, b, steps);
    var L = cv.lines, ms = cv.ms;
    var lo = Math.min.apply(null, L[-3]), hi = Math.max.apply(null, L[3]);
    var inWin = childM >= a - 0.01 && childM <= b + 0.01;
    if (inWin) { lo = Math.min(lo, x.value); hi = Math.max(hi, x.value); }
    var pad = (hi - lo) * 0.04; lo -= pad; hi += pad;
    var step = niceStep(hi - lo, 6);
    var y0 = Math.floor(lo / step) * step, y1 = Math.ceil(hi / step) * step;
    var X = function (m) { return ml + (m - a) / (b - a) * (W - ml - mr); };
    var Y = function (v) { return mt + (1 - (v - y0) / (y1 - y0)) * (H - mt - mb); };
    var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + C.IND_NAME[ind] + '" style="font-family:var(--font)">';
    // grid + y ticks
    var dec = step < 1 ? 1 : 0;
    for (var v = y0; v <= y1 + 1e-9; v += step) {
      s += '<line x1="' + ml + '" x2="' + (W - mr) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" stroke="#e1eef5" stroke-width="1"/>' +
        '<text x="' + (ml - 5) + '" y="' + (Y(v) + 3.5) + '" font-size="10.5" fill="#4d6f84" text-anchor="end">' + (+v.toFixed(dec)) + '</text>';
    }
    // x ticks
    var xs = winId === 0 ? 3 : winId === 1 ? 6 : (ind === 'wfa' ? 12 : 24);
    for (var m = a; m <= b + 1e-9; m += xs) {
      var lab = winId === 0 ? m : (+(m / 12).toFixed(1));
      s += '<line x1="' + X(m) + '" x2="' + X(m) + '" y1="' + mt + '" y2="' + (H - mb) + '" stroke="#e8f1f6" stroke-width="1"/>' +
        '<text x="' + X(m) + '" y="' + (H - mb + 15) + '" font-size="10.5" fill="#4d6f84" text-anchor="middle">' + lab + '</text>';
    }
    s += '<text x="' + ((ml + W - mr) / 2) + '" y="' + (H - 6) + '" font-size="11" fill="#4d6f84" text-anchor="middle">Age (' + (winId === 0 ? 'months' : 'years') + ')</text>';
    s += '<text x="4" y="11" font-size="11" font-weight="700" fill="#1e6f9f">' + C.UNIT[ind] + '</text>';
    // bands
    var band = function (up, dn, fill, op) {
      var pts = ms.map(function (m, i) { return X(m) + ',' + Y(L[up][i]); }).concat(ms.slice().reverse().map(function (m, i) { return X(m) + ',' + Y(L[dn][ms.length - 1 - i]); }));
      return '<polygon points="' + pts.join(' ') + '" style="fill:' + fill + '" opacity="' + op + '"/>';
    };
    s += band(3, 2, '#ffe9b3', 0.55) + band(-2, -3, '#ffe9b3', 0.55) + band(2, -2, 'var(--band)', 0.75);
    // lines
    var line = function (z, col, w, dash) {
      var pts = ms.map(function (m, i) { return X(m).toFixed(1) + ',' + Y(L[z][i]).toFixed(1); }).join(' ');
      return '<polyline points="' + pts + '" fill="none" style="stroke:' + col + '" stroke-width="' + w + '"' + (dash ? ' stroke-dasharray="5 4"' : '') + ' stroke-linejoin="round"/>';
    };
    s += line(-1, '#7fb9d8', 1.2) + line(1, '#7fb9d8', 1.2) + line(-2, '#e08a00', 1.6) + line(2, '#e08a00', 1.6) +
      line(-3, '#c0392b', 1.6, true) + line(3, '#c0392b', 1.6, true) + line(0, 'var(--med)', 2.6);
    // z labels at right edge
    [-3, -2, -1, 0, 1, 2, 3].forEach(function (z) {
      var col = Math.abs(z) === 3 ? '#c0392b' : Math.abs(z) === 2 ? '#b86e00' : z === 0 ? 'var(--med)' : '#4d86a8';
      s += '<text x="' + (W - mr + 4) + '" y="' + (Y(L[z][ms.length - 1]) + 3.5) + '" font-size="10" font-weight="700" style="fill:' + col + '">' + (z > 0 ? '+' + z : z) + '</text>';
    });
    // child point
    if (inWin) {
      var px = X(childM), py = Y(x.value);
      s += '<line x1="' + px + '" x2="' + px + '" y1="' + py + '" y2="' + (H - mb) + '" style="stroke:var(--deep)" stroke-width="1" stroke-dasharray="3 3" opacity=".6"/>' +
        '<line x1="' + ml + '" x2="' + px + '" y1="' + py + '" y2="' + py + '" style="stroke:var(--deep)" stroke-width="1" stroke-dasharray="3 3" opacity=".6"/>' +
        '<circle cx="' + px + '" cy="' + py + '" r="8.5" fill="#fff" opacity=".9"/><circle cx="' + px + '" cy="' + py + '" r="6" style="fill:var(--deep)"/><circle cx="' + px + '" cy="' + py + '" r="2" fill="#fff"/>';
      var left = px > W * 0.62, above = py > mt + 30;
      var tx = left ? px - 12 : px + 12, ty = above ? py - 12 : py + 20;
      s += '<text x="' + tx + '" y="' + ty + '" font-size="12" font-weight="800" style="fill:var(--deep)" text-anchor="' + (left ? 'end' : 'start') + '" stroke="#fff" stroke-width="3" paint-order="stroke">Z ' + sgn(x.z) + '</text>';
    } else {
      s += '<text x="' + ((ml + W - mr) / 2) + '" y="' + (mt + 18) + '" font-size="12" fill="#7d5200" text-anchor="middle">سن الطفل خارج المدى المعروض — اختاري مدى تاني</text>';
    }
    return s + '</svg>';
  }

  /* ================= common ================= */
  $$('[data-reset]').forEach(function (b) {
    b.onclick = function () {
      var which = b.getAttribute('data-reset');
      if (which === 'adult') { $('#adultForm').reset(); syncPreg(); applyTheme(); $('#a_res').hidden = true; showErr($('#a_err'), []); }
      else { $('#childForm').reset(); cs.modeTouched = false; cs.res = null; $('#c_res').hidden = true; $('#c_mode_wrap').hidden = true; $('#c_sexseg').className = 'seg boy'; applyTheme(); showErr($('#c_err'), []); }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
  });
  $$('[data-share]').forEach(function (b) {
    b.onclick = function () {
      var t = shareText[b.getAttribute('data-share')];
      if (!t) return;
      if (navigator.share) { navigator.share({ text: t }).catch(function () {}); }
      else if (navigator.clipboard) { navigator.clipboard.writeText(t).then(function () { b.textContent = 'اتنسخت ✓'; setTimeout(function () { b.textContent = 'مشاركة النتيجة (نص)'; }, 1800); }); }
    };
  });

  var fontSel = $('#fontSel');
  fontSel.value = document.documentElement.getAttribute('data-font') || 'cairo';
  fontSel.onchange = function () {
    document.documentElement.setAttribute('data-font', fontSel.value);
    try { localStorage.setItem('nc_font', fontSel.value); } catch (e) {}
  };

  $('#ver').textContent = VERSION; $('#dataDate').textContent = DATA_DATE;
  $('#aboutBtn').onclick = function () { $('#about').showModal(); };
  $('#aboutClose').onclick = function () { $('#about').close(); };

  /* ================= PWA ================= */
  var deferred = null;
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); deferred = e; $('#install').hidden = false; });
  $('#install').onclick = function () { if (deferred) { deferred.prompt(); deferred = null; $('#install').hidden = true; } };
  window.addEventListener('appinstalled', function () { $('#install').hidden = true; });

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').then(function (reg) {
      reg.addEventListener('updatefound', function () {
        var nw = reg.installing;
        if (!nw) return;
        nw.addEventListener('statechange', function () {
          if (nw.state === 'installed' && navigator.serviceWorker.controller) $('#toast').hidden = false;
        });
      });
      document.addEventListener('visibilitychange', function () { if (!document.hidden) reg.update().catch(function () {}); });
    }).catch(function () {});
    $('#reload').onclick = function () { location.reload(); };
  }
})();
