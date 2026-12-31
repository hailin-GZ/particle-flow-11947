'use strict';
/* ============================================================================
 * 萤潮 · 粒子流场实验室 —— 基础断言 check.cjs（Node 内置模块，零第三方依赖）
 * 运行：node check.cjs
 * 覆盖：确定性、边界、能量/阻尼、粒子计数、流场连续性、指针力、校验和、
 *       轨迹环形缓冲、参数钳制、重置、预设一致性、交付文件引用。
 * ========================================================================== */
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const C = require('./core.js');
const DATA = require('./data.js');

let passed = 0;
function ok(cond, msg) {
  assert.ok(cond, '失败: ' + msg);
  passed++;
  console.log('  ok  ' + msg);
}
function eq(a, b, msg) {
  assert.strictEqual(a, b, '失败: ' + msg + '（实际 ' + a + '，期望 ' + b + '）');
  passed++;
  console.log('  ok  ' + msg);
}
function near(a, b, tol, msg) {
  assert.ok(Math.abs(a - b) <= tol, '失败: ' + msg + '（实际 ' + a + '，期望 ' + b + ' ± ' + tol + '）');
  passed++;
  console.log('  ok  ' + msg + '（' + a + '）');
}
function section(t) { console.log('\n[' + t + ']'); }

const W = C.W, H = C.H;
const P = DATA.PRESETS[0].params;            // 基准参数：萤潮
const FIREFLY = DATA.PRESETS[0];             // 萤潮
const VORTEX = DATA.PRESETS[1];              // 漩涡
const EROSION = DATA.PRESETS[2];             // 风蚀
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');

/* ------------------------------------------------------------------ */
section('A. 内核源码洁净度');
{
  const src = read('core.js');
  ok(!/Math\.random\s*\(/.test(src), 'core.js 不含 Math.random(');
  ok(!/Date\.now\s*\(|new Date\s*\(|performance\.now\s*\(/.test(src), 'core.js 不读取系统时钟');
  const html = read('index.html');
  ok(!/Math\.random\s*\(/.test(html), 'index.html 不含 Math.random(');
}

/* ------------------------------------------------------------------ */
section('B. 确定性随机 mulberry32');
{
  const a = C.mulberry32(2026), b = C.mulberry32(2026), c = C.mulberry32(2027);
  const sa = [], sb = [], sc = [];
  for (let i = 0; i < 16; i++) { sa.push(a()); sb.push(b()); sc.push(c()); }
  ok(sa.every((v, i) => v === sb[i]), '同种子 2026 的 mulberry32 序列逐项相同');
  ok(sa.some((v, i) => v !== sc[i]), '种子 2027 的序列与 2026 不同');
  ok(sa.every(v => v >= 0 && v < 1), 'mulberry32 输出落在 [0, 1)');
  // 已知参考值：mulberry32(2026) 的第 1 个输出
  near(sa[0], 0.45540769933722913, 1e-15, 'mulberry32(2026) 首个输出等于参考值 0.45540769933722913');
}

/* ------------------------------------------------------------------ */
section('C. 噪声与流场');
{
  const p0 = C.normalizeParams({ flowStrength: 0, swirl: 0 });
  let zero = true;
  for (let x = 10; x < W; x += 97) for (let y = 10; y < H; y += 83) {
    const f = C.flowAt(x, y, p0, 2026);
    if (f.vx !== 0 || f.vy !== 0) zero = false;
  }
  ok(zero, 'flowStrength = 0 时流场恒为零向量');

  // 连续性：0.25px 的微小位移引起的速度变化有界
  let maxDelta = 0;
  const sws = [0, 0.5, 1];
  for (const sw of sws) {
    const p = C.normalizeParams({ flowStrength: 2, swirl: sw });
    for (let x = 3; x < W; x += 37) for (let y = 3; y < H; y += 29) {
      const f = C.flowAt(x, y, p, 2026);
      const fx = C.flowAt(x + 0.25, y, p, 2026);
      const fy = C.flowAt(x, y + 0.25, p, 2026);
      maxDelta = Math.max(maxDelta,
        Math.hypot(fx.vx - f.vx, fx.vy - f.vy),
        Math.hypot(fy.vx - f.vx, fy.vy - f.vy));
    }
  }
  ok(maxDelta < 10, '流场连续性：0.25px 位移的 |ΔF| 最大 ' + maxDelta.toFixed(3) + ' px/s < 10 px/s');

  // 流场处处有界：|F| ≤ 480 px/s（最极端参数 flowStrength = 2）
  let maxF = 0;
  for (let x = 0; x < W; x += 17) for (let y = 0; y < H; y += 13) {
    for (const sw of [0, 0.22, 0.86, 1]) {
      const p = C.normalizeParams({ flowStrength: 2, swirl: sw });
      const f = C.flowAt(x, y, p, 2026);
      maxF = Math.max(maxF, Math.hypot(f.vx, f.vy));
    }
  }
  ok(maxF < 480, '流场速率上界：flowStrength = 2 时 max|F| = ' + maxF.toFixed(1) + ' px/s < 480');

  // swirl = 1 时只剩涡旋，速率不超过 TANGENT_SPEED · flowStrength
  let maxSwirl = 0;
  for (let x = 5; x < W; x += 41) for (let y = 5; y < H; y += 37) {
    const p = C.normalizeParams({ flowStrength: 1, swirl: 1 });
    const f = C.flowAt(x, y, p, 2026);
    maxSwirl = Math.max(maxSwirl, Math.hypot(f.vx, f.vy));
  }
  ok(maxSwirl <= C.TANGENT_SPEED + 1e-9, 'swirl = 1 为纯涡旋：max|F| = ' + maxSwirl.toFixed(3) + ' ≤ TANGENT_SPEED(' + C.TANGENT_SPEED + ')');

  // 涡旋方向：切向速度 (-dy, dx)，屏幕坐标（y 向下）下为顺时针
  {
    const p = C.normalizeParams({ flowStrength: 1, swirl: 1 });
    const fl = C.flowAt(C.CX - 300, C.CY, p, 2026);  // 正左方 → 屏幕上向上（vy < 0）
    const fr = C.flowAt(C.CX + 300, C.CY, p, 2026);  // 正右方 → 屏幕上向下（vy > 0）
    ok(fl.vx === 0 && fl.vy === -170 && fr.vx === 0 && fr.vy === 170, '涡旋切向：正左方 vy = ' + fl.vy.toFixed(1) + '、正右方 vy = +' + fr.vy.toFixed(1) + ' px/s（屏幕坐标顺时针）');
  }

  // 旋度场无散度：div F ≈ 0（swirl = 0 时理论上严格为 0，数值差分下应远小于速度梯度量级）
  {
    const p = C.normalizeParams({ flowStrength: 1, swirl: 0 });
    let maxDiv = 0, maxGrad = 0;
    const h = 2;
    for (let x = 20; x < W - 20; x += 61) for (let y = 20; y < H - 20; y += 47) {
      const xp = C.flowAt(x + h, y, p, 2026), xm = C.flowAt(x - h, y, p, 2026);
      const yp = C.flowAt(x, y + h, p, 2026), ym = C.flowAt(x, y - h, p, 2026);
      const dudx = (xp.vx - xm.vx) / (2 * h), dvdy = (yp.vy - ym.vy) / (2 * h);
      const dudy = (yp.vx - ym.vx) / (2 * h), dvdx = (xp.vy - xm.vy) / (2 * h);
      maxDiv = Math.max(maxDiv, Math.abs(dudx + dvdy));
      maxGrad = Math.max(maxGrad, Math.abs(dvdx - dudy));
    }
    ok(maxGrad > 0.2, '旋度场确实有旋（涡量峰值 ' + maxGrad.toFixed(3) + ' s⁻¹）');
    ok(maxDiv < 0.02 * maxGrad + 1e-3, '旋度场近似无散：max|div F| = ' + maxDiv.toFixed(5) + ' ≪ 涡量 ' + maxGrad.toFixed(3));
  }

  // 种子改变流场；同种子同点可复现
  {
    const p = C.normalizeParams({ flowStrength: 1, swirl: 0.22 });
    const a = C.flowAt(123.4, 567.8, p, 2026), b = C.flowAt(123.4, 567.8, p, 2026), c = C.flowAt(123.4, 567.8, p, 2027);
    ok(a.vx === b.vx && a.vy === b.vy, 'flowAt 同种子同点结果逐位相同');
    ok(a.vx !== c.vx || a.vy !== c.vy, '种子 2027 的流场与 2026 不同');
    const d = C.flowAt(123.4, 567.8, p);   // 省略 seed → 缺省 2026
    ok(d.vx === a.vx && d.vy === a.vy, 'flowAt 省略 seed 时缺省为 2026');
  }
}

/* ------------------------------------------------------------------ */
section('D. 创建、粒子计数与环面边界');
{
  const sim = C.createSim(2026, P);
  eq(sim.count, 240, '萤潮预设 240 颗粒子');
  eq(sim.x.length, 240, '位置数组长度 = particleCount');
  eq(sim.step, 0, '新建模拟步数为 0');
  eq(C.stats(sim).inBounds, 240, '初始全部粒子在界内');

  const d = C.createSim();
  eq(d.count, 240, 'createSim() 无参：默认 240 颗、种子 2026');
  eq(d.seed, 2026, 'createSim() 无参：缺省种子为 2026');

  const v = C.createSim(VORTEX.seed, VORTEX.params);
  eq(v.count, 360, '漩涡预设 360 颗粒子');
  const e = C.createSim(EROSION.seed, EROSION.params);
  eq(e.count, 300, '风蚀预设 300 颗粒子');

  // 逐步核对 300 步内每一颗粒子都在界内（最极端参数）
  let allIn = true, minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  const extreme = C.createSim(2026, {
    particleCount: 600, flowStrength: 2, swirl: 0.9, damping: 0,
    attractor: 'repel', pointerX: 100, pointerY: 100, pointerStrength: 1, trailLength: 0, colorMode: 'speed'
  });
  for (let k = 1; k <= 300; k++) {
    C.step(extreme);
    for (let i = 0; i < extreme.count; i++) {
      const x = extreme.x[i], y = extreme.y[i];
      if (!(x >= 0 && x < W && y >= 0 && y < H)) allIn = false;
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
  }
  ok(allIn, '极端参数 600 颗 × 300 步：每一步每颗粒子都在 [0,1600)×[0,900) 内');
  eq(C.stats(extreme).inBounds, 600, '300 步后 inBounds = 600（全部在界内）');
  ok(minX >= 0 && maxX < W && minY >= 0 && maxY < H, '位置范围 x∈[' + minX.toFixed(1) + ',' + maxX.toFixed(1) + '] y∈[' + minY.toFixed(1) + ',' + maxY.toFixed(1) + ']');

  // 白盒：正 / 负两个方向越界都按 ±W、±H 回绕
  {
    const simW = C.createSim(2026, { flowStrength: 0, swirl: 0, damping: 0, trailLength: 0 });
    for (let i = 0; i < simW.count; i++) { simW.x[i] = 400; simW.y[i] = 400; simW.vx[i] = 0; simW.vy[i] = 0; }
    simW.x[0] = 1599; simW.y[0] = 899; simW.vx[0] = 600; simW.vy[0] = 600;
    simW.x[1] = 0.5;  simW.y[1] = 0.5; simW.vx[1] = -300; simW.vy[1] = -300;
    C.step(simW);
    eq(simW.x[0], 8, '右边界回绕：1599 + 9px → x = 8');
    eq(simW.y[0], 8, '下边界回绕：899 + 9px → y = 8');
    eq(simW.x[1], 1596, '左边界回绕：0.5 − 4.5px → x = 1596');
    eq(simW.y[1], 896, '上边界回绕：0.5 − 4.5px → y = 896');
  }
}

/* ------------------------------------------------------------------ */
section('E. 阻尼与能量');
{
  const base = Object.assign({}, P, { attractor: 'off' });
  const e0 = C.simulate(2026, Object.assign({}, base, { damping: 0 }), 120).energySum;
  const e02 = C.simulate(2026, Object.assign({}, base, { damping: 0.02 }), 120).energySum;
  const e05 = C.simulate(2026, Object.assign({}, base, { damping: 0.05 }), 120).energySum;
  const e10 = C.simulate(2026, Object.assign({}, base, { damping: 0.1 }), 120).energySum;
  ok(e02 < e0 && e05 < e02 && e10 < e05, '阻尼越大 120 步能量越低（严格单调）：' + [e0, e02, e05, e10].map(v => v.toFixed(0)).join(' > '));
  ok(e10 < 0.3 * e0, '阻尼 0.1 的 120 步能量 < 无阻尼的 30%（' + (e10 / e0 * 100).toFixed(1) + '%）');
  ok(e0 === C.simulate(2026, Object.assign({}, base, { damping: 0 }), 120).energySum, '能量统计可复现');

  // 已收敛的场再开阻尼：能量显著回落并趋于稳态
  const s = C.createSim(2026, Object.assign({}, base, { damping: 0 }));
  C.advance(s, 120);
  const before = C.stats(s).energySum;
  C.setParams(s, { damping: 0.1 });
  C.advance(s, 120);
  const after = C.stats(s).energySum;
  ok(after < 0.4 * before, '收敛后再施加阻尼 0.1：能量由 ' + before.toFixed(0) + ' 降至 ' + after.toFixed(0) + '（< 40%）');
  const after2 = C.stats(C.advance(s, 120)).energySum;
  ok(Math.abs(after2 - after) < 0.1 * after, '继续 120 步能量在稳态附近波动（' + after.toFixed(0) + ' → ' + after2.toFixed(0) + '，变化 < 10%）');
  ok(C.stats(s).meanSpeed > 0, '带阻尼稳态下粒子仍在运动（平均速率 ' + C.stats(s).meanSpeed.toFixed(2) + ' px/s）');
}

/* ------------------------------------------------------------------ */
section('F. 指针力');
{
  const pAttr = C.normalizeParams({ attractor: 'attract', pointerX: 800, pointerY: 450, pointerStrength: 0.6 });
  const pRep = C.normalizeParams({ attractor: 'repel', pointerX: 800, pointerY: 450, pointerStrength: 0.6 });
  const pOff = C.normalizeParams({ attractor: 'off', pointerX: 800, pointerY: 450 });
  const a1 = C.pointerAccel(900, 450, pAttr);
  const a2 = C.pointerAccel(900, 450, pRep);
  ok(a1.ax < 0 && a1.ay === 0, '吸引：指针右侧的点受力指向指针（ax = ' + a1.ax.toFixed(1) + ' px/s²）');
  ok(a2.ax > 0 && a2.ay === 0, '排斥：指针右侧的点受力背离指针（ax = +' + a2.ax.toFixed(1) + ' px/s²）');
  ok(a1.ax === -a2.ax, '同点同强度下吸引与排斥加速度大小相等、方向相反');
  const z = C.pointerAccel(900, 450, pOff);
  ok(z.ax === 0 && z.ay === 0, '关闭模式下指针加速度为零');
  const aFar = C.pointerAccel(800 + 400, 450, pAttr);
  ok(Math.abs(aFar.ax) < Math.abs(a1.ax), '指针力随距离衰减（r=100 时 ' + Math.abs(a1.ax).toFixed(1) + ' > r=400 时 ' + Math.abs(aFar.ax).toFixed(1) + '）');
  ok(C.pointerAccel(800, 450, pAttr).ax === 0, '粒子与指针重合时加速度为零（无奇异）');

  // 指针力的环面最短位移：指针在左边缘，粒子在最右侧时应被「向左拉过边界」→ 吸引到 x=1590 处受力朝 +x
  const aWrap = C.pointerAccel(1590, 450, C.normalizeParams({ attractor: 'attract', pointerX: 10, pointerY: 450, pointerStrength: 0.6 }));
  ok(aWrap.ax > 0, '环面最短位移：指针 (10,450) 吸引其左邻 (1590,450) 时沿 +x 方向（ax = +' + aWrap.ax.toFixed(1) + '）');

  // 模拟层面：90 步后平均距指针距离 attract < off < repel
  function meanDist(sim) {
    let t = 0;
    for (let i = 0; i < sim.count; i++) {
      let dx = sim.x[i] - sim.params.pointerX, dy = sim.y[i] - sim.params.pointerY;
      if (dx > W / 2) dx -= W; else if (dx < -W / 2) dx += W;
      if (dy > H / 2) dy -= H; else if (dy < -H / 2) dy += H;
      t += Math.hypot(dx, dy);
    }
    return t / sim.count;
  }
  const cfg = Object.assign({}, P, { attractor: 'off', pointerX: 800, pointerY: 450, pointerStrength: 0.6 });
  const sOff = C.createSim(2026, cfg); C.advance(sOff, 90);
  const sAttr = C.createSim(2026, Object.assign({}, cfg, { attractor: 'attract' })); C.advance(sAttr, 90);
  const sRep = C.createSim(2026, Object.assign({}, cfg, { attractor: 'repel' })); C.advance(sRep, 90);
  const dOff = meanDist(sOff), dAttr = meanDist(sAttr), dRep = meanDist(sRep);
  ok(dAttr < dOff - 25, '90 步后平均距指针：吸引 ' + dAttr.toFixed(1) + ' < 关闭 ' + dOff.toFixed(1) + '（差值 > 25px）');
  ok(dRep > dOff + 25, '90 步后平均距指针：排斥 ' + dRep.toFixed(1) + ' > 关闭 ' + dOff.toFixed(1) + '（差值 > 25px）');
  ok(dAttr < dRep - 100, '吸引与排斥的平均距离差 > 100px（' + (dRep - dAttr).toFixed(1) + 'px）');

  const sZero = C.createSim(2026, Object.assign({}, cfg, { attractor: 'attract', pointerStrength: 0 }));
  C.advance(sZero, 60);
  const sOff60 = C.createSim(2026, Object.assign({}, cfg, { attractor: 'off' })); C.advance(sOff60, 60);
  ok(C.checksum(sZero) === C.checksum(sOff60), '指针力度为 0 的吸引与关闭模式逐位等价');
}

/* ------------------------------------------------------------------ */
section('G. 校验和');
{
  eq(C.hex32(0), '0x00000000', 'hex32(0) 补零为 8 位十六进制');
  eq(C.hex32(0xffffffff), '0xffffffff', 'hex32(0xffffffff) 按无符号 32 位处理');
  const sim = C.createSim(2026, P);
  const st0 = C.stats(sim);
  ok(/^0x[0-9a-f]{8}$/.test(st0.checksumHex) && st0.checksum === parseInt(st0.checksumHex, 16), '初始校验和格式为 0x + 8 位小写十六进制且与数值一致（' + st0.checksumHex + '）');

  const c0 = C.checksum(sim);
  const x0 = sim.x[0];
  const q = Math.round(x0 * 8);
  sim.x[0] = (q + 0.25) / 8;
  ok(C.checksum(sim) === c0, '同一量化格内微调（< 1/8 px）不改变校验和');
  sim.x[0] = (q + 1.25) / 8;
  ok(C.checksum(sim) !== c0, '跨入相邻量化格（+1/8 px）改变校验和');
  sim.x[0] = x0;

  const c1 = C.stats(C.createSim(2026, P)).checksum;
  const s2 = C.createSim(2026, P); C.step(s2); const c2a = C.stats(s2).checksum; C.step(s2); const c2b = C.stats(s2).checksum;
  ok(c2a !== c1 && c2b !== c2a, '校验和随步数变化：第 0/1/2 步互不相同');
  const s120 = C.createSim(2026, P); C.advance(s120, 120);
  const c120 = C.stats(s120).checksum;
  ok(c120 !== c2b && c120 !== c1, '第 120 步校验和与第 0/2 步不同');
  ok(c120 >= 0 && c120 <= 0xffffffff && Number.isInteger(c120), '校验和为 [0, 2³²−1] 内的整数');
}

/* ------------------------------------------------------------------ */
section('H. 轨迹环形缓冲');
{
  const sim = C.createSim(2026, Object.assign({}, P, { trailLength: 32 }));
  ok(sim.trailCount[0] === 0 && sim.trailHead[0] === 0, '初始无轨迹样本、头指针为 0');
  C.step(sim);
  ok(sim.trailCount[0] === 1 && sim.trailHead[0] === 1, '第 1 步后样本数 1、头指针 1');
  C.advance(sim, 9);
  ok(sim.trailCount[0] === 10 && sim.trailHead[0] === 10, '第 10 步后样本数 10、头指针 10');
  C.advance(sim, 110);
  ok(sim.trailCount[0] === 80 && sim.trailHead[0] === 40, '第 120 步后缓冲饱和（80 条）、头指针回绕到 40');
  const newest = (sim.trailHead[0] - 1 + 80) % 80;
  ok(sim.trail[(0 * 80 + newest) * 2] === sim.x[0] && sim.trail[(0 * 80 + newest) * 2 + 1] === sim.y[0], '最新样本等于粒子当前位置（逐位相等）');
  const prev = (sim.trailHead[0] - 2 + 80) % 80;
  const px = sim.trail[(0 * 80 + prev) * 2], py = sim.trail[(0 * 80 + prev) * 2 + 1];
  ok(px !== sim.x[0] || py !== sim.y[0], '次新样本为上一位置（与当前不同）');
  let allSamples = true;
  for (let i = 0; i < sim.count; i++) if (sim.trailCount[i] !== 80) allSamples = false;
  ok(allSamples, '全部 240 颗粒子的缓冲均已饱和到 80 条');

  const zero = C.createSim(2026, Object.assign({}, P, { trailLength: 0 }));
  C.advance(zero, 20);
  ok(zero.trailCount[0] === 0 && zero.trailHead[0] === 0, 'trailLength = 0 时不写入轨迹');
  const shrink = C.createSim(2026, Object.assign({}, P, { trailLength: 80 }));
  C.advance(shrink, 50);
  C.setParams(shrink, { trailLength: 8 });
  C.advance(shrink, 1);
  ok(shrink.trailCount[0] === 51 && shrink.params.trailLength === 8, 'trailLength 调小不丢历史（样本数仍累加，绘制按 8 截断）');
}

/* ------------------------------------------------------------------ */
section('I. 参数钳制与 setParams');
{
  const n = patch => C.normalizeParams(patch, null);
  eq(n({ particleCount: 10 }).particleCount, 60, 'particleCount 10 → 钳到下限 60');
  eq(n({ particleCount: 9999 }).particleCount, 600, 'particleCount 9999 → 钳到上限 600');
  eq(n({ particleCount: 200.4 }).particleCount, 200, 'particleCount 200.4 → 取整 200');
  eq(n({ particleCount: 200.5 }).particleCount, 201, 'particleCount 200.5 → 取整 201');
  eq(n({ particleCount: '300' }).particleCount, 240, 'particleCount 字符串 "300" → 回退默认值 240');
  eq(n({ particleCount: NaN }).particleCount, 240, 'particleCount NaN → 回退默认值 240');
  eq(n({ flowStrength: -3 }).flowStrength, 0, 'flowStrength −3 → 0');
  eq(n({ flowStrength: 9 }).flowStrength, 2, 'flowStrength 9 → 2');
  eq(n({ flowStrength: Infinity }).flowStrength, 1, 'flowStrength Infinity → 回退默认值 1');
  eq(n({ flowStrength: 1.25 }).flowStrength, 1.25, 'flowStrength 1.25 原样保留');
  eq(n({ swirl: 1.5 }).swirl, 1, 'swirl 1.5 → 1');
  eq(n({ swirl: -1 }).swirl, 0, 'swirl −1 → 0');
  eq(n({ damping: 0.5 }).damping, 0.1, 'damping 0.5 → 0.1');
  eq(n({ damping: -0.2 }).damping, 0, 'damping −0.2 → 0');
  eq(n({ pointerStrength: 2 }).pointerStrength, 1, 'pointerStrength 2 → 1');
  eq(n({ pointerX: 9999 }).pointerX, 1600, 'pointerX 9999 → 1600');
  eq(n({ pointerX: -10 }).pointerX, 0, 'pointerX −10 → 0');
  eq(n({ pointerY: 5000 }).pointerY, 900, 'pointerY 5000 → 900');
  eq(n({ attractor: 'push' }).attractor, 'off', 'attractor 非法值 "push" → 回退 off');
  eq(n({ attractor: 'attract' }).attractor, 'attract', 'attractor "attract" 合法保留');
  eq(n({ colorMode: 'hue' }).colorMode, 'speed', 'colorMode 非法值 "hue" → 回退 speed');
  eq(n({ colorMode: 'life' }).colorMode, 'life', 'colorMode "life" 合法保留');
  eq(n({ trailLength: -5 }).trailLength, 0, 'trailLength −5 → 0');
  eq(n({ trailLength: 200 }).trailLength, 80, 'trailLength 200 → 80');
  eq(n({ trailLength: 12.7 }).trailLength, 13, 'trailLength 12.7 → 13');
  eq(n({ trailLength: 12.4 }).trailLength, 12, 'trailLength 12.4 → 12');
  ok(!('seed' in n({ seed: 1, foo: 'bar' })), '未知键（seed / foo）不会进入参数对象');
  ok(n(null) !== C.DEFAULTS && JSON.stringify(n(null)) === JSON.stringify(C.DEFAULTS), 'normalizeParams 返回新对象且默认值与 DEFAULTS 一致');

  // 相对当前值回退
  const baseRepel = Object.assign({}, P, { attractor: 'repel', swirl: 0.4 });
  eq(C.normalizeParams({ attractor: 'push', swirl: 'bad' }, baseRepel).attractor, 'repel', '非法 attractor 回退到「当前值」而非默认值');
  eq(C.normalizeParams({ swirl: 'bad' }, baseRepel).swirl, 0.4, '非法 swirl 回退到当前值 0.4');

  // setParams：非数量参数即时生效、不重置步数
  const sim = C.createSim(2026, P);
  C.advance(sim, 10);
  const ret = C.setParams(sim, { swirl: 0.5, damping: 9 });
  ok(ret === sim, 'setParams 返回 sim 自身');
  eq(sim.step, 10, '非数量参数变更不重置步数（仍为 10）');
  eq(sim.params.swirl, 0.5, 'setParams：swirl 即时生效');
  eq(sim.params.damping, 0.1, 'setParams：damping 9 被钳到 0.1');
  eq(C.stats(sim).step, 10, 'stats.step 与 sim.step 同步');

  // setParams：参数对象与外部 patch 隔离
  const patch = { swirl: 0.4 };
  C.setParams(sim, patch);
  patch.swirl = 0.99;
  eq(sim.params.swirl, 0.4, '外部 patch 对象之后被修改不影响 sim.params');

  // setParams：数量变化 → 重新布撒、步数归零、与新建等价
  const s2 = C.createSim(2026, P);
  C.advance(s2, 33);
  C.setParams(s2, { particleCount: 120 });
  const ref = C.createSim(2026, Object.assign({}, P, { particleCount: 120 }));
  ok(s2.count === 120 && s2.step === 0 && s2.x.length === 120, '改 particleCount → 重新布撒、步数归零、数组长度 120');
  ok(C.checksum(s2) === C.checksum(ref) && s2.x[0] === ref.x[0] && s2.y[119] === ref.y[119], '改数量后的状态与「按新数量新建」逐位一致');
  C.setParams(s2, { particleCount: 120 });
  ok(s2.step === 0 && s2.count === 120, 'particleCount 未变化时不触发重置（重复设置同值安全）');

  // 非法的 setParams 调用
  const s3 = C.createSim(2026, P);
  C.setParams(s3, null);
  C.setParams(s3, {});
  ok(s3.count === 240 && s3.params.swirl === P.swirl, 'setParams(null / {}) 不改变状态');
}

/* ------------------------------------------------------------------ */
section('J. 重置');
{
  const sim = C.createSim(2026, P);
  const init = C.stats(sim);
  C.advance(sim, 50);
  C.setParams(sim, { pointerX: 300, pointerY: 200 });
  const mid = C.stats(sim);
  ok(mid.step === 50 && C.checksum(sim) !== init.checksum, '重置前：已推进 50 步，校验和已变化');
  const r = C.reset(sim);
  ok(r === sim, 'reset 返回 sim 自身');
  const after = C.stats(sim);
  eq(after.step, 0, '重置后步数归零');
  eq(after.checksum, init.checksum, '重置后校验和恢复为初始值（' + init.checksumHex + '）');
  eq(after.meanSpeed, init.meanSpeed, '重置后平均速率恢复为初始值');
  eq(sim.params.pointerX, 300, '重置保留当前参数（pointerX 仍为 300）');
  let cleared = true;
  for (let i = 0; i < sim.count; i++) if (sim.trailCount[i] !== 0 || sim.age[i] !== 0) cleared = false;
  ok(cleared, '重置后全部粒子的轨迹样本与年龄清零');
  // 重置后重新走 50 步 → 与第一次 50 步逐位一致
  C.advance(sim, 50);
  eq(C.stats(sim).checksum, mid.checksum, '重置后重放 50 步 → 校验和与第一次 50 步逐位一致');
}

/* ------------------------------------------------------------------ */
section('K. 预设与 data.js 一致性');
{
  eq(DATA.PRESETS.length, 3, 'data.js 提供 3 个预设');
  eq(DATA.PRESETS.map(p => p.name).join('、'), '萤潮、漩涡、风蚀', '预设名称依次为 萤潮 / 漩涡 / 风蚀');
  eq(DATA.PRESETS.map(p => p.hotkey).join(''), '123', '预设快捷键依次为 1 / 2 / 3');
  ok(new Set(DATA.PRESETS.map(p => p.id)).size === 3, '预设 id 互不相同');
  ok(DATA.PRESETS.every(p => p.seed === 2026), '三个预设的种子均为 2026');

  const specKeys = Object.keys(C.PARAM_SPEC);
  for (const preset of DATA.PRESETS) {
    const keys = Object.keys(preset.params);
    ok(keys.length === specKeys.length && specKeys.every(k => keys.indexOf(k) >= 0), preset.name + '：参数键与 PARAM_SPEC 的 10 个键完全一致');
    ok(JSON.stringify(C.normalizeParams(preset.params)) === JSON.stringify(preset.params), preset.name + '：参数全部在合法范围内（钳制后不变）');
    const sim = C.createSim(preset.seed, preset.params);
    C.advance(sim, 1);
    const s1 = C.stats(sim);
    C.advance(sim, 119);
    const st = C.stats(sim);
    eq(st.checksum, preset.verified.checksum, preset.name + '：120 步校验和 = verified.checksum');
    eq(st.checksumHex, preset.verified.checksumHex, preset.name + '：120 步校验和十六进制 = ' + preset.verified.checksumHex);
    eq(preset.verified.steps, 120, preset.name + '：verified.steps 为 120');
    ok(Math.abs(st.meanSpeed - preset.verified.meanSpeed) < 1e-3, preset.name + '：120 步平均速率 = ' + st.meanSpeed.toFixed(4) + ' px/s（表值 ' + preset.verified.meanSpeed + '）');
    ok(Math.abs(st.energySum - preset.verified.energySum) < 0.05, preset.name + '：120 步能量 = ' + st.energySum.toFixed(2) + ' px²/s²（表值 ' + preset.verified.energySum + '）');
    ok(st.inBounds === preset.params.particleCount, preset.name + '：120 步后全部 ' + preset.params.particleCount + ' 颗粒子在界内');
    ok(s1.checksumHex !== st.checksumHex, preset.name + '：第 1 步与第 120 步校验和不同（' + s1.checksumHex + ' → ' + st.checksumHex + '）');
  }
  const cks = DATA.PRESETS.map(p => p.verified.checksumHex);
  ok(new Set(cks).size === 3, '三个预设的 120 步校验和互不相同');

  // 元数据与内核规格一致
  const metaKeys = DATA.PARAMS.map(m => m.key);
  ok(DATA.PARAMS.every(m => specKeys.indexOf(m.key) >= 0), 'PARAMS 元数据的每个 key 都在 core.js PARAM_SPEC 中');
  eq(specKeys.filter(k => metaKeys.indexOf(k) < 0).join(','), 'pointerX,pointerY', '仅 pointerX / pointerY 不由面板控件直接编辑（由鼠标位置驱动）');
  ok(DATA.PARAMS.filter(m => m.type === 'range').every(m => m.min === C.PARAM_SPEC[m.key].min && m.max === C.PARAM_SPEC[m.key].max && m.step > 0), 'range 控件的 min/max 与 PARAM_SPEC 完全一致');
  ok(DATA.PARAMS.filter(m => m.type === 'select').every(m => m.options.map(o => o.value).join(',') === C.PARAM_SPEC[m.key].values.join(',')), 'select 控件的选项值与 PARAM_SPEC 枚举完全一致');
  ok(DATA.PARAMS.every(m => typeof m.label === 'string' && m.label.length > 0), '每个控件都有中文标签');
  ok(DATA.ATTRACTOR_MODES.length === 3 && DATA.COLOR_MODES.length === 3, '枚举选项各有 3 项');
}

/* ------------------------------------------------------------------ */
section('L. 统计字段与交付文件');
{
  const st = C.simulate(2026, P, 120);
  for (const key of ['step', 'count', 'time', 'meanSpeed', 'energySum', 'inBounds', 'checksum']) {
    ok(Number.isFinite(st[key]), 'stats.' + key + ' 为有限数（' + (key === 'checksum' ? st.checksumHex : st[key]) + '）');
  }
  ok(st.step === 120 && st.count === 240 && st.inBounds === 240, 'simulate(…, 120) 的 step/count/inBounds 正确');
  ok(Math.abs(st.time - 2) < 1e-12, '120 步对应模拟时间 2.000 s（dt = 1/60 s）');
  const st1 = C.simulate(2026, P, 1);
  ok(Math.abs(st1.time - 1 / 60) < 1e-12, '1 步对应模拟时间 1/60 s');

  // 性能兜底：600 颗 × 300 步纯模拟（不含绘制）应远快于实时；门槛放到 3000 ms 避免机器差异导致误报
  {
    const t0 = process.hrtime.bigint();
    const heavy = C.createSim(2026, { particleCount: 600, flowStrength: 2, swirl: 0.9, attractor: 'repel', pointerStrength: 1 });
    C.advance(heavy, 300);
    const ms = Number(process.hrtime.bigint() - t0) / 1e6;
    ok(ms < 3000, '性能兜底：600 颗 × 300 步纯模拟耗时 ' + ms.toFixed(1) + ' ms < 3000 ms（300 步实时预算 5000 ms）');
    eq(C.stats(heavy).inBounds, 600, '性能用例结束后 600 颗粒子仍在界内');
  }

  // 交付文件引用
  const html = read('index.html');
  ok(/<script\s+src="data\.js"><\/script>/.test(html), 'index.html 通过相对路径加载 data.js');
  ok(/<script\s+src="core\.js"><\/script>/.test(html), 'index.html 通过相对路径加载 core.js');
  ok(html.indexOf('src="data.js"') < html.indexOf('src="core.js"'), 'index.html 中 data.js 先于 core.js 加载');
  ok(!/https?:\/\//.test(html.replace(/https?:\/\/www\.w3\.org\/[^"']*/g, '')), 'index.html 不引用任何外部网络资源（SVG 命名空间除外）');
  const standalone = read('standalone.html');
  ok(!/<script\s+src=/.test(standalone), 'standalone.html 不含任何外部 script 引用');
  ok(standalone.indexOf('window.ParticleCore') >= 0 || standalone.indexOf('root.ParticleCore') >= 0, 'standalone.html 已内联 core.js（含 ParticleCore）');
  ok(standalone.indexOf('root.PARTICLE_DATA') >= 0, 'standalone.html 已内联 data.js（含 PARTICLE_DATA）');
  ok(!/<\/script>/i.test(DATA.PRESETS.map(p => p.name).join('')), '预设名称不含脚本结束标记');
}

/* ------------------------------------------------------------------ */
console.log('\n' + passed + ' checks passed');
