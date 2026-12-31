/* ============================================================================
 * 萤潮 · 粒子流场实验室 —— 模拟内核 core.js（UMD）
 * ----------------------------------------------------------------------------
 * 设计口径（与 brief.md「统一口径」、verify.cjs 的独立实现逐条一致）：
 *   · 世界坐标固定 1600 × 900（16:9），单位 px；时间步长固定 dt = 1/60 s。
 *   · 边界为「环面回绕」：x 越出 [0,1600) 即 ±1600，y 越出 [0,900) 即 ±900。
 *   · 流场 = 周期性值噪声势函数 ψ 的旋度（无散度）+ 绕中心的 Rankine 涡旋（屏幕坐标下顺时针）；
 *     不含时间项，是「定常」流场；模拟路径中不使用 Math.random / Date。
 *   · 每步更新（半隐式欧拉），对所有粒子依次执行：
 *       F  = flowAt(p)                         流场速度（px/s）
 *       v ← v + (F − v) · RELAX                向流场速度松弛（RELAX = 0.1）
 *       v ← v + a_ptr(p) · dt                  指针吸引/排斥（仅 attractor ≠ off）
 *       v ← v · (1 − damping)                  阻尼
 *       p ← p + v · dt                         推进
 *       越界则回绕；年龄 +1；写入轨迹环形缓冲（trailLength > 0 时）
 *   · 粒子按种子从 mulberry32(seed) 依次取 4 个随机数：x, y, vx, vy。
 *   · 校验和 checksum：逐粒子 qx = round(x·8) & 0xffff，qy = round(y·8) & 0xffff，
 *       h = 0x811c9dc5
 *       h = imul(h ^ qx, 0x01000193)
 *       h = imul(h ^ qy, 0x01000193)
 *       h = (h ^ (h >>> 15)) >>> 0
 *     结果取无符号 32 位，以 8 位十六进制展示。
 * ========================================================================== */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ParticleCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ============================ 0. 常量 ============================ */
  const W = 1600;               // 世界宽（px）
  const H = 900;                // 世界高（px）
  const DT = 1 / 60;            // 固定步长（s）
  const CX = W / 2;             // 涡旋中心 x
  const CY = H / 2;             // 涡旋中心 y
  const MAX_TRAIL = 80;         // 轨迹环形缓冲容量（= trailLength 上限）
  const Q = 8;                  // 校验和量化：1/8 像素

  const RELAX = 0.1;            // 速度向流场速度松弛的比例（每步）
  const CURL_GAIN = 12000;       // 旋度势梯度 → 速度（px/s）
  const TANGENT_SPEED = 170;    // 涡旋切向速度上限（px/s）
  const CORE_RADIUS = 100;      // 涡核半径：内部近似刚体旋转
  const POINTER_ACC = 2400;     // 指针加速度基准（px/s²）
  const POINTER_R0 = 230;       // 指针影响半径（px）
  const INIT_SPEED = 40;        // 初始速度扰动幅度（px/s）
  const DEFAULT_SEED = 2026;

  /* ============================ 1. 参数规格 ============================ */
  /* 所有可调参数、默认值与取值范围（setParams 会按此校验 / 钳制） */
  const PARAM_SPEC = {
    particleCount:   { type: 'int',  min: 60,  max: 600, def: 240 },
    flowStrength:    { type: 'num',  min: 0,   max: 2,   def: 1 },
    swirl:           { type: 'num',  min: 0,   max: 1,   def: 0.3 },
    damping:         { type: 'num',  min: 0,   max: 0.1, def: 0.01 },
    attractor:       { type: 'enum', values: ['off', 'attract', 'repel'], def: 'off' },
    pointerX:        { type: 'num',  min: 0,   max: W,   def: CX },
    pointerY:        { type: 'num',  min: 0,   max: H,   def: CY },
    pointerStrength: { type: 'num',  min: 0,   max: 1,   def: 0.6 },
    trailLength:     { type: 'int',  min: 0,   max: MAX_TRAIL, def: 28 },
    colorMode:       { type: 'enum', values: ['speed', 'angle', 'life'], def: 'speed' }
  };
  const PARAM_KEYS = Object.keys(PARAM_SPEC);

  /* 单个参数的钳制规则；非法值（非数、非枚举）回退到 fallback */
  function clampValue(key, v, fallback) {
    const spec = PARAM_SPEC[key];
    if (spec.type === 'enum') {
      return spec.values.indexOf(v) >= 0 ? v : fallback;
    }
    if (typeof v !== 'number' || !isFinite(v)) return fallback;
    let x = spec.type === 'int' ? Math.round(v) : v;
    if (x < spec.min) x = spec.min;
    if (x > spec.max) x = spec.max;
    return x;
  }

  /* 用 patch 覆盖 base（缺省为默认值），返回一份全新的、已钳制的参数对象 */
  function normalizeParams(patch, base) {
    const out = {};
    for (let i = 0; i < PARAM_KEYS.length; i++) {
      const key = PARAM_KEYS[i];
      const fallback = base && typeof base[key] !== 'undefined' ? base[key] : PARAM_SPEC[key].def;
      if (patch && typeof patch === 'object' && Object.prototype.hasOwnProperty.call(patch, key)) {
        out[key] = clampValue(key, patch[key], fallback);
      } else {
        out[key] = fallback;
      }
    }
    return out;
  }

  const DEFAULTS = normalizeParams(null);

  /* ============================ 2. 确定性随机与噪声 ============================ */
  /* mulberry32：32 位种子 PRNG，返回 [0,1) */
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function next() {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t = (t + Math.imul(t ^ (t >>> 7), t | 61)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* 整数格点哈希 → [0,1)（不依赖 Math.random） */
  function hash2(ix, iy, salt) {
    let h = Math.imul(ix | 0, 0x27d4eb2d) ^ Math.imul(iy | 0, 0x165667b1) ^ Math.imul(salt | 0, 0x9e3779b1);
    h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }

  /* 正模：结果落在 [0, n) */
  function mod(a, n) { return ((a % n) + n) % n; }

  /* 周期性值噪声：格坐标 (x, y)，格点值由 hash2 决定，周期为 (px, py) 个格
   * 插值权重使用五次平滑曲线 6t⁵ − 15t⁴ + 10t³（一、二阶导数连续） */
  function vnoise(x, y, salt, px, py) {
    const ix = Math.floor(x), iy = Math.floor(y);
    const fx = x - ix, fy = y - iy;
    const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
    const uy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const x0 = mod(ix, px), x1 = mod(ix + 1, px);
    const y0 = mod(iy, py), y1 = mod(iy + 1, py);
    const v00 = hash2(x0, y0, salt), v10 = hash2(x1, y0, salt);
    const v01 = hash2(x0, y1, salt), v11 = hash2(x1, y1, salt);
    const top = v00 + (v10 - v00) * ux;
    const bot = v01 + (v11 - v01) * ux;
    return top + (bot - top) * uy;
  }

  /* 两个倍频程的盐值（由种子派生，保证不同种子得到不同流场） */
  function saltA(seed) { return ((seed | 0) ^ 0x5bd1e995) | 0; }
  function saltB(seed) { return ((seed | 0) + 0x1b873593) | 0; }

  /* 流势 ψ(x, y)：主倍频程 波长 100px（16×9 格）+ 次倍频程 波长 50px（32×18 格，幅值 0.35）
   * 两个倍频程都在环面上严格周期，因此回绕边界处流场连续 */
  function psi(x, y, seed) {
    return vnoise(x / 100, y / 100, saltA(seed), 16, 9)
         + 0.35 * vnoise(x / 50, y / 50, saltB(seed), 32, 18);
  }

  /* 流场速度 F(x, y)（px/s）：
   *   旋度部分：(∂ψ/∂y, −∂ψ/∂x) · CURL_GAIN · flowStrength · (1 − swirl)   —— 无散度，粒子不抱团
   *   涡旋部分：绕 (CX, CY) 的切向速度 (-dy, dx)，屏幕坐标下为顺时针；速率 TANGENT_SPEED · flowStrength · swirl
   *             半径 r > CORE_RADIUS 时为常数速率，r ≤ CORE_RADIUS 时线性衰减（Rankine 涡）
   * params 需为已归一化的完整参数对象；seed 缺省 2026。 */
  function flowAt(x, y, params, seed) {
    const sd = (seed === undefined || seed === null) ? DEFAULT_SEED : (seed | 0);
    const strength = params.flowStrength;
    const swirl = params.swirl;

    // 中心差分求 ψ 的梯度（步长 1px）
    const gx = (psi(x + 1, y, sd) - psi(x - 1, y, sd)) / 2;
    const gy = (psi(x, y + 1, sd) - psi(x, y - 1, sd)) / 2;

    // 旋度流
    const curlW = strength * CURL_GAIN * (1 - swirl);
    let fx = curlW * gy;
    let fy = -curlW * gx;

    // 涡旋
    if (swirl > 0) {
      const dx = x - CX, dy = y - CY;
      const r = Math.sqrt(dx * dx + dy * dy);
      const k = strength * TANGENT_SPEED * swirl / (r > CORE_RADIUS ? r : CORE_RADIUS);
      fx += -dy * k;
      fy += dx * k;
    }
    return { vx: fx, vy: fy };
  }

  /* 指针力产生的加速度（px/s²）：
   *   位移取环面最短位移（|dx| ≤ 800，|dy| ≤ 450）；
   *   衰减 1 / (1 + (r / POINTER_R0)²)；
   *   attract → 指向指针（−位移方向）；repel → 背离指针（+位移方向）。 */
  function pointerAccel(px, py, params) {
    if (params.attractor !== 'attract' && params.attractor !== 'repel') return { ax: 0, ay: 0 };
    let dx = px - params.pointerX;
    let dy = py - params.pointerY;
    if (dx > W / 2) dx -= W; else if (dx < -W / 2) dx += W;
    if (dy > H / 2) dy -= H; else if (dy < -H / 2) dy += H;
    const r2 = dx * dx + dy * dy;
    const r = Math.sqrt(r2);
    if (r < 1e-9) return { ax: 0, ay: 0 };
    const falloff = 1 / (1 + r2 / (POINTER_R0 * POINTER_R0));
    const mag = POINTER_ACC * params.pointerStrength * falloff;
    const sign = params.attractor === 'attract' ? -1 : 1;
    return { ax: sign * mag * dx / r, ay: sign * mag * dy / r };
  }

  /* ============================ 3. 模拟状态 ============================ */
  /* 状态结构（字段全部公开，UI 只读使用）：
   *   seed, dt, params, count, step
   *   x, y, vx, vy : Float64Array(count)   位置（px）与速度（px/s）
   *   age          : Uint32Array(count)    粒子年龄（步）
   *   trail        : Float64Array(count · MAX_TRAIL · 2)  每粒子定长环形缓冲，按 [x, y] 交错存放
   *   trailHead    : Uint8Array(count)     下一个写入槽位
   *   trailCount   : Uint8Array(count)     已写入样本数（≤ MAX_TRAIL）
   * 第 i 个粒子第 k 个样本（k=0 为最新）位于槽位 (trailHead[i] − 1 − k + MAX_TRAIL) % MAX_TRAIL，
   * 偏移 base = (i · MAX_TRAIL + slot) · 2。绘制时取 k < min(trailCount[i], params.trailLength)。 */

  function alloc(sim) {
    const n = sim.count;
    sim.x = new Float64Array(n);
    sim.y = new Float64Array(n);
    sim.vx = new Float64Array(n);
    sim.vy = new Float64Array(n);
    sim.age = new Uint32Array(n);
    sim.trail = new Float64Array(n * MAX_TRAIL * 2);
    sim.trailHead = new Uint8Array(n);
    sim.trailCount = new Uint8Array(n);
  }

  /* 按种子重新布撒粒子并清空轨迹；步数归零 */
  function initParticles(sim) {
    const n = sim.count;
    const rnd = mulberry32(sim.seed >>> 0);
    sim.trail.fill(0);
    sim.trailHead.fill(0);
    sim.trailCount.fill(0);
    sim.age.fill(0);
    for (let i = 0; i < n; i++) {
      const x = rnd() * W;
      const y = rnd() * H;
      const vx = (rnd() * 2 - 1) * INIT_SPEED;
      const vy = (rnd() * 2 - 1) * INIT_SPEED;
      sim.x[i] = x;
      sim.y[i] = y;
      sim.vx[i] = vx;
      sim.vy[i] = vy;
    }
    sim.step = 0;
  }

  /* 创建模拟：seed 缺省 2026；params 为部分或完整参数，缺省项取默认值 */
  function createSim(seed, params) {
    const s = (seed === undefined || seed === null) ? DEFAULT_SEED : (seed | 0);
    const p = normalizeParams(params || null, null);
    const sim = { seed: s, dt: DT, params: p, count: p.particleCount, step: 0 };
    alloc(sim);
    initParticles(sim);
    return sim;
  }

  /* 重置：保留种子与参数，重新布撒并清空轨迹、步数归零 */
  function reset(sim) {
    initParticles(sim);
    return sim;
  }

  /* 更新参数（patch 可只含部分键）：
   *   · 每个键按 PARAM_SPEC 钳制；非法值回退到当前值；未知键忽略；
   *   · particleCount 变化时：按种子重新布撒粒子、清空轨迹、步数归零（等价于以新数量新建）；
   *   · 其余参数即时生效，不重置步数。 */
  function setParams(sim, patch) {
    const next = normalizeParams(patch || null, sim.params);
    const countChanged = next.particleCount !== sim.count;
    sim.params = next;
    if (countChanged) {
      sim.count = next.particleCount;
      alloc(sim);
      initParticles(sim);
    }
    return sim;
  }

  /* 推进一个固定步长；返回 sim 自身便于链式调用 */
  function step(sim) {
    const p = sim.params;
    const n = sim.count;
    const dt = sim.dt;
    const damp = 1 - p.damping;
    const usePointer = p.attractor !== 'off' && p.pointerStrength > 0;
    const L = p.trailLength;
    const x_ = sim.x, y_ = sim.y, vx_ = sim.vx, vy_ = sim.vy;

    for (let i = 0; i < n; i++) {
      let x = x_[i], y = y_[i], vx = vx_[i], vy = vy_[i];

      // ① 向流场速度松弛
      const f = flowAt(x, y, p, sim.seed);
      vx += (f.vx - vx) * RELAX;
      vy += (f.vy - vy) * RELAX;

      // ② 指针力
      if (usePointer) {
        const a = pointerAccel(x, y, p);
        vx += a.ax * dt;
        vy += a.ay * dt;
      }

      // ③ 阻尼
      vx *= damp;
      vy *= damp;

      // ④ 推进
      x += vx * dt;
      y += vy * dt;

      // ⑤ 环面回绕（单步位移远小于世界尺寸，最多越界一次）
      if (x >= W) x -= W; else if (x < 0) x += W;
      if (y >= H) y -= H; else if (y < 0) y += H;
      // 数值兜底：仅在出现非有限值时触发（正常路径不会进入）
      if (!(x >= 0 && x < W)) x = 0;
      if (!(y >= 0 && y < H)) y = 0;

      x_[i] = x; y_[i] = y; vx_[i] = vx; vy_[i] = vy;
      sim.age[i] += 1;

      // ⑥ 轨迹环形缓冲
      if (L > 0) {
        const slot = sim.trailHead[i];
        const base = (i * MAX_TRAIL + slot) * 2;
        sim.trail[base] = x;
        sim.trail[base + 1] = y;
        sim.trailHead[i] = (slot + 1) % MAX_TRAIL;
        if (sim.trailCount[i] < MAX_TRAIL) sim.trailCount[i] += 1;
      }
    }

    sim.step += 1;
    return sim;
  }

  /* 连续推进 n 步 */
  function advance(sim, n) {
    for (let k = 0; k < n; k++) step(sim);
    return sim;
  }

  /* ============================ 4. 统计与校验和 ============================ */
  /* 位置校验和：量化到 1/8 像素后做 FNV-1a 风格混洗（口径见文件头） */
  function checksum(sim) {
    let h = 0x811c9dc5;
    const n = sim.count, x = sim.x, y = sim.y;
    for (let i = 0; i < n; i++) {
      const qx = Math.round(x[i] * Q) & 0xffff;
      const qy = Math.round(y[i] * Q) & 0xffff;
      h = Math.imul(h ^ qx, 0x01000193);
      h = Math.imul(h ^ qy, 0x01000193);
      h = (h ^ (h >>> 15)) >>> 0;
    }
    return h >>> 0;
  }

  /* 无符号 32 位整数 → "0x" + 8 位十六进制 */
  function hex32(n) {
    return '0x' + (n >>> 0).toString(16).padStart(8, '0');
  }

  /* 统计量：
   *   step, count, time（= step · dt）
   *   meanSpeed = Σ|v| / N（px/s）
   *   energySum = Σ|v|²（px²/s²）
   *   inBounds  = 位于 [0,W)×[0,H) 内的粒子数（回绕边界下应恒等于 count）
   *   checksum / checksumHex */
  function stats(sim) {
    const n = sim.count;
    let speedSum = 0, energy = 0, inb = 0;
    for (let i = 0; i < n; i++) {
      const vx = sim.vx[i], vy = sim.vy[i];
      const s2 = vx * vx + vy * vy;
      speedSum += Math.sqrt(s2);
      energy += s2;
      const x = sim.x[i], y = sim.y[i];
      if (x >= 0 && x < W && y >= 0 && y < H) inb += 1;
    }
    const c = checksum(sim);
    return {
      step: sim.step,
      count: n,
      time: sim.step * DT,
      meanSpeed: speedSum / n,
      energySum: energy,
      inBounds: inb,
      checksum: c,
      checksumHex: hex32(c)
    };
  }

  /* 便捷函数：新建模拟 → 推进 steps 步 → 返回统计量 */
  function simulate(seed, params, steps) {
    const sim = createSim(seed, params);
    advance(sim, steps || 0);
    return stats(sim);
  }

  /* ============================ 5. 导出 ============================ */
  return {
    // 常量
    W: W, H: H, DT: DT, CX: CX, CY: CY, MAX_TRAIL: MAX_TRAIL, Q: Q,
    RELAX: RELAX, CURL_GAIN: CURL_GAIN, TANGENT_SPEED: TANGENT_SPEED, CORE_RADIUS: CORE_RADIUS,
    POINTER_ACC: POINTER_ACC, POINTER_R0: POINTER_R0, INIT_SPEED: INIT_SPEED,
    DEFAULT_SEED: DEFAULT_SEED,
    // 参数
    PARAM_SPEC: PARAM_SPEC, PARAM_KEYS: PARAM_KEYS, DEFAULTS: DEFAULTS,
    clampValue: clampValue, normalizeParams: normalizeParams,
    // 随机与流场
    mulberry32: mulberry32, hash2: hash2, vnoise: vnoise, psi: psi,
    flowAt: flowAt, pointerAccel: pointerAccel,
    // 模拟
    createSim: createSim, reset: reset, setParams: setParams, step: step, advance: advance,
    // 统计
    checksum: checksum, hex32: hex32, stats: stats, simulate: simulate
  };
});
