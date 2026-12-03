/* Dr Nermeen Clinic — calculation core (no DOM).
 * WHO growth LMS (2006 standards 0-5y, 2007 reference 5-19y) + adult BMI / calories.
 * Used by the app (browser) and by tests/ (node).  NermeenCore(WHO) -> API.
 */
(function (root) {
  'use strict';

  var DAY = 30.4375; // days per month (WHO convention)
  var STD_MAX_DAY = 1856; // last day in the 0-5y tables
  var REF_START = 61; // first month in the 5-19y tables
  var WFA_REF_LAST = 120; // weight-for-age reference stops at 10 years
  var REF_LAST = 228; // 19 years

  function create(WHO) {
    function sexKey(s) {
      return s === 'boy' || s === 'boys' || s === 'male' ? 'boys' : 'girls';
    }

    function interp(t, idx) {
      var n = t.M.length;
      var i0 = Math.floor(idx);
      if (i0 < 0) i0 = 0;
      if (i0 > n - 1) i0 = n - 1;
      var i1 = Math.min(i0 + 1, n - 1);
      var f = idx - i0;
      if (f < 0) f = 0;
      return {
        L: t.L[i0] + (t.L[i1] - t.L[i0]) * f,
        M: t.M[i0] + (t.M[i1] - t.M[i0]) * f,
        S: t.S[i0] + (t.S[i1] - t.S[i0]) * f
      };
    }

    /** LMS at age m (months, may be fractional). null if the indicator has no data there. */
    function lms(ind, sex, m) {
      var d = WHO[ind][sexKey(sex)];
      if (m < REF_START) {
        var day = Math.min(STD_MAX_DAY, Math.max(0, m * DAY));
        return interp(d.std, day);
      }
      var last = ind === 'wfa' ? WFA_REF_LAST : REF_LAST;
      if (m > last) return null;
      return interp(d.ref, m - REF_START);
    }

    function xAtZ(p, z) {
      return p.L === 0 ? p.M * Math.exp(p.S * z) : p.M * Math.pow(1 + p.L * p.S * z, 1 / p.L);
    }

    /** WHO z-score. Weight-for-age and BMI-for-age use the WHO tail adjustment beyond +-3. */
    function zScore(ind, sex, m, x) {
      var p = lms(ind, sex, m);
      if (!p) return null;
      var z = p.L === 0 ? Math.log(x / p.M) / p.S : (Math.pow(x / p.M, p.L) - 1) / (p.L * p.S);
      if ((ind === 'wfa' || ind === 'bfa') && Math.abs(z) > 3) {
        if (z > 3) {
          var s3 = xAtZ(p, 3);
          z = 3 + (x - s3) / (s3 - xAtZ(p, 2));
        } else {
          var n3 = xAtZ(p, -3);
          z = -3 + (x - n3) / (xAtZ(p, -2) - n3);
        }
      }
      return z;
    }

    function cdf(z) {
      // Abramowitz-Stegun 7.1.26 via erf
      var t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2);
      var y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-z * z / 2);
      return z >= 0 ? 0.5 * (1 + y) : 0.5 * (1 - y);
    }

    function classify(ind, m, z) {
      if (ind === 'hfa') {
        if (z < -3) return { id: 'sev_stunt', ar: 'قِصَر قامة شديد', en: 'Severely stunted', lvl: 'bad' };
        if (z < -2) return { id: 'stunt', ar: 'قصير القامة', en: 'Stunted', lvl: 'warn' };
        if (z > 3) return { id: 'vtall', ar: 'طويل جدًا (يُراجَع لو مفرط)', en: 'Very tall', lvl: 'info' };
        if (z > 2) return { id: 'tall', ar: 'طويل القامة', en: 'Tall', lvl: 'info' };
        return { id: 'normal', ar: 'طول طبيعي', en: 'Normal height', lvl: 'ok' };
      }
      if (ind === 'wfa') {
        if (z < -3) return { id: 'sev_under', ar: 'وزن ناقص بشدة', en: 'Severely underweight', lvl: 'bad' };
        if (z < -2) return { id: 'under', ar: 'وزن ناقص', en: 'Underweight', lvl: 'warn' };
        if (z > 2) return { id: 'over', ar: 'وزن زائد (يُؤكَّد بـ BMI-for-age)', en: 'Overweight', lvl: 'warn' };
        if (z > 1) return { id: 'normal_hi', ar: 'طبيعي (في الحد الأعلى)', en: 'Normal (upper range)', lvl: 'ok' };
        return { id: 'normal', ar: 'وزن طبيعي', en: 'Normal weight', lvl: 'ok' };
      }
      // bfa
      if (z < -3) return { id: 'sev_thin', ar: 'نحافة شديدة', en: 'Severe thinness', lvl: 'bad' };
      if (z < -2) return { id: 'thin', ar: 'نحيف', en: 'Thinness', lvl: 'warn' };
      if (m <= 60) {
        if (z > 3) return { id: 'obese', ar: 'سمنة (Obese)', en: 'Obese', lvl: 'bad' };
        if (z > 2) return { id: 'over', ar: 'زيادة وزن (Overweight)', en: 'Overweight', lvl: 'warn' };
        if (z > 1) return { id: 'risk', ar: 'معرّض لزيادة الوزن', en: 'Possible risk of overweight', lvl: 'info' };
      } else {
        if (z > 2) return { id: 'obese', ar: 'سمنة (Obesity)', en: 'Obesity', lvl: 'bad' };
        if (z > 1) return { id: 'over', ar: 'زيادة وزن (Overweight)', en: 'Overweight', lvl: 'warn' };
      }
      return { id: 'normal', ar: 'BMI طبيعي', en: 'Normal', lvl: 'ok' };
    }

    /** WHO flexible-exclusion ranges: values outside are most likely measurement/entry errors. */
    function implausible(ind, z) {
      if (ind === 'hfa') return z < -6 || z > 6;
      if (ind === 'wfa') return z < -6 || z > 5;
      return z < -5 || z > 5;
    }

    var IND_NAME = { wfa: 'Weight-for-age', hfa: 'Height-for-age', bfa: 'BMI-for-age' };
    var UNIT = { wfa: 'kg', hfa: 'cm', bfa: 'kg/m²' };

    function round(x, d) {
      var k = Math.pow(10, d);
      return Math.round(x * k) / k;
    }

    /** Child assessment.  o = {sex:'boy'|'girl', years, months, weight(kg), height(cm), mode:'lying'|'standing'|null} */
    function child(o) {
      var errors = [];
      var years = +o.years || 0, mon = +o.months || 0;
      var w = +o.weight, h = +o.height;
      var m = years * 12 + mon;
      if (!(years >= 0 && years <= 19) || !(mon >= 0 && mon <= 11)) errors.push('العمر لازم يكون من 0 لحد 19 سنة (والشهور من 0 لـ 11).');
      else if (m > REF_LAST) errors.push('منحنيات WHO بتنتهي عند 19 سنة.');
      if (!(w >= 1 && w <= 200)) errors.push('الوزن لازم يكون بين 1 و200 كجم.');
      if (!(h >= 30 && h <= 220)) errors.push('الطول لازم يكون بين 30 و220 سم.');
      if (errors.length) return { errors: errors };

      var adj = 0;
      if (m <= 60 && o.mode) {
        if (m < 24 && o.mode === 'standing') adj = 0.7; // WHO: length (lying) is 0.7 cm more than standing height
        if (m >= 24 && o.mode === 'lying') adj = -0.7;
      }
      var hh = h + adj;
      var bmi = w / Math.pow(hh / 100, 2);
      var vals = { wfa: w, hfa: hh, bfa: bmi };
      var res = {};
      ['wfa', 'hfa', 'bfa'].forEach(function (ind) {
        if (ind === 'wfa' && m > WFA_REF_LAST) {
          res[ind] = { available: false, reason: 'Weight-for-age في منحنيات WHO متاح لحد 10 سنين بس — بعد كده استخدمي BMI-for-age.' };
          return;
        }
        var z = zScore(ind, o.sex, m, vals[ind]);
        res[ind] = {
          available: true, value: vals[ind], z: z, pct: cdf(z) * 100,
          cls: classify(ind, m, z), suspect: implausible(ind, z)
        };
      });
      return { errors: [], m: m, bmi: bmi, heightUsed: hh, heightAdj: adj, results: res };
    }

    /** Curves for the chart: z = -3..+3 between months m0 and m1 */
    function curves(ind, sex, m0, m1, steps) {
      var zs = [-3, -2, -1, 0, 1, 2, 3];
      var ms = [], lines = {};
      zs.forEach(function (z) { lines[z] = []; });
      for (var i = 0; i <= steps; i++) {
        var m = m0 + (m1 - m0) * i / steps;
        var p = lms(ind, sex, m);
        if (!p) continue;
        ms.push(m);
        zs.forEach(function (z) { lines[z].push(xAtZ(p, z)); });
      }
      return { ms: ms, lines: lines };
    }

    // ---------------- Adults ----------------
    var ACTIVITY = { sed: 1.2, light: 1.375, mod: 1.55, high: 1.725 };

    function bmiCategory(b) {
      if (b < 16) return { ar: 'نحافة شديدة', en: 'Severe thinness', lvl: 'bad' };
      if (b < 17) return { ar: 'نحافة متوسطة', en: 'Moderate thinness', lvl: 'warn' };
      if (b < 18.5) return { ar: 'نحافة خفيفة', en: 'Mild thinness', lvl: 'warn' };
      if (b < 25) return { ar: 'وزن طبيعي', en: 'Normal', lvl: 'ok' };
      if (b < 30) return { ar: 'زيادة وزن', en: 'Overweight (pre-obese)', lvl: 'warn' };
      if (b < 35) return { ar: 'سمنة درجة أولى', en: 'Obesity class I', lvl: 'bad' };
      if (b < 40) return { ar: 'سمنة درجة تانية', en: 'Obesity class II', lvl: 'bad' };
      return { ar: 'سمنة درجة تالتة', en: 'Obesity class III', lvl: 'bad' };
    }

    /** o = {sex:'male'|'female', age, weight, height, activity, rate(kg/week), target(kg|null), pregnant(bool)} */
    function adult(o) {
      var errors = [];
      var age = +o.age, w = +o.weight, h = +o.height;
      if (!(age >= 18 && age <= 110)) errors.push(age < 18 ? 'تحت 18 سنة استخدمي تبويب «CHILD» (منحنيات WHO).' : 'العمر لازم يكون بين 18 و110 سنة.');
      if (!(w >= 25 && w <= 350)) errors.push('الوزن لازم يكون بين 25 و350 كجم.');
      if (!(h >= 120 && h <= 230)) errors.push('الطول لازم يكون بين 120 و230 سم.');
      if (errors.length) return { errors: errors };

      var male = o.sex === 'male';
      var hm = h / 100;
      var bmi = w / (hm * hm);
      var cat = bmiCategory(bmi);
      var lo = 18.5 * hm * hm, hi = 24.9 * hm * hm;
      var bmr = 10 * w + 6.25 * h - 5 * age + (male ? 5 : -161); // Mifflin-St Jeor
      var af = ACTIVITY[o.activity] || ACTIVITY.light;
      var tdee = bmr * af;
      var notes = [];
      var out = {
        errors: [], bmi: bmi, cat: cat, healthy: { lo: lo, hi: hi },
        bmr: bmr, tdee: tdee, factor: af, loss: null, notes: notes
      };

      if (age >= 65) notes.push('فوق 65 سنة: الـ BMI لوحده مش كفاية (كتلة العضلات مهمة)، ونقص الوزن يتم بحذر ومتابعة.');

      var floor = male ? 1500 : 1200;
      if (o.pregnant && !male) {
        notes.push('حامل أو مرضعة: مفيش حساب سعرات لنقص الوزن. المتابعة الطبية للتغذية هي المرجع.');
        return out;
      }
      if (bmi < 18.5) {
        notes.push('الـ BMI تحت 18.5: مفيش حساب لنقص الوزن. السعرات المحسوبة (TDEE) هي للحفاظ على الوزن.');
        return out;
      }

      var rate = +o.rate || 0.5;
      var wantedDef = rate * 7700 / 7; // ~7700 kcal per kg of body weight change
      var goalKcal = tdee - wantedDef;
      var limited = false;
      if (goalKcal < floor) { goalKcal = Math.min(floor, tdee); limited = true; }
      var def = tdee - goalKcal;
      var actualRate = def * 7 / 7700;

      var target = null;
      if (o.target !== null && o.target !== undefined && o.target !== '' && +o.target > 0) {
        target = +o.target;
        if (target >= w) { notes.push('الوزن المستهدف أكبر من أو يساوي الوزن الحالي — اتجاهلناه.'); target = null; }
        else if (target < lo) notes.push('الوزن المستهدف أقل من الحد الصحي (BMI 18.5 = ' + Math.round(lo) + ' كجم).');
      } else if (bmi >= 25) {
        target = hi;
      }
      var weeks = null;
      if (target !== null && actualRate > 0.01) weeks = (w - target) / actualRate;

      if (bmi < 25) notes.push('الوزن في المعدل الطبيعي، ونقص الوزن مش مطلوب غالبًا. الحساب ده للمعلومة.');
      if (limited) notes.push('السعرات المطلوبة نزلت تحت الحد الأدنى الآمن (' + floor + ' كالوري)، فاتثبّتت عليه. معدل النزول الفعلي أقل من المطلوب.');
      if (def <= 0) notes.push('مفيش عجز ممكن من غير النزول تحت الحد الآمن.');

      out.loss = {
        rateWanted: rate, kcal: Math.round(goalKcal / 10) * 10, deficit: Math.round(def), rateActual: actualRate,
        floor: floor, limited: limited, target: target, weeks: weeks, targetAuto: !(o.target > 0)
      };
      return out;
    }

    return {
      DAY: DAY, lms: lms, xAtZ: xAtZ, zScore: zScore, cdf: cdf, classify: classify, implausible: implausible,
      child: child, curves: curves, adult: adult, bmiCategory: bmiCategory, round: round,
      IND_NAME: IND_NAME, UNIT: UNIT, ACTIVITY: ACTIVITY, WFA_REF_LAST: WFA_REF_LAST, REF_LAST: REF_LAST
    };
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = create;
  else root.NermeenCore = create;
})(typeof self !== 'undefined' ? self : this);
