'use strict';
/* ============================================================================
 * 萤潮 · 粒子流场实验室 —— 独立复算 verify.cjs（Node 内置模块，零第三方依赖）
 * 运行：node verify.cjs
 * ----------------------------------------------------------------------------
 * 独立性说明：
 *   · 本文件自带一套 PRNG、格点哈希、值噪声、流场、指针力、步进、校验和与参数钳制
 *     实现（makeRng / makeField / TwinSim / twinNormalize），只依据 brief.md 与
 *     core.js 文件头写明的「口径」重新编码，不复制 core.js 的函数体，复算器自身的
 *     计算也从不把 core.js 的返回值当作输入；
 *   · core.js 在本文件中只作为「被比对对象」：flowAt / normalizeParams / createSim /
 *     step / checksum / stats 的输出仅拿来与独立结果逐项比对；
 *   · data.js 只作为「被核对的数据」（预设参数与 verified 表值）；
 *   · 复算器在数值写法上刻意与内核不同（如插值写成 a·(1−t)+b·t 而非 a+(b−a)·t），
 *     因此两者只会在浮点末位有 ~1e-12 级差异；校验和按 1/8 像素量化后比对，
 *     平均速率 / 能量按容差比对。
 * ========================================================================== */
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const CORE = require('./core.js');
const DATA = require('./data.js');

let passed = 0;
function check(cond, msg) {
  assert.ok(cond, '独立复算失败: ' + msg);
  passed++;
}
function checkClose(actual, expect, tol, msg) {
  assert.ok(Math.abs(actual - expect) <= tol,
    '独立复算失败: ' + msg + '（实际 ' + actual + '，期望 ' + expect + ' ± ' + tol + '）');
  passed++;
  return Math.abs(actual - expect);
}
function head(s) { console.log('\n' + s); }

/* ==========================================================================
 * 一、独立实现（Twin）
 * ========================================================================== */

/* 1.1 确定性 PRNG：mulberry32 语义（32 位种子 → [0,1)） */
function makeRng(seed) {
  let s = seed >>> 0;
  return function next() {
    s = (s + 0x6d2b79f5) >>> 0;
    const a = Math.imul(s ^ (s >>> 15), s | 1);
    const b = Math.imul(a ^ (a >>> 7), a | 61);
    const c = (a + b) ^ a;
    return ((c ^ (c >>> 14)) >>> 0) / 4294967296;
  };
}

/* 1.2 流场：周期性值噪声势函数 ψ 的旋度 + 绕 (800,450) 的 Rankine 涡旋
 *     所有常数按口径重新敲入（不读取 core.js 的导出常量） */
function makeField(seed) {
  const W = 1600, H = 900, GAIN = 12000, TANG = 170, CORE_R = 100;
  const saltA = ((seed | 0) ^ 0x5bd1e995) | 0;
  const saltB = ((seed | 0) + 0x1b873593) | 0;

  function wrap(v, n) { return ((v % n) + n) % n; }

  /* 格点哈希（两个 32 位整数 + 盐 → [0,1)） */
  function grid(i, j, salt) {
    let h = Math.imul(i | 0, 0x27d4eb2d) ^ Math.imul(j | 0, 0x165667b1) ^ Math.imul(salt | 0, 0x9e3779b1);
    h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
    h = h ^ (h >>> 16);
    return (h >>> 0) / 4294967296;
  }

  /* 五次平滑曲线 */
  function fade(t) { return t * t * t * (t * (t * 6 - 15) + 10); }

  /* 双线性 + 平滑权重的周期性值噪声；这里刻意写成 a·(1−t)+b·t 的加权和形式 */
  function noise(u, v, salt, periodX, periodY) {
    const ci = Math.floor(u), cj = Math.floor(v);
    const su = fade(u - ci), sv = fade(v - cj);
    const i0 = wrap(ci, periodX), i1 = wrap(ci + 1, periodX);
    const j0 = wrap(cj, periodY), j1 = wrap(cj + 1, periodY);
    const row0 = grid(i0, j0, salt) * (1 - su) + grid(i1, j0, salt) * su;
    const row1 = grid(i0, j1, salt) * (1 - su) + grid(i1, j1, salt) * su;
    return row0 * (1 - sv) + row1 * sv;
  }

  function potential(x, y) {
    return noise(x / 100, y / 100, saltA, 16, 9) + 0.35 * noise(x / 50, y / 50, saltB, 32, 18);
  }

  /* 速度场（px/s） */
  function flow(x, y, flowStrength, swirl) {
    // 中心差分求梯度（步长 1px）
    const dpsi_dx = (potential(x + 1, y) - potential(x - 1, y)) / 2;
    const dpsi_dy = (potential(x, y + 1) - potential(x, y - 1)) / 2;
    const cw = flowStrength * GAIN * (1 - swirl);
    let fx = cw * dpsi_dy;
    let fy = -cw * dpsi_dx;
    if (swirl > 0) {
      const ox = x - W / 2, oy = y - H / 2;
      const r = Math.sqrt(ox * ox + oy * oy);
      const swirlK = flowStrength * TANG * swirl / (r > CORE_R ? r : CORE_R);
      fx += -oy * swirlK;
      fy += ox * swirlK;
    }
    return { x: fx, y: fy };
  }

  return { flow, potential };
}

/* 1.3 参数钳制（按口径独立重写） */
const SPEC = [
  ['particleCount',   'int',  60, 600, 240],
  ['flowStrength',    'num',  0, 2, 1],
  ['swirl',           'num',  0, 1, 0.3],
  ['damping',         'num',  0, 0.1, 0.01],
  ['attractor',       'enum', ['off', 'attract', 'repel'], null, 'off'],
  ['pointerX',        'num',  0, 1600, 800],
  ['pointerY',        'num',  0, 900, 450],
  ['pointerStrength', 'num',  0, 1, 0.6],
  ['trailLength',     'int',  0, 80, 28],
  ['colorMode',       'enum', ['speed', 'angle', 'life'], null, 'speed']
];
const SPEC_KEYS = SPEC.map(s => s[0]);

function twinNormalize(patch, base) {
  const out = {};
  for (const row of SPEC) {
    const key = row[0], kind = row[1], a = row[2], b = row[3], def = row[4];
    const fallback = base && Object.prototype.hasOwnProperty.call(base, key) ? base[key] : def;
    if (!patch || !Object.prototype.hasOwnProperty.call(patch, key)) { out[key] = fallback; continue; }
    const v = patch[key];
    if (kind === 'enum') { out[key] = a.indexOf(v) >= 0 ? v : fallback; continue; }
    if (typeof v !== 'number' || !isFinite(v)) { out[key] = fallback; continue; }
    let x = kind === 'int' ? Math.round(v) : v;
    if (x < a) x = a;
    if (x > b) x = b;
    out[key] = x;
  }
  return out;
}

/* 1.4 独立步进器 */
class TwinSim {
  constructor(seed, params) {
    this.seed = seed;
    this.p = twinNormalize(params, null);       // 独立钳制，不依赖 core
    this.field = makeField(seed);
    this.n = this.p.particleCount;
    this.steps = 0;
    this.x = new Float64Array(this.n);
    this.y = new Float64Array(this.n);
    this.vx = new Float64Array(this.n);
    this.vy = new Float64Array(this.n);
    const rng = makeRng(seed);
    for (let i = 0; i < this.n; i++) {
      this.x[i] = rng() * 1600;
      this.y[i] = rng() * 900;
      this.vx[i] = (rng() * 2 - 1) * 40;
      this.vy[i] = (rng() * 2 - 1) * 40;
    }
  }

  /* 指针加速度（环面最短位移 + 1/(1+(r/230)²) 衰减） */
  pointerAccel(x, y, p) {
    const mode = p.attractor;
    if (mode !== 'attract' && mode !== 'repel') return null;
    let dx = x - p.pointerX, dy = y - p.pointerY;
    if (dx > 800) dx -= 1600; else if (dx < -800) dx += 1600;
    if (dy > 450) dy -= 900; else if (dy < -450) dy += 900;
    const r2 = dx * dx + dy * dy;
    const r = Math.sqrt(r2);
    if (r < 1e-9) return { ax: 0, ay: 0 };
    const falloff = 1 / (1 + r2 / (230 * 230));
    const mag = 2400 * p.pointerStrength * falloff;
    const sgn = mode === 'attract' ? -1 : 1;
    return { ax: sgn * mag * dx / r, ay: sgn * mag * dy / r };
  }

  step() {
    const p = this.p, dt = 1 / 60, damp = 1 - p.damping;
    for (let i = 0; i < this.n; i++) {
      let x = this.x[i], y = this.y[i], vx = this.vx[i], vy = this.vy[i];
      const f = this.field.flow(x, y, p.flowStrength, p.swirl);
      // ① 向流场速度松弛
      vx = vx + (f.x - vx) * 0.1;
      vy = vy + (f.y - vy) * 0.1;
      // ② 指针力
      const a = this.pointerAccel(x, y, p);
      if (a) { vx += a.ax * dt; vy += a.ay * dt; }
      // ③ 阻尼
      vx = vx * damp;
      vy = vy * damp;
      // ④ 推进
      x = x + vx * dt;
      y = y + vy * dt;
      // ⑤ 环面回绕
      if (x >= 1600) x -= 1600; else if (x < 0) x += 1600;
      if (y >= 900) y -= 900; else if (y < 0) y += 900;
      this.x[i] = x; this.y[i] = y; this.vx[i] = vx; this.vy[i] = vy;
    }
    this.steps += 1;
  }

  /* 位置校验和：量化到 1/8 像素 + FNV-1a 风格混洗（口径见 core.js 文件头） */
  hash() {
    let h = 0x811c9dc5;
    for (let i = 0; i < this.n; i++) {
      const qx = Math.round(this.x[i] * 8) & 0xffff;
      const qy = Math.round(this.y[i] * 8) & 0xffff;
      h = Math.imul(h ^ qx, 0x01000193);
      h = Math.imul(h ^ qy, 0x01000193);
      h = (h ^ (h >>> 15)) >>> 0;
    }
    return h >>> 0;
  }

  speedStats() {
    let sum = 0, energy = 0, inb = 0;
    for (let i = 0; i < this.n; i++) {
      const vx = this.vx[i], vy = this.vy[i];
      const s2 = vx * vx + vy * vy;
      sum += Math.sqrt(s2);
      energy += s2;
      if (this.x[i] >= 0 && this.x[i] < 1600 && this.y[i] >= 0 && this.y[i] < 900) inb++;
    }
    return { meanSpeed: sum / this.n, energy, inBounds: inb };
  }
}

function hex32(n) { return '0x' + (n >>> 0).toString(16).padStart(8, '0'); }

/* ==========================================================================
 * 二、核对流程
 * ========================================================================== */
const CHECKPOINTS = [1, 30, 60, 120];
const results = [];
let maxMeanDiff = 0, maxEnergyDiff = 0;

console.log('萤潮 · 粒子流场实验室 —— 独立复算（verify.cjs）');
console.log('复算器自带 PRNG / 值噪声 / 流场 / 指针力 / 步进 / 校验和；仅把 core.js 与 data.js 当作被比对对象。');

/* ---------- [1] data.js 数据一致性 ---------- */
head('[1] 数据一致性（data.js）');
{
  check(Array.isArray(DATA.PRESETS) && DATA.PRESETS.length === 3, 'data.js 含 3 个预设');
  check(DATA.PRESETS.map(p => p.id).join(',') === 'yingchao,vortex,erosion', '预设 id 顺序为 yingchao, vortex, erosion');
  check(new Set(DATA.PRESETS.map(p => p.name)).size === 3, '3 个预设名称互不相同');
  check(DATA.PRESETS.map(p => p.hotkey).join('') === '123', '快捷键依次为 1 / 2 / 3');
  for (const preset of DATA.PRESETS) {
    const keys = Object.keys(preset.params);
    check(keys.length === SPEC_KEYS.length && SPEC_KEYS.every(k => keys.indexOf(k) >= 0),
      preset.name + '：参数键恰为 10 个约定键');
    let allInRange = true;
    for (const row of SPEC) {
      const key = row[0], kind = row[1], a = row[2], b = row[3];
      const v = preset.params[key];
      if (kind === 'enum') { if (a.indexOf(v) < 0) allInRange = false; continue; }
      if (typeof v !== 'number' || !isFinite(v) || v < a || v > b) allInRange = false;
      if (kind === 'int' && Math.round(v) !== v) allInRange = false;
    }
    check(allInRange, preset.name + '：10 个参数全部为约定类型且落在合法区间内');
    check(JSON.stringify(twinNormalize(preset.params, null)) === JSON.stringify(preset.params),
      preset.name + '：经独立钳制后参数不变（无越界项）');
    check(preset.seed === 2026, preset.name + '：种子为 2026');
    check(preset.params.particleCount >= 60 && preset.params.particleCount <= 600, preset.name + '：粒子数在 60..600 内（' + preset.params.particleCount + '）');
    check(preset.verified && preset.verified.steps === 120, preset.name + '：verified.steps 为 120');
    check(/^0x[0-9a-f]{8}$/.test(preset.verified.checksumHex), preset.name + '：verified.checksumHex 为 0x + 8 位小写十六进制');
    check(parseInt(preset.verified.checksumHex, 16) === preset.verified.checksum, preset.name + '：verified.checksum 与十六进制表值一致');
    check(preset.verified.meanSpeed > 0 && preset.verified.energySum > 0, preset.name + '：verified 平均速率与能量为正');
    check(typeof preset.name === 'string' && preset.name.length >= 2 && /[\u4e00-\u9fff]/.test(preset.name), preset.name + '：名称为中文');
  }
  const hexes = DATA.PRESETS.map(p => p.verified.checksumHex);
  check(new Set(hexes).size === 3, '3 个预设的 verified 校验和互不相同');
  // 元数据与规格对齐
  check(DATA.PARAMS.every(m => SPEC_KEYS.indexOf(m.key) >= 0), 'PARAMS 的所有 key 都在 10 个约定键内');
  check(DATA.PARAMS.filter(m => m.type === 'range').every(m => {
    const row = SPEC.find(r => r[0] === m.key);
    return row && row[1] !== 'enum' && m.min === row[2] && m.max === row[3];
  }), 'range 元数据的 min / max 与口径一致');
  check(DATA.PARAMS.filter(m => m.type === 'select').every(m => {
    const row = SPEC.find(r => r[0] === m.key);
    return row && row[1] === 'enum' && row[2].join(',') === m.options.map(o => o.value).join(',');
  }), 'select 元数据的选项与口径枚举一致');
  check(DATA.COLOR_MODES.map(o => o.value).join(',') === 'speed,angle,life', 'COLOR_MODES 为 speed / angle / life');
  check(DATA.ATTRACTOR_MODES.map(o => o.value).join(',') === 'off,attract,repel', 'ATTRACTOR_MODES 为 off / attract / repel');
  check(DATA.META.seed === 2026 && DATA.META.world.width === 1600 && DATA.META.world.height === 900, 'META 口径：种子 2026、世界 1600×900');
  check(Math.abs(DATA.META.world.dt - 1 / 60) < 1e-15, 'META 口径：步长 dt = 1/60 s');
}

/* ---------- [2] 参数钳制：独立实现 vs core.normalizeParams ---------- */
head('[2] 参数钳制独立复算（twinNormalize vs core.normalizeParams）');
{
  const patches = [
    {},
    null,
    { foo: 1, seed: 9 },
    { particleCount: 10, trailLength: -5 },
    { particleCount: 9999, trailLength: 999 },
    { particleCount: 200.5, flowStrength: 9, swirl: 1.5 },
    { particleCount: 200.4, damping: 0.5, pointerStrength: 2 },
    { attractor: 'push', colorMode: 'hue' },
    { attractor: 'repel', colorMode: 'life', pointerX: 9999, pointerY: -50 },
    { pointerX: 1e9, pointerY: 1e9, damping: -0.2, swirl: -1 },
    { particleCount: '300', flowStrength: 'x', swirl: NaN, damping: Infinity },
    { flowStrength: -3, damping: 0.0333, trailLength: 12.7, pointerStrength: 0.333 }
  ];
  const baseRepel = Object.assign({}, DATA.PRESETS[1].params);
  for (const patch of patches) {
    const a = twinNormalize(patch, null), b = CORE.normalizeParams(patch, null);
    check(Object.keys(b).length === SPEC_KEYS.length, '钳制结果恰含 10 个键（patch=' + JSON.stringify(patch) + '）');
    for (const k of SPEC_KEYS) {
      check(Object.is(a[k], b[k]) || a[k] === b[k], 'patch=' + JSON.stringify(patch) + ' 键 ' + k + ' 一致（' + b[k] + '）');
    }
    // 相对当前值的回退
    const a2 = twinNormalize(patch, baseRepel), b2 = CORE.normalizeParams(patch, baseRepel);
    check(SPEC_KEYS.every(k => a2[k] === b2[k]), 'patch=' + JSON.stringify(patch) + ' 以「漩涡」参数为基准时 10 键一致');
  }
  console.log('  （共比对 ' + patches.length + ' 组 patch × 10 键 × 2 种基准 + 每组键数校验）');
}

/* ---------- [3] 流场逐点复算：twin flow vs core.flowAt ---------- */
head('[3] 流场逐点复算（twin flow vs core.flowAt，容差 1e-6 px/s）');
{
  const combos = [
    { flowStrength: 1, swirl: 0.22 },
    { flowStrength: 1.15, swirl: 0.86 },
    { flowStrength: 1.7, swirl: 0 },
    { flowStrength: 2, swirl: 1 }
  ];
  let maxDiff = 0, compared = 0;
  for (const combo of combos) {
    const field = makeField(2026);
    const coreParams = CORE.normalizeParams(combo, null);
    for (let gx = 0; gx < 6; gx++) {
      for (let gy = 0; gy < 5; gy++) {
        const x = 130 + gx * 271.3, y = 95 + gy * 176.9;
        const tf = field.flow(x, y, combo.flowStrength, combo.swirl);
        const cf = CORE.flowAt(x, y, coreParams, 2026);
        const d = Math.max(Math.abs(tf.x - cf.vx), Math.abs(tf.y - cf.vy));
        if (d > maxDiff) maxDiff = d;
        compared++;
        check(d <= 1e-6, 'F(' + x.toFixed(1) + ',' + y.toFixed(1) + ') flowStrength=' + combo.flowStrength + ' swirl=' + combo.swirl + ' 一致（|Δ|=' + d.toExponential(2) + '）');
      }
    }
    check(compared === (combos.indexOf(combo) + 1) * 30, '上述组合共比对 30 个采样点');
  }
  console.log('  4 组参数 × 30 点 = ' + compared + ' 点，最大分量偏差 ' + maxDiff.toExponential(2) + ' px/s');
}

/* ---------- [4] 逐步复算：3 个预设 × 检查点 1 / 30 / 60 / 120 步 ---------- */
head('[4] 逐步复算：3 个预设 × 检查点 1 / 30 / 60 / 120 步（twin 独立步进 vs core.step）');
for (const preset of DATA.PRESETS) {
  console.log('\n预设「' + preset.name + '」 ' + preset.id + ' · seed ' + preset.seed + ' · ' + preset.params.particleCount + ' 颗');
  const twin = new TwinSim(preset.seed, preset.params);
  const core = CORE.createSim(preset.seed, preset.params);
  let finalTwin = null;
  for (let s = 1; s <= 120; s++) {
    twin.step();
    CORE.step(core);
    if (CHECKPOINTS.indexOf(s) < 0) continue;

    const th = twin.hash();
    const ch = CORE.checksum(core);
    const ts = twin.speedStats();
    const cs = CORE.stats(core);
    const dMean = checkClose(ts.meanSpeed, cs.meanSpeed, 1e-6, preset.name + ' 第 ' + s + ' 步平均速率一致');
    const dEnergy = checkClose(ts.energy, cs.energySum, 1e-6 * Math.max(1, Math.abs(cs.energySum)), preset.name + ' 第 ' + s + ' 步能量一致');
    if (dMean > maxMeanDiff) maxMeanDiff = dMean;
    if (dEnergy > maxEnergyDiff) maxEnergyDiff = dEnergy;
    check(th === ch, preset.name + ' 第 ' + s + ' 步校验和一致（twin ' + hex32(th) + ' / core ' + hex32(ch) + '）');
    check(ts.inBounds === preset.params.particleCount && cs.inBounds === preset.params.particleCount, preset.name + ' 第 ' + s + ' 步全部 ' + preset.params.particleCount + ' 颗粒子在界内');

    console.log('  step ' + String(s).padStart(3) + '  checksum ' + hex32(th) + '（twin = core）  meanSpeed ' + ts.meanSpeed.toFixed(4) + ' px/s  energy ' + ts.energy.toFixed(2) + '  |Δspeed| ' + dMean.toExponential(1) + '  |Δenergy| ' + dEnergy.toExponential(1));
    finalTwin = { th, ts };
  }
  // 第 120 步与 data.js 的 verified 表值比对
  check(finalTwin.th === preset.verified.checksum, preset.name + '：独立复算 120 步校验和 = data.js verified.checksum（' + hex32(finalTwin.th) + '）');
  check(hex32(finalTwin.th) === preset.verified.checksumHex, preset.name + '：独立复算 120 步校验和十六进制 = verified.checksumHex');
  checkClose(finalTwin.ts.meanSpeed, preset.verified.meanSpeed, 1e-3, preset.name + '：独立复算 120 步平均速率 = verified.meanSpeed（表值保留 4 位小数）');
  checkClose(finalTwin.ts.energy, preset.verified.energySum, 0.05, preset.name + '：独立复算 120 步能量 = verified.energySum（表值保留 2 位小数）');
  results.push({ name: preset.name, id: preset.id, checksumHex: hex32(finalTwin.th), meanSpeed: finalTwin.ts.meanSpeed, energy: finalTwin.ts.energy });
}

/* ---------- [5] 跨种子 / 越界参数 / 重放一致性 ---------- */
head('[5] 交叉校验：不同种子、越界参数钳制、重放一致');
{
  const P = DATA.PRESETS[0].params;
  const A = new TwinSim(2027, P);
  for (let s = 0; s < 120; s++) A.step();
  const core2027 = CORE.simulate(2027, P, 120);
  check(A.hash() === core2027.checksum, '种子 2027 萤潮 120 步：twin 与 core 校验和一致（' + hex32(A.hash()) + '）');
  check(A.hash() !== DATA.PRESETS[0].verified.checksum, '种子 2027 与种子 2026 的 120 步校验和不同（' + hex32(A.hash()) + ' ≠ ' + DATA.PRESETS[0].verified.checksumHex + '）');

  // 越界参数：core 应钳制后与 twin 用钳制参数的结果一致
  const raw = Object.assign({}, P, { flowStrength: 9, swirl: -2, damping: 0.5, particleCount: 9999, trailLength: 999, pointerStrength: 5 });
  const B = new TwinSim(2026, raw);                 // twin 内部会独立钳制
  for (let s = 0; s < 60; s++) B.step();
  const coreRaw = CORE.simulate(2026, raw, 60);
  check(B.n === 600 && coreRaw.count === 600, '越界 particleCount 9999 被钳到 600（twin 与 core 一致）');
  check(B.hash() === coreRaw.checksum, '越界参数经钳制后 60 步校验和一致（' + hex32(B.hash()) + '）');
  const clamped = Object.assign({}, P, { flowStrength: 2, swirl: 0, damping: 0.1, particleCount: 600, trailLength: 80, pointerStrength: 1 });
  check(coreRaw.checksumHex === CORE.simulate(2026, clamped, 60).checksumHex, 'core 钳制后的结果 = 直接用合法值模拟的结果');

  // 同种子重放
  const R = new TwinSim(2026, raw);
  for (let s = 0; s < 60; s++) R.step();
  check(R.hash() === B.hash(), 'twin 自身重放 60 步校验和一致');

  // 两种子流场（twin）本身不同
  const f26 = makeField(2026), f27 = makeField(2027);
  check(f26.flow(321.5, 654.25, 1, 0.3).x !== f27.flow(321.5, 654.25, 1, 0.3).x, 'twin：种子 2026 与 2027 的流场不同');
}

/* ---------- 汇总表 ---------- */
head('汇总：独立复算 vs data.js verified 表');
console.log('  预设   checksum(120 步)   meanSpeed(px/s)   energySum(px²/s²)   verified 表');
for (const r of results) {
  const p = DATA.PRESETS.find(q => q.id === r.id);
  console.log('  ' + r.name + '   ' + r.checksumHex + '        ' + r.meanSpeed.toFixed(4) + '           ' + r.energy.toFixed(2) + '        ' + p.verified.checksumHex + ' / ' + p.verified.meanSpeed + ' / ' + p.verified.energySum);
}
console.log('  独立实现与 core.js 的最大偏差：平均速率 ' + maxMeanDiff.toExponential(2) + ' px/s，能量 ' + maxEnergyDiff.toExponential(2) + ' px²/s²（校验和逐位相等）');

head('结论');
console.log('  · 3 个预设 × 4 个检查点（1 / 30 / 60 / 120 步）的校验和、平均速率、能量、界内计数全部与独立复算一致；');
console.log('  · data.js 中 3 组 verified 表值均由独立实现复现；');
console.log('  · 复算器的 PRNG / 噪声 / 流场 / 指针力 / 步进 / 校验和 / 钳制均为自带实现；core.js 的同名函数只作为比对基准被调用，其返回值不作为复算输入。');

console.log('\n' + passed + ' independent checks passed');
