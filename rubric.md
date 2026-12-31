# 萤潮 · 粒子流场实验室 —— 验收 rubric

> 判定口径：每条只允许「是 / 否」。**「是」= 本仓库交付物在本机（Windows / Node v22.23.4 / Chrome headless 真实渲染）实测满足**；任何一条为「否」即视为未完成。
> 复核前置：在项目根目录执行 `node check.cjs`、`node verify.cjs`、`node evidence/ui-test.cjs`（前两条零依赖；第三条需要项目外 `tools/node_modules/jsdom`，仅验收用）。
> 文中「ui-test #N」指 `evidence/ui-test.txt` 中第 N 条 `ok` 记录；「tests.txt 第 N 行」指 `evidence/tests.txt` 的行号。

## 0. 判定汇总

| 维度 | 条目 | 判定「是」 | 判定「否」 |
|---|---|---|---|
| 视觉 V1–V7 | 7 | 7 | 0 |
| 功能 F1–F12 | 12 | 12 | 0 |
| 定量 Q1–Q10 | 10 | 10 | 0 |
| 交付 D1–D6 | 6 | 6 | 0 |
| **合计** | **35** | **35** | **0** |

---

## 1. 视觉（V1–V7）

| 编号 | 判定问题（是 / 否） | 验证方法 | 本次判定 |
|---|---|---|---|
| V1 | 画布是否为 16:9，且在 1440 桌面与 390 移动宽度下都等比缩放、无横向溢出？ | `#stage` 宽 100%、`height:auto`、`aspect-ratio:16/9`，内部分辨率 1600×900。Chrome CDP 实测：1440 视口 `innerWidth=1440, scrollWidth=1440`；390 视口（移动仿真）`innerWidth=390, scrollWidth=390`，两次 `overflowX=false`。截图 `evidence/screenshot-initial.png`、`screenshot-mobile.png`。 | 是 |
| V2 | 是否为深色中性舞台，并具备「画布主体 → 读数条 → 控制面板 / 预设条」三层清晰层次，叠层文字可读？ | 目视 `evidence/screenshot-initial.png`：深空蓝黑底（`#05070d` + 两处低饱和径向渐变），标题 / 状态胶囊 / 参数摘要均为圆角半透明底衬（`rgba(6,10,19,.5)` + `backdrop-filter: blur(3px)`）+ 文本阴影；读数条 6 格等宽、面板为 4 张卡片。 | 是 |
| V3 | 拖尾是否可见、旧段淡新段亮，且环面回绕处不出现横贯画面的错误连线？ | 目视 `screenshot-yingchao.png`（每颗光点拖出青→金渐变尾迹）、`screenshot-vortex.png`（长螺旋尾迹）。代码 `index.html` `drawTrails()`：每颗粒子分「旧段 / 新段」两次描边（透明度 0.20/0.15 与 0.62/0.52，线宽 1.8 与 3.2）；相邻样本 `\|Δx\| > 800` 或 `\|Δy\| > 450` 时 `moveTo` 另起一段。 | 是 |
| V4 | 粒子是否为「光晕 + 亮芯」双层，且三种着色模式肉眼可区分？ | 代码 `drawHeads()`：光晕半径 8.5（α≈0.15）+ 亮芯半径 3.1（α≈0.97）。`screenshot-yingchao.png` 按速度（青蓝→黄绿→暖金）；`screenshot-vortex.png` 按方向（色相随切向角连续变化，形成环形彩虹）；`screenshot-erosion.png` 按年龄（画面为暖金，重置后从冷蓝起步）。切换「着色模式」下拉即可对照。 | 是 |
| V5 | 指针模式非「关闭」时，画布是否显示影响半径虚线圈与中心标记，且吸引 / 排斥配色不同？ | `screenshot-vortex.png` 画面中心可见蓝色虚线圆（半径 = `POINTER_R0 = 230` 世界 px）与中心标记（`rgb(122,162,255)`）；`screenshot-erosion.png` 为橙色虚线圆（`rgb(240,162,107)`）；「关闭」模式下不绘制（`drawPointer()` 提前返回）。 | 是 |
| V6 | 三个预设是否各有独立强调色，切换时按钮、滑块、标签、状态灯是否同步换色？ | 三张预设截图对比：萤潮 `#ffd166`（金）、漩涡 `#86a8ff`（蓝紫）、风蚀 `#f2a973`（橙）。实现为 `body[data-preset="…"]` 切换 `--accent / --accent-soft / --accent-ink`，主按钮、滑块填充与滑钮光晕、字段读数、预设高亮边框、标题序号、状态灯均引用 `var(--accent)`。 | 是 |
| V7 | 响应式是否成立：窄屏单列、读数条 6→3→2 列、预设 3→1 列，且 390px 宽度无横向滚动？ | Chrome CDP 390×844 移动仿真（`mobile: true`）实测 `innerWidth=390, clientWidth=390, scrollWidth=390, body.scrollWidth=390`，`overflowX=false`；整页截图 `evidence/screenshot-mobile.png` 显示单列布局（画布→6 格读数变 2 列→预设 3 张单列→面板卡片纵向排列），无裁切、无横滚。CSS 断点：1080px 单列 + 读数 3 列；720px 预设 1 列 + 读数 2 列 + 隐藏口径胶囊与右下提示。 | 是 |

---

## 2. 功能（F1–F12）

| 编号 | 判定问题（是 / 否） | 验证方法 | 本次判定 |
|---|---|---|---|
| F1 | 双击 `index.html` 与双击 `standalone.html` 是否都能离线运行，且无未捕获错误？ | 真实 Chrome（headless=new，真实 Canvas 2D）经 CDP 打开两份文件：`index.html#yingchao` → `preset=yingchao, count=240, ctx=true, fps=60, errs=[]`；`standalone.html#vortex` → `preset=vortex, count=360, ctx=true, fps=58, errs=[]`。jsdom：ui-test #65/#66（实例一无页面错误、无 jsdomError）、#75/#76、#81、#84、#88。`check.cjs` L 节核对 `index.html` 只以相对路径引入 `data.js`、`core.js`，`standalone.html` 不含任何 `<script src=`。 | 是 |
| F2 | 是否默认自动播放；点击「暂停」后步数是否冻结、按钮变「播放」、状态变「已暂停」、FPS 显示「—」？ | ui-test #12（默认自动播放）、#13（rAF 推进 step=17）、#18、#19（暂停后 step 冻结）、#20（FPS 显示「—」）。 | 是 |
| F3 | 「单步」是否每次恰好推进 1 步；播放中按 S / 点「单步」是否先自动暂停再推进 1 步？ | ui-test #21（17 → 18，读数同步）、#22（连点 3 次 +3）、#55（播放中按 S → 自动暂停且只 +1）。 | 是 |
| F4 | 「重置」后步数是否归零、校验和是否回到萤潮初始值 `0xc0ea0988`、轨迹是否清空？ | ui-test #23（步数归零）、#24（校验和 = `0xc0ea0988`）、#25（提示出现）；`check.cjs` J 节：重置后 step=0、校验和与初始一致、`trailCount` 与 `age` 全部清零、重放 50 步逐位一致。 | 是 |
| F5 | 点击三个预设按钮，名称、英文名、参数、控件值、控件读数、强调色、第 0 步是否全部同步？ | ui-test #26–#32：切到「漩涡」后 `data-preset=vortex`、`ovName=漩涡`、360 颗、`attractor=attract`、`swirl=0.86`、`colorMode=angle`、`trailLength=48`、step=0、高亮与 `aria-pressed` 转移、说明文字变为「拖尾 48 步 · 按方向着色 · 指针吸引 · 流场 1.15×」。 | 是 |
| F6 | 6 个滑块与 2 个下拉是否都有 label 与读数、调参即时生效；改粒子数是否重新布撒并归零步数，而改其它参数不重置步数？ | ui-test #5–#8（控件与 label 齐全）、#33–#42（流场强度 1.5 → 「1.50×」；改非数量参数后 step 保持 2；拖尾 60；阻尼 0.1 → 「0.100」；漩涡 0.4；指针力度 0.9 → 「0.90」；粒子数 120 → `sim.x.length=120`、step 归零、读数 120；下拉「排斥」「按年龄」生效）；`check.cjs` I 节 30 余条钳制与 `setParams` 语义断言。 | 是 |
| F7 | 鼠标移动是否更新指针世界坐标并钳制在 `[0,1600] × [0,900]`；三种指针模式对粒子距离的作用方向是否正确？ | ui-test #43–#45（(1200,300) 精确映射；越界钳到 (1600,900)；负坐标钳到 (0,0)）；`check.cjs` F 节：90 步后平均距指针 吸引 412.7 < 关闭 489.7 < 排斥 553.6（差 141.0 px），吸引/排斥加速度等大反向，`pointerStrength=0` 与 off 逐位等价。 | 是 |
| F8 | 空格 / S / R / 1 / 2 / 3 / E 是否全部有效；焦点在滑块或下拉时是否不拦截按键？ | ui-test #46–#56（3→风蚀、S 单步、R 重置、2→漩涡、1→萤潮、空格播放/暂停、播放中 S 自动暂停、滑块聚焦时按 1 不切预设）、#64（E 触发导出）。 | 是 |
| F9 | 导出 PNG：编码可用时是否触发下载且文件名符合 `<预设id>-step<步数>-<校验和>.png`；编码不可用时是否给出降级提示且不改变模拟状态？ | ui-test #57–#64（jsdom 用测试替身分别模拟「编码失败」与「编码成功」）：失败 → 提示「当前环境不支持导出 PNG（Canvas 编码不可用）…」且校验和不变；成功 → 1 次下载、`blob:` 链接、文件名 `yingchao-step8-a1fdc2be.png`、提示含「2 KB」、导出前后校验和不变。代码：`exportPng → toBlob → (blob 为空/异常) exportByDataUrl(toDataURL) → 统一降级提示`，全程 `try/catch`。 | 是 |
| F10 | `prefers-reduced-motion: reduce` 时是否静止启动、显示说明条，且只有用户主动播放后才演化？ | ui-test #67–#76（第二实例）：检测到 reduce → 初始 `data-playing=0`、按钮「播放」、状态「已暂停」、说明条 `hidden=false`；等待 180ms 步数仍为 0；切换预设也不会自动开始；点击「播放」后 step=6。代码另监听 `matchMedia` 的 `change`：运行中切到 reduce 会自动暂停。 | 是 |
| F11 | 地址栏深链 `#vortex` / `#preset=erosion` 是否直达对应预设，未知 hash 是否回退萤潮，hash 是否规范化回写？ | ui-test #77–#88：`#vortex` → 漩涡 360 颗 + 标题/高亮/提示「已通过地址栏深链打开预设「漩涡」」；`#preset=erosion` → 风蚀 300 颗且 hash 规范化为 `#erosion`；`#not-a-preset` → 回退萤潮且 hash 写回 `#yingchao`、不显示深链提示。真实 Chrome 以 `#vortex` / `#erosion` 打开（截图 `screenshot-vortex.png`、`screenshot-erosion.png`，经临时快进副本）即渲染对应预设，页面底部提示「已通过地址栏深链打开预设…」。 | 是 |
| F12 | 6 项实时读数（FPS、粒子数、平均速率、能量、步数、校验和）是否与内核一致，并在暂停时随单步 / 重置 / 调参立即刷新？ | ui-test #13–#17（步数读数 = `sim.step`、校验和 = `hex32(checksum(sim))`、FPS 为数字、速率与能量格式正确、粒子数 240）、#34、#37（暂停中调参后读数即时变化）、#23/#24（重置后读数归零）；`check.cjs` L 节核对 `stats` 七个字段均为有限数且 `time = step/60`。 | 是 |

---

## 3. 定量（Q1–Q10）

> 复算提示：以下数字都可用一行命令复核，例如 `node -e "const C=require('./core.js'),D=require('./data.js');console.log(C.simulate(2026,D.PRESETS[0].params,120))"`。

| 编号 | 判定问题（是 / 否） | 实测数字与验证方法 | 本次判定 |
|---|---|---|---|
| Q1 | 萤潮（yingchao）在种子 2026、120 步后的校验和是否等于 `0x3c508a62`？ | **是**：`0x3c508a62`（十进制 1011911266）；同预设第 0 步 `0xc0ea0988`、第 1 步 `0x262818b9`。`check.cjs` K 节、`verify.cjs` 第 4 节（step 1/30/60/120 全部与独立复算一致）、`data.js` `verified.checksumHex` 三处一致。 | 是 |
| Q2 | 漩涡（vortex）在种子 2026、120 步后的校验和是否等于 `0xda43316a`？ | **是**：`0xda43316a`（3661836650）；第 0 步 `0x16d9ab57`、第 1 步 `0xd986c152`。来源同上。 | 是 |
| Q3 | 风蚀（erosion）在种子 2026、120 步后的校验和是否等于 `0xf84cef79`？ | **是**：`0xf84cef79`（4165791609）；第 0 步 `0x1c5a2620`、第 1 步 `0x9ced186f`。来源同上。 | 是 |
| Q4 | 萤潮 120 步的平均速率是否为 63.0493 px/s、能量是否为 1,221,819.38 px²/s²（容差：速率 ±0.001、能量 ±0.05）？ | **是**：实测 `meanSpeed = 63.0493`（完整 63.049289…）、`energySum = 1221819.38`；独立复算偏差 `\|Δspeed\| = 1.2e-13`、`\|Δenergy\| = 4.9e-9`（verify.cjs 第 4 节）。 | 是 |
| Q5 | 漩涡 120 步的平均速率是否为 156.1177 px/s、能量是否为 9,472,065.29 px²/s²？ | **是**：`meanSpeed = 156.1177`、`energySum = 9472065.29`；独立复算偏差 `1.4e-13` / `0.0`。 | 是 |
| Q6 | 风蚀 120 步的平均速率是否为 91.5958 px/s、能量是否为 3,710,516.62 px²/s²？ | **是**：`meanSpeed = 91.5958`、`energySum = 3710516.62`；独立复算偏差 `6.1e-13` / `2.4e-8`。 | 是 |
| Q7 | 确定性是否成立：同种子同参数在 1 步与 120 步后校验和逐位相同；换种子（2027）后萤潮 120 步校验和改变；全默认参数 120 步结果可复现？ | **是**：`check.cjs` 1–120 步双实例校验和相等且 `meanSpeed` 逐位相等；萤潮种子 2027 → 120 步 `0xee2b9e47`（平均速率 66.7678）≠ `0x3c508a62`；`DEFAULTS` 种子 2026 → 第 1 步 `0xb74de01a`、第 120 步 `0x731a4029`（平均速率 61.6719）；`mulberry32(2026)` 首个输出 `0.45540769933722913`。 | 是 |
| Q8 | 边界是否始终成立：最极端参数（600 颗、flowStrength 2、swirl 0.9、damping 0、指针排斥、力度 1）连续 300 步，每一步每颗粒子都在 `[0,1600)×[0,900)` 内；回绕方向正确？ | **是**：`check.cjs` D 节逐步核对 300 步全部界内，`inBounds = 600`，位置范围 x∈[0.0, 1599.8]、y∈[0.0, 900.0)；白盒回绕：`1599 + 9px → 8`、`899 + 9px → 8`、`0.5 − 4.5px → 1596`、`0.5 − 4.5px → 896`。 | 是 |
| Q9 | 能量是否随阻尼单调衰减：萤潮 120 步，阻尼 0 / 0.02 / 0.05 / 0.1 的能量依次严格下降，且阻尼 0.1 时低于无阻尼的 30%？ | **是**：`1,393,361.69 > 951,905.31 > 605,675.68 > 326,542.56`；`326,542.56 / 1,393,361.69 = 23.4% < 30%`。另行校验：收敛后再施加阻尼 0.1，能量由 1,393,362 降至 402,436（28.9% < 40%），继续 120 步为 409,078（波动 1.6% < 10%）。`check.cjs` E 节。 | 是 |
| Q10 | 流场与指针的定量界是否成立：flowStrength=2 时 max\|F\| < 480 px/s；0.25 px 位移的 \|ΔF\| < 10 px/s；swirl=1 为纯涡旋且 max\|F\| = 170 px/s；90 步平均距指针 attract < off < repel 且差 > 100 px；指针加速度 r=100 时 1211.1 > r=400 时 357.8 px/s²？ | **是**：`max\|F\| = 471.5 px/s`；`max\|ΔF\|(0.25px) = 6.125 px/s`；纯涡旋 `max\|F\| = 170.000 px/s`（中心正左 `vy = −170.0`、正右 `vy = +170.0`）；平均距指针 `412.7 / 489.7 / 553.6 px`（吸引 − 排斥差 141.0 px）；指针加速度 `r=100 → 1211.1`、`r=400 → 357.8 px/s²`；旋度场涡量峰值 16.952 s⁻¹、`max\|div F\| = 0.03557`（近似无散）。`check.cjs` C / F 节。 | 是 |

---

## 4. 交付（D1–D6）

| 编号 | 判定问题（是 / 否） | 验证方法 | 本次判定 |
|---|---|---|---|
| D1 | 四件套是否齐全：① 原始需求 `brief.md`（三轮、18 条编号要求、统一口径、验收要求）② 输入素材 `data.js`（3 预设 + 参数元数据）③ 参考成品 `index.html` + `core.js` + `standalone.html`（含 `build_standalone.py` 构建说明）④ `rubric.md`？ | `ls`：`brief.md`、`data.js`、`index.html`、`core.js`、`standalone.html`、`rubric.md`、`README.md`、`check.cjs`、`verify.cjs`、`build_standalone.py`、`evidence/`。 | 是 |
| D2 | `node check.cjs` 是否退出码 0 并输出 `173 checks passed`（且断言数 ≥ 40）？ | `evidence/tests.txt` 第 206 行 `173 checks passed`；断言分 12 组（A–L），每条均带中文说明。 | 是 |
| D3 | `node verify.cjs` 是否退出码 0 并输出 `377 independent checks passed`，且独立复算与 `core.js` / `data.js` 的 120 步校验和逐位一致？ | `evidence/tests.txt` 第 256 行；3 预设 × 4 检查点（1/30/60/120 步）校验和全部 `twin = core`，并等于 `verified` 表；独立实现与内核最大偏差：平均速率 `6.11e-13 px/s`、能量 `2.42e-8 px²/s²`；流场 4 组参数 × 30 点最大偏差 `3.41e-12 px/s`；复算器自带 PRNG / 噪声 / 流场 / 指针力 / 步进 / 校验和 / 钳制实现。 | 是 |
| D4 | `evidence/` 是否含真实输出 `tests.txt`、`ui-test.txt` 与可重跑的 `ui-test.cjs`，且 UI 自检全通过（`88 项通过，0 项失败` + `UI TEST PASSED`）？ | `evidence/tests.txt` 第 370–371 行；`evidence/ui-test.txt` 末两行。 | 是 |
| D5 | 是否有真实浏览器渲染证据（截图 6 张 + 真机指标），且页面在真实 Chrome 中无未捕获错误、无横向溢出？ | 截图：`screenshot-initial.png`（index.html 未改动、1440×1040 视口）、`screenshot-yingchao.png` / `screenshot-vortex.png` / `screenshot-erosion.png`（三预设成熟帧）、`screenshot-standalone.png`（单文件版）、`screenshot-mobile.png`（390×844 移动仿真，整页）。真实 Chrome 经 CDP 实测：`errs=[]`、`ctx=true`、`fps=60/58`、`overflowX=false`。 | 是 |
| D6 | `README.md` 是否覆盖：四件套映射、运行方式、数字表、需求→实现→测试对照（18 条）、测试输出、来源与授权（原创虚构、无第三方素材、允许 AI 训练 / 评测 / 改写）、已知边界？ | 逐节核对 `README.md`（含「来源与授权」「已知边界」两节）。 | 是 |

---

## 5. 复核命令速查

```sh
node check.cjs                    # 期望：173 checks passed
node verify.cjs                   # 期望：377 independent checks passed
node evidence/ui-test.cjs         # 期望：总计 88 项通过，0 项失败 / UI TEST PASSED
python build_standalone.py        # 可选：重新生成 standalone.html（应与仓库版本内容一致）
```

单点复算示例：

```sh
# 三个预设的 120 步校验和 / 平均速率 / 能量
node -e "const C=require('./core.js'),D=require('./data.js');for(const p of D.PRESETS){const s=C.simulate(p.seed,p.params,120);console.log(p.name,s.checksumHex,s.checksum,s.meanSpeed.toFixed(4),s.energySum.toFixed(2))}"
# 期望输出：
# 萤潮 0x3c508a62 1011911266 63.0493 1221819.38
# 漩涡 0xda43316a 3661836650 156.1177 9472065.29
# 风蚀 0xf84cef79 4165791609 91.5958 3710516.62
```
