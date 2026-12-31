/* ============================================================================
 * 萤潮 · 粒子流场实验室 —— 输入素材 data.js（UMD）
 * ----------------------------------------------------------------------------
 * 本文件是「② 输入素材」：参数元数据（驱动控制面板）+ 3 个预设场景。
 * 每个预设给出一套完整、固定的参数（10 个键，与 core.js PARAM_SPEC 一一对应），
 * 以及由模拟内核在种子 2026 下推进 120 步实测得到的校验值（verified）：
 *   checksumHex / checksum : 第 120 步末尾的位置校验和（口径见 core.js 文件头）
 *   meanSpeed              : 第 120 步末尾的平均速率（px/s，四舍五入到 6 位小数）
 *   energySum              : 第 120 步末尾的能量和 Σ|v|²（px²/s²，四舍五入到 2 位小数）
 * 这些数值同时被 verify.cjs 的独立实现重新计算并比对。
 * ========================================================================== */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PARTICLE_DATA = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ---------- 元信息 ---------- */
  const META = {
    title: '萤潮 · 粒子流场实验室',
    subtitle: 'Particle Flow-Field Lab',
    version: '1.0.0',
    seed: 2026,
    world: { width: 1600, height: 900, dt: 1 / 60 },
    boundary: 'wrap',
    author: '原创虚构 · 无第三方素材'
  };

  /* ---------- 枚举选项 ---------- */
  const ATTRACTOR_MODES = [
    { value: 'off',     label: '关闭', hint: '指针不产生力，只看流场' },
    { value: 'attract', label: '吸引', hint: '粒子被拉向指针位置' },
    { value: 'repel',   label: '排斥', hint: '粒子被推离指针位置' }
  ];
  const COLOR_MODES = [
    { value: 'speed', label: '按速度', hint: '慢者青蓝、快者暖金' },
    { value: 'angle', label: '按方向', hint: '用色相表示运动方向' },
    { value: 'life',  label: '按年龄', hint: '新生冷蓝、年长暖金' }
  ];

  /* ---------- 参数元数据（控制面板按此顺序与规格生成） ---------- */
  const PARAMS = [
    { key: 'flowStrength',    label: '流场强度', type: 'range', min: 0, max: 2, step: 0.05, unit: '×',   hint: '整体流速倍率' },
    { key: 'swirl',           label: '漩涡权重', type: 'range', min: 0, max: 1, step: 0.01, unit: '',    hint: '0 = 纯旋度流，1 = 纯绕心涡旋' },
    { key: 'damping',         label: '阻尼',     type: 'range', min: 0, max: 0.1, step: 0.002, unit: '', hint: '每步速度衰减比例，越大越「黏」' },
    { key: 'pointerStrength', label: '指针力度', type: 'range', min: 0, max: 1, step: 0.05, unit: '',    hint: '指针吸引 / 排斥的强度' },
    { key: 'trailLength',     label: '拖尾长度', type: 'range', min: 0, max: 80, step: 1, unit: '步',   hint: '0 = 不画拖尾，80 = 最长' },
    { key: 'particleCount',   label: '粒子数量', type: 'range', min: 60, max: 600, step: 10, unit: '颗', hint: '改数量会按种子重新布撒，步数归零' },
    { key: 'attractor',       label: '指针模式', type: 'select', options: ATTRACTOR_MODES, hint: '在画布上移动鼠标来放置指针' },
    { key: 'colorMode',       label: '着色模式', type: 'select', options: COLOR_MODES, hint: '粒子与拖尾的配色依据' }
  ];

  /* ---------- 预设场景（3 个，快捷键 1 / 2 / 3） ---------- */
  const PRESETS = [
    {
      id: 'yingchao',
      name: '萤潮',
      en: 'Firefly Tide',
      hotkey: '1',
      accent: '#ffd166',
      tagline: '夏夜河面，成群萤火随波聚散',
      story: '不带指针力度的纯流场默认场景：旋度流托着 240 颗光点缓慢洄游，拖尾中等偏长，颜色随速率由青转金。',
      seed: 2026,
      params: {
        particleCount: 240,
        flowStrength: 1,
        swirl: 0.22,
        damping: 0.006,
        attractor: 'off',
        pointerX: 800,
        pointerY: 450,
        pointerStrength: 0.6,
        trailLength: 32,
        colorMode: 'speed'
      },
      verified: {
        steps: 120,
        checksumHex: '0x3c508a62',
        checksum: 1011911266,
        meanSpeed: 63.0493,
        energySum: 1221819.38
      }
    },
    {
      id: 'vortex',
      name: '漩涡',
      en: 'Vortex',
      hotkey: '2',
      accent: '#7aa2ff',
      tagline: '光点沿螺旋线坠入风眼',
      story: '高漩涡权重 + 指针吸引：360 颗粒子被 0.86 的绕心涡旋带动，又被位于画面中心的指针持续牵引，拉出长长的螺旋拖尾；色相随运动方向流转。',
      seed: 2026,
      params: {
        particleCount: 360,
        flowStrength: 1.15,
        swirl: 0.86,
        damping: 0.004,
        attractor: 'attract',
        pointerX: 800,
        pointerY: 450,
        pointerStrength: 0.5,
        trailLength: 48,
        colorMode: 'angle'
      },
      verified: {
        steps: 120,
        checksumHex: '0xda43316a',
        checksum: 3661836650,
        meanSpeed: 156.1177,
        energySum: 9472065.29
      }
    },
    {
      id: 'erosion',
      name: '风蚀',
      en: 'Wind Erosion',
      hotkey: '3',
      accent: '#f0a26b',
      tagline: '干冷强风掠过沙脊，新痕压着旧痕',
      story: '纯旋度强流（swirl = 0）+ 高阻尼 + 指针排斥：300 颗粒子流线短促、转向利落，颜色按年龄由冷蓝过渡到暖金，像被风一层层剥蚀的岩面。',
      seed: 2026,
      params: {
        particleCount: 300,
        flowStrength: 1.7,
        swirl: 0,
        damping: 0.03,
        attractor: 'repel',
        pointerX: 800,
        pointerY: 450,
        pointerStrength: 0.7,
        trailLength: 14,
        colorMode: 'life'
      },
      verified: {
        steps: 120,
        checksumHex: '0xf84cef79',
        checksum: 4165791609,
        meanSpeed: 91.5958,
        energySum: 3710516.62
      }
    }
  ];

  return {
    META: META,
    PARAMS: PARAMS,
    PRESETS: PRESETS,
    ATTRACTOR_MODES: ATTRACTOR_MODES,
    COLOR_MODES: COLOR_MODES
  };
});
