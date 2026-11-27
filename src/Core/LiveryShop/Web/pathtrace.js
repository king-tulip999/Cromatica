window.LiveryPathTrace = function (T, renderer) {
  const STILL_MS = 120, MAX_SAMPLES = 768, FADE_FROM = 3, FADE_TO = 10;
  let lib = null, tracer = null, ptScene = null, lights = [], building = null, built = null, failed = null;
  let camKey = '', movedAt = 0, lightKey = '', paintVersion = -1, paintAt = 0, paintPending = false, cellMat = null;
  const blendScene = new T.Scene(), blendCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const blendMat = new T.ShaderMaterial({
    uniforms: { src: { value: null }, opacity: { value: 0 } }, depthTest: false, depthWrite: false, transparent: true, blending: T.NormalBlending, toneMapped: false,
    vertexShader: 'varying vec2 vU;void main(){vU=uv;gl_Position=vec4(position.xy,0.0,1.0);}',
    fragmentShader: 'uniform sampler2D src;uniform float opacity;varying vec2 vU;void main(){vec4 c=texture2D(src,vU);gl_FragColor=vec4(c.rgb,opacity*min(c.a,1.0));}'
  });
  const blendQuad = new T.Mesh(new T.PlaneGeometry(2, 2), blendMat);
  blendQuad.frustumCulled = false;
  blendScene.add(blendQuad);

  async function load() {
    if (lib) return lib;
    lib = await import('./three/addons/pathtracer/three-gpu-pathtracer.js');
    const warn = console.warn;
    console.warn = () => { };
    try { tracer = new lib.WebGLPathTracer(renderer); } finally { console.warn = warn; }
    const mat = tracer._pathTracer.material;
    mat.fragmentShader = mat.fragmentShader.replace('gl_FragColor.rgb += ( surf.emission * state.throughputColor );', 'if ( state.firstRay || state.transmissiveRay ) gl_FragColor.rgb += ( surf.emission * state.throughputColor );');
    mat.needsUpdate = true;
    tracer.renderToCanvas = false;
    tracer.rasterizeScene = false;
    tracer.renderDelay = 0;
    tracer.minSamples = 0;
    tracer.fadeDuration = 0;
    tracer.bounces = 6;
    tracer.transmissiveBounces = 4;
    tracer.filterGlossyFactor = 0.5;
    tracer.textureSize.set(2048, 2048);
    tracer.tiles.set(2, 2);
    return lib;
  }

  function place(src, dst) {
    dst.matrixAutoUpdate = false;
    dst.matrix.copy(src.matrixWorld);
    dst.matrixWorld.copy(src.matrixWorld);
  }
  function lifted(geometry, by) {
    const n = geometry.attributes.normal;
    if (!n) return geometry;
    const g = geometry.clone(), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * by, p.getY(i) + n.getY(i) * by, p.getZ(i) + n.getZ(i) * by);
    return g;
  }
  function shown(o) { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; }
  function carMaterial(o) {
    const m = o.material;
    if (!m || Array.isArray(m)) return null;
    if (!m.isMeshStandardMaterial) return null;
    if (m.clearcoat > 0) {
      const c = m.clone();
      c.roughness = Math.min(m.roughness, m.clearcoatRoughness + (m.roughness - m.clearcoatRoughness) * (1 - m.clearcoat));
      c.clearcoat = 0;
      return c;
    }
    if (m.customProgramCacheKey && m.customProgramCacheKey() === 'shineR') {
      const c = m.clone();
      c.metalnessMap = null;
      c.metalness = 0;
      return c;
    }
    return m;
  }

  async function build(car, room, pathLights, cells) {
    let parts = 0, mats = 0;
    car.traverse(o => { if (o.isMesh && shown(o)) { parts++; mats = (mats * 31 + (o.material ? o.material.id : 0)) % 1000000007; } });
    const key = [car.uuid, room.uuid, parts, mats].join('|');
    if (built === key && tracer) return true;
    if (failed === key) return false;
    if (building) return building.then(() => built === key, () => false);
    building = (async () => {
      await load();
      car.updateMatrixWorld(true);
      room.updateMatrixWorld(true);
      const s = new T.Scene();
      room.traverse(o => {
        if (!o.isMesh || o.userData.ptSkip || !o.userData.pt || !shown(o)) return;
        const m = new T.Mesh(o.geometry, o.userData.pt);
        place(o, m);
        s.add(m);
      });
      const parts = [], seen = new Set(), made = new Map();
      const pick = o => { if (!made.has(o.material)) made.set(o.material, carMaterial(o)); return made.get(o.material); };
      car.traverse(o => { if (o.isMesh && shown(o) && pick(o)) parts.push(o); });
      parts.sort((a, b) => Number(!!a.material.transparent) - Number(!!b.material.transparent));
      for (const o of parts) {
        const at = o.geometry.uuid + o.matrixWorld.elements.map(v => v.toFixed(4)).join(',');
        if (seen.has(at)) continue;
        seen.add(at);
        const mat = pick(o), layered = mat.transparent || mat.alphaTest > 0;
        const m = new T.Mesh(layered ? lifted(o.geometry, 0.0005 / o.matrixWorld.getMaxScaleOnAxis()) : o.geometry, mat);
        place(o, m);
        s.add(m);
      }
      lights = pathLights.map(r => {
        const l = new T.RectAreaLight(r.color, r.intensity, r.width, r.height);
        place(r, l);
        s.add(l);
        return [r, l];
      });
      cellMat = cells;
      ptScene = s;
      const t0 = performance.now();
      tracer.setScene(s, new T.PerspectiveCamera());
      window.__ptBuildMs = Math.round(performance.now() - t0);
      built = key;
      lightKey = '';
      camKey = '';
    })();
    try { await building; return true; } catch (e) { built = null; ptScene = null; failed = key; window.__ptErr = String(e && e.stack || e); return false; } finally { building = null; }
  }

  function syncLights() {
    const key = lights.map(([r]) => r.intensity.toFixed(4) + r.color.getHexString()).join(',') + (cellMat ? cellMat.emissiveIntensity.toFixed(4) + cellMat.emissive.getHexString() : '');
    if (key === lightKey) return;
    lightKey = key;
    for (const [r, l] of lights) { l.color.copy(r.color); l.intensity = r.intensity; }
    tracer.updateLights();
    tracer.updateMaterials();
  }

  function step(camera, paint) {
    if (!tracer || !ptScene || building) return 0;
    const now = performance.now();
    if (paint !== paintVersion) { paintVersion = paint; paintAt = now; paintPending = true; tracer.reset(); }
    if (paintPending) {
      if (now - paintAt < 300) return 0;
      paintPending = false;
      tracer.updateMaterials();
    }
    syncLights();
    camera.updateMatrixWorld();
    const k = camera.matrixWorld.elements.join(',') + camera.projectionMatrix.elements.join(',');
    if (k !== camKey) { camKey = k; movedAt = now; tracer.setCamera(camera); return 0; }
    if (now - movedAt < STILL_MS) return 0;
    if (tracer.samples < MAX_SAMPLES) {
      const keep = renderer.getRenderTarget(), keepAuto = renderer.autoClear;
      tracer.renderSample();
      renderer.setRenderTarget(keep);
      renderer.autoClear = keepAuto;
    }
    return tracer.samples;
  }

  function opacity() {
    if (!tracer || !ptScene || building) return 0;
    const s = tracer.samples;
    return Math.max(0, Math.min(1, (s - FADE_FROM) / (FADE_TO - FADE_FROM)));
  }

  function blendInto(target) {
    const k = opacity();
    if (k <= 0) return;
    blendMat.uniforms.src.value = tracer.target.texture;
    blendMat.uniforms.opacity.value = k;
    const keep = renderer.getRenderTarget(), keepAuto = renderer.autoClear;
    renderer.setRenderTarget(target);
    renderer.autoClear = false;
    renderer.render(blendScene, blendCam);
    renderer.autoClear = keepAuto;
    renderer.setRenderTarget(keep);
  }

  function busy() { return !!tracer && !!ptScene && !building && tracer.samples < MAX_SAMPLES; }
  function covered() { return opacity() >= 1; }
  function forget() { built = null; ptScene = null; lights = []; camKey = ''; }

  const api = { build, step, blendInto, busy, covered, forget, get samples() { return tracer ? tracer.samples : 0; } };
  window.__pt = { api, get tracer() { return tracer; }, get scene() { return ptScene; }, get building() { return building; }, get built() { return built; }, get failed() { return failed; }, opacity };
  return api;
};
