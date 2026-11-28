window.LiveryPathTrace = function (T, renderer, glassCurve) {
  const STILL_MS = 120, PREVIEW_SAMPLES = 64, HOLD_SAMPLES = 32, MAX_SAMPLES = 256, FADE_FROM = 4, FADE_TO = 12, MATCH_AT = 8, MATCH_SIZE = 64, INDIRECT_CLAMP = 10;
  let lib = null, tracer = null, ptScene = null, lights = [], building = null, built = null, failed = null, headSrc = null;
  const carMid = new T.Vector3();
  const camLast = new Float32Array(32);
  let paintAt = 0, sharp = false, holding = false, stale = false, traceVersion = 0, lastIllum = null, rejoin = false;
  let camKey = '', movedAt = 0, lightKey = '', paintVersion = -1, cellMat = null, cleanFor = -1, matched = false;
  const quadCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), quadVS = 'varying vec2 vU;void main(){vU=uv;gl_Position=vec4(position.xy,0.0,1.0);}';
  const blendMat = new T.ShaderMaterial({
    uniforms: { src: { value: null }, opacity: { value: 0 }, gain: { value: 1 } }, depthTest: false, depthWrite: false, transparent: true, blending: T.NormalBlending, toneMapped: false, vertexShader: quadVS,
    fragmentShader: 'uniform sampler2D src;uniform float opacity,gain;varying vec2 vU;void main(){vec4 c=texture2D(src,vU);gl_FragColor=vec4(c.rgb*gain,opacity*min(c.a,1.0));}'
  });
  const matchRT = new T.WebGLRenderTarget(MATCH_SIZE, MATCH_SIZE, { type: T.HalfFloatType, depthBuffer: false, minFilter: T.NearestFilter, magFilter: T.NearestFilter });
  const matchPx = new Uint16Array(MATCH_SIZE * MATCH_SIZE * 4);
  const matchMat = new T.ShaderMaterial({
    uniforms: { ras: { value: null }, pt: { value: null } }, depthTest: false, depthWrite: false, blending: T.NoBlending, toneMapped: false, vertexShader: quadVS,
    fragmentShader: 'uniform sampler2D ras,pt;varying vec2 vU;float lum(vec3 c){return dot(c,vec3(0.2126,0.7152,0.0722));}'
      + 'void main(){vec3 s=vec3(0.0);for(int i=0;i<4;i++){for(int j=0;j<4;j++){vec2 uv=vU+(vec2(float(i),float(j))-1.5)/' + (4 * MATCH_SIZE) + '.0;'
      + 'float r=lum(texture2D(ras,uv).rgb),p=lum(texture2D(pt,uv).rgb);if(r>0.01&&r<1.5&&p<1.5)s+=vec3(r,p,1.0);}}gl_FragColor=vec4(s,1.0);}'
  });
  const half = { type: T.HalfFloatType, depthBuffer: false, minFilter: T.NearestFilter, magFilter: T.NearestFilter };
  const gNormal = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, minFilter: T.NearestFilter, magFilter: T.NearestFilter });
  const gAlbedo = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, minFilter: T.NearestFilter, magFilter: T.NearestFilter, samples: 4 });
  const gTrace = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, minFilter: T.NearestFilter, magFilter: T.NearestFilter, samples: 4 });
  const pingRT = new T.WebGLRenderTarget(1, 1, half), pongRT = new T.WebGLRenderTarget(1, 1, half), cleanRT = new T.WebGLRenderTarget(1, 1, half);
  const normalMat = new T.ShaderMaterial({
    side: T.DoubleSide,
    vertexShader: 'varying vec3 vN;varying float vZ;void main(){vec4 mv=modelViewMatrix*vec4(position,1.0);vZ=-mv.z;vN=normalMatrix*normal;gl_Position=projectionMatrix*mv;}',
    fragmentShader: 'varying vec3 vN;varying float vZ;void main(){vec3 n=normalize(vN);if(!gl_FrontFacing)n=-n;gl_FragColor=vec4(n,vZ);}'
  });
  const splitMat = new T.ShaderMaterial({
    uniforms: { src: { value: null }, alb: { value: null }, srcSize: { value: new T.Vector2(1, 1) } }, depthTest: false, depthWrite: false, blending: T.NoBlending, toneMapped: false, vertexShader: quadVS,
    fragmentShader: 'uniform sampler2D src,alb;uniform vec2 srcSize;varying vec2 vU;'
      + 'vec4 at(ivec2 i){return texelFetch(src,clamp(i,ivec2(0),ivec2(srcSize)-1),0);}'
      + 'void main(){vec2 p=vU*srcSize-0.5;vec2 f=fract(p);ivec2 i=ivec2(floor(p));vec4 c=mix(mix(at(i),at(i+ivec2(1,0)),f.x),mix(at(i+ivec2(0,1)),at(i+ivec2(1,1)),f.x),f.y);'
      + 'vec3 a=texture2D(alb,vU).rgb;gl_FragColor=vec4(c.rgb/max(a,vec3(0.2)),c.a);}'
  });
  const waveMat = new T.ShaderMaterial({
    uniforms: { src: { value: null }, gn: { value: null }, size: { value: new T.Vector2(1, 1) }, stride: { value: 1 }, sigL: { value: 0.2 } }, depthTest: false, depthWrite: false, blending: T.NoBlending, toneMapped: false, vertexShader: quadVS,
    fragmentShader: 'uniform sampler2D src,gn;uniform vec2 size;uniform float stride,sigL;varying vec2 vU;'
      + 'float lum(vec3 c){float l=dot(c,vec3(0.2126,0.7152,0.0722));return l/(1.0+l);}'
      + 'void main(){vec4 c0=texture2D(src,vU);vec4 g0=texture2D(gn,vU);if(g0.w<=0.0){gl_FragColor=c0;return;}float l0=lum(c0.rgb);vec3 sum=vec3(0.0);float ws=0.0;float k[3];k[0]=0.375;k[1]=0.25;k[2]=0.0625;'
      + 'for(int i=-2;i<=2;i++){for(int j=-2;j<=2;j++){vec2 uv=vU+vec2(float(i),float(j))*stride/size;vec4 c=texture2D(src,uv);vec4 g=texture2D(gn,uv);if(g.w<=0.0)continue;'
      + 'float w=k[i<0?-i:i]*k[j<0?-j:j]*pow(max(0.0,dot(g0.xyz,g.xyz)),64.0)*exp(-abs(g.w-g0.w)/(0.02*g0.w*stride+1e-4))*exp(-abs(lum(c.rgb)-l0)/sigL);sum+=c.rgb*w;ws+=w;}}'
      + 'gl_FragColor=vec4(ws>0.0?sum/ws:c0.rgb,c0.a);}'
  });
  const joinMat = new T.ShaderMaterial({
    uniforms: { src: { value: null }, alb: { value: null } }, depthTest: false, depthWrite: false, blending: T.NoBlending, toneMapped: false, vertexShader: quadVS,
    fragmentShader: 'uniform sampler2D src,alb;varying vec2 vU;void main(){vec4 c=texture2D(src,vU);vec3 a=texture2D(alb,vU).rgb;gl_FragColor=vec4(c.rgb*max(a,vec3(0.2)),c.a);}'
  });
  const albedoOf = new Map(), drawSize = new T.Vector2();
  let gFor = '', gPaint = '';
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), blendMat), quadScene = new T.Scene();
  quad.frustumCulled = false;
  quadScene.add(quad);

  async function load() {
    if (lib) return lib;
    lib = await import('./three/addons/pathtracer/three-gpu-pathtracer.js');
    const warn = console.warn;
    console.warn = () => { };
    try { tracer = new lib.WebGLPathTracer(renderer); } finally { console.warn = warn; }
    const mat = tracer._pathTracer.material;
    const edits = [
      ['if ( ! state.firstRay && ! state.transmissiveRay ) {', 'if ( false ) {'],
      ['color *= mix( vec3( 1.0 ), albedo.rgb, transmissionFactor );', 'color *= mix( vec3( 1.0 ), albedo.rgb, transmissionFactor * ( material.transparent ? albedo.a : 1.0 ) );'],
      ['float bsdfEval(', 'vec3 ptSpecShare = vec3( 1.0 );\nuniform float ptClamp, ptHeadOn;\nuniform vec3 ptHeadPos, ptHeadColor;\nvec3 ptLimit( vec3 c, bool keep ) { float m = max( c.r, max( c.g, c.b ) ); return keep || m <= ptClamp ? c : c * ( ptClamp / m ); }\nfloat bsdfEval('],
      ['gl_FragColor.rgb += directLightContribution( - ray.direction, surf, state, hitPoint );', 'gl_FragColor.rgb += ptLimit( directLightContribution( - ray.direction, surf, state, hitPoint ), state.firstRay );\n'
        + 'if ( ptHeadOn > 0.5 ) { vec3 ptToHead = ptHeadPos - hitPoint; float ptHeadDist = length( ptToHead ); vec3 ptHeadDir = ptToHead / ptHeadDist;\n'
        + 'if ( isDirectionValid( ptHeadDir, surf.normal, surf.faceNormal ) ) { Ray ptHeadRay; ptHeadRay.origin = hitPoint; ptHeadRay.direction = ptHeadDir; vec3 ptHeadPass;\n'
        + 'if ( ! attenuateHit( state, ptHeadRay, ptHeadDist, ptHeadPass ) ) { vec3 ptHeadBsdf;\n'
        + 'if ( bsdfResult( - ray.direction, ptHeadDir, surf, ptHeadBsdf ) > 0.0 ) gl_FragColor.rgb += ptLimit( ptHeadPass * ptHeadColor * state.throughputColor * ptHeadBsdf, state.firstRay ); } } }'],
      ['vec3 halfVector = getHalfVector( wi, wo, surf.eta );', 'vec3 halfVector = getHalfVector( wi, wo, surf.eta );\nvec3 ptDiff = vec3( 0.0 );'],
      ['color *= 1.0 - surf.transmission;', 'color *= 1.0 - surf.transmission;\nptDiff = color;'],
      ['// retrieve specular rays for the shadows flag', 'ptSpecShare = clamp( 1.0 - ptDiff / max( color, vec3( 1e-6 ) ), 0.0, 1.0 );'],
      ['float lightMaterialPdf = bsdfResult( worldWo, lightRec.direction, surf, sampleColor );', 'float lightMaterialPdf = bsdfResult( worldWo, lightRec.direction, surf, sampleColor );\nif ( lightRec.type == RECT_AREA_LIGHT_TYPE ) sampleColor *= 1.0 - ptSpecShare;'],
      ['float misWeight = lightRec.type == SPOT_LIGHT_TYPE || lightRec.type == DIR_LIGHT_TYPE || lightRec.type == POINT_LIGHT_TYPE ? 1.0 : misHeuristic( lightPdf, lightMaterialPdf );', 'float misWeight = 1.0;'],
      ['for ( int i = 0; i < bounces; i ++ ) {', 'vec3 ptHitShare = vec3( 1.0 ), ptNextShare = vec3( 1.0 );\nfor ( int i = 0; i < bounces; i ++ ) {'],
      ['scatterRec = bsdfSample( - ray.direction, surf );', 'scatterRec = bsdfSample( - ray.direction, surf );\nptNextShare = ptSpecShare;'],
      ['gl_FragColor.rgb += ( surf.emission * state.throughputColor );', 'gl_FragColor.rgb += ptLimit( surf.emission * state.throughputColor * ( state.firstRay || state.transmissiveRay ? vec3( 1.0 ) : ptHitShare ), state.firstRay || state.transmissiveRay );\nptHitShare = ptNextShare;'],
    ];
    let fs = mat.fragmentShader;
    for (const [a, b] of edits) {
      if (!fs.includes(a)) throw new Error('Path tracer shader changed: ' + a);
      fs = fs.replace(a, b);
    }
    mat.fragmentShader = fs;
    mat.uniforms.ptClamp = { value: INDIRECT_CLAMP };
    mat.uniforms.ptHeadOn = { value: 0 };
    mat.uniforms.ptHeadPos = { value: new T.Vector3() };
    mat.uniforms.ptHeadColor = { value: new T.Vector3() };
    mat.needsUpdate = true;
    tracer.renderToCanvas = false;
    tracer.rasterizeScene = false;
    tracer.renderDelay = 0;
    tracer.minSamples = 0;
    tracer.fadeDuration = 0;
    tracer.filterGlossyFactor = 0.5;
    tracer.textureSize.set(2048, 2048);
    tracer.bounces = 8;
    detail(false, false);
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
  const glassCurves = new Map();
  function glassCurveMap(map) {
    if (!map || !map.image || !(glassCurve > 1)) return null;
    if (glassCurves.has(map.image)) return glassCurves.get(map.image);
    let tex = null;
    try {
      const img = map.image, w = Math.min(2048, img.width), h = Math.min(2048, img.height), c = document.createElement('canvas');
      c.width = w; c.height = h;
      const x = c.getContext('2d', { willReadFrequently: true });
      x.drawImage(img, 0, 0, w, h);
      const d = x.getImageData(0, 0, w, h), p = d.data;
      for (let i = 0; i < p.length; i += 4) { const v = Math.round(255 * Math.pow(p[i + 3] / 255, glassCurve - 1)); p[i] = p[i + 1] = p[i + 2] = v; p[i + 3] = 255; }
      x.putImageData(d, 0, 0);
      tex = new T.CanvasTexture(c);
      tex.flipY = map.flipY;
      tex.wrapS = map.wrapS; tex.wrapT = map.wrapT;
      tex.offset.copy(map.offset); tex.repeat.copy(map.repeat); tex.rotation = map.rotation; tex.center.copy(map.center);
      tex.colorSpace = T.NoColorSpace;
    } catch (e) { tex = null; }
    glassCurves.set(map.image, tex);
    return tex;
  }
  function carMaterial(o) {
    const m = o.material;
    if (!m || Array.isArray(m) || !m.isMeshStandardMaterial) return null;
    if (o.userData.glass) {
      return new T.MeshPhysicalMaterial({
        map: m.map, alphaMap: glassCurveMap(m.map), color: m.color, opacity: m.opacity, transparent: true, side: m.side,
        roughness: Math.min(m.roughness, 0.05), metalness: 0, transmission: 1, ior: 1.5, thickness: 0
      });
    }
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

  async function build(car, room, pathLights, cells, head) {
    headSrc = head || null;
    let count = 0, mats = 0;
    car.traverse(o => { if (o.isMesh && shown(o)) { count++; mats = (mats * 31 + (o.material ? o.material.id : 0)) % 1000000007; } });
    const key = [car.uuid, room.uuid, count, mats].join('|');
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
      new T.Box3().setFromObject(car).getCenter(carMid);
      albedoOf.clear();
      s.traverse(o => {
        if (!o.isMesh || albedoOf.has(o.material)) return;
        const m = o.material;
        albedoOf.set(m, m.transparent ? null : new T.MeshBasicMaterial({ map: m.map || null, color: m.emissiveIntensity > 0 && m.emissive.getHex() ? 0xffffff : m.color, side: T.DoubleSide, alphaTest: m.alphaTest || 0, toneMapped: false }));
      });
      gFor = '';
      ptScene = s;
      tracer.setScene(s, new T.PerspectiveCamera());
      built = key;
      lightKey = '';
      camKey = '';
    })();
    try { await building; return true; } catch (e) { built = null; ptScene = null; failed = key; return false; } finally { building = null; }
  }

  function detail(on, hold) {
    sharp = on;
    holding = hold;
    tracer.renderScale = on ? 0.75 : 0.5;
    tracer.tiles.set(on ? 3 : 2, on ? 3 : 2);
    tracer.reset();
  }

  function aimHead() {
    if (!tracer) return;
    const u = tracer._pathTracer.material.uniforms, on = !!headSrc && headSrc.intensity > 0;
    u.ptHeadOn.value = on ? 1 : 0;
    if (!on) return;
    const reach = headSrc.distance > 0 ? Math.max(0, 1 - headSrc.position.distanceTo(carMid) / headSrc.distance) : 1, k = headSrc.intensity * Math.PI * Math.pow(reach, headSrc.decay);
    u.ptHeadPos.value.copy(headSrc.position);
    u.ptHeadColor.value.set(headSrc.color.r * k, headSrc.color.g * k, headSrc.color.b * k);
  }

  function syncLights() {
    const key = lights.map(([r]) => r.intensity.toFixed(4) + r.color.getHexString()).join(',') + (cellMat ? cellMat.emissiveIntensity.toFixed(4) + cellMat.emissive.getHexString() : '') + (headSrc && headSrc.intensity > 0 ? 'head' : '');
    aimHead();
    if (key === lightKey) return;
    lightKey = key;
    for (const [r, l] of lights) { l.color.copy(r.color); l.intensity = r.intensity; }
    tracer._pathTracer.material.uniforms.ptClamp.value = INDIRECT_CLAMP * (cellMat && cellMat.userData.glow ? cellMat.emissiveIntensity / cellMat.userData.glow : 1);
    tracer.updateLights();
    tracer.updateMaterials();
    stale = false;
    traceVersion++;
    detail(false, false);
  }

  function step(camera, paint) {
    if (!tracer || !ptScene || building) return 0;
    const now = performance.now();
    if (paint !== paintVersion) { paintVersion = paint; paintAt = now; stale = true; }
    if (stale && now - paintAt > 1500 && cleanFor >= 0) { tracer.updateMaterials(); stale = false; traceVersion++; detail(false, true); }
    syncLights();
    camera.updateMatrixWorld();
    if (camKey === '' || cameraMoved(camera)) {
      camKey = String(now);
      movedAt = now;
      if (stale) { tracer.updateMaterials(); stale = false; traceVersion++; }
      aimHead();
      tracer.updateLights();
      tracer.setCamera(camera);
      detail(false, false);
      return 0;
    }
    if (now - movedAt < STILL_MS) return 0;
    if (tracer.samples < MAX_SAMPLES) {
      const keep = renderer.getRenderTarget(), keepAuto = renderer.autoClear;
      tracer.renderSample();
      renderer.setRenderTarget(keep);
      renderer.autoClear = keepAuto;
      if (!sharp && tracer.samples >= PREVIEW_SAMPLES) detail(true, true);
    }
    return tracer.samples;
  }

  function cameraMoved(camera) {
    const a = camera.matrixWorld.elements, b = camera.projectionMatrix.elements;
    let moved = false;
    for (let i = 0; i < 16; i++) {
      if (Math.abs(camLast[i] - a[i]) > 1e-5 || Math.abs(camLast[16 + i] - b[i]) > 1e-5) moved = true;
      camLast[i] = a[i];
      camLast[16 + i] = b[i];
    }
    return moved;
  }

  function opacity() {
    if (!tracer || !ptScene || building) return 0;
    if (holding) return 1;
    return Math.max(0, Math.min(1, (tracer.samples - FADE_FROM) / (FADE_TO - FADE_FROM)));
  }

  function pass(mat, target) {
    quad.material = mat;
    renderer.setRenderTarget(target);
    renderer.render(quadScene, quadCam);
  }

  function albedoPass(camera, target) {
    const swap = [], hide = [];
    ptScene.traverse(o => {
      if (!o.isMesh || !o.visible) return;
      const a = albedoOf.get(o.material);
      if (a) { swap.push([o, o.material]); o.material = a; } else { o.visible = false; hide.push(o); }
    });
    renderer.setRenderTarget(target);
    renderer.render(ptScene, camera);
    for (const [o, m] of swap) o.material = m;
    for (const o of hide) o.visible = true;
  }

  function gbuffers(camera, w, h) {
    const geo = camKey + w + 'x' + h + ':' + traceVersion, painted = geo + ':' + paintVersion;
    if (geo === gFor && painted === gPaint) return;
    for (const t of [gNormal, gAlbedo, gTrace]) if (t.width !== w || t.height !== h) t.setSize(w, h);
    const keepClear = renderer.getClearColor(new T.Color()), keepAlpha = renderer.getClearAlpha(), keepTone = renderer.toneMapping;
    renderer.toneMapping = T.NoToneMapping;
    renderer.setClearColor(0x000000, 0);
    renderer.autoClear = true;
    if (geo !== gFor) {
      gFor = geo;
      const hide = [];
      ptScene.traverse(o => { if (o.isMesh && o.visible && !albedoOf.get(o.material)) { o.visible = false; hide.push(o); } });
      ptScene.overrideMaterial = normalMat;
      renderer.setRenderTarget(gNormal);
      renderer.render(ptScene, camera);
      ptScene.overrideMaterial = null;
      for (const o of hide) o.visible = true;
      albedoPass(camera, gTrace);
      cleanFor = -1;
    }
    gPaint = painted;
    albedoPass(camera, gAlbedo);
    rejoin = true;
    renderer.setClearColor(keepClear, keepAlpha);
    renderer.toneMapping = keepTone;
  }

  function blendInto(target, camera) {
    const k = opacity();
    if (k <= 0) return;
    const keep = renderer.getRenderTarget(), keepAuto = renderer.autoClear, src = tracer.target, full = renderer.getDrawingBufferSize(drawSize), w = full.x, h = full.y;
    for (const t of [pingRT, pongRT, cleanRT]) if (t.width !== w || t.height !== h) { t.setSize(w, h); cleanFor = -1; }
    gbuffers(camera, w, h);
    const n = Math.floor(tracer.samples);
    if (holding && n >= HOLD_SAMPLES) { holding = false; cleanFor = -1; }
    if (!holding && n !== cleanFor && (cleanFor < 0 || n < cleanFor || n >= MAX_SAMPLES || n < 32 || n - cleanFor >= 16)) {
      cleanFor = n;
      renderer.autoClear = true;
      splitMat.uniforms.src.value = src.texture;
      splitMat.uniforms.srcSize.value.set(src.width, src.height);
      splitMat.uniforms.alb.value = gTrace.texture;
      pass(splitMat, pingRT);
      const u = waveMat.uniforms, base = 0.35 * Math.sqrt(16 / Math.max(16, n)) * (sharp ? 0.6 : 1), rounds = !sharp ? 5 : n < 96 ? 4 : n < 192 ? 3 : 2;
      u.gn.value = gNormal.texture;
      u.size.value.set(w, h);
      let a = pingRT, b = pongRT;
      for (let i = 0; i < rounds; i++) {
        u.src.value = a.texture;
        u.stride.value = 1 << i;
        u.sigL.value = base / (1 << i);
        pass(waveMat, b);
        [a, b] = [b, a];
      }
      lastIllum = a;
      rejoin = true;
    }
    if (rejoin && lastIllum) {
      rejoin = false;
      renderer.autoClear = true;
      joinMat.uniforms.src.value = lastIllum.texture;
      joinMat.uniforms.alb.value = gAlbedo.texture;
      pass(joinMat, cleanRT);
    }
    if (n < FADE_FROM) matched = false;
    else if (!matched && n >= MATCH_AT && k < 1 && cleanFor === n) { matched = true; matchTo(target); }
    blendMat.uniforms.src.value = cleanRT.texture;
    blendMat.uniforms.opacity.value = k;
    renderer.autoClear = false;
    pass(blendMat, target);
    renderer.autoClear = keepAuto;
    renderer.setRenderTarget(keep);
  }

  function matchTo(raster) {
    matchMat.uniforms.ras.value = raster.texture;
    matchMat.uniforms.pt.value = cleanRT.texture;
    renderer.autoClear = true;
    pass(matchMat, matchRT);
    renderer.readRenderTargetPixels(matchRT, 0, 0, MATCH_SIZE, MATCH_SIZE, matchPx);
    let r = 0, p = 0, n = 0;
    for (let i = 0; i < matchPx.length; i += 4) { r += T.DataUtils.fromHalfFloat(matchPx[i]); p += T.DataUtils.fromHalfFloat(matchPx[i + 1]); n += T.DataUtils.fromHalfFloat(matchPx[i + 2]); }
    if (n > matchPx.length / 16 && p > 0) blendMat.uniforms.gain.value = Math.max(0.5, Math.min(3, r / p));
  }

  function busy() { return !!tracer && !!ptScene && !building && (stale || !sharp || tracer.samples < MAX_SAMPLES); }
  function covered() { return opacity() >= 1; }

  return { build, step, blendInto, busy, covered, get samples() { return tracer ? tracer.samples : 0; } };
};
