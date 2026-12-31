'use strict';
/* ============================================================================
 * 萤潮 · 粒子流场实验室 —— 页面交互自检（jsdom，仅开发/验收用，不随作品运行时依赖）
 * 运行：node evidence/ui-test.cjs
 * 依赖：项目外 tools/node_modules/jsdom（../../../tools/node_modules/jsdom）
 *
 * 说明：
 *   · jsdom 没有真正的 Canvas 2D 与图片编码，这里在 beforeParse 中注入：
 *       - getContext('2d') → 一个记录型空实现（Proxy，所有绘图调用为空操作）；
 *       - toBlob / toDataURL 默认模拟「当前环境无法编码」；测试导出成功路径时再替换为可用的桩；
 *       - HTMLAnchorElement.prototype.click → 记录下载文件名与链接，不真正导航；
 *       - URL.createObjectURL / revokeObjectURL 桩。
 *     这些都是「测试替身」，页面代码本身没有任何测试专用分支（只有 window.__lab 只读调试接口）。
 *   · 第二个 JSDOM 实例把 matchMedia 桩成 matches: true，用来验证 prefers-reduced-motion。
 * ========================================================================== */
const path = require('path');
const { JSDOM, VirtualConsole } = require(path.join(__dirname, '..', '..', '..', 'tools', 'node_modules', 'jsdom'));

const INDEX = path.join(__dirname, '..', 'index.html');
let okCount = 0, failCount = 0;

function check(cond, msg) {
  if (cond) { okCount++; console.log('ok ' + okCount + ' - ' + msg); }
  else { failCount++; console.log('FAIL - ' + msg); }
}
function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

/* 画布与下载替身 */
function installCanvasMocks(win) {
  const gradient = { addColorStop() {} };
  const ctxMock = new Proxy({}, {
    get(t, k) {
      if (k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern') return () => gradient;
      if (k === 'measureText') return () => ({ width: 0 });
      if (k in t) return t[k];
      return function () {};
    },
    set(t, k, v) { t[k] = v; return true; }
  });
  win.HTMLCanvasElement.prototype.getContext = function () { return ctxMock; };
  // 默认模拟「jsdom 无法编码 PNG」：toBlob 回调空值，toDataURL 抛错（页面应走降级提示）
  win.HTMLCanvasElement.prototype.toBlob = function (cb) { cb(null); };
  win.HTMLCanvasElement.prototype.toDataURL = function () { throw new Error('mock: 当前环境不支持 canvas 编码'); };
  win.__clicks = [];
  win.HTMLAnchorElement.prototype.click = function () {
    win.__clicks.push({ download: this.getAttribute('download'), href: this.getAttribute('href') });
  };
  win.URL.createObjectURL = function () { return 'blob:mock/export-1'; };
  win.URL.revokeObjectURL = function () {};
}

async function load(opts) {
  const jsdomErrors = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', e => jsdomErrors.push(String((e && e.message) || e)));
  const fileOpts = {
    runScripts: 'dangerously',
    resources: 'usable',
    pretendToBeVisual: true,
    virtualConsole: vc,
    beforeParse(win) {
      win.__errors = [];
      win.addEventListener('error', ev => win.__errors.push(String((ev.error && ev.error.stack) || ev.message)));
      installCanvasMocks(win);
      if (opts && opts.beforeParse) opts.beforeParse(win);
    }
  };
  if (opts && opts.url) fileOpts.url = opts.url;   // 例：file:///.../index.html#vortex，用于验证地址栏深链
  const dom = await JSDOM.fromFile(INDEX, fileOpts);
  await new Promise(res => {
    if (dom.window.document.readyState === 'complete') res();
    else dom.window.addEventListener('load', res);
  });
  await sleep(140);
  return { dom, win: dom.window, doc: dom.window.document, jsdomErrors };
}

(async () => {
  /* ================= 实例一：默认（无减少动态效果偏好） ================= */
  const env = await load();
  const { win, doc, jsdomErrors } = env;
  const $ = s => doc.querySelector(s);
  const $$ = s => Array.from(doc.querySelectorAll(s));
  const lab = () => win.__lab;

  function setControl(sel, val) {
    const el = $(sel);
    el.value = String(val);
    el.dispatchEvent(new win.Event('input', { bubbles: true }));
  }
  function setSelect(sel, val) {
    const el = $(sel);
    el.value = val;
    el.dispatchEvent(new win.Event('input', { bubbles: true }));
    el.dispatchEvent(new win.Event('change', { bubbles: true }));
  }
  function key(k, code, target) {
    (target || doc).dispatchEvent(new win.KeyboardEvent('keydown', { key: k, code: code || '', bubbles: true, cancelable: true }));
  }

  /* ---------- 1. 脚本加载与初始渲染 ---------- */
  console.log('\n[1] 加载与初始渲染');
  check(!!win.ParticleCore && !!win.PARTICLE_DATA, 'index.html 通过相对路径加载 data.js 与 core.js');
  check(!!lab() && !!lab().getSim(), '调试接口 window.__lab 就绪，模拟已创建');
  const sim = lab().getSim();
  check(sim.seed === 2026 && sim.count === 240, '初始模拟 = 萤潮（种子 2026 / 240 颗）');
  check($$('#presetBar .preset').length === 3, '预设条渲染 3 个按钮');
  check(['flowStrength', 'swirl', 'damping', 'pointerStrength', 'trailLength', 'particleCount'].every(k => !!$('#ctl-' + k) && !!$('#val-' + k)),
    '6 个滑块及其读数 output 齐全');
  check($('label[for="ctl-swirl"]').textContent === '漩涡权重' && $('label[for="ctl-particleCount"]').textContent === '粒子数量', '滑块均有对应 label');
  check(!!$('#ctl-attractor') && !!$('#ctl-colorMode') && $('#ctl-attractor').options.length === 3 && $('#ctl-colorMode').options.length === 3,
    '指针模式 / 着色模式两个下拉各含 3 个选项');
  check(!!$('#btnPlay') && !!$('#btnStep') && !!$('#btnReset') && !!$('#btnExport'), '播放 / 单步 / 重置 / 导出 四个按钮齐全');
  check($('#stage').width === 1600 && $('#stage').height === 900, '画布内部尺寸 1600×900（16:9）');
  check($('#preset-yingchao').classList.contains('active') && doc.body.getAttribute('data-preset') === 'yingchao', '初始预设「萤潮」高亮');
  check($('#ctl-particleCount').value === '240' && $('#val-particleCount').textContent === '240 颗', '初始控件回写：粒子数 240 / 读数「240 颗」');

  /* ---------- 2. 自动播放、读数、暂停 ---------- */
  console.log('\n[2] 播放循环、实时读数、暂停');
  check(doc.body.getAttribute('data-playing') === '1' && $('#btnPlay').textContent === '暂停' && $('#statePill').textContent === '运行中',
    '默认自动播放：按钮显示「暂停」、状态「运行中」');
  await sleep(160);
  check(sim.step > 0, 'requestAnimationFrame 循环推进模拟（step = ' + sim.step + '）');
  check($('#stStep').textContent === String(sim.step), '步数读数与 sim.step 同步（' + sim.step + '）');
  check($('#stChecksum').textContent === win.ParticleCore.hex32(win.ParticleCore.checksum(sim)) && /^0x[0-9a-f]{8}$/.test($('#stChecksum').textContent),
    '校验和读数与内核一致（' + $('#stChecksum').textContent + '）');
  check(/^\d+$/.test($('#stFps').textContent) && Number($('#stFps').textContent) > 0, 'FPS 读数已更新（' + $('#stFps').textContent + '）');
  check($('#stCount').textContent === '240' && /^\d+\.\d$/.test($('#stSpeed').textContent) && /^[\d,]+$/.test($('#stEnergy').textContent),
    '粒子数 / 平均速率 / 能量读数格式正确（' + $('#stSpeed').textContent + ' px/s，' + $('#stEnergy').textContent + ' px²/s²）');

  $('#btnPlay').click();
  check(doc.body.getAttribute('data-playing') === '0' && $('#btnPlay').textContent === '播放' && $('#statePill').textContent === '已暂停',
    '点击「暂停」→ 暂停态，按钮变「播放」');
  await sleep(70);
  const sPaused = sim.step;
  check(sim.step === sPaused, '暂停期间步数冻结（step = ' + sPaused + '）');
  check($('#stFps').textContent === '—', '暂停时 FPS 显示「—」');

  /* ---------- 3. 单步 / 重置 ---------- */
  console.log('\n[3] 单步与重置');
  $('#btnStep').click();
  check(sim.step === sPaused + 1 && $('#stStep').textContent === String(sPaused + 1), '点击「单步」恰好推进 1 步（' + sPaused + ' → ' + sim.step + '）');
  $('#btnStep').click(); $('#btnStep').click();
  check(sim.step === sPaused + 3, '连点 3 次「单步」→ 步数 +3（' + sim.step + '）');
  $('#btnReset').click();
  const freshChecksum = win.ParticleCore.hex32(win.ParticleCore.checksum(win.ParticleCore.createSim(2026, win.PARTICLE_DATA.PRESETS[0].params)));
  check(sim.step === 0 && $('#stStep').textContent === '0', '点击「重置」→ 步数归零');
  check($('#stChecksum').textContent === freshChecksum, '重置后校验和 = 萤潮初始值（' + freshChecksum + '）');
  check(/已重置/.test($('#toast').textContent), '重置提示出现：「' + $('#toast').textContent + '」');

  /* ---------- 4. 预设切换（点击） ---------- */
  console.log('\n[4] 预设切换（点击）');
  $('#preset-vortex').click();
  check(doc.body.getAttribute('data-preset') === 'vortex' && $('#ovName').textContent === '漩涡' && $('#ovEn').textContent === 'Vortex', '点击「漩涡」：主题色 / 标题 / 英文名切换');
  check(sim.count === 360 && $('#ctl-particleCount').value === '360' && $('#stCount').textContent === '360', '漩涡参数生效：360 颗，滑块与读数同步');
  check(sim.params.attractor === 'attract' && $('#ctl-attractor').value === 'attract' && sim.params.swirl === 0.86, '漩涡：指针吸引模式与 0.86 漩涡权重写入控件');
  check(sim.params.colorMode === 'angle' && sim.params.trailLength === 48 && $('#val-trailLength').textContent === '48 步', '漩涡：方向着色 / 48 步拖尾');
  check(sim.step === 0 && $('#preset-vortex').classList.contains('active') && !$('#preset-yingchao').classList.contains('active'), '切换后回到第 0 步、高亮转移到漩涡');
  check(/指针吸引/.test($('#ovSpec').textContent) && /按方向/.test($('#ovSpec').textContent), '画布说明随预设更新：「' + $('#ovSpec').textContent + '」');
  check($('#preset-vortex').getAttribute('aria-pressed') === 'true' && $('#preset-yingchao').getAttribute('aria-pressed') === 'false', '预设按钮 aria-pressed 同步');

  /* ---------- 5. 滑块 / 下拉 ---------- */
  console.log('\n[5] 滑块与下拉');
  setControl('#ctl-flowStrength', 1.5);
  check(sim.params.flowStrength === 1.5 && $('#val-flowStrength').textContent === '1.50×', '拖动「流场强度」→ 1.5，读数「1.50×」');
  check(sim.step === 0, '改非数量参数不重置步数（仍为 0）');
  $('#btnStep').click(); $('#btnStep').click();
  check(sim.step === 2, '再单步两次 → 步数 2');
  setControl('#ctl-trailLength', 60);
  check(sim.params.trailLength === 60 && $('#val-trailLength').textContent === '60 步' && sim.step === 2, '拖动「拖尾长度」→ 60，步数保持 2');
  setControl('#ctl-damping', 0.1);
  check(sim.params.damping === 0.1 && $('#val-damping').textContent === '0.100', '拖动「阻尼」→ 0.1，读数「0.100」');
  setControl('#ctl-swirl', 0.4);
  check(sim.params.swirl === 0.4 && $('#val-swirl').textContent === '0.40', '拖动「漩涡权重」→ 0.4，读数「0.40」');
  setControl('#ctl-pointerStrength', 0.9);
  check(sim.params.pointerStrength === 0.9 && $('#val-pointerStrength').textContent === '0.90', '拖动「指针力度」→ 0.9，读数「0.90」');
  setControl('#ctl-particleCount', 120);
  check(sim.count === 120 && sim.x.length === 120 && sim.step === 0 && $('#stCount').textContent === '120', '粒子数改为 120 → 重新布撒、步数归零、读数 120');
  setSelect('#ctl-attractor', 'repel');
  check(sim.params.attractor === 'repel' && $('#val-attractor').textContent === '排斥', '下拉选择「排斥」→ 参数生效、读数「排斥」');
  setSelect('#ctl-colorMode', 'life');
  check(sim.params.colorMode === 'life' && $('#val-colorMode').textContent === '按年龄', '下拉选择「按年龄」→ 参数生效、读数「按年龄」');

  /* ---------- 6. 鼠标指针 ---------- */
  console.log('\n[6] 指针位置');
  const cv = $('#stage');
  cv.dispatchEvent(new win.MouseEvent('pointermove', { clientX: 1200, clientY: 300, bubbles: true }));
  check(Math.abs(sim.params.pointerX - 1200) < 0.2 && Math.abs(sim.params.pointerY - 300) < 0.2,
    'pointermove(1200,300) → 指针世界坐标 (' + sim.params.pointerX + ', ' + sim.params.pointerY + ')');
  cv.dispatchEvent(new win.MouseEvent('pointermove', { clientX: 5000, clientY: 2000, bubbles: true }));
  check(sim.params.pointerX === 1600 && sim.params.pointerY === 900, '越出画布的指针位置被钳制到 (1600, 900)');
  cv.dispatchEvent(new win.MouseEvent('pointermove', { clientX: -80, clientY: -40, bubbles: true }));
  check(sim.params.pointerX === 0 && sim.params.pointerY === 0, '负坐标指针被钳制到 (0, 0)');

  /* ---------- 7. 键盘快捷键 ---------- */
  console.log('\n[7] 键盘快捷键');
  key('3', 'Digit3');
  check(doc.body.getAttribute('data-preset') === 'erosion' && $('#ovName').textContent === '风蚀' && sim.count === 300, '按键 3 → 预设「风蚀」（300 颗）');
  check(sim.params.attractor === 'repel' && sim.params.trailLength === 14, '风蚀参数生效：指针排斥 / 14 步拖尾');
  key('s', 'KeyS');
  check(sim.step === 1, '按键 S → 单步 1 次（step = 1）');
  key('r', 'KeyR');
  check(sim.step === 0 && /^0x[0-9a-f]{8}$/.test($('#stChecksum').textContent), '按键 R → 重置（step = 0）');
  key('2', 'Digit2');
  check(doc.body.getAttribute('data-preset') === 'vortex' && sim.count === 360, '按键 2 → 预设「漩涡」');
  key('1', 'Digit1');
  check(doc.body.getAttribute('data-preset') === 'yingchao' && sim.count === 240, '按键 1 → 预设「萤潮」');
  key(' ', 'Space');
  check(doc.body.getAttribute('data-playing') === '1' && $('#btnPlay').textContent === '暂停', '空格 → 开始播放');
  await sleep(90);
  check(sim.step > 0, '播放中步数随 rAF 增长（step = ' + sim.step + '）');
  key(' ', 'Space');
  const sAfterSpace = sim.step;
  await sleep(70);
  check(doc.body.getAttribute('data-playing') === '0' && sim.step === sAfterSpace, '再按空格 → 暂停，步数冻结（step = ' + sim.step + '）');
  // 单步在播放中会自动暂停
  key(' ', 'Space');
  await sleep(40);
  key('s', 'KeyS');
  const sStepKey = sim.step;
  await sleep(60);
  check(doc.body.getAttribute('data-playing') === '0' && sim.step === sStepKey, '播放中按 S → 自动暂停并只推进 1 步（step = ' + sim.step + '）');
  // 焦点在滑块上时不拦截按键
  const sw = $('#ctl-swirl');
  sw.focus();
  key('1', 'Digit1', sw);
  check(doc.body.getAttribute('data-preset') === 'yingchao', '焦点在滑块上时按键 1 不触发预设切换');
  sw.blur();

  /* ---------- 8. 导出 PNG：降级与成功两条路径 ---------- */
  console.log('\n[8] 导出 PNG');
  const stepBeforeExport = sim.step;
  const hashBeforeExport = win.ParticleCore.hex32(win.ParticleCore.checksum(sim));
  cv.toBlob = function (cb) { cb(null); };
  cv.toDataURL = function () { throw new Error('mock: 当前环境不支持 canvas 编码'); };
  $('#btnExport').click();
  check(/不支持导出 PNG/.test($('#toast').textContent), '编码不可用 → 降级提示：「' + $('#toast').textContent + '」');
  check(sim.step === stepBeforeExport && win.ParticleCore.hex32(win.ParticleCore.checksum(sim)) === hashBeforeExport, '导出失败不影响模拟状态与校验和');

  cv.toBlob = function (cb) { cb(new win.Blob([new Uint8Array(2048)], { type: 'image/png' })); };
  win.__clicks.length = 0;
  $('#btnExport').click();
  check(win.__clicks.length === 1, '编码可用 → 触发 1 次下载');
  check(/^yingchao-step\d+-[0-9a-f]{8}\.png$/.test(win.__clicks[0].download), '下载文件名 = 预设id-step步数-校验和.png：「' + win.__clicks[0].download + '」');
  check(/^blob:/.test(win.__clicks[0].href), '下载链接为 blob URL');
  check(/已导出 PNG（2 KB）/.test($('#toast').textContent), '导出成功提示含文件大小：「' + $('#toast').textContent + '」');

  // 导出后步数与校验和仍不变
  check(sim.step === stepBeforeExport && win.ParticleCore.hex32(win.ParticleCore.checksum(sim)) === hashBeforeExport, '导出前后模拟状态一致（导出只读当前帧）');

  // 键盘 E 走同一导出入口
  win.__clicks.length = 0;
  key('e', 'KeyE');
  check(win.__clicks.length === 1, '按键 E 触发导出');
  await sleep(40);
  check(win.__errors.length === 0, '实例一：无未捕获的页面错误' + (win.__errors.length ? '：' + win.__errors.join(' | ') : ''));
  check(jsdomErrors.length === 0, '实例一：无 jsdomError' + (jsdomErrors.length ? '：' + jsdomErrors.join(' | ') : ''));

  /* ================= 实例二：prefers-reduced-motion: reduce ================= */
  console.log('\n[9] prefers-reduced-motion: reduce');
  const rm = await load({
    beforeParse(w) {
      w.matchMedia = function (q) {
        return { matches: /prefers-reduced-motion/.test(String(q)), media: String(q), addEventListener() {}, removeEventListener() {} };
      };
    }
  });
  const rdoc = rm.doc;
  const rsim = rm.win.__lab.getSim();
  check(rm.win.__lab.matchesReducedMotion() === true, '实例二：检测到 prefers-reduced-motion: reduce');
  check(rdoc.body.getAttribute('data-playing') === '0' && rdoc.querySelector('#btnPlay').textContent === '播放', '减少动态效果 → 初始静止，按钮显示「播放」');
  check(rdoc.querySelector('#motionNote').hidden === false, '减少动态效果 → 显示静止启动说明条');
  check(rdoc.querySelector('#statePill').textContent === '已暂停', '状态胶囊显示「已暂停」');
  await sleep(180);
  check(rsim.step === 0, 'reduce 模式下等待 180ms 步数仍为 0（未自动播放）');
  rdoc.querySelector('#preset-vortex').click();
  await sleep(80);
  check(rsim.step === 0 && rsim.count === 360, 'reduce 模式下切换预设也不会自动开始（仍为第 0 步）');
  rdoc.querySelector('#btnPlay').click();
  await sleep(110);
  check(rsim.step > 0 && rdoc.querySelector('#btnPlay').textContent === '暂停', '用户主动点击「播放」后开始演化（step = ' + rsim.step + '）');
  rdoc.querySelector('#btnReset').click();
  check(rsim.step === 0, 'reduce 模式下重置同样归零');
  check(rm.win.__errors.length === 0, '实例二：无未捕获的页面错误' + (rm.win.__errors.length ? '：' + rm.win.__errors.join(' | ') : ''));
  check(rm.jsdomErrors.length === 0, '实例二：无 jsdomError' + (rm.jsdomErrors.length ? '：' + rm.jsdomErrors.join(' | ') : ''));

  /* ================= 实例三 / 四 / 五：地址栏深链 ================= */
  console.log('\n[10] 地址栏深链（#预设id 或 #preset=预设id）');
  const { pathToFileURL } = require('url');
  const fileUrl = pathToFileURL(INDEX).href;
  {
    const dl = await load({ url: fileUrl + '#vortex' });
    const d = dl.doc;
    check(dl.win.__lab.getPreset().id === 'vortex' && dl.win.__lab.getSim().count === 360 && d.body.getAttribute('data-preset') === 'vortex',
      '#vortex 启动 → 直接以「漩涡」预设打开（360 颗）');
    check(d.getElementById('ovName').textContent === '漩涡' && d.getElementById('preset-vortex').classList.contains('active') && d.getElementById('preset-yingchao').classList.contains('active') === false,
      '#vortex 启动 → 标题与预设高亮均为漩涡');
    check(/深链/.test(d.getElementById('toast').textContent), '#vortex 启动 → 提示通过深链打开：「' + d.getElementById('toast').textContent + '」');
    check(dl.win.location.hash === '#vortex', '地址栏 hash 保持 #vortex');
    check(dl.win.__errors.length === 0 && dl.jsdomErrors.length === 0, '#vortex 实例：无未捕获错误 / jsdomError');
    dl.dom.window.close();
  }
  {
    const dl = await load({ url: fileUrl + '#preset=erosion' });
    const d = dl.doc;
    check(dl.win.__lab.getPreset().id === 'erosion' && dl.win.__lab.getSim().count === 300 && d.getElementById('ovName').textContent === '风蚀',
      '#preset=erosion 启动 → 直接以「风蚀」预设打开（300 颗）');
    check(dl.win.location.hash === '#erosion', '启动后地址栏 hash 规范化为 #erosion（实际 ' + dl.win.location.hash + '）');
    check(dl.win.__errors.length === 0 && dl.jsdomErrors.length === 0, '#preset=erosion 实例：无未捕获错误 / jsdomError');
    dl.dom.window.close();
  }
  {
    const dl = await load({ url: fileUrl + '#not-a-preset' });
    const d = dl.doc;
    check(dl.win.__lab.getPreset().id === 'yingchao' && dl.win.__lab.getSim().count === 240 && d.getElementById('ovName').textContent === '萤潮',
      '#not-a-preset 未知深链 → 回退到默认预设「萤潮」');
    check(dl.win.location.hash === '#yingchao', '回退后地址栏 hash 写回 #yingchao（实际 ' + dl.win.location.hash + '）');
    check(!/深链/.test(d.getElementById('toast').textContent), '未知深链不显示「深链打开」提示');
    check(dl.win.__errors.length === 0 && dl.jsdomErrors.length === 0, '未知深链实例：无未捕获错误 / jsdomError');
    dl.dom.window.close();
  }

  /* ================= 收尾 ================= */
  console.log('\n总计：' + okCount + ' 项通过，' + failCount + ' 项失败');
  if (failCount === 0) console.log('UI TEST PASSED');
  else console.log('UI TEST FAILED');
  try { env.dom.window.close(); } catch (e) {}
  try { rm.dom.window.close(); } catch (e) {}
  process.exit(failCount === 0 ? 0 : 1);
})().catch(err => {
  console.error('UI 测试运行异常：', err && err.stack ? err.stack : err);
  process.exit(1);
});
