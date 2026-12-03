// node tests/test_core.js  — validates data.js + core.js against the official WHO tables
const fs = require('fs'), vm = require('vm'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..');
const ctx = {};
vm.runInNewContext(fs.readFileSync(path.join(root, 'data.js'), 'utf8') + ';this.WHO=WHO;', ctx);
const C = require(path.join(root, 'core.js'))(ctx.WHO);
let pass = 0, fail = 0;
function t(name, fn) { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', name, '\n   ', e.message); } }
const near = (a, b, tol, msg) => assert(Math.abs(a - b) <= tol, (msg || '') + ' got ' + a + ' expected ' + b);

// 1) every sampled WHO table value (SD-3..SD+3) is reproduced from L/M/S in the app
const chk = JSON.parse(fs.readFileSync(path.join(__dirname, 'who_check.json'), 'utf8'));
t('WHO table SD columns reproduced (' + chk.length + ' rows x 7 z-values)', () => {
  let worst = 0;
  chk.forEach(r => {
    const p = C.lms(r.ind, r.sex, r.m);
    assert(p, 'no lms for ' + JSON.stringify(r));
    Object.keys(r.exp).forEach(z => {
      const v = C.xAtZ(p, +z), e = r.exp[z];
      const rel = Math.abs(v - e) / e;
      worst = Math.max(worst, rel);
      assert(rel < 0.0006, r.ind + ' ' + r.sex + ' ' + r.kind + ' key=' + r.key + ' z=' + z + ' got ' + v + ' exp ' + e);
    });
  });
  console.log('   worst relative diff vs WHO table:', (worst * 100).toFixed(4) + '%');
});

// 2) round trip
t('z(x(z)) = z', () => {
  ['wfa', 'hfa', 'bfa'].forEach(ind => ['boy', 'girl'].forEach(sex => [0, 3, 12, 30, 59, 61, 90, 119, 150, 200, 228].forEach(m => {
    if (ind === 'wfa' && m > 120) return;
    const p = C.lms(ind, sex, m);
    [-3, -2, -1, 0, 1, 2, 3].forEach(z => near(C.zScore(ind, sex, m, C.xAtZ(p, z)), z, 1e-6, ind + sex + m));
  })));
});

// 3) WHO known medians (published chart values)
t('boy 12m weight median ~9.6 kg', () => near(C.zScore('wfa', 'boy', 12, 9.6479), 0, 0.02));
t('girl 12m weight median ~8.9 kg', () => near(C.zScore('wfa', 'girl', 12, 8.9481), 0, 0.02));
t('boy 12m length median ~75.7 cm', () => near(C.zScore('hfa', 'boy', 12, 75.7), 0, 0.03));
t('boy newborn weight median 3.35', () => near(C.zScore('wfa', 'boy', 0, 3.3464), 0, 0.001));
t('girl 5y (60m) height median ~109.4', () => near(C.zScore('hfa', 'girl', 60, 109.4), 0, 0.06));
t('boy 19y BMI median 22.19 (WHO 2007 table)', () => { const p = C.lms('bfa', 'boy', 228); near(p.M, 22.19, 0.02); });

// 4) tail extrapolation continuous at +-3 (wfa/bfa)
t('tail continuity', () => {
  const p = C.lms('wfa', 'boy', 24);
  const a = C.zScore('wfa', 'boy', 24, C.xAtZ(p, 3) * 0.99999), b = C.zScore('wfa', 'boy', 24, C.xAtZ(p, 3) * 1.00001);
  near(a, 3, 0.01); near(b, 3, 0.01);
  assert(C.zScore('wfa', 'boy', 24, C.xAtZ(p, 3) * 1.3) > 3);
});

// 5) classification
const cls = (ind, m, z) => C.classify(ind, m, z).id;
t('hfa classes', () => { assert.equal(cls('hfa', 30, -3.5), 'sev_stunt'); assert.equal(cls('hfa', 30, -2.5), 'stunt'); assert.equal(cls('hfa', 30, 0), 'normal'); assert.equal(cls('hfa', 30, 2.5), 'tall'); assert.equal(cls('hfa', 30, 3.5), 'vtall'); });
t('bfa classes <5y', () => { assert.equal(cls('bfa', 30, -3.5), 'sev_thin'); assert.equal(cls('bfa', 30, -2.5), 'thin'); assert.equal(cls('bfa', 30, 0), 'normal'); assert.equal(cls('bfa', 30, 1.5), 'risk'); assert.equal(cls('bfa', 30, 2.5), 'over'); assert.equal(cls('bfa', 30, 3.5), 'obese'); });
t('bfa classes 5-19y', () => { assert.equal(cls('bfa', 100, 1.5), 'over'); assert.equal(cls('bfa', 100, 2.5), 'obese'); assert.equal(cls('bfa', 100, 1.0001), 'over'); assert.equal(cls('bfa', 100, 0.99), 'normal'); });
t('wfa classes', () => { assert.equal(cls('wfa', 30, -3.5), 'sev_under'); assert.equal(cls('wfa', 30, -2.5), 'under'); assert.equal(cls('wfa', 30, 0), 'normal'); assert.equal(cls('wfa', 30, 2.5), 'over'); });

// 6) child() end to end
t('child: normal boy 12m 9.6kg 75.7cm', () => {
  const r = C.child({ sex: 'boy', years: 1, months: 0, weight: 9.6, height: 75.7, mode: 'lying' });
  assert.equal(r.errors.length, 0);
  ['wfa', 'hfa', 'bfa'].forEach(k => assert.equal(r.results[k].cls.lvl, 'ok', k));
});
t('child: stunted + thin girl 3y 10kg 85cm', () => {
  const r = C.child({ sex: 'girl', years: 3, months: 0, weight: 10, height: 85, mode: 'standing' });
  assert(r.results.hfa.z < -2, 'hfa z ' + r.results.hfa.z);
  assert(r.results.wfa.z < -2, 'wfa z ' + r.results.wfa.z);
});
t('child: obese boy 8y 50kg 130cm', () => {
  const r = C.child({ sex: 'boy', years: 8, months: 0, weight: 50, height: 130 });
  assert.equal(r.results.bfa.cls.id, 'obese', 'z ' + r.results.bfa.z);
});
t('child: tall girl 10y 150cm', () => {
  const r = C.child({ sex: 'girl', years: 10, months: 0, weight: 42, height: 156 });
  assert(r.results.hfa.z > 2, 'z ' + r.results.hfa.z);
});
t('child: wfa unavailable after 10y', () => {
  const r = C.child({ sex: 'boy', years: 12, months: 0, weight: 40, height: 150 });
  assert.equal(r.results.wfa.available, false); assert.equal(r.results.hfa.available, true);
});
t('child: standing under 2y adds 0.7', () => {
  const a = C.child({ sex: 'boy', years: 1, months: 0, weight: 9, height: 75, mode: 'lying' });
  const b = C.child({ sex: 'boy', years: 1, months: 0, weight: 9, height: 75, mode: 'standing' });
  near(b.heightUsed - a.heightUsed, 0.7, 1e-9);
});
t('child: validation', () => {
  assert(C.child({ sex: 'boy', years: 20, months: 0, weight: 40, height: 150 }).errors.length > 0);
  assert(C.child({ sex: 'boy', years: 2, months: 12, weight: 10, height: 80 }).errors.length > 0);
  assert(C.child({ sex: 'boy', years: 2, months: 0, weight: 0, height: 80 }).errors.length > 0);
});
t('child: implausible flag', () => {
  const r = C.child({ sex: 'boy', years: 2, months: 0, weight: 60, height: 85 });
  assert.equal(r.results.wfa.suspect, true);
});

// 7) adults
t('adult male 30y 80kg 180cm moderate', () => {
  const r = C.adult({ sex: 'male', age: 30, weight: 80, height: 180, activity: 'mod', rate: 0.5 });
  near(r.bmi, 24.69, 0.01); near(r.bmr, 1780, 0.01); near(r.tdee, 2759, 0.5);
  assert.equal(r.cat.ar, 'وزن طبيعي'); assert.equal(r.loss.kcal, 2210);
});
t('adult female 40y 90kg 160cm light', () => {
  const r = C.adult({ sex: 'female', age: 40, weight: 90, height: 160, activity: 'light', rate: 0.5 });
  near(r.bmi, 35.16, 0.01); near(r.bmr, 1539, 0.01); near(r.tdee, 2116.1, 0.2);
  assert.equal(r.loss.kcal, 1570); near(r.loss.target, 63.74, 0.02); near(r.loss.weeks, (90 - 63.744) / 0.5, 1.2);
  assert.equal(r.cat.ar, 'سمنة درجة تانية');
});
t('adult floor 1200 kcal', () => {
  const r = C.adult({ sex: 'female', age: 30, weight: 50, height: 160, activity: 'sed', rate: 0.5 });
  assert.equal(r.loss.kcal, 1200); assert(r.loss.limited); assert(r.loss.rateActual < 0.3);
});
t('adult underweight no loss calories', () => {
  const r = C.adult({ sex: 'female', age: 25, weight: 45, height: 165, activity: 'light', rate: 0.5 });
  assert.equal(r.loss, null); assert(r.notes.length > 0);
});
t('adult pregnant no loss calories', () => {
  const r = C.adult({ sex: 'female', age: 28, weight: 85, height: 160, activity: 'light', rate: 0.5, pregnant: true });
  assert.equal(r.loss, null);
});
t('adult < 18 refused', () => assert(C.adult({ sex: 'male', age: 16, weight: 60, height: 170, activity: 'mod' }).errors.length > 0));
t('adult custom target', () => {
  const r = C.adult({ sex: 'male', age: 40, weight: 100, height: 175, activity: 'light', rate: 0.5, target: 85 });
  assert.equal(r.loss.target, 85); assert(r.loss.weeks > 20 && r.loss.weeks < 40);
});
t('adult bmi categories', () => { [[15, 'نحافة شديدة'], [17.2, 'نحافة خفيفة'], [22, 'وزن طبيعي'], [27, 'زيادة وزن'], [32, 'سمنة درجة أولى'], [37, 'سمنة درجة تانية'], [42, 'سمنة درجة تالتة']].forEach(([b, a]) => assert.equal(C.bmiCategory(b).ar, a, b)); });

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
