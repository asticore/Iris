/* Iris portal UI: 1:1 locked Brands, multi-part Icons, categorized Presets + JSON I/O, and DIY Font Studio */
(function () {
  'use strict';
  const C = window.IrisCore, X = window.IrisExport, Lic = window.IrisLicenses;
  const GLYPHS = window.IRIS_GLYPHS || {}, ICONS = window.IRIS_ICONS || {}, CATS = window.IRIS_CATS || [];
  const ALTS = window.IRIS_GLYPH_ALTS || {};
  const $ = (s, el) => (el || document).querySelector(s);
  const KEY = 'iris-state-v4';
  const LEGACY_KEY = 'iris-state-v3';

  const ALL_WEIGHTS = C.WEIGHT_CLASSES.map((w) => w.n);
  const iconName = window.irisIconName;

  // ---------- control schemas ----------
  const ICON_SHAPE = [
    { k: 'fillMode', l: 'Fill mode', t: 'select', o: ['outline', 'solid'] },
    { k: 'weight', l: 'Weight', t: 'range', min: 2, max: 20, step: 0.5 },
    { k: 'cap', l: 'Ends', t: 'select', o: ['round', 'square', 'butt'] },
    { k: 'join', l: 'Corners', t: 'select', o: ['round', 'miter', 'bevel'] },
    { k: 'cornerSharpness', l: 'Sharpness', t: 'range', min: 0, max: 1, step: 0.05 },
    { k: 'strokeDash', l: 'Stroke line', t: 'select', o: ['solid', 'dashed', 'dotted'] },
    { k: 'contrast', l: 'Contrast', t: 'range', min: 0, max: 0.8, step: 0.05 },
    { k: 'widthScale', l: 'Width', t: 'range', min: 0.6, max: 1.5, step: 0.05 },
    { k: 'slant', l: 'Slant', t: 'range', min: -20, max: 25, step: 1 },
    { k: 'rotate', l: 'Rotate', t: 'range', min: -180, max: 180, step: 15 },
    { k: 'flipH', l: 'Flip H', t: 'check' },
    { k: 'flipV', l: 'Flip V', t: 'check' },
    { k: 'pixelMode', l: '8-bit pixel', t: 'check' },
    { k: 'pad', l: 'Padding', t: 'range', min: 0, max: 28, step: 1 },
    { k: 'color', l: 'Color', t: 'color' },
    { k: 'useBrandColor', l: 'Brand colors', t: 'check' },
  ];
  const ICON_PARTS = [
    { k: 'partStyle', l: 'Element style', t: 'select', o: ['unified', 'duotone', 'duotone-reverse', 'two-color', 'tinted-outline', 'solid-head', 'solid-body'] },
    { k: 'bodyScale', l: 'Body / shaft', t: 'range', min: 0.55, max: 1.45, step: 0.05 },
    { k: 'bodyWeight', l: 'Body weight', t: 'range', min: 0.45, max: 1.75, step: 0.05 },
    { k: 'detailScale', l: 'Details / eyes', t: 'range', min: 0, max: 1.6, step: 0.05 },
    { k: 'secondaryColor', l: 'Accent color', t: 'color' },
    { k: 'secondaryOpacity', l: 'Accent alpha', t: 'range', min: 0.1, max: 1, step: 0.05 },
  ];
  const BADGE = [
    { k: 'badge', l: 'Badge', t: 'select', o: ['none', 'circle', 'rounded', 'square'] },
    { k: 'badgeStyle', l: 'Badge fill', t: 'select', o: ['solid', 'soft', 'outline'] },
    { k: 'badgeColor', l: 'Badge color', t: 'color' },
    { k: 'badgePad', l: 'Badge pad', t: 'range', min: 0, max: 40, step: 1 },
  ];
  const SHADOW = [
    { k: 'shadow', l: 'Shadow', t: 'select', o: ['none', 'flat', 'long'] },
    { k: 'shadowColor', l: 'Shadow color', t: 'color' },
    { k: 'shadowOpacity', l: 'Opacity', t: 'range', min: 0.1, max: 1, step: 0.05 },
    { k: 'shadowAngle', l: 'Angle', t: 'range', min: 0, max: 359, step: 5 },
    { k: 'shadowLen', l: 'Length', t: 'range', min: 1, max: 40, step: 1 },
  ];

  const TYPE_PROPORTIONS = [
    { k: 'archetype', l: 'Archetype', t: 'select', o: ['serif', 'grotesque', 'geometric', 'humanist', 'uncial', 'blackletter'] },
    { k: 'cap', l: 'Stroke ends', t: 'select', o: ['butt', 'round', 'square'] },
    { k: 'join', l: 'Corners', t: 'select', o: ['round', 'miter', 'bevel'] },
    { k: 'contrast', l: 'Contrast', t: 'range', min: 0, max: 0.84, step: 0.01 },
    { k: 'stressAngle', l: 'Pen angle', t: 'range', min: -35, max: 45, step: 1 },
    { k: 'reverseContrast', l: 'Reverse contrast', t: 'check' },
    { k: 'weightScale', l: 'Weight scale', t: 'range', min: 0.4, max: 2.6, step: 0.01 },
    { k: 'capWeight', l: 'Capital weight', t: 'range', min: 0.8, max: 1.4, step: 0.01 },
    { k: 'boldGain', l: 'Bold gain', t: 'range', min: 0.4, max: 1.6, step: 0.01 },
    { k: 'boldWidth', l: 'Bold widening', t: 'range', min: 0, max: 2.5, step: 0.01 },
    { k: 'roundWeight', l: 'Curve weight', t: 'range', min: 0.8, max: 1.4, step: 0.01 },
    { k: 'widthScale', l: 'Width', t: 'range', min: 0.5, max: 1.8, step: 0.01 },
    { k: 'roundness', l: 'Bowl roundness', t: 'range', min: 0.75, max: 1.3, step: 0.01 },
    { k: 'overshoot', l: 'Curve overshoot', t: 'range', min: 0, max: 2, step: 0.01 },
    { k: 'terminals', l: 'Curve ends cut', t: 'select', o: ['angled', 'level', 'upright'] },
    { k: 'apex', l: 'Tips of A, V, W', t: 'select', o: ['flat', 'pointed'] },
    { k: 'aperture', l: 'Apertures', t: 'select', o: ['auto', 'closed', 'semi', 'open'] },
    { k: 'xHeightScale', l: 'X-height', t: 'range', min: 0.8, max: 1.52, step: 0.01 },
    { k: 'ascenderScale', l: 'Ascenders', t: 'range', min: 0.8, max: 1.25, step: 0.01 },
    { k: 'descenderScale', l: 'Descenders', t: 'range', min: 0.5, max: 1.7, step: 0.01 },
    { k: 'crossbarShift', l: 'Crossbar Y', t: 'range', min: -10, max: 10, step: 1 },
    { k: 'slant', l: 'Base slant', t: 'range', min: -20, max: 25, step: 1 },
    { k: 'italicAngle', l: 'Italic angle', t: 'range', min: 4, max: 24, step: 1 },
    { k: 'spacing', l: 'Tracking', t: 'range', min: -15, max: 30, step: 0.1 },
    { k: 'lineHeight', l: 'Line height', t: 'range', min: 0.85, max: 1.8, step: 0.01 },
  ];
  const TYPE_SERIFS = [
    { k: 'serif', l: 'Serifs', t: 'check' },
    { k: 'serifStyle', l: 'Serif style', t: 'select', o: ['bracketed', 'hairline', 'wedge', 'slab', 'rounded-slab', 'diamond'] },
    { k: 'serifLen', l: 'Serif length', t: 'range', min: 3, max: 18, step: 0.1 },
    { k: 'serifThick', l: 'Serif thick', t: 'range', min: 0.3, max: 1.2, step: 0.01 },
    { k: 'bracketSize', l: 'Bracket curve', t: 'range', min: 0, max: 1.2, step: 0.01 },
    { k: 'terminalBalls', l: 'Ball terminals', t: 'select', o: ['none', 'ball', 'teardrop'] },
    { k: 'stemFlare', l: 'Stem flare', t: 'range', min: 0, max: 1, step: 0.05 },
    { k: 'tittleStyle', l: 'Dots (i / j)', t: 'select', o: ['round', 'square', 'diamond'] },
  ];
  const TYPE_SCIFI = [
    { k: 'sciFiMode', l: 'Sci-Fi / Retro', t: 'select', o: ['none', 'galactic', 'cyber-chamfer', 'tube', 'pixel-8bit', 'lcd-7seg'] },
    { k: 'glyphEffect', l: 'Letter effect', t: 'select', o: ['solid', 'outline', 'inline', 'horizon-cut'] },
    { k: 'spurBar', l: 'Galactic spurs', t: 'range', min: 0, max: 14, step: 0.5 },
    { k: 'cornerChamfer', l: 'Squircle / tech', t: 'range', min: 0, max: 1, step: 0.01 },
    { k: 'taper', l: 'Wedge / crawl', t: 'range', min: -0.45, max: 0.45, step: 0.01 },
    { k: 'topBar', l: 'Banner bar', t: 'select', o: ['none', 'overline', 'underline', 'frame'] },
  ];
  const TYPE_FEATURES = [
    { k: 'scriptMode', l: 'Script mode', t: 'select', o: ['none', 'handwritten', 'casual', 'formal'] },
    { k: 'kerning', l: 'Kerning', t: 'check' },
    { k: 'monospace', l: 'Monospace', t: 'check' },
    { k: 'stencil', l: 'Stencil cuts', t: 'check' },
    { k: 'smallCaps', l: 'Small caps', t: 'check' },
    { k: 'smallCapHeight', l: 'Small cap height', t: 'range', min: 0.6, max: 0.95, step: 0.01 },
    { k: 'allCaps', l: 'All caps', t: 'check' },
    { k: 'figures', l: 'Figures', t: 'select', o: ['lining', 'oldstyle'] },
    { k: 'aStyle', l: 'Letter a', t: 'select', o: ['auto', 'double', 'tailed', 'single', 'cursive'] },
    { k: 'gStyle', l: 'Letter g', t: 'select', o: ['auto', 'double', 'single', 'cursive'] },
    { k: 'rStyle', l: 'Capital R', t: 'select', o: ['auto', 'curved', 'straight'] },
    { k: 'mStyle', l: 'Capital M', t: 'select', o: ['auto', 'vertical', 'splayed', 'deep', 'wide', 'leaning'] },
    { k: 'gCapStyle', l: 'Capital G', t: 'select', o: ['auto', 'round', 'spurred', 'roman', 'geometric'] },
    { k: 'qStyle', l: 'Capital Q', t: 'select', o: ['auto', 'crossing', 'classic'] },
    { k: 'iCapStyle', l: 'Capital I', t: 'select', o: ['auto', 'plain', 'barred'] },
    { k: 'lStyle', l: 'Letter l', t: 'select', o: ['auto', 'plain', 'tailed', 'barred', 'flagged'] },
    { k: 'yStyle', l: 'Letter y', t: 'select', o: ['auto', 'curved', 'straight', 'bowl'] },
    { k: 'zeroStyle', l: 'Digit 0', t: 'select', o: ['plain', 'slashed', 'dotted'] },
    { k: 'sevenStyle', l: 'Digit 7', t: 'select', o: ['plain', 'crossed'] },
    { k: 'zStyle', l: 'Letter Z / z', t: 'select', o: ['plain', 'crossed'] },
  ];

  // ---------- Categorized Icon Presets (30 distinct presets in 5 groups) ----------
  const ICON_PRESET_GROUPS = [
    {
      label: 'Classic Icons',
      presets: {
        'Classic Solid': { fillMode: 'solid', weight: 10, cap: 'round', join: 'round' },
        'Classic Regular': { fillMode: 'outline', weight: 7.5, cap: 'round', join: 'round' },
        'Classic Light': { fillMode: 'outline', weight: 4.8, cap: 'round', join: 'round' },
        'Classic Thin': { fillMode: 'outline', weight: 2.5, cap: 'round', join: 'round' },
      },
    },
    {
      label: 'Sharp & Duotone',
      presets: {
        'Sharp Solid': { fillMode: 'solid', weight: 10, cap: 'square', join: 'miter', cornerSharpness: 0.48 },
        'Sharp Regular': { fillMode: 'outline', weight: 7.5, cap: 'square', join: 'miter', cornerSharpness: 0.48 },
        'Sharp Light': { fillMode: 'outline', weight: 4.8, cap: 'square', join: 'miter', cornerSharpness: 0.48 },
        'Sharp Thin': { fillMode: 'outline', weight: 2.5, cap: 'square', join: 'miter', cornerSharpness: 0.48 },
        'Duotone Classic': { fillMode: 'solid', weight: 10, cap: 'round', join: 'round', partStyle: 'duotone', secondaryOpacity: 0.38 },
        'Duotone Reverse': { fillMode: 'solid', weight: 10, cap: 'round', join: 'round', partStyle: 'duotone-reverse', secondaryOpacity: 0.38 },
        'Duotone Indigo and Sky': { fillMode: 'solid', weight: 10, cap: 'round', join: 'round', partStyle: 'two-color', color: '#4f46e5', secondaryColor: '#38bdf8', secondaryOpacity: 0.92 },
      },
    },
    {
      label: 'Modern UI & Element Systems',
      presets: {
        'Clean Line': { fillMode: 'outline', weight: 6.2, cap: 'round', join: 'round' },
        'Tinted Duotone': { fillMode: 'outline', weight: 6.6, cap: 'round', join: 'round', partStyle: 'tinted-outline', secondaryOpacity: 0.22 },
        'Split Solid-Head / Line-Body': { fillMode: 'outline', weight: 7.5, cap: 'round', join: 'round', partStyle: 'solid-head', bodyWeight: 0.85 },
        'Split Line-Head / Solid-Body': { fillMode: 'outline', weight: 7.5, cap: 'round', join: 'round', partStyle: 'solid-body' },
        'Compact Stubby Body': { fillMode: 'outline', weight: 8, cap: 'round', join: 'round', bodyScale: 0.72, bodyWeight: 0.82 },
        'Extended Tall Body': { fillMode: 'outline', weight: 7, cap: 'round', join: 'round', bodyScale: 1.25 },
        'Low-Poly Faceted': { fillMode: 'outline', weight: 6.5, cap: 'square', join: 'miter', cornerSharpness: 0.88 },
        'Blueprint Dashed CAD': { fillMode: 'outline', weight: 4.2, cap: 'butt', join: 'miter', strokeDash: 'dashed' },
      },
    },
    {
      label: 'Typography-Matched Icons',
      presets: {
        'Newspaper Serif Match': { fillMode: 'outline', weight: 9.2, contrast: 0.58, widthScale: 0.94, cap: 'butt', join: 'miter' },
        'Didone Match': { fillMode: 'outline', weight: 10, contrast: 0.78, widthScale: 1.04, cap: 'butt', join: 'miter' },
        'Swiss Sans Match': { fillMode: 'outline', weight: 7.8, contrast: 0.05, widthScale: 0.97, cap: 'butt', join: 'round' },
        'Geometric Match': { fillMode: 'outline', weight: 7.5, contrast: 0, widthScale: 1.12, cap: 'square', join: 'miter', cornerSharpness: 0.42 },
        'Typewriter Slab': { fillMode: 'outline', weight: 8.4, contrast: 0, widthScale: 1, cap: 'square', join: 'bevel' },
      },
    },
    {
      label: 'Badges & Brand Buttons',
      presets: {
        'Official Brand Colors': { fillMode: 'solid', weight: 10, useBrandColor: true },
        'Brand Social Circles': { fillMode: 'solid', weight: 10, badge: 'circle', badgeStyle: 'solid', color: '#ffffff', useBrandColor: true, badgePad: 16 },
        'SaaS Soft Tinted Pill': { fillMode: 'outline', weight: 7.5, badge: 'rounded', badgeStyle: 'soft', color: '#4f46e5', badgeColor: '#4f46e5', useBrandColor: true, badgePad: 18 },
        'App Tile': { fillMode: 'solid', weight: 10, badge: 'rounded', badgeStyle: 'solid', color: '#ffffff', badgeColor: '#0ea5e9', shadow: 'flat', shadowLen: 5, shadowOpacity: 0.3 },
        'Pop Long Shadow': { fillMode: 'solid', weight: 10, badge: 'circle', badgeStyle: 'solid', color: '#ffffff', badgeColor: '#f43f5e', shadow: 'long', shadowColor: '#9f1239', shadowLen: 28, shadowOpacity: 1 },
        'Cyber Yellow Square': { fillMode: 'outline', badge: 'square', badgeStyle: 'solid', color: '#111827', badgeColor: '#fde047', weight: 9, cap: 'square', join: 'miter' },
      },
    },
    {
      label: 'Sci-Fi, Pixel & Pop Culture',
      presets: {
        '8-Bit Pixel Arcade': { fillMode: 'solid', weight: 10, pixelMode: true },
        'Hologram Tint': { fillMode: 'outline', weight: 7.5, cap: 'square', join: 'miter', cornerSharpness: 0.48, partStyle: 'tinted-outline', color: '#38bdf8', secondaryColor: '#0284c7', secondaryOpacity: 0.25 },
        'Neon Cut': { fillMode: 'outline', weight: 7, cap: 'square', join: 'miter', cornerSharpness: 0.9, partStyle: 'two-color', color: '#f43f5e', secondaryColor: '#22d3ee', secondaryOpacity: 0.95 },
        'Comic Hero Pop': { fillMode: 'solid', weight: 10, slant: 8, badge: 'square', badgeStyle: 'solid', color: '#111827', badgeColor: '#facc15', shadow: 'flat', shadowColor: '#ef4444', shadowLen: 8, shadowOpacity: 1 },
      },
    },
  ];

  // ---------- Categorized Typeface Presets (62 presets in 9 groups; docs/PRESETS.md lists what each one was measured against) ----------
  const TYPE_PRESET_GROUPS = [
    {
      label: 'Pop Culture, Sci-Fi & Cinema',
      presets: {
        'Space Saga: Hollow Logo': {
          archetype: 'geometric', sciFiMode: 'galactic', glyphEffect: 'outline', allCaps: true, serif: false, contrast: 0,
          cap: 'butt', join: 'miter', cornerChamfer: 0.28, spurBar: 7.5, crossbarShift: 2, widthScale: 1.15, xHeightScale: 1.25,
          spacing: 2, weightScale: 1.24,
        },
        'Space Saga: Solid Logo': {
          archetype: 'geometric', sciFiMode: 'galactic', glyphEffect: 'solid', allCaps: true, serif: false, contrast: 0,
          cap: 'butt', join: 'miter', cornerChamfer: 0.28, spurBar: 7.5, crossbarShift: 2, widthScale: 1.15, xHeightScale: 1.25,
          spacing: 2, weightScale: 1.24,
        },
        'Space Saga: Opening Crawl': {
          archetype: 'grotesque', allCaps: true, serif: false, contrast: 0.12, cap: 'butt', join: 'miter', terminals: 'level',
          aperture: 'closed', taper: -0.24, widthScale: 0.92, xHeightScale: 1.28, spacing: -5, weightScale: 1.3, rStyle: 'curved',
          mStyle: 'deep', forms: { 1: 'plain' },
        },
        'Starship Console': {
          archetype: 'geometric', allCaps: true, serif: false, contrast: 0.17, cap: 'butt', join: 'miter', terminals: 'level',
          aperture: 'closed', cornerChamfer: 0.54, roundness: 1.16, rStyle: 'curved', gCapStyle: 'round', widthScale: 1.74,
          spacing: -14, weightScale: 1.05, mStyle: 'vertical', qStyle: 'crossing',
        },
        'Space Age Tube': {
          archetype: 'geometric', sciFiMode: 'tube', allCaps: true, serif: false, contrast: 0, cap: 'round', join: 'round',
          roundness: 1.14, widthScale: 1.1, spacing: -1, weightScale: 1.45,
        },
        'Synthwave Horizon': {
          archetype: 'geometric', glyphEffect: 'horizon-cut', allCaps: true, serif: false, cap: 'butt', join: 'miter',
          terminals: 'level', cornerChamfer: 0.35, slant: 14, widthScale: 1.3, spacing: -4, weightScale: 1.6, mStyle: 'deep',
          forms: { 1: 'plain' },
        },
        'Neon Inline': {
          archetype: 'geometric', glyphEffect: 'inline', allCaps: true, serif: false, cap: 'round', join: 'round',
          cornerChamfer: 0.38, roundness: 1.14, gCapStyle: 'geometric', widthScale: 1.14, spacing: 3, weightScale: 1.4,
        },
        'Mecha Chamfer': {
          archetype: 'geometric', sciFiMode: 'cyber-chamfer', allCaps: true, serif: false, cap: 'butt', join: 'miter',
          cornerChamfer: 0.85, rStyle: 'straight', zeroStyle: 'slashed', widthScale: 1.06, spacing: -8, weightScale: 1.45,
          mStyle: 'vertical', forms: { 1: 'plain' },
        },
        'Eighties Horror': {
          archetype: 'serif', glyphEffect: 'outline', serif: true, serifStyle: 'wedge', serifLen: 9.2, serifThick: 0.4,
          contrast: 0.4, stressAngle: -10, cap: 'butt', join: 'miter', roundness: 1.06, topBar: 'none', crossbarShift: -4,
          widthScale: 1.02, xHeightScale: 1.18, spacing: -4, weightScale: 1.5, capWeight: 1.08, rStyle: 'curved',
        },
        'Tribal Inline': {
          archetype: 'grotesque', glyphEffect: 'inline', allCaps: true, serif: false, contrast: 0.24, cap: 'butt', join: 'bevel',
          taper: 0.14, widthScale: 0.88, spacing: -4, weightScale: 1.7,
        },
        'Wizard Fantasy': {
          archetype: 'serif', serif: true, serifStyle: 'diamond', serifLen: 11, contrast: 0.68, stressAngle: -18, cap: 'butt',
          join: 'miter', tittleStyle: 'diamond', taper: -0.14, ascenderScale: 1.18, descenderScale: 1.22, widthScale: 0.94,
          spacing: -4, weightScale: 0.96, capWeight: 1.12, roundWeight: 1.1, forms: { J: 'descending' },
        },
        'Elven Uncial': {
          archetype: 'uncial', serif: true, serifStyle: 'wedge', serifLen: 7, serifThick: 0.4, contrast: 0.62, stressAngle: -22,
          aperture: 'open', roundness: 1.08, tittleStyle: 'diamond', aStyle: 'single', gStyle: 'single', descenderScale: 1.2,
          widthScale: 1, xHeightScale: 1.22, spacing: -5, weightScale: 1.18, boldGain: 0.6, capWeight: 1.1,
        },
      },
    },
    {
      label: 'Retro, Pixel, Gaming & Comic',
      presets: {
        'Arcade Pixel': {
          archetype: 'grotesque', sciFiMode: 'pixel-8bit', serif: false, contrast: 0, cap: 'butt', join: 'miter', aperture: 'open',
          widthScale: 1, xHeightScale: 1, spacing: 0, weightScale: 1,
        },
        'Digital Clock LCD': {
          archetype: 'geometric', sciFiMode: 'lcd-7seg', allCaps: true, monospace: true, serif: false, cap: 'butt', join: 'bevel',
          slant: 5, widthScale: 0.98, spacing: -1, weightScale: 1.7,
        },
        'Hacker Terminal': {
          archetype: 'grotesque', monospace: true, terminals: 'level', cornerChamfer: 0.35, tittleStyle: 'square',
          zeroStyle: 'slashed', iCapStyle: 'barred', lStyle: 'flagged', widthScale: 0.86, xHeightScale: 1.3, spacing: 1,
          weightScale: 0.96, forms: { 6: 'straight', 9: 'straight' }, mStyle: 'deep',
        },
        'Superhero Comic': {
          archetype: 'grotesque', allCaps: true, serif: false, contrast: 0.1, cap: 'butt', join: 'miter', terminals: 'level',
          aperture: 'closed', slant: 10, taper: 0.12, widthScale: 0.74, lineHeight: 1, spacing: -1.5, weightScale: 1.95,
          mStyle: 'deep', forms: { 1: 'plain' },
        },
        'Street Poster Heavy': {
          archetype: 'grotesque', serif: false, contrast: 0.08, cap: 'round', join: 'round', aperture: 'closed', roundness: 0.92,
          widthScale: 0.76, xHeightScale: 1.42, ascenderScale: 1.12, spacing: -3, weightScale: 2, mStyle: 'vertical',
          forms: { 1: 'plain' },
        },
        '70s Groovy Disco': {
          archetype: 'serif', serif: true, serifStyle: 'bracketed', serifLen: 7, serifThick: 0.6, bracketSize: 1,
          terminalBalls: 'ball', stemFlare: 0.15, contrast: 0.6, stressAngle: -8, cap: 'round', join: 'round', aperture: 'semi',
          roundness: 1.16, widthScale: 1.04, xHeightScale: 1.32, spacing: -2.5, weightScale: 2.35, boldGain: 0.7, boldWidth: 1.2,
          slant: 10,
        },
      },
    },
    {
      label: 'Classic & Editorial Serifs',
      presets: {
        'Newspaper Serif': {
          archetype: 'serif', serif: true, serifStyle: 'bracketed', serifLen: 8.5, serifThick: 0.3, bracketSize: 0.65,
          terminalBalls: 'teardrop', contrast: 0.54, stressAngle: -5, cap: 'butt', join: 'miter', aperture: 'semi',
          cornerChamfer: 0.11, roundness: 0.96, capWeight: 1.18, roundWeight: 1.09, overshoot: 0.86, tittleStyle: 'round',
          widthScale: 0.95, xHeightScale: 1.24, ascenderScale: 1.07, descenderScale: 1.06, spacing: -3.9, weightScale: 1,
          boldGain: 0.97, boldWidth: 0,
        },
        'Screen Serif': {
          archetype: 'serif', serif: true, serifStyle: 'bracketed', serifLen: 9.1, serifThick: 0.3, bracketSize: 0.6,
          terminalBalls: 'ball', contrast: 0.5, stressAngle: -10, cap: 'butt', join: 'miter', aperture: 'semi', cornerChamfer: 0.05,
          roundness: 1.06, capWeight: 1.11, roundWeight: 1.2, overshoot: 1.27, tittleStyle: 'round', widthScale: 0.93,
          xHeightScale: 1.24, ascenderScale: 1.11, spacing: -4.5, weightScale: 1.09, figures: 'oldstyle', forms: { 3: 'flat' },
          descenderScale: 0.98, boldGain: 0.93, boldWidth: 0.87,
        },
        'French Renaissance': {
          archetype: 'serif', serif: true, serifStyle: 'wedge', serifLen: 12, serifThick: 0.3, bracketSize: 0.55,
          terminalBalls: 'teardrop', contrast: 0.61, stressAngle: -15, cap: 'butt', join: 'miter', aperture: 'open',
          cornerChamfer: 0.05, roundness: 1.02, capWeight: 1.14, roundWeight: 1.22, overshoot: 0.84, tittleStyle: 'round',
          widthScale: 0.87, xHeightScale: 1.1, ascenderScale: 1.09, descenderScale: 1.37, spacing: -5.4, weightScale: 0.87,
          forms: { J: 'descending', W: 'overlap' }, boldGain: 1.33, boldWidth: 0,
        },
        'English Transitional': {
          archetype: 'serif', serif: true, serifStyle: 'bracketed', serifLen: 9.1, serifThick: 0.3, bracketSize: 0.72,
          terminalBalls: 'teardrop', contrast: 0.54, stressAngle: -8, cap: 'butt', join: 'miter', aperture: 'semi',
          cornerChamfer: 0.05, roundness: 1.04, capWeight: 1.11, roundWeight: 1.24, overshoot: 0.8, tittleStyle: 'round',
          gStyle: 'double', qStyle: 'classic', widthScale: 1, xHeightScale: 1.22, ascenderScale: 1.09, spacing: -5.3,
          weightScale: 1, forms: { J: 'descending' }, descenderScale: 1.05, boldGain: 0.57, boldWidth: 0.02,
        },
        'English Old Style': {
          archetype: 'serif', serif: true, serifStyle: 'bracketed', serifLen: 7.7, serifThick: 0.3, bracketSize: 0.65,
          terminalBalls: 'teardrop', contrast: 0.67, stressAngle: -10, cap: 'butt', join: 'miter', aperture: 'semi',
          cornerChamfer: 0.05, roundness: 1, capWeight: 1.11, roundWeight: 1.19, overshoot: 0.81, tittleStyle: 'round',
          widthScale: 0.94, xHeightScale: 1.22, ascenderScale: 1.09, descenderScale: 1.04, spacing: -5.5, weightScale: 1.09,
          forms: { J: 'descending', W: 'overlap' }, boldGain: 0.66, boldWidth: 0.45,
        },
        'Calligraphic Book': {
          archetype: 'serif', serif: true, serifStyle: 'wedge', serifLen: 9.5, serifThick: 0.3, bracketSize: 0.45,
          terminalBalls: 'none', contrast: 0.62, stressAngle: -15, cap: 'butt', join: 'miter', aperture: 'open', roundness: 1.05,
          capWeight: 1.14, roundWeight: 1.14, overshoot: 1.4, tittleStyle: 'diamond', widthScale: 0.95, xHeightScale: 1.2,
          ascenderScale: 1.06, spacing: -6.1, weightScale: 1, forms: { J: 'descending' }, descenderScale: 1.29,
        },
        'Sturdy Reader': {
          archetype: 'serif', serif: true, serifStyle: 'wedge', serifLen: 8.4, serifThick: 0.3, bracketSize: 0.5,
          terminalBalls: 'none', contrast: 0.46, stressAngle: -12, cap: 'butt', join: 'miter', aperture: 'open',
          cornerChamfer: 0.05, roundness: 1.02, capWeight: 1.01, roundWeight: 1.12, overshoot: 0.81, tittleStyle: 'round',
          widthScale: 0.96, xHeightScale: 1.32, spacing: -5.4, weightScale: 1.2, forms: { J: 'descending' }, ascenderScale: 1.11,
          descenderScale: 1.07, boldGain: 0.47, boldWidth: 0.2, rStyle: 'curved', mStyle: 'splayed',
        },
        'Soft Reader': {
          archetype: 'serif', serif: true, serifStyle: 'wedge', serifLen: 6.3, serifThick: 0.3, bracketSize: 0.5,
          terminalBalls: 'teardrop', contrast: 0.55, stressAngle: -10, cap: 'butt', join: 'miter', aperture: 'open',
          roundness: 1.02, capWeight: 1.01, roundWeight: 1.13, overshoot: 1.4, tittleStyle: 'round', widthScale: 0.99,
          xHeightScale: 1.27, spacing: -5.9, weightScale: 0.99, ascenderScale: 1.08, descenderScale: 1.16, boldGain: 0.84,
          boldWidth: 0,
        },
      },
    },
    {
      label: 'Modern, Luxury & Inscriptional Serifs',
      presets: {
        'High-Contrast Display': {
          archetype: 'serif', serif: true, serifStyle: 'hairline', serifLen: 7.8, serifThick: 1.2, bracketSize: 0.15,
          terminalBalls: 'ball', contrast: 0.78, stressAngle: 0, cap: 'butt', join: 'miter', aperture: 'closed',
          cornerChamfer: 0.05, roundness: 1.02, capWeight: 1.04, roundWeight: 1.07, overshoot: 1.26, tittleStyle: 'round',
          widthScale: 0.88, xHeightScale: 1.31, spacing: -4, weightScale: 0.98, figures: 'oldstyle', forms: { J: 'descending' },
          ascenderScale: 1.11, descenderScale: 0.79, boldGain: 0.92, boldWidth: 0,
        },
        'Fashion Didone': {
          archetype: 'serif', serif: true, serifStyle: 'hairline', serifLen: 10.4, serifThick: 1.2, bracketSize: 0,
          terminalBalls: 'ball', contrast: 0.81, stressAngle: 0, cap: 'butt', join: 'miter', aperture: 'closed', roundness: 0.98,
          capWeight: 1.29, roundWeight: 1.21, overshoot: 1.09, tittleStyle: 'round', widthScale: 0.83, xHeightScale: 1.07,
          ascenderScale: 1, spacing: -5, weightScale: 1.19, forms: { J: 'descending', W: 'overlap' }, descenderScale: 1.3,
          boldGain: 0.45, boldWidth: 0.59, rStyle: 'curved',
        },
        'Delicate Display': {
          archetype: 'serif', serif: true, serifStyle: 'wedge', serifLen: 9.5, serifThick: 0.3, bracketSize: 0.5,
          terminalBalls: 'teardrop', contrast: 0.72, stressAngle: -10, cap: 'butt', join: 'miter', aperture: 'open',
          cornerChamfer: 0.05, roundness: 1.04, capWeight: 1.12, roundWeight: 1.21, overshoot: 1.08, tittleStyle: 'diamond',
          widthScale: 0.91, xHeightScale: 1.1, ascenderScale: 1.17, descenderScale: 1.37, spacing: -4.9, weightScale: 0.72,
          figures: 'oldstyle', forms: { J: 'descending', W: 'overlap' }, boldWidth: 0,
        },
        'Roman Inscription': {
          archetype: 'geometric', smallCaps: true, smallCapHeight: 0.85, serif: true, serifStyle: 'wedge', serifLen: 7,
          serifThick: 0.3, contrast: 0.55, stressAngle: -5, cap: 'butt', join: 'miter', cornerChamfer: 0.05, roundness: 1.12,
          roundWeight: 1.19, overshoot: 1.25, widthScale: 0.97, xHeightScale: 1.15, spacing: -5.9, weightScale: 0.73,
          forms: { J: 'descending' }, boldGain: 1.6, mStyle: 'wide',
        },
      },
    },
    {
      label: 'Neo-Grotesque & UI Sans',
      presets: {
        'Swiss Grotesque': {
          archetype: 'grotesque', serif: false, contrast: 0.16, cap: 'butt', join: 'miter', terminals: 'level', aperture: 'closed',
          cornerChamfer: 0.11, roundness: 1, capWeight: 1.06, roundWeight: 1.01, overshoot: 0.98, tittleStyle: 'square',
          rStyle: 'curved', aStyle: 'tailed', gStyle: 'single', gCapStyle: 'spurred', widthScale: 1.11, xHeightScale: 1.35,
          spacing: -8.6, weightScale: 1.08, forms: { 1: 'plain', j: 'barred' }, ascenderScale: 1.06, descenderScale: 1.03,
          boldGain: 0.69, boldWidth: 0.85, mStyle: 'deep',
        },
        'Interface Sans': {
          archetype: 'grotesque', serif: false, contrast: 0.11, cap: 'butt', join: 'miter', terminals: 'level', aperture: 'semi',
          cornerChamfer: 0.05, roundness: 1.02, capWeight: 1.06, roundWeight: 0.97, overshoot: 0.92, tittleStyle: 'round',
          rStyle: 'straight', lStyle: 'plain', aStyle: 'double', gStyle: 'single', widthScale: 1.1, xHeightScale: 1.31,
          spacing: -7.1, weightScale: 1.02, forms: { 1: 'plain' }, ascenderScale: 1, descenderScale: 0.96, boldGain: 0.82,
          mStyle: 'deep',
        },
        'Mechanical Sans': {
          archetype: 'grotesque', serif: false, contrast: 0.19, cap: 'butt', join: 'miter', terminals: 'level', aperture: 'closed',
          cornerChamfer: 0.08, roundness: 0.96, capWeight: 1.04, roundWeight: 0.99, overshoot: 0.93, tittleStyle: 'round',
          rStyle: 'straight', gStyle: 'single', widthScale: 1.06, xHeightScale: 1.3, spacing: -6.7, weightScale: 1.07,
          forms: { 1: 'plain' }, ascenderScale: 1.06, descenderScale: 0.97, boldGain: 0.68, boldWidth: 0.25, mStyle: 'deep',
        },
        'Open Humanist': {
          archetype: 'humanist', serif: false, contrast: 0.12, cap: 'butt', join: 'miter', terminals: 'upright', aperture: 'open',
          cornerChamfer: 0.11, roundness: 1.03, capWeight: 1.02, roundWeight: 1.05, overshoot: 0.98, tittleStyle: 'square',
          aStyle: 'double', gStyle: 'double', iCapStyle: 'plain', widthScale: 1.09, xHeightScale: 1.31, spacing: -8.4,
          weightScale: 0.95, forms: { 1: 'plain', J: 'descending' }, ascenderScale: 1.07, descenderScale: 1.12, boldGain: 1.03,
          boldWidth: 0.64, mStyle: 'deep', gCapStyle: 'spurred',
        },
        'American Gothic': {
          archetype: 'grotesque', serif: false, contrast: 0.21, cap: 'butt', join: 'miter', terminals: 'level', aperture: 'closed',
          cornerChamfer: 0.08, roundness: 0.94, capWeight: 1.14, roundWeight: 1.04, overshoot: 0.91, tittleStyle: 'square',
          gStyle: 'double', widthScale: 1.08, xHeightScale: 1.25, spacing: -6.6, weightScale: 0.95, forms: { j: 'barred' },
          ascenderScale: 1.01, descenderScale: 0.76, boldGain: 1.02, boldWidth: 0.42, mStyle: 'deep', gCapStyle: 'spurred',
          qStyle: 'classic',
        },
        'Wide Screen Sans': {
          archetype: 'humanist', serif: false, contrast: 0.16, cap: 'butt', join: 'miter', terminals: 'upright', aperture: 'open',
          cornerChamfer: 0.08, roundness: 1.08, capWeight: 1.09, roundWeight: 1.05, overshoot: 1.28, tittleStyle: 'square',
          iCapStyle: 'plain', widthScale: 1.08, xHeightScale: 1.32, spacing: -6.1, weightScale: 1.05,
          forms: { J: 'descending', K: 'meeting', j: 'barred', k: 'meeting' }, ascenderScale: 1.05, descenderScale: 0.98,
          boldGain: 1.15, boldWidth: 1.03, gStyle: 'single', mStyle: 'vertical', gCapStyle: 'spurred',
        },
      },
    },
    {
      label: 'Geometric & Humanist Sans',
      presets: {
        'Bauhaus Geometric': {
          archetype: 'geometric', serif: false, contrast: 0.06, cap: 'butt', join: 'miter', terminals: 'upright', apex: 'pointed',
          aperture: 'semi', cornerChamfer: 0.05, roundness: 1.15, capWeight: 1.06, roundWeight: 1.06, overshoot: 0.98,
          tittleStyle: 'round', aStyle: 'double', gStyle: 'single', gCapStyle: 'geometric', rStyle: 'straight', qStyle: 'crossing',
          mStyle: 'leaning', yStyle: 'straight', widthScale: 1.04, xHeightScale: 1.12, ascenderScale: 1.13, spacing: -8.8,
          weightScale: 0.97, forms: { 1: 'plain', 6: 'straight', 9: 'straight', J: 'descending', t: 'cross' }, descenderScale: 1.08,
          boldGain: 1.1, boldWidth: 1.15,
        },
        'Urban Geometric': {
          archetype: 'geometric', serif: false, contrast: 0.12, cap: 'butt', join: 'miter', aperture: 'semi', cornerChamfer: 0.05,
          roundness: 1.09, capWeight: 1.04, roundWeight: 0.99, overshoot: 0.56, tittleStyle: 'round', aStyle: 'double',
          gStyle: 'single', gCapStyle: 'round', mStyle: 'vertical', widthScale: 1.24, xHeightScale: 1.32, spacing: -12.7,
          weightScale: 0.84, forms: { 1: 'plain', 3: 'flat', J: 'barred' }, ascenderScale: 1.07, descenderScale: 0.92,
          boldGain: 1.47, boldWidth: 0.38, qStyle: 'classic',
        },
        'Circular Geometric': {
          archetype: 'geometric', serif: false, contrast: 0.17, cap: 'butt', join: 'miter', aperture: 'semi', cornerChamfer: 0.05,
          roundness: 1.14, roundWeight: 1.02, overshoot: 0.73, tittleStyle: 'round', aStyle: 'single', gStyle: 'single',
          gCapStyle: 'geometric', widthScale: 1.1, xHeightScale: 1.38, spacing: -8.2, weightScale: 1.1,
          forms: { 1: 'plain', k: 'meeting' }, ascenderScale: 1.07, descenderScale: 1.25, boldGain: 1.06, boldWidth: 0.53,
          mStyle: 'deep', qStyle: 'crossing',
        },
        'British Humanist': {
          archetype: 'humanist', serif: false, stemFlare: 0, contrast: 0.05, stressAngle: -6, cap: 'butt', join: 'miter',
          terminals: 'upright', aperture: 'open', cornerChamfer: 0.08, roundness: 1.06, capWeight: 1.06, roundWeight: 1.07,
          overshoot: 1.38, tittleStyle: 'round', aStyle: 'tailed', gStyle: 'double', rStyle: 'straight', qStyle: 'crossing',
          mStyle: 'splayed', widthScale: 1.05, xHeightScale: 1.2, spacing: -8.8, weightScale: 1.11,
          forms: { 1: 'plain', 9: 'straight', J: 'descending', j: 'barred' }, ascenderScale: 1.09, descenderScale: 1.2,
          boldGain: 0.47, boldWidth: 0.49, gCapStyle: 'spurred', yStyle: 'straight',
        },
        'Flared Humanist': {
          archetype: 'humanist', serif: false, stemFlare: 0.72, contrast: 0.42, stressAngle: -12, cap: 'butt', join: 'miter',
          aperture: 'open', roundness: 1.08, tittleStyle: 'round', aStyle: 'double', gStyle: 'double', mStyle: 'splayed',
          widthScale: 1.04, xHeightScale: 1.14, spacing: -7, weightScale: 0.98, capWeight: 1.08, roundWeight: 1.1,
          forms: { 1: 'plain', J: 'descending' },
        },
        'Friendly Humanist': {
          archetype: 'humanist', serif: false, contrast: 0.18, cap: 'butt', join: 'miter', terminals: 'upright', aperture: 'open',
          cornerChamfer: 0.08, capWeight: 1.03, roundWeight: 1.06, overshoot: 1.18, tittleStyle: 'round', aStyle: 'tailed',
          gStyle: 'double', lStyle: 'tailed', widthScale: 1.03, xHeightScale: 1.34, spacing: -5.6, weightScale: 1.13,
          forms: { 1: 'plain', J: 'descending' }, ascenderScale: 1.1, descenderScale: 1.05, boldGain: 0.87, boldWidth: 0.2,
          mStyle: 'leaning', gCapStyle: 'spurred',
        },
        'Soft Rounded': {
          archetype: 'geometric', serif: false, contrast: 0.13, cap: 'round', join: 'round', aperture: 'open', cornerChamfer: 0.11,
          roundness: 1.1, capWeight: 1.01, roundWeight: 1.06, overshoot: 0.19, tittleStyle: 'round', aStyle: 'double',
          lStyle: 'tailed', widthScale: 1.04, xHeightScale: 1.2, spacing: -7.4, weightScale: 0.94,
          forms: { K: 'meeting', k: 'meeting' }, ascenderScale: 1, descenderScale: 0.84, boldGain: 0.66, boldWidth: 0.54,
          mStyle: 'vertical', gCapStyle: 'round',
        },
      },
    },
    {
      label: 'Monospace & Slab Serifs',
      presets: {
        'Typewriter Mono': {
          archetype: 'serif', monospace: true, serif: true, serifStyle: 'rounded-slab', serifLen: 7.7, serifThick: 0.85,
          contrast: 0.09, cap: 'round', join: 'round', cornerChamfer: 0.05, roundWeight: 1.06, overshoot: 1.27, xHeightScale: 1.36,
          widthScale: 1.17, weightScale: 1.07, gStyle: 'double', forms: { W: 'low', r: 'footed' }, ascenderScale: 1.12,
          descenderScale: 1.11, boldGain: 0.83, rStyle: 'curved',
        },
        'Code Mono': {
          archetype: 'grotesque', monospace: true, serif: false, contrast: 0.09, cap: 'butt', join: 'miter', terminals: 'level',
          cornerChamfer: 0.18, capWeight: 1.02, overshoot: 0.94, tittleStyle: 'round', zeroStyle: 'dotted', iCapStyle: 'barred',
          lStyle: 'flagged', xHeightScale: 1.31, widthScale: 0.93, weightScale: 1.05,
          forms: { 3: 'flat', 6: 'straight', 9: 'straight', u: 'plain' }, ascenderScale: 1, descenderScale: 0.83, boldGain: 0.53,
          yStyle: 'straight',
        },
        'Engineer Mono': {
          archetype: 'grotesque', monospace: true, serif: false, contrast: 0.13, cap: 'butt', join: 'miter', terminals: 'level',
          cornerChamfer: 0.11, capWeight: 1.05, roundWeight: 1.06, overshoot: 1.16, tittleStyle: 'round', zeroStyle: 'dotted',
          aStyle: 'tailed', gStyle: 'double', iCapStyle: 'barred', lStyle: 'flagged', xHeightScale: 1.29, widthScale: 0.96,
          weightScale: 0.96, forms: { J: 'barred', r: 'footed' }, ascenderScale: 1.07, descenderScale: 0.97, boldGain: 1.12,
          gCapStyle: 'spurred',
        },
        'Retro Mono': {
          archetype: 'geometric', monospace: true, serif: false, contrast: 0.07, cap: 'square', join: 'bevel', cornerChamfer: 0.05,
          capWeight: 1.08, overshoot: 1.36, tittleStyle: 'round', zeroStyle: 'dotted', rStyle: 'curved', xHeightScale: 1.23,
          widthScale: 0.98, weightScale: 0.94, forms: { 3: 'flat', J: 'barred', r: 'footed' }, ascenderScale: 1,
          descenderScale: 0.98, boldGain: 0.78, aStyle: 'single', mStyle: 'deep', gCapStyle: 'spurred', lStyle: 'flagged',
          yStyle: 'bowl',
        },
        'Geometric Slab': {
          archetype: 'geometric', serif: true, serifStyle: 'slab', serifLen: 7.8, serifThick: 0.72, contrast: 0.35,
          stressAngle: -15, cap: 'butt', join: 'miter', cornerChamfer: 0.05, roundness: 1.08, capWeight: 1.11, roundWeight: 1.04,
          overshoot: 1.19, aStyle: 'double', widthScale: 1.11, xHeightScale: 1.19, spacing: -5.8, weightScale: 1.08,
          gStyle: 'single', forms: { J: 'descending' }, ascenderScale: 1.01, descenderScale: 0.99, boldGain: 0.76, boldWidth: 0,
          mStyle: 'vertical',
        },
        'Bracketed Slab': {
          archetype: 'serif', serif: true, serifStyle: 'bracketed', serifLen: 9.9, serifThick: 0.3, bracketSize: 0.75,
          terminalBalls: 'ball', contrast: 0.42, stressAngle: 0, cap: 'butt', join: 'miter', cornerChamfer: 0.05, capWeight: 1.06,
          roundWeight: 1.21, overshoot: 0.88, widthScale: 1, xHeightScale: 1.22, spacing: -5.4, weightScale: 0.97,
          forms: { W: 'overlap' }, ascenderScale: 1.05, descenderScale: 1.09, boldGain: 0.83, boldWidth: 0.35, aStyle: 'tailed',
          mStyle: 'leaning', rStyle: 'curved',
        },
        'Modern Slab': {
          archetype: 'grotesque', serif: true, serifStyle: 'slab', serifLen: 7.4, serifThick: 0.67, contrast: 0.21, cap: 'butt',
          join: 'miter', terminals: 'level', aperture: 'closed', cornerChamfer: 0.05, roundWeight: 1.01, overshoot: 0.98,
          widthScale: 1.02, xHeightScale: 1.3, spacing: -3.9, weightScale: 1.13, ascenderScale: 1.08, descenderScale: 0.96,
          boldGain: 0.6, boldWidth: 0.07, gStyle: 'single', rStyle: 'curved',
        },
      },
    },
    {
      label: 'Scripts, Calligraphy & Handwriting',
      presets: {
        'Brush Script': {
          scriptMode: 'casual', contrast: 0.28, stressAngle: -14, cap: 'round', join: 'round', slant: 9, widthScale: 1.1,
          xHeightScale: 1, spacing: 0, weightScale: 1.3,
        },
        'Formal Calligraphy': {
          scriptMode: 'formal', contrast: 0.78, stressAngle: -28, cap: 'round', join: 'round', slant: 22, widthScale: 0.86,
          descenderScale: 1.18, lineHeight: 1.28, spacing: 0, weightScale: 0.6, xHeightScale: 0.76, ascenderScale: 1,
        },
        'Bouncy Script': {
          scriptMode: 'casual', contrast: 0.44, stressAngle: -16, cap: 'round', join: 'round', slant: 13, widthScale: 0.95,
          xHeightScale: 0.88, spacing: 1, weightScale: 0.72,
        },
        'Quick Handwriting': {
          scriptMode: 'handwritten', archetype: 'humanist', serif: false, contrast: 0.18, stressAngle: -12, cap: 'round',
          join: 'round', aperture: 'open', slant: 12, tittleStyle: 'round', widthScale: 0.86, xHeightScale: 1.02, spacing: -6,
          weightScale: 1.02, ascenderScale: 1.12, descenderScale: 1.15, capWeight: 1.05,
        },
        'Drafting Hand': {
          scriptMode: 'handwritten', archetype: 'geometric', serif: false, contrast: 0.34, cap: 'round', join: 'round',
          aperture: 'open', roundness: 1.08, capWeight: 1.06, roundWeight: 0.97, overshoot: 0, slant: 3, aStyle: 'single',
          gStyle: 'single', widthScale: 1.08, xHeightScale: 1.06, spacing: -13.1, weightScale: 0.88, ascenderScale: 1.06,
          descenderScale: 1.66,
        },
      },
    },
    {
      label: 'Display, Poster & Unique',
      presets: {
        'Tall Condensed': {
          archetype: 'grotesque', allCaps: true, serif: false, contrast: 0.01, cap: 'butt', join: 'miter', terminals: 'level',
          aperture: 'closed', cornerChamfer: 0.45, widthScale: 0.59, xHeightScale: 1.36, lineHeight: 0.98, spacing: 1.7,
          weightScale: 2.16, forms: { 1: 'plain' }, mStyle: 'deep', gCapStyle: 'geometric',
        },
        'Heavy Compressed': {
          archetype: 'grotesque', allCaps: false, serif: false, contrast: 0, cap: 'butt', join: 'miter', terminals: 'level',
          aperture: 'closed', cornerChamfer: 0.14, capWeight: 0.97, overshoot: 0.68, widthScale: 0.64, xHeightScale: 1.5,
          lineHeight: 0.98, spacing: -0.6, weightScale: 2.6, forms: { 1: 'plain' }, ascenderScale: 1, descenderScale: 0.5,
          mStyle: 'deep',
        },
        'Web Condensed': {
          archetype: 'grotesque', serif: false, contrast: 0.28, cap: 'butt', join: 'miter', terminals: 'level', aperture: 'closed',
          cornerChamfer: 0.36, capWeight: 1.13, roundWeight: 1.01, tittleStyle: 'square', widthScale: 0.62, xHeightScale: 1.25,
          spacing: -0.2, weightScale: 1.27, forms: { 1: 'plain', j: 'barred' }, ascenderScale: 1, descenderScale: 0.79,
          boldGain: 1.32, boldWidth: 1.15, gStyle: 'double', aStyle: 'tailed', qStyle: 'classic',
        },
        'Blackletter': {
          archetype: 'blackletter', serif: false, contrast: 0.64, stressAngle: 32, cap: 'butt', join: 'miter',
          tittleStyle: 'diamond', widthScale: 0.86, xHeightScale: 1.34, spacing: -3, weightScale: 1.75,
        },
        'Military Stencil': {
          archetype: 'serif', stencil: true, serif: true, serifStyle: 'bracketed', serifLen: 7.1, serifThick: 0.3, bracketSize: 0.5,
          terminalBalls: 'ball', contrast: 0.64, stressAngle: -6, cap: 'butt', join: 'miter', capWeight: 1.19, overshoot: 1.38,
          widthScale: 0.9, xHeightScale: 1.23, spacing: -4.7, weightScale: 1.25, forms: { J: 'descending' }, ascenderScale: 1.01,
          descenderScale: 0.9, boldGain: 0.55, boldWidth: 0.43, mStyle: 'leaning',
        },
        'Art Deco': {
          archetype: 'geometric', serif: false, contrast: 0.84, stressAngle: 0, cap: 'butt', join: 'miter', roundness: 1.14,
          crossbarShift: 9, aStyle: 'single', mStyle: 'splayed', gCapStyle: 'geometric', widthScale: 1.04, xHeightScale: 1.24,
          spacing: -3, weightScale: 2.3, boldGain: 0.7, boldWidth: 1, capWeight: 1.1, forms: { 1: 'plain' },
        },
        'Western Slab': {
          archetype: 'serif', serif: true, serifStyle: 'slab', serifLen: 8.5, serifThick: 1.2, contrast: 0.6, reverseContrast: true,
          cap: 'butt', join: 'miter', aperture: 'closed', widthScale: 0.68, xHeightScale: 1.28, spacing: -5, weightScale: 2.3,
        },
      },
    },
  ];

  const flattenGroups = (groups) => {
    const out = {};
    for (const g of groups) Object.assign(out, g.presets);
    return out;
  };
  const ICON_PRESETS = flattenGroups(ICON_PRESET_GROUPS);
  const TYPE_PRESETS = flattenGroups(TYPE_PRESET_GROUPS);
  // Widths and side space per letter are long lists, so they live in data/type-fit.js
  for (const [name, fit] of Object.entries(window.IRIS_TYPE_FIT || {})) if (TYPE_PRESETS[name]) TYPE_PRESETS[name].fit = fit;

  // Names used before 0.3.0, so saved work and shared files still find their preset
  const LEGACY_PRESET_ALIASES = {
    'Default (Classic Regular)': 'Classic Regular',
    'FontAwesome Solid': 'Classic Solid',
    'FontAwesome Light': 'Classic Light',
    'FontAwesome Thin': 'Classic Thin',
    'FontAwesome Sharp Solid': 'Sharp Solid',
    'FontAwesome Sharp Regular': 'Sharp Regular',
    'FontAwesome Sharp Light': 'Sharp Light',
    'FontAwesome Sharp Thin': 'Sharp Thin',
    'Playfair Display / Didot': 'High-Contrast Display',
    'Helvetica / Arial': 'Swiss Grotesque',
    'Inter / Roboto': 'Interface Sans',
    'Futura / Montserrat': 'Bauhaus Geometric',
    'Gill / Humanist Sans': 'British Humanist',
    'Gill Sans / Optima': 'British Humanist',
    'Nunito / Varela Rounded': 'Soft Rounded',
    'JetBrains / Code Mono': 'Code Mono',
    'Bebas Neue / Impact': 'Tall Condensed',
    'Oswald / Anton (Condensed)': 'Web Condensed',
    'Star Wars — Logo Hollow': 'Space Saga: Hollow Logo',
    'Star Wars — Logo Solid (Star Jedi)': 'Space Saga: Solid Logo',
    'Star Wars — Crawl Perspective': 'Space Saga: Opening Crawl',
    'Alien / Star Trek (Eurostile)': 'Starship Console',
    'NASA Worm / Dune (Space Age)': 'Space Age Tube',
    'Blade Runner / Synthwave': 'Synthwave Horizon',
    'Tron / Legacy (Neon Inline)': 'Neon Inline',
    'Cyberpunk / Mecha (Chamfer)': 'Mecha Chamfer',
    'Stranger Things (Benguiat)': 'Eighties Horror',
    'Jurassic / Tribal Inline': 'Tribal Inline',
    'Wizard / Lightning Fantasy': 'Wizard Fantasy',
    'Lord of the Rings (Uncial)': 'Elven Uncial',
    'Minecraft / Arcade (8-Bit Pixel)': 'Arcade Pixel',
    'Back to the Future (7-Seg LCD)': 'Digital Clock LCD',
    'Matrix / Hacker Terminal': 'Hacker Terminal',
    'Superhero / Marvel Impact': 'Superhero Comic',
    'GTA / Pricedown Heavy': 'Street Poster Heavy',
    '70s Groovy / Disco Bell-Bottom': '70s Groovy Disco',
    'Times New Roman': 'Newspaper Serif',
    'Georgia': 'Screen Serif',
    'Garamond (EB Garamond)': 'French Renaissance',
    'Baskerville': 'English Transitional',
    'Caslon (Adobe Caslon)': 'English Old Style',
    'Palatino / Book Antiqua': 'Calligraphic Book',
    'Merriweather': 'Sturdy Reader',
    'Spectral / Lora': 'Soft Reader',
    'Playfair Display': 'High-Contrast Display',
    'Bodoni / Didot': 'Fashion Didone',
    'Cormorant Garamond': 'Delicate Display',
    'Cinzel (Roman Inscriptional)': 'Roman Inscription',
    'Helvetica Neue / Arial': 'Swiss Grotesque',
    'Inter': 'Interface Sans',
    'Roboto': 'Mechanical Sans',
    'Open Sans / Noto Sans': 'Open Humanist',
    'Franklin / News Gothic': 'American Gothic',
    'Verdana / Tahoma': 'Wide Screen Sans',
    'Futura': 'Bauhaus Geometric',
    'Montserrat / Gotham': 'Urban Geometric',
    'Poppins / Century Gothic': 'Circular Geometric',
    'Gill Sans': 'British Humanist',
    'Optima (Flared Humanist)': 'Flared Humanist',
    'Trebuchet / Fira Sans': 'Friendly Humanist',
    'Nunito / Quicksand (Rounded)': 'Soft Rounded',
    'Courier Prime (Monospace)': 'Typewriter Mono',
    'JetBrains / Fira Code': 'Code Mono',
    'IBM Plex Mono': 'Engineer Mono',
    'Space Mono': 'Retro Mono',
    'Rockwell (Geometric Slab)': 'Geometric Slab',
    'Clarendon / Sentinel': 'Bracketed Slab',
    'Roboto Slab / Zilla Slab': 'Modern Slab',
    'Pacifico (Brush Script)': 'Brush Script',
    'Great Vibes (Calligraphy)': 'Formal Calligraphy',
    'Dancing Script': 'Bouncy Script',
    'Caveat (Handwritten)': 'Quick Handwriting',
    'Architects Daughter (Drafting)': 'Drafting Hand',
    'Bebas Neue (Tall Condensed)': 'Tall Condensed',
    'Impact / Anton (Heavy Compressed)': 'Heavy Compressed',
    'Oswald (Web Condensed)': 'Web Condensed',
    'Unifraktur (Blackletter)': 'Blackletter',
    'Stardos (Military Stencil)': 'Military Stencil',
    'Limelight (Art Deco)': 'Art Deco',
    'Playbill (Western Slab)': 'Western Slab',
    'FA Classic Solid': 'Classic Solid',
    'FA Classic Regular': 'Classic Regular',
    'FA Classic Light': 'Classic Light',
    'FA Classic Thin': 'Classic Thin',
    'FA Sharp Solid': 'Sharp Solid',
    'FA Sharp Regular': 'Sharp Regular',
    'FA Sharp Light': 'Sharp Light',
    'FA Sharp Thin': 'Sharp Thin',
    'FA Duotone Classic': 'Duotone Classic',
    'FA Duotone Reverse': 'Duotone Reverse',
    'FA Duotone Indigo / Sky': 'Duotone Indigo and Sky',
    'Lucide / Feather Clean': 'Clean Line',
    'Phosphor Tinted Duotone': 'Tinted Duotone',
    'Times Editorial Match': 'Newspaper Serif Match',
    'Playfair Didone Match': 'Didone Match',
    'Inter / Helvetica Match': 'Swiss Sans Match',
    'Futura Geometric Match': 'Geometric Match',
    'Courier Mono Slab': 'Typewriter Slab',
    'iOS App Tile': 'App Tile',
    'Star Wars Rebel Holo': 'Hologram Tint',
    'Cyberpunk Neon Cut': 'Neon Cut',
  };

  const PRESET_REF_FONTS = {
    'Newspaper Serif': '"Times New Roman", Times, serif',
    'Screen Serif': 'Georgia, serif',
    'French Renaissance': 'Garamond, "EB Garamond", Baskerville, serif',
    'English Transitional': 'Baskerville, "Libre Baskerville", Georgia, serif',
    'English Old Style': '"Big Caslon", "Adobe Caslon Pro", Baskerville, serif',
    'Calligraphic Book': '"Palatino Linotype", Palatino, "Book Antiqua", serif',
    'Sturdy Reader': 'Merriweather, Georgia, serif',
    'Soft Reader': 'Spectral, Lora, Georgia, serif',
    'High-Contrast Display': '"Playfair Display", Didot, serif',
    'Fashion Didone': 'Didot, "Bodoni MT", "Bodoni 72", serif',
    'Delicate Display': '"Cormorant Garamond", Garamond, serif',
    'Roman Inscription': '"Trajan Pro", Cinzel, Copperplate, serif',
    'Swiss Grotesque': '"Helvetica Neue", Helvetica, Arial, sans-serif',
    'Interface Sans': 'Inter, -apple-system, BlinkMacSystemFont, sans-serif',
    'Mechanical Sans': 'Roboto, "Helvetica Neue", Arial, sans-serif',
    'Open Humanist': '"Open Sans", "Noto Sans", Segoe UI, sans-serif',
    'American Gothic': '"Franklin Gothic Medium", "News Gothic MT", Arial, sans-serif',
    'Wide Screen Sans': 'Verdana, Tahoma, Geneva, sans-serif',
    'Bauhaus Geometric': 'Futura, "Century Gothic", sans-serif',
    'Urban Geometric': 'Montserrat, Avenir, "Gotham", sans-serif',
    'Circular Geometric': 'Poppins, "Century Gothic", Avenir, sans-serif',
    'British Humanist': '"Gill Sans", Calibri, sans-serif',
    'Flared Humanist': 'Optima, Candara, sans-serif',
    'Friendly Humanist': '"Trebuchet MS", "Fira Sans", sans-serif',
    'Soft Rounded': '"Arial Rounded MT Bold", Nunito, Quicksand, sans-serif',
    'Typewriter Mono': '"Courier New", Courier, monospace',
    'Code Mono': '"JetBrains Mono", "Fira Code", "SF Mono", Menlo, monospace',
    'Engineer Mono': '"IBM Plex Mono", Menlo, Consolas, monospace',
    'Retro Mono': '"Space Mono", "Andale Mono", monospace',
    'Geometric Slab': 'Rockwell, "Courier Bold", slab-serif, serif',
    'Bracketed Slab': 'Clarendon, Superclarendon, Georgia, serif',
    'Modern Slab': '"Roboto Slab", Rockwell, Georgia, serif',
    'Brush Script': '"Brush Script MT", Pacifico, cursive',
    'Formal Calligraphy': '"Snell Roundhand", "Apple Chancery", cursive',
    'Bouncy Script': '"Dancing Script", "Brush Script MT", cursive',
    'Quick Handwriting': '"Bradley Hand", "Chalkboard SE", cursive',
    'Drafting Hand': '"Chalkboard SE", "Comic Sans MS", sans-serif',
    'Tall Condensed': '"Bebas Neue", "Arial Narrow", Impact, sans-serif',
    'Heavy Compressed': 'Impact, "Anton", "Arial Narrow", sans-serif',
    'Web Condensed': 'Oswald, "Arial Narrow", Impact, sans-serif',
  };

  const SCRIPTS_META = [
    { id: 'latin', label: 'Latin (Basic ASCII)' },
    { id: 'latin-ext', label: 'Latin Extended (European)' },
    { id: 'cyrillic', label: 'Cyrillic (А–Я, а–я)' },
    { id: 'greek', label: 'Greek (Α–Ω, α–ω)' },
  ];

  let state = {
    tab: 'icons', family: 'Iris', designer: '', license: 'SIL Open Font License 1.1', theme: 'auto',
    customPresets: { icons: {}, type: {} },
    icon: {
      style: Object.assign({}, ICON_PRESETS['Classic Regular']),
      sel: 'cat',
      cat: '',
      preset: 'Classic Regular',
      overrides: {},
      kit: [], // icons picked for a kit
      scope: 'all', // what a whole-set export contains: 'all' | 'kit' | 'shown'
      brands: false, // include brand logos when exporting everything
    },
    type: {
      style: Object.assign({}, TYPE_PRESETS['Newspaper Serif']),
      preset: 'Newspaper Serif',
      previewWeight: 400,
      previewWidth: 5,
      previewItalic: false,
      previewMode: 'single', // 'single' | 'waterfall' | 'compare'
      text: 'Iris Hamburgefonstiv\nABCDEFGHIJKLM 0123456789',
      selGlyph: 'A',
      scriptFilter: '',
      enabledScripts: { latin: true, 'latin-ext': true, cyrillic: true, greek: true },
      exportWeights: ALL_WEIGHTS.slice(),
      exportWidths: [5],
      exportItalics: true,
      glyphOverrides: {},
    },
  };
  try {
    const rawSaved = localStorage.getItem(KEY) || localStorage.getItem(LEGACY_KEY) || '{}';
    const s = JSON.parse(rawSaved);
    if (s.customPresets) {
      state.customPresets.icons = Object.assign({}, s.customPresets.icons || {});
      state.customPresets.type = Object.assign({}, s.customPresets.type || {});
    }
    if (s.icon) {
      state.icon = Object.assign(state.icon, s.icon);
      if (LEGACY_PRESET_ALIASES[state.icon.preset]) state.icon.preset = LEGACY_PRESET_ALIASES[state.icon.preset];
      // Follow icons that were folded into another name since this was saved
      const ov = {};
      for (const [n, o] of Object.entries(state.icon.overrides || {})) if (iconName(n)) ov[iconName(n)] = o;
      state.icon.overrides = ov;
      state.icon.sel = iconName(state.icon.sel) || 'cat';
      state.icon.kit = [...new Set((state.icon.kit || []).map(iconName).filter(Boolean))];
    }
    if (s.type) {
      state.type = Object.assign(state.type, s.type);
      // The old default exported four weights; every weight is the default now
      if (String(state.type.exportWeights) === '300,400,500,700') state.type.exportWeights = ALL_WEIGHTS.slice();
      if (LEGACY_PRESET_ALIASES[state.type.preset]) state.type.preset = LEGACY_PRESET_ALIASES[state.type.preset];
    }
    ['tab', 'family', 'designer', 'license', 'theme'].forEach((k) => { if (s[k] !== undefined) state[k] = s[k]; });
  } catch (e) {}

  let presetToastMsg = '';
  let presetSearchQuery = '';
  const PRESET_KEYWORDS = {
    'Space Saga: Hollow Logo': 'star wars jedi sith rebel galaxy empire hollow outline movie title crawl sci-fi space',
    'Space Saga: Solid Logo': 'star wars starjedi jedi sith galactic empire sci-fi space ligature spurs',
    'Space Saga: Opening Crawl': 'star wars opening crawl news gothic perspective taper space',
    'Starship Console': 'alien star trek eurostile microgramma space 2001 sci-fi extended squircle',
    'Space Age Tube': 'nasa worm 1975 dune space odyssey rocket futuristic arch',
    'Synthwave Horizon': 'blade runner 80s synthwave outrun retro sega espn speed cut slice',
    'Neon Inline': 'tron legacy neon inline hollow channel cyber futuristic',
    'Mecha Chamfer': 'cyberpunk 2077 halo valorant mecha robot octagon chamfer tech',
    'Eighties Horror': 'stranger things benguiat horror 80s netflix overline outline',
    'Tribal Inline': 'jurassic park dino adventure inline poster bold',
    'Wizard Fantasy': 'harry potter wizard magic fantasy gothic diamond lightning',
    'Elven Uncial': 'lord of the rings lotr hobbit elvish celtic uncial fantasy',
    'Arcade Pixel': 'minecraft 8bit 8-bit pixel retro arcade nes gameboy voxel',
    'Digital Clock LCD': 'back to the future digital clock calculator led 7-segment lcd alarm',
    'Hacker Terminal': 'matrix hacker terminal crt code cyber console',
    'Superhero Comic': 'marvel superhero Avengers comic bangers action hero',
    'Street Poster Heavy': 'gta grand theft auto pricedown game heavy poster',
    '70s Groovy Disco': '70s groovy disco cooper bell bottom retro hippie funk',
    '8-Bit Pixel Arcade': 'minecraft 8bit 8-bit pixel retro game arcade',
    'Hologram Tint': 'star wars hologram jedi rebel sci-fi space cyan',
    'Neon Cut': 'cyberpunk neon chamfer mecha tech',
    'Comic Hero Pop': 'marvel comic pop halftone superhero yellow',
  };

  function shortGroupTag(label) {
    if (label.includes('Custom')) return 'Custom';
    if (label.includes('Sci-Fi')) return 'Sci-Fi';
    if (label.includes('Retro') || label.includes('Pixel')) return 'Retro';
    if (label.includes('Classic & Editorial')) return 'Serif';
    if (label.includes('Modern, Luxury')) return 'Didone';
    if (label.includes('Neo-Grotesque')) return 'UI Sans';
    if (label.includes('Geometric')) return 'Geo Sans';
    if (label.includes('Monospace')) return 'Mono/Slab';
    if (label.includes('Scripts')) return 'Script';
    if (label.includes('Display')) return 'Display';
    if (label.includes('Classic Icons')) return 'Classic';
    if (label.includes('Sharp')) return 'Sharp';
    if (label.includes('Modern UI')) return 'UI';
    if (label.includes('Typography')) return 'Font Match';
    if (label.includes('Badges')) return 'Badge';
    return '';
  }
  const T = () => state[state.tab === 'icons' ? 'icon' : 'type'];
  function getEffectiveTheme() {
    const t = state.theme || 'auto';
    if (t === 'dark') return 'dark';
    if (t === 'light') return 'light';
    return (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';
  }
  function defaultInkColor() {
    return getEffectiveTheme() === 'dark' ? '#e5e7eb' : '#111827';
  }
  const iconStyle = () => {
    const st = C.withDefaults(Object.assign({}, state.icon.style, {
      iconOverrides: state.icon.overrides || {},
    }));
    if (!state.icon.style.color) st.color = defaultInkColor();
    return st;
  };
  const typeStyle = (weightOverride, italicOverride, widthOverride) => {
    const wNum = weightOverride !== undefined ? weightOverride : +state.type.previewWeight;
    const wc = C.WEIGHT_CLASSES.find((w) => w.n === wNum) || C.WEIGHT_CLASSES[3];
    const wdNum = widthOverride !== undefined ? widthOverride : (+state.type.previewWidth || 5);
    const widthClasses = C.WIDTH_CLASSES || [{ n: 5, css: 'normal', name: 'Normal', mult: 1 }];
    const wd = widthClasses.find((w) => w.n === wdNum) || widthClasses.find((w) => w.n === 5) || widthClasses[0];
    const isIt = italicOverride !== undefined ? italicOverride : Boolean(state.type.previewItalic);
    const effWScale = Math.max(0.3, Math.min(2.4, (state.type.style.widthScale || 1) * wd.mult));
    return C.withDefaults(Object.assign({}, state.type.style, {
      weight: wc.w,
      widthScale: effWScale,
      italic: isIt,
      glyphOverrides: state.type.glyphOverrides || {},
      enabledScripts: state.type.enabledScripts,
      color: defaultInkColor(),
      badge: 'none',
      shadow: 'none',
    }));
  };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} };
  const escHtml = (v) => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  // ---------- Preset Save / Export .json / Import .json ----------
  function allPresetsForKind(kind) {
    const builtin = kind === 'icons' ? ICON_PRESETS : TYPE_PRESETS;
    const custom = (state.customPresets && state.customPresets[kind]) || {};
    const customStyles = {};
    for (const [name, entry] of Object.entries(custom)) {
      customStyles[name] = entry && entry.style ? entry.style : entry;
    }
    return Object.assign({}, customStyles, builtin);
  }

  function applyNamedPreset(kind, name) {
    const customMap = (state.customPresets && state.customPresets[kind]) || {};
    const builtinMap = kind === 'icons' ? ICON_PRESETS : TYPE_PRESETS;
    if (customMap[name]) {
      const entry = customMap[name];
      const stObj = entry && entry.style ? entry.style : entry;
      if (kind === 'icons') {
        state.icon.preset = name;
        state.icon.style = Object.assign({}, stObj);
        if (entry && entry.overrides) state.icon.overrides = JSON.parse(JSON.stringify(entry.overrides));
      } else {
        state.type.preset = name;
        state.type.style = Object.assign({}, stObj);
        if (entry && entry.overrides) state.type.glyphOverrides = JSON.parse(JSON.stringify(entry.overrides));
        if (entry && entry.enabledScripts) state.type.enabledScripts = Object.assign({}, entry.enabledScripts);
        if (entry && Array.isArray(entry.exportWeights)) state.type.exportWeights = entry.exportWeights.slice();
        if (entry && Array.isArray(entry.exportWidths)) state.type.exportWidths = entry.exportWidths.slice();
        if (entry && typeof entry.exportItalics === 'boolean') state.type.exportItalics = entry.exportItalics;
      }
      if (entry && entry.family) state.family = entry.family;
    } else if (builtinMap[name]) {
      if (kind === 'icons') {
        state.icon.preset = name;
        state.icon.style = Object.assign({}, builtinMap[name]);
      } else {
        state.type.preset = name;
        state.type.style = Object.assign({}, builtinMap[name]);
      }
    }
  }

  function buildCurrentPresetPayload(kind, customName) {
    const isIc = kind === 'icons';
    const name = (customName || (isIc ? state.icon.preset : state.type.preset) || 'Custom Preset').trim();
    if (isIc) {
      return {
        irisPresetVersion: 1,
        kind: 'icons',
        name,
        family: state.family || 'Iris',
        style: Object.assign({}, state.icon.style),
        overrides: Object.assign({}, state.icon.overrides || {}),
        exportedAt: new Date().toISOString(),
      };
    }
    return {
      irisPresetVersion: 1,
      kind: 'type',
      name,
      family: state.family || 'Iris',
      style: Object.assign({}, state.type.style),
      overrides: Object.assign({}, state.type.glyphOverrides || {}),
      enabledScripts: Object.assign({}, state.type.enabledScripts || {}),
      exportWeights: (state.type.exportWeights || ALL_WEIGHTS).slice(),
      exportWidths: (state.type.exportWidths && state.type.exportWidths.length ? state.type.exportWidths : [5]).slice(),
      exportItalics: Boolean(state.type.exportItalics),
      exportedAt: new Date().toISOString(),
    };
  }

  function importPresetObject(data, fallbackName) {
    if (!data || typeof data !== 'object') throw new Error('Invalid JSON preset object.');
    // Support preset pack: { irisPresetPack: 1, icons: {...}, type: {...} } or array of presets
    if (Array.isArray(data)) {
      let last = null;
      for (const item of data) last = importPresetObject(item, fallbackName);
      return last;
    }
    if (data.irisPresetPack && (data.icons || data.type)) {
      let count = 0;
      for (const k of ['icons', 'type']) {
        if (data[k] && typeof data[k] === 'object') {
          for (const [nm, val] of Object.entries(data[k])) {
            state.customPresets[k][nm] = val && val.style ? val : { style: val };
            count++;
          }
        }
      }
      save();
      return { kind: state.tab, name: `${count} presets` };
    }
    // Detect kind ('icons' vs 'type') for both v1 presets and legacy zip style.json files
    let kind = data.kind === 'icons' || data.kind === 'type' ? data.kind : '';
    const styleObj = (data.style && typeof data.style === 'object') ? data.style : data;
    if (!kind) {
      const isTypeLike = Boolean(
        data.glyphOverrides || data.enabledScripts || data.exportWeights ||
        styleObj.archetype || styleObj.serif !== undefined || styleObj.scriptMode || styleObj.xHeightScale !== undefined
      );
      kind = isTypeLike ? 'type' : 'icons';
    }
    const baseName = String(data.name || data.preset || fallbackName || (kind === 'icons' ? 'Imported Icon Preset' : 'Imported Font Preset')).trim();
    const ov = data.overrides || data.glyphOverrides || data.iconOverrides || {};
    const entry = {
      irisPresetVersion: 1,
      kind,
      name: baseName,
      family: data.family || state.family,
      style: Object.assign({}, styleObj),
      overrides: Object.assign({}, ov),
    };
    if (kind === 'type') {
      if (data.enabledScripts) entry.enabledScripts = Object.assign({}, data.enabledScripts);
      if (Array.isArray(data.exportWeights)) entry.exportWeights = data.exportWeights.slice();
      if (Array.isArray(data.exportWidths)) entry.exportWidths = data.exportWidths.slice();
      if (typeof data.exportItalics === 'boolean') entry.exportItalics = data.exportItalics;
    }
    if (!state.customPresets) state.customPresets = { icons: {}, type: {} };
    if (!state.customPresets[kind]) state.customPresets[kind] = {};
    state.customPresets[kind][baseName] = entry;
    applyNamedPreset(kind, baseName);
    save();
    return { kind, name: baseName };
  }

  // ---------- controls ----------
  function control(def, st) {
    const v = st[def.k];
    const id = 'c-' + def.k;
    let inp;
    if (def.t === 'range') inp = `<input id="${id}" type="range" min="${def.min}" max="${def.max}" step="${def.step}" value="${v}">`;
    else if (def.t === 'select') inp = `<select id="${id}">${def.o.map((o) => `<option${o === v ? ' selected' : ''}>${o}</option>`).join('')}</select>`;
    else if (def.t === 'color') inp = `<input id="${id}" type="color" value="${v}">`;
    else inp = `<input id="${id}" type="checkbox"${v ? ' checked' : ''}>`;
    return `<div class="row"><label for="${id}">${def.l}</label>${inp}</div>`;
  }

  function buildPresetListItemsHtml(kind, currPreset, query) {
    const isIcons = kind === 'icons';
    const groupsList = isIcons ? ICON_PRESET_GROUPS : TYPE_PRESET_GROUPS;
    const customMap = (state.customPresets && state.customPresets[kind]) || {};
    const customNames = Object.keys(customMap);
    const q = (query || '').trim().toLowerCase();
    const qTokens = q ? q.split(/\s+/).filter(Boolean) : [];
    const matchesPreset = (pName, catLabel) => {
      if (!qTokens.length) return true;
      const hay = `${pName} ${catLabel} ${PRESET_KEYWORDS[pName] || ''}`.toLowerCase();
      return qTokens.every((t) => hay.includes(t));
    };

    let listHtml = '';
    let matchCount = 0;
    if (customNames.length) {
      const hits = customNames.filter((p) => matchesPreset(p, 'My Custom Presets custom saved'));
      if (hits.length) {
        listHtml += `<div class="preset-cat">★ My Custom Presets (${hits.length})</div>`;
        for (const p of hits) {
          matchCount++;
          listHtml += `<button type="button" role="option" aria-selected="${p === currPreset}" class="preset-item${p === currPreset ? ' on' : ''}" data-preset="${escHtml(p)}"><span class="p-dot"></span><span class="p-name">★ ${escHtml(p)}</span><span class="p-tag">Custom</span></button>`;
        }
      }
    }
    for (const grp of groupsList) {
      const pNames = Object.keys(grp.presets).filter((p) => matchesPreset(p, grp.label));
      if (!pNames.length) continue;
      const tag = shortGroupTag(grp.label);
      listHtml += `<div class="preset-cat">${escHtml(grp.label)}</div>`;
      for (const p of pNames) {
        matchCount++;
        listHtml += `<button type="button" role="option" aria-selected="${p === currPreset}" class="preset-item${p === currPreset ? ' on' : ''}" data-preset="${escHtml(p)}"><span class="p-dot"></span><span class="p-name">${escHtml(p)}</span>${tag ? `<span class="p-tag">${escHtml(tag)}</span>` : ''}</button>`;
      }
    }
    if (!matchCount) {
      listHtml = `<p class="msg" style="padding:8px">No presets match "${escHtml(query)}".</p>`;
    }
    return listHtml;
  }

  function renderControls() {
    const isIcons = state.tab === 'icons';
    const kind = isIcons ? 'icons' : 'type';
    const st = isIcons ? iconStyle() : C.withDefaults(state.type.style);
    const groupsList = isIcons ? ICON_PRESET_GROUPS : TYPE_PRESET_GROUPS;
    const builtinMap = isIcons ? ICON_PRESETS : TYPE_PRESETS;
    const customMap = (state.customPresets && state.customPresets[kind]) || {};
    const customNames = Object.keys(customMap);
    const totalCount = Object.keys(builtinMap).length + customNames.length;
    const currPreset = T().preset || Object.keys(builtinMap)[0];
    const isCustomSel = Boolean(customMap[currPreset]);

    let optHtml = '';
    if (customNames.length) {
      optHtml += `<optgroup label="★ My Custom Presets (${customNames.length})">${customNames.map((p) => `<option value="${escHtml(p)}"${p === currPreset ? ' selected' : ''}>★ ${escHtml(p)}</option>`).join('')}</optgroup>`;
    }
    for (const grp of groupsList) {
      const pNames = Object.keys(grp.presets);
      optHtml += `<optgroup label="${escHtml(grp.label)}">${pNames.map((p) => `<option value="${escHtml(p)}"${p === currPreset ? ' selected' : ''}>${escHtml(p)}</option>`).join('')}</optgroup>`;
    }

    const controlGroups = isIcons
      ? [['Shape (Standard Icons)', ICON_SHAPE], ['Body & Elements', ICON_PARTS], ['Badge (All & Brands)', BADGE], ['Shadow', SHADOW]]
      : [['Sci-Fi & Pop Effects', TYPE_SCIFI], ['Proportions & Pen', TYPE_PROPORTIONS], ['Serifs & Terminals', TYPE_SERIFS], ['Styles & Alternates', TYPE_FEATURES]];

    const listItemsHtml = buildPresetListItemsHtml(kind, currPreset, presetSearchQuery);

    let html = `<fieldset><legend>${isIcons ? `Icon Presets (${totalCount})` : `Font Presets (${totalCount} styles)`}</legend>
      <div class="preset-search-row">
        <input id="preset-search" type="search" placeholder="${isIcons ? 'Search icon presets (Sharp, Pixel, Hologram)…' : `Search ${totalCount} fonts (Space, Pixel, Serif)…`}" value="${escHtml(presetSearchQuery)}" aria-label="Search presets">
        <button class="b xs" id="reset" title="Reset to preset defaults">Reset</button>
      </div>
      <div class="preset-list" id="preset-list" role="listbox" aria-label="Presets">${listItemsHtml}</div>
      <select id="preset" hidden aria-hidden="true">${optHtml}</select>
      <div class="preset-bar">
        <button class="b xs" id="preset-save-btn" title="Save current settings as a reusable custom preset">+ Save</button>
        <button class="b xs" id="preset-export-btn" title="Download current preset settings as JSON">Export .json</button>
        <button class="b xs" id="preset-import-btn" title="Load a saved .json preset file">Import .json</button>
        ${isCustomSel ? `<button class="b xs" id="preset-del-btn" title="Delete this custom preset">Delete</button>` : ''}
        <input type="file" id="preset-file-in" accept=".json,application/json" hidden>
      </div>
      <div class="save-box" id="save-preset-box" hidden>
        <input type="text" id="preset-name-in" aria-label="Custom preset name" placeholder="Custom preset name…" value="${escHtml(isCustomSel ? currPreset : currPreset + ' Custom')}">
        <button class="b xs p" id="preset-save-ok">Save</button>
      </div>
      ${presetToastMsg ? `<div class="toast" id="preset-toast">${escHtml(presetToastMsg)}</div>` : ''}
    </fieldset>`;

    if (!isIcons) {
      const widthList = C.WIDTH_CLASSES || [{ n: 5, label: 'Normal (100%)' }];
      const curWd = +state.type.previewWidth || 5;
      html += `<fieldset><legend>Preview Weight, Width &amp; Italic</legend>
        <div class="row"><label for="pw">Weight</label><select id="pw">${C.WEIGHT_CLASSES.map((w) => `<option value="${w.n}"${w.n === +state.type.previewWeight ? ' selected' : ''}>${w.n} ${w.name}</option>`).join('')}</select></div>
        <div class="row"><label for="pwd">Width</label><select id="pwd">${widthList.map((wd) => `<option value="${wd.n}"${wd.n === curWd ? ' selected' : ''}>${wd.label}</option>`).join('')}</select></div>
        <div class="row"><label for="pit">Italic style</label><input id="pit" type="checkbox"${state.type.previewItalic ? ' checked' : ''}></div>
      </fieldset>`;
      html += `<fieldset><legend>Languages / Scripts</legend><div class="chk-list">
        ${SCRIPTS_META.map((sm) => `<label><input type="checkbox" data-script-chk="${sm.id}"${state.type.enabledScripts[sm.id] !== false ? ' checked' : ''}> ${sm.label}</label>`).join('')}
      </div><p class="msg">Unchecked scripts are excluded from preview &amp; exported fonts.</p></fieldset>`;
    }

    html += controlGroups.map(([n, defs]) => `<fieldset><legend>${n}</legend>${defs.map((d) => control(d, st)).join('')}</fieldset>`).join('');
    $('#controls').innerHTML = html;

    const pListEl = $('#preset-list');
    const activeItem = pListEl && pListEl.querySelector('.preset-item.on');
    if (activeItem && typeof activeItem.scrollIntoView === 'function') {
      activeItem.scrollIntoView({ block: 'nearest' });
    }

    const selectPresetByName = (name) => {
      presetToastMsg = '';
      applyNamedPreset(kind, name);
      renderAll();
    };

    pListEl.onclick = (ev) => {
      const item = ev.target.closest('.preset-item');
      if (!item || !item.dataset.preset) return;
      selectPresetByName(item.dataset.preset);
    };

    const pSearchEl = $('#preset-search');
    pSearchEl.oninput = () => {
      presetSearchQuery = pSearchEl.value;
      pListEl.innerHTML = buildPresetListItemsHtml(kind, T().preset || currPreset, presetSearchQuery);
    };

    $('#preset').onchange = (e) => selectPresetByName(e.target.value);
    $('#reset').onclick = () => {
      presetToastMsg = '';
      const allMap = allPresetsForKind(kind);
      const target = allMap[currPreset] ? currPreset : Object.keys(builtinMap)[0];
      applyNamedPreset(kind, target);
      renderAll();
    };

    // Save / Export / Import handlers
    const saveBox = $('#save-preset-box');
    const nameIn = $('#preset-name-in');
    $('#preset-save-btn').onclick = () => {
      saveBox.hidden = !saveBox.hidden;
      if (!saveBox.hidden && nameIn) { nameIn.focus(); nameIn.select(); }
    };
    const commitSavePreset = () => {
      const nm = (nameIn.value || '').trim();
      if (!nm) return;
      const payload = buildCurrentPresetPayload(kind, nm);
      state.customPresets[kind][nm] = payload;
      T().preset = nm;
      presetToastMsg = `Saved "${nm}"`;
      save();
      renderAll();
    };
    $('#preset-save-ok').onclick = commitSavePreset;
    nameIn.onkeydown = (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); commitSavePreset(); } };

    $('#preset-export-btn').onclick = () => {
      const payload = buildCurrentPresetPayload(kind, T().preset);
      const fname = `${X.slug(payload.name)}-${isIcons ? 'icon' : 'font'}-preset.json`;
      X.download(fname, JSON.stringify(payload, null, 2), 'application/json');
      presetToastMsg = `Exported ${fname}`;
      renderControls();
    };

    const fileIn = $('#preset-file-in');
    $('#preset-import-btn').onclick = () => fileIn.click();
    fileIn.onchange = async (ev) => {
      const file = ev.target.files && ev.target.files[0];
      if (!file) return;
      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        const fallback = file.name.replace(/\.json$/i, '').replace(/-(icon|font)-preset$/i, '');
        const res = importPresetObject(parsed, fallback);
        presetToastMsg = `Imported "${res.name}"`;
        if (res.kind && res.kind !== state.tab) setTab(res.kind);
        else renderAll();
      } catch (err) {
        alert('Could not import preset JSON: ' + err.message);
      }
      fileIn.value = '';
    };

    if ($('#preset-del-btn')) {
      $('#preset-del-btn').onclick = () => {
        delete state.customPresets[kind][currPreset];
        const fallback = Object.keys(builtinMap)[0];
        applyNamedPreset(kind, fallback);
        presetToastMsg = `Deleted "${currPreset}"`;
        save();
        renderAll();
      };
    }

    if (!isIcons) {
      $('#pw').onchange = (e) => { state.type.previewWeight = +e.target.value; refresh(); };
      if ($('#pwd')) $('#pwd').onchange = (e) => { state.type.previewWidth = +e.target.value; refresh(); };
      $('#pit').onchange = (e) => { state.type.previewItalic = e.target.checked; refresh(); };
      $('#controls').querySelectorAll('[data-script-chk]').forEach((chk) => {
        chk.onchange = () => {
          state.type.enabledScripts[chk.dataset.scriptChk] = chk.checked;
          if (!Object.values(state.type.enabledScripts).some(Boolean)) {
            state.type.enabledScripts.latin = true;
            renderControls();
          }
          renderScriptBar();
          refresh();
        };
      });
    }
    for (const defs of controlGroups.map((g) => g[1])) for (const d of defs) {
      const el = $('#c-' + d.k);
      if (!el) continue;
      el.oninput = el.onchange = () => {
        T().style[d.k] = d.t === 'check' ? el.checked : d.t === 'range' ? parseFloat(el.value) : el.value;
        refresh();
      };
    }
  }

  // ---------- common word synonyms (FontAwesome-style search) ----------
  const SYNONYMS = {
    delete: ['trash', 'xmark', 'ban', 'eraser', 'circle-xmark', 'bin', 'remove', 'rubbish'],
    remove: ['trash', 'xmark', 'minus', 'ban', 'circle-minus'],
    close: ['xmark', 'circle-xmark', 'cross', 'cancel'],
    cancel: ['xmark', 'circle-xmark', 'ban', 'rotate-left'],
    settings: ['gear', 'gears', 'sliders', 'wrench', 'screwdriver', 'filter', 'tune', 'config', 'preference'],
    config: ['gear', 'gears', 'sliders', 'screwdriver'],
    edit: ['pen', 'pencil', 'pen-to-square', 'brush', 'paintbrush', 'write'],
    save: ['floppy-disk', 'bookmark', 'download', 'disk'],
    add: ['plus', 'circle-plus', 'square-plus', 'create', 'new'],
    create: ['plus', 'circle-plus', 'square-plus', 'pen'],
    user: ['user', 'users', 'circle-user', 'user-group', 'person', 'profile', 'account', 'avatar'],
    profile: ['user', 'circle-user', 'id-card', 'address-card'],
    account: ['user', 'circle-user', 'lock', 'key'],
    sort: ['sort', 'filter', 'arrow-up-wide-short', 'arrow-down-wide-short', 'order', 'arrange'],
    view: ['eye', 'eye-slash', 'preview', 'look', 'see'],
    loading: ['spinner', 'circle-notch', 'rotate', 'arrows-rotate', 'hourglass', 'loader', 'wait'],
    spin: ['spinner', 'circle-notch', 'rotate'],
    code: ['code', 'code-branch', 'code-commit', 'code-pull-request', 'code-merge', 'terminal', 'github', 'javascript', 'python'],
    git: ['code-branch', 'code-commit', 'code-pull-request', 'code-merge', 'github', 'gitlab', 'bitbucket', 'git'],
    ai: ['openai', 'anthropic', 'claude', 'google-gemini', 'huggingface', 'ollama', 'sparkles'],
    social: ['x-twitter', 'twitter', 'instagram', 'facebook', 'linkedin', 'tiktok', 'youtube', 'discord', 'reddit', 'threads', 'bluesky'],
    cloud: ['aws', 'cloudflare', 'google-cloud', 'vercel', 'netlify', 'docker', 'kubernetes', 'firebase', 'supabase'],
    pay: ['stripe', 'paypal', 'visa', 'mastercard', 'apple-pay', 'google-pay', 'bitcoin', 'credit-card', 'wallet'],
    link: ['link', 'link-slash', 'up-right-from-square', 'chain', 'url'],
    mail: ['envelope', 'envelope-open', 'inbox', 'letter', 'send'],
    warning: ['triangle-exclamation', 'circle-exclamation', 'bell', 'alert', 'danger'],
    info: ['circle-info', 'circle-question', 'info'],
    help: ['circle-question', 'circle-info', 'life-ring'],
    lock: ['lock', 'lock-open', 'key', 'shield', 'shield-halved', 'secure'],
    audio: ['volume-high', 'volume-low', 'volume-off', 'volume-xmark', 'headphones', 'microphone', 'spotify'],
    mute: ['volume-xmark', 'volume-off', 'bell-slash', 'microphone-slash'],
    wifi: ['wifi', 'wifi-slash', 'signal'],
    file: ['file', 'file-lines', 'folder', 'folder-open', 'clipboard', 'document', 'page'],
    copy: ['clipboard', 'copy', 'paste', 'clone'],
    cart: ['cart-shopping', 'bag-shopping', 'basket-shopping', 'shopify', 'amazon'],
    location: ['location-dot', 'map', 'compass', 'pin', 'gps'],
    check: ['check', 'check-double', 'circle-check', 'clipboard-check', 'shield-check'],
    animal: ['cat', 'dog', 'octopus', 'fish', 'horse', 'dragon', 'owl', 'fox', 'wolf', 'lion', 'bear'],
  };

  function renderCatBar() {
    const bar = $('#cat-bar');
    if (!bar) return;
    const cat = state.icon.cat || '';
    const allCount = Object.keys(ICONS).length;
    let html = `<button class="cat-pill${!cat ? ' on' : ''}" data-cat="">All <span class="cnt">${allCount}</span></button>`;
    const orderedCats = CATS.includes('Brands') ? ['Brands'].concat(CATS.filter((c) => c !== 'Brands')) : CATS;
    for (const c of orderedCats) {
      let count = 0;
      for (const k of Object.keys(ICONS)) if (ICONS[k].c === c) count++;
      html += `<button class="cat-pill${cat === c ? ' on' : ''}" data-cat="${c}">${c} <span class="cnt">${count}</span></button>`;
    }
    bar.innerHTML = html;
  }
  const barEl = $('#cat-bar');
  if (barEl) barEl.onclick = (e) => {
    const btn = e.target.closest('.cat-pill');
    if (!btn) return;
    state.icon.cat = btn.dataset.cat || '';
    $('#cat').value = state.icon.cat;
    renderCatBar();
    refresh();
  };

  // ---------- icon grid ----------
  const hasIconOv = (n) => {
    const o = state.icon.overrides && state.icon.overrides[n];
    if (!o) return false;
    return Boolean(
      (o.hiddenParts && Object.keys(o.hiddenParts).some((k) => o.hiddenParts[k])) ||
      (o.partModes && Object.keys(o.partModes).some((k) => o.partModes[k] && o.partModes[k] !== 'auto')) ||
      (typeof o.bodyScale === 'number' && Math.abs(o.bodyScale - 1) > 0.01)
    );
  };
  const iconSvg = (name, size) => {
    const st = iconStyle();
    return C.composeSvg(C.iconPolys(ICONS[name], st, name), st, { size });
  };
  let io = null;
  const visible = new Set();
  function paintCell(el) { el.firstElementChild.innerHTML = iconSvg(el.dataset.n); el.dataset.p = state.rev; }
  function matchToken(wordList, haystack, tok) {
    if (tok.length >= 2 && haystack.includes(tok)) return true;
    const syns = SYNONYMS[tok];
    if (!syns) return false;
    return syns.some((s) => wordList.some((w) => w === s || w.startsWith(s + '-') || w.endsWith('-' + s)));
  }

  let shownIcons = [];
  let picking = false;
  const kitSet = () => new Set(state.icon.kit);
  function togglePick(n) {
    const k = kitSet();
    if (k.has(n)) k.delete(n); else k.add(n);
    state.icon.kit = [...k];
    state.icon.scope = k.size ? 'kit' : 'all';
  }

  function renderIcons() {
    const rawQ = $('#search').value.trim().toLowerCase();
    const cat = state.icon.cat;
    const tokens = rawQ ? rawQ.split(/\s+/).filter(Boolean) : [];
    const names = Object.keys(ICONS).filter((n) => {
      const ic = ICONS[n];
      if (cat && ic.c !== cat) return false;
      if (!rawQ) return true;
      const haystack = (n + ' ' + (ic.l || '') + ' ' + (ic.t || '') + ' ' + ic.aliases.join(' ')).toLowerCase();
      const wordList = haystack.split(/[\s,]+/);
      return tokens.every((tok) => matchToken(wordList, haystack, tok));
    });
    shownIcons = names;
    const sig = names.join(',') + '|' + cat;
    $('#icon-count').textContent = `${names.length} of ${Object.keys(ICONS).length} icons`;
    if (renderIcons.sig !== sig) {
      renderIcons.sig = sig;
      visible.clear();
      if (io) io.disconnect();
      io = new IntersectionObserver((es) => es.forEach((e) => {
        if (e.isIntersecting) { visible.add(e.target); if (e.target.dataset.p != state.rev) paintCell(e.target); } else visible.delete(e.target);
      }), { rootMargin: '300px' });
      $('#icon-grid').innerHTML = names.map((n) => `<button class="cell${n === state.icon.sel ? ' sel' : ''}${hasIconOv(n) ? ' edited' : ''}" data-n="${n}" title="${escHtml(ICONS[n].l)}"><div class="ic"></div><span>${n}</span></button>`).join('') || '<p class="msg">No icons match.</p>';
      const cells = $('#icon-grid').querySelectorAll('.cell');
      cells.forEach((c, idx) => {
        io.observe(c);
        if (idx < 42) { visible.add(c); paintCell(c); }
      });
    } else {
      visible.forEach((c) => paintCell(c));
    }
    const kit = kitSet();
    $('#pick-btn').textContent = picking ? 'Done picking' : 'Pick icons for a kit';
    $('#pick-btn').setAttribute('aria-pressed', picking);
    $('#pick-add').hidden = !picking;
    $('#pick-add').textContent = `Add all ${names.length} shown`;
    $('#pick-clear').hidden = !kit.size;
    $('#pick-count').textContent = kit.size ? `${kit.size} in your kit` : picking ? 'Click icons to add them' : '';
    $('#icon-grid').querySelectorAll('.cell').forEach((c) => {
      const n = c.dataset.n;
      c.classList.toggle('picked', kit.has(n));
      if (picking) c.setAttribute('aria-pressed', kit.has(n)); else c.removeAttribute('aria-pressed');
      c.classList.toggle('sel', n === state.icon.sel);
      c.classList.toggle('edited', hasIconOv(n));
    });
  }
  $('#icon-grid').onclick = (e) => { const b = e.target.closest('.cell'); if (!b) return; if (picking) togglePick(b.dataset.n); state.icon.sel = b.dataset.n; refresh(); };
  $('#pick-btn').onclick = () => { picking = !picking; refresh(); };
  $('#pick-add').onclick = () => { state.icon.kit = [...new Set(state.icon.kit.concat(shownIcons))]; state.icon.scope = 'kit'; refresh(); };
  $('#pick-clear').onclick = () => { state.icon.kit = []; state.icon.scope = 'all'; refresh(); };

  // ---------- typeface view & script filter ----------
  function activeGlyphMap() {
    return C.filterGlyphsByScripts(GLYPHS, state.type.enabledScripts);
  }

  function renderScriptBar() {
    const bar = $('#script-bar');
    if (!bar) return;
    const allActive = activeGlyphMap();
    const cur = state.type.scriptFilter || '';
    const counts = { latin: 0, 'latin-ext': 0, cyrillic: 0, greek: 0 };
    for (const [ch, g] of Object.entries(allActive)) {
      const sc = C.glyphScript(ch, g);
      counts[sc] = (counts[sc] || 0) + 1;
    }
    let html = `<button class="cat-pill${!cur ? ' on' : ''}" data-sc="">All Enabled <span class="cnt">${Object.keys(allActive).length}</span></button>`;
    for (const sm of SCRIPTS_META) {
      if (state.type.enabledScripts[sm.id] === false) continue;
      html += `<button class="cat-pill${cur === sm.id ? ' on' : ''}" data-sc="${sm.id}">${sm.label.split(' ')[0]} <span class="cnt">${counts[sm.id] || 0}</span></button>`;
    }
    bar.innerHTML = html;
  }
  const scBar = $('#script-bar');
  if (scBar) scBar.onclick = (e) => {
    const btn = e.target.closest('.cat-pill');
    if (!btn) return;
    state.type.scriptFilter = btn.dataset.sc || '';
    renderScriptBar();
    renderType();
  };

  const textSvg = (stOverride, txtOverride, opts) => {
    const st = stOverride || typeStyle();
    const active = activeGlyphMap();
    return C.composeSvg(C.textPolys(txtOverride !== undefined ? txtOverride : state.type.text, st, active), st, opts);
  };

  let glyphIo = null;
  const visibleGlyphs = new Set();

  function renderType() {
    $('#type-text').value = state.type.text;
    const pmode = state.type.previewMode || 'single';
    document.querySelectorAll('#preview-mode-bar button').forEach((b) => b.classList.toggle('on', b.dataset.pmode === pmode));

    const prevEl = $('#type-preview');
    const firstLine = (state.type.text || 'Iris Hamburgefonstiv').split('\n')[0] || 'Hamburgefonstiv';
    if (pmode === 'waterfall') {
      const specs = [
        [300, false, '300 Light'],
        [400, false, '400 Regular'],
        [400, true, '400 Italic'],
        [600, false, '600 SemiBold'],
        [700, false, '700 Bold'],
        [700, true, '700 Bold It'],
        [900, false, '900 Black'],
      ];
      prevEl.innerHTML = specs.map(([w, it, lbl]) => `<div class="wf-row"><span class="wf-lbl">${lbl}</span>${textSvg(typeStyle(w, it), firstLine)}</div>`).join('');
    } else if (pmode === 'compare') {
      const refCss = PRESET_REF_FONTS[state.type.preset] || 'serif';
      const itCss = state.type.previewItalic ? 'italic' : 'normal';
      const curWd = (C.WIDTH_CLASSES || []).find((w) => w.n === (+state.type.previewWidth || 5)) || { css: 'normal' };
      const curSt = typeStyle();
      const caseCss = curSt.allCaps ? ';text-transform:uppercase' : curSt.smallCaps ? ';font-variant:small-caps' : '';
      const esc = state.type.text.replace(/&/g, '&amp;').replace(/</g, '&lt;');
      prevEl.innerHTML = `<div class="cmp-box">
        <div class="msg">System / Browser Reference (${escHtml(state.type.preset)}):</div>
        <div class="cmp-ref" style="font-family:${refCss};font-weight:${state.type.previewWeight};font-stretch:${curWd.css};font-style:${itCss}${caseCss}">${esc}</div>
        <div class="msg">Your Tweakable Iris Font:</div>
        ${textSvg()}
      </div>`;
    } else {
      prevEl.innerHTML = textSvg();
    }
    const missing = C.textPolys(state.type.text, typeStyle(), activeGlyphMap()).missing;
    $('#type-missing').hidden = !missing.length;
    $('#type-missing').textContent = missing.length ? `Not in this font: ${missing.join(' ')}` : '';

    const active = activeGlyphMap();
    const sf = state.type.scriptFilter || '';
    const chars = Object.keys(active).filter((ch) => !sf || C.glyphScript(ch, active[ch]) === sf);
    $('#glyph-count').textContent = `${chars.length} of ${Object.keys(active).length} active glyphs`;

    const st = typeStyle();
    const ovMap = state.type.glyphOverrides || {};
    const paintGlyphCell = (el) => {
      const ch = el.dataset.ch;
      const g = active[ch];
      if (!g) return;
      el.firstElementChild.innerHTML = C.composeSvg(C.textPolys(ch, st, active), st);
      el.dataset.p = state.rev;
    };

    const sig = chars.join('') + '|' + sf;
    if (renderType.sig !== sig) {
      renderType.sig = sig;
      visibleGlyphs.clear();
      if (glyphIo) glyphIo.disconnect();
      glyphIo = new IntersectionObserver((es) => es.forEach((e) => {
        if (e.isIntersecting) { visibleGlyphs.add(e.target); if (e.target.dataset.p != state.rev) paintGlyphCell(e.target); }
        else visibleGlyphs.delete(e.target);
      }), { rootMargin: '250px' });

      $('#glyph-grid').innerHTML = chars.map((ch) => {
        const hasOv = Boolean(ovMap[ch] && ((ovMap[ch].serifs && Object.keys(ovMap[ch].serifs).length) || (ovMap[ch].hiddenStrokes && Object.keys(ovMap[ch].hiddenStrokes).length) || ovMap[ch].variant));
        const escCh = escHtml(ch);
        return `<button class="cell${ch === state.type.selGlyph ? ' sel' : ''}${hasOv ? ' edited' : ''}" data-ch="${escCh}" title="Edit '${escCh}'"><div class="ic"></div><span>${escCh}</span></button>`;
      }).join('');
      const cells = $('#glyph-grid').querySelectorAll('.cell');
      cells.forEach((c, idx) => {
        glyphIo.observe(c);
        if (idx < 48) { visibleGlyphs.add(c); paintGlyphCell(c); }
      });
    } else {
      visibleGlyphs.forEach((c) => paintGlyphCell(c));
    }
    $('#glyph-grid').querySelectorAll('.cell').forEach((c) => {
      const ch = c.dataset.ch;
      const hasOv = Boolean(ovMap[ch] && ((ovMap[ch].serifs && Object.keys(ovMap[ch].serifs).length) || (ovMap[ch].hiddenStrokes && Object.keys(ovMap[ch].hiddenStrokes).length) || ovMap[ch].variant));
      c.classList.toggle('sel', ch === state.type.selGlyph);
      c.classList.toggle('edited', hasOv);
    });
  }

  $('#glyph-grid').onclick = (e) => {
    const b = e.target.closest('.cell');
    if (b && b.dataset.ch) {
      state.type.selGlyph = b.dataset.ch;
      refresh();
    }
  };

  // ---------- Interactive Single-Glyph Element Editor SVG ----------
  function renderGlyphWorkbenchSvg(ch, st, activeMap) {
    let g = activeMap[ch] || GLYPHS[ch];
    if (!g && window.IRIS_DIACRITIC_MAP && window.IRIS_DIACRITIC_MAP[ch]) {
      const base = GLYPHS[window.IRIS_DIACRITIC_MAP[ch][0]];
      if (base) g = { w: base.w, s: base.s, diacritic: window.IRIS_DIACRITIC_MAP[ch] };
    }
    if (!g) return { svg: '<p class="msg">Glyph unavailable</p>', anchors: [], strokeCount: 0 };
    const res = C.glyphPolys(g, st, ch);
    const w = Math.max(70, res.adv + 24);
    const vbX = -12, vbY = 2, vbW = w, vbH = 104;
    const guides = [
      [15, 'Cap'],
      [42, 'x'],
      [75, 'Base'],
      [95, 'Desc'],
    ].map(([gy]) => `<line x1="${vbX}" y1="${gy}" x2="${vbX + vbW}" y2="${gy}" stroke="currentColor" stroke-opacity="0.13" stroke-dasharray="2 2" stroke-width="0.6"/>`).join('');
    const d = C.pathD(res.polys);
    const dots = (res.anchors || []).map((a) => {
      const fill = a.active ? '#10b981' : 'none';
      const stroke = a.active ? '#ffffff' : '#9ca3af';
      const dash = a.active ? '' : ' stroke-dasharray="1.8 1.8"';
      return `<circle class="anchor-dot" data-aid="${a.id}" cx="${Math.round(a.x * 10) / 10}" cy="${Math.round(a.y * 10) / 10}" r="3.6" fill="${fill}" stroke="${stroke}" stroke-width="1.3"${dash}><title>${a.label}: click to turn ${a.active ? 'OFF' : 'ON'}</title></circle>`;
    }).join('');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vbX} ${vbY} ${vbW} ${vbH}">${guides}<path d="${d}" fill="${st.color}"/>${dots}</svg>`;
    return { svg, anchors: res.anchors || [], strokeCount: res.strokeCount || 0 };
  }

  // ---------- inspector / exports ----------
  function busy(btn, fn) {
    return async () => {
      const t = btn.textContent;
      btn.textContent = '…'; btn.disabled = true;
      try { await fn(); } catch (e) { if (!e.cancelled) alert('Export failed: ' + e.message); }
      btn.textContent = t; btn.disabled = false;
    };
  }

  // One whole-set export at a time, with progress and a way out
  let running = false;
  async function exportJob(job, args, label) {
    if (running) throw new Error('another export is still running');
    running = true;
    const box = $('#job'), bar = $('#job-bar');
    $('#job-label').textContent = label;
    bar.value = 0;
    box.hidden = false;
    try {
      const run = X.runJob(job, args, (p) => { bar.value = p; });
      $('#job-cancel').onclick = run.cancel;
      const out = await run.promise;
      X.download(out.name, out.data, out.type);
    } finally { box.hidden = true; running = false; }
  }

  function ensureOv(ch) {
    if (!state.type.glyphOverrides) state.type.glyphOverrides = {};
    if (!state.type.glyphOverrides[ch]) state.type.glyphOverrides[ch] = { serifs: {}, hiddenStrokes: {} };
    return state.type.glyphOverrides[ch];
  }

  function ensureIconOv(n) {
    if (!state.icon.overrides) state.icon.overrides = {};
    if (!state.icon.overrides[n]) state.icon.overrides[n] = { hiddenParts: {}, partModes: {} };
    return state.icon.overrides[n];
  }

  const exportScope = () => (state.icon.scope === 'kit' && !state.icon.kit.length ? 'all' : state.icon.scope);
  function exportNames() {
    const scope = exportScope();
    if (scope === 'kit') return state.icon.kit;
    if (scope === 'shown') return shownIcons;
    return Object.keys(ICONS).filter((n) => state.icon.brands || !ICONS[n].brand);
  }

  // Remembers which control had the keyboard so a redraw does not drop focus
  function keepFocus(box, draw) {
    const a = document.activeElement;
    let sel = '';
    if (a && box.contains(a)) {
      if (a.id) sel = '#' + a.id;
      else for (const at of a.attributes) if (at.name.startsWith('data-')) sel += `[${at.name}="${CSS.escape(at.value)}"]`;
      if (!sel && a.name) sel = `[name="${a.name}"]:checked`;
    }
    draw();
    const next = sel && box.querySelector(sel);
    if (next) next.focus({ preventScroll: true });
  }
  const renderInspector = () => keepFocus($('#inspector'), drawInspector);

  function drawInspector() {
    const el = $('#inspector');
    const meta = `<div class="row"><label for="fam">Font name</label><input type="text" id="fam" value="${escHtml(state.family)}"></div>`;
    if (state.tab === 'icons') {
      if (!ICONS[state.icon.sel]) state.icon.sel = Object.keys(ICONS)[0];
      const n = state.icon.sel;
      const ic = ICONS[n];
      const isBrand = C.isBrandIcon(ic);
      const st = iconStyle();
      const polyRes = C.iconPolys(ic, st, n);
      const iov = (state.icon.overrides && state.icon.overrides[n]) || {};
      const scope = exportScope();
      const editedIconCount = Object.keys(state.icon.overrides || {}).filter(hasIconOv).length;

      const brandBanner = isBrand
        ? `<div class="brand-lock"><span class="swatch" style="background:${ic.hex || '#111'}"></span><div><b>1:1 Official Brand Locked</b><br>Logo geometry never distorts. Add a circle/rounded badge or toggle brand colors!</div></div>
           <div class="btns"><button class="b xs${state.icon.style.useBrandColor ? ' on' : ''}" id="btn-brand-col">${state.icon.style.useBrandColor ? '✓ Using Brand Color' : 'Use Official Brand Color (' + (ic.hex || '') + ')'}</button></div>`
        : '';

      let anatomyHtml = '';
      if (!isBrand && polyRes.parts && polyRes.parts.length) {
        const hasBodyPart = polyRes.parts.some((p) => p.id === 'body');
        const curBodyScale = typeof iov.bodyScale === 'number' ? iov.bodyScale : (st.bodyScale || 1);
        anatomyHtml = `<h4>Icon Elements (${polyRes.parts.length} part${polyRes.parts.length > 1 ? 's' : ''})</h4>
          <div class="part-grid">${polyRes.parts.map((pm) => {
            const on = !pm.hidden;
            return `<div class="part-row">
              <button class="chip${on ? ' on' : ''}" data-ipart="${pm.id}" style="text-align:left">${on ? '✓ ' : '+ '}${escHtml(pm.label)}</button>
              <select data-ipmode="${pm.id}" title="Override style for ${escHtml(pm.label)}">
                <option value="auto"${pm.mode === 'auto' ? ' selected' : ''}>Preset auto</option>
                <option value="solid"${pm.mode === 'solid' ? ' selected' : ''}>Solid</option>
                <option value="outline"${pm.mode === 'outline' ? ' selected' : ''}>Outline</option>
                <option value="accent"${pm.mode === 'accent' ? ' selected' : ''}>Accent / Duotone</option>
              </select>
            </div>`;
          }).join('')}</div>
          ${hasBodyPart ? `<div class="row"><label for="ov-ibody">This body size</label><input id="ov-ibody" type="range" min="0.55" max="1.45" step="0.05" value="${curBodyScale}"></div>` : ''}
          ${(hasIconOv(n) || editedIconCount > 0) ? `<div class="btns">${hasIconOv(n) ? `<button class="b xs" id="ov-ireset">Reset '${n}'</button>` : ''}${editedIconCount > 1 ? `<button class="b xs" id="ov-ireset-all">Reset all ${editedIconCount} custom icons</button>` : ''}</div>` : ''}`;
      }

      el.innerHTML = `<h3><span>${escHtml(ic.l)} <span class="msg">iris-${n}</span></span></h3>
        ${brandBanner}
        <div class="big">${C.composeSvg(polyRes, st)}</div>
        ${anatomyHtml}
        <h4>Export this icon</h4><div class="btns"><button class="b p" data-a="svg">SVG</button><button class="b" data-a="png">PNG</button><button class="b" data-a="webp">WebP</button><button class="b" data-a="jpg">JPG</button><button class="b" data-a="copy">Copy SVG</button></div>
        <div class="row"><label for="px">PNG size</label><input type="text" id="px" value="512"></div>
        <p class="msg credit">${escHtml(Lic.credit(n, ic).replace(' Modified with Iris.', ''))}</p>
        <div class="btns"><button class="b xs" id="kit-one">${state.icon.kit.includes(n) ? 'Remove from kit' : 'Add to kit'}</button></div>
        <h4>Export many icons</h4>
        <div class="chk-list" role="radiogroup" aria-label="Icons to export">
          <label><input type="radio" name="scope" value="all"${scope === 'all' ? ' checked' : ''}> Everything</label>
          <label><input type="radio" name="scope" value="shown"${scope === 'shown' ? ' checked' : ''}> Icons shown now (${shownIcons.length})</label>
          <label><input type="radio" name="scope" value="kit"${scope === 'kit' ? ' checked' : ''}${state.icon.kit.length ? '' : ' disabled'}> My kit (${state.icon.kit.length})</label>
          ${scope === 'all' ? `<label><input type="checkbox" id="exp-brands"${state.icon.brands ? ' checked' : ''}> Include brand logos</label>` : ''}
        </div>
        <p class="msg">${exportNames().length} icons. ${exportNames().some((k) => ICONS[k].brand) ? 'Brand logos are trademarks of their owners.' : ''}</p>${meta}
        <div class="btns"><button class="b p" data-a="zip">Icon kit .zip</button><button class="b" data-a="font">Font .otf</button><button class="b" data-a="svgzip">SVGs .zip</button></div>
        <p class="msg">Kit zip: font, <code>iris.css</code>, one-tag <code>iris-kit.js</code>, SVG sprite, per-icon SVGs, licence file &amp; demo page.</p>
        <h4>Use it</h4><pre>&lt;link rel="stylesheet" href="iris.css"&gt;
&lt;i class="iris iris-${n}"&gt;&lt;/i&gt;</pre>`;

      $('#kit-one').onclick = () => { togglePick(n); refresh(); };
      el.querySelectorAll('[name=scope]').forEach((x) => { x.onchange = () => { state.icon.scope = x.value; refresh(); }; });
      if ($('#exp-brands')) $('#exp-brands').onchange = (ev) => { state.icon.brands = ev.target.checked; refresh(); };

      const bcBtn = $('#btn-brand-col');
      if (bcBtn) bcBtn.onclick = () => {
        state.icon.style.useBrandColor = !state.icon.style.useBrandColor;
        renderAll();
      };
      el.querySelectorAll('[data-ipart]').forEach((btn) => {
        btn.onclick = () => {
          const pid = btn.dataset.ipart;
          const o = ensureIconOv(n);
          if (o.hiddenParts[pid]) delete o.hiddenParts[pid];
          else o.hiddenParts[pid] = true;
          refresh();
        };
      });
      el.querySelectorAll('[data-ipmode]').forEach((sel) => {
        sel.onchange = () => {
          const pid = sel.dataset.ipmode;
          const o = ensureIconOv(n);
          if (sel.value === 'auto') delete o.partModes[pid];
          else o.partModes[pid] = sel.value;
          refresh();
        };
      });
      if ($('#ov-ibody')) {
        $('#ov-ibody').oninput = $('#ov-ibody').onchange = (ev) => {
          const o = ensureIconOv(n);
          o.bodyScale = parseFloat(ev.target.value);
          refresh();
        };
      }
      if ($('#ov-ireset')) {
        $('#ov-ireset').onclick = () => {
          if (state.icon.overrides) delete state.icon.overrides[n];
          refresh();
        };
      }
      if ($('#ov-ireset-all')) {
        $('#ov-ireset-all').onclick = () => {
          state.icon.overrides = {};
          refresh();
        };
      }
    } else {
      const active = activeGlyphMap();
      let ch = state.type.selGlyph || 'A';
      if (!active[ch]) ch = Object.keys(active)[0] || 'A';
      state.type.selGlyph = ch;
      const st = typeStyle();
      const wb = renderGlyphWorkbenchSvg(ch, st, active);
      const ov = (state.type.glyphOverrides && state.type.glyphOverrides[ch]) || {};
      const totalEdited = Object.keys(state.type.glyphOverrides || {}).filter((k) => {
        const o = state.type.glyphOverrides[k];
        return o && ((o.serifs && Object.keys(o.serifs).length) || (o.hiddenStrokes && Object.keys(o.hiddenStrokes).length) || o.variant);
      }).length;

      const altList = ALTS[ch] ? Object.keys(ALTS[ch]) : [];
      const altHtml = altList.length
        ? `<div class="row"><label for="ov-var">Letter form</label><select id="ov-var"><option value="">Preset default</option>${altList.map((v) => `<option value="${v}"${ov.variant === v ? ' selected' : ''}>${v}</option>`).join('')}</select></div>`
        : '';

      const anchorChips = wb.anchors.length
        ? `<h4>Letter Serifs &amp; Terminals (click dot or chip)</h4><div class="btns">${wb.anchors.map((a) => `<button class="chip${a.active ? ' on' : ''}" data-aid="${a.id}">${a.active ? '✓ ' : '+ '}${a.label}</button>`).join('')}</div>`
        : `<p class="msg">No serif/ball anchors on '${escHtml(ch)}' in current mode.</p>`;

      const strokeChips = wb.strokeCount > 1
        ? `<h4>Letter Strokes</h4><div class="btns">${Array.from({ length: wb.strokeCount }, (_, i) => {
          const hidden = ov.hiddenStrokes && ov.hiddenStrokes[i];
          return `<button class="chip${!hidden ? ' on' : ''}" data-sid="${i}">${!hidden ? '✓ ' : '+ '}Stroke ${i + 1}</button>`;
        }).join('')}</div>`
        : '';

      const wSel = state.type.exportWeights && state.type.exportWeights.length ? state.type.exportWeights : ALL_WEIGHTS;
      const allWidths = C.WIDTH_CLASSES || [{ n: 5, css: 'normal', name: 'Normal', mult: 1 }];
      const wdSel = state.type.exportWidths && state.type.exportWidths.length ? state.type.exportWidths : [5];
      const fileCount = wSel.length * wdSel.length * (state.type.exportItalics ? 2 : 1);

      el.innerHTML = `<h3><span>Letter Workbench: <code>${escHtml(ch)}</code></span><button class="b xs" id="ov-reset">Reset '${escHtml(ch)}'</button></h3>
        <div class="big" id="wb-box">${wb.svg}</div>
        ${altHtml}
        ${anchorChips}
        ${strokeChips}
        ${totalEdited ? `<div class="btns"><button class="b xs" id="ov-reset-all">Reset all ${totalEdited} custom letters</button></div>` : ''}
        <h4>Font Family Export (${Object.keys(active).length} glyphs)</h4>
        ${meta}
        <div class="row"><label for="designer">Designer</label><input type="text" id="designer" value="${escHtml(state.designer)}" placeholder="You"></div>
        <div class="row"><label for="license">License</label><input type="text" id="license" value="${escHtml(state.license)}"></div>
        <h4>Widths (${wdSel.length} selected)</h4>
        <div class="btns tight" style="margin-bottom:6px">
          <button class="b xs" data-wdpreset="5">Normal</button>
          <button class="b xs" data-wdpreset="3">Narrow Only</button>
          <button class="b xs" data-wdpreset="3,5">Narrow + Normal</button>
          <button class="b xs" data-wdpreset="3,5,7">Narrow + Normal + Wide</button>
        </div>
        <div class="btns" id="wd-pills">${allWidths.map((wd) => `<button class="chip${wdSel.includes(wd.n) ? ' on' : ''}" data-wdn="${wd.n}">${wd.name === 'Normal' ? 'Normal 100%' : wd.name.replace('Condensed', 'Narrow').replace('Expanded', 'Wide') + ' ' + Math.round(wd.mult * 100) + '%'}</button>`).join('')}</div>
        <h4>Weights &amp; Italics (${fileCount} .otf files)</h4>
        <div class="btns tight" style="margin-bottom:6px">
          <button class="b xs" data-wpreset="400,700">Regular + Bold</button>
          <button class="b xs" data-wpreset="300,400,500,700">Web 4-Pack</button>
          <button class="b xs" data-wpreset="100,200,300,400,500,600,700,800,900">All 9 Weights</button>
        </div>
        <div class="btns" id="w-pills">${C.WEIGHT_CLASSES.map((wc) => `<button class="chip${wSel.includes(wc.n) ? ' on' : ''}" data-wn="${wc.n}">${wc.n}</button>`).join('')}</div>
        <div class="chk-list" style="margin-bottom:10px"><label><input type="checkbox" id="exp-it"${state.type.exportItalics ? ' checked' : ''}> Include matching <b>Italics</b> (font-style: italic)</label></div>
        <div class="btns"><button class="b p" data-a="tzip">Font family .zip (${fileCount} .otf)</button><button class="b" data-a="tfont">Single preview .otf</button></div>
        <h4>Export specimen image</h4>
        <div class="btns"><button class="b" data-a="tsvg">SVG</button><button class="b" data-a="tpng">PNG</button></div>`;

      const toggleAnchor = (aid) => {
        const target = wb.anchors.find((a) => a.id === aid);
        if (!target) return;
        const o = ensureOv(ch);
        o.serifs[aid] = !target.active;
        refresh();
      };
      el.querySelectorAll('[data-aid]').forEach((node) => {
        node.onclick = (ev) => { ev.stopPropagation(); toggleAnchor(node.getAttribute('data-aid')); };
      });
      el.querySelectorAll('[data-sid]').forEach((node) => {
        node.onclick = () => {
          const idx = +node.dataset.sid;
          const o = ensureOv(ch);
          if (o.hiddenStrokes[idx]) delete o.hiddenStrokes[idx];
          else o.hiddenStrokes[idx] = true;
          refresh();
        };
      });
      if ($('#ov-var')) {
        $('#ov-var').onchange = (ev) => {
          const o = ensureOv(ch);
          if (ev.target.value) o.variant = ev.target.value;
          else delete o.variant;
          refresh();
        };
      }
      $('#ov-reset').onclick = () => {
        if (state.type.glyphOverrides) delete state.type.glyphOverrides[ch];
        refresh();
      };
      if ($('#ov-reset-all')) {
        $('#ov-reset-all').onclick = () => { state.type.glyphOverrides = {}; refresh(); };
      }
      el.querySelectorAll('[data-wdpreset]').forEach((b) => {
        b.onclick = () => {
          state.type.exportWidths = b.dataset.wdpreset.split(',').map(Number);
          renderInspector();
          save();
        };
      });
      el.querySelectorAll('[data-wdn]').forEach((b) => {
        b.onclick = () => {
          const n = +b.dataset.wdn;
          const cur = new Set(state.type.exportWidths && state.type.exportWidths.length ? state.type.exportWidths : [5]);
          if (cur.has(n) && cur.size > 1) cur.delete(n); else cur.add(n);
          state.type.exportWidths = Array.from(cur).sort((a, b2) => a - b2);
          renderInspector();
          save();
        };
      });
      el.querySelectorAll('[data-wpreset]').forEach((b) => {
        b.onclick = () => {
          state.type.exportWeights = b.dataset.wpreset.split(',').map(Number);
          renderInspector();
          save();
        };
      });
      el.querySelectorAll('[data-wn]').forEach((b) => {
        b.onclick = () => {
          const n = +b.dataset.wn;
          const cur = new Set(state.type.exportWeights || ALL_WEIGHTS);
          if (cur.has(n) && cur.size > 1) cur.delete(n); else cur.add(n);
          state.type.exportWeights = Array.from(cur).sort((a, b2) => a - b2);
          renderInspector();
          save();
        };
      });
      $('#exp-it').onchange = (ev) => {
        state.type.exportItalics = ev.target.checked;
        renderInspector();
        save();
      };
    }

    $('#fam').oninput = (e) => { state.family = e.target.value || 'Iris'; save(); };
    if ($('#designer')) { $('#designer').oninput = (e) => { state.designer = e.target.value; save(); }; $('#license').oninput = (e) => { state.license = e.target.value; save(); }; }
    el.querySelectorAll('[data-a]').forEach((b) => (b.onclick = busy(b, () => act(b.dataset.a))));
  }

  async function act(a) {
    const fam = state.family || 'Iris', slug = X.slug(fam);
    if (state.tab === 'icons') {
      const st = iconStyle(), n = state.icon.sel, px = Math.max(16, Math.min(4096, parseInt($('#px').value, 10) || 512));
      const what = { zip: 'kit', font: 'font', svgzip: 'svgs' }[a];
      if (what) {
        const names = exportNames();
        if (!names.length) throw new Error('no icons to export');
        return exportJob('icons', { what, names, family: fam, style: st, preset: buildCurrentPresetPayload('icons', state.icon.preset) }, `Building ${names.length} icons`);
      }
      const svg = X.iconSvg(n, ICONS[n], st);
      if (a === 'svg') return X.download(`${n}.svg`, svg, 'image/svg+xml');
      if (a === 'copy') { await navigator.clipboard.writeText(svg); return; }
      if (a === 'png') return X.download(`${n}.png`, await X.svgToBlob(svg, 'image/png', px));
      if (a === 'webp') return X.download(`${n}.webp`, await X.svgToBlob(svg, 'image/webp', px, 0.95));
      if (a === 'jpg') return X.download(`${n}.jpg`, await X.svgToBlob(svg, 'image/jpeg', px, 0.95, '#ffffff'));
      return;
    }

    // Typeface export
    const meta = { designer: state.designer, license: state.license, copyright: state.designer ? `Copyright ${new Date().getFullYear()} ${state.designer}` : '' };
    if (a === 'tsvg') return X.download(`${slug}-preview.svg`, textSvg(undefined, undefined, { pathOf: window.IrisOutline.toD }), 'image/svg+xml');
    if (a === 'tpng') return X.download(`${slug}-preview.png`, await X.svgToBlob(textSvg(), 'image/png', 1600));

    const base = C.withDefaults(Object.assign({}, state.type.style, {
      glyphOverrides: state.type.glyphOverrides || {},
      enabledScripts: state.type.enabledScripts,
      badge: 'none',
      shadow: 'none',
    }));

    if (a === 'tfont') {
      const pw = typeStyle();
      const wc = C.WEIGHT_CLASSES.find((w) => w.n === +state.type.previewWeight) || C.WEIGHT_CLASSES[3];
      const wd = (C.WIDTH_CLASSES || []).find((w) => w.n === (+state.type.previewWidth || 5)) || { n: 5, name: 'Normal' };
      const isIt = Boolean(state.type.previewItalic);
      const wp = wd.n === 5 ? '' : wd.name + ' ';
      const sName = isIt ? (wc.n === 400 ? `${wp}Italic` : `${wp}${wc.name} Italic`) : (wc.n === 400 && wd.n !== 5 ? wd.name : `${wp}${wc.name}`);
      const font = X.buildTypeface(fam, GLYPHS, pw, Object.assign({}, meta, { styleName: sName, weightClass: wc.n, widthClass: wd.n, italic: isIt }));
      return X.download(X.fileOf(slug, wc, isIt, wd), X.fontBytes(font), 'font/otf');
    }

    const widths = state.type.exportWidths && state.type.exportWidths.length ? state.type.exportWidths : [5];
    const weights = state.type.exportWeights && state.type.exportWeights.length ? state.type.exportWeights : ALL_WEIGHTS;
    const count = widths.length * weights.length * (state.type.exportItalics ? 2 : 1);
    return exportJob('type', {
      family: fam, style: base, meta, widths, weights, italics: Boolean(state.type.exportItalics),
      preset: buildCurrentPresetPayload('type', state.type.preset),
    }, `Building ${count} fonts`);
  }

  // ---------- wiring ----------
  state.rev = 0;
  let raf = 0;
  function refresh() {
    state.rev++;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      if (state.tab === 'icons') renderIcons(); else renderType();
      renderInspector();
      save();
    });
  }
  function renderAll() { renderControls(); refresh(); }
  function setTab(t) {
    state.tab = t;
    presetToastMsg = '';
    presetSearchQuery = '';
    document.querySelectorAll('.tabs button').forEach((b) => { b.classList.toggle('on', b.dataset.tab === t); b.setAttribute('aria-selected', b.dataset.tab === t); });
    $('#view-icons').hidden = t !== 'icons';
    $('#view-type').hidden = t !== 'type';
    $('#search-wrap').style.visibility = t === 'icons' ? 'visible' : 'hidden';
    if (t === 'icons') {
      renderIcons.sig = null;
      visible.clear();
      renderCatBar();
    } else {
      renderType.sig = null;
      visibleGlyphs.clear();
      renderScriptBar();
    }
    renderAll();
  }

  function updateThemeUI() {
    const t = state.theme || 'auto';
    const btn = $('#theme-btn');
    if (t === 'auto') {
      document.documentElement.removeAttribute('data-theme');
      if (btn) btn.textContent = '🌓 Auto';
    } else if (t === 'dark') {
      document.documentElement.setAttribute('data-theme', 'dark');
      if (btn) btn.textContent = '🌙 Dark';
    } else {
      document.documentElement.setAttribute('data-theme', 'light');
      if (btn) btn.textContent = '☀️ Light';
    }
  }
  const themeBtn = $('#theme-btn');
  if (themeBtn) {
    themeBtn.onclick = () => {
      const cur = state.theme || 'auto';
      state.theme = cur === 'auto' ? 'dark' : cur === 'dark' ? 'light' : 'auto';
      updateThemeUI();
      refresh();
      save();
    };
    if (window.matchMedia) {
      window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
        if (!state.theme || state.theme === 'auto') refresh();
      });
    }
  }
  updateThemeUI();

  // Bottom sheets on narrow screens
  const sheetBtns = document.querySelectorAll('[data-sheet]');
  const openSheet = (id) => {
    for (const b of sheetBtns) {
      const on = b.dataset.sheet === id;
      $('#' + b.dataset.sheet).classList.toggle('open', on);
      b.setAttribute('aria-expanded', on);
    }
  };
  sheetBtns.forEach((b) => { b.onclick = () => openSheet(b.getAttribute('aria-expanded') === 'true' ? '' : b.dataset.sheet); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') openSheet(''); });
  $('main').addEventListener('click', () => openSheet(''));

  // Sample pangram buttons & preview mode bar
  document.querySelectorAll('#sample-bar button').forEach((b) => {
    b.onclick = () => { state.type.text = b.dataset.sample; refresh(); };
  });
  document.querySelectorAll('#preview-mode-bar button').forEach((b) => {
    b.onclick = () => { state.type.previewMode = b.dataset.pmode; refresh(); };
  });

  const orderedCats = CATS.includes('Brands') ? ['Brands'].concat(CATS.filter((c) => c !== 'Brands')) : CATS;
  $('#cat').innerHTML = '<option value="">All categories</option>' + orderedCats.map((c) => `<option>${c}</option>`).join('');
  $('#cat').value = state.icon.cat || '';
  $('#cat').onchange = (e) => { state.icon.cat = e.target.value; renderCatBar(); refresh(); };
  renderCatBar();
  renderScriptBar();
  document.querySelectorAll('.tabs button').forEach((b) => (b.onclick = () => setTab(b.dataset.tab)));
  $('#search').oninput = refresh;
  $('#type-text').oninput = (e) => { state.type.text = e.target.value; refresh(); };
  setTab(state.tab);
})();
