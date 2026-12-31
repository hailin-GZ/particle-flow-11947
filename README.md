# 萤潮 · 粒子流场实验室（粒子效果 · Visual Coding 可交互网页 · 专家）

一件「好看且可被逐位验收」的原创粒子流场作品：约 240–360 颗光点在确定性的二维流场中洄游，拖出由淡到亮的轨迹；观众可以调流场强度、漩涡权重、阻尼、拖尾长度、粒子数，切换三种着色，移动指针去吸引或驱散它们；三套预设场景（萤潮 / 漩涡 / 风蚀）一键切换，一键导出当前帧为 PNG。

全部内容原创虚构、纯本地离线运行、零第三方库 / 字体 / 图片 / 数据。模拟路径不出现 `Math.random(`，给定「种子 + 参数 + 步数」结果可逐位复现。

## 目录与四件套对应

| 部分 | 文件 | 说明 |
|---|---|---|
| ① 原始需求 | `brief.md` | 三轮回溯需求（R1 内核与界面 → R2 预设 / 确定性 / 指针 / 轨迹 → R3 快捷键 / 导出 / 可访问性 / 测试），18 条编号要求 + 统一口径（公式与常数）+ 验收要求 |
| ② 输入素材 | `data.js` | UMD（`window.PARTICLE_DATA` / `module.exports`）：3 个预设（完整 10 参数 + 种子 2026 + `verified` 表值）、8 个控件的元数据（label / 范围 / 步长 / 提示）、3×2 个枚举选项 |
| ③ 参考成品 | `index.html` + `core.js`（或单文件 `standalone.html`） | `core.js`：UMD 模拟内核（`window.ParticleCore`）；`index.html`：原生 HTML/CSS/JS 界面、画布渲染、控制面板、读数、快捷键、PNG 导出、reduce-motion；`standalone.html` 由 `build_standalone.py` 把两个脚本内联生成 |
| ④ 验收 rubric | `rubric.md` | 视觉 V1–V7、功能 F1–F12、定量 Q1–Q10、交付 D1–D6，共 35 条，逐条「是 / 否」+ 验证方法；本次判定 35 / 35 为「是」 |

辅助文件：`check.cjs`（基础断言 173 条）、`verify.cjs`（独立复算 377 条）、`build_standalone.py`（生成单文件版）、`evidence/`（`tests.txt` 真实输出、`ui-test.cjs` / `ui-test.txt` jsdom 交互自检、6 张真实浏览器截图）。

## 怎么运行

**参考成品（两种方式，任选其一，断网可用）**

- 双击 `index.html`（需同目录的 `data.js`、`core.js`）；
- 或双击 `standalone.html`（单文件，两个脚本已内联，便于单独分发）。

打开后默认自动播放「萤潮」。操作方式：

- 右侧面板：4 个按钮（播放/暂停、单步、重置、导出 PNG）+ 6 个滑块 + 2 个下拉；左侧画布下方是 6 项读数与 3 张预设卡片；
- 画布上移动鼠标即可放置指针（漩涡 / 风蚀 预设默认开启指针吸引 / 排斥，画布上会显示影响半径虚线圈）；
- 键盘：`空格` 播放/暂停、`S` 单步、`R` 重置、`1 / 2 / 3` 切换预设、`E` 导出 PNG（焦点在滑块 / 下拉时不拦截）；
- 地址栏深链：`index.html#vortex`、`index.html#preset=erosion` 可直达对应预设；
- 系统开启「减少动态效果」时静止启动并显示说明条，点击「播放」或按空格后才开始演化。

**自动核对（项目根目录，Node 18+，零第三方依赖）**

```sh
node check.cjs     # 173 项基础断言（确定性 / 边界 / 能量 / 流场 / 指针 / 校验和 / 轨迹 / 钳制 / 预设 / 交付文件）
node verify.cjs    # 377 项独立复算（自带一套 PRNG / 噪声 / 流场 / 步进 / 校验和实现，不以内核结果为输入）
```

**页面交互自检（可选，仅验收用，需要 jsdom）**

`evidence/ui-test.cjs` 从项目外的 `../../../tools/node_modules/jsdom` 加载 jsdom，不随作品运行时依赖。jsdom 没有真实 Canvas 2D 与图片编码，脚本在 `beforeParse` 中注入测试替身（空实现的 2D 上下文、可控的 `toBlob / toDataURL` 桩、记录下载的锚点桩），共 5 个 JSDOM 实例（默认 / reduce-motion / 三种深链），验证 88 项：

```sh
node evidence/ui-test.cjs     # 期望：总计 88 项通过，0 项失败 / UI TEST PASSED
```

**重新生成单文件版（可选）**

```sh
python build_standalone.py    # 读 index.html + data.js + core.js → 写 standalone.html
```

## 数字表（本机实跑；种子 2026）

### 三个预设的 120 步校验值（`data.js` 的 `verified` 表 = `core.js` 实跑 = `verify.cjs` 独立复算）

| 预设 | id | 粒子数 | 第 0 步 | 第 1 步 | **第 120 步校验和** | 第 120 步平均速率 | 第 120 步能量 Σ\|v\|² |
|---|---|---|---|---|---|---|---|
| 萤潮 | `yingchao` | 240 | `0xc0ea0988` | `0x262818b9` | **`0x3c508a62`**（1011911266） | **63.0493 px/s** | **1,221,819.38 px²/s²** |
| 漩涡 | `vortex` | 360 | `0x16d9ab57` | `0xd986c152` | **`0xda43316a`**（3661836650） | **156.1177 px/s** | **9,472,065.29 px²/s²** |
| 风蚀 | `erosion` | 300 | `0x1c5a2620` | `0x9ced186f` | **`0xf84cef79`**（4165791609） | **91.5958 px/s** | **3,710,516.62 px²/s²** |

三个预设第 30 / 60 步检查点（`verify.cjs` 输出，单位 px/s、px²/s²）：

| 预设 | 第 30 步 | 第 60 步 | 第 120 步 |
|---|---|---|---|
| 萤潮 | `0x1b26b977` · 63.8214 · 1,270,425.40 | `0x04b7301f` · 62.8739 · 1,202,861.45 | `0x3c508a62` · 63.0493 · 1,221,819.38 |
| 漩涡 | `0x982161e0` · 160.9404 · 9,517,114.31 | `0x67a224d1` · 162.7359 · 9,883,860.48 | `0xda43316a` · 156.1177 · 9,472,065.29 |
| 风蚀 | `0xfb1202ec` · 114.0685 · 5,120,791.62 | `0x59c85bbe` · 104.1977 · 4,288,797.02 | `0xf84cef79` · 91.5958 · 3,710,516.62 |

### 确定性事实

| 事实 | 数字 |
|---|---|
| 同种子（2026）同参数，两次新建跑 1 步 / 120 步 | 校验和、平均速率、能量逐位相同 |
| 萤潮换种子 2027（120 步） | `0xee2b9e47`，平均速率 66.7678 px/s（≠ `0x3c508a62`） |
| 全默认参数 `DEFAULTS`（种子 2026） | 第 1 步 `0xb74de01a`；第 120 步 `0x731a4029`，平均速率 61.6719 px/s |
| `mulberry32(2026)` 首个输出 | `0.45540769933722913` |
| 同种子不同粒子数（第 0 步） | 240 颗 `0xc0ea0988`；360 颗 `0x16d9ab57`；300 颗 `0x1c5a2620` |
| 校验和量化 | 位置量化到 1/8 px 后做 32 位 FNV-1a 风格混洗；同一量化格内微调不改值，跨格即改值 |
| 内核随机源 | 仅 `mulberry32(seed)` 与整数哈希 `hash2`；`core.js` / `index.html` 均不含 `Math.random(`，内核不读系统时钟 |

### 物理与数值边界

| 指标 | 实测 |
|---|---|
| 环面回绕（600 颗 × 300 步，flowStrength 2、swirl 0.9、damping 0、指针排斥力度 1） | 每一步全部粒子都在 `[0,1600)×[0,900)`，`inBounds = 600`；位置范围 x∈[0.0, 1599.8]、y∈[0.0, 900.0] |
| 回绕白盒 | `1599 + 9px → 8`；`899 + 9px → 8`；`0.5 − 4.5px → 1596`；`0.5 − 4.5px → 896` |
| 流场速率上界（flowStrength = 2） | `max \|F\| = 471.5 px/s`（断言 < 480） |
| 流场连续性（0.25 px 位移，flowStrength = 2，swirl ∈ {0, 0.5, 1}） | `max \|ΔF\| = 6.125 px/s`（断言 < 10） |
| 纯涡旋（swirl = 1，flowStrength = 1） | `max \|F\| = 170.000 px/s`；中心正左 `vy = −170`、正右 `vy = +170`（屏幕坐标顺时针） |
| 旋度场无散性（swirl = 0，flowStrength = 1） | 涡量峰值 16.952 s⁻¹；`max \|div F\| = 0.03557` |
| 能量随阻尼衰减（萤潮 120 步） | 阻尼 0 → 1,393,361.69；0.02 → 951,905.31；0.05 → 605,675.68；0.1 → 326,542.56（为无阻尼的 23.4%） |
| 收敛后再施加阻尼 0.1（120 步） | 能量 1,393,362 → 402,436（28.9%）；再 120 步 409,078（波动 1.6%） |
| 指针力方向（90 步后平均距指针） | 吸引 412.7 px < 关闭 489.7 px < 排斥 553.6 px（吸引与排斥差 141.0 px）；`pointerStrength = 0` 与关闭逐位等价 |
| 指针加速度（pointerStrength 0.6，r 为到指针距离） | r = 100 → 1211.1 px/s²；r = 400 → 357.8 px/s²；r = 0 → 0（无奇异）；环面最短位移：指针 (10,450) 吸引 (1590,450) 时沿 +x |
| 轨迹环形缓冲（trailLength 32，240 颗） | 第 1 步后 count 1 / head 1；第 10 步 10 / 10；第 120 步 80 / 40（回绕）；最新样本 = 当前位置 |
| 性能（Node，纯模拟不含绘制） | 600 颗 × 300 步实测 36–48 ms（多次运行 35.7 / 39.3 / 41.5 / 42.4 / 47.4 ms；300 步的实时预算为 5000 ms，断言门槛 3000 ms） |

### 测试计数

| 套件 | 结果 | 说明 |
|---|---|---|
| `node check.cjs` | **173 checks passed** | 12 组：A 洁净度 3 / B PRNG 4 / C 流场 10 / D 边界 15 / E 阻尼 6 / F 指针 11 / G 校验和 8 / H 轨迹 9 / I 钳制与 setParams 40 / J 重置 8 / K 预设 39 / L 统计与交付 20 |
| `node verify.cjs` | **377 independent checks passed** | 数据一致性 42 + 钳制 144（12 组 patch × (1 + 10 键 + 1 基准回退)）+ 流场 124（4 组参数 × (30 点 + 1 计数)）+ 逐步复算 60（3 预设 × 4 检查点 × 4 项 + 每预设 4 项表值比对）+ 交叉校验 7；独立实现与内核最大偏差：平均速率 6.11e-13 px/s、能量 2.42e-8 px²/s²，校验和逐位相等 |
| `node evidence/ui-test.cjs` | **88 项通过，0 项失败 / UI TEST PASSED** | 5 个 JSDOM 实例：默认（66 项）、reduce-motion（10 项）、深链 3 例（12 项） |

## 需求 → 实现 → 测试 对照

| 需求（brief.md） | 实现位置 | 核对 |
|---|---|---|
| 1 离线单页与分层、单文件版 | `index.html` 末尾三处引用；`core.js` / `data.js` 的 UMD 头；`build_standalone.py` | `check.cjs` L 节（script 引用、无外链、standalone 内联）；`ui-test` #1；真实 Chrome 实测两文件 |
| 2 画布 16:9 与响应式 | `index.html` `#stage` + `.stage / #stage / .main / .hud / .presets` + 1080 / 720 断点 | V1 / V7；`check.cjs` D 节（画布属性在 HTML 中 1600×900）；`ui-test` #9；CDP 390 / 1440 溢出检测 |
| 3 确定性内核、无 `Math.random` / 系统时钟 | `core.js` `mulberry32 / hash2 / vnoise / psi / flowAt` | `check.cjs` A / B / C 节；`verify.cjs` [2][3][4]；`ui-test` #65 / #66 |
| 4 粒子与固定步长、`createSim / step / reset / setParams` | `core.js` §3（`DT = 1/60`、`initParticles`、`createSim`、`reset`、`setParams`、`step`、`advance`） | `check.cjs` D / E / H / I / J / L 节；`verify.cjs` [4] |
| 5 环面回绕边界 | `core.js` `step()` 第 ⑤ 步；`stats().inBounds` | `check.cjs` D 节（600 颗 × 300 步逐步核对 + 回绕白盒断言） |
| 6 控制面板与四个按钮、读数区 | `index.html` `buildControls()`、`.controls`、`.hud`、`updateHud()` | `ui-test` #5–#8、#12–#25；V2 |
| 7 三套预设与 `verified` 表值、切换回第 0 步 | `data.js` `PRESETS`；`index.html` `buildPresetBar()`、`applyPreset()` | `check.cjs` K 节；`verify.cjs` [1][4]；`ui-test` #26–#32 |
| 8 参数体系、钳制与 `setParams` 语义 | `core.js` `PARAM_SPEC / clampValue / normalizeParams / setParams` | `check.cjs` I 节；`verify.cjs` [2]（12 组 patch × 10 键 × 2 基准）；`ui-test` #33–#42 |
| 9 指针力（三模式、环面最短位移、衰减、无奇异） | `core.js` `pointerAccel()` + `step()` 第 ② 步；`index.html` `worldFromEvent / onPointer / drawPointer` | `check.cjs` F 节；`verify.cjs` [4]（漩涡用吸引、风蚀用排斥）；`ui-test` #43–#45；V5 |
| 10 轨迹环形缓冲与断线绘制 | `core.js` `alloc / initParticles / step()` 第 ⑥ 步（`trail / trailHead / trailCount`）；`index.html` `drawTrails()` | `check.cjs` H 节；V3 |
| 11 流场参数与三种着色 | `core.js` `flowAt / psi`；`index.html` `stopsAt / preparePaint / SPEED_STOPS / LIFE_STOPS / SPEED_REF / LIFE_REF` | `check.cjs` C / E 节；`verify.cjs` [3]（120 个采样点）；V4 |
| 12 六项实时读数 | `core.js` `checksum / hex32 / stats`；`index.html` `updateHud()` | `check.cjs` G / L 节；`ui-test` #13–#17、#34、#37 |
| 13 键盘快捷键与焦点保护 | `index.html` `onKeyDown()` | `ui-test` #46–#56、#64 |
| 14 PNG 导出与两级降级、文件名口径 | `index.html` `exportName / exportPng / exportByDataUrl / triggerDownload` | `ui-test` #57–#64（失败 / 成功两条路径） |
| 15 prefers-reduced-motion | `index.html` 初始化 `matchMedia`、`onMq` 变化监听、`#motionNote` | `ui-test` #67–#76（独立 JSDOM 实例） |
| 16 深链与状态一致性 | `index.html` `presetIdFromHash()`、`applyPreset()` 内的 hash 回写、`syncControls()` | `ui-test` #77–#88；真实 Chrome 以 `#vortex` / `#erosion` 打开截图 |
| 17 check / verify / evidence 三件测试交付 | `check.cjs`、`verify.cjs`、`evidence/` | D2 / D3 / D4；`evidence/tests.txt` |
| 18 rubric、README、原创与授权 | `rubric.md`、`README.md` | D6；rubric 第 4、5 节 |

## 测试输出（本机实跑，完整内容见 `evidence/tests.txt`）

```text
$ node check.cjs
...
[A. 内核源码洁净度] … [L. 统计字段与交付文件]
173 checks passed

$ node verify.cjs
萤潮 · 粒子流场实验室 —— 独立复算（verify.cjs）
...
  预设   checksum(120 步)   meanSpeed(px/s)   energySum(px²/s²)   verified 表
  萤潮   0x3c508a62        63.0493           1221819.38        0x3c508a62 / 63.0493 / 1221819.38
  漩涡   0xda43316a        156.1177          9472065.29        0xda43316a / 156.1177 / 9472065.29
  风蚀   0xf84cef79        91.5958           3710516.62        0xf84cef79 / 91.5958 / 3710516.62
  独立实现与 core.js 的最大偏差：平均速率 6.11e-13 px/s，能量 2.42e-8 px²/s²（校验和逐位相等）
...
377 independent checks passed

$ node evidence/ui-test.cjs
[1] 加载与初始渲染 … [10] 地址栏深链（#预设id 或 #preset=预设id）
总计：88 项通过，0 项失败
UI TEST PASSED
```

**`verify.cjs` 的独立性**：它自带 `makeRng`（mulberry32 重写）、`makeField`（格点哈希 + 周期性值噪声 + 旋度流 + Rankine 涡旋，常数按 `brief.md` 口径重新敲入）、`TwinSim`（自己的初始化、指针力、单步更新、校验和、速率统计）与 `twinNormalize`（自己的钳制表）；插值刻意写成加权和 `a·(1−t)+b·t` 而非 `a+(b−a)·t`，所以两者只在浮点末位有 ~1e-12 级差异。`core.js` 的 `flowAt / normalizeParams / createSim / step / checksum / stats` 在该文件中只作为**被比对对象**被调用，复算器的输入从不取自它们。

**`evidence/ui-test.cjs` 的边界**：jsdom 没有真实 Canvas 2D 与 PNG 编码，脚本在 `beforeParse` 中注入替身（空实现的 2D 上下文、可控的 `toBlob / toDataURL` 桩、记录下载的锚点桩、`URL.createObjectURL` 桩），再把 `matchMedia` 桩成 `matches: true` 造出 reduce-motion 实例；这证明的是「页面逻辑、DOM 状态机与降级/成功分支」正确，**不等于**像素渲染正确——像素由下面的真实浏览器截图佐证。

## 真实浏览器证据（`evidence/`）

| 文件 | 内容 |
|---|---|
| `screenshot-initial.png` | 未做任何改动的 `index.html`，Chrome headless 1440×1040 视口，打开约 1 秒时的首屏（萤潮，第 7 步左右，拖尾尚短） |
| `screenshot-yingchao.png` | 萤潮成熟帧（约第 430 步）：青→黄绿→暖金的流线尾迹 |
| `screenshot-vortex.png` | 漩涡成熟帧：方向着色的环形彩虹螺旋 + 中心蓝色吸引虚线圈 |
| `screenshot-erosion.png` | 风蚀成熟帧：暖金短拖尾被橙色排斥虚线圈推离中心，形成「风眼」 |
| `screenshot-standalone.png` | 单文件 `standalone.html#yingchao` 成熟帧，与 `index.html` 渲染一致 |
| `screenshot-mobile.png` | 390×844 移动端仿真（CDP `Emulation.setDeviceMetricsOverride`, `mobile: true`）整页截图 |

- 三张预设成熟帧与 `standalone` 截图的做法：把 `index.html` / `standalone.html` 复制成临时文件，在 `</body>` 前加一段只在截图时使用的脚本，页面加载后调用 `window.__lab.core.advance(sim, 420)` 快进 420 步，再由 Chrome headless 截图；临时文件已删除，交付的 `index.html` / `standalone.html` 不含任何快进代码。
- 另用 Chrome DevTools Protocol 在真实渲染环境读取指标（临时脚本已删除）：`index.html#yingchao` @1440×900 → `innerWidth 1440, scrollWidth 1440, ctx=true, fps 60, step 88, errs=[]`；`#yingchao` @390×844 移动仿真 → `innerWidth 390, clientWidth 390, scrollWidth 390, overflowX=false, errs=[]`；`standalone.html#vortex` @1440×900 → `preset=vortex, count=360, ctx=true, fps 58, errs=[]`。

## 来源与授权

- 作品名《萤潮 · 粒子流场实验室》、三个预设「萤潮 / 漩涡 / 风蚀」、全部文案（含虚构需求方「栖萤数字展陈」与三句客户原话）、参数、常量、测试、文档均为本项目**原创虚构**，不来自任何真实展览、企业、产品、论文或个人，不含真实个人信息或生产数据。
- **无第三方素材**：无第三方代码 / 库 / 字体 / 图片 / 音频 / 数据 / 网络请求；页面图标为手写内联 SVG；背景「静水微尘」由 `core.hash2` 在代码内生成；字体只使用系统字体栈；测试用的 jsdom 位于项目外 `tools/node_modules`，仅验收用，不随作品分发。
- 算法均为公开常识并自行编写：mulberry32、32 位整数哈希、周期性值噪声与五次平滑、旋度流、Rankine 涡旋、半隐式欧拉、FNV-1a 风格混洗。
- **授权**：允许用于 AI 模型训练、评测、改写与再加工；可自由修改、再分发与商用，无需署名。
- 数字说明：校验和是 1/8 像素量化后的 32 位整数，在符合 ECMAScript / IEEE-754 的 JS 引擎上应逐位一致；平均速率与能量的打印末位可能随引擎实现有极微差异（`verify.cjs` 用容差 1e-6 与 1e-6 相对容差比对）。

## 已知边界

- **定常流场**：流场不含时间项（确定性优先，使 120 步校验和可被独立复算）。「漩涡」的指针吸引与「风蚀」的指针排斥在长时间运行后会把粒子逐步聚到风眼或推离中心（各约 7–15 秒后形态趋于极端），这是物理模型的自然结果；按 `R` 重置、拖动指针或切换预设即可恢复。
- **指针只取单点**：由鼠标 / 触摸在画布上的位置决定，不支持多点触控与双指手势；触摸设备上移动手指时页面不会滚动（`touch-action: none` 只作用于画布）。
- **导出尺寸固定**：PNG 为 1600×900 逻辑像素（不随屏幕 DPR 放大），只含画布内容，不含 HUD、叠层文字与面板。真实浏览器中的下载保存对话框未自动化测试（jsdom 测试覆盖了成功 / 降级两条代码路径，真实 `toBlob` 行为由标准 API 保证）。
- **实时速度依赖设备**：主循环是固定步长累加器，单帧最多补 4 步并丢弃多余积压（切后台或严重掉帧时不会快进追帧）；因此「每秒推进多少步」随刷新率与负载变化，但「推进 N 步后的结果」与设备无关。
- **着色参考值是固定的**：`speed` 模式以 200 px/s、`life` 模式以 420 步为色带上限裁剪；参数推到极端（如 flowStrength 2、阻尼 0）时颜色会饱和在两端。
- **深链只覆盖预设**：`#预设id` / `#preset=预设id` 仅对三个预设生效，不支持把任意自定义参数编码进链接；自定义参数不持久化（刷新即回到预设值）。
- **可访问性范围**：键盘可达、控件有 `label` / `aria-describedby` / `aria-pressed` / `aria-keyshortcuts`、支持 reduce-motion，读数区为文本数字且颜色不是唯一信息通道；但未做屏幕阅读器逐控件播报实测，也未做高对比度强制模式（`forced-colors`）适配。
- **实测环境**：Node v22.23.4（Windows 11，Git Bash）、Chrome headless（Windows）真实渲染、jsdom（项目外 `tools/node_modules`）。未在 Safari / Firefox 实机验证；页面脚本为 ES2015 级别（`const / let`、`TypedArray`、`class` 仅出现在 `verify.cjs`），使用标准 Canvas 2D API 与 `canvas.toBlob`（带 `toDataURL` 回退）。
- **单文件版与源文件的关系**：`standalone.html` 是生成物；若修改了 `index.html` / `data.js` / `core.js`，请重新运行 `python build_standalone.py`（`check.cjs` L 节会核对单文件版已内联两个脚本、无外部 `script` 引用）。
