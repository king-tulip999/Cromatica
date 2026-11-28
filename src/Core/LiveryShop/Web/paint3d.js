window.LiveryPaint3D = function (A) {
  const T = THREE, stage = A.stage;
  function RT(w, h, o) { return legacyTarget(new T.WebGLRenderTarget(w, h, o)); }
  function legacyTarget(t) { t.isXRRenderTarget = true; if (t.texture.colorSpace === T.NoColorSpace) t.texture.colorSpace = T.LinearSRGBColorSpace; return t; }
  function legacyShading() {
    const C = T.ShaderChunk;
    if (C.lights_pars_begin.includes('ambientLightColor * PI')) return;
    const swap = (o, k, a, b) => { if (!o[k].includes(a)) throw new Error('Unexpected three.js shader: ' + k); o[k] = o[k].replace(a, b); };
    swap(C, 'lights_pars_begin', 'vec3 irradiance = ambientLightColor;', 'vec3 irradiance = ambientLightColor * PI;');
    swap(C, 'lights_pars_begin', 'vec3 irradiance = mix( hemiLight.groundColor, hemiLight.skyColor, hemiDiffuseWeight );', 'vec3 irradiance = mix( hemiLight.groundColor, hemiLight.skyColor, hemiDiffuseWeight ) * PI;');
    const c = C.lights_pars_begin, a = c.indexOf('float getDistanceAttenuation('), b = c.indexOf('\n}', a);
    if (a < 0 || b < 0) throw new Error('Unexpected three.js shader: lights_pars_begin');
    C.lights_pars_begin = c.slice(0, a) + 'float getDistanceAttenuation( const in float lightDistance, const in float cutoffDistance, const in float decayExponent ) {\n\tif ( cutoffDistance > 0.0 && decayExponent > 0.0 ) return pow( saturate( - lightDistance / cutoffDistance + 1.0 ), decayExponent );\n\treturn 1.0;' + c.slice(b);
    swap(C, 'lights_physical_pars_fragment', 'vec3 irradiance = dotNL * directLight.color;', 'vec3 irradiance = dotNL * directLight.color * PI;');
    swap(C, 'lights_physical_pars_fragment', 'vec3 ccIrradiance = dotNLcc * directLight.color;', 'vec3 ccIrradiance = dotNLcc * directLight.color * PI;');
    swap(C, 'lights_fragment_maps', 'lightMapTexel.rgb * lightMapIntensity;', 'lightMapTexel.rgb * lightMapIntensity * PI;');
    swap(T.ShaderLib.basic, 'fragmentShader', 'lightMapTexel.rgb * lightMapIntensity * RECIPROCAL_PI;', 'lightMapTexel.rgb * lightMapIntensity;');
    const sm = C.shadowmap_pars_fragment, s0 = sm.indexOf('float phi = interleavedGradientNoise', sm.indexOf('float getShadow( sampler2DShadow')), s1 = sm.indexOf(') * 0.2;', s0);
    if (s0 < 0 || s1 < 0) throw new Error('Unexpected three.js shader: shadowmap_pars_fragment');
    const tap = (x, y) => `texture( shadowMap, vec3( shadowCoord.xy + vec2( ${x}.0, ${y}.0 ) * radius, shadowCoord.z ) )`;
    const taps = [];
    for (const y of [-1, 0, 1]) for (const x of [-1, 0, 1]) taps.push(tap(x, y));
    C.shadowmap_pars_fragment = sm.slice(0, s0) + 'shadow = ( ' + taps.join(' + ') + ' ) / 9.0;' + sm.slice(s1 + 8);
  }
  const wrap = document.createElement('div');
  wrap.className = 'v3';
  wrap.innerHTML = '<canvas class="v3gl"></canvas><canvas class="v3ov"></canvas>'
    + '<div class="v3bar"><button class="btn v3car" data-v3="load" title="3D car"></button><select class="v3variant hidden" title="Car variant" aria-label="Car variant"></select><span class="tb"><button class="btn ib" data-v3="load" aria-label="Load 3D model" title="Load 3D model"><svg viewBox="0 0 18 18" aria-hidden="true"><path d="M9 11.5V2.5M5.5 6L9 2.5 12.5 6M2.5 11v4.5h13V11" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button><button class="btn ib" data-v3="part" aria-pressed="false" aria-label="Paintable part" title="Pick which part of the model your paint goes on"><svg viewBox="0 0 18 18" aria-hidden="true"><circle cx="9" cy="9" r="5.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><circle cx="9" cy="9" r="1.6" fill="currentColor"/><path d="M9 1v2.5M9 14.5V17M1 9h2.5M14.5 9H17" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button></span><span class="v3fill"></span>'
    + '<span class="tb"><select class="v3view" title="Camera"><option value="">Camera</option><option value="front3">Front ¾</option><option value="side">Side</option><option value="rear3">Rear ¾</option><option value="front">Front</option><option value="top">Top</option></select><button class="btn ib" data-v3="home" aria-label="Recenter" title="Recenter"><svg viewBox="0 0 18 18" aria-hidden="true"><circle cx="9" cy="9" r="4.5" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="9" cy="9" r="1.4" fill="currentColor"/><path d="M9 1.5v2.5M9 14v2.5M1.5 9H4M14 9h2.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></button><button class="btn ib" data-v3="night" aria-pressed="false" aria-label="Night" title="Night"><svg viewBox="0 0 18 18" aria-hidden="true"><path d="M14.5 11.5A6.5 6.5 0 016.5 3.5a6.5 6.5 0 108 8z" fill="currentColor"/></svg></button><button class="btn ib" data-v3="camlight" aria-pressed="false" aria-label="Camera light" title="Camera light"><svg viewBox="0 0 18 18" aria-hidden="true"><path d="M7.6 11.3A4.6 4.6 0 1 1 10.4 11.3V13H7.6zM7.4 15.5h3.2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button><button class="btn ib" data-v3="light" aria-pressed="false" aria-label="Adjust light" title="Adjust light"><svg viewBox="0 0 18 18" aria-hidden="true"><path d="M3 4.5h12M3 9h12M3 13.5h12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><circle cx="6" cy="4.5" r="1.8" fill="currentColor"/><circle cx="12" cy="9" r="1.8" fill="currentColor"/><circle cx="8" cy="13.5" r="1.8" fill="currentColor"/></svg></button><button class="btn ib" data-v3="spin" aria-pressed="false" aria-label="Turntable" title="Turntable"><svg viewBox="0 0 18 18" aria-hidden="true"><ellipse cx="9" cy="11" rx="7" ry="3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M9 3v5M12.5 14.3l1.6.9-1.6.9" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button><button class="btn ib" data-v3="shot" aria-label="Save picture" title="Save picture"><svg viewBox="0 0 18 18" aria-hidden="true"><path d="M2 6h3l1.5-2h5L13 6h3v9H2z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><circle cx="9" cy="10.5" r="2.7" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button><button class="btn ib hidden" data-v3="blender" aria-label="Render in Blender" title="Render in Blender"><svg viewBox="0 0 18 18" aria-hidden="true"><path d="M9 2.5l1.6 4.9 4.9 1.6-4.9 1.6L9 15.5l-1.6-4.9L2.5 9l4.9-1.6z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button></span></div>'
    + '<span class="v3hint">Right-drag to turn · middle-drag to move · scroll to zoom where you point · hold right-click and use WASD to fly</span>'
    + '<div class="v3light hidden"><div class="f">'
    + '<div class="w v3roomdl hidden"><button class="btn primary"></button><p class="note">Downloads once, then stays on this PC. Manage downloads in Settings.</p></div><label class="w">Room<select class="v3room"></select></label><label class="w">Strips<select class="v3strip"></select></label><label class="w">Ceiling<select class="v3ceil"></select></label>'
    + '<label class="w">Light brightness<input type="range" class="v3lb" min="0.2" max="1.6" step="0.01"></label>'
    + '<label>Light color<input type="color" class="v3lc"></label>'
    + '<label class="w v3refl">Reflections<input type="range" data-l="refl" min="0" max="2" step="0.05"></label>'
    + '<label class="w">Field of view<input type="range" data-l="fov" min="15" max="90" step="1"></label>'
    + '<label class="w">Focus blur<input type="range" data-l="blur" min="0" max="1" step="0.01"></label>'
    + '<div class="w"><label class="chk"><input type="checkbox" class="v3fast">Faster 3D</label><p class="note">Lower resolution, no glow or depth blur. Saved pictures stay full quality.</p></div>'
    + '<div class="w v3pathw hidden"><label class="chk"><input type="checkbox" class="v3path">Ray-traced lighting</label><p class="note">When the camera stops, the view turns into real light, shadows and reflections. Uses a lot of graphics power.</p></div>'
    + '<div class="w v3test" style="grid-column:1/-1"><button class="btn" data-v3="test">Test this PC</button><p class="note v3testnote">Turns the car for about 10 seconds and measures how smoothly the 3D view runs, with and without Faster 3D.</p></div>'
    + '<div class="w v3blend" style="grid-column:1/-1"><button class="btn hidden" data-v3="blender2">Render in Blender</button><p class="note v3blendnote hidden"></p></div>'
    + '</div></div>'
    + '<div class="v3empty hidden"><p class="v3none">No 3D model yet.</p><button class="btn primary hidden" data-v3="dl"></button><p class="note v3dlnote hidden">Downloads once, then stays on this PC. Manage downloads in Settings.</p><button class="btn primary" data-v3="load">Load 3D model</button></div>'
    + '<div class="v3busy hidden"><div class="v3busyCard"><span>Loading the 3D car…</span><span class="v3busyTip hidden">First load on this PC: the 3D materials are being prepared, so this takes longer. After this, cars open much faster.</span><div class="v3busyBar"><i></i></div></div></div>'
    + '<div class="v3job hidden" role="status"><div class="v3jobTop"><span>Rendering in Blender</span><span class="v3jobTime"></span></div><div class="v3busyBar on"><i></i></div><span class="note v3jobText"></span></div>'
    + '<div class="modal hidden v3blendM" role="dialog" aria-modal="true" aria-label="Render in Blender"><div class="card" style="max-width:380px"><h1>Render in Blender</h1><p class="note">Makes a separate picture of this view. The 3D scene doesn’t change.</p><div class="f"><label class="w">Picture size<select class="v3bsize"><option value="1280">1280 px wide</option><option value="1920">1920 px wide</option><option value="2560">2560 px wide</option><option value="3840">3840 px wide</option></select></label><label class="w">Quality<select class="v3bq"><option value="64">Fast</option><option value="128">Balanced</option><option value="512">Best</option></select></label><label class="chk w"><input type="checkbox" class="v3bdn">Remove noise</label></div><div class="wzNav"><span style="flex:1"></span><button class="btn" data-v3="blendcancel">Cancel</button><button class="btn primary" data-v3="blendgo">Render</button></div></div></div>'
    + '<div class="v3slow hidden" role="status"><span class="v3slowText"></span><div class="v3slowBtns"><button class="btn" data-v3="slowno"></button><button class="btn primary" data-v3="slowyes">Use faster 3D</button></div></div>'
    + '<div class="v3menu hidden" role="dialog" aria-label="3D car"></div>'
    + '<style>.v3bar:not(.instage) [data-v3=night],.v3bar:not(.instage) [data-v3=light],.v3light:not(.instage){display:none!important}</style>';
  stage.appendChild(wrap);
  const gl = wrap.querySelector('.v3gl'), ov = wrap.querySelector('.v3ov'), ox = ov.getContext('2d');
  const empty = wrap.querySelector('.v3empty'), busy = wrap.querySelector('.v3busy'), menu = wrap.querySelector('.v3menu');
  const dlBtn = wrap.querySelector('[data-v3=dl]'), dlNote = wrap.querySelector('.v3dlnote'), ownBtn = empty.querySelector('[data-v3=load]');
  let dlKey = null;
  const mb = n => { const m = n / 1048576; return (m < 10 ? m.toFixed(1) : Math.round(m)) + ' MB'; };
  function offer(st, key) {
    const show = st && (st.state === 'available' || st.state === 'downloading') && !st.demo;
    dlKey = show ? key : null;
    dlBtn.classList.toggle('hidden', !show);
    dlNote.classList.toggle('hidden', !show);
    ownBtn.classList.toggle('primary', !show);
    if (!show) return;
    wrap.querySelector('.v3none').textContent = `The 3D model for ${what(key)} isn't downloaded yet.`;
    dlBtn.disabled = st.state === 'downloading';
    dlBtn.textContent = st.state === 'downloading' ? 'Downloading…' : `Download 3D model (${mb(st.size || 0)})`;
  }
  dlBtn.addEventListener('click', async () => {
    const key = dlKey;
    if (!key) return;
    dlBtn.disabled = true; dlBtn.textContent = 'Downloading…';
    const r = await A.modelGet(key);
    if (r && r.error) { A.toast(r.error); A.modelState(key).then(st => { if (dlKey === key) offer(st, key); }); return; }
    markReady(key);
    if (key === loadedKey) load();
  });

  const variantSel = wrap.querySelector('.v3variant');
  let models = [], modelsCar = null;
  const variantPref = car => 'livrea.variant:' + car;
  const variantsOf = car => models.filter(m => m.car === car && m.variant).sort((a, b) => a.variant.localeCompare(b.variant));
  function markReady(key) { const m = models.find(x => x.key === key); if (m) m.state = 'ready'; renderVariants(); }
  async function syncModels(car, force) {
    if (!force && modelsCar === car) return;
    const r = A.models ? await A.models() : null;
    models = (r && r.list) || [];
    modelsCar = models.length ? car : null;
  }
  function modelKey(car) {
    let pick = null;
    try { pick = localStorage.getItem(variantPref(car)); } catch (e) { }
    return pick && variantsOf(car).some(m => m.key === pick) ? pick : car;
  }
  function variantText(m) {
    if (m.state === 'ready') return m.variant;
    if (m.state === 'downloading') return `${m.variant} · Downloading${m.total > 0 ? ` ${Math.floor(100 * m.done / m.total)}%` : '…'}`;
    return `${m.variant} · Download (${mb(m.size || 0)})`;
  }
  function renderVariants() {
    const car = A.carKey(), list = variantsOf(car);
    variantSel.classList.toggle('hidden', !list.length);
    if (!list.length) { variantSel.innerHTML = ''; return; }
    const base = models.find(m => m.key === car);
    variantSel.innerHTML = `<option value="${esc(car)}">${esc((base && base.label) || 'Standard')}</option>` + list.map(m => `<option value="${esc(m.key)}">${esc(variantText(m))}</option>`).join('');
    variantSel.value = loadedKey && loadedKey.split('.')[0] === car ? loadedKey : modelKey(car);
  }
  variantSel.addEventListener('change', async () => {
    const car = A.carKey(), key = variantSel.value;
    try { localStorage.setItem(variantPref(car), key); } catch (e) { }
    load();
    const m = models.find(x => x.key === key);
    if (!m || m.state === 'ready' || m.state === 'downloading') return;
    m.state = 'downloading'; m.done = 0; m.total = m.size || 0; renderVariants();
    const r = await A.modelGet(key);
    if (r && r.error) { A.toast(r.error); m.state = 'available'; renderVariants(); return; }
    markReady(key);
    if (key === loadedKey) load();
  });

  const renderer = new T.WebGLRenderer({ canvas: gl, antialias: true, alpha: true });
  renderer.outputColorSpace = T.SRGBColorSpace;
  legacyShading();
  T.ShaderChunk.tonemapping_pars_fragment = T.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }',
    'vec3 CustomToneMapping( vec3 color ) { color *= toneMappingExposure; float m = max( max( color.r, color.g ), color.b ); if ( m <= 0.8 ) return color; return color * ( ( 0.8 + 0.2 * ( 1.0 - exp( -( m - 0.8 ) / 0.2 ) ) ) / m ); }')
    .replace('vec3 CineonToneMapping( vec3 color ) {',
      'float filmicCurve( float x ) { float t = ( clamp( log2( max( x, 1e-6 ) ), -11.0, 4.0 ) + 3.5 ) / 7.5; float y = ((((((-0.496356 * t + 0.606281) * t + 1.336041) * t - 1.193663) * t - 1.497628) * t + 0.767292) * t + 1.155027) * t + 0.333220; y = clamp( y, 0.0, 1.0 ); return y <= 0.04045 ? y / 12.92 : pow( ( y + 0.055 ) / 1.055, 2.4 ); }\n'
      + 'vec3 CineonToneMapping( vec3 color ) {\ncolor *= toneMappingExposure;\nreturn vec3( filmicCurve( color.r ), filmicCurve( color.g ), filmicCurve( color.b ) );\n');
  renderer.setClearColor(0x000000, 0);
  const scene = new T.Scene();
  const MAX_FOV = 90, WIDEST_FOV = 140, ROOM_ZOOM = 2.4;
  const baseFov = 35, camera = new T.PerspectiveCamera(baseFov, 1, 0.05, 200);
  const hemi = new T.HemisphereLight(0xffffff, 0x3a3634, 0.55);
  scene.add(hemi);
  const sun = new T.DirectionalLight(0xffffff, 1.1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  sun.shadow.radius = 2;
  scene.add(sun, sun.target);
  const fill = new T.DirectionalLight(0xffffff, 0.35);
  scene.add(fill, fill.target);
  const camLight = new T.PointLight(0xffffff, 0, 0, 1.5);
  scene.add(camLight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const ground = new T.Mesh(new T.PlaneGeometry(1, 1), new T.ShadowMaterial({ opacity: 0.35 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const BASE = { az: 35, el: 50, sun: 1, fill: 0.1, hemi: 0, refl: 1, exp: 1, disk: 1, sunCol: '#ffffff', skyCol: '#ffffff', groundCol: '#404040', env: ['#ffffff', '#ffffff', '#ffffff'], floorCol: '#2c2e33', mirror: 0.35, bg0: '#3a3d43', bg1: '#17181b', shadow: true };
  const SCENES = {
    studio: { ...BASE, name: 'Studio', kind: 'studio', v: 2, tone: 'true', refl: 0.15, az: 35, el: 50, sun: 1.1, fill: 0.15, hemi: 0.1, env: ['#9aa2ae', '#5a606b', '#5c5f66'], floorCol: '#2a2c31', mirror: 0.22, bg0: '#3b3e45', bg1: '#141518' },
  };
  let look = (() => {
    let o = null;
    try { o = JSON.parse(localStorage.getItem('liveryshop-scene') || 'null'); } catch (e) { }
    const base = SCENES.studio;
    const num = (k, lo, hi, d) => o && typeof o[k] === 'number' ? Math.max(lo, Math.min(hi, o[k])) : d;
    return { ...base, key: 'studio', refl: o && o.v === base.v && typeof o.refl === 'number' ? o.refl : base.refl, fov: num('fov', 15, 90, 35), blur: o && o.blurV === 2 ? num('blur', 0, 1, 0.25) : 0.25, blurV: 2 };
  })();

  const D2R = Math.PI / 180, f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer);
  function half(v) {
    f32[0] = v;
    const x = u32[0], s = (x >>> 16) & 0x8000, e = ((x >>> 23) & 0xff) - 112;
    if (e <= 0) return s;
    if (e >= 31) return s | 0x7bff;
    return s | (e << 10) | ((x & 0x7fffff) >>> 13);
  }
  function lin(hex) {
    const n = parseInt(String(hex).slice(1), 16) || 0;
    return [n >> 16, (n >> 8) & 255, n & 255].map(c => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); });
  }
  const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const frac = x => x - Math.floor(x);

  function shader(L) {
    const c0 = lin(L.env[0]), c1 = lin(L.env[1]), c2 = lin(L.env[2]), sc = lin(L.sunCol);
    const se = Math.sin(L.el * D2R), ce = Math.cos(L.el * D2R), disk = L.disk || 0;
    return (x, y, z, lonL, out) => {
      const cs = y * se + z * ce, lat = Math.asin(y) / D2R, lon = lonL / D2R;
      let r, g, b, k;
      const add = (col, w) => { r += col[0] * w; g += col[1] * w; b += col[2] * w; };
      if (L.kind === 'flat') { out[0] = out[1] = out[2] = 1; return; }
      if (L.kind === 'sky') {
        if (y >= 0) {
          const t = Math.pow(1 - y, 3);
          r = (c0[0] + (c1[0] - c0[0]) * t) * 1.4; g = (c0[1] + (c1[1] - c0[1]) * t) * 1.4; b = (c0[2] + (c1[2] - c0[2]) * t) * 1.4;
        } else {
          const t = Math.min(1, -y * 6);
          r = (c1[0] * 0.5 + (c2[0] - c1[0] * 0.5) * t) * 0.9; g = (c1[1] * 0.5 + (c2[1] - c1[1] * 0.5) * t) * 0.9; b = (c1[2] * 0.5 + (c2[2] - c1[2] * 0.5) * t) * 0.9;
        }
        if (disk > 0 && cs > 0) {
          if (cs > 0.99985) add(sc, 400 * disk);
          add(sc, disk * (Math.pow(cs, 600) * 6 + Math.pow(cs, 24) * 0.35 + Math.pow(cs, 4) * 0.06));
        }
      } else if (L.kind === 'showroom') {
        if (y >= 0) { const t = y; r = (c1[0] + (c0[0] - c1[0]) * t) * 0.7; g = (c1[1] + (c0[1] - c1[1]) * t) * 0.7; b = (c1[2] + (c0[2] - c1[2]) * t) * 0.7; }
        else { r = c2[0] * 0.6; g = c2[1] * 0.6; b = c2[2] * 0.6; }
        if (lat > 30) {
          const px = x / y * 1.6, pz = z / y * 1.6;
          if (frac(px) < 0.72 && frac(pz) < 0.72) add(sc, 2.4);
        }
        add(sc, 2.5 * sstep(Math.cos(26 * D2R), Math.cos(20 * D2R), cs));
      } else {
        if (y >= 0) { const t = y; r = (c1[0] + (c0[0] - c1[0]) * t) * 0.12; g = (c1[1] + (c0[1] - c1[1]) * t) * 0.12; b = (c1[2] + (c0[2] - c1[2]) * t) * 0.12; }
        else { const t = Math.min(1, -y * 3); r = c2[0] * (0.12 + 0.5 * t); g = c2[1] * (0.12 + 0.5 * t); b = c2[2] * (0.12 + 0.5 * t); }
        add(sc, 4 * sstep(Math.cos(24 * D2R), Math.cos(19 * D2R), cs));
        add(sc, 2.2 * sstep(62, 68, lat));
        k = sstep(5, 3.5, Math.abs(Math.abs(lon) - 105)) * sstep(2, 6, lat) * sstep(46, 40, lat);
        add(sc, 5 * k);
        k = sstep(4, 2.5, 180 - Math.abs(lon)) * sstep(6, 10, lat) * sstep(36, 30, lat);
        add(sc, 3 * k);
      }
      out[0] = r; out[1] = g; out[2] = b;
    };
  }

  function proceduralEnv(L) {
    const w = 1024, h = 512, data = new Uint16Array(w * h * 4), shade = shader(L), o = [0, 0, 0], a = L.az * D2R;
    const one = half(1);
    for (let j = 0; j < h; j++) {
      const lat = ((j + 0.5) / h - 0.5) * Math.PI, y = Math.sin(lat), cl = Math.cos(lat);
      for (let i = 0; i < w; i++) {
        const phi = ((i + 0.5) / w - 0.5) * 2 * Math.PI, wx = cl * Math.cos(phi), wz = cl * Math.sin(phi);
        const lonL = Math.atan2(wx, wz) - a, x = cl * Math.sin(lonL), z = cl * Math.cos(lonL);
        shade(x, y, z, Math.atan2(x, z), o);
        const p = (j * w + i) * 4;
        data[p] = half(o[0]); data[p + 1] = half(o[1]); data[p + 2] = half(o[2]); data[p + 3] = one;
      }
    }
    return { w, h, data };
  }


  const floorScene = new T.Scene();
  const mirrorRT = RT(1, 1);
  mirrorRT.texture.colorSpace = T.SRGBColorSpace;
  mirrorRT.texture.internalFormat = 'RGBA8';
  const floorUni = { mirror: { value: mirrorRT.texture }, res: { value: new T.Vector2(1, 1) }, col: { value: new T.Color() }, center: { value: new T.Vector2() }, span: { value: new T.Vector2(1, 1) }, size: { value: 1 }, amount: { value: 0 }, onSet: { value: 0 }, clip: { value: 0 }, gap: { value: new T.Vector2() }, rough: { value: 0 }, blurStep: { value: 0 } };
  const floor = new T.Mesh(new T.PlaneGeometry(1, 1), new T.ShaderMaterial({
    uniforms: floorUni, transparent: true, depthWrite: false,
    vertexShader: 'varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.0);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: 'uniform sampler2D mirror;uniform vec2 res;uniform vec3 col;uniform vec2 center;uniform vec2 span;uniform float size;uniform float amount;uniform float onSet;uniform float clip;uniform vec2 gap;uniform float rough;uniform float blurStep;varying vec3 vW;\n'
      + 'void main(){vec2 s=gl_FragCoord.xy/res;vec2 p=(1.5+rough*5.0)/res;'
      + 'vec4 m;if(blurStep>0.0){vec2 q=blurStep/res;vec4 a=vec4(0.0);float w=0.0;for(int bx=-3;bx<=3;bx++)for(int by=-3;by<=3;by++){float k=exp(-float(bx*bx+by*by)/4.5);a+=texture2D(mirror,s+vec2(float(bx),float(by))*q)*k;w+=k;}m=a/w;}'
      + 'else m=texture2D(mirror,s)*0.4+(texture2D(mirror,s+vec2(p.x,0.0))+texture2D(mirror,s-vec2(p.x,0.0))+texture2D(mirror,s+vec2(0.0,p.y))+texture2D(mirror,s-vec2(0.0,p.y)))*0.15;'
      + 'float d=length(vW.xz-center)/size;vec3 c=col*(1.0+0.35*(1.0-smoothstep(0.3,3.5,d)));c=mix(c,m.rgb,m.a*amount*(1.0-smoothstep(0.5,2.2,d)));'
      + 'if(clip>0.0&&length(vW.xz-center)>clip)discard;if(gap.y>0.0){float gr=length(vW.xz-center);if(gr>gap.x&&gr<gap.y)discard;}if(onSet>0.5){float A=m.a*amount*(1.0-smoothstep(0.5,2.2,d));gl_FragColor=vec4(m.rgb,A);}else gl_FragColor=vec4(c,1.0-smoothstep(1.4,6.5,d));}'
  }));
  floor.rotation.x = -Math.PI / 2;
  floor.frustumCulled = false;
  floorScene.add(floor);

  const quadCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  function bakeContact() {
    if (!model) return;
    const box = new T.Box3().setFromObject(model), size = box.getSize(new T.Vector3()), c = box.getCenter(new T.Vector3());
    const sx = size.x * 1.8 + radius * 0.4, sz = size.z * 1.8 + radius * 0.4;
    floorUni.center.value.set(c.x, c.z);
    floorUni.span.value.set(sx, sz);
  }
  let dof = look.blur;
  const glow = 0.25;
  let shooting = false;
  let fast3d = (() => { try { return localStorage.getItem('livrea-fast3d') === '1'; } catch (e) { return false; } })();
  let slowAsked = false, softwareChecked = false, lastFrameAt = 0;
  const frameGaps = [], SLOW_FRAME_MS = 1000 / 24;
  const perfInfo = { gpu: '', vendor: '', webgl: 0, maxTexture: 0, maxSamples: 0, screen: '', ratio: 1, view: '', fast: false, car: '', loadMs: 0, firstLoad: false, full: null, faster: null, test: null };
  let perfSentAt = 0, loadAt = 0, bench = null;
  const round1 = v => Math.round(v * 10) / 10;
  function perfSend(now) {
    if (!A.perf || (!now && performance.now() - perfSentAt < 30000)) return;
    perfSentAt = performance.now();
    perfInfo.screen = Math.round(screen.width * (devicePixelRatio || 1)) + 'x' + Math.round(screen.height * (devicePixelRatio || 1));
    perfInfo.ratio = devicePixelRatio || 1;
    perfInfo.view = Math.round(W * dpr) + 'x' + Math.round(H * dpr);
    perfInfo.fast = fast3d;
    A.perf(perfInfo);
  }
  function frameSummary(gaps) {
    const sorted = gaps.slice().sort((a, b) => a - b);
    return { frameMs: round1(sorted[sorted.length >> 1]), slowMs: round1(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))]), frames: sorted.length };
  }
  const film = 1;
  function lightsKey(kind) { return 'liveryshop-lights-' + kind; }
  function loadLights(kind, fallback) {
    try { const o = JSON.parse(localStorage.getItem(lightsKey(kind)) || 'null'); if (o) return { ...fallback, ...o, ...(o.v === 2 ? {} : { level: fallback.level, v: 2 }) }; } catch (e) { }
    return { ...fallback };
  }
  const LIGHT_DEFAULTS = { color: '#ffffff', level: 0.5, night: false, strips: 'all', v: 2 };
  let stageLights = loadLights('studio', LIGHT_DEFAULTS);
  function stageLevel() { return stageLights.level * (stageLights.night ? 0.3 : 1); }
  const NIGHT_TINT = new T.Color(0.8, 0.88, 1);
  function stageColor() { const c = new T.Color(stageLights.color); return stageLights.night ? c.multiply(NIGHT_TINT) : c; }
  function applyStageLights() {
    if (garageSet.setLights) garageSet.setLights({ color: '#' + stageColor().getHexString(), level: stageLevel(), night: !!stageLights.night, strips: stageLights.strips || 'all', finish: stageLights.finish || 'white', ceiling: stageLights.ceiling || 'plain' });
    applyLook();
    captureSoon();
  }
  let shadowsDirty = true;
  const setScene = new T.Scene();
  const setHemi = new T.HemisphereLight(0xffffff, 0x3a3634, 0.5), setSun = new T.DirectionalLight(0xffffff, 1), setFill = new T.DirectionalLight(0xffffff, 0.3);
  setSun.castShadow = true;
  setSun.shadow.mapSize.set(2048, 2048);
  setSun.shadow.bias = -0.0004;
  setSun.shadow.radius = 2;
  setScene.add(setHemi, setSun, setSun.target, setFill, setFill.target);
  const shadowProxy = new T.Group(), proxyMat = new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  shadowProxy.matrixAutoUpdate = false;
  function syncProxy() {
    shadowsDirty = true;
    while (shadowProxy.children.length) shadowProxy.remove(shadowProxy.children[0]);
    if (!model || !garageSet.group) { setScene.remove(shadowProxy); return; }
    model.updateMatrixWorld(true);
    model.traverse(o => {
      if (!o.isMesh || o.userData.glass) return;
      const m = new T.Mesh(o.geometry, proxyMat);
      m.matrixAutoUpdate = false;
      m.matrix.copy(o.matrixWorld);
      m.castShadow = true;
      m.frustumCulled = false;
      shadowProxy.add(m);
    });
    setScene.add(shadowProxy);
    captureSoon();
  }
  const garageSet = { kind: '', group: null, view: null, seq: 0, occ: null, boxes: [] };
  function setOccShown(o, k) {
    const m = o.material;
    if (m && m.userData.thin) m.userData.thin.value = k;
    else if (m) { if (!m.transparent) { m.transparent = true; m.needsUpdate = true; } m.opacity = k; }
    o.visible = k > 0.01;
  }
  function occShown(b) {
    const p = camera.position, q = cam.target;
    let t0 = 0, t1 = 1;
    for (const ax of ['x', 'z']) {
      const d = q[ax] - p[ax];
      if (Math.abs(d) < 1e-9) { if (p[ax] < b.min[ax] || p[ax] > b.max[ax]) return 1; continue; }
      let a = (b.min[ax] - p[ax]) / d, c = (b.max[ax] - p[ax]) / d;
      if (a > c) [a, c] = [c, a];
      t0 = Math.max(t0, a); t1 = Math.min(t1, c);
    }
    if (t0 > t1) return 1;
    const y = Math.max(p.y + (q.y - p.y) * t0, p.y + (q.y - p.y) * t1), lo = b.min.y - 0.4, hi = b.min.y + 0.05;
    const s = Math.max(0, Math.min(1, (y - lo) / (hi - lo)));
    return 1 - s * s * (3 - 2 * s);
  }
  let occCur = [], occTarget = [], occT = 0, occQ = false;
  function applyOcc() { (garageSet.occ || []).forEach((o, i) => setOccShown(o, occCur[i] ?? 1)); }
  function occSettled() { return occTarget.every((v, i) => (occCur[i] ?? 1) === v); }
  function occTick(t) {
    occQ = false;
    const dt = Math.min(0.05, occT ? (t - occT) / 1000 : 0.016), k = 1 - Math.pow(0.0005, dt);
    occT = t;
    occTarget.forEach((v, i) => { let c = occCur[i] ?? 1; c += (v - c) * k; occCur[i] = Math.abs(v - c) < 0.01 ? v : c; });
    applyOcc();
    camRender();
    if (!occSettled()) { occQ = true; requestAnimationFrame(occTick); } else occT = 0;
  }
  function clearView() {
    if (!garageSet.occ) return;
    occTarget = garageSet.boxes.map(occShown);
    garageSet.occ.forEach((o, i) => { const j = garageSet.occ.indexOf(o.userData.fadeWith); if (j >= 0) occTarget[i] = occTarget[j]; });
    occCur.length = occTarget.length;
    applyOcc();
    if (!occSettled() && !occQ) { occQ = true; requestAnimationFrame(occTick); }
  }
  let sets = null, setsP = null;
  function needSets() {
    if (sets) return Promise.resolve(sets);
    return setsP || (setsP = new Promise((ok, no) => {
      if (window.LiverySets) { ok(); return; }
      const add = (src, next) => { const s = document.createElement('script'); s.src = src; s.onload = next; s.onerror = no; document.head.appendChild(s); };
      add('sets.js', ok);
    }).then(() => (sets = window.LiverySets(T, renderer, () => { render(); captureSoon(); }))).finally(() => { setsP = null; }));
  }
  const ROOM_KEY = 'showroom';
  const setChoice = 'showroom';
  let roomState = null, roomBuf = null, roomP = null;
  const roomReady = () => !!roomState && roomState.state === 'ready';
  function activeSet() { return roomReady() ? setChoice : ''; }
  async function roomData() {
    if (roomBuf) return roomBuf;
    if (!roomP) roomP = (async () => { try { const r = await fetch(roomState.url, { cache: 'no-store' }); if (r.ok) roomBuf = await r.arrayBuffer(); } catch (e) { } roomP = null; return roomBuf; })();
    return roomP;
  }
  function doorLight() {
    const a = look.az * Math.PI / 180, e = look.el * Math.PI / 180;
    return Math.max(0, Math.min(1, Math.cos(e) * Math.sin(a) * 1.6)) * Math.max(0, Math.min(1, (65 - look.el) / 40));
  }
  function syncSetLights() {
    setHemi.intensity = hemi.intensity; setHemi.color.copy(hemi.color); setHemi.groundColor.copy(hemi.groundColor);
    setSun.intensity = sun.intensity; setSun.color.copy(sun.color);
    setFill.intensity = fill.intensity; setFill.color.copy(fill.color);
  }
  function floorY() { return ground.position.y + (garageSet.group ? garageSet.sink || 0 : 0); }
  function placeSet() {
    shadowsDirty = true;
    const sd = new T.Vector3().subVectors(sun.position, sun.target.position).normalize();
    setSun.target.position.copy(sun.target.position);
    setSun.position.copy(sun.target.position).addScaledVector(sd, 40);
    setFill.position.copy(fill.position); setFill.target.position.copy(fill.target.position);
    const sc = setSun.shadow.camera, r = garageSet.group ? 14 : radius * 4;
    sc.left = sc.bottom = -r; sc.right = sc.top = r; sc.near = 1; sc.far = 90;
    sc.updateProjectionMatrix();
    setSun.shadow.normalBias = sun.shadow.normalBias;
    if (garageSet.group) {
      garageSet.group.position.set(floorUni.center.value.x, floorY() - (garageSet.lift || 0), floorUni.center.value.y);
      floorUni.clip.value = garageSet.lift ? garageSet.top : 0;
      if (garageSet.gap) floorUni.gap.value.set(garageSet.gap[0], garageSet.gap[1]); else floorUni.gap.value.set(0, 0);
      garageSet.group.updateMatrixWorld(true);
      if (garageSet.carLights) { garageSet.carLights.position.copy(garageSet.group.position); garageSet.carLights.updateMatrixWorld(true); }
      garageSet.boxes = (garageSet.occ || []).map(o => new T.Box3().setFromObject(o));
      const l = garageSet.light || { x: 0, y: 4.6, z: 0 };
      overhead.position.set(garageSet.group.position.x + l.x, garageSet.group.position.y + l.y, garageSet.group.position.z + l.z);
      overhead.target.position.copy(carCenter);
      overhead.shadow.normalBias = radius * 0.005;
    }
    const groundSize = garageSet.group && garageSet.lift ? garageSet.top * 1.4 : radius * 8;
    ground.scale.set(groundSize, groundSize, 1);
    overhead.visible = !!garageSet.group && !!garageSet.light;
  }
  const overhead = new T.SpotLight(0xffffff, 0.5, 0, Math.PI / 2.5, 0.9);
  overhead.castShadow = true;
  overhead.shadow.mapSize.set(2048, 2048);
  overhead.shadow.bias = -0.0004;
  overhead.shadow.radius = 2;
  overhead.shadow.camera.near = 0.5;
  overhead.shadow.camera.far = 12;
  overhead.visible = false;
  scene.add(overhead, overhead.target);
  let lightsChunk = null;
  function spotDirect(on) {
    const c = T.ShaderChunk.lights_fragment_begin;
    if (on) { if (lightsChunk) T.ShaderChunk.lights_fragment_begin = lightsChunk; lightsChunk = null; return; }
    if (lightsChunk) return;
    const a = c.indexOf('#if ( NUM_SPOT_LIGHTS > 0 ) && defined( RE_Direct )'), b = a < 0 ? -1 : c.indexOf('#endif', c.indexOf('#pragma unroll_loop_end', a));
    if (a < 0 || b < 0) return;
    lightsChunk = c;
    T.ShaderChunk.lights_fragment_begin = c.slice(0, a) + c.slice(b + 6);
  }
  function syncSet() {
    const want = setChoice && model && radius > 1.2 ? activeSet() : '';
    if (want === garageSet.kind) return;
    garageSet.kind = want;
    const seq = ++garageSet.seq;
    if (garageSet.group) {
      setScene.remove(garageSet.group);
      spotDirect(true);
      if (garageSet.carLights) scene.remove(garageSet.carLights);
      setMirrors(null);
      garageSet.backdrop = null; garageSet.carLights = null; garageSet.beams = false; garageSet.reflectors = null; garageSet.cutouts = null; setScene.fog = null;
      garageSet.group = null; garageSet.glowing = false; garageSet.view = null; garageSet.lift = 0; garageSet.top = 0;
      floorUni.clip.value = 0; floorUni.rough.value = 0; garageSet.floorBlur = 0; floorUni.gap.value.set(0, 0); garageSet.gap = null; garageSet.occ = null; garageSet.boxes = []; garageSet.room = null; garageSet.light = null; garageSet.panels = null; garageSet.filmic = false; garageSet.emitters = null; garageSet.blender = null; garageSet.pathLights = null; garageSet.pathCells = null; panelVisKey = '';
      floorUni.onSet.value = 0;
      overhead.visible = false;
      scene.environment = pmTarget ? pmTarget.texture : null;
      placeFloor();
      syncProxy();
      applyLook();
    }
    if (!want) return;
    garageSet.failed = false;
    needSets().then(s => want === 'showroom' ? roomData().then(buf => s.build(want, buf)) : s.build(want)).then(r => {
      if (seq !== garageSet.seq || !r) return;
      garageSet.group = r.group; garageSet.view = r.view; garageSet.occ = r.occluders || null; garageSet.room = r.room || null; garageSet.floor = r.floor || null; garageSet.light = r.light || null; garageSet.reflect = r.reflect; garageSet.sealed = !!r.sealed; garageSet.lift = r.lift || 0; garageSet.setLights = r.setLights || null; garageSet.top = r.top || 0; garageSet.gap = r.gap || null; garageSet.panels = r.panels && r.panels.length ? r.panels : null; garageSet.filmic = !!r.filmic; garageSet.emitters = r.emitters || null; garageSet.blender = r.blender || null; garageSet.pathLights = r.pathLights || null; garageSet.pathCells = r.pathCells || null;
      spotDirect(false);
      setScene.add(r.group);
      garageSet.glowing = markGlow(r.group);
      garageSet.cutouts = [];
      r.group.traverse(o => { if (o.userData.cutout) garageSet.cutouts.push(o); });
      garageSet.backdrop = r.backdrop || null;
      garageSet.carLights = r.carLights || null; garageSet.beams = !!r.beams; setScene.fog = r.fog || null;
      if (r.carLights) scene.add(r.carLights);
      garageSet.reflectors = r.reflectors || null;
      garageSet.mirrorGlow = r.mirrorGlow || null;
      garageSet.bounds = r.bounds || null;
      setMirrors((r.mirrors || []).concat(r.mirrorCeil ? [{ mat: r.mirrorCeil.mat, mesh: r.mirrorCeil.mesh, normal: [0, -1, 0], point: [0, r.mirrorCeil.y, 0], blur: r.mirrorCeil.blur || 0, edge: r.mirrorCeil.edge }] : []));
      if (r.mirrorFloor) floorOccPatch(r.mirrorFloor);
      if (r.floorVis) floorVisPatch(r.floorVis);
      if (r.bounds) for (const m of r.reflectors || []) pxPatch(m);
      garageSet.sink = r.sink || 0;
      floorUni.rough.value = r.floorRough || 0;
      garageSet.floorBlur = r.floorBlur || 0;
      garageSet.bloom = r.bloom || null;
      garageSet.exposure = r.exposure || null;
      stageLights = loadLights(want, LIGHT_DEFAULTS);
      garageSet.strips = r.strips || null;
      garageSet.finishes = r.finishes || null;
      garageSet.ceilings = r.ceilings || null;
      roomOptions();
      stageUI();
      floorUni.onSet.value = 1;
      placeSet();
      syncProxy();
      placeFloor();
      cam.yaw = r.view.yaw; cam.pitch = r.view.pitch;
      if (homeDist < roomHome()) cam.dist = homeDist = roomHome();
      place();
      applyStageLights();
      warmShaders();
    }).catch(() => { garageSet.failed = true; busyDone(); A.toast('That set could not be loaded.'); render(); });
  }

  const cubeRT = legacyTarget(new T.WebGLCubeRenderTarget(1024, { type: T.HalfFloatType }));
  const cubeCam = new T.CubeCamera(0.05, 500, cubeRT);
  const eqRT = RT(2048, 1024, { type: T.HalfFloatType });
  const eqScene = new T.Scene();
  const eqQuad = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
    uniforms: { cube: { value: cubeRT.texture } }, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vU;void main(){vU=uv;gl_Position=vec4(position.xy,0.0,1.0);}',
    fragmentShader: 'uniform samplerCube cube;varying vec2 vU;void main(){float phi=(vU.x-0.5)*6.2831853;float th=(vU.y-0.5)*3.1415927;vec3 d=vec3(cos(th)*cos(phi),sin(th),cos(th)*sin(phi));vec3 c=min(textureCube(cube,d).rgb,vec3(0.97));gl_FragColor=vec4(c/(1.0-c)*0.6,1.0);}'
  }));
  eqQuad.frustumCulled = false;
  eqScene.add(eqQuad);
  let capT = 0, capFirst = 0;
  const envMix = { from: null, to: null, shown: null, cube: null, pm: null, t: 1, at: 0, q: false };
  const ENV_FADE = 0.45;
  const envMixMat = new T.ShaderMaterial({
    uniforms: { a: { value: null }, b: { value: null }, k: { value: 0 } }, depthTest: false, depthWrite: false, blending: T.NoBlending,
    vertexShader: 'varying vec2 vU;void main(){vU=uv;gl_Position=vec4(position.xy,0.0,1.0);}',
    fragmentShader: 'uniform sampler2D a;uniform sampler2D b;uniform float k;varying vec2 vU;void main(){gl_FragColor=mix(texture2D(a,vU),texture2D(b,vU),k);}'
  });
  function envTarget() { return RT(eqRT.width, eqRT.height, { type: T.HalfFloatType, depthBuffer: false }); }
  function envBlend(a, b, k, out) {
    const keep = renderer.getRenderTarget();
    envMixMat.uniforms.a.value = a.texture; envMixMat.uniforms.b.value = b.texture; envMixMat.uniforms.k.value = k;
    quadPass(envMixMat, out);
    renderer.setRenderTarget(keep);
  }
  function envPublish() {
    const keep = renderer.getRenderTarget();
    envMix.pm = envMix.pm || new T.PMREMGenerator(renderer);
    envMix.cube = envMix.pm.fromEquirectangular(envMix.shown.texture, envMix.cube);
    renderer.setRenderTarget(keep);
    return envMix.cube.texture;
  }
  function envFadeTick(t) {
    envMix.q = false;
    if (!envMix.to || !envMix.from) return;
    const dt = envMix.at ? (t - envMix.at) / 1000 : 0;
    envMix.at = t;
    envMix.t = Math.min(1, envMix.t + dt / ENV_FADE);
    const k = envMix.t * envMix.t * (3 - 2 * envMix.t);
    envBlend(envMix.from, envMix.to, k, envMix.shown);
    envPublish();
    camRender();
    if (envMix.t < 1) { envMix.q = true; requestAnimationFrame(envFadeTick); }
  }
  function showSetEnv(eq, fade) {
    if (!envMix.shown) { envMix.from = envTarget(); envMix.to = envTarget(); envMix.shown = envTarget(); fade = false; }
    if (fade) envBlend(envMix.shown, envMix.shown, 0, envMix.from);
    envBlend(eq, eq, 1, envMix.to);
    if (fade) {
      envMix.t = 0; envMix.at = 0;
      if (!envMix.q) { envMix.q = true; requestAnimationFrame(envFadeTick); }
    } else {
      envMix.t = 1;
      envBlend(envMix.to, envMix.to, 1, envMix.shown);
    }
    return envPublish();
  }
  const pxU = { pxC: { value: new T.Vector3() }, pxR: { value: 1 }, pxH: { value: 1 }, pxP: { value: new T.Vector3() } };
  function pxPatch(m) {
    if (!m || m.userData.px) return;
    m.userData.px = true;
    const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey;
    m.onBeforeCompile = (sh, r) => {
      if (prev) prev.call(m, sh, r);
      Object.assign(sh.uniforms, pxU);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPxW;').replace('#include <fog_vertex>', '#include <fog_vertex>\nvPxW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPxW;uniform vec3 pxC;uniform float pxR;uniform float pxH;uniform vec3 pxP;\n'
        + 'vec3 pxDir(vec3 d){vec3 o=vPxW-pxC;float a=dot(d.xz,d.xz),b=dot(o.xz,d.xz),c=dot(o.xz,o.xz)-pxR*pxR;float t=a>1e-6?(-b+sqrt(max(0.0,b*b-a*c)))/a:1e4;'
        + 'if(d.y>1e-4)t=min(t,(pxH-o.y)/d.y);else if(d.y<-1e-4)t=min(t,(-o.y)/d.y);t=max(t,0.0);return normalize(vPxW+d*t-pxP);}')
        .replace('envmap_physical_pars_fragment>', 'envmap_physical_pars_fragment>');
      sh.fragmentShader = sh.fragmentShader.replace('#include <envmap_physical_pars_fragment>', T.ShaderChunk.envmap_physical_pars_fragment.replace('reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );', 'reflectVec = pxDir( transformDirectionByInverseViewMatrix( reflectVec, viewMatrix ) );'));
    };
    m.customProgramCacheKey = () => (prevKey ? prevKey.call(m) : '') + 'px';
    m.needsUpdate = true;
  }
  function captureSoon() {
    const now = performance.now();
    if (!capT) capFirst = now;
    clearTimeout(capT);
    capT = setTimeout(() => { capT = 0; captureEnv(true); }, Math.max(0, Math.min(200, capFirst + 450 - now)));
  }
  function captureEnv(fade) {
    if (!garageSet.group || !model) return;
    if (warming || warmedFor !== model) { captureSoon(); return; }
    clearTimeout(capT); capT = 0;
    for (const o of garageSet.occ || []) setOccShown(o, 1);
    cubeCam.position.set(floorUni.center.value.x, ground.position.y + radius * 0.35, floorUni.center.value.y);
    if (garageSet.bounds) {
      pxU.pxC.value.copy(garageSet.group.position);
      pxU.pxR.value = garageSet.bounds.r;
      pxU.pxH.value = garageSet.bounds.h;
      pxU.pxP.value.copy(cubeCam.position);
    }
    const keepAuto = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    occUni.value = 0;
    const reflectors = garageSet.reflectors || [];
    let r = null;
    for (let bounce = 0; bounce < 2; bounce++) {
      for (const m of reflectors) {
        const k = bounce ? m.userData.envK || 1 : 0;
        if (m.envMapIntensity !== k || (bounce && m.envMap !== r.texture)) { m.envMap = bounce ? r.texture : m.envMap; m.envMapIntensity = k; m.needsUpdate = true; }
      }
      renderer.shadowMap.needsUpdate = true;
      mirrorOff.value = 1;
      if (garageSet.backdrop) garageSet.backdrop.visible = false;
      cubeCam.update(renderer, setScene);
      if (garageSet.backdrop) garageSet.backdrop.visible = true;
      mirrorOff.value = 0;
      renderer.setRenderTarget(eqRT);
      renderer.render(eqScene, quadCam);
      renderer.setRenderTarget(null);
      const pm = new T.PMREMGenerator(renderer), next = pm.fromEquirectangular(eqRT.texture);
      pm.dispose();
      if (r) r.dispose();
      r = next;
    }
    renderer.shadowMap.autoUpdate = keepAuto;
    if (r) r.dispose();
    const env = showSetEnv(eqRT, !!fade && envReady);
    scene.environment = env;
    for (const m of reflectors) { if (m.envMap !== env) m.needsUpdate = true; m.envMap = env; m.envMapIntensity = m.userData.envK || 1; }
    envReady = true;
    clearView();
    bakeOcclusion();
    render();
  }
  const OCC_N = 128, OCC_COLS = 16, OCC_TILE = 256, OCC_W = 2048, OCC_PIX = 32;
  const occUni = { value: 0 }, occDU = { oc: { value: new T.Vector3() }, orad: { value: 1 }, od: { value: new T.Vector3() } };
  const occGLSL = 'vec3 occDir(float i){float y=1.0-(i+0.5)/' + OCC_N + '.0*2.0;float r=sqrt(max(0.0,1.0-y*y));float a=i*2.399963229728653;return vec3(cos(a)*r,y,sin(a)*r);}\n'
    + 'vec3 occRight(vec3 d){vec3 u=abs(d.y)<0.99?vec3(0.0,1.0,0.0):vec3(1.0,0.0,0.0);return normalize(cross(u,d));}\n';
  const occDepthVS = 'uniform vec3 oc;uniform float orad;uniform vec3 od;varying vec2 vU;\n' + occGLSL
    + 'void main(){vU=uv;vec3 p=(modelMatrix*vec4(position,1.0)).xyz-oc;vec3 r=occRight(od),u=cross(od,r);gl_Position=vec4(dot(p,r)/orad,dot(p,u)/orad,-dot(p,od)/orad,1.0);}';
  const occDepthMat = new T.ShaderMaterial({ uniforms: occDU, side: T.DoubleSide, vertexShader: occDepthVS, fragmentShader: '#include <packing>\nvarying vec2 vU;void main(){gl_FragColor=packDepthToRGBA(gl_FragCoord.z);}' });
  const occLumRT = RT(OCC_N, 1, { type: T.HalfFloatType, minFilter: T.NearestFilter, magFilter: T.NearestFilter, depthBuffer: false });
  const occLumScene = new T.Scene();
  const occLumQuad = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
    uniforms: { eq: { value: eqRT.texture } }, depthTest: false, depthWrite: false,
    vertexShader: 'void main(){gl_Position=vec4(position.xy,0.0,1.0);}',
    fragmentShader: 'uniform sampler2D eq;\n' + occGLSL
      + 'vec3 eqAt(vec3 d){d=normalize(d);return texture2D(eq,vec2(atan(d.z,d.x)/6.2831853+0.5,asin(clamp(d.y,-1.0,1.0))/3.1415927+0.5)).rgb;}\n'
      + 'void main(){float i=floor(gl_FragCoord.x);vec3 d=occDir(i);vec3 r=occRight(d),u=cross(d,r);vec3 s=eqAt(d);'
      + 'for(int k=1;k<48;k++){float f=sqrt(float(k)/48.0)*0.32;float a=float(k)*2.39996;s+=eqAt(d+(r*cos(a)+u*sin(a))*f);}'
      + 'gl_FragColor=vec4(vec3(dot(s/48.0,vec3(0.2126,0.7152,0.0722))),1.0);}'
  }));
  occLumQuad.frustumCulled = false;
  occLumScene.add(occLumQuad);
  const occVisGLSL = 'uniform sampler2D atl;uniform sampler2D lum;uniform vec3 oc;uniform float orad;uniform float fy;uniform float fspan;\n' + occGLSL
    + 'float occVis(vec3 p,float i,vec3 d){vec3 r=occRight(d),u=cross(d,r);vec3 q=p-oc;vec2 xy=vec2(dot(q,r),dot(q,u))/orad*0.5+0.5;if(xy.x<0.0||xy.y<0.0||xy.x>1.0||xy.y>1.0)return 1.0;float t=0.5-0.5*dot(q,d)/orad;'
    + 'vec2 uv=vec2((mod(i,' + OCC_COLS + '.0)+xy.x)/' + OCC_COLS + '.0,(floor(i/' + OCC_COLS + '.0)+xy.y)/' + (OCC_N / OCC_COLS) + '.0);return unpackRGBAToDepth(texture2D(atl,uv))<t-0.003?0.0:1.0;}\n'
    + 'float occL(float i){return texture2D(lum,vec2((i+0.5)/' + OCC_N + '.0,0.5)).r;}\n';
  const OCC_FLOOR = 1024;
  const occFloorRT = RT(OCC_FLOOR, OCC_FLOOR, { depthBuffer: false });
  const occFloorTmp = RT(OCC_FLOOR, OCC_FLOOR, { depthBuffer: false });
  const PANEL_NX = 12, PANEL_NZ = 8, PANEL_MASK = 1024, PANEL_SHARE = 0.5;
  const panelVisRT = RT(OCC_FLOOR, OCC_FLOOR, { depthBuffer: false });
  const panelAccRT = RT(OCC_FLOOR, OCC_FLOOR, { depthBuffer: false, type: T.HalfFloatType });
  const panelMaskRT = RT(PANEL_MASK, PANEL_MASK);
  const panelCam = new T.PerspectiveCamera(60, 1, 0.05, 50);
  const panelUni = { oc: occDU.oc, sw: { value: 1 }, fy: { value: 0 }, fspan: { value: 1 }, lp: { value: new T.Vector3() }, vp: { value: new T.Matrix4() }, mask: { value: panelMaskRT.texture } };
  const panelAccMat = new T.ShaderMaterial({
    uniforms: panelUni, depthTest: false, depthWrite: false, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor,
    vertexShader: 'varying vec2 vU;void main(){vU=uv;gl_Position=vec4(position.xy,0.0,1.0);}',
    fragmentShader: 'uniform vec3 oc,lp;uniform float sw,fy,fspan;uniform mat4 vp;uniform sampler2D mask;varying vec2 vU;'
      + 'void main(){vec3 q=vec3(oc.x+(vU.x-0.5)*fspan,fy,oc.z+(vU.y-0.5)*fspan);vec3 L=lp-q;float d2=dot(L,L);float c=max(L.y,0.0)/sqrt(d2);float w=c*c/d2;'
      + 'vec4 h=vp*vec4(q,1.0);float vis=1.0;if(h.w>0.0){vec2 n=h.xy/h.w;if(abs(n.x)<1.0&&abs(n.y)<1.0)vis=1.0-smoothstep(0.2,0.8,texture2D(mask,n*0.5+0.5).r);}'
      + 'gl_FragColor=vec4(w*vis,w,0.0,1.0)*sw;}'
  });
  const panelResolveMat = new T.ShaderMaterial({
    uniforms: { acc: { value: panelAccRT.texture } }, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vU;void main(){vU=uv;gl_Position=vec4(position.xy,0.0,1.0);}',
    fragmentShader: 'uniform sampler2D acc;varying vec2 vU;void main(){vec4 a=texture2D(acc,vU);gl_FragColor=vec4(vec3(a.g>1e-8?a.r/a.g:1.0),1.0);}'
  });
  const panelMaskMat = new T.MeshBasicMaterial({ color: 0xffffff, side: T.DoubleSide, toneMapped: false });
  let panelVisKey = '';
  function panelMaskCut(m) {
    return m.userData.panelCut || (m.userData.panelCut = new T.ShaderMaterial({
      uniforms: { map: { value: m.userData.orig.map } }, side: T.DoubleSide,
      vertexShader: 'varying vec2 vU;void main(){vU=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
      fragmentShader: m.userData.glass
        ? 'uniform sampler2D map;varying vec2 vU;void main(){if(texture2D(map,vU).a<0.1)discard;gl_FragColor=vec4(1.0);}'
        : 'uniform sampler2D map;varying vec2 vU;void main(){if(texture2D(map,vU).a<0.5)discard;gl_FragColor=vec4(1.0);}'
    }));
  }
  function bakePanelVis(solid) {
    const ps = garageSet.panels, g = garageSet.group;
    if (!ps || !g) return;
    const key = [model.uuid, g.position.x, g.position.y, g.position.z, occFloorMat.uniforms.fspan.value, floorY()].join('|');
    if (key === panelVisKey) return;
    panelUni.fy.value = floorY();
    panelUni.fspan.value = occFloorMat.uniforms.fspan.value;
    const keepSet = new Set(solid), hidden = [];
    scene.traverse(o => { if ((o.isMesh || o.isPoints || o.isLine || o.isSprite) && o.visible && !keepSet.has(o)) { o.visible = false; hidden.push(o); } });
    const keep = solid.map(m => [m, m.material, m.frustumCulled]);
    for (const m of solid) { m.frustumCulled = false; m.material = m.userData.depthMat && m.userData.orig && m.userData.orig.map ? panelMaskCut(m) : panelMaskMat; }
    renderer.setRenderTarget(panelAccRT);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const lp = new T.Vector3();
    for (const p of ps) {
      const c = new T.Vector3().fromArray(p.c).add(g.position), u = new T.Vector3().fromArray(p.u), v = new T.Vector3().fromArray(p.v);
      const nu = u.length() >= v.length() ? PANEL_NX : PANEL_NZ, nv = nu === PANEL_NX ? PANEL_NZ : PANEL_NX;
      panelUni.sw.value = (p.k || 1) / (nu * nv);
      for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
        const a = ((i + rnd()) / nu) * 2 - 1, b = ((j + rnd()) / nv) * 2 - 1;
        lp.copy(c).addScaledVector(u, a).addScaledVector(v, b);
        const dist = lp.distanceTo(occDU.oc.value);
        panelCam.position.copy(lp);
        panelCam.up.set(0, 0, 1);
        panelCam.lookAt(occDU.oc.value);
        panelCam.fov = Math.min(170, 2 * Math.asin(Math.min(0.999, occDU.orad.value / Math.max(dist, 1e-3))) * 180 / Math.PI * 1.05);
        panelCam.near = Math.max(0.01, dist - occDU.orad.value * 1.1);
        panelCam.far = dist + occDU.orad.value * 1.1;
        panelCam.updateProjectionMatrix();
        panelCam.updateMatrixWorld();
        renderer.setRenderTarget(panelMaskRT);
        renderer.setClearColor(0x000000, 1);
        renderer.clear();
        renderer.render(scene, panelCam);
        panelUni.lp.value.copy(lp);
        panelUni.vp.value.multiplyMatrices(panelCam.projectionMatrix, panelCam.matrixWorldInverse);
        renderer.autoClear = false;
        quadPass(panelAccMat, panelAccRT);
        renderer.autoClear = true;
      }
    }
    for (const [m, mat, fc] of keep) { m.material = mat; m.frustumCulled = fc; }
    for (const o of hidden) o.visible = true;
    quadPass(panelResolveMat, panelVisRT);
    for (let i = 0; i < 2; i++) {
      bloomBlurMat.uniforms.src.value = panelVisRT.texture; bloomBlurMat.uniforms.dir.value.set(1.5 / OCC_FLOOR, 0);
      quadPass(bloomBlurMat, occFloorTmp);
      bloomBlurMat.uniforms.src.value = occFloorTmp.texture; bloomBlurMat.uniforms.dir.value.set(0, 1.5 / OCC_FLOOR);
      quadPass(bloomBlurMat, panelVisRT);
    }
    panelVisKey = key;
  }
  const occFloorScene = new T.Scene();
  const occFloorMat = new T.ShaderMaterial({
    uniforms: { oc: occDU.oc, orad: occDU.orad, atl: { value: null }, lum: { value: occLumRT.texture }, fy: { value: 0 }, fspan: { value: 1 } }, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vU;void main(){vU=uv;gl_Position=vec4(position.xy,0.0,1.0);}',
    fragmentShader: '#include <packing>\nvarying vec2 vU;\n' + occVisGLSL
      + 'void main(){vec3 q=vec3(oc.x+(vU.x-0.5)*fspan,fy+0.02,oc.z+(vU.y-0.5)*fspan);float a=0.0,w=0.0;'
      + 'for(int k=0;k<' + OCC_N + ';k++){float i=float(k);vec3 d=occDir(i);if(d.y>0.0){float L=occL(i)*d.y;w+=L;a+=L*occVis(q,i,d);}}'
      + 'gl_FragColor=vec4(vec3(w>1e-6?a/w:1.0),1.0);}'
  });
  const occFloorQuad = new T.Mesh(new T.PlaneGeometry(2, 2), occFloorMat);
  occFloorQuad.frustumCulled = false;
  occFloorScene.add(occFloorQuad);
  const occGatherVS = '#include <packing>\nuniform float base;uniform vec2 osz;attribute float vid;varying vec2 vO;\n' + occVisGLSL
    + 'void main(){vec3 p=(modelMatrix*vec4(position,1.0)).xyz;vec3 n=normalize(mat3(modelMatrix)*normal);float a=0.0,wa=0.0,b=0.0,wb=0.0;'
    + 'for(int k=0;k<' + OCC_N + ';k++){float i=float(k);vec3 d=occDir(i);float c=dot(n,d);float L=occL(i);'
    + 'if(c>0.0){vec3 s=p+n*0.03;wa+=c*L;a+=c*L*occVis(s,i,d)*step(fy,s.y);}else{vec3 s=p-n*0.03;wb-=c*L;b-=c*L*occVis(s,i,d)*step(fy,s.y);}}'
    + 'vO=vec2(wa>1e-6?a/wa:1.0,wb>1e-6?b/wb:1.0);float id=vid+base;'
    + 'gl_Position=vec4((mod(id,osz.x)+0.5)/osz.x*2.0-1.0,(floor(id/osz.x)+0.5)/osz.y*2.0-1.0,0.0,1.0);gl_PointSize=1.0;}';
  let occAtlas = null, occDepthFor = null, occModel = null;
  const occPixU = { occFlr: { value: occFloorRT.texture }, occPvm: { value: panelVisRT.texture }, occLum: { value: occLumRT.texture }, occOc: occDU.oc, occFy: occFloorMat.uniforms.fy, occSpan: occFloorMat.uniforms.fspan, occPf: { value: 0 } };
  const occPixGLSL = 'varying vec3 vOccW;uniform sampler2D occFlr, occPvm, occLum;uniform vec3 occOc;uniform float occFy, occSpan, occPf;\n'
    + 'vec3 occDirP(float i){float y=1.0-(i+0.5)/' + OCC_N + '.0*2.0;float r=sqrt(max(0.0,1.0-y*y));float a=i*2.399963229728653;return vec3(cos(a)*r,y,sin(a)*r);}\n'
    + 'float occFloorAt(vec2 xz){vec2 uv=(xz-occOc.xz)/occSpan+0.5;if(uv.x<=0.0||uv.y<=0.0||uv.x>=1.0||uv.y>=1.0)return 1.0;return mix(texture2D(occFlr,uv).r,texture2D(occPvm,uv).r,occPf);}\n'
    + 'float occUnder(vec3 p,vec3 g){return mix(1.0,occFloorAt(p.xz),smoothstep(0.3,0.7,-g.y));}\n'
    + 'float occFloorHit(vec3 p,vec3 d){if(d.y>-0.01)return 1.0;return occFloorAt(p.xz+d.xz*(occFy-p.y)/d.y);}\n'
    + 'float occFloorPix(vec3 p,vec3 n,vec3 g){if(p.y<occFy)return 0.0;float a=0.0,w=0.0;'
    + 'for(int k=0;k<' + OCC_PIX + ';k++){float i=float(k)*' + (OCC_N / OCC_PIX).toFixed(1) + '+1.0;vec3 d=occDirP(i);float c=dot(n,d);if(c<=0.0)continue;'
    + 'float L=c*texture2D(occLum,vec2((i+0.5)/' + OCC_N + '.0,0.5)).r;w+=L;'
    + 'a+=L*clamp(1.0+4.0*dot(d,g),0.0,1.0)*occFloorHit(p,d);}return (w>1e-6?a/w:1.0)*occUnder(p,g);}\n'
    + 'float occFloorRay(vec3 p,vec3 d,vec3 g){if(p.y<occFy)return 0.0;return clamp(1.0+4.0*dot(d,g),0.0,1.0)*occFloorHit(p,d)*occUnder(p,g);}\n';
  function occCompile(sh) {
    sh.uniforms.envOccOn = occUni;
    Object.assign(sh.uniforms, occPixU);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 envOcc;\nvarying vec2 vEnvOcc;\nvarying vec3 vOccW;\nvarying vec3 vOccN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvEnvOcc = envOcc;\nvOccW = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;\nvOccN = mat3( modelMatrix ) * objectNormal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vEnvOcc;\nvarying vec3 vOccN;\nuniform float envOccOn;\n' + occPixGLSL)
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n{\nbool eoFront = dot( vOccN, cameraPosition - vOccW ) >= 0.0;\nfloat eoSelf = eoFront ? vEnvOcc.x : vEnvOcc.y;\nvec3 eoG = normalize( vOccN ) * ( eoFront ? 1.0 : -1.0 );\nfloat eo = mix(1.0, eoSelf * occFloorPix( vOccW, inverseTransformDirection( normal, viewMatrix ), eoG ), envOccOn);\nvec3 eoAlb = clamp( diffuseColor.rgb, 0.0, 1.0 );\nvec3 eoA = 2.0404 * eoAlb - 0.3324, eoB = -4.7951 * eoAlb + 0.6417, eoC = 2.7552 * eoAlb + 0.6903;\nvec3 eoD = max( vec3( eo ), ( ( eo * eoA + eoB ) * eo + eoC ) * eo );\n#if defined( RE_IndirectDiffuse )\nirradiance *= eoD;\niblIrradiance *= eoD;\n#endif\n#if defined( RE_IndirectSpecular )\n{\nvec3 eoN = inverseTransformDirection( normal, viewMatrix );\nvec3 eoR = reflect( normalize( vOccW - cameraPosition ), eoN );\nfloat eoS = mix( 1.0, eoSelf * occFloorRay( vOccW, eoR, eoG ), envOccOn );\nradiance *= eoS;\nclearcoatRadiance *= eoS;\n}\n#endif\n}');
  }
  const floorVisU = { floorVisMap: { value: occFloorRT.texture }, panelVisMap: { value: panelVisRT.texture }, floorVisSpan: occFloorMat.uniforms.fspan, floorVisOc: occDU.oc, carC: { value: new T.Vector3() }, carH: { value: new T.Vector3() } };
  function floorVisPatch(m) {
    if (!m || m.userData.floorVis) return;
    m.userData.floorVis = true;
    m.defines = { ...(m.defines || {}), FLOOR_VIS: '' };
    const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey;
    m.onBeforeCompile = (sh, r) => {
      if (prev) prev.call(m, sh, r);
      Object.assign(sh.uniforms, floorVisU, { floorVisOn: occUni });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFloorW;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvFloorW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFloorW;uniform sampler2D floorVisMap, panelVisMap;uniform float floorVisSpan, floorVisOn;uniform vec3 floorVisOc, carC, carH;')
        .replace('#include <lights_fragment_begin>', 'vec2 fvUv = (vFloorW.xz - floorVisOc.xz) / floorVisSpan + 0.5;\nbool fvOut = fvUv.x < 0.0 || fvUv.y < 0.0 || fvUv.x > 1.0 || fvUv.y > 1.0;\nfloat fvOn = floorVisOn * smoothstep( 0.9, 0.99, inverseTransformDirection( normal, viewMatrix ).y ) * smoothstep( 0.0, 0.2, min( min( fvUv.x, fvUv.y ), min( 1.0 - fvUv.x, 1.0 - fvUv.y ) ) );\nfloat floorVis = mix(1.0, fvOut ? 1.0 : texture2D( floorVisMap, fvUv ).r, fvOn);\nfloat panelVis = mix(1.0, fvOut ? 1.0 : texture2D( panelVisMap, fvUv ).r, fvOn);\n#include <lights_fragment_begin>')
        .replace('#include <lights_fragment_maps>', m.userData.floorVisOwn ? '#include <lights_fragment_maps>' : '#include <lights_fragment_maps>\n#if defined( RE_IndirectDiffuse )\nirradiance *= floorVis;\niblIrradiance *= floorVis;\n#endif');
    };
    m.customProgramCacheKey = () => (prevKey ? prevKey.call(m) : '') + 'floorVis';
    m.needsUpdate = true;
  }
  function occPatch(m) {
    if (!m || !m.isMeshStandardMaterial || m.userData.occ) return;
    m.userData.occ = true;
    const prev = m.onBeforeCompile;
    m.onBeforeCompile = (sh, r) => { occCompile(sh, r); if (prev) prev.call(m, sh, r); };
    m.needsUpdate = true;
  }
  function occPrep() {
    occModel = null; occDepthFor = null;
    const seen = new Set();
    for (const m of meshes) {
      if (seen.has(m.geometry)) m.geometry = m.geometry.clone();
      seen.add(m.geometry);
      if (!m.geometry.attributes.normal) m.geometry.computeVertexNormals();
      m.geometry.setAttribute('envOcc', new T.BufferAttribute(new Float32Array(m.geometry.attributes.position.count * 2).fill(1), 2));
      occPatch(m.material); occPatch(m.userData.orig);
    }
    occPatch(bodyMat);
  }
  function occCutMat(m) {
    return m.userData.occCut || (m.userData.occCut = new T.ShaderMaterial({
      uniforms: { oc: occDU.oc, orad: occDU.orad, od: occDU.od, map: { value: m.userData.orig.map } }, side: T.DoubleSide, vertexShader: occDepthVS,
      fragmentShader: '#include <packing>\nuniform sampler2D map;varying vec2 vU;void main(){if(texture2D(map,vU).a<0.5)discard;gl_FragColor=packDepthToRGBA(gl_FragCoord.z);}'
    }));
  }
  function bakeOcclusion() {
    if (!model || !garageSet.group || !meshes.length) return;
    const keepRT = renderer.getRenderTarget(), keepAuto = renderer.autoClear, keepShadow = renderer.shadowMap.autoUpdate, keepBg = scene.background;
    const keepClear = renderer.getClearColor(new T.Color()), keepAlpha = renderer.getClearAlpha();
    renderer.shadowMap.autoUpdate = false;
    scene.background = null;
    model.updateMatrixWorld(true);
    const solid = meshes.filter(m => m.visible && !m.userData.glass);
    if (occDepthFor !== model) {
      const box = new T.Box3();
      for (const m of solid) box.expandByObject(m);
      box.getCenter(occDU.oc.value);
      box.getCenter(floorVisU.carC.value); box.getSize(floorVisU.carH.value).multiplyScalar(0.5);
      occDU.orad.value = box.getSize(new T.Vector3()).length() / 2 * 1.02 || 1;
      if (!occAtlas) occAtlas = RT(OCC_COLS * OCC_TILE, OCC_N / OCC_COLS * OCC_TILE, { minFilter: T.NearestFilter, magFilter: T.NearestFilter });
      const keepSet = new Set(solid), hidden = [];
      scene.traverse(o => { if ((o.isMesh || o.isPoints || o.isLine || o.isSprite) && o.visible && !keepSet.has(o)) { o.visible = false; hidden.push(o); } });
      const keep = solid.map(m => [m, m.material, m.frustumCulled]);
      for (const m of solid) {
        m.frustumCulled = false;
        m.material = m.userData.depthMat && m.userData.orig && m.userData.orig.map ? occCutMat(m) : occDepthMat;
      }
      occAtlas.viewport.set(0, 0, occAtlas.width, occAtlas.height);
      occAtlas.scissorTest = false;
      renderer.setRenderTarget(occAtlas);
      renderer.setClearColor(0xffffff, 1);
      renderer.autoClear = false;
      renderer.clear();
      occAtlas.scissorTest = true;
      for (let i = 0; i < OCC_N; i++) {
        const y = 1 - (i + 0.5) / OCC_N * 2, r = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.399963229728653;
        occDU.od.value.set(Math.cos(a) * r, y, Math.sin(a) * r);
        const x0 = (i % OCC_COLS) * OCC_TILE, y0 = Math.floor(i / OCC_COLS) * OCC_TILE;
        occAtlas.viewport.set(x0, y0, OCC_TILE, OCC_TILE);
        occAtlas.scissor.set(x0, y0, OCC_TILE, OCC_TILE);
        renderer.setRenderTarget(occAtlas);
        renderer.render(scene, quadCam);
      }
      occAtlas.scissorTest = false;
      occAtlas.viewport.set(0, 0, occAtlas.width, occAtlas.height);
      for (const [m, mat, fc] of keep) { m.material = mat; m.frustumCulled = fc; }
      for (const o of hidden) o.visible = true;
      occDepthFor = model;
    }
    renderer.autoClear = true;
    renderer.setRenderTarget(occLumRT);
    renderer.render(occLumScene, quadCam);
    const fu = occFloorMat.uniforms;
    fu.atl.value = occAtlas.texture;
    fu.fy.value = floorY();
    fu.fspan.value = occDU.orad.value * 4;
    renderer.setRenderTarget(occFloorRT);
    renderer.render(occFloorScene, quadCam);
    for (let i = 0; i < 3; i++) {
      bloomBlurMat.uniforms.src.value = occFloorRT.texture; bloomBlurMat.uniforms.dir.value.set(1.5 / OCC_FLOOR, 0);
      quadPass(bloomBlurMat, occFloorTmp);
      bloomBlurMat.uniforms.src.value = occFloorTmp.texture; bloomBlurMat.uniforms.dir.value.set(0, 1.5 / OCC_FLOOR);
      quadPass(bloomBlurMat, occFloorRT);
    }
    bakePanelVis(meshes.filter(m => m.visible));
    occPixU.occPf.value = garageSet.panels && panelVisKey ? PANEL_SHARE : 0;
    let total = 0;
    const bake = new T.Scene(), parts = [];
    for (const m of meshes.filter(m => m.visible)) {
      const g = m.geometry, n = g.attributes.position.count;
      if (!g.attributes.vid || g.attributes.vid.count !== n) { const v = new Float32Array(n); for (let i = 0; i < n; i++) v[i] = i; g.setAttribute('vid', new T.BufferAttribute(v, 1)); }
      const mat = new T.ShaderMaterial({
        uniforms: { oc: occDU.oc, orad: occDU.orad, atl: { value: occAtlas.texture }, lum: { value: occLumRT.texture }, fy: fu.fy, fspan: fu.fspan, base: { value: total }, osz: { value: new T.Vector2(OCC_W, 1) } },
        depthTest: false, depthWrite: false, vertexShader: occGatherVS, fragmentShader: 'varying vec2 vO;void main(){gl_FragColor=vec4(vO,0.0,1.0);}'
      });
      const pts = new T.Points(g, mat);
      pts.matrixAutoUpdate = false;
      pts.matrix.copy(m.matrixWorld);
      pts.frustumCulled = false;
      bake.add(pts);
      parts.push([m, total, n, mat]);
      total += n;
    }
    const h = Math.max(1, Math.ceil(total / OCC_W));
    for (const part of parts) part[3].uniforms.osz.value.set(OCC_W, h);
    const out = RT(OCC_W, h, { minFilter: T.NearestFilter, magFilter: T.NearestFilter, depthBuffer: false });
    renderer.setRenderTarget(out);
    renderer.setClearColor(0xffffff, 1);
    renderer.clear();
    renderer.render(bake, quadCam);
    const px = new Uint8Array(OCC_W * h * 4);
    renderer.readRenderTargetPixels(out, 0, 0, OCC_W, h, px);
    out.dispose();
    for (const [m, base, n, mat] of parts) {
      const at = m.geometry.attributes.envOcc;
      if (at) { for (let i = 0; i < n; i++) { at.array[i * 2] = px[(base + i) * 4] / 255; at.array[i * 2 + 1] = px[(base + i) * 4 + 1] / 255; } at.needsUpdate = true; m.userData.inside = mostlyEnclosed(at); }
      mat.dispose();
    }
    if (meshes.some(m => m.userData.layer && m.userData.inside)) markLayers(meshes.filter(m => m.userData.body));
    renderer.setRenderTarget(keepRT);
    renderer.setClearColor(keepClear, keepAlpha);
    renderer.autoClear = keepAuto;
    renderer.shadowMap.autoUpdate = keepShadow;
    scene.background = keepBg;
    occModel = model;
  }
  function placeFloor() {
    floor.position.set(carCenter.x, floorY() + (garageSet.group ? 0.003 : -0.001), carCenter.z);
    floor.scale.set(radius * 20, radius * 20, 1);
    floorUni.size.value = radius;
  }
  const mirrorFlip = new T.Matrix4(), mirrorKeep = new T.Matrix4(), mirrorFrustum = new T.Frustum(), mirrorPV = new T.Matrix4();
  const mirrorN = new T.Vector3(), mirrorP = new T.Vector3(), mirrorClip = new T.Plane(), mirrorOff = { value: 0 };
  let planeMirrors = [];
  function mirrorPatch(m, u) {
    if (!m || m.userData.planeMirror) return;
    m.userData.planeMirror = true;
    const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey;
    m.onBeforeCompile = (sh, r) => {
      if (prev) prev.call(m, sh, r);
      Object.assign(sh.uniforms, u);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vPmUv;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPmUv = uv;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D planeMirror, pmL1, pmL2;uniform vec2 planeMirrorRes, pmEdge;uniform vec3 pmNormal;uniform float pmGain, planeMirrorBlur, pmNear, pmFar, pmFacing, pmOff;varying vec2 vPmUv;')
        .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n#if defined( RE_IndirectSpecular )\n{ vec3 pmEnv = radiance; vec2 pmUv = gl_FragCoord.xy / planeMirrorRes;\n'
          + 'vec4 pmHit = texture2D( planeMirror, pmUv );\nvec3 pm0 = pmHit.rgb;\n'
          + 'float pmGap = 0.0;\n'
          + 'if ( planeMirrorBlur > 0.0 ) {\n'
          + 'vec4 pmP = texture2D( pmL1, pmUv );\n'
          + 'float pmS = vViewPosition.z;\n'
          + 'float pmR = pmP.a;\n'
          + 'pmGap = max( pmR - pmS, 0.0 );\n'
          + 'float pmLv = clamp( max( pmR - pmS, 0.0 ) / max( pmR, 0.001 ) * planeMirrorBlur, 0.0, 3.0 ) * 0.6667;\n'
          + 'vec3 pm1 = pmP.rgb, pm2 = texture2D( pmL2, pmUv ).rgb;\n'
          + 'radiance = pmLv < 1.0 ? mix( pm0, pm1, pmLv ) : mix( pm1, pm2, pmLv - 1.0 );\n'
          + '} else radiance = pm0;\n'
          + '#ifdef FLOOR_VIS\n'
          + 'radiance *= mix( 1.0, floorVis * floorVis, smoothstep( 0.35, 0.9, pmGap ) );\n'
          + '#endif\n'
          + 'vec2 pmB = min( vPmUv, 1.0 - vPmUv );\n'
          + 'float pmK = ( pmEdge.x > 0.0 ? smoothstep( 0.0, pmEdge.x, pmB.x ) : 1.0 ) * ( pmEdge.y > 0.0 ? smoothstep( 0.0, pmEdge.y, pmB.y ) : 1.0 );\n'
          + 'pmK *= pmHit.a;\n'
          + 'if ( pmFacing > 0.5 ) pmK *= smoothstep( 0.7071, 0.9995, dot( inverseTransformDirection( normal, viewMatrix ), pmNormal ) );\n'
          + 'radiance = mix( pmEnv, radiance, pmK * ( 1.0 - pmOff ) ) * pmGain; }\n#endif')
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular = vec3( 0.0 );');
    };
    m.customProgramCacheKey = () => (prevKey ? prevKey.call(m) : '') + 'planeMirror7';
    m.needsUpdate = true;
  }
  function setMirrors(list) {
    for (const pm of planeMirrors) for (const t of [pm.rt, pm.pk, ...pm.lv, ...pm.tmp]) t.dispose();
    planeMirrors = (list || []).map(d => {
      const half = { type: T.HalfFloatType };
      const rt = RT(1, 1, half);
      rt.depthTexture = new T.DepthTexture(1, 1);
      rt.depthTexture.type = T.UnsignedIntType;
      const lv = [0, 1, 2].map(() => RT(1, 1, half)), tmp = [0, 1, 2].map(() => RT(1, 1, half)), pk = RT(1, 1, half);
      const u = { planeMirror: { value: rt.texture }, pmL1: { value: pk.texture }, pmL2: { value: lv[2].texture },
        planeMirrorRes: { value: new T.Vector2(1, 1) }, planeMirrorBlur: { value: 0 }, pmNear: { value: 0.1 }, pmFar: { value: 100 }, pmEdge: { value: new T.Vector2().fromArray(d.edge || [0, 0]) }, pmNormal: { value: new T.Vector3().fromArray(d.normal).normalize() }, pmFacing: { value: d.facing ? 1 : 0 }, pmOff: mirrorOff, pmGain: d.gain || { value: 1 } };
      mirrorPatch(d.mat, u);
      return { ...d, rt, lv, tmp, pk, u };
    });
  }
  function blurMirror(pm) {
    let src = pm.rt;
    for (let i = 0; i < 3; i++) {
      const dst = pm.lv[i], tmp = pm.tmp[i];
      bloomBlurMat.uniforms.src.value = src.texture; bloomBlurMat.uniforms.dir.value.set(1.5 / tmp.width, 0);
      quadPass(bloomBlurMat, tmp);
      bloomBlurMat.uniforms.src.value = tmp.texture; bloomBlurMat.uniforms.dir.value.set(0, 1.5 / dst.height);
      quadPass(bloomBlurMat, dst);
      src = dst;
    }
    const pu = mirrorPackMat.uniforms;
    pu.src.value = pm.lv[0].texture; pu.dep.value = pm.rt.depthTexture; pu.near.value = pm.u.pmNear.value; pu.far.value = pm.u.pmFar.value;
    quadPass(mirrorPackMat, pm.pk);
  }
  function drawMirrors() {
    if (!planeMirrors.length || !garageSet.group) return;
    camera.updateMatrixWorld();
    mirrorPV.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    mirrorFrustum.setFromProjectionMatrix(mirrorPV);
    const o = garageSet.group.position, cpos = camera.position;
    const keepAuto = camera.matrixAutoUpdate;
    mirrorKeep.copy(camera.matrix);
    const keepShadows = renderer.shadowMap.autoUpdate, keepTone = renderer.toneMapping;
    renderer.shadowMap.autoUpdate = false;
    renderer.toneMapping = T.NoToneMapping;
    try {
      for (const pm of planeMirrors) {
        mirrorN.fromArray(pm.normal).normalize();
        mirrorP.fromArray(pm.point).add(o);
        if (mirrorN.dot(mirrorP.clone().sub(cpos).negate()) <= 0) continue;
        if (!mirrorFrustum.intersectsObject(pm.mesh)) continue;
        const w = Math.max(1, gl.width), h = Math.max(1, gl.height), div = pm.blur ? 2 : 1;
        if (pm.rt.width !== w || pm.rt.height !== h) {
          pm.rt.setSize(w, h);
          pm.lv.forEach((t, i) => { const s = (2 << i) * div; t.setSize(Math.max(1, Math.round(w * 2 / s)), Math.max(1, Math.round(h * 2 / s))); pm.tmp[i].setSize(t.width, t.height); });
          pm.pk.setSize(pm.lv[0].width, pm.lv[0].height);
        }
        pm.u.planeMirrorRes.value.set(gl.width, gl.height);
        pm.u.planeMirrorBlur.value = (pm.blur || 0) * (pm.gain && pm.gain.blur || 1);
        pm.u.pmNear.value = camera.near; pm.u.pmFar.value = camera.far;
        const n = mirrorN, d = n.dot(mirrorP);
        mirrorFlip.set(1 - 2 * n.x * n.x, -2 * n.x * n.y, -2 * n.x * n.z, 2 * d * n.x,
          -2 * n.y * n.x, 1 - 2 * n.y * n.y, -2 * n.y * n.z, 2 * d * n.y,
          -2 * n.z * n.x, -2 * n.z * n.y, 1 - 2 * n.z * n.z, 2 * d * n.z,
          0, 0, 0, 1);
        camera.matrixAutoUpdate = false;
        camera.matrix.multiplyMatrices(mirrorFlip, mirrorKeep);
        camera.updateMatrixWorld(true);
        camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
        camera.matrixWorldAutoUpdate = false;
        const st = renderer.state, setMat = st.setMaterial;
        st.setMaterial = (m, cw) => setMat.call(st, m, !cw);
        const keepVis = pm.mesh.visible, keepClip = renderer.clippingPlanes;
        if (pm.clip) { mirrorClip.normal.copy(n); mirrorClip.constant = -(d + 0.002); renderer.clippingPlanes = [mirrorClip]; } else pm.mesh.visible = false;
        const keepBg = setScene.background, keepClear = renderer.getClearColor(new T.Color()), keepAlpha = renderer.getClearAlpha();
        try {
          setScene.background = null;
          renderer.setClearColor(0x000000, 0);
          pm.u.planeMirror.value = null;
          renderer.setRenderTarget(pm.rt);
          renderer.autoClear = false;
          renderer.clear();
          mirrorOff.value = 1;
          if (garageSet.mirrorGlow) garageSet.mirrorGlow.value = garageSet.mirrorGlow.k;
          renderer.render(setScene, camera);
          renderer.render(scene, camera);
        } finally {
          st.setMaterial = setMat;
          pm.u.planeMirror.value = pm.rt.texture;
          camera.matrixWorldAutoUpdate = true;
          setScene.background = keepBg;
          renderer.setClearColor(keepClear, keepAlpha);
          mirrorOff.value = 0;
          if (garageSet.mirrorGlow) garageSet.mirrorGlow.value = 1;
          pm.mesh.visible = keepVis;
          renderer.clippingPlanes = keepClip;
          camera.matrix.copy(mirrorKeep);
          camera.matrixAutoUpdate = keepAuto;
          camera.updateMatrixWorld(true);
        }
        if (pm.blur) blurMirror(pm);
      }
    } finally {
      renderer.autoClear = true;
      renderer.shadowMap.autoUpdate = keepShadows;
      renderer.toneMapping = keepTone;
      camera.matrix.copy(mirrorKeep);
      camera.matrixAutoUpdate = keepAuto;
      camera.updateMatrixWorld(true);
      renderer.setRenderTarget(null);
    }
  }
  function floorOccPatch(m) {
    if (!m || m.userData.floorOcc) return;
    m.userData.floorOcc = true;
    const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey;
    m.onBeforeCompile = (sh, r) => {
      if (prev) prev.call(m, sh, r);
      sh.uniforms.floorMirror = { value: mirrorRT.texture };
      sh.uniforms.floorMirrorRes = floorUni.res;
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D floorMirror;uniform vec2 floorMirrorRes;')
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n{ vec2 fmUv = gl_FragCoord.xy / floorMirrorRes, fmP = 1.5 / floorMirrorRes; float mo = 0.0;\nfor ( int fx = -2; fx <= 2; fx ++ ) for ( int fy = -2; fy <= 2; fy ++ ) mo += texture2D( floorMirror, fmUv + vec2( float( fx ), float( fy ) ) * fmP ).a;\nmo /= 25.0;\nreflectedLight.directSpecular *= 1.0 - mo;\nreflectedLight.indirectSpecular *= 1.0 - mo; }');
    };
    m.customProgramCacheKey = () => (prevKey ? prevKey.call(m) : '') + 'floorOcc';
    m.needsUpdate = true;
  }
  function drawMirror() {
    const fd = garageSet.floorBlur >= 5 ? 4 : 2, fw = Math.max(1, Math.round(gl.width / fd)), fh = Math.max(1, Math.round(gl.height / fd));
    if (mirrorRT.width !== fw || mirrorRT.height !== fh) mirrorRT.setSize(fw, fh);
    const gv = ground.visible;
    ground.visible = false;
    scene.scale.y = -1;
    scene.position.y = 2 * floorY();
    scene.updateMatrixWorld(true);
    renderer.setRenderTarget(mirrorRT);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    const keepShadows = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    renderer.render(scene, camera);
    renderer.shadowMap.autoUpdate = keepShadows;
    scene.scale.y = 1;
    scene.position.y = 0;
    scene.updateMatrixWorld(true);
    renderer.setRenderTarget(null);
    ground.visible = gv;
  }

  let envKey = '', envTimer = 0, envSeq = 0, rawTex = null, pmTarget = null;
  function envSig(L) { return [L.kind, L.env.join(), L.sunCol, L.el, L.disk, L.kind === 'flat' ? 0 : L.az].join('|'); }
  async function buildEnv() {
    const seq = ++envSeq, L = look;
    const src = proceduralEnv(L);
    if (seq !== envSeq) return;
    const t = new T.DataTexture(src.data, src.w, src.h, T.RGBAFormat, T.HalfFloatType);
    t.mapping = T.EquirectangularReflectionMapping;
    t.colorSpace = T.LinearSRGBColorSpace;
    t.minFilter = t.magFilter = T.LinearFilter;
    t.generateMipmaps = false;
    t.wrapS = T.RepeatWrapping;
    t.needsUpdate = true;
    const pm = new T.PMREMGenerator(renderer), r = pm.fromEquirectangular(t);
    pm.dispose();
    if (rawTex) rawTex.dispose();
    if (pmTarget) pmTarget.dispose();
    rawTex = t; pmTarget = r;
    scene.environment = r.texture;
    setScene.environment = r.texture;
    setScene.background = t;
    if (garageSet.group) captureSoon();
    render();
  }
  function aimLights() {
    const c = carCenter, a = look.az * Math.PI / 180, e = look.el * Math.PI / 180, d = radius * 3;
    sun.position.set(c.x + Math.cos(e) * Math.sin(a) * d, c.y + Math.sin(e) * d, c.z + Math.cos(e) * Math.cos(a) * d);
    sun.target.position.copy(c);
    fill.position.set(c.x - Math.sin(a) * d, c.y + d * 0.3, c.z - Math.cos(a) * d);
    fill.target.position.copy(c);
    const sc = sun.shadow.camera;
    sun.shadow.normalBias = radius * 0.008;
    sc.left = sc.bottom = -radius * 1.3; sc.right = sc.top = radius * 1.3; sc.near = d * 0.2; sc.far = d * 2.5;
    sc.updateProjectionMatrix();
    placeFloor();
    placeSet();
  }
  let toneKey = -1;
  let lookExposure = 1;
  function applyLook() {
    const inside = !!garageSet.group, door = inside ? (garageSet.sealed ? 0 : doorLight()) : 1;
    hemi.intensity = inside ? (garageSet.sealed ? 0 : look.hemi * 0.3 + 0.12) : look.hemi;
    overhead.intensity = 0.5 * (inside && garageSet.sealed ? stageLevel() : 1);
    overhead.color.set(inside && garageSet.sealed ? stageColor() : '#ffffff').lerp(new T.Color(1, 1, 1), 0.5); hemi.color.set(look.skyCol); hemi.groundColor.set(look.groundCol || '#3a3634');
    sun.intensity = look.sun * door; sun.color.set(look.sunCol);
    fill.intensity = garageSet.group && garageSet.sealed ? 0 : look.fill;
    const k = envSig(look);
    if (k !== envKey) {
      const first = !envKey;
      envKey = k;
      clearTimeout(envTimer);
      if (first) buildEnv(); else envTimer = setTimeout(buildEnv, 90);
    }
    const tone = garageSet.group && garageSet.filmic ? T.CineonToneMapping : look.tone === 'true' ? T.CustomToneMapping : T.ACESFilmicToneMapping;
    renderer.toneMapping = tone;
    lookExposure = (look.exp || 1) * (inside ? 0.8 : 1);
    renderer.toneMappingExposure = lookExposure;
    const mats = [bodyMat, ground.material, ...meshes.map(o => o.userData.keep || o.material), ...meshes.map(o => o.userData.orig)];
    const refl = garageSet.group && garageSet.filmic ? 1 : look.refl;
    for (const m of mats) if (m && 'envMapIntensity' in m) m.envMapIntensity = refl;
    scene.environmentIntensity = refl;
    if (tone !== toneKey) {
      toneKey = tone;
      for (const m of mats) if (m) m.needsUpdate = true;
      for (const root of [scene, setScene]) root.traverse(o => { if (o.material) for (const m of [].concat(o.material)) m.needsUpdate = true; });
    }
    bodyMat.envMapIntensity = refl;
    bodyMat.needsUpdate = true;
    sun.castShadow = !!look.shadow;
    ground.visible = !!look.shadow && !!model;
    const carKeyForFloorShadow = String(A.carKey() || '').toLowerCase();
    ground.material.opacity = carKeyForFloorShadow.includes('porsche911cup') ? 0.14 : 0.4;
    floorUni.col.value.set(look.floorCol || '#2c2e33');
    floorUni.amount.value = garageSet.group ? (garageSet.reflect !== undefined ? garageSet.reflect : 0.1) : (look.mirror || 0);
    wrap.style.background = `linear-gradient(${look.bg0},${look.bg1})`;
    aimLights();
    lightUI();
    syncSetLights();
    for (const L of [hemi, sun, fill, setHemi, setSun, setFill]) L.visible = L.intensity > 0;
    syncSet();
    try { localStorage.setItem('liveryshop-scene', JSON.stringify(look)); } catch (e) { }
    render();
  }

  const tc = document.createElement('canvas'), tx = tc.getContext('2d');
  const tex = new T.CanvasTexture(tc);
  tex.flipY = false;
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const bodyMat = new T.MeshPhysicalMaterial({ map: tex, side: T.DoubleSide, clearcoatRoughness: 0.06 });
  const bodyGlassU = { bodyGlassMap: { value: null }, bodyGlassOn: { value: 0 } };
  let wheelParts = [], wheelMats = [], wheelHex = null, wheelSwapT = 0;
  const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  function wheelTint(part, hex) {
    const src = part.src.data, out = part.out.data, n = src.length;
    if (!hex) { out.set(src); }
    else {
      const wr = parseInt(hex.slice(1, 3), 16), wg = parseInt(hex.slice(3, 5), 16), wb = parseInt(hex.slice(5, 7), 16);
      for (let i = 0; i < n; i += 4) {
        const r = src[i], g = src[i + 1], b = src[i + 2], hi = Math.max(r, g, b), lo = Math.min(r, g, b);
        const m = hi ? smooth(89, 153, hi) * (1 - smooth(0.12, 0.25, (hi - lo) / hi)) : 0;
        const k = Math.min(1, (0.2126 * r + 0.7152 * g + 0.0722 * b) / 230);
        out[i] = r + (wr * k - r) * m; out[i + 1] = g + (wg * k - g) * m; out[i + 2] = b + (wb * k - b) * m; out[i + 3] = src[i + 3];
      }
    }
    part.ctx.putImageData(part.out, 0, 0);
    part.tex.needsUpdate = true;
  }
  function wheelPart(mat) {
    const map = mat.map, img = map.image, w = img.width, h = img.height;
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0);
    const tex = new T.CanvasTexture(canvas);
    for (const k of ['flipY', 'colorSpace', 'wrapS', 'wrapT', 'channel', 'anisotropy', 'magFilter', 'minFilter']) tex[k] = map[k];
    tex.offset.copy(map.offset); tex.repeat.copy(map.repeat);
    mat.map = tex; mat.needsUpdate = true;
    return { mat, canvas, ctx, tex, src: ctx.getImageData(0, 0, w, h), out: ctx.createImageData(w, h) };
  }
  function swapWheelMats() {
    for (const part of wheelParts) {
      const next = part.mat.clone();
      for (const m of meshes) {
        if (m.userData.orig === part.mat) m.userData.orig = next;
        if (m.material === part.mat) m.material = next;
      }
      part.mat.dispose();
      part.mat = next;
    }
    camRender();
  }
  function syncWheel() {
    const hex = (A.wheel && A.wheel()) || null;
    if (hex === wheelHex) return;
    const was = wheelHex;
    wheelHex = hex;
    if (!wheelParts.length) return;
    for (const part of wheelParts) { try { wheelTint(part, hex); } catch (e) { } }
    if (was !== undefined) { clearTimeout(wheelSwapT); wheelSwapT = setTimeout(swapWheelMats, 400); }
  }
  function findWheels(root, body) {
    root.updateMatrixWorld(true);
    const car = new T.Box3().setFromObject(root), mid = car.getCenter(new T.Vector3()), size = car.getSize(new T.Vector3()), len = Math.max(size.x, size.y, size.z);
    const groups = new Map(), box = new T.Box3(), c = new T.Vector3(), s = new T.Vector3();
    for (const m of meshes) {
      if (body.includes(m) || m.userData.glass || !(m.userData.gltfMat >= 0)) continue;
      box.setFromObject(m); box.getSize(s); box.getCenter(c);
      const ax = ['x', 'y', 'z'].sort((a, b) => s[a] - s[b]), thin = s[ax[0]], mid2 = s[ax[1]], big = s[ax[2]];
      if (big < 0.04 * len || Math.abs(mid2 - big) / big > 0.08 || thin > big * 0.8) continue;
      const k = m.userData.gltfMat, g = groups.get(k) || { meshes: [], dia: 0, at: 0, out: 0 };
      const off = Math.abs(c[ax[0]] - mid[ax[0]]);
      g.meshes.push(m); g.dia = Math.max(g.dia, big); g.at += off; g.out += off + thin / 2;
      groups.set(k, g);
    }
    const sets = [...groups.values()].filter(g => g.meshes.length >= 4);
    if (!sets.length) return [];
    const tire = sets.reduce((a, b) => (b.dia > a.dia ? b : a)), tireAt = tire.at / tire.meshes.length;
    const keep = sets.filter(g => g.dia >= 0.4 * tire.dia && g.out / g.meshes.length >= tireAt);
    const list = [], mats = new Set();
    for (const g of keep) for (const m of g.meshes) { const mat = m.userData.orig; if (mat && mat.map && mat.map.image && !mat.transparent) { mats.add(mat); if (!list.includes(m.userData.gltfMat)) list.push(m.userData.gltfMat); } }
    wheelParts = [];
    for (const mat of mats) { try { wheelParts.push(wheelPart(mat)); } catch (e) { } }
    return list;
  }
  bodyMat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, bodyGlassU);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D bodyGlassMap;uniform float bodyGlassOn;')
      .replace('#include <tonemapping_fragment>', 'if ( bodyGlassOn > 0.5 && texture2D( bodyGlassMap, vMapUv ).a < 0.5 ) discard;\n#include <tonemapping_fragment>');
  };
  bodyMat.customProgramCacheKey = () => 'bodyGlass3';
  let glassOverlays = [];

  const pickRT = RT(1, 1);
  const pickBody = new T.ShaderMaterial({
    side: T.DoubleSide, blending: T.NoBlending,
    vertexShader: 'varying vec2 vU;void main(){vU=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader: 'precision highp float;varying vec2 vU;void main(){float u=floor(clamp(vU.x,0.0,1.0)*4095.0+0.5),v=floor(clamp(vU.y,0.0,1.0)*4095.0+0.5);gl_FragColor=vec4(floor(u/16.0)/255.0,(mod(u,16.0)*16.0+floor(v/256.0))/255.0,mod(v,256.0)/255.0,1.0);}'
  });
  const pickOther = new T.ShaderMaterial({
    side: T.DoubleSide, blending: T.NoBlending,
    vertexShader: 'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader: 'void main(){gl_FragColor=vec4(0.0,0.0,0.0,0.5);}'
  });

  let on = false, model = null, meshes = [], W = 0, H = 0, dpr = 1, pickDirty = true, renderQ = false, texDirty = true;
  const cam = { yaw: 0.75, pitch: 0.28, dist: 8, target: new T.Vector3(), free: false };
  const carCenter = new T.Vector3(), carBox = new T.Box3(), boxCorner = new T.Vector3();
  let radius = 3, drag = null, hover = null, lastDoc = null, scaleT = null;

  function roomHome() { return garageSet.group && garageSet.room && garageSet.room.r ? garageSet.room.r * 1.3 : 0; }
  function keepInRoom(v) {
    const room = garageSet.room;
    if (!room || !garageSet.group) {
      v.y = Math.max(v.y, floorY() + radius * 0.04);
      const off = v.clone().sub(carCenter), far = radius * 10;
      if (off.length() > far) v.copy(carCenter).addScaledVector(off.normalize(), far);
      return v;
    }
    const o = garageSet.group.position, m = 0.15, c = Math.cos(room.yaw || 0), s = Math.sin(room.yaw || 0);
    let x = v.x - o.x, y = v.y - o.y, z = v.z - o.z;
    const lx = x * c - z * s, lz = x * s + z * c;
    x = lx; z = lz;
    if (room.r) {
      const h = Math.hypot(x, z), r = Math.max(0, room.r - m);
      if (h > r) { x *= r / h; z *= r / h; }
    } else {
      x = Math.max(room.x0 + m, Math.min(room.x1 - m, x));
      z = Math.max(room.z0 + m, Math.min(room.z1 - m, z));
    }
    y = Math.max(0.2 + m, Math.min(room.y1 - m, y));
    v.set(o.x + x * c + z * s, o.y + y, o.z - x * s + z * c);
    return v;
  }
  function roomReach(dir, want, from) {
    const room = garageSet.room;
    if (!room || !garageSet.group) return want;
    const at = from || cam.target, o = garageSet.group.position, p = [at.x - o.x, at.y - o.y, at.z - o.z], d = [dir.x, dir.y, dir.z];
    if (room.yaw) {
      const c = Math.cos(room.yaw), s = Math.sin(room.yaw);
      for (const v of [p, d]) { const x = v[0], z = v[2]; v[0] = x * c - z * s; v[2] = x * s + z * c; }
    }
    let t = want;
    if (room.r) {
      const a = d[0] * d[0] + d[2] * d[2], b = p[0] * d[0] + p[2] * d[2], c = p[0] * p[0] + p[2] * p[2] - room.r * room.r;
      if (a > 1e-9) t = Math.min(t, (-b + Math.sqrt(Math.max(0, b * b - a * c))) / a);
      if (d[1] > 1e-6) t = Math.min(t, (room.y1 - p[1]) / d[1]);
      else if (d[1] < -1e-6) t = Math.min(t, (0.2 - p[1]) / d[1]);
    } else {
      const lo = [room.x0, 0.2, room.z0], hi = [room.x1, room.y1, room.z1];
      for (let i = 0; i < 3; i++) {
        if (d[i] > 1e-6) t = Math.min(t, (hi[i] - p[i]) / d[i]);
        else if (d[i] < -1e-6) t = Math.min(t, (lo[i] - p[i]) / d[i]);
      }
    }
    return Math.max(Math.min(want, cam.free ? 0.02 : radius * 0.3), t);
  }
  const shown = { yaw: 0, pitch: 0, dist: 1, init: false, at: new T.Vector3() };
  let easeQ = false, spin = false, easeT = 0, homeDist = 8;
  const homeTarget = new T.Vector3();
  const fly = { keys: new Set(), fast: false, speed: 1, vel: new T.Vector3(), want: new T.Vector3() };
  const FLY_KEYS = { KeyW: [0, 0, 1], KeyS: [0, 0, -1], KeyA: [-1, 0, 0], KeyD: [1, 0, 0], KeyE: [0, 1, 0], KeyQ: [0, -1, 0] };
  function homeView() { return garageSet.view || { yaw: 0.75, pitch: 0.28 }; }
  function viewDir(yaw, pitch) { const cy = Math.cos(pitch); return new T.Vector3(cy * Math.sin(yaw), Math.sin(pitch), cy * Math.cos(yaw)); }
  function recenter() {
    if (!model) return;
    const v = homeView();
    cam.free = false;
    cam.yaw = shown.yaw + turn(shown.yaw, v.yaw); cam.pitch = v.pitch; cam.dist = homeDist;
    cam.target.copy(homeTarget);
    place();
  }
  function turn(a, b) { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; }
  function settled() { return shown.at.distanceTo(cam.target) < radius * 1e-4 && Math.abs(turn(shown.yaw, cam.yaw)) < 1e-4 && Math.abs(cam.pitch - shown.pitch) < 1e-4 && Math.abs(cam.dist - shown.dist) < cam.dist * 1e-4; }
  function snapShown() { shown.yaw = cam.yaw; shown.pitch = cam.pitch; shown.dist = cam.dist; shown.at.copy(cam.target); }
  function flying() { return fly.keys.size > 0 || fly.vel.lengthSq() > 1e-8; }
  function flyStep(dt) {
    fly.want.set(0, 0, 0);
    if (fly.keys.size) {
      const right = new T.Vector3().setFromMatrixColumn(camera.matrixWorld, 0), ahead = new T.Vector3().setFromMatrixColumn(camera.matrixWorld, 2).negate();
      for (const k of fly.keys) { const v = FLY_KEYS[k]; fly.want.addScaledVector(right, v[0]).addScaledVector(ahead, v[2]); fly.want.y += v[1]; }
      if (fly.want.lengthSq() > 1e-9) fly.want.normalize().multiplyScalar(radius * 0.6 * fly.speed * (fly.fast ? 3 : 1));
    }
    fly.vel.lerp(fly.want, 1 - Math.pow(0.0002, dt));
    if (!fly.keys.size && fly.vel.lengthSq() < radius * radius * 1e-6) { fly.vel.set(0, 0, 0); return; }
    keepInRoom(cam.target.addScaledVector(fly.vel, dt));
    if (!drag) shown.at.copy(cam.target);
  }
  function kick() { if (!easeQ) { easeQ = true; easeT = 0; requestAnimationFrame(easeTick); } }
  function easeTick(t) {
    easeQ = false;
    if (!on) return;
    const dt = Math.min(0.05, easeT ? (t - easeT) / 1000 : 0.016);
    easeT = t;
    if (spin && !drag) cam.yaw += dt * 0.25;
    if (flying()) flyStep(dt);
    if (drag) snapShown();
    else {
      const k = 1 - Math.pow(0.0015, dt);
      shown.at.lerp(cam.target, k);
      shown.yaw += turn(shown.yaw, cam.yaw) * k; shown.pitch += (cam.pitch - shown.pitch) * k; shown.dist += (cam.dist - shown.dist) * k;
      if (settled()) snapShown();
    }
    setCamera();
    if (spin || flying() || !settled()) { easeQ = true; requestAnimationFrame(easeTick); } else easeT = 0;
  }
  function place() {
    cam.pitch = Math.max(-1.45, Math.min(1.45, cam.pitch));
    cam.pitch = Math.max(cam.pitch, Math.asin(Math.max(-1, Math.min(1, (floorY() + radius * 0.04 - cam.target.y) / Math.max(cam.dist, 1e-6)))));
    if (drag || !shown.init) { snapShown(); shown.init = true; }
    else if (!settled()) { kick(); return; }
    setCamera();
  }
  function setCamera() {
    const dir = viewDir(shown.yaw, shown.pitch);
    const reach = roomReach(dir, shown.dist, shown.at);
    camera.position.copy(shown.at).addScaledVector(dir, reach);
    if (!garageSet.group) camera.position.y = Math.max(camera.position.y, floorY() + radius * 0.04);
    const lens = look.fov || baseFov, lensTan = Math.tan(lens * Math.PI / 360), widest = Math.tan(MAX_FOV * Math.PI / 360) / Math.tan(baseFov * Math.PI / 360);
    camera.fov = cam.free ? cam.free : reach < shown.dist - 1e-3 ? Math.min(WIDEST_FOV, Math.atan(lensTan * Math.min(widest, shown.dist / reach)) * 360 / Math.PI) : lens;
    camera.lookAt(shown.at);
    camLight.position.copy(camera.position).addScaledVector(camera.up, radius * 0.03);
    camLight.distance = radius * 2.5;
    camera.near = Math.max(0.005, Math.min(shown.dist / 200, radius * 0.004));
    camera.far = Math.max(shown.dist * 20 + radius * 4, radius * 48);
    camera.updateProjectionMatrix();
    clearView();
    pickDirty = true;
    camRender();
  }

  function frame() {
    if (!model) return;
    shadowsDirty = true;
    const box = new T.Box3().setFromObject(model), size = box.getSize(new T.Vector3());
    radius = size.length() / 2 || 1;
    carBox.copy(box);
    box.getCenter(cam.target);
    carCenter.copy(cam.target);
    homeTarget.copy(cam.target); cam.free = false;
    const vh = baseFov * Math.PI / 360, hh = Math.atan(Math.tan(vh) * (camera.aspect || 1));
    cam.dist = homeDist = Math.max(radius / Math.sin(Math.min(vh, hh)) * 0.92, roomHome());
    shown.init = false;
    cam.yaw = homeView().yaw; cam.pitch = homeView().pitch;
    ground.position.set(cam.target.x, box.min.y + 0.002, cam.target.z);
    ground.scale.set(radius * 8, radius * 8, 1);
    aimLights();
    bakeContact();
    syncSet();
    place();
  }

  function resize() {
    const r = wrap.getBoundingClientRect();
    W = r.width; H = r.height; dpr = devicePixelRatio || 1;
    if (fast3d) dpr = Math.min(dpr, 1) * 0.75;
    if (!W || !H) return;
    renderer.setPixelRatio(dpr);
    renderer.setSize(W, H, false);
    ov.width = Math.round(W * dpr); ov.height = Math.round(H * dpr);
    mirrorRT.setSize(Math.max(1, Math.round(W * dpr / 2)), Math.max(1, Math.round(H * dpr / 2)));
    sizeTargets();
    pickRT.setSize(Math.round(W * dpr), Math.round(H * dpr));
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
    pickDirty = true;
    render();
  }
  new ResizeObserver(() => { if (on) resize(); }).observe(wrap);

  const lightColor = wrap.querySelector('.v3lc'), lightLevel = wrap.querySelector('.v3lb'), nightBtn = wrap.querySelector('[data-v3=night]'), stripSel = wrap.querySelector('.v3strip'), roomSel = wrap.querySelector('.v3room'), ceilSel = wrap.querySelector('.v3ceil');
  function roomOptions() {
    stripSel.innerHTML = Object.entries(garageSet.strips || {}).map(([k, n]) => '<option value="' + k + '">' + n + '</option>').join('');
    stripSel.parentElement.classList.toggle('hidden', !garageSet.strips);
    roomSel.innerHTML = Object.entries(garageSet.finishes || {}).map(([k, n]) => '<option value="' + k + '">' + n + '</option>').join('');
    roomSel.parentElement.classList.toggle('hidden', !garageSet.finishes);
    ceilSel.innerHTML = Object.entries(garageSet.ceilings || {}).map(([k, n]) => '<option value="' + k + '">' + n + '</option>').join('');
    ceilSel.parentElement.classList.toggle('hidden', !garageSet.ceilings);
    pathBox.closest('.v3pathw').classList.toggle('hidden', !garageSet.pathLights);
  }
  stripSel.addEventListener('change', () => setStageLights({ strips: stripSel.value }));
  roomSel.addEventListener('change', () => setStageLights({ finish: roomSel.value }));
  ceilSel.addEventListener('change', () => setStageLights({ ceiling: ceilSel.value }));
  const roomDl = wrap.querySelector('.v3roomdl'), roomBtn = roomDl.querySelector('button');
  function roomUI() {
    const known = !!roomState && roomState.state !== 'none' && roomState.state !== 'off';
    const get = known && !roomReady() && !roomState.demo;
    roomDl.classList.toggle('hidden', !get);
    if (!get) return;
    roomBtn.disabled = roomState.state === 'downloading';
    roomBtn.textContent = roomState.state === 'downloading' ? 'Downloading…' : `Download (${mb(roomState.size || 0)})`;
  }
  roomBtn.addEventListener('click', async () => {
    roomBtn.disabled = true; roomBtn.textContent = 'Downloading…';
    const r = await A.modelGet(ROOM_KEY);
    if (r && r.error) { A.toast(r.error); roomState = await A.modelState(ROOM_KEY); roomUI(); return; }
    roomState = r; roomBuf = null;
    roomUI();
    syncSet();
  });
  A.modelState(ROOM_KEY).then(st => {
    roomState = st;
    roomUI();
    syncSet();
  });
  for (const el of [stripSel, roomSel, ceilSel, roomBtn]) { el.addEventListener('pointerdown', e => e.stopPropagation()); el.addEventListener('keydown', e => e.stopPropagation()); }
  function stageUI() {
    if (lightColor !== document.activeElement) lightColor.value = stageLights.color;
    lightLevel.value = stageLights.level;
    stripSel.value = stageLights.strips || 'all';
    roomSel.value = stageLights.finish || 'white';
    ceilSel.value = stageLights.ceiling || 'plain';
    nightBtn.setAttribute('aria-pressed', stageLights.night);
  }
  function setStageLights(t) {
    stageLights = { ...stageLights, ...t };
    try { localStorage.setItem(lightsKey(garageSet.kind || setChoice), JSON.stringify(stageLights)); } catch (e) { }
    stageUI();
    applyStageLights();
  }
  lightColor.addEventListener('input', () => setStageLights({ color: lightColor.value }));
  lightLevel.addEventListener('input', () => setStageLights({ level: +lightLevel.value }));
  nightBtn.addEventListener('click', () => setStageLights({ night: !stageLights.night }));
  const viewSel = wrap.querySelector('.v3view');
  const VIEWS = { front3: [0.97, 0.12, 1], side: [0, 0.06, 1], rear3: [-0.97, 0.12, 1], front: [Math.PI / 2, 0.08, 1], top: [0.6, 1.25, 1.05] };
  viewSel.addEventListener('change', () => {
    const v = VIEWS[viewSel.value];
    viewSel.value = '';
    if (!v || !model) return;
    cam.free = false; cam.target.copy(homeTarget);
    cam.yaw = shown.yaw + turn(shown.yaw, v[0]); cam.pitch = v[1]; cam.dist = homeDist * v[2];
    place();
  });
  wrap.querySelector('[data-v3=home]').addEventListener('click', recenter);
  const camLightBtn = wrap.querySelector('[data-v3=camlight]');
  function showCamLight(lit) { camLight.intensity = lit ? 0.9 : 0; camLightBtn.setAttribute('aria-pressed', lit); }
  camLightBtn.addEventListener('click', () => {
    const lit = !camLight.intensity;
    showCamLight(lit);
    try { localStorage.setItem('liveryshop-camlight', lit ? '1' : ''); } catch (e) { }
    render();
  });
  try { showCamLight(!!localStorage.getItem('liveryshop-camlight')); } catch (e) { }
  const spinBtn = wrap.querySelector('[data-v3=spin]');
  spinBtn.addEventListener('click', () => {
    spin = !spin;
    spinBtn.setAttribute('aria-pressed', spin);
    if (spin && !easeQ) { easeQ = true; easeT = 0; requestAnimationFrame(easeTick); }
  });
  wrap.querySelector('[data-v3=shot]').addEventListener('click', savePicture);
  for (const el of [viewSel]) { el.addEventListener('pointerdown', e => e.stopPropagation()); el.addEventListener('keydown', e => e.stopPropagation()); }
  const lightBox = wrap.querySelector('.v3light'), lightBtn = wrap.querySelector('[data-v3=light]');
  function lightUI() {
    lightBox.classList.add('instage');
    wrap.querySelector('.v3refl').classList.toggle('hidden', !!(garageSet.group && garageSet.filmic));
    wrap.querySelector('.v3bar').classList.add('instage');
    stageUI();
    for (const el of lightBox.querySelectorAll('[data-l]')) {
      if (el === document.activeElement && el.type !== 'range') continue;
      const v = look[el.dataset.l];
      if (el.type === 'checkbox') el.checked = !!v; else el.value = v;
    }
  }
  lightBtn.addEventListener('click', () => { const open = lightBox.classList.toggle('hidden') === false; lightBtn.setAttribute('aria-pressed', open); if (open) checkBlender(); });
  lightBox.addEventListener('input', e => {
    const el = e.target, k = el.dataset && el.dataset.l;
    if (!k) return;
    look = { ...look, [k]: +el.value };
    if (k === 'fov' || k === 'blur') {
      dof = look.blur;
      if (k === 'fov' && cam.free) cam.free = look.fov;
      try { localStorage.setItem('liveryshop-scene', JSON.stringify(look)); } catch (e) { }
      setCamera();
      return;
    }
    applyLook();
  });
  for (const el of [lightBox]) { el.addEventListener('pointerdown', e => e.stopPropagation()); el.addEventListener('keydown', e => e.stopPropagation()); }

  function paintTexture() {
    const K = A.paintHi ? A.PR : 1;
    tx.imageSmoothingQuality = 'high';
    if (A.paintHi) A.paintHi(tx, A.finView() ? 'spec' : 'color'); else A.paint(tx, A.finView() ? 'spec' : 'color');
    tx.setTransform(K, 0, 0, K, 0, 0);
    if (A.tpl.show && !shooting) A.drawTpl(tx, 1);
    else if (shooting && A.carDecals) A.carDecals(tx);
    tx.setTransform(K, 0, 0, K, 0, 0);
    if (!shooting) A.overlay3d(tx, viewK());
    tx.setTransform(1, 0, 0, 1, 0, 0);
  }
  const patch = document.createElement('canvas'), patchTex = new T.CanvasTexture(patch), patchAt = new T.Vector2();
  function refreshArea(b) {
    const K = A.paintHi ? A.PR : 1;
    if (tc.width !== A.S() * K) { refreshTexture(); return; }
    const x0 = Math.max(0, Math.floor(b[0] * K) - 2), y0 = Math.max(0, Math.floor(b[1] * K) - 2), x1 = Math.min(tc.width, Math.ceil(b[2] * K) + 2), y1 = Math.min(tc.height, Math.ceil(b[3] * K) + 2);
    if (x1 <= x0 || y1 <= y0) return;
    tx.save();
    tx.setTransform(1, 0, 0, 1, 0, 0);
    tx.beginPath(); tx.rect(x0, y0, x1 - x0, y1 - y0); tx.clip();
    tx.clearRect(x0, y0, x1 - x0, y1 - y0);
    paintTexture();
    tx.restore();
    patch.width = x1 - x0; patch.height = y1 - y0;
    patch.getContext('2d').drawImage(tc, x0, y0, x1 - x0, y1 - y0, 0, 0, x1 - x0, y1 - y0);
    patchAt.set(x0, y0);
    renderer.copyTextureToTexture(patchAt, patchTex, tex);
  }
  function refreshTexture() {
    const S = A.S();
    const K = A.paintHi ? A.PR : 1;
    if (tc.width !== S * K) { tc.width = tc.height = S * K; }
    tx.setTransform(1, 0, 0, 1, 0, 0);
    tx.clearRect(0, 0, tc.width, tc.height);
    paintTexture();
    texFresh = !shooting;
    const f = A.finish();
    bodyMat.metalness = f[0] / 255;
    bodyMat.roughness = Math.max(0.04, f[1] / 255);
    bodyMat.clearcoat = A.finView() ? 0 : (1 - f[2] / 255) * Math.max(0, Math.min(1, 1.4 - f[1] / 90));
    tex.needsUpdate = true;
  }

  const hdrOpt = { type: renderer.capabilities.isWebGL2 ? T.HalfFloatType : T.UnsignedByteType, minFilter: T.LinearFilter, magFilter: T.LinearFilter };
  const bloomLevels = [0, 1, 2, 3, 4].map(() => ({ a: RT(1, 1, hdrOpt), b: RT(1, 1, { ...hdrOpt, depthBuffer: false }) }));
  const streakA = RT(1, 1, { ...hdrOpt, depthBuffer: false }), streakB = RT(1, 1, { ...hdrOpt, depthBuffer: false });
  const glowBlack = new T.MeshBasicMaterial({ color: 0x000000, side: T.DoubleSide });
  function markGlow(group) {
    let n = 0;
    group.traverse(o => {
      const m = o.isMesh && o.material;
      if (m && (o.userData.glow || (m.isMeshBasicMaterial && Math.max(m.color.r, m.color.g, m.color.b) > 1.05))) { o.layers.enable(1); n++; }
    });
    return n > 0;
  }
  const postQuadVS = 'varying vec2 vU;void main(){vU=uv;gl_Position=vec4(position.xy,0.0,1.0);}';
  const brightMat = new T.ShaderMaterial({ uniforms: { tColor: { value: null } }, depthTest: false, depthWrite: false, blending: T.NoBlending, vertexShader: postQuadVS,
    fragmentShader: 'uniform sampler2D tColor;varying vec2 vU;void main(){vec4 c=texture2D(tColor,vU);float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c.rgb*smoothstep(0.72,1.0,l),1.0);}' });
  const downMat = new T.ShaderMaterial({ uniforms: { src: { value: null }, px: { value: new T.Vector2() } }, depthTest: false, depthWrite: false, blending: T.NoBlending, vertexShader: postQuadVS,
    fragmentShader: 'uniform sampler2D src;uniform vec2 px;varying vec2 vU;void main(){vec3 s=texture2D(src,vU+vec2(-px.x,-px.y)).rgb+texture2D(src,vU+vec2(px.x,-px.y)).rgb+texture2D(src,vU+vec2(-px.x,px.y)).rgb+texture2D(src,vU+vec2(px.x,px.y)).rgb;gl_FragColor=vec4(min(s*0.25,vec3(24.0)),1.0);}' });
  const bloomBlurMat = new T.ShaderMaterial({ uniforms: { src: { value: null }, dir: { value: new T.Vector2() } }, depthTest: false, depthWrite: false, blending: T.NoBlending, vertexShader: postQuadVS,
    fragmentShader: 'uniform sampler2D src;uniform vec2 dir;varying vec2 vU;void main(){vec3 s=texture2D(src,vU).rgb*0.227+(texture2D(src,vU+dir).rgb+texture2D(src,vU-dir).rgb)*0.195+(texture2D(src,vU+dir*2.0).rgb+texture2D(src,vU-dir*2.0).rgb)*0.122+(texture2D(src,vU+dir*3.0).rgb+texture2D(src,vU-dir*3.0).rgb)*0.054+(texture2D(src,vU+dir*4.0).rgb+texture2D(src,vU-dir*4.0).rgb)*0.016;gl_FragColor=vec4(s,1.0);}' });
  const postQuad = new T.Mesh(new T.PlaneGeometry(2, 2), brightMat);
  postQuad.frustumCulled = false;
  const postScene = new T.Scene();
  postScene.add(postQuad);
  const mirrorPackMat = new T.ShaderMaterial({ uniforms: { src: { value: null }, dep: { value: null }, near: { value: 0.1 }, far: { value: 100 } }, depthTest: false, depthWrite: false, blending: T.NoBlending, vertexShader: postQuadVS,
    fragmentShader: '#include <packing>\nuniform sampler2D src, dep;uniform float near, far;varying vec2 vU;void main(){float z=texture2D(dep,vU).x;gl_FragColor=vec4(texture2D(src,vU).rgb,z>=0.9999?far:-perspectiveDepthToViewZ(z,near,far));}' });
  function quadPass(mat, target) { postQuad.material = mat; renderer.setRenderTarget(target); renderer.render(postScene, quadCam); }
  const dofRT = RT(1, 1, { samples: 4 });
  dofRT.texture.colorSpace = T.SRGBColorSpace;
  dofRT.texture.internalFormat = 'RGBA8';
  const hdrRT = RT(1, 1, { samples: 4, type: T.HalfFloatType });
  const toneMat = new T.ShaderMaterial({ uniforms: { src: { value: null }, exposure: { value: 1 } }, depthTest: false, depthWrite: false, blending: T.NoBlending, vertexShader: postQuadVS,
    fragmentShader: 'uniform sampler2D src;uniform float exposure;varying vec2 vU;'
      + 'float filmic(float x){float t=(clamp(log2(max(x,1e-6)),-11.0,4.0)+3.5)/7.5;float y=((((((-0.496356*t+0.606281)*t+1.336041)*t-1.193663)*t-1.497628)*t+0.767292)*t+1.155027)*t+0.333220;return clamp(y,0.0,1.0);}'
      + 'void main(){vec4 c=texture2D(src,vU);c.rgb*=exposure;gl_FragColor=vec4(filmic(c.r),filmic(c.g),filmic(c.b),c.a);}' });
  const EYE_SIZE = 32, EYE_MAX = 16, EYE_SECONDS = 0.6, EYE_OUT_MS = 500;
  const eyeRT = RT(EYE_SIZE, EYE_SIZE, { type: T.HalfFloatType, depthBuffer: false });
  const eyePx = new Uint16Array(EYE_SIZE * EYE_SIZE * 4);
  const eyeMat = new T.ShaderMaterial({ uniforms: { src: { value: null } }, depthTest: false, depthWrite: false, blending: T.NoBlending, vertexShader: postQuadVS,
    fragmentShader: 'uniform sampler2D src;varying vec2 vU;void main(){float s=0.0;for(int i=0;i<4;i++){for(int j=0;j<4;j++){vec3 c=texture2D(src,vU+(vec2(float(i),float(j))-1.5)/' + (4 * EYE_SIZE) + '.0).rgb;'
      + 's+=log(clamp(dot(c,vec3(0.2126,0.7152,0.0722)),0.0,4.0)+1e-4);}}gl_FragColor=vec4(s/16.0,0.0,0.0,1.0);}' });
  const eye = { gain: 1, out: 0, at: 0, outAt: 0, inside: false }, eyeIn = new T.Box3();
  const EYE_CUBE = 16, EYE_COVERED = 0.85, eyeSpot = new T.Vector3(Infinity, 0, 0);
  const eyeCubeRT = new T.WebGLCubeRenderTarget(EYE_CUBE, { depthBuffer: true }), eyeCube = new T.CubeCamera(0.005, 100, eyeCubeRT);
  const eyeCubePx = new Uint8Array(EYE_CUBE * EYE_CUBE * 4), eyeMask = new T.MeshBasicMaterial({ color: 0xffffff, side: T.DoubleSide });
  function eyeEnclosed() {
    if (eyeSpot.distanceToSquared(camera.position) < radius * radius * 1e-6) return eye.inside;
    eyeSpot.copy(camera.position);
    eyeIn.copy(carBox).expandByScalar(-radius * 0.02);
    if (carBox.isEmpty() || !eyeIn.containsPoint(eyeSpot)) return eye.inside = false;
    const keepBg = scene.background, keepMask = scene.overrideMaterial, keepGround = ground.visible, keepClear = renderer.getClearColor(new T.Color()), keepAlpha = renderer.getClearAlpha(), keepShadow = renderer.shadowMap.autoUpdate, keepTarget = renderer.getRenderTarget();
    scene.background = null; scene.overrideMaterial = eyeMask; ground.visible = false;
    renderer.setClearColor(0x000000, 0); renderer.shadowMap.autoUpdate = false;
    eyeCube.position.copy(eyeSpot);
    eyeCube.update(renderer, scene);
    scene.background = keepBg; scene.overrideMaterial = keepMask; ground.visible = keepGround;
    renderer.setClearColor(keepClear, keepAlpha); renderer.shadowMap.autoUpdate = keepShadow; renderer.setRenderTarget(keepTarget);
    let hit = 0, all = 0;
    for (let face = 0; face < 6; face++) {
      if (face === 3) continue;
      renderer.readRenderTargetPixels(eyeCubeRT, 0, 0, EYE_CUBE, EYE_CUBE, eyeCubePx, face);
      for (let i = 0; i < eyeCubePx.length; i += 4) { all++; if (eyeCubePx[i] > 0) hit++; }
    }
    return eye.inside = hit / all >= EYE_COVERED;
  }
  function eyeKey() {
    eyeMat.uniforms.src.value = hdrRT.texture;
    quadPass(eyeMat, eyeRT);
    renderer.readRenderTargetPixels(eyeRT, 0, 0, EYE_SIZE, EYE_SIZE, eyePx);
    let s = 0;
    for (let i = 0; i < eyePx.length; i += 4) s += T.DataUtils.fromHalfFloat(eyePx[i]);
    return Math.exp(s / (EYE_SIZE * EYE_SIZE));
  }
  function eyeAdapt() {
    const now = performance.now(), dt = eye.at ? Math.min(0.1, (now - eye.at) / 1000) : 0;
    const inside = eyeEnclosed();
    if (!inside) {
      if (now - eye.outAt >= EYE_OUT_MS) { eye.outAt = now; const key = eyeKey(); eye.out = eye.out ? eye.out + (key - eye.out) * 0.5 : key; }
      if (eye.gain === 1) { eye.at = 0; return; }
    }
    const goal = inside && eye.out > 0 ? Math.max(1, Math.min(EYE_MAX, eye.out / Math.max(eyeKey(), 1e-4))) : 1;
    eye.gain = shooting ? goal : eye.gain + (goal - eye.gain) * Math.min(1, dt / EYE_SECONDS);
    if (Math.abs(goal - eye.gain) > goal * 0.01) { eye.at = now; camRender(); }
    else { eye.gain = goal; eye.at = 0; }
  }
  const dofDepthRT = RT(1, 1, { minFilter: T.NearestFilter, magFilter: T.NearestFilter });
  const dofDepthMat = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side: T.DoubleSide });
  const dofUni = { b0: { value: bloomLevels[0].a.texture }, b1: { value: bloomLevels[1].a.texture }, b2: { value: bloomLevels[2].a.texture }, b3: { value: bloomLevels[3].a.texture }, b4: { value: bloomLevels[4].a.texture }, tStreak: { value: streakA.texture }, film: { value: 0 }, seed: { value: 0 }, glow: { value: 0 }, bloomK: { value: new T.Vector2(1, 1) }, tColor: { value: dofRT.texture }, tDepth: { value: dofDepthRT.texture }, res: { value: new T.Vector2(1, 1) }, focus: { value: 5 }, range: { value: 2 }, maxBlur: { value: 8 }, near: { value: 0.1 }, far: { value: 100 } };
  const dofScene = new T.Scene();
  const dofQuad = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
    uniforms: dofUni, depthTest: false, depthWrite: false, blending: T.NoBlending,
    vertexShader: 'varying vec2 vU;void main(){vU=uv;gl_Position=vec4(position.xy,0.0,1.0);}',
    fragmentShader: '#include <packing>\nuniform sampler2D tColor;uniform sampler2D tDepth;uniform vec2 res;uniform float focus;uniform float range;uniform float maxBlur;uniform float near;uniform float far;uniform sampler2D b0;uniform sampler2D b1;uniform sampler2D b2;uniform sampler2D b3;uniform sampler2D b4;uniform sampler2D tStreak;uniform float film;uniform float seed;uniform float glow;uniform vec2 bloomK;varying vec2 vU;\n'
      + 'float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233))+seed)*43758.5453);}\n'
      + 'float coc(vec2 uv){float z=-perspectiveDepthToViewZ(unpackRGBAToDepth(texture2D(tDepth,uv)),near,far);return clamp((abs(z-focus)-range)/max(range*1.2,focus*0.4),0.0,1.0)*maxBlur;}\n'
      + 'void main(){float c0=coc(vU);vec4 sum=texture2D(tColor,vU);float wsum=1.0;'
      + 'if(c0>0.5){for(int i=1;i<48;i++){float r=sqrt(float(i)/48.0)*c0;float a=float(i)*2.39996;vec2 uv=vU+vec2(cos(a),sin(a))*r/res;float w=smoothstep(r-1.0,r+1.0,coc(uv));sum+=texture2D(tColor,uv)*w;wsum+=w;}}'
      + 'vec4 o=sum/wsum;vec3 h=(texture2D(b0,vU).rgb*0.35+texture2D(b1,vU).rgb*0.55)*bloomK.x+(texture2D(b2,vU).rgb*0.75+texture2D(b3,vU).rgb*0.9+texture2D(b4,vU).rgb*1.0)*bloomK.y;'
      + 'h+=texture2D(tStreak,vU).rgb*vec3(0.7,0.82,1.0)*(0.25+film*0.9);vec3 b=(vec3(1.0)-exp(-h*glow*0.55))*1.15;o.rgb=o.rgb+b*(vec3(1.0)-o.rgb*0.6);'
      + 'if(film>0.0){vec3 c=clamp(o.rgb,0.0,1.0);float l=dot(c,vec3(0.2126,0.7152,0.0722));c=mix(c,c*c*(3.0-2.0*c),film*0.55);'
      + 'c*=mix(vec3(1.0),mix(vec3(0.9,0.98,1.06),vec3(1.05,1.0,0.94),smoothstep(0.15,0.75,l)),film*0.7);'
      + 'vec2 q=(vU-0.5)*vec2(res.x/res.y,1.0);c*=1.0-film*0.6*smoothstep(0.35,1.15,length(q));'
      + 'c+=(hash(floor(vU*res))-0.5)*0.045*film;o.rgb=c;}'
      + 'o.rgb+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-0.5)/255.0;'
      + 'o.a=max(o.a,min(1.0,max(b.r,max(b.g,b.b))));gl_FragColor=o;}'
  }));
  dofQuad.frustumCulled = false;
  dofScene.add(dofQuad);
  function sizeTargets() {
    const sd = dpr;
    dofRT.setSize(Math.max(1, Math.round(W * sd)), Math.max(1, Math.round(H * sd)));
    if (hdrRT) hdrRT.setSize(dofRT.width, dofRT.height);
    dofDepthRT.setSize(dofRT.width, dofRT.height);
    let bw = Math.max(1, Math.round(W * sd / 2)), bh = Math.max(1, Math.round(H * sd / 2));
    for (const L of bloomLevels) { L.a.setSize(bw, bh); L.b.setSize(bw, bh); bw = Math.max(1, bw >> 1); bh = Math.max(1, bh >> 1); }
    streakA.setSize(bloomLevels[1].a.width, Math.max(1, bloomLevels[2].a.height));
    streakB.setSize(streakA.width, streakA.height);
  }
  function blurLevel(L, k) {
    const px = 1 / L.a.width, py = 1 / L.a.height;
    bloomBlurMat.uniforms.src.value = L.a.texture; bloomBlurMat.uniforms.dir.value.set(px * k, 0);
    quadPass(bloomBlurMat, L.b);
    bloomBlurMat.uniforms.src.value = L.b.texture; bloomBlurMat.uniforms.dir.value.set(0, py * k);
    quadPass(bloomBlurMat, L.a);
  }
  function glowSource() {
    const first = bloomLevels[0].a, keepShadows = renderer.shadowMap.autoUpdate, bg = setScene.background, keepTone = renderer.toneMapping;
    renderer.shadowMap.autoUpdate = false;
    renderer.toneMapping = T.NoToneMapping;
    renderer.setRenderTarget(first);
    renderer.setClearColor(0x000000, 1);
    renderer.clear();
    renderer.autoClear = false;
    setScene.background = null;
    for (const o of garageSet.cutouts || []) o.visible = false;
    for (const sc of [setScene, scene]) { sc.overrideMaterial = glowBlack; renderer.render(sc, camera); sc.overrideMaterial = null; }
    for (const o of garageSet.cutouts || []) o.visible = true;
    camera.layers.set(1);
    renderer.render(setScene, camera);
    camera.layers.set(0);
    setScene.background = bg;
    renderer.autoClear = true;
    renderer.setClearColor(0x000000, 0);
    renderer.shadowMap.autoUpdate = keepShadows;
    renderer.toneMapping = keepTone;
  }
  function bloomPass() {
    if (garageSet.group && garageSet.glowing) glowSource();
    else { brightMat.uniforms.tColor.value = dofRT.texture; quadPass(brightMat, bloomLevels[0].a); }
    blurLevel(bloomLevels[0], 1);
    for (let i = 1; i < bloomLevels.length; i++) {
      const src = bloomLevels[i - 1].a;
      downMat.uniforms.src.value = src.texture; downMat.uniforms.px.value.set(0.5 / src.width, 0.5 / src.height);
      quadPass(downMat, bloomLevels[i].a);
      blurLevel(bloomLevels[i], 1.2);
    }
    downMat.uniforms.src.value = bloomLevels[0].a.texture; downMat.uniforms.px.value.set(0.5 / bloomLevels[0].a.width, 0.5 / bloomLevels[0].a.height);
    quadPass(downMat, streakA);
    for (const k of [2, 6, 18]) {
      bloomBlurMat.uniforms.src.value = streakA.texture; bloomBlurMat.uniforms.dir.value.set(k / streakA.width, 0);
      quadPass(bloomBlurMat, streakB);
      bloomBlurMat.uniforms.src.value = streakB.texture; bloomBlurMat.uniforms.dir.value.set(k * 1.7 / streakA.width, 0);
      quadPass(bloomBlurMat, streakA);
    }
  }
  function carDepthSpan() {
    if (carBox.isEmpty()) { const d = camera.position.distanceTo(carCenter); return [d - radius, d + radius]; }
    camera.updateMatrixWorld();
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < 8; i++) {
      boxCorner.set(i & 1 ? carBox.max.x : carBox.min.x, i & 2 ? carBox.max.y : carBox.min.y, i & 4 ? carBox.max.z : carBox.min.z);
      const z = -boxCorner.applyMatrix4(camera.matrixWorldInverse).z;
      if (z < lo) lo = z;
      if (z > hi) hi = z;
    }
    return [Math.max(lo, camera.near), Math.max(hi, camera.near)];
  }
  function dofPass(frozen) {
    if (glow > 0.01 && !frozen) bloomPass();
    dofUni.glow.value = glow > 0.01 ? glow : 0;
    if (garageSet.group && garageSet.bloom) dofUni.bloomK.value.fromArray(garageSet.bloom); else dofUni.bloomK.value.set(1, 1);
    dofUni.film.value = garageSet.group ? film : 0;
    if (!frozen) dofUni.seed.value = (performance.now() % 1000) / 7;
    if (dof <= 0.01) {
      dofUni.maxBlur.value = 0;
      dofUni.res.value.set(gl.width, gl.height);
      renderer.setRenderTarget(null);
      renderer.render(dofScene, quadCam);
      return;
    }
    if (!frozen) dofDepth();
    dofUni.maxBlur.value = dof > 0.01 ? dof * 24 * dpr : 0;
    dofUni.res.value.set(gl.width, gl.height);
    renderer.setRenderTarget(null);
    renderer.render(dofScene, quadCam);
  }
  function dofDepth() {
    const bg = setScene.background;
    renderer.setRenderTarget(dofDepthRT);
    renderer.setClearColor(0xffffff, 1);
    renderer.clear();
    setScene.background = null;
    renderer.autoClear = false;
    for (const o of garageSet.cutouts || []) o.visible = false;
    const cut = meshes.filter(m => m.userData.depthMat && m.visible);
    for (const m of cut) m.visible = false;
    for (const sc of garageSet.group ? [setScene, floorScene, scene] : [floorScene, scene]) {
      sc.overrideMaterial = dofDepthMat;
      renderer.render(sc, camera);
      sc.overrideMaterial = null;
    }
    for (const m of cut) { m.visible = true; m.layers.enable(3); m.userData.keepD = m.material; m.material = m.userData.depthMat; }
    camera.layers.set(3);
    renderer.render(scene, camera);
    camera.layers.set(0);
    for (const m of cut) { m.material = m.userData.keepD; m.layers.disable(3); }
    for (const o of garageSet.cutouts || []) o.visible = true;
    renderer.autoClear = true;
    setScene.background = bg;
    renderer.setClearColor(0x000000, 0);
    const [nearZ, farZ] = carDepthSpan();
    dofUni.focus.value = (nearZ + farZ) / 2;
    dofUni.range.value = Math.max((farZ - nearZ) / 2, radius * 0.05);
    dofUni.near.value = camera.near;
    dofUni.far.value = camera.far;
  }

  function render() { shadowsDirty = true; camRender(); }
  function camRender() {
    if (renderQ || !on) return;
    renderQ = true;
    requestAnimationFrame(() => {
      renderQ = false;
      if (!on || !W || warming || (model && garageSet.kind && !garageSet.group && !garageSet.failed)) return;
      timeFrame();
      const drawAt = bench ? performance.now() : 0;
      drawFrame();
      drawOverlay();
      if (bench) { renderer.getContext().finish(); bench.draws.push(performance.now() - drawAt); }
      if (busyWait) busyCheck();
      if (pathReady() && pathTrace.busy()) camRender();
    });
  }
  let pathTrace = null, pathLoading = false;
  let pathOn = (() => { try { return localStorage.getItem('livrea-pathtrace') === '1'; } catch (e) { return false; } })();
  const pathBox = wrap.querySelector('.v3path');
  pathBox.checked = pathOn;
  pathBox.addEventListener('change', () => {
    pathOn = pathBox.checked;
    try { localStorage.setItem('livrea-pathtrace', pathOn ? '1' : '0'); } catch (e) { }
    render();
  });
  function pathReady() {
    if (!pathOn || fast3d || shooting || !model || !garageSet.group || !garageSet.filmic || !garageSet.pathLights) return false;
    if (!pathTrace) {
      if (!pathLoading) {
        pathLoading = true;
        const s = document.createElement('script');
        s.src = 'pathtrace.js';
        s.onload = () => { pathTrace = window.LiveryPathTrace(T, renderer, GLASS_CURVE); pathLoading = false; camRender(); };
        s.onerror = () => { pathLoading = false; };
        document.head.appendChild(s);
      }
      return false;
    }
    pathTrace.build(model, garageSet.group, garageSet.pathLights, garageSet.pathCells, camLight).then(ok => { if (ok) camRender(); });
    return true;
  }
  function drawFrame() {
      occUni.value = garageSet.group && occModel === model ? 1 : 0;
      if (texDirty) { texDirty = false; texBox = null; refreshTexture(); }
      else if (texBox) { const b = texBox; texBox = null; refreshArea(b); }
      const blur = (dof > 0.01 || glow > 0.01 || !!garageSet.group) && !!model && !(fast3d && !shooting);
      const keepShadows = renderer.shadowMap.autoUpdate;
      const shadowsWere = shadowsDirty;
      const pathOnly = !!(hdrRT && blur && garageSet.group && garageSet.filmic) && pathReady() && pathTrace.covered();
      if (model && planeMirrors.length && !pathOnly) drawMirrors();
      renderer.toneMappingExposure = lookExposure * (garageSet.group && garageSet.exposure ? garageSet.exposure[0] : 1);
      if (garageSet.group) renderer.shadowMap.autoUpdate = shadowsDirty;
      shadowsDirty = false;
      if (model && floorUni.amount.value > 0 && !pathOnly) drawMirror();
      floorUni.blurStep.value = (garageSet.floorBlur || 0) * gl.height / 1080 / 1.5;
      const linear = !!(hdrRT && blur && garageSet.group && garageSet.filmic), keepTone = renderer.toneMapping;
      if (linear) renderer.toneMapping = T.NoToneMapping;
      renderer.setRenderTarget(linear ? hdrRT : blur ? dofRT : null);
      renderer.autoClear = false;
      renderer.clear();
      if (pathOnly) {
      } else if (model && garageSet.group) {
        floorUni.res.value.set(gl.width, gl.height);
        renderer.render(setScene, camera);
        renderer.render(floorScene, camera);
        renderer.render(scene, camera);
        if (garageSet.beams) drawBeams();
      } else if (model) {
        floorUni.res.value.set(gl.width, gl.height);
        renderer.render(floorScene, camera);
        renderer.render(scene, camera);
      } else renderer.render(scene, camera);
      renderer.autoClear = true;
      renderer.toneMapping = keepTone;
      renderer.shadowMap.autoUpdate = false;
      if (linear && pathReady()) { pathTrace.step(camera, tex.version); pathTrace.blendInto(hdrRT, camera); }
      if (linear) { eyeAdapt(); toneMat.uniforms.src.value = hdrRT.texture; toneMat.uniforms.exposure.value = renderer.toneMappingExposure * eye.gain; quadPass(toneMat, dofRT); }
      if (blur) dofPass(pathOnly);
      renderer.shadowMap.autoUpdate = keepShadows;
      if (shadowsWere && planeMirrors.length) camRender();
  }
  window.__dbg = () => ({ camera, camLight, camRender, eye, T, meshes, radius, carBox, cam, shown });
  function timeFrame() {
    const t = performance.now(), gap = t - lastFrameAt;
    lastFrameAt = t;
    if (bench) { if (gap < 1000) bench.gaps.push(gap); return; }
    if (!model || gap > 250 || (pathTrace && pathTrace.busy())) return;
    frameGaps.push(gap);
    if (frameGaps.length < 40) return;
    const now = frameSummary(frameGaps), kind = fast3d ? 'faster' : 'full', was = perfInfo[kind];
    frameGaps.length = 0;
    perfInfo[kind] = { frameMs: now.frameMs, slowMs: Math.max(now.slowMs, was ? was.slowMs : 0), frames: now.frames + (was ? was.frames : 0) };
    perfSend(false);
    if (!fast3d && !slowAsked && now.frameMs > SLOW_FRAME_MS) slowNotice(false);
  }
  const slowBox = wrap.querySelector('.v3slow'), fastBox = wrap.querySelector('.v3fast');
  function slowNotice(software) {
    slowAsked = true;
    slowBox.querySelector('.v3slowText').textContent = software
      ? 'Your graphics card isn’t being used, so the 3D view will be slow. Update your graphics driver, then restart Livrea.'
      : 'The 3D view is running slowly on this PC.';
    slowBox.querySelector('[data-v3=slowno]').textContent = software ? 'Close' : 'Not now';
    slowBox.querySelector('[data-v3=slowyes]').classList.toggle('hidden', software || fast3d);
    slowBox.classList.remove('hidden');
  }
  function checkSoftware() {
    if (softwareChecked) return;
    softwareChecked = true;
    const c = renderer.getContext(), ext = c.getExtension('WEBGL_debug_renderer_info');
    const name = String(ext ? c.getParameter(ext.UNMASKED_RENDERER_WEBGL) : c.getParameter(c.RENDERER));
    perfInfo.gpu = name;
    perfInfo.vendor = String(ext ? c.getParameter(ext.UNMASKED_VENDOR_WEBGL) : c.getParameter(c.VENDOR));
    perfInfo.webgl = renderer.capabilities.isWebGL2 ? 2 : 1;
    perfInfo.maxTexture = c.getParameter(c.MAX_TEXTURE_SIZE) || 0;
    perfInfo.maxSamples = renderer.capabilities.isWebGL2 ? c.getParameter(c.MAX_SAMPLES) || 0 : 0;
    perfSend(true);
    if (/swiftshader|basic render|llvmpipe|software/i.test(name)) slowNotice(true);
  }
  const pause = ms => new Promise(ok => setTimeout(ok, ms));
  async function runTest() {
    if (bench || !model || !W || !on) return null;
    const keep = { fast: fast3d, spin, yaw: cam.yaw, path: pathOn }, seq = loadSeq, result = {};
    pathOn = false;
    try {
      for (const [kind, fast] of [['full', false], ['faster', true]]) {
        fast3d = fast;
        resize();
        spin = true;
        kick();
        await pause(800);
        if (!on || seq !== loadSeq) return null;
        bench = { gaps: [], draws: [] };
        await pause(4000);
        const b = bench;
        bench = null;
        if (!on || seq !== loadSeq || b.gaps.length < 10) return null;
        const f = frameSummary(b.gaps), d = frameSummary(b.draws);
        result[kind] = { frameMs: f.frameMs, slowMs: f.slowMs, drawMs: d.frameMs, frames: f.frames };
      }
    } finally {
      bench = null;
      fast3d = keep.fast; spin = keep.spin; cam.yaw = keep.yaw; pathOn = keep.path;
      frameGaps.length = 0;
      resize();
      render();
      kick();
    }
    perfInfo.test = result;
    perfSend(true);
    return result;
  }
  function setFast(v) {
    fast3d = v;
    fastBox.checked = v;
    try { localStorage.setItem('livrea-fast3d', v ? '1' : '0'); } catch (e) { }
    frameGaps.length = 0;
    resize();
    render();
  }
  fastBox.checked = fast3d;
  const testBtn = wrap.querySelector('[data-v3=test]'), testNote = wrap.querySelector('.v3testnote');
  const fpsText = r => r && r.frameMs > 0 ? Math.round(1000 / r.frameMs) + ' fps' : '–';
  testBtn.addEventListener('click', async () => {
    if (bench || !model) return;
    testBtn.disabled = true;
    testBtn.textContent = 'Testing…';
    try {
      const r = await runTest();
      if (r) testNote.textContent = `Full quality: ${fpsText(r.full)} · Faster 3D: ${fpsText(r.faster)}. The diagnostic report in Settings includes these results.`;
    } finally {
      testBtn.disabled = false;
      testBtn.textContent = 'Test this PC';
    }
  });
  fastBox.addEventListener('change', () => setFast(fastBox.checked));
  slowBox.addEventListener('click', e => {
    const b = e.target.closest('[data-v3]');
    if (!b) return;
    if (b.dataset.v3 === 'slowyes') setFast(true);
    slowBox.classList.add('hidden');
  });
  slowBox.addEventListener('pointerdown', e => e.stopPropagation());
  function drawBeams() {
    const keepShadows = renderer.shadowMap.autoUpdate, bg = setScene.background;
    renderer.shadowMap.autoUpdate = false;
    setScene.background = null;
    camera.layers.set(2);
    renderer.render(setScene, camera);
    camera.layers.set(0);
    setScene.background = bg;
    renderer.shadowMap.autoUpdate = keepShadows;
  }
  async function savePicture() {
    if (!model || !W) return;
    const keepSpin = spin, keepDpr = dpr;
    spin = false;
    shooting = true;
    texDirty = true;
    dpr = Math.min(4096 / W, 4096 / H, Math.max(2, (devicePixelRatio || 1) * 2));
    renderer.setPixelRatio(dpr);
    renderer.setSize(W, H, false);
    sizeTargets();
    mirrorRT.setSize(Math.round(W * dpr / 2), Math.round(H * dpr / 2));
    drawFrame();
    const blob = await new Promise(ok => gl.toBlob(ok, 'image/png'));
    shooting = false;
    texDirty = true;
    spin = keepSpin;
    dpr = keepDpr;
    resize();
    if (!blob) { A.toast('The picture could not be made.'); return; }
    const name = ((A.carName && A.carName()) || 'car').replace(/[^\w -]+/g, '').trim() || 'car';
    let r = 'saved';
    if (A.saveFile) r = await A.saveFile(name + ' 3D.png', blob);
    else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name + ' 3D.png'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
    A.toast(r === 'saved' ? 'Picture saved.' : r === 'declined' ? 'Save canceled.' : 'Could not save the picture here.');
    if (spin && !easeQ) { easeQ = true; easeT = 0; requestAnimationFrame(easeTick); }
  }

  const blendBtn = wrap.querySelector('[data-v3=blender]'), blendBtn2 = wrap.querySelector('[data-v3=blender2]'), blendNote = wrap.querySelector('.v3blendnote');
  const job = wrap.querySelector('.v3job'), jobText = job.querySelector('.v3jobText'), jobTime = job.querySelector('.v3jobTime'), jobFill = job.querySelector('.v3busyBar i');
  let jobAt = 0, jobStart = 0, jobClock = 0, jobLeft = '';
  const clockText = s => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  function jobStep(text, frac) {
    jobText.textContent = text;
    jobAt = Math.max(jobAt, Math.min(1, frac));
    jobFill.style.width = (jobAt * 100).toFixed(1) + '%';
  }
  function jobTick() { jobTime.textContent = clockText((performance.now() - jobStart) / 1000) + (jobLeft ? ` · about ${jobLeft} left` : ''); }
  function jobOpen() { jobAt = 0; jobLeft = ''; jobStart = performance.now(); job.classList.remove('hidden'); jobStep('Starting Blender…', 0.02); jobTick(); clearInterval(jobClock); jobClock = setInterval(jobTick, 1000); }
  function jobClose() { clearInterval(jobClock); job.classList.add('hidden'); }
  function blenderStatus(t) {
    if (t === 'downloading') jobStep('Getting the showroom for Blender…', 0.03);
    else if (t.startsWith('device')) jobStep('Opening the showroom in Blender…', 0.18);
    else if (t === 'loading car') jobStep('Loading the car in Blender…', 0.22);
    else if (t === 'rendering') jobStep('Getting the render ready…', 0.26);
    else if (t.startsWith('rendering ')) {
      const [, n, of, left] = t.split(' '), done = +n, total = +of;
      if (!(total > 0)) return;
      const secs = (left || '').split(':').map(Number).reduce((a, b) => a * 60 + b, 0);
      jobLeft = left && secs >= 0 && isFinite(secs) ? clockText(secs) : '';
      jobStep(`Rendering · sample ${done} of ${total}`, 0.28 + 0.66 * Math.min(1, done / total));
      jobTick();
    } else if (t === 'denoising') { jobLeft = ''; jobStep('Removing the noise…', 0.95); jobTick(); }
    else if (t === 'done') { jobLeft = ''; jobStep('Saving the picture…', 1); jobTick(); }
  }
  let blender = null, blendBusy = false, blendCheck = null;
  const blendM = wrap.querySelector('.v3blendM'), blendSize = wrap.querySelector('.v3bsize'), blendQ = wrap.querySelector('.v3bq'), blendDn = wrap.querySelector('.v3bdn');
  const blendOpts = (() => { try { return { width: 1920, samples: 128, denoise: true, ...JSON.parse(localStorage.getItem('livrea-blender') || '{}') }; } catch (e) { return { width: 1920, samples: 128, denoise: true }; } })();
  blendSize.value = blendOpts.width; blendQ.value = blendOpts.samples; blendDn.checked = blendOpts.denoise;
  if (!blendSize.value) blendSize.value = blendOpts.width = 1920;
  if (!blendQ.value) blendQ.value = blendOpts.samples = 128;
  function keepBlendOpts() {
    blendOpts.width = +blendSize.value; blendOpts.samples = +blendQ.value; blendOpts.denoise = blendDn.checked;
    try { localStorage.setItem('livrea-blender', JSON.stringify(blendOpts)); } catch (e) { }
  }
  for (const el of [blendSize, blendQ, blendDn]) { el.addEventListener('change', keepBlendOpts); el.addEventListener('pointerdown', e => e.stopPropagation()); el.addEventListener('keydown', e => e.stopPropagation()); }
  const BLENDER_DOWNLOAD = 'https://www.blender.org/download/';
  function blendUI() {
    const ok = !!(blender && blender.found);
    blendBtn.classList.toggle('hidden', !ok);
    blendBtn.disabled = blendBusy;
    blendBtn2.classList.toggle('hidden', !blender);
    blendBtn2.disabled = ok && blendBusy;
    blendBtn2.textContent = ok ? 'Render in Blender' : blender && blender.tooOld ? 'Update Blender' : 'Download Blender';
    const note = !blender || ok ? '' : blender.tooOld
      ? `Blender ${blender.tooOld} is installed. Render in Blender needs ${blender.minimum} or newer.`
      : `With Blender ${blender.minimum} or newer installed, this button renders photo-quality pictures of your livery in this room.`;
    blendNote.textContent = note;
    blendNote.classList.toggle('hidden', !note);
  }
  function checkBlender() {
    if (!A.blender || blendCheck || (blender && blender.found)) return;
    blendCheck = A.blender().then(st => { blender = st && !st.error && st.host !== false ? st : null; blendCheck = null; blendUI(); });
  }
  addEventListener('focus', checkBlender);
  async function renderBlender() {
    if (blendBusy || !model || !loadedKey) return;
    if (!garageSet.blender || !garageSet.group) { A.toast('Render in Blender needs the showroom. Download it in the light panel first.'); return; }
    blendBusy = true;
    blendUI();
    jobOpen();
    try {
      const c = document.createElement('canvas'), K = A.paintHi ? A.PR : 1;
      c.width = c.height = A.S() * K;
      const cx = c.getContext('2d');
      if (A.paintHi) A.paintHi(cx, 'color'); else A.paint(cx, 'color');
      if (A.carDecals) { cx.setTransform(K, 0, 0, K, 0, 0); A.carDecals(cx); cx.setTransform(1, 0, 0, 1, 0, 0); }
      const png = await new Promise(ok => c.toBlob(ok, 'image/png'));
      const livery = await new Promise(ok => { const rd = new FileReader(); rd.onload = () => ok(String(rd.result).split(',')[1]); rd.readAsDataURL(png); });
      model.updateMatrixWorld(true);
      const f = A.finish(), col = stageColor(), body = [];
      const glass = [], cut = [], layers = [];
      for (const m of meshes) {
        const i = m.userData.gltfMat;
        if (!(i >= 0)) continue;
        if (m.userData.body) { body.push(i); if (m.userData.layer) layers.push(i); }
        else if (m.userData.glass) glass.push(i);
        else if (m.userData.depthMat) cut.push(i);
      }
      const width = blendOpts.width, height = Math.round(width * 9 / 16 / 2) * 2;
      const job = {
        width, height, samples: blendOpts.samples, denoise: blendOpts.denoise, spot: garageSet.blender.spot, turn: garageSet.blender.turn,
        group: garageSet.group.position.toArray(), model: model.matrixWorld.elements.slice(),
        camera: { position: camera.position.toArray(), quaternion: camera.quaternion.toArray(), fov: camera.fov },
        lights: { color: [col.r, col.g, col.b], level: stageLevel() },
        finish: { metal: f[0] / 255, rough: Math.max(0.04, f[1] / 255), coat: (1 - f[2] / 255) * Math.max(0, Math.min(1, 1.4 - f[1] / 90)) },
        body, glass, cut, layers: layers.filter(i => !meshes.some(m => m.userData.body && !m.userData.layer && m.userData.gltfMat === i)), bodyGlass: bodyGlassU.bodyGlassOn.value > 0.5,
        wheels: wheelHex ? wheelMats.filter(i => !body.includes(i)) : [], wheelColor: wheelHex ? [1, 3, 5].map(i => parseInt(wheelHex.slice(i, i + 2), 16) / 255) : null
      };
      const r = await A.blenderRender({ car: loadedKey, livery, job });
      if (!r || r.error || !r.png) { A.toast((r && r.error) || 'Blender didn’t make the picture.'); return; }
      const bin = atob(r.png), bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const name = ((A.carName && A.carName()) || 'car').replace(/[^\w -]+/g, '').trim() || 'car';
      A.showRender(name + ' Blender.png', new Blob([bytes], { type: 'image/png' }));
    } finally {
      jobClose();
      blendBusy = false;
      blendUI();
    }
  }
  function blendAsk() { if (blendBusy || !model || !loadedKey) return; blendM.classList.remove('hidden'); blendM.querySelector('[data-v3=blendgo]').focus(); }
  const blendClose = () => blendM.classList.add('hidden');
  blendM.querySelector('[data-v3=blendcancel]').addEventListener('click', blendClose);
  blendM.querySelector('[data-v3=blendgo]').addEventListener('click', () => { blendClose(); renderBlender(); });
  blendM.addEventListener('click', e => { if (e.target === blendM) blendClose(); });
  blendM.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') blendClose(); });
  blendM.addEventListener('pointerdown', e => e.stopPropagation());
  blendBtn.addEventListener('click', blendAsk);
  blendBtn2.addEventListener('click', () => { if (blender && blender.found) blendAsk(); else window.open(BLENDER_DOWNLOAD, '_blank'); });
  checkBlender();

  let texFresh = false, texBox = null;
  function redraw() {
    syncWheel();
    const b = A.strokeBox ? A.strokeBox() : null;
    if (b && texFresh && !texDirty) texBox = texBox ? [Math.min(texBox[0], b[0]), Math.min(texBox[1], b[1]), Math.max(texBox[2], b[2]), Math.max(texBox[3], b[3])] : b;
    else texDirty = true;
    camRender();
  }

  function renderPick() {
    if (!model) return;
    const gv = ground.visible;
    ground.visible = false;
    for (const g of glassOverlays) g.visible = false;
    for (const m of meshes) { m.userData.keep = m.material; m.material = m.userData.body ? pickBody : m.userData.pick || pickOther; }
    renderer.setRenderTarget(pickRT);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    for (const m of meshes) m.material = m.userData.keep;
    for (const g of glassOverlays) g.visible = true;
    ground.visible = gv;
    pickDirty = false;
    pickBufOk = false;
  }

  let pickBuf = null, pickBufOk = false, pickGen = 0;
  function pickPixels() {
    if (pickDirty) renderPick();
    const Wd = Math.round(W * dpr), Hd = Math.round(H * dpr);
    if (!pickBuf || pickBuf.length !== Wd * Hd * 4) { pickBuf = new Uint8Array(Wd * Hd * 4); pickBufOk = false; }
    if (!pickBufOk) { renderer.readRenderTargetPixels(pickRT, 0, 0, Wd, Hd, pickBuf); pickBufOk = true; pickGen++; }
    return { buf: pickBuf, Wd, Hd };
  }

  const px = new Uint8Array(4);
  function lookup(x, y) {
    if (!model || x < 0 || y < 0 || x >= W || y >= H) return null;
    if (pickDirty) renderPick();
    renderer.readRenderTargetPixels(pickRT, Math.floor(x * dpr), Math.floor((H - y) * dpr), 1, 1, px);
    if (px[3] < 64) return null;
    if (px[3] < 192) return { blocked: true };
    const S = A.S(), u = px[0] * 16 + (px[1] >> 4), v = (px[1] & 15) * 256 + px[2];
    return { x: u / 4095 * S, y: v / 4095 * S };
  }

  function local(x, y) {
    const a = lookup(x, y);
    if (!a || a.blocked) return null;
    const r = lookup(x + 10, y), u = lookup(x, y - 10);
    if (!r || r.blocked || !u || u.blocked) return { at: a };
    const vr = [r.x - a.x, r.y - a.y], vu = [u.x - a.x, u.y - a.y], len = Math.hypot(vr[0], vr[1]);
    if (!len || len > A.S() / 8) return { at: a };
    return { at: a, vr, vu, pxPerDoc: 10 / len };
  }

  let kView = 0, kKey = '';
  function viewK() {
    const key = camera.position.toArray().join() + '|' + camera.fov + '|' + W + '|' + H + '|' + A.S();
    if (kView && key === kKey) return kView;
    const ks = [];
    for (let r = 0; r < Math.min(W, H) / 2 && ks.length < 9; r += 40)
      for (let a = 0; a < (r ? 8 : 1) && ks.length < 9; a++) { const q = [W / 2 + Math.cos(a * Math.PI / 4) * r, H / 2 + Math.sin(a * Math.PI / 4) * r], L = local(q[0], q[1]); if (L && L.pxPerDoc) ks.push(L.pxPerDoc); }
    ks.sort((a, b) => a - b);
    kView = ks.length ? ks[ks.length >> 1] : (W || 800) / A.S(); kKey = key;
    return kView;
  }

  function areaUp(dr) {
    const how = dr.how, Wd = Math.round(W * dpr), Hd = Math.round(H * dpr);
    const none = () => { if (how === 'new') A.areaOp('none'); };
    const sh = document.createElement('canvas'); sh.width = Wd; sh.height = Hd;
    const g = sh.getContext('2d'); g.fillStyle = '#fff'; g.scale(dpr, dpr); g.beginPath();
    if (A.tool() === 'lasso') { if (dr.pts.length < 3) { none(); return; } dr.pts.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); }
    else {
      const x1 = dr.x1 ?? dr.x0, y1 = dr.y1 ?? dr.y0;
      if (Math.abs(x1 - dr.x0) < 3 || Math.abs(y1 - dr.y0) < 3) { none(); return; }
      if (A.areaShape() === 'ellipse') g.ellipse((dr.x0 + x1) / 2, (dr.y0 + y1) / 2, Math.abs(x1 - dr.x0) / 2, Math.abs(y1 - dr.y0) / 2, 0, 0, Math.PI * 2);
      else g.rect(Math.min(dr.x0, x1), Math.min(dr.y0, y1), Math.abs(x1 - dr.x0), Math.abs(y1 - dr.y0));
    }
    g.fill();
    const inside = g.getImageData(0, 0, Wd, Hd).data;
    if (pickDirty) renderPick();
    const buf = new Uint8Array(Wd * Hd * 4);
    renderer.readRenderTargetPixels(pickRT, 0, 0, Wd, Hd, buf);
    const S = A.S(), seen = new Uint8Array(S * S); let any = false;
    for (let y = 0; y < Hd; y++) for (let x = 0; x < Wd; x++) {
      if (inside[(y * Wd + x) * 4 + 3] < 128) continue;
      const o = ((Hd - 1 - y) * Wd + x) * 4; if (buf[o + 3] < 192) continue;
      const u = buf[o] * 16 + (buf[o + 1] >> 4), v = (buf[o + 1] & 15) * 256 + buf[o + 2];
      seen[Math.min(S - 1, Math.round(v / 4095 * S)) * S + Math.min(S - 1, Math.round(u / 4095 * S))] = 1; any = true;
    }
    if (!any) { none(); return; }
    A.combineArea(A.seenCanvas(seen, Math.max(1, Math.min(16, Math.ceil(1 / (viewK() * dpr)) + 1))), how);
  }

  function decalFrame(D) {
    const z = new T.Vector3(...D.z).normalize(), x = new T.Vector3(...D.x), y = new T.Vector3();
    x.addScaledVector(z, -x.dot(z)).normalize(); y.crossVectors(z, x);
    const a = (D.rot || 0) * Math.PI / 180, xr = x.clone().multiplyScalar(Math.cos(a)).addScaledVector(y, Math.sin(a)), yr = new T.Vector3().crossVectors(z, xr), at = new T.Vector3(...D.p);
    const scr = v => { const q = v.clone().project(camera); return [(q.x + 1) / 2 * W, (1 - q.y) / 2 * H]; };
    const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => scr(at.clone().addScaledVector(xr, i * D.w / 2).addScaledVector(yr, j * D.h / 2)));
    const mid = scr(at), top = [(c[2][0] + c[3][0]) / 2, (c[2][1] + c[3][1]) / 2], len = Math.hypot(top[0] - mid[0], top[1] - mid[1]) || 1;
    const knob = [top[0] + (top[0] - mid[0]) / len * 26, top[1] + (top[1] - mid[1]) / len * 26];
    return { c, mid, top, knob };
  }
  function decalHandleAt(p) {
    for (const L of A.sels()) {
      if (!L.decal || L.hidden || L.locked) continue;
      const f = decalFrame(L.decal), near = q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 11;
      if (near(f.knob)) return { L, kind: 'rot', f };
      if (f.c.some(near)) return { L, kind: 'size', f };
    }
    return null;
  }
  let boxMemo = { L: null, key: '', box: null };
  function layerScreenBox(L) {
    const { buf, Wd, Hd } = pickPixels();
    const key = pickGen + '|' + [L.x, L.y, L.w, L.h, L.rot, L.skew].join();
    if (boxMemo.L === L && boxMemo.key === key) return boxMemo.box;
    const S = A.S(), a = -(L.rot || 0) * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), tk = Math.tan((L.skew || 0) * Math.PI / 180);
    const hw = Math.abs(L.w) / 2, hh = Math.abs(L.h) / 2, st = Math.max(1, Math.round(2 * dpr));
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let r = 0; r < Hd; r += st) for (let c = 0; c < Wd; c += st) {
      const o = (r * Wd + c) * 4;
      if (buf[o + 3] < 192) continue;
      const dx = (buf[o] * 16 + (buf[o + 1] >> 4)) / 4095 * S - L.x, dy = ((buf[o + 1] & 15) * 256 + buf[o + 2]) / 4095 * S - L.y;
      const Y = dx * sa + dy * ca, X = dx * ca - dy * sa - tk * Y;
      if (X < -hw || X > hw || Y < -hh || Y > hh) continue;
      const sy = Hd - 1 - r;
      if (c < x0) x0 = c; if (c > x1) x1 = c; if (sy < y0) y0 = sy; if (sy > y1) y1 = sy;
    }
    const box = isFinite(x0) ? { x0: x0 / dpr - 4, y0: y0 / dpr - 4, x1: x1 / dpr + 4, y1: y1 / dpr + 4 } : null;
    boxMemo = { L, key, box };
    return box;
  }
  function cameraMoving() { return spin || flying() || !settled() || !!(drag && (drag.mode === 'orbit' || drag.mode === 'pan')); }
  function boxLayers() {
    if (!model || shooting || cameraMoving()) return [];
    return A.sels().filter(L => !L.decal && !L.hidden && !A.fixed(L));
  }
  function layerFrame(L) {
    const b = layerScreenBox(L);
    if (!b) return null;
    const mid = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2];
    return { c: [[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]], mid, top: [mid[0], b.y0], knob: [mid[0], b.y0 - 26] };
  }
  function layerHandleAt(p) {
    const list = boxLayers();
    if (list.length !== 1 || list[0].locked) return null;
    const f = layerFrame(list[0]);
    if (!f) return null;
    const near = q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 11;
    if (near(f.knob)) return { L: list[0], kind: 'rot', f };
    if (f.c.some(near)) return { L: list[0], kind: 'size', f };
    return null;
  }
  function mapTurn(at, p) {
    const q = local(at[0], at[1]) || local(p[0], p[1]);
    if (!q || !q.vr) return 1;
    return q.vr[1] * q.vu[0] - q.vr[0] * q.vu[1] >= 0 ? 1 : -1;
  }
  function drawFrameBox(f, handles) {
    ox.beginPath(); f.c.forEach((q, i) => i ? ox.lineTo(q[0], q[1]) : ox.moveTo(q[0], q[1])); ox.closePath();
    ox.lineWidth = 5; ox.strokeStyle = 'rgba(0,0,0,.6)'; ox.stroke(); ox.lineWidth = 2.2; ox.strokeStyle = '#1e7bff'; ox.stroke();
    if (!handles) return;
    ox.beginPath(); ox.moveTo(f.top[0], f.top[1]); ox.lineTo(f.knob[0], f.knob[1]); ox.lineWidth = 2; ox.stroke();
    ox.fillStyle = '#fff'; ox.lineWidth = 2;
    for (const q of f.c) { ox.beginPath(); ox.rect(q[0] - 6, q[1] - 6, 12, 12); ox.fill(); ox.stroke(); }
    ox.beginPath(); ox.arc(f.knob[0], f.knob[1], 7, 0, Math.PI * 2); ox.fill(); ox.stroke();
  }
  function drawDecalBoxes() {
    const list = shooting ? [] : A.sels().filter(L => L.decal && !L.hidden), layers = boxLayers();
    if (!list.length && !layers.length) return;
    ox.save(); ox.scale(dpr, dpr); ox.lineJoin = 'round';
    for (const L of list) drawFrameBox(decalFrame(L.decal), !L.locked);
    for (const L of layers) { const f = layerFrame(L); if (f) drawFrameBox(f, layers.length === 1 && !L.locked); }
    ox.restore();
  }
  function drawOverlay() {
    ox.setTransform(1, 0, 0, 1, 0, 0);
    ox.clearRect(0, 0, ov.width, ov.height);
    drawDecalBoxes();
    if (drag && drag.mode === 'area') {
      ox.save(); ox.scale(dpr, dpr); ox.lineWidth = 1.2; ox.setLineDash([5, 4]); ox.strokeStyle = '#fff'; ox.beginPath();
      if (A.tool() === 'lasso') drag.pts.forEach((q, i) => i ? ox.lineTo(q[0], q[1]) : ox.moveTo(q[0], q[1]));
      else if (drag.x1 != null) {
        if (A.areaShape() === 'ellipse') ox.ellipse((drag.x0 + drag.x1) / 2, (drag.y0 + drag.y1) / 2, Math.abs(drag.x1 - drag.x0) / 2, Math.abs(drag.y1 - drag.y0) / 2, 0, 0, Math.PI * 2);
        else ox.rect(Math.min(drag.x0, drag.x1), Math.min(drag.y0, drag.y1), Math.abs(drag.x1 - drag.x0), Math.abs(drag.y1 - drag.y0));
      }
      ox.stroke(); ox.lineDashOffset = 4.5; ox.strokeStyle = '#000'; ox.stroke(); ox.restore();
      return;
    }
    if (!hover || !A.BRUSH_TOOLS.has(A.tool())) return;
    const L = local(hover[0], hover[1]);
    if (!L || !L.pxPerDoc) return;
    const r = Math.max(2, A.brush.size / 2 * L.pxPerDoc) * dpr;
    ox.lineWidth = 1.5 * dpr;
    ox.beginPath(); ox.arc(hover[0] * dpr, hover[1] * dpr, r, 0, Math.PI * 2); ox.strokeStyle = 'rgba(255,255,255,.9)'; ox.stroke();
    ox.beginPath(); ox.arc(hover[0] * dpr, hover[1] * dpr, r + 1.5 * dpr, 0, Math.PI * 2); ox.strokeStyle = 'rgba(0,0,0,.6)'; ox.stroke();
  }

  function pos(e) { const r = gl.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }

  function decalHit(L, d) {
    const c = A.paintCan(L);
    if (!c) return false;
    const x = Math.floor(d.x * c.width / A.S()), y = Math.floor(d.y * c.height / A.S());
    if (x < 0 || y < 0 || x >= c.width || y >= c.height) return false;
    return c.getContext('2d').getImageData(x, y, 1, 1).data[3] > 24;
  }

  function topLayerAt(d) {
    return [...A.doc.layers].reverse().find(l => !l.hidden && !l.locked && (l.decal ? decalHit(l, d) : A.hit(l, d.x, d.y)));
  }

  const bakeRT = RT(1, 1);
  const bakeMat = new T.ShaderMaterial({
    side: T.DoubleSide, blending: T.NoBlending,
    uniforms: { dec: { value: null }, dm: { value: new T.Matrix4() }, dir: { value: new T.Vector3() }, dmap: { value: null } },
    vertexShader: 'varying vec3 vW;varying vec3 vN;void main(){vec4 w=modelMatrix*vec4(position,1.0);vW=w.xyz;vN=normalize(mat3(modelMatrix)*normal);gl_Position=vec4(uv.x*2.0-1.0,uv.y*2.0-1.0,0.0,1.0);}',
    fragmentShader: '#include <packing>\nprecision highp float;uniform sampler2D dec;uniform sampler2D dmap;uniform mat4 dm;uniform vec3 dir;varying vec3 vW;varying vec3 vN;void main(){vec4 p=dm*vec4(vW,1.0);if(abs(p.x)>0.5||abs(p.y)>0.5||abs(p.z)>0.5)discard;if(dot(normalize(vN),dir)<0.12)discard;vec2 q=vec2(p.x+0.5,p.y+0.5);float near=unpackRGBAToDepth(texture2D(dmap,q));if(0.5-p.z>near+0.03)discard;gl_FragColor=texture2D(dec,q);}'
  });
  const depthRT = RT(1024, 1024, { minFilter: T.NearestFilter, magFilter: T.NearestFilter });
  const depthMat = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side: T.DoubleSide });
  const projector = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const decTex = new Map(), ray = new T.Raycaster();

  function decalTexture(src) {
    let t = decTex.get(src);
    if (t) return Promise.resolve(t);
    return new Promise((ok, no) => {
      const im = new Image();
      im.onload = () => { t = new T.Texture(im); t.needsUpdate = true; t.anisotropy = 4; decTex.set(src, t); ok(t); };
      im.onerror = () => no(new Error('That picture could not be read.'));
      im.src = A.asset(src);
    });
  }

  function hitWorld(p) {
    const ndc = new T.Vector2(p[0] / W * 2 - 1, 1 - p[1] / H * 2);
    ray.setFromCamera(ndc, camera);
    const h = ray.intersectObjects(meshes.filter(m => m.userData.body), false)[0];
    return h ? { point: h.point, dir: ray.ray.direction.clone() } : null;
  }

  function decalMatrix(D) {
    const z = new T.Vector3(...D.z).normalize(), x = new T.Vector3(...D.x), y = new T.Vector3();
    x.addScaledVector(z, -x.dot(z)).normalize();
    y.crossVectors(z, x);
    const a = (D.rot || 0) * Math.PI / 180, xr = x.clone().multiplyScalar(Math.cos(a)).addScaledVector(y, Math.sin(a)), yr = new T.Vector3().crossVectors(z, xr);
    const at = new T.Vector3(...D.p);
    projector.left = -D.w / 2; projector.right = D.w / 2; projector.top = D.h / 2; projector.bottom = -D.h / 2;
    projector.near = 0; projector.far = D.depth;
    projector.position.copy(at).addScaledVector(z, D.depth / 2);
    projector.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(xr, yr, z));
    projector.updateMatrixWorld(true);
    projector.updateProjectionMatrix();
    const m = new T.Matrix4().makeBasis(xr.clone().multiplyScalar(D.w), yr.clone().multiplyScalar(D.h), z.clone().multiplyScalar(D.depth));
    m.setPosition(at);
    return { inv: m.invert(), z };
  }

  async function bake(L, keep) {
    const D = L.decal, S = A.S();
    if (!D || !model) return;
    const t = await decalTexture(D.src);
    if (bakeRT.width !== S) bakeRT.setSize(S, S);
    const { inv, z } = decalMatrix(D);
    bakeMat.uniforms.dec.value = t;
    bakeMat.uniforms.dm.value.copy(inv);
    bakeMat.uniforms.dir.value.copy(z);
    const gv = ground.visible;
    ground.visible = false;
    scene.overrideMaterial = depthMat;
    renderer.setRenderTarget(depthRT);
    renderer.setClearColor(0xffffff, 1);
    renderer.clear();
    renderer.render(scene, projector);
    scene.overrideMaterial = null;
    bakeMat.uniforms.dmap.value = depthRT.texture;
    const hidden = [];
    for (const g of glassOverlays) if (g.visible) { g.visible = false; hidden.push(g); }
    for (const m of meshes) {
      if (m.userData.body) { m.userData.keep = m.material; m.material = bakeMat; m.userData.cull = m.frustumCulled; m.frustumCulled = false; }
      else if (m.visible) { m.visible = false; hidden.push(m); }
    }
    renderer.setRenderTarget(bakeRT);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(scene, camera);
    const buf = new Uint8Array(S * S * 4);
    renderer.readRenderTargetPixels(bakeRT, 0, 0, S, S, buf);
    renderer.setRenderTarget(null);
    for (const m of meshes) if (m.userData.body) { m.material = m.userData.keep; m.frustumCulled = m.userData.cull; }
    for (const m of hidden) m.visible = true;
    ground.visible = gv;
    const raw = document.createElement('canvas');
    raw.width = raw.height = S;
    raw.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(buf.buffer), S, S), 0, 0);
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const cx = c.getContext('2d');
    for (const [dx, dy] of [[2, 0], [-2, 0], [0, 2], [0, -2], [1, 1], [-1, -1], [1, -1], [-1, 1], [1, 0], [-1, 0], [0, 1], [0, -1]]) cx.drawImage(raw, dx, dy);
    cx.drawImage(raw, 0, 0);
    A.setLive(L, c);
    if (keep) A.keepLive(L);
  }

  function frameAt(hit, wPx, aspect) {
    const depth = camera.position.distanceTo(hit.point);
    const perPx = 2 * depth * Math.tan(camera.fov * Math.PI / 360) / H;
    const w = wPx * perPx, h = w / aspect;
    const right = new T.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
    return { p: hit.point.toArray(), z: hit.dir.clone().negate().toArray(), x: right.toArray(), w, h, depth: Math.max(w, h) * 0.6, rot: 0 };
  }

  function bodyAt(q) { const d = lookup(q[0], q[1]); return d && !d.blocked ? hitWorld(q) : null; }

  async function addDecal(url, name, at, aspect) {
    if (!model) return null;
    let p = at || [W / 2, H / 2], hit = bodyAt(p);
    if (!hit && !at) {
      for (let r = 20; r < Math.min(W, H) / 2 && !hit; r += 20)
        for (let a = 0; a < 12 && !hit; a++) {
          const q = [W / 2 + Math.cos(a * Math.PI / 6) * r, H / 2 + Math.sin(a * Math.PI / 6) * r];
          hit = bodyAt(q);
          if (hit) p = q;
        }
    }
    if (!hit) return null;
    const src = A.addAsset(url);
    const L = A.newPaintLayer(name, { src, ...frameAt(hit, Math.min(280, W * 0.3), aspect || 1) });
    try { await bake(L, true); } catch (e) { A.toast(e.message || String(e)); return null; }
    return L;
  }

  function moveDecal(L, p) {
    const hit = bodyAt(p);
    if (!hit) return false;
    L.decal.p = hit.point.toArray();
    L.decal.z = hit.dir.clone().negate().toArray();
    L.decal.x = new T.Vector3().setFromMatrixColumn(camera.matrixWorld, 0).toArray();
    return true;
  }

  let baking = false, bakeAgain = null;
  function rebake(L, keep) {
    if (baking) { bakeAgain = { L, keep: keep || (bakeAgain && bakeAgain.keep) }; return; }
    baking = true;
    bake(L, keep).catch(() => { }).finally(() => { baking = false; const n = bakeAgain; bakeAgain = null; if (n) rebake(n.L, n.keep); });
  }

  function brushTo(p, pr = 1) {
    const d = lookup(p[0], p[1]);
    if (!d || d.blocked) { drag.lost = true; return; }
    if (drag.lost || !drag.last) { A.strokeJump(d.x, d.y, pr); }
    else {
      const m = lookup((p[0] + drag.lastP[0]) / 2, (p[1] + drag.lastP[1]) / 2);
      const ex = (d.x + drag.last.x) / 2, ey = (d.y + drag.last.y) / 2, span = Math.hypot(d.x - drag.last.x, d.y - drag.last.y);
      const sameIsland = m && !m.blocked && Math.hypot(m.x - ex, m.y - ey) <= Math.max(6, span * 0.2);
      if (sameIsland || span < Math.max(4, A.brush.size * 0.25)) A.strokeTo(d.x, d.y, pr); else A.strokeJump(d.x, d.y, pr);
    }
    drag.lost = false; drag.last = d; drag.lastP = p;
  }

  let picking = false;
  const partBtn = wrap.querySelector('[data-v3=part]');
  partBtn.addEventListener('click', () => {
    if (!model) return;
    picking = !picking;
    partBtn.setAttribute('aria-pressed', picking);
    if (picking) A.toast('Click the part your paint goes on.');
  });
  function pickPart(p) {
    const ndc = new T.Vector2(p[0] / W * 2 - 1, 1 - p[1] / H * 2);
    ray.setFromCamera(ndc, camera);
    const h = ray.intersectObjects(meshes.filter(m => m.visible), false)[0];
    if (!h) { A.toast('Nothing there. Click on the model.'); return; }
    const img = h.object.userData.orig && h.object.userData.orig.map && h.object.userData.orig.map.image;
    const list = img ? meshes.filter(m => m.userData.orig && m.userData.orig.map && m.userData.orig.map.image === img) : [h.object];
    setBody(list);
    try { localStorage.setItem(partKey(), JSON.stringify(list.map(m => meshes.indexOf(m)))); } catch (e) { }
    picking = false; partBtn.setAttribute('aria-pressed', 'false');
    redraw();
    A.toast('Your paint now goes on that part.');
  }

  gl.addEventListener('contextmenu', e => e.preventDefault());
  gl.addEventListener('auxclick', e => e.preventDefault());
  gl.addEventListener('pointerdown', e => {
    if (!model) return;
    gl.setPointerCapture(e.pointerId);
    const p = pos(e), tool = A.tool();
    if (e.button === 1 || (e.button === 2 && e.shiftKey)) { drag = { mode: 'pan', p }; return; }
    if (e.button === 2 || (e.button === 0 && A.space())) { drag = { mode: 'orbit', p, right: e.button === 2 }; return; }
    if (e.button !== 0) return;
    if (picking) { pickPart(p); return; }
    const d0 = lookup(p[0], p[1]), onCar = !!(d0 && !d0.blocked);
    if (e.altKey && ['brush', 'bucket', 'gradient', 'eyedrop'].includes(tool)) { if (onCar) A.pickAt(d0.x, d0.y, tool === 'eyedrop'); return; }
    if (tool === 'clone' && e.altKey) {
      if (onCar) A.cloneAt(d0.x, d0.y);
      return;
    }
    if (A.BRUSH_TOOLS.has(tool)) {
      const d = lookup(p[0], p[1]);
      if (!d || d.blocked) return;
      drag = A.startStroke(d.x, d.y, A.pressOf(e)) ? { mode: 'brush', last: d, lastP: p } : null;
      return;
    }
    if (tool === 'fill' || tool === 'bucket' || tool === 'wand') {
      const d = lookup(p[0], p[1]);
      if (d && !d.blocked) {
        if (tool === 'fill') A.panelFill(d.x, d.y);
        else if (tool === 'bucket') A.bucketFill(d.x, d.y);
        else A.areaWand(d.x, d.y, e.shiftKey ? 'add' : e.altKey ? 'sub' : 'new');
      }
      return;
    }
    if (tool === 'marquee' || tool === 'lasso') {
      drag = { mode: 'area', how: e.shiftKey ? 'add' : e.altKey ? 'sub' : 'new', pts: [p], x0: p[0], y0: p[1] };
      drawOverlay();
      return;
    }
    if (tool === 'select') {
      const lh = layerHandleAt(p);
      if (lh) {
        const L = lh.L, mid = lh.f.mid;
        drag = { mode: 'layerEdit', kind: lh.kind, L, mid, d0: Math.hypot(p[0] - mid[0], p[1] - mid[1]) || 1, a0: Math.atan2(p[1] - mid[1], p[0] - mid[0]), w: L.w, h: L.h, rot: L.rot || 0, turn: mapTurn(mid, p), moved: false };
        return;
      }
      const h = decalHandleAt(p);
      if (h) {
        const D = h.L.decal;
        drag = { mode: 'decalEdit', kind: h.kind, L: h.L, mid: h.f.mid, d0: Math.hypot(p[0] - h.f.mid[0], p[1] - h.f.mid[1]) || 1, a0: Math.atan2(p[1] - h.f.mid[1], p[0] - h.f.mid[0]), w: D.w, h: D.h, depth: D.depth, rot: D.rot || 0, moved: false };
        return;
      }
    }
    if (tool === 'select' && onCar) {
      const L = topLayerAt(d0);
      if (L && L.decal) {
        const sels = A.sels();
        if (e.shiftKey || e.ctrlKey) A.toggle(L); else if (!sels.includes(L)) A.selectLayer(L, !e.altKey);
        drag = { mode: 'decal', L, moved: false }; redraw(); return;
      }
    }
    if (onCar) {
      const r = A.down3d(e, d0, viewK());
      if (r === 'drag') { drag = { mode: 'edit' }; redraw(); return; }
      if (r === 'done') { redraw(); return; }
    }
    drag = { mode: 'orbit', p, p0: p, clear: tool === 'select' && !e.shiftKey && !e.ctrlKey };
  });
  gl.addEventListener('pointermove', e => {
    const p = pos(e);
    hover = p;
    if (!drag) {
      if (A.BRUSH_TOOLS.has(A.tool())) drawOverlay();
      if (A.link) { const d = model ? lookup(p[0], p[1]) : null; A.link(d && !d.blocked ? d : null); }
      return;
    }
    if (drag.mode === 'orbit' && drag.look) {
      cam.yaw -= (p[0] - drag.p[0]) * 0.004;
      cam.pitch = Math.max(-1.45, Math.min(1.45, cam.pitch + (p[1] - drag.p[1]) * 0.004));
      keepInRoom(cam.target.copy(camera.position).addScaledVector(viewDir(cam.yaw, cam.pitch), -cam.dist));
      drag.p = p; place(); return;
    }
    if (drag.mode === 'orbit') {
      cam.yaw -= (p[0] - drag.p[0]) * 0.008;
      cam.pitch = Math.max(-1.45, Math.min(1.45, cam.pitch + (p[1] - drag.p[1]) * 0.008));
      drag.p = p; place(); return;
    }
    if (drag.mode === 'pan') {
      const k = cam.dist * 2 * Math.tan(camera.fov * Math.PI / 360) / H;
      const right = new T.Vector3().setFromMatrixColumn(camera.matrixWorld, 0), up = new T.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
      cam.target.addScaledVector(right, -(p[0] - drag.p[0]) * k).addScaledVector(up, (p[1] - drag.p[1]) * k);
      drag.p = p; place(); return;
    }
    if (drag.mode === 'brush') { brushTo(p, A.pressOf(e)); return; }
    if (drag.mode === 'edit') { const d = lookup(p[0], p[1]); if (d && !d.blocked) A.move3d(e, d); return; }
    if (drag.mode === 'area') {
      if (A.tool() === 'lasso') { const q = drag.pts[drag.pts.length - 1]; if (Math.hypot(p[0] - q[0], p[1] - q[1]) > 2) drag.pts.push(p); }
      else { drag.x1 = p[0]; drag.y1 = p[1]; }
      drawOverlay(); return;
    }
    if (drag.mode === 'decal') {
      if (moveDecal(drag.L, p)) { drag.moved = true; rebake(drag.L, false); }
      return;
    }
    if (drag.mode === 'decalEdit') {
      const D = drag.L.decal;
      if (drag.kind === 'size') { const k = Math.max(0.05, Math.hypot(p[0] - drag.mid[0], p[1] - drag.mid[1]) / drag.d0); D.w = drag.w * k; D.h = drag.h * k; D.depth = drag.depth * k; }
      else { let r = drag.rot - (Math.atan2(p[1] - drag.mid[1], p[0] - drag.mid[0]) - drag.a0) * 180 / Math.PI; if (e.shiftKey) r = Math.round(r / 15) * 15; D.rot = ((r % 360) + 540) % 360 - 180; }
      drag.moved = true; rebake(drag.L, false); drawOverlay();
      return;
    }
    if (drag.mode === 'layerEdit') {
      const L = drag.L;
      if (drag.kind === 'size') { const k = Math.max(0.05, Math.hypot(p[0] - drag.mid[0], p[1] - drag.mid[1]) / drag.d0); L.w = drag.w * k; L.h = drag.h * k; }
      else { let r = drag.rot + drag.turn * (Math.atan2(p[1] - drag.mid[1], p[0] - drag.mid[0]) - drag.a0) * 180 / Math.PI; if (e.shiftKey) r = Math.round(r / 15) * 15; L.rot = Math.round((((r % 360) + 540) % 360 - 180) * 10) / 10; }
      drag.moved = true; A.draw(); A.sync();
      return;
    }
    if (drag.mode === 'move') {
      const d = lookup(p[0], p[1]);
      if (!d || d.blocked) return;
      drag.moved = true;
      for (const s of drag.st) { s.L.x = s.x + d.x - drag.start.x; s.L.y = s.y + d.y - drag.start.y; }
      A.draw(); A.sync();
    }
  });
  function up(e) {
    if (!drag) return;
    if (drag.right) { fly.keys.clear(); fly.fast = false; }
    if (drag.mode === 'edit') { drag = null; A.up3d(e); redraw(); return; }
    if (drag.mode === 'area') { const dr = drag; drag = null; areaUp(dr); drawOverlay(); redraw(); return; }
    if (drag.mode === 'orbit' || drag.mode === 'pan') {
      const p = pos(e), clear = drag.mode === 'orbit' && drag.clear && Math.hypot(p[0] - drag.p0[0], p[1] - drag.p0[1]) < 4 && A.sels().length;
      drag = null;
      if (clear) { A.setSels([]); A.ui(); redraw(); } else drawOverlay();
      return;
    }
    if (drag.mode === 'brush') A.endStroke();
    else if ((drag.mode === 'move' || drag.mode === 'layerEdit') && drag.moved) A.commit();
    else if ((drag.mode === 'decal' || drag.mode === 'decalEdit') && drag.moved) { const L = drag.L; drag = null; bake(L, true).then(() => A.commit()); return; }
    drag = null;
  }
  gl.addEventListener('pointerup', up);
  gl.addEventListener('pointercancel', up);
  gl.addEventListener('dblclick', () => { if (model) { A.dbl3d(); redraw(); } });
  gl.addEventListener('pointerleave', () => { if (!drag) { hover = null; drawOverlay(); if (A.link) A.link(null); } });
  gl.addEventListener('wheel', e => {
    e.preventDefault();
    const dec = A.sels().filter(l => l.decal);
    if (dec.length && (e.ctrlKey || e.altKey)) {
      for (const L of dec) {
        if (e.ctrlKey) { const k = Math.exp(-e.deltaY * 0.0012); L.decal.w *= k; L.decal.h *= k; L.decal.depth *= k; }
        else L.decal.rot = ((L.decal.rot || 0) + (e.deltaY > 0 ? -5 : 5)) % 360;
        rebake(L, false);
      }
      clearTimeout(scaleT); scaleT = setTimeout(() => { for (const L of dec) rebake(L, true); setTimeout(A.commit, 300); }, 400);
      return;
    }
    const sel = A.sels().filter(l => !A.fixed(l));
    if (sel.length && (e.ctrlKey || e.altKey)) {
      if (e.ctrlKey) {
        const k = Math.exp(-e.deltaY * 0.0012);
        for (const L of sel) for (const q of ['w', 'h', ...A.SCALED.filter(q => q !== 'w' && q !== 'h')]) L[q] *= k;
      } else {
        for (const L of sel) L.rot = Math.round((((L.rot + (e.deltaY > 0 ? 5 : -5)) % 360) + 540) % 360 - 180);
      }
      A.draw(); A.sync();
      clearTimeout(scaleT); scaleT = setTimeout(A.commit, 400);
      return;
    }
    if (drag && drag.right) {
      fly.speed = Math.max(0.1, Math.min(8, fly.speed * Math.exp(-e.deltaY * 0.0015)));
      return;
    }
    const zdir = viewDir(cam.yaw, cam.pitch);
    const close = radius * 0.08, far = Math.max(close, roomReach(zdir, radius * 12) * (garageSet.room ? ROOM_ZOOM : 1));
    const want = cam.dist * Math.exp(e.deltaY * 0.0012);
    if (e.deltaY < 0 && want < close) {
      const step = Math.max(cam.dist - want, radius * 0.012 * Math.min(4, -e.deltaY / 25));
      const keep = Math.max(close, cam.dist - step);
      keepInRoom(cam.target.addScaledVector(zdir, -(step - (cam.dist - keep))));
      cam.dist = keep;
    } else {
      const next = Math.max(close, Math.min(want, Math.max(far, cam.dist)));
      const hit = e.deltaY < 0 ? pointAt(pos(e)) : null;
      if (hit) keepInRoom(cam.target.sub(hit).multiplyScalar(next / cam.dist).add(hit));
      cam.dist = next;
    }
    place();
  }, { passive: false });
  function pointAt(p) {
    if (!W || !H) return null;
    ray.setFromCamera(new T.Vector2(p[0] / W * 2 - 1, 1 - p[1] / H * 2), camera);
    const h = ray.intersectObjects(meshes.filter(m => m.visible), false)[0];
    return h ? h.point.clone() : null;
  }
  function startLook() {
    drag.look = true; cam.free = cam.free || camera.fov;
    cam.dist = shown.dist = Math.min(cam.dist, radius * 0.25);
    keepInRoom(cam.target.copy(camera.position).addScaledVector(viewDir(cam.yaw, cam.pitch), -cam.dist));
    shown.at.copy(cam.target);
  }
  addEventListener('keydown', e => {
    if (!on || !drag || !drag.right || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Shift') { fly.fast = true; return; }
    if (!FLY_KEYS[e.code]) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (!drag.look) startLook();
    fly.fast = e.shiftKey;
    fly.keys.add(e.code);
    kick();
  }, true);
  addEventListener('keyup', e => {
    if (e.key === 'Shift') fly.fast = false;
    if (fly.keys.delete(e.code)) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);
  addEventListener('blur', () => { fly.keys.clear(); fly.fast = false; });

  function layerOn(r, sc, cam, geo, mat) { mat.polygonOffset = true; mat.polygonOffsetFactor = -1; mat.polygonOffsetUnits = -4; }
  function layerOff(r, sc, cam, geo, mat) { mat.polygonOffset = false; mat.polygonOffsetFactor = 0; mat.polygonOffsetUnits = 0; }
  function mostlyEnclosed(at) {
    let dark = 0;
    for (let i = 0; i < at.count; i++) if (at.array[i * 2] < 0.3) dark++;
    return dark > at.count / 2;
  }
  function markLayers(list) {
    const main = list.reduce((a, b) => (!a || b.geometry.attributes.position.count > a.geometry.attributes.position.count ? b : a), null);
    for (const m of meshes) {
      const layer = !!main && m !== main && list.includes(m) && !m.userData.inside;
      m.userData.layer = layer;
      m.onBeforeRender = layer ? layerOn : () => {};
      m.onAfterRender = layer ? layerOff : () => {};
    }
  }
  function setBody(list) {
    for (const m of meshes) { m.userData.body = false; m.material = m.userData.orig; }
    for (const m of list) { m.userData.body = true; m.material = bodyMat; }
    markLayers(list);
    setBodyGlass(list);
    pickDirty = true;
    applyLook();
  }

  const partKey = () => 'liveryshop-part:' + loadedKey;

  const holes = new WeakMap();
  function seeThrough(img) {
    if (holes.has(img)) return holes.get(img);
    let r = false;
    try {
      const s = Math.min(1024, img.width), t = Math.max(1, Math.round(img.height * s / img.width)), c = document.createElement('canvas');
      c.width = s; c.height = t;
      const x = c.getContext('2d');
      x.drawImage(img, 0, 0, s, t);
      const d = x.getImageData(0, 0, s, t).data;
      let clear = 0;
      for (let i = 3; i < d.length; i += 4) if (d[i] < 128) clear++;
      const f = clear / (s * t);
      r = f > 0.0005 && f < 0.98;
    } catch (e) { }
    holes.set(img, r);
    return r;
  }
  const alphaPixels = new Map();
  function alphaOf(img) {
    let a = alphaPixels.get(img);
    if (a) return a;
    const c = document.createElement('canvas');
    c.width = c.height = 512;
    const x = c.getContext('2d');
    x.drawImage(img, 0, 0, 512, 512);
    a = x.getImageData(0, 0, 512, 512).data;
    alphaPixels.set(img, a);
    return a;
  }
  const GLASS_CURVE = 3;
  function glassy(m, map) {
    try {
      const uv = m.geometry.attributes.uv, idx = m.geometry.index;
      if (!uv) return false;
      const a = alphaOf(map.image), tris = (idx ? idx.count : uv.count) / 3, step = Math.max(1, Math.floor(tris / 3000));
      let part = 0, all = 0;
      for (let t = 0; t < tris; t += step) {
        let u = 0, v = 0;
        for (let j = 0; j < 3; j++) { const k = idx ? idx.getX(t * 3 + j) : t * 3 + j; u += uv.getX(k) / 3; v += uv.getY(k) / 3; }
        u -= Math.floor(u); v -= Math.floor(v);
        if (map.flipY) v = 1 - v;
        const al = a[(Math.min(511, Math.floor(v * 512)) * 512 + Math.min(511, Math.floor(u * 512))) * 4 + 3];
        if (al >= 8 && al < 248) part++;
        all++;
      }
      return all > 0 && part / all > 0.3;
    } catch (e) { return false; }
  }
  function makeGlass(mat, band) {
    const glass = mat.clone();
    glass.transparent = true; glass.alphaTest = 0; glass.depthWrite = false;
    glass.roughness = Math.min(glass.roughness, 0.06); glass.metalness = 0; glass.normalMap = null;
    glass.blending = T.CustomBlending; glass.blendSrc = T.OneFactor; glass.blendDst = T.OneMinusSrcAlphaFactor;
    glass.userData.occ = false;
    glass.onBeforeCompile = sh => {
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <tonemapping_fragment>', (band ? 'if ( diffuseColor.a >= 0.5 || diffuseColor.a < 0.02 ) discard;\n' : '') + 'float glassA = pow( diffuseColor.a, ' + GLASS_CURVE.toFixed(1) + ' );\ngl_FragColor = vec4( min( ( reflectedLight.directDiffuse + reflectedLight.indirectDiffuse ) * glassA + reflectedLight.indirectSpecular + totalEmissiveRadiance, vec3( 64.0 ) ), glassA );\n#include <tonemapping_fragment>');
    };
    glass.customProgramCacheKey = () => band ? 'clearGlassBand5' : 'clearGlass5';
    return glass;
  }
  function setBodyGlass(list) {
    for (const g of glassOverlays) { if (g.parent) g.parent.remove(g); g.material.dispose(); }
    glassOverlays = [];
    bodyGlassU.bodyGlassOn.value = 0;
    const orig = list.length && list[0].userData.orig, map = orig && orig.map;
    if (!map || !map.image || !seeThrough(map.image)) { orderGlass(); return; }
    bodyGlassU.bodyGlassMap.value = map;
    bodyGlassU.bodyGlassOn.value = 1;
    const glass = makeGlass(orig, true);
    for (const m of list) {
      const g = new T.Mesh(m.geometry, glass);
      g.castShadow = false; g.receiveShadow = true;
      m.add(g);
      glassOverlays.push(g);
    }
    orderGlass();
  }
  function orderGlass() {
    const panes = meshes.filter(m => m.userData.glass).concat(glassOverlays);
    const size = m => m.geometry.attributes.position ? m.geometry.attributes.position.count : 0;
    panes.sort((a, b) => size(b) - size(a));
    panes.forEach((m, i) => { m.renderOrder = i + 1; });
  }
  function cutOut(m, isBody) {
    const mat = m.userData.orig, map = mat && mat.map;
    if (!map || !map.image) return;
    if (!isBody && (mat.transparent || glassy(m, map))) {
      const glass = makeGlass(mat, false);
      m.material = m.userData.orig = glass;
      m.userData.glass = true;
      m.castShadow = false;
      m.userData.depthMat = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side: T.DoubleSide, map, alphaTest: 0.9 });
    } else {
      if (!seeThrough(map.image)) return;
      mat.alphaTest = 0.5; mat.transparent = false; mat.needsUpdate = true;
      m.userData.depthMat = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side: T.DoubleSide, map, alphaTest: 0.5 });
    }
    m.userData.pick = new T.ShaderMaterial({
      side: T.DoubleSide, blending: T.NoBlending, uniforms: { map: { value: map } },
      vertexShader: 'varying vec2 vU;void main(){vU=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
      fragmentShader: 'uniform sampler2D map;varying vec2 vU;void main(){if(texture2D(map,vU).a<0.5)discard;gl_FragColor=vec4(0.0,0.0,0.0,0.5);}'
    });
  }

  function findBody(root) {
    const groups = new Map(), livery = new Set();
    root.traverse(o => {
      if (!o.isMesh) return;
      meshes.push(o);
      o.userData.orig = o.material;
      const img = o.material && o.material.map && o.material.map.image;
      const n = o.geometry.attributes.position ? o.geometry.attributes.position.count : 0;
      if (img && img.width === img.height && img.width >= 1024) {
        groups.set(img, (groups.get(img) || 0) + n);
        if (/^R8G8B8A8/.test(o.material.userData.sourceFormat || '')) livery.add(img);
      }
    });
    let best = null, most = 0;
    const paintSize = [...groups.keys()].some(i => i.width === 2048);
    const liveryOnly = [...livery].some(i => !paintSize || i.width === 2048);
    for (const [img, n] of groups) if ((!paintSize || img.width === 2048) && (!liveryOnly || livery.has(img)) && n > most) { most = n; best = img; }
    let body = meshes.filter(m => best && m.material.map && m.material.map.image === best);
    if (!body.length && meshes.length) body = [meshes.reduce((a, b) => (a.geometry.attributes.position.count >= b.geometry.attributes.position.count ? a : b))];
    try {
      const saved = JSON.parse(localStorage.getItem(partKey()) || 'null');
      if (Array.isArray(saved) && saved.length && saved.every(i => Number.isInteger(i) && i >= 0 && i < meshes.length)) body = saved.map(i => meshes[i]);
    } catch (e) { }
    for (const m of meshes) { m.castShadow = true; m.receiveShadow = true; }
    for (const m of meshes) if (m.material) { m.material.side = T.DoubleSide; if (m.material.metalness > 0.5 && !m.material.metalnessMap) m.material.metalness = 0.1; }
    for (const m of meshes) cutOut(m, body.includes(m));
    for (const m of body) { m.userData.body = true; m.material = bodyMat; }
    wheelMats = findWheels(root, body);
    wheelHex = undefined;
    syncWheel();
    markLayers(body);
    occPrep();
    setBodyGlass(body);
  }

  function clear() {
    if (!model) return;
    scene.remove(model);
    while (shadowProxy.children.length) shadowProxy.remove(shadowProxy.children[0]);
    model.traverse(o => {
      if (!o.isMesh) return;
      o.geometry.dispose();
      if (o.userData.pick) o.userData.pick.dispose();
      const m = o.userData.orig || o.material;
      if (m && m !== bodyMat) { for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap']) if (m[k]) m[k].dispose(); m.dispose(); }
    });
    model = null; meshes = []; wheelParts = []; wheelMats = []; clearTimeout(wheelSwapT);
  }

  function upright(root) {
    root.updateMatrixWorld(true);
    const box = new T.Box3().setFromObject(root), size = box.getSize(new T.Vector3()), c = box.getCenter(new T.Vector3());
    const axes = ['x', 'y', 'z'], len = axes.reduce((a, b) => size[b] > size[a] ? b : a), rest = axes.filter(a => a !== len);
    const off = a => Math.abs(c[a]) / Math.max(size[a], 1e-6);
    const side = off(rest[0]) <= off(rest[1]) ? rest[0] : rest[1], up = side === rest[0] ? rest[1] : rest[0];
    if (off(side) > 0.06 || off(up) < 0.12) return;
    const dir = new T.Vector3();
    dir[up] = box.max[up] >= -box.min[up] ? 1 : -1;
    if (up === 'y' && dir.y > 0) return;
    root.quaternion.premultiply(new T.Quaternion().setFromUnitVectors(dir, new T.Vector3(0, 1, 0)));
    root.updateMatrixWorld(true);
  }
  function level(root) {
    root.updateMatrixWorld(true);
    const all = new T.Box3().setFromObject(root), cx = (all.min.x + all.max.x) / 2, len = all.max.x - all.min.x, front = [], rear = [];
    root.traverse(o => {
      if (!o.isMesh) return;
      const b = new T.Box3().setFromObject(o), s = b.getSize(new T.Vector3()), c = b.getCenter(new T.Vector3());
      if (s.y < 0.3 || s.y > 1.2 || Math.abs(s.x - s.y) > s.y * 0.15 || s.z > s.y * 0.7 || b.min.y > all.min.y + s.y * 0.25) return;
      if (Math.abs(c.x - cx) < len * 0.15) return;
      (c.x < cx ? rear : front).push({ x: c.x, y: b.min.y });
    });
    if (!front.length || !rear.length) return;
    const lowF = front.reduce((a, b) => b.y < a.y ? b : a), lowR = rear.reduce((a, b) => b.y < a.y ? b : a);
    const ang = Math.atan((lowF.y - lowR.y) / (lowR.x - lowF.x));
    if (Math.abs(ang) < 0.0005 || Math.abs(ang) > 0.09) return;
    root.quaternion.premultiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), ang));
    root.updateMatrixWorld(true);
  }
  let loadSeq = 0, loadedKey = null, busyWait = false, envReady = false, busyTimer = 0;
  const busyTip = busy.querySelector('.v3busyTip'), firstLoadKey = 'liveryshop-3d-loaded';
  const busyLabel = busy.querySelector('.v3busyCard>span'), busyBar = busy.querySelector('.v3busyBar'), busyFill = busyBar.querySelector('i');
  let busyAt = 0;
  function busyStep(text, frac) {
    busyLabel.textContent = text;
    busyAt = Math.max(busyAt, Math.min(1, frac));
    busyBar.classList.add('on');
    busyFill.style.width = (busyAt * 100).toFixed(1) + '%';
  }
  function seenLoad() { try { return !!localStorage.getItem(firstLoadKey); } catch (e) { return true; } }
  function busyStart() { busyTip.classList.toggle('hidden', seenLoad()); busyAt = 0; busyStep('Opening the 3D model…', 0.02); busy.classList.remove('hidden'); }
  const paintNow = () => new Promise(ok => requestAnimationFrame(() => setTimeout(ok, 0)));
  async function readModel(url) {
    const r = await fetch(url, { cache: 'no-store' });
    if (!r.ok) return null;
    const total = +r.headers.get('Content-Length') || 0;
    if (!r.body || !total) return r.arrayBuffer();
    const reader = r.body.getReader(), chunks = [];
    let got = 0, told = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value); got += value.length;
      const now = performance.now();
      if (now - told > 50) { told = now; busyStep('Opening the 3D model…', 0.02 + 0.2 * Math.min(1, got / total)); }
    }
    const out = new Uint8Array(got);
    let at = 0;
    for (const c of chunks) { out.set(c, at); at += c.length; }
    return out.buffer;
  }
  let warming = false, warmedFor = null;
  function matSig(m) {
    const t = m.material;
    if (!t) return '';
    const maps = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap', 'alphaMap', 'bumpMap', 'lightMap', 'envMap', 'clearcoatNormalMap'].map(k => t[k] ? 1 : 0).join('');
    const a = m.geometry.attributes;
    return [t.type, maps, t.side, t.transparent, t.alphaTest > 0, t.vertexColors, t.flatShading, t.clearcoat > 0, t.transmission > 0, t.customProgramCacheKey ? t.customProgramCacheKey() : '', String(t.onBeforeCompile), JSON.stringify(t.defines || {}), !!a.tangent, !!a.color, !!a.uv1].join('|');
  }
  async function warmShaders() {
    const car = model;
    if (!car || warmedFor === car) return;
    if (warming) { setTimeout(warmShaders, 50); return; }
    if (!on || !W) { warmedFor = car; render(); return; }
    warming = true; warmedFor = car;
    const vis = meshes.filter(m => m.visible), groups = new Map();
    for (const m of vis) { const k = matSig(m); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(m); }
    const steps = [[], ...groups.values()];
    let last = performance.now();
    try {
      for (let i = 0; i < steps.length; i++) {
        if (model !== car) return;
        const only = new Set(steps[i]);
        for (const m of vis) m.visible = only.has(m);
        shadowsDirty = true;
        const stepAt = performance.now();
        drawFrame();
        if (performance.now() - stepAt > 400) busyTip.classList.remove('hidden');
        if (performance.now() - last > 40) {
          busyStep('Preparing the materials…', 0.36 + 0.54 * (i + 1) / steps.length);
          await paintNow();
          last = performance.now();
        }
      }
    } finally {
      for (const m of vis) m.visible = true;
      pickDirty = true; kKey = ''; texDirty = true;
      warming = false;
    }
    if (model !== car) return;
    if (garageSet.group) { busyStep('Lighting the car…', 0.92); await paintNow(); if (model !== car) return; captureEnv(); }
    else render();
  }
  function busyDone() { if (model && busyWait && loadAt) { perfInfo.car = loadedKey || ''; perfInfo.loadMs = Math.round(performance.now() - loadAt); perfInfo.firstLoad = !seenLoad(); loadAt = 0; perfSend(true); } if (model && busyWait) { try { localStorage.setItem(firstLoadKey, '1'); } catch (e) { } } busyWait = false; clearTimeout(busyTimer); busy.classList.add('hidden'); }
  function busyCheck() { if (model && (!garageSet.kind || (garageSet.group && envReady))) busyDone(); }
  async function load() {
    const seq = ++loadSeq;
    const car = A.carKey();
    loadedKey = car;
    wrap.querySelector('.v3none').textContent = `No 3D model for ${what()} yet.`;
    picking = false; partBtn.setAttribute('aria-pressed', 'false');
    wrap.querySelector('.v3car').textContent = A.carName();
    clear();
    render();
    if (roomReady() && !garageSet.group) needSets().then(() => roomData()).catch(() => { });
    await syncModels(car);
    if (seq !== loadSeq) return;
    const key = modelKey(car);
    loadedKey = key;
    renderVariants();
    let buf = null;
    if (key === car) try { buf = await A.kv('car3d:' + key); } catch (e) { }
    if (seq !== loadSeq) return;
    offer(null, key);
    if (!buf) {
      const st = await A.modelState(key);
      if (seq !== loadSeq) return;
      if (st && st.state === 'ready') {
        busyStart();
        try { buf = await readModel(st.url); } catch (e) { }
        if (seq !== loadSeq) return;
        if (!buf) busy.classList.add('hidden');
      } else offer(st, key);
    }
    empty.classList.toggle('hidden', !!buf);
    if (!buf) { ox.clearRect(0, 0, ov.width, ov.height); renderer.clear(); return; }
    if (busy.classList.contains('hidden')) busyStart();
    busyStep('Reading the car…', 0.24);
    loadAt = performance.now();
    busyWait = true; envReady = false;
    clearTimeout(busyTimer);
    busyTimer = setTimeout(busyDone, 120000);
    await paintNow();
    if (seq !== loadSeq) return;
    new T.GLTFLoader().parse(buf, '', async gltf => {
      if (seq !== loadSeq) return;
      try { await useShineMaps(gltf); } catch (e) { }
      if (seq !== loadSeq) return;
      model = gltf.scene;
      model.traverse(o => { if (!o.isMesh) return; const a = gltf.parser.associations.get(o.material); o.userData.gltfMat = a && Number.isInteger(a.materials) ? a.materials : -1; });
      upright(model);
      level(model);
      findBody(model);
      scene.add(model);
      texDirty = true;
      resize();
      frame();
      syncProxy();
      applyLook();
      if (garageSet.kind && !garageSet.group) busyStep('Building the showroom…', 0.32);
      else warmShaders();
    }, err => {
      busyDone();
      empty.classList.remove('hidden');
      A.toast('That 3D model could not be read: ' + (err && err.message || err));
    });
  }

  function shineFromRed(sh) { sh.fragmentShader = sh.fragmentShader.replace('texelMetalness.b', 'texelMetalness.r'); }
  function blankShine(tex) {
    const img = tex && tex.image;
    if (!img || !img.width) return false;
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(img, 0, 0, 64, 64);
    const d = x.getImageData(0, 0, 64, 64).data;
    for (let i = 0; i < d.length; i += 4) if (d[i] > 2) return false;
    return true;
  }
  async function useShineMaps(gltf) {
    const maps = new Map(), uses = [];
    gltf.scene.traverse(o => {
      if (!o.isMesh || !o.material || !o.material.isMeshStandardMaterial) return;
      const m = o.material, regs = m.userData && m.userData.sourcePixelShaderTextureRegisters, shine = regs && regs['2'];
      if (!regs || !regs['0'] || !shine || typeof shine.texture !== 'number' || shine.width !== shine.height || shine.width < 64) return;
      if (!maps.has(shine.texture)) maps.set(shine.texture, gltf.parser.getDependency('texture', shine.texture));
      uses.push([m, shine.texture]);
    });
    const loaded = new Map();
    await Promise.all([...maps].map(([k, p]) => p.then(t => loaded.set(k, t))));
    if ([...loaded.values()].every(blankShine)) return;
    for (const [m, k] of uses) {
      m.roughnessMap = loaded.get(k); m.metalnessMap = loaded.get(k); m.roughness = 1; m.metalness = 1;
      m.onBeforeCompile = shineFromRed; m.customProgramCacheKey = () => 'shineR';
      m.needsUpdate = true;
    }
  }

  const what = k => { k = k || A.carKey(); if (k.includes('.') && k.split('.')[0] === A.carKey()) return 'this variant'; return k === A.carKey() ? 'this car' : '“' + A.carName(k) + '”'; };

  let menuList = [], menuClasses = [], menuError = null, menuPick = null;
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const label = k => { const n = A.carName(k), m = menuList.find(x => x.key === k); return n && n !== 'Car' ? n : (m && m.name) || k; };
  const byName = (a, b) => label(a.key).localeCompare(label(b.key));
  function closeMenu() { menu.classList.add('hidden'); menuPick = null; }
  let menuQuery = '';
  async function openMenu() {
    menuPick = null; menuQuery = '';
    menu.innerHTML = '<h3>3D car</h3>';
    menu.classList.remove('hidden');
    const r = await A.models();
    menuList = (r && r.list) || []; menuClasses = (r && r.classes) || []; menuError = r && r.error;
    models = menuList; modelsCar = A.carKey(); renderVariants();
    if (!menu.classList.contains('hidden') && !menuPick) renderMenu();
  }
  function getLabel(m) { return m.state === 'downloading' ? `Downloading… ${m.total > 0 ? Math.floor(100 * m.done / m.total) : 0}%` : `Download (${mb(m.size || 0)})`; }
  function renderMenu() {
    let lists = menu.querySelector('.v3find') && menu.querySelector('.v3lists');
    if (!lists) {
      menu.innerHTML = '<div class="v3mhead"><h3>3D car</h3><label class="v3find"><svg viewBox="0 0 18 18" aria-hidden="true"><circle cx="7.5" cy="7.5" r="5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M11.5 11.5l4 4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg><input type="search" aria-label="Search" spellcheck="false"></label></div><div class="v3lists"></div>';
      lists = menu.querySelector('.v3lists');
      const find = menu.querySelector('.v3find input');
      find.value = menuQuery;
      find.addEventListener('input', () => { menuQuery = find.value; renderMenu(); });
      requestAnimationFrame(() => find.focus());
    }
    const q = menuQuery.trim().toLowerCase(), hit = m => !q || label(m.key).toLowerCase().includes(q) || m.key.toLowerCase().includes(q) || String(m.cls || '').toLowerCase().includes(q);
    const cars = menuList.filter(m => !m.variant), cur = A.carKey(), ready = cars.filter(m => m.state === 'ready'), have = ready.filter(hit), get = cars.filter(m => m.state !== 'ready' && hit(m));
    const tpl = A.templates && A.templates();
    const haveCard = m => `<div class="v3row v3have" role="button" tabindex="0" data-pick="${esc(m.key)}" aria-current="${m.key === cur}"><b>${esc(label(m.key))}</b><span class="v3foot"><span class="v3sz">${mb(m.size || 0)}</span>${tpl ? `<label class="v3t"><input type="checkbox" data-tplcar="${esc(m.key)}"${withTemplate(m.key) ? ' checked' : ''}>iRacing template</label>` : ''}</span></div>`;
    const getCard = m => `<div class="v3row v3get"><b>${esc(label(m.key))}</b><button class="btn" data-get="${esc(m.key)}"${m.state === 'downloading' ? ' disabled' : ''}>${getLabel(m)}</button></div>`;
    lists.innerHTML = (have.length ? '<div class="v3part">On this PC</div>' + byClass(have, haveCard) : ready.length ? '' : '<div class="v3part">On this PC</div><p class="note">No models downloaded yet.</p>')
      + (get.length ? '<div class="v3part">Download</div>' + byClass(get, getCard) : '')
      + (menuError ? `<p class="note">${esc(menuError)}</p>` : '');
  }
  function byClass(list, card) {
    const order = menuClasses.length ? menuClasses : [...new Set(list.map(m => m.cls || 'Other'))];
    const rank = c => { const i = order.indexOf(c || 'Other'); return i < 0 ? order.length : i; };
    const groups = new Map();
    for (const m of [...list].sort((a, b) => rank(a.cls) - rank(b.cls) || byName(a, b))) {
      const c = m.cls || 'Other';
      if (!groups.has(c)) groups.set(c, []);
      groups.get(c).push(m);
    }
    return [...groups].map(([c, ms]) => `<div class="v3sec">${esc(c)}</div><div class="v3grid">${ms.map(card).join('')}</div>`).join('');
  }
  async function showCarChoices() {
    const key = menuPick, all = await A.versions();
    if (menuPick !== key) return;
    const row = x => `<button class="v3ver" data-ver="${x.id}">${x.thumb ? `<img src="${esc(x.thumb)}" alt="">` : '<i></i>'}<span><b>${esc(x.name)}</b><small>${esc(x.date || '')}</small></span></button>`;
    const mine = all.filter(x => x.car === key), other = all.filter(x => !x.car);
    menu.innerHTML = `<h3>${esc(label(key))}</h3><div class="v3acts"><button class="btn primary" data-keep>Keep this design</button><button class="btn" data-new>Start a new design</button></div><div class="v3lists v3vers">`
      + (mine.length ? '<div class="v3sec">Saved versions</div><div class="v3grid">' + mine.map(row).join('') + '</div>' : '')
      + (other.length ? '<div class="v3sec">Other versions</div><div class="v3grid">' + other.map(row).join('') + '</div>' : '') + '</div>';
    menu.versions = all;
  }
  const tplPref = 'livrea.modelTemplates';
  function tplOff() { try { return JSON.parse(localStorage.getItem(tplPref) || '{}') || {}; } catch (e) { return {}; } }
  function withTemplate(key) { const off = tplOff(); return !off[key || A.carKey()]; }
  menu.addEventListener('change', e => {
    const box = e.target.closest('[data-tplcar]');
    if (!box) return;
    const off = tplOff();
    if (box.checked) delete off[box.dataset.tplcar]; else off[box.dataset.tplcar] = true;
    try { localStorage.setItem(tplPref, JSON.stringify(off)); } catch (err) { }
  });
  function pickCar(key) {
    if (key !== A.carKey()) A.setCar(key, label(key));
    if (withTemplate(key) && A.loadTemplate) A.loadTemplate();
    menuPick = key;
    showCarChoices();
  }
  menu.addEventListener('click', async e => {
    if (e.target.closest('.v3t')) return;
    const card = e.target.closest('[data-pick]');
    if (card) { pickCar(card.dataset.pick); return; }
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.get) {
      const key = b.dataset.get, m = menuList.find(x => x.key === key);
      if (m) { m.state = 'downloading'; m.done = 0; m.total = m.size || 0; renderMenu(); }
      const r = await A.modelGet(key);
      if (r && r.error) { A.toast(r.error); const l = await A.models(); menuList = (l && l.list) || menuList; if (!menuPick && !menu.classList.contains('hidden')) renderMenu(); return; }
      if (m) m.state = 'ready';
      if (!menu.classList.contains('hidden') && !menuPick) pickCar(key);
      else if (key === loadedKey) load();
      return;
    }
    if (b.hasAttribute('data-keep')) { closeMenu(); return; }
    if (b.hasAttribute('data-new')) { closeMenu(); A.newDesign(); return; }
    if (b.dataset.ver) {
      const x = (menu.versions || []).find(v => String(v.id) === b.dataset.ver);
      if (!x) return;
      if (!b.dataset.sure) { b.dataset.sure = '1'; b.querySelector('small').textContent = 'Replace current?'; return; }
      closeMenu();
      await A.openVersion(x);
      if (withTemplate() && A.loadTemplate) A.loadTemplate();
    }
  });
  menu.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Escape') closeMenu();
    else if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-pick]')) { e.preventDefault(); pickCar(e.target.dataset.pick); }
  });
  menu.addEventListener('pointerdown', e => e.stopPropagation());
  document.addEventListener('pointerdown', e => { if (!menu.classList.contains('hidden') && !e.target.closest('[data-v3=load]')) closeMenu(); });
  for (const b of wrap.querySelectorAll('[data-v3=load]')) b.addEventListener('click', () => { if (menu.classList.contains('hidden')) openMenu(); else closeMenu(); });

  function placeLayer(L, at) {
    if (!model) return false;
    let p = at || [W / 2, H / 2], info = local(p[0], p[1]);
    if (!info && !at) {
      for (let r = 20; r < Math.min(W, H) / 2 && !info; r += 20)
        for (let a = 0; a < 12 && !info; a++) { const q = [W / 2 + Math.cos(a * Math.PI / 6) * r, H / 2 + Math.sin(a * Math.PI / 6) * r]; info = local(q[0], q[1]); if (info) p = q; }
    }
    if (!info) return false;
    L.x = info.at.x; L.y = info.at.y;
    if (info.vr) {
      const rot = Math.atan2(info.vr[1], info.vr[0]) * 180 / Math.PI;
      L.rot = Math.round(rot * 10) / 10;
      const a = rot * Math.PI / 180, upX = Math.sin(a), upY = -Math.cos(a);
      if (info.vu[0] * upX + info.vu[1] * upY < 0) L.fy = !L.fy;
      if (L.type === 'image' || L.type === 'text') {
        const want = Math.min(260, W * 0.3) / info.pxPerDoc, k = want / Math.max(L.w, L.h);
        if (k < 1) { L.w *= k; L.h *= k; }
      }
    }
    return true;
  }

  function set(v) {
    on = v;
    wrap.classList.toggle('on', v);
    stage.classList.toggle('is3d', v);
    if (v) { resize(); checkSoftware(); if (!loadedKey || loadedKey.split('.')[0] !== A.carKey()) load(); else { texDirty = true; render(); } } else { hover = null; drag = null; if (A.link) A.link(null); }
  }

  document.getElementById('carDir')?.addEventListener('change', () => { if (on) load(); });

  applyLook();

  return {
    get on() { return on; },
    resize: () => { if (on) resize(); },
    set, redraw, frame, placeLayer, addDecal, rebake,
    blenderProgress(m) { if (blendBusy) blenderStatus(String(m.text || '')); },
    progress(m) {
      if (m.key === 'showroom-scene' && blendBusy && m.total > 0) jobStep(`Getting the showroom for Blender… ${Math.floor(100 * m.done / m.total)}%`, 0.03 + 0.14 * m.done / m.total);
      if (m.key === ROOM_KEY && m.total > 0) { roomBtn.disabled = true; roomBtn.textContent = `Downloading… ${Math.floor(100 * m.done / m.total)}%`; }
      if (m.key === dlKey && m.total > 0) { dlBtn.disabled = true; dlBtn.textContent = `Downloading… ${Math.floor(100 * m.done / m.total)}%`; }
      const x = menuList.find(y => y.key === m.key);
      if (x) { x.state = 'downloading'; x.done = m.done; x.total = m.total; const b = menu.querySelector(`[data-get="${CSS.escape(m.key)}"]`); if (b) b.textContent = getLabel(x); }
      const v = models.find(y => y.key === m.key && y.variant);
      if (v) { v.state = 'downloading'; v.done = m.done; v.total = m.total; const o = [...variantSel.options].find(o => o.value === m.key); if (o) o.textContent = variantText(v); }
    },
    dropPoint(e) { const r = gl.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
  };
};
