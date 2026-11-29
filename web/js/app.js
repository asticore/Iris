/* Iris portal UI: 1:1 locked Brands, tweakable Icons, and parametric multilingual DIY Font Studio */
(function () {
  'use strict';
  const C = window.IrisCore, X = window.IrisExport;
  const GLYPHS = window.IRIS_GLYPHS || {}, ICONS = window.IRIS_ICONS || {}, CATS = window.IRIS_CATS || [];
  const ALTS = window.IRIS_GLYPH_ALTS || {};
  const $ = (s, el) => (el || document).querySelector(s);
  const KEY = 'iris-state-v3';

  // ---------- control schemas ----------
  const ICON_SHAPE = [
    { k: 'weight', l: 'Weight', t: 'range', min: 2, max: 20, step: 0.5 },
    { k: 'cap', l: 'Ends', t: 'select', o: ['round', 'square', 'butt'] },
    { k: 'join', l: 'Corners', t: 'select', o: ['round', 'bevel'] },
    { k: 'contrast', l: 'Contrast', t: 'range', min: 0, max: 0.8, step: 0.05 },
    { k: 'widthScale', l: 'Width', t: 'range', min: 0.6, max: 1.5, step: 0.05 },
    { k: 'slant', l: 'Slant', t: 'range', min: -20, max: 25, step: 1 },
    { k: 'color', l: 'Color', t: 'color' },
    { k: 'useBrandColor', l: 'Brand colors', t: 'check' },
    { k: 'fillMode', l: 'Fill', t: 'select', o: ['outline', 'solid'] },
    { k: 'rotate', l: 'Rotate', t: 'range', min: -180, max: 180, step: 15 },
    { k: 'flipH', l: 'Flip', t: 'check' },
  ];
  const BADGE = [
    { k: 'badge', l: 'Badge', t: 'select', o: ['none', 'circle', 'rounded', 'square'] },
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
    { k: 'cap', l: 'Stroke ends', t: 'select', o: ['butt', 'round', 'square'] },
    { k: 'join', l: 'Corners', t: 'select', o: ['round', 'bevel'] },
    { k: 'contrast', l: 'Contrast', t: 'range', min: 0, max: 0.84, step: 0.02 },
    { k: 'stressAngle', l: 'Pen angle', t: 'range', min: -35, max: 45, step: 1 },
    { k: 'reverseContrast', l: 'Reverse contrast', t: 'check' },
    { k: 'weightScale', l: 'Weight scale', t: 'range', min: 0.65, max: 1.35, step: 0.03 },
    { k: 'widthScale', l: 'Width', t: 'range', min: 0.6, max: 1.5, step: 0.02 },
    { k: 'xHeightScale', l: 'X-height', t: 'range', min: 0.85, max: 1.45, step: 0.02 },
    { k: 'crossbarShift', l: 'Crossbar Y', t: 'range', min: -10, max: 10, step: 1 },
    { k: 'slant', l: 'Base slant', t: 'range', min: -20, max: 25, step: 1 },
    { k: 'spacing', l: 'Tracking', t: 'range', min: -10, max: 30, step: 1 },
  ];
  const TYPE_SERIFS = [
    { k: 'serif', l: 'Serifs', t: 'check' },
    { k: 'serifStyle', l: 'Serif style', t: 'select', o: ['bracketed', 'hairline', 'wedge', 'slab', 'rounded-slab', 'diamond'] },
    { k: 'serifLen', l: 'Serif length', t: 'range', min: 4, max: 18, step: 0.5 },
    { k: 'serifThick', l: 'Serif thick', t: 'range', min: 0.3, max: 1.2, step: 0.05 },
    { k: 'bracketSize', l: 'Bracket curve', t: 'range', min: 0, max: 1.2, step: 0.05 },
    { k: 'terminalBalls', l: 'Ball terminals', t: 'select', o: ['none', 'ball', 'teardrop'] },
  ];
  const TYPE_FEATURES = [
    { k: 'scriptMode', l: 'Script mode', t: 'select', o: ['none', 'casual', 'formal'] },
    { k: 'monospace', l: 'Monospace', t: 'check' },
    { k: 'stencil', l: 'Stencil cuts', t: 'check' },
    { k: 'smallCaps', l: 'Small caps', t: 'check' },
    { k: 'aStyle', l: 'Letter a', t: 'select', o: ['auto', 'double', 'single', 'cursive'] },
    { k: 'gStyle', l: 'Letter g', t: 'select', o: ['auto', 'double', 'single', 'cursive'] },
    { k: 'rStyle', l: 'Capital R', t: 'select', o: ['auto', 'curved', 'straight'] },
    { k: 'mStyle', l: 'Capital M', t: 'select', o: ['auto', 'vertical', 'splayed'] },
    { k: 'zeroStyle', l: 'Digit 0', t: 'select', o: ['plain', 'slashed', 'dotted'] },
    { k: 'sevenStyle', l: 'Digit 7', t: 'select', o: ['plain', 'crossed'] },
  ];

  const ICON_PRESETS = {
    'Default (Classic Regular)': {},
    'FontAwesome Solid': { fillMode: 'solid', weight: 6, cap: 'round', join: 'round' },
    'FontAwesome Light': { weight: 4.5, cap: 'round', join: 'round' },
    'FontAwesome Thin': { weight: 2.5, cap: 'round', join: 'round' },
    'FontAwesome Sharp Solid': { fillMode: 'solid', weight: 6, cap: 'square', join: 'bevel' },
    'FontAwesome Sharp Regular': { weight: 8, cap: 'square', join: 'bevel' },
    'FontAwesome Sharp Light': { weight: 4.5, cap: 'square', join: 'bevel' },
    'FontAwesome Sharp Thin': { weight: 2.5, cap: 'square', join: 'bevel' },
    'Official Brand Colors': { useBrandColor: true },
    'Brand Social Circles': { badge: 'circle', color: '#ffffff', useBrandColor: true, badgePad: 16 },
    'Times New Roman Match': { weight: 7, contrast: 0.5, widthScale: 0.94, cap: 'butt', join: 'bevel' },
    'Playfair / Didone Match': { weight: 6.5, contrast: 0.75, widthScale: 1.05, cap: 'butt', join: 'bevel' },
    'Roboto / Inter Match': { weight: 8, contrast: 0.05, widthScale: 0.96, cap: 'butt', join: 'round' },
    'Futura / Geometric Match': { weight: 7, contrast: 0, widthScale: 1.12, cap: 'round', join: 'round' },
    'Courier / Mono Match': { weight: 8.5, contrast: 0, widthScale: 1, cap: 'square', join: 'bevel' },
    'Bold circle badge': { weight: 10, badge: 'circle', color: '#ffffff', badgeColor: '#4f46e5' },
    'Flat shadow pop': { badge: 'circle', color: '#ffffff', badgeColor: '#f43f5e', shadow: 'long', shadowColor: '#9f1239', shadowLen: 30, shadowOpacity: 1 },
    'App tile': { badge: 'rounded', color: '#ffffff', badgeColor: '#0ea5e9', shadow: 'flat', shadowLen: 5, shadowOpacity: 0.3 },
    'Square tile': { badge: 'square', color: '#111827', badgeColor: '#fde047', weight: 9, cap: 'square', join: 'bevel' },
  };

  // Calibrated against real system/Google typeface metrics & anatomy
  const TYPE_PRESETS = {
    'Times New Roman': {
      archetype: 'serif', serif: true, serifStyle: 'bracketed', contrast: 0.66, stressAngle: -16,
      terminalBalls: 'ball', cap: 'butt', join: 'bevel', serifLen: 8.5, serifThick: 0.5, bracketSize: 0.68,
      widthScale: 0.92, xHeightScale: 1.22, spacing: 0, weightScale: 0.86,
    },
    'Georgia': {
      archetype: 'serif', serif: true, serifStyle: 'bracketed', contrast: 0.56, stressAngle: -10,
      terminalBalls: 'ball', cap: 'butt', join: 'round', serifLen: 9.5, serifThick: 0.62, bracketSize: 0.6,
      widthScale: 1.03, xHeightScale: 1.26, spacing: 1, weightScale: 0.95,
    },
    'Garamond (EB Garamond)': {
      archetype: 'serif', serif: true, serifStyle: 'wedge', contrast: 0.58, stressAngle: -22,
      terminalBalls: 'teardrop', cap: 'butt', join: 'round', serifLen: 9.5, serifThick: 0.48, bracketSize: 0.55,
      widthScale: 0.9, xHeightScale: 1.04, spacing: 0, weightScale: 0.82,
    },
    'Playfair Display / Didot': {
      archetype: 'serif', serif: true, serifStyle: 'hairline', contrast: 0.8, stressAngle: 0,
      terminalBalls: 'ball', cap: 'butt', join: 'bevel', serifLen: 10.5, serifThick: 0.35, bracketSize: 0,
      widthScale: 1.0, xHeightScale: 1.18, spacing: 1, weightScale: 0.92,
    },
    'Baskerville': {
      archetype: 'serif', serif: true, serifStyle: 'bracketed', contrast: 0.68, stressAngle: -8,
      terminalBalls: 'teardrop', cap: 'butt', join: 'bevel', serifLen: 9.5, serifThick: 0.48, bracketSize: 0.72,
      widthScale: 0.98, xHeightScale: 1.14, spacing: 1, weightScale: 0.88,
    },
    'Cinzel (Roman Inscriptional)': {
      archetype: 'geometric', serif: true, serifStyle: 'wedge', contrast: 0.52, stressAngle: -12,
      smallCaps: true, cap: 'butt', join: 'bevel', serifLen: 9, serifThick: 0.5,
      widthScale: 1.06, xHeightScale: 1.15, spacing: 4, weightScale: 0.85,
    },
    'Helvetica / Arial': {
      archetype: 'grotesque', serif: false, contrast: 0.08, cap: 'butt', join: 'round',
      widthScale: 0.96, xHeightScale: 1.26, spacing: 0, weightScale: 0.95,
    },
    'Inter / Roboto': {
      archetype: 'grotesque', serif: false, contrast: 0.05, cap: 'butt', join: 'round',
      rStyle: 'straight', lStyle: 'plain', widthScale: 0.96, xHeightScale: 1.28, spacing: 0, weightScale: 0.92,
    },
    'Futura / Montserrat': {
      archetype: 'geometric', serif: false, contrast: 0, cap: 'butt', join: 'bevel',
      aStyle: 'single', gStyle: 'single', mStyle: 'splayed', widthScale: 1.04, xHeightScale: 1.08, spacing: 2, weightScale: 0.95,
    },
    'Gill / Humanist Sans': {
      archetype: 'serif', serif: false, contrast: 0.24, stressAngle: -12, cap: 'butt', join: 'round',
      aStyle: 'double', gStyle: 'double', widthScale: 0.94, xHeightScale: 1.14, spacing: 1, weightScale: 0.92,
    },
    'Nunito / Varela Rounded': {
      archetype: 'geometric', serif: false, contrast: 0, cap: 'round', join: 'round',
      aStyle: 'single', lStyle: 'tailed', widthScale: 1.02, xHeightScale: 1.22, spacing: 2, weightScale: 0.96,
    },
    'Bebas Neue / Impact': {
      archetype: 'grotesque', serif: false, contrast: 0.12, cap: 'butt', join: 'bevel',
      widthScale: 0.72, xHeightScale: 1.42, spacing: -1, weightScale: 1.28,
    },
    'Courier Prime (Monospace)': {
      archetype: 'serif', serif: true, serifStyle: 'rounded-slab', contrast: 0, cap: 'round', join: 'round',
      monospace: true, serifLen: 10.5, serifThick: 0.82, xHeightScale: 1.2, widthScale: 1.0, weightScale: 0.78,
    },
    'JetBrains / Code Mono': {
      archetype: 'grotesque', serif: false, contrast: 0, cap: 'butt', join: 'round',
      monospace: true, zeroStyle: 'slashed', iCapStyle: 'barred', lStyle: 'tailed', xHeightScale: 1.26, widthScale: 0.96, weightScale: 0.88,
    },
    'Rockwell (Geometric Slab)': {
      archetype: 'geometric', serif: true, serifStyle: 'slab', contrast: 0.05, cap: 'butt', join: 'bevel',
      serifLen: 10, serifThick: 0.95, aStyle: 'double', widthScale: 1.02, xHeightScale: 1.18, spacing: 1, weightScale: 0.98,
    },
    'Pacifico (Brush Script)': {
      scriptMode: 'casual', contrast: 0.42, stressAngle: -18, slant: 14, cap: 'round', join: 'round',
      widthScale: 0.98, spacing: 0, weightScale: 0.96,
    },
    'Great Vibes (Calligraphy)': {
      scriptMode: 'formal', contrast: 0.76, stressAngle: -26, slant: 22, cap: 'round', join: 'round',
      widthScale: 0.96, spacing: 0, weightScale: 0.88,
    },
    'Caveat (Handwritten)': {
      scriptMode: 'casual', contrast: 0.2, stressAngle: -10, slant: 8, cap: 'round', join: 'round',
      widthScale: 0.94, spacing: 2, weightScale: 0.78,
    },
    'Unifraktur (Blackletter)': {
      archetype: 'blackletter', serif: true, serifStyle: 'diamond', contrast: 0.72, stressAngle: 38,
      cap: 'butt', join: 'bevel', widthScale: 0.9, xHeightScale: 1.22, spacing: 1, weightScale: 1.08,
    },
    'Stardos (Military Stencil)': {
      archetype: 'grotesque', stencil: true, serif: false, contrast: 0.25, cap: 'butt', join: 'bevel',
      widthScale: 1.02, xHeightScale: 1.25, spacing: 2, weightScale: 1.2,
    },
    'Limelight (Art Deco)': {
      archetype: 'geometric', serif: false, contrast: 0.68, crossbarShift: 9, cap: 'butt', join: 'bevel',
      aStyle: 'single', mStyle: 'splayed', widthScale: 1.12, xHeightScale: 1.1, spacing: 4, weightScale: 1.05,
    },
    'Playbill (Western Slab)': {
      archetype: 'serif', serif: true, serifStyle: 'slab', reverseContrast: true, contrast: 0.62,
      cap: 'butt', join: 'bevel', serifLen: 11, serifThick: 1.15, widthScale: 0.88, xHeightScale: 1.24, spacing: 2, weightScale: 1.1,
    },
  };

  const PRESET_REF_FONTS = {
    'Times New Roman': '"Times New Roman", Times, serif',
    'Georgia': 'Georgia, serif',
    'Garamond (EB Garamond)': 'Garamond, "EB Garamond", Baskerville, serif',
    'Playfair Display / Didot': 'Didot, "Playfair Display", Bodoni MT, serif',
    'Baskerville': 'Baskerville, "Libre Baskerville", Georgia, serif',
    'Cinzel (Roman Inscriptional)': 'Trajan Pro, Cinzel, Copperplate, serif',
    'Helvetica / Arial': '"Helvetica Neue", Helvetica, Arial, sans-serif',
    'Inter / Roboto': 'Inter, Roboto, -apple-system, sans-serif',
    'Futura / Montserrat': 'Futura, Montserrat, "Century Gothic", sans-serif',
    'Gill / Humanist Sans': '"Gill Sans", Optima, Calibri, sans-serif',
    'Nunito / Varela Rounded': '"Arial Rounded MT Bold", Nunito, sans-serif',
    'Bebas Neue / Impact': 'Impact, "Bebas Neue", "Arial Narrow", sans-serif',
    'Courier Prime (Monospace)': '"Courier New", Courier, monospace',
    'JetBrains / Code Mono': '"SF Mono", Menlo, Consolas, monospace',
    'Rockwell (Geometric Slab)': 'Rockwell, "Courier Bold", slab-serif, serif',
    'Pacifico (Brush Script)': '"Brush Script MT", Pacifico, cursive',
    'Great Vibes (Calligraphy)': '"Snell Roundhand", "Apple Chancery", cursive',
    'Caveat (Handwritten)': '"Bradley Hand", Chalkboard SE, cursive',
  };

  const SCRIPTS_META = [
    { id: 'latin', label: 'Latin (Basic ASCII)' },
    { id: 'latin-ext', label: 'Latin Extended (European)' },
    { id: 'cyrillic', label: 'Cyrillic (А–Я, а–я)' },
    { id: 'greek', label: 'Greek (Α–Ω, α–ω)' },
  ];

  let state = {
    tab: 'icons', family: 'Iris', designer: '', license: 'SIL Open Font License 1.1', theme: 'auto',
    icon: { style: {}, sel: 'github', cat: '', preset: 'Default (Classic Regular)' },
    type: {
      style: Object.assign({}, TYPE_PRESETS['Times New Roman']),
      preset: 'Times New Roman',
      previewWeight: 400,
      previewItalic: false,
      previewMode: 'single', // 'single' | 'waterfall' | 'compare'
      text: 'Iris Hamburgefonstiv\nABCDEFGHIJKLM 0123456789',
      selGlyph: 'A',
      scriptFilter: '',
      enabledScripts: { latin: true, 'latin-ext': true, cyrillic: true, greek: true },
      exportWeights: [300, 400, 500, 700],
      exportItalics: true,
      glyphOverrides: {},
    },
  };
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || '{}');
    if (s.icon) state.icon = Object.assign(state.icon, s.icon);
    if (s.type) state.type = Object.assign(state.type, s.type);
    ['tab', 'family', 'designer', 'license', 'theme'].forEach((k) => { if (s[k] !== undefined) state[k] = s[k]; });
  } catch (e) {}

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
    const st = C.withDefaults(state.icon.style);
    if (!state.icon.style.color) st.color = defaultInkColor();
    return st;
  };
  const typeStyle = (weightOverride, italicOverride) => {
    const wNum = weightOverride !== undefined ? weightOverride : +state.type.previewWeight;
    const wc = C.WEIGHT_CLASSES.find((w) => w.n === wNum) || C.WEIGHT_CLASSES[3];
    const isIt = italicOverride !== undefined ? italicOverride : Boolean(state.type.previewItalic);
    return C.withDefaults(Object.assign({}, state.type.style, {
      weight: wc.w,
      italic: isIt,
      glyphOverrides: state.type.glyphOverrides || {},
      enabledScripts: state.type.enabledScripts,
      color: defaultInkColor(),
      badge: 'none',
      shadow: 'none',
    }));
  };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} };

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

  function renderControls() {
    const isIcons = state.tab === 'icons';
    const st = isIcons ? iconStyle() : C.withDefaults(state.type.style);
    const presets = isIcons ? ICON_PRESETS : TYPE_PRESETS;
    const currPreset = T().preset || Object.keys(presets)[0];
    const groups = isIcons
      ? [['Shape (Standard Icons)', ICON_SHAPE], ['Badge (All & Brands)', BADGE], ['Shadow', SHADOW]]
      : [['Proportions & Pen', TYPE_PROPORTIONS], ['Serifs & Terminals', TYPE_SERIFS], ['Styles & Alternates', TYPE_FEATURES]];

    let html = `<fieldset><legend>${isIcons ? 'Preset' : 'Font preset (22 styles)'}</legend><div class="row" style="grid-template-columns:1fr auto"><select id="preset">${Object.keys(presets).map((p) => `<option${p === currPreset ? ' selected' : ''}>${p}</option>`).join('')}</select><button class="b" id="reset">Reset</button></div></fieldset>`;

    if (!isIcons) {
      html += `<fieldset><legend>Preview Weight &amp; Italic</legend>
        <div class="row"><label for="pw">Weight</label><select id="pw">${C.WEIGHT_CLASSES.map((w) => `<option value="${w.n}"${w.n === +state.type.previewWeight ? ' selected' : ''}>${w.n} ${w.name}</option>`).join('')}</select></div>
        <div class="row"><label for="pit">Italic style</label><input id="pit" type="checkbox"${state.type.previewItalic ? ' checked' : ''}></div>
      </fieldset>`;
      html += `<fieldset><legend>Languages / Scripts</legend><div class="chk-list">
        ${SCRIPTS_META.map((sm) => `<label><input type="checkbox" data-script-chk="${sm.id}"${state.type.enabledScripts[sm.id] !== false ? ' checked' : ''}> ${sm.label}</label>`).join('')}
      </div><p class="msg">Unchecked scripts are excluded from preview &amp; exported fonts.</p></fieldset>`;
    }

    html += groups.map(([n, defs]) => `<fieldset><legend>${n}</legend>${defs.map((d) => control(d, st)).join('')}</fieldset>`).join('');
    $('#controls').innerHTML = html;

    $('#preset').onchange = (e) => {
      const p = e.target.value;
      T().preset = p;
      T().style = Object.assign({}, presets[p]);
      renderAll();
    };
    $('#reset').onclick = () => {
      const first = Object.keys(presets)[0];
      T().preset = first;
      T().style = Object.assign({}, presets[first]);
      renderAll();
    };
    if (!isIcons) {
      $('#pw').onchange = (e) => { state.type.previewWeight = +e.target.value; refresh(); };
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
    for (const defs of groups.map((g) => g[1])) for (const d of defs) {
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
  };

  function renderCatBar() {
    const bar = $('#cat-bar');
    if (!bar) return;
    const cat = state.icon.cat || '';
    const allCount = Object.keys(ICONS).length;
    let html = `<button class="cat-pill${!cat ? ' on' : ''}" data-cat="">All <span class="cnt">${allCount}</span></button>`;
    // Put Brands near front for quick discovery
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
  const iconSvg = (name, size) => C.composeSvg(C.iconPolys(ICONS[name], iconStyle()), iconStyle(), { size });
  let io = null;
  const visible = new Set();
  function paintCell(el) { el.firstElementChild.innerHTML = iconSvg(el.dataset.n); el.dataset.p = state.rev; }
  function matchToken(wordList, haystack, tok) {
    if (tok.length >= 2 && haystack.includes(tok)) return true;
    const syns = SYNONYMS[tok];
    if (!syns) return false;
    return syns.some((s) => wordList.some((w) => w === s || w.startsWith(s + '-') || w.endsWith('-' + s)));
  }

  function renderIcons() {
    const rawQ = $('#search').value.trim().toLowerCase();
    const cat = state.icon.cat;
    const tokens = rawQ ? rawQ.split(/\s+/).filter(Boolean) : [];
    const names = Object.keys(ICONS).filter((n) => {
      const ic = ICONS[n];
      if (cat && ic.c !== cat) return false;
      if (!rawQ) return true;
      const haystack = (n + ' ' + (ic.l || '') + ' ' + (ic.t || '')).toLowerCase();
      const wordList = haystack.split(/[\s,]+/);
      return tokens.every((tok) => matchToken(wordList, haystack, tok));
    });
    const sig = names.join(',') + '|' + cat;
    $('#icon-count').textContent = `${names.length} of ${Object.keys(ICONS).length} icons`;
    if (renderIcons.sig !== sig) {
      renderIcons.sig = sig;
      visible.clear();
      if (io) io.disconnect();
      io = new IntersectionObserver((es) => es.forEach((e) => {
        if (e.isIntersecting) { visible.add(e.target); if (e.target.dataset.p != state.rev) paintCell(e.target); } else visible.delete(e.target);
      }), { rootMargin: '300px' });
      $('#icon-grid').innerHTML = names.map((n) => `<button class="cell${n === state.icon.sel ? ' sel' : ''}" data-n="${n}" title="${ICONS[n].l}"><div class="ic"></div><span>${n}</span></button>`).join('') || '<p class="msg">No icons match.</p>';
      const cells = $('#icon-grid').querySelectorAll('.cell');
      cells.forEach((c, idx) => {
        io.observe(c);
        if (idx < 42) { visible.add(c); paintCell(c); }
      });
    } else {
      visible.forEach((c) => paintCell(c));
    }
    $('#icon-grid').querySelectorAll('.cell').forEach((c) => c.classList.toggle('sel', c.dataset.n === state.icon.sel));
  }
  $('#icon-grid').onclick = (e) => { const b = e.target.closest('.cell'); if (b) { state.icon.sel = b.dataset.n; refresh(); } };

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

  const textSvg = (stOverride, txtOverride) => {
    const st = stOverride || typeStyle();
    const active = activeGlyphMap();
    return C.composeSvg(C.textPolys(txtOverride !== undefined ? txtOverride : state.type.text, st, active), st);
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
      const esc = state.type.text.replace(/&/g, '&amp;').replace(/</g, '&lt;');
      prevEl.innerHTML = `<div class="cmp-box">
        <div class="msg">System / Browser Reference (${state.type.preset}):</div>
        <div class="cmp-ref" style="font-family:${refCss};font-weight:${state.type.previewWeight};font-style:${itCss}">${esc}</div>
        <div class="msg">Your Tweakable Iris Font:</div>
        ${textSvg()}
      </div>`;
    } else {
      prevEl.innerHTML = textSvg();
    }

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
        const escCh = ch.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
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
    return async () => { const t = btn.textContent; btn.textContent = '…'; try { await fn(); } catch (e) { alert('Export failed: ' + e.message); } btn.textContent = t; };
  }

  function ensureOv(ch) {
    if (!state.type.glyphOverrides) state.type.glyphOverrides = {};
    if (!state.type.glyphOverrides[ch]) state.type.glyphOverrides[ch] = { serifs: {}, hiddenStrokes: {} };
    return state.type.glyphOverrides[ch];
  }

  function renderInspector() {
    const el = $('#inspector');
    const meta = `<div class="row"><label>Font name</label><input type="text" id="fam" value="${state.family}"></div>`;
    if (state.tab === 'icons') {
      if (!ICONS[state.icon.sel]) state.icon.sel = Object.keys(ICONS)[0];
      const n = state.icon.sel;
      const ic = ICONS[n];
      const isBrand = C.isBrandIcon(ic);
      const brandBanner = isBrand
        ? `<div class="brand-lock"><span class="swatch" style="background:${ic.hex || '#111'}"></span><div><b>1:1 Official Brand Locked</b><br>Logo geometry never distorts. Add a circle/rounded badge or toggle brand colors!</div></div>
           <div class="btns"><button class="b xs${state.icon.style.useBrandColor ? ' on' : ''}" id="btn-brand-col">${state.icon.style.useBrandColor ? '✓ Using Brand Color' : 'Use Official Brand Color (' + (ic.hex || '') + ')'}</button></div>`
        : '';
      el.innerHTML = `<h3><span>${ic.l} <span class="msg">iris-${n}</span></span></h3>
        ${brandBanner}
        <div class="big">${iconSvg(n, 0)}</div>
        <h4>Export this icon</h4><div class="btns"><button class="b p" data-a="svg">SVG</button><button class="b" data-a="png">PNG</button><button class="b" data-a="webp">WebP</button><button class="b" data-a="jpg">JPG</button><button class="b" data-a="copy">Copy SVG</button></div>
        <div class="row"><label>PNG size</label><input type="text" id="px" value="512"></div>
        <h4>Export whole set (${Object.keys(ICONS).length} icons)</h4>${meta}
        <div class="btns"><button class="b p" data-a="zip">Icon kit .zip</button><button class="b" data-a="font">Font .otf</button><button class="b" data-a="svgzip">SVGs .zip</button></div>
        <p class="msg">Kit zip: font, <code>iris.css</code>, one-tag <code>iris-kit.js</code>, SVG sprite, per-icon SVGs &amp; demo page.</p>
        <h4>Use it</h4><pre>&lt;link rel="stylesheet" href="iris.css"&gt;
&lt;i class="iris iris-${n}"&gt;&lt;/i&gt;</pre>`;
      const bcBtn = $('#btn-brand-col');
      if (bcBtn) bcBtn.onclick = () => {
        state.icon.style.useBrandColor = !state.icon.style.useBrandColor;
        renderAll();
      };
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
        ? `<div class="row"><label>Letter form</label><select id="ov-var"><option value="">Preset default</option>${altList.map((v) => `<option value="${v}"${ov.variant === v ? ' selected' : ''}>${v}</option>`).join('')}</select></div>`
        : '';

      const anchorChips = wb.anchors.length
        ? `<h4>Letter Serifs &amp; Terminals (click dot or chip)</h4><div class="btns">${wb.anchors.map((a) => `<button class="chip${a.active ? ' on' : ''}" data-aid="${a.id}">${a.active ? '✓ ' : '+ '}${a.label}</button>`).join('')}</div>`
        : `<p class="msg">No serif/ball anchors on '${ch}' in current mode.</p>`;

      const strokeChips = wb.strokeCount > 1
        ? `<h4>Letter Strokes</h4><div class="btns">${Array.from({ length: wb.strokeCount }, (_, i) => {
          const hidden = ov.hiddenStrokes && ov.hiddenStrokes[i];
          return `<button class="chip${!hidden ? ' on' : ''}" data-sid="${i}">${!hidden ? '✓ ' : '+ '}Stroke ${i + 1}</button>`;
        }).join('')}</div>`
        : '';

      const wSel = state.type.exportWeights && state.type.exportWeights.length ? state.type.exportWeights : [400, 700];
      const fileCount = wSel.length * (state.type.exportItalics ? 2 : 1);

      el.innerHTML = `<h3><span>Letter Workbench: <code>${ch}</code></span><button class="b xs" id="ov-reset">Reset '${ch}'</button></h3>
        <div class="big" id="wb-box">${wb.svg}</div>
        ${altHtml}
        ${anchorChips}
        ${strokeChips}
        ${totalEdited ? `<div class="btns"><button class="b xs" id="ov-reset-all">Reset all ${totalEdited} custom letters</button></div>` : ''}
        <h4>Font Family Export (${Object.keys(active).length} glyphs)</h4>
        ${meta}
        <div class="row"><label>Designer</label><input type="text" id="designer" value="${state.designer}" placeholder="You"></div>
        <div class="row"><label>License</label><input type="text" id="license" value="${state.license}"></div>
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

      // Wire interactive serif anchor toggles (both SVG circles & chips!)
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
          const cur = new Set(state.type.exportWeights || [400, 700]);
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
      const svg = iconSvg(n, 0);
      if (a === 'svg') return X.download(`${n}.svg`, svg, 'image/svg+xml');
      if (a === 'copy') { await navigator.clipboard.writeText(svg); return; }
      if (a === 'png') return X.download(`${n}.png`, await X.svgToBlob(svg, 'image/png', px));
      if (a === 'webp') return X.download(`${n}.webp`, await X.svgToBlob(svg, 'image/webp', px, 0.95));
      if (a === 'jpg') return X.download(`${n}.jpg`, await X.svgToBlob(svg, 'image/jpeg', px, 0.95, '#ffffff'));
      const { font, map } = X.buildIconFont(fam, ICONS, st);
      const buf = X.fontBytes(font);
      if (a === 'font') return X.download(`${slug}.otf`, buf, 'font/otf');
      const zip = new JSZip();
      if (a === 'svgzip') {
        for (const name of Object.keys(ICONS)) zip.file(`${name}.svg`, iconSvg(name, 0));
        return X.download(`${slug}-svg.zip`, await zip.generateAsync({ type: 'blob' }));
      }
      const css = X.iconCss(fam, `${slug}.otf`, map);
      zip.file(`${slug}.otf`, buf);
      zip.file('iris.css', css);
      zip.file('iris-kit.js', X.kitJs(css, buf, fam));
      zip.file('iris-sprite.svg', X.iconSprite(ICONS, st));
      zip.file('demo.html', X.demoHtml('icons', fam, map.map((m) => m.name)));
      zip.file('style.json', JSON.stringify(state.icon.style, null, 2));
      for (const name of Object.keys(ICONS)) zip.file(`svg/${name}.svg`, iconSvg(name, 0));
      return X.download(`${slug}-kit.zip`, await zip.generateAsync({ type: 'blob' }));
    }

    // Typeface export
    const meta = { designer: state.designer, license: state.license, copyright: state.designer ? `Copyright ${new Date().getFullYear()} ${state.designer}` : '' };
    if (a === 'tsvg') return X.download(`${slug}-preview.svg`, textSvg(), 'image/svg+xml');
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
      const isIt = Boolean(state.type.previewItalic);
      const sName = isIt ? (wc.n === 400 ? 'Italic' : `${wc.name} Italic`) : wc.name;
      const font = X.buildTypeface(fam, GLYPHS, pw, Object.assign({}, meta, { styleName: sName, weightClass: wc.n, italic: isIt }));
      return X.download(X.fileOf(slug, wc, isIt), X.fontBytes(font), 'font/otf');
    }

    const family = X.buildFamily(fam, GLYPHS, base, meta, {
      weights: state.type.exportWeights,
      includeItalics: state.type.exportItalics,
    });
    const zip = new JSZip();
    for (const { cls, italic, font } of family) zip.file(X.fileOf(slug, cls, italic), X.fontBytes(font));
    zip.file(`${slug}.css`, X.typeCss(fam, slug, family));
    zip.file(`${slug}-kit.js`, X.typeKitJs(fam, slug, family));
    zip.file('demo.html', X.demoHtml('type', fam, family));
    zip.file('style.json', JSON.stringify({
      preset: state.type.preset,
      style: state.type.style,
      enabledScripts: state.type.enabledScripts,
      exportWeights: state.type.exportWeights,
      exportItalics: state.type.exportItalics,
      glyphOverrides: state.type.glyphOverrides,
    }, null, 2));
    return X.download(`${slug}-family.zip`, await zip.generateAsync({ type: 'blob' }));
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
    document.querySelectorAll('.tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === t));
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
