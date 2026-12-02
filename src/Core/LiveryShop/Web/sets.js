window.LiverySets = function (T, renderer, changed) {
  let rectShadowPatched = false, ltcReady = false;
  function rectShadows() {
    if (rectShadowPatched) return;
    rectShadowPatched = true;
    const c = T.ShaderChunk.lights_fragment_begin;
    const call = c.match(/\t*RE_Direct_RectArea\( rectAreaLight,[^\n]*\n/);
    if (!call) return;
    T.ShaderChunk.shadowmap_pars_fragment += '\n#if defined( USE_SHADOWMAP ) && NUM_SPOT_LIGHT_SHADOWS > 0 && defined( SHADOWMAP_TYPE_PCF )\n'
      + 'float rectShadow( sampler2DShadow m, vec2 size, float bias, float radius, vec4 coord ) {\n'
      + '\tcoord.xyz /= coord.w; coord.z += bias;\n'
      + '\tif ( coord.x < 0.0 || coord.x > 1.0 || coord.y < 0.0 || coord.y > 1.0 || coord.z > 1.0 ) return 1.0;\n'
      + '\tvec2 r = radius / size; float s = 0.0;\n'
      + '\tfor ( int i = 0; i < 4; i++ ) for ( int j = 0; j < 4; j++ ) s += textureLod( m, vec3( coord.xy + ( vec2( float( i ), float( j ) ) / 1.5 - 1.0 ) * r, coord.z ), 0.0 );\n'
      + '\treturn s / 16.0;\n'
      + '}\n#endif\n';
    const lit = c.replace(call[0], '\t\t{ vec3 rdD = reflectedLight.directDiffuse; vec3 rdS = reflectedLight.directSpecular;\n'
      + call[0]
      + '\t\t#if defined( USE_SHADOWMAP ) && ( NUM_SPOT_LIGHT_SHADOWS > 0 ) && defined( SHADOWMAP_TYPE_PCF )\n'
      + '\t\tfloat rsh = rectAreaLight.color.r + rectAreaLight.color.g + rectAreaLight.color.b > 0.0 ? rshS[ i % NUM_SPOT_LIGHT_SHADOWS ] : 1.0;\n'
      + '\t\t#if defined( WHEEL_SHADOW_LIFT ) && !defined( CAR_PAINT )\n'
      + '\t\treflectedLight.directDiffuse = rdD + ( reflectedLight.directDiffuse - rdD ) * mix( rsh, 1.0, WHEEL_SHADOW_LIFT * inWheelRim( vOccW ) );\n'
      + '\t\t#else\n'
      + '\t\treflectedLight.directDiffuse = rdD + ( reflectedLight.directDiffuse - rdD ) * rsh;\n'
      + '\t\t#endif\n'
      + '\t\treflectedLight.directSpecular = rdS + ( reflectedLight.directSpecular - rdS ) * rsh;\n'
      + '\t\t#elif defined( FLOOR_VIS )\n'
      + '\t\treflectedLight.directDiffuse = rdD + ( reflectedLight.directDiffuse - rdD ) * floorVis;\n'
      + '\t\treflectedLight.directSpecular = rdS + ( reflectedLight.directSpecular - rdS ) * floorVis;\n'
      + '\t\t#endif\n'
      + '\t\t#ifdef NO_RECT_SPEC\n\t\treflectedLight.directSpecular = rdS + ( reflectedLight.directSpecular - rdS ) * smoothstep( 0.3, 0.7, material.roughness ) * RECT_SHEEN;\n\t\t#endif\n\t\t}\n')
      .replace('\tRectAreaLight rectAreaLight;\n', '\tRectAreaLight rectAreaLight;\n'
      + '\t#if defined( USE_SHADOWMAP ) && ( NUM_SPOT_LIGHT_SHADOWS > 0 ) && defined( SHADOWMAP_TYPE_PCF )\n'
      + '\tfloat rshS[ NUM_SPOT_LIGHT_SHADOWS ];\n'
      + '\t#pragma unroll_loop_start\n'
      + '\tfor ( int i = 0; i < NUM_SPOT_LIGHT_SHADOWS; i ++ ) {\n'
      + '\t\trshS[ i ] = receiveShadow ? rectShadow( spotShadowMap[ i ], spotLightShadows[ i ].shadowMapSize, spotLightShadows[ i ].shadowBias, spotLightShadows[ i ].shadowRadius, vSpotLightCoord[ i ] ) : 1.0;\n'
      + '\t}\n'
      + '\t#pragma unroll_loop_end\n'
      + '\t#endif\n');
    const head = '\tRectAreaLight rectAreaLight;\n', start = '\t#pragma unroll_loop_start\n', stop = '\t#pragma unroll_loop_end\n';
    const at = lit.indexOf(start + '\tfor ( int i = 0; i < NUM_RECT_AREA_LIGHTS;', lit.indexOf(head)), end = at < 0 ? -1 : lit.indexOf(stop, at);
    if (at < 0 || end < 0) { T.ShaderChunk.lights_fragment_begin = lit.replace('rshS[ i % NUM_SPOT_LIGHT_SHADOWS ]', 'rshS[ UNROLLED_LOOP_INDEX % NUM_SPOT_LIGHT_SHADOWS ]'); return; }
    T.ShaderChunk.lights_fragment_begin = lit.slice(0, at) + lit.slice(at + start.length, end) + lit.slice(end + stop.length);
    T.ShaderChunk.lights_physical_pars_fragment = T.ShaderChunk.lights_physical_pars_fragment.replace(/texture2D\( (ltc_[12]), (uv|uvClearcoat) \)/g, 'textureLod( $1, $2, 0.0 )');
  }

  function lightPanels(root) {
    root.updateMatrixWorld(true);
    const key = v => Math.round(v.x * 100) + ',' + Math.round(v.y * 100) + ',' + Math.round(v.z * 100);
    const cells = [];
    root.traverse(o => {
      if (!o.isMesh || !o.material || !(o.material.name || '').startsWith('showroom-light')) return;
      const p = o.geometry.attributes.position, idx = o.geometry.index, n = idx ? idx.count : p.count;
      const parent = new Map(), find = k => { while (parent.get(k) !== k) { parent.set(k, parent.get(parent.get(k))); k = parent.get(k); } return k; };
      const tris = [];
      for (let i = 0; i < n; i += 3) {
        const v = [0, 1, 2].map(j => new T.Vector3().fromBufferAttribute(p, idx ? idx.getX(i + j) : i + j).applyMatrix4(o.matrixWorld));
        const ks = v.map(key);
        for (const k of ks) if (!parent.has(k)) parent.set(k, k);
        parent.set(find(ks[1]), find(ks[0]));
        parent.set(find(ks[2]), find(ks[0]));
        tris.push([v, ks[0]]);
      }
      const byRoot = new Map();
      for (const [v, k] of tris) {
        const r = find(k);
        const c = byRoot.get(r) || { box: new T.Box3(), area: 0 };
        for (const x of v) c.box.expandByPoint(x);
        const f = v[1].clone().sub(v[0]).cross(v[2].clone().sub(v[0]));
        if (f.y < 0) c.area -= f.y / 2;
        byRoot.set(r, c);
      }
      cells.push(...byRoot.values());
    });
    const group = cells.map((c, i) => i), top = i => { while (group[i] !== i) i = group[i] = group[group[i]]; return i; };
    for (let a = 0; a < cells.length; a++) for (let b = a + 1; b < cells.length; b++) {
      const A = cells[a].box, B = cells[b].box;
      if (Math.max(0, A.min.x - B.max.x, B.min.x - A.max.x) < 0.3 && Math.max(0, A.min.z - B.max.z, B.min.z - A.max.z) < 0.3) group[top(b)] = top(a);
    }
    const out = new Map();
    cells.forEach((c, i) => {
      const r = top(i), p = out.get(r) || { box: new T.Box3(), area: 0 };
      p.box.union(c.box);
      p.area += c.area;
      out.set(r, p);
    });
    return [...out.values()].map(p => ({ c: p.box.getCenter(new T.Vector3()), size: p.box.getSize(new T.Vector3()), area: p.area }));
  }

  function fitSpots(spots, box) {
    const c = box.getCenter(new T.Vector3()), floorY = box.min.y, corners = [];
    for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) corners.push(new T.Vector3(x, y, z));
    for (const sp of spots) {
      const at = sp.position, axis = c.clone().sub(at).normalize(), v = new T.Vector3();
      let angle = 0, near = Infinity, far = 0;
      const take = p => { v.subVectors(p, at); const d = v.length(), a = v.dot(axis); angle = Math.max(angle, Math.acos(Math.min(1, a / d))); near = Math.min(near, a); far = Math.max(far, a); };
      for (const p of corners) {
        take(p);
        if (p.y > floorY && at.y > p.y) take(at.clone().add(p.clone().sub(at).multiplyScalar((at.y - floorY) / (at.y - p.y))));
      }
      const soft = sp.userData.soft;
      sp.angle = Math.min(1.3, angle * 1.04 + 0.01);
      sp.shadow.radius = soft.radius * sp.shadow.mapSize.x / 1024 * Math.tan(soft.angle) / Math.tan(sp.angle);
      sp.target.position.copy(c);
      sp.target.updateMatrixWorld();
      sp.shadow.camera.near = Math.max(0.05, near * 0.9);
      sp.shadow.camera.far = far * 1.05 + 0.2;
      sp.shadow.camera.updateProjectionMatrix();
    }
  }
  const CAR_SPEC = 1.15, CAR_SHARP = 0.3, GLASS_SPEC = 1.4, CAR_DIFFUSE = 0.75, RECT_TRIM = 1.5, RING_SPEC_K = 0.7, RING_SPEC_GAIN = 7.5;
  async function showroom(buf) {
    if (!buf) return null;
    if (T.RectAreaLightUniformsLib && !ltcReady) { T.RectAreaLightUniformsLib.init(); ltcReady = true; }
    rectShadows();
    const gltf = await new Promise((ok, no) => new T.GLTFLoader().parse(buf, '', ok, no));
    const meta = JSON.parse(gltf.scene.userData.graphica || '{}');
    if (!meta.version) return null;
    const g = new T.Group(), carLights = new T.Group(), spot = new T.Vector3().fromArray(meta.spot);
    const panels = lightPanels(gltf.scene);
    const sideMirror = (meta.mirrors || []).filter(m => m.normal[0] > 0.9)[0];
    const near = sideMirror ? new T.Vector3().fromArray(sideMirror.o).addScaledVector(new T.Vector3().fromArray(sideMirror.u), 0.5) : spot;
    const main = panels.slice().sort((a, b) => Math.hypot(a.c.x - near.x, a.c.z - near.z) - Math.hypot(b.c.x - near.x, b.c.z - near.z))[0];
    if (main) { spot.x = main.c.x; spot.z = main.c.z; }
    const turnBy = main && main.size.x > main.size.z ? 0 : Math.PI / 2, up = new T.Vector3(0, 1, 0), turn = new T.Group();
    turn.rotation.y = turnBy;
    g.add(turn);
    const room = gltf.scene;
    room.position.copy(spot).negate();
    turn.add(room);
    const local = a => new T.Vector3().fromArray(a).sub(spot);
    const unlit = sh => {
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\niblIrradiance = vec3( 0.0 );')
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse = vec3( 0.0 );\nreflectedLight.directSpecular = vec3( 0.0 );');
    };
    const bakedLight = sh => {
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\niblIrradiance = vec3( 0.0 );')
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse = vec3( 0.0 );');
    };
    const baked = [], made = new Map(), live = [];
    let hasWall = false;
    let floorMesh = null, floorMat = null, panelMap = null;
    const cellMat = new T.MeshBasicMaterial({ color: new T.Color(meta.glow, meta.glow, meta.glow), toneMapped: true });
    const layerSrc = {}, finishSrc = {};
    let floorAlbedo = null;
    room.traverse(o => {
      const name = o.isMesh && o.material ? o.material.name || '' : '';
      if (name.startsWith('showroom-floor-albedo')) floorAlbedo = o.material.map || null;
      if (name.startsWith('showroom-finish-')) {
        const m = o.material, maps = { map: m.map, nr: m.normalMap };
        for (const t of Object.values(maps)) if (t) { t.wrapS = t.wrapT = T.RepeatWrapping; t.needsUpdate = true; }
        if (maps.nr) maps.nr.colorSpace = T.NoColorSpace;
        if (maps.map && maps.nr) finishSrc[name.slice('showroom-finish-'.length)] = maps;
        o.visible = false;
        return;
      }
      if (!name.startsWith('showroom-layer-')) return;
      layerSrc[name.slice('showroom-layer-'.length)] = o.material.map;
      o.visible = false;
    });
    const blank = (r, g, b) => { const t = new T.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1); t.needsUpdate = true; return t; };
    const white = blank(255, 255, 255);
    white.colorSpace = T.SRGBColorSpace;
    const finishU = part => ({ finOn: { value: 0 }, finTex: { value: 0 }, finNR: { value: blank(128, 128, 128) }, finSize: { value: 1 }, finTint: { value: new T.Color(1, 1, 1) }, finRoughK: { value: 1 }, finRoughSet: { value: -1 }, finMetal: { value: 0 }, finNormalK: { value: 1 }, part, mat: null, base: null });
    const floorFin = finishU('floor'), wallFin = finishU('wall');
    function finishPatch(sh, U) {
      const wall = U.part === 'wall';
      for (const k of Object.keys(U)) if (k.startsWith('fin')) sh.uniforms[k] = U[k];
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFinW;\nvarying vec3 vFinN;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvFinW = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;\nvFinN = normalize( mat3( modelMatrix ) * objectNormal );');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFinW;\nvarying vec3 vFinN;\nuniform sampler2D finNR;\nuniform float finOn, finTex, finSize, finRoughK, finRoughSet, finMetal, finNormalK;\nuniform vec3 finTint;\n')
        .replace('#include <map_fragment>', '#include <map_fragment>\n'
          + (wall
            ? 'vec3 finNw = normalize( vec3( vFinN.x, 0.0, vFinN.z ) + vec3( 1e-5, 0.0, 0.0 ) );\nvec3 finB = vec3( 0.0, 1.0, 0.0 );\nvec3 finT = normalize( cross( finB, finNw ) );\nvec2 finUV = vec2( dot( vFinW, finT ), vFinW.y ) / finSize;\nfloat finK = finOn * ( 1.0 - step( 0.5, abs( vFinN.y ) ) );\n'
            : 'vec3 finNw = vec3( 0.0, 1.0, 0.0 ), finT = vec3( 1.0, 0.0, 0.0 ), finB = vec3( 0.0, 0.0, -1.0 );\nvec2 finUV = vec2( vFinW.x, -vFinW.z ) / finSize;\nfloat finK = finOn;\n')
          + 'if ( finK > 0.0 ) diffuseColor.rgb = mix( diffuseColor.rgb, ( finTex > 0.5 ? texture2D( map, finUV ).rgb : vec3( 1.0 ) ) * finTint, finK );')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif ( finK > 0.0 ) roughnessFactor = mix( roughnessFactor, finRoughSet >= 0.0 ? finRoughSet : clamp( texture2D( finNR, finUV ).b * finRoughK, 0.03, 1.0 ), finK );')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nif ( finK > 0.0 ) metalnessFactor = mix( metalnessFactor, finRoughSet >= 0.0 ? 0.0 : finMetal, finK );')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif ( finK > 0.0 && finTex > 0.5 ) {\nvec3 finTn = vec3( texture2D( finNR, finUV ).rg * 2.0 - 1.0, 0.0 );\nfinTn.z = sqrt( max( 0.0, 1.0 - dot( finTn.xy, finTn.xy ) ) );\nfinTn.xy *= finNormalK;\nvec3 finWn = normalize( finT * finTn.x + finB * finTn.y + finNw * finTn.z );\nnormal = normalize( mix( normal, normalize( ( viewMatrix * vec4( finWn, 0.0 ) ).xyz ), finK ) );\n}');
    }
    const ringPart = { atlas: null, floor: null };
    let ringN = meta.rings ? meta.rings.count : 0;
    for (const part of Object.keys(ringPart)) {
      if (!ringN) break;
      const maps = [];
      for (let i = 0; i < Math.ceil(ringN / 3); i++) maps.push(layerSrc[part + '-share' + i]);
      if (maps.some(m => !m || !m.image)) { ringN = 0; break; }
      for (const m of maps) { m.colorSpace = T.NoColorSpace; m.needsUpdate = true; }
      ringPart[part] = maps;
    }
    if (!ringN) for (const [k, m] of Object.entries(layerSrc)) if (m && k.includes('-share')) m.dispose();
    const bounceOn = Array.isArray(meta.bounce) && !!layerSrc['atlas-bounce-light-light'];
    const bounceU = { value: bounceOn ? layerSrc['atlas-bounce-light-light'] : null }, bounceKA = { value: 1 }, bounceKF = { value: 1 };
    const BOUNCE_TRIM = { 'light-light': [1, 1], 'light-dark': [2.4, 3.5], 'dark-light': [1, 0.85], 'dark-dark': [1, 3] }, EXPOSURE_TRIM = 0.84;
    let floorBase = null;
    function bouncePatch(sh, floorPart) {
      if (!bounceOn) return;
      sh.uniforms.bounceK = floorPart ? bounceKF : bounceKA;
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float bounceK;' + (floorPart ? '' : '\nuniform sampler2D bounceMap;'));
      if (!floorPart) sh.uniforms.bounceMap = bounceU;
      const add = floorPart
        ? 'irradiance += lightMapIrradiance * ( bounceK - 1.0 ); lightMapIrradiance *= bounceK; vec3 bounceAdd = texture2D( panelMap, vLightMapUv ).rgb * lightMapIntensity * PI;'
        : 'vec3 bounceAdd = texture2D( bounceMap, vLightMapUv ).rgb * lightMapIntensity * PI * bounceK;';
      sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n#if defined( RE_IndirectDiffuse ) && defined( USE_LIGHTMAP )\n{ ' + add + ' irradiance += bounceAdd; lightMapIrradiance += bounceAdd; }\n#endif');
    }
    const ringCells = [], ringArea = new Array(ringN + 1).fill(0), ringBox = [], ringLe = [0, 1, 2, 3].map(() => new T.Vector3());
    const ringU = { ringW: { value: Array.from({ length: ringN + 1 }, () => new T.Vector3(1, 1, 1)) } };
    const ringOf = name => { const m = /-r(\d+)$/.exec(name); return m ? +m[1] : 0; };
    const downArea = o => {
      const p = o.geometry.attributes.position, idx = o.geometry.index, n = idx ? idx.count : p.count, v = [0, 1, 2].map(() => new T.Vector3());
      let a = 0;
      for (let i = 0; i < n; i += 3) {
        for (let j = 0; j < 3; j++) v[j].fromBufferAttribute(p, idx ? idx.getX(i + j) : i + j).applyMatrix4(o.matrixWorld);
        const f = v[1].clone().sub(v[0]).cross(v[2].clone().sub(v[0]));
        if (f.y < 0) a -= f.y / 2;
      }
      return a;
    };
    const ringFn = id => {
      let body = 'vec3 ringMix_' + id + '( vec2 uv ) {\n';
      for (let i = 0; i < Math.ceil(ringN / 3); i++) body += '\tvec3 rs' + i + ' = texture2D( ringT_' + id + '_' + i + ', uv ).rgb;\n';
      let sum = '0.0', mix = '';
      for (let k = 1; k <= ringN; k++) {
        const v = 'rs' + Math.floor((k - 1) / 3) + '.' + 'rgb'[(k - 1) % 3];
        sum += ' + ' + v;
        mix += ' + ringW[ ' + k + ' ] * ' + v;
      }
      return body + '\treturn ringW[ 0 ] * max( 0.0, 1.0 - ( ' + sum + ' ) )' + mix + ';\n}\n';
    };
    const ringCall = (id, uv) => 'ringMix_' + id + '( ' + uv + ' )';
    function ringPatch(sh, keys, lightKey) {
      if (!ringN) return;
      Object.assign(sh.uniforms, ringU);
      let pars = 'uniform vec3 ringW[ ' + (ringN + 1) + ' ];\n';
      for (const k of keys) {
        const id = k.replace('-', '_');
        ringPart[k].forEach((tex, i) => { sh.uniforms['ringT_' + id + '_' + i] = { value: tex }; pars += 'uniform sampler2D ringT_' + id + '_' + i + ';\n'; });
        pars += ringFn(id);
      }
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + pars)
        .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n#if defined( RE_IndirectDiffuse ) && defined( USE_LIGHTMAP )\nirradiance += lightMapIrradiance * ( ' + ringCall(lightKey.replace('-', '_'), 'vLightMapUv') + ' - 1.0 );\n#endif');
    }
    const glassMat = new T.MeshBasicMaterial({ color: new T.Color(1, 1, 1), transparent: true, opacity: 0.06, depthWrite: false });
    room.traverse(o => {
      if (!o.isMesh) return;
      const src = o.material, name = (src && src.name) || '';
      if (name.startsWith('showroom-layer-') || name.startsWith('showroom-finish-')) return;
      if (name.startsWith('showroom-floor-albedo')) {
        o.visible = false;
        return;
      }
      if (name.startsWith('showroom-floor')) {
        panelMap = panelMap || src.emissiveMap || null;
        floorMat = floorMat || new T.MeshStandardMaterial({ dithering: true, map: meta.floorLight && floorAlbedo ? floorAlbedo : white, roughness: meta.floorRough * 0.5, metalness: 0, lightMap: src.map, envMapIntensity: 1 });
        floorMat.userData.floorVisOwn = true;
        floorFin.mat = floorMat; floorFin.base = floorMat.map;
        floorMat.onBeforeCompile = sh => {
          unlit(sh);
          const split = panelMap
            ? '{\nvec3 pd = texture2D( panelMap, vLightMapUv ).rgb * lightMapIntensity * PI;\n' + (ringN ? 'pd *= ' + ringCall('floor', 'vLightMapUv') + ';\n' : '') + 'pd = min( pd, irradiance );\nirradiance = ( irradiance - pd ) * floorVis + pd * panelVis;\n}'
            : 'irradiance *= floorVis * floorVis * floorVis;';
          if (panelMap) {
            sh.uniforms.panelMap = { value: panelMap };
            sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D panelMap;');
          }
          sh.fragmentShader = sh.fragmentShader.replace('iblIrradiance = vec3( 0.0 );', 'iblIrradiance = vec3( 0.0 );\n#ifdef FLOOR_VIS\n' + split + '\n#endif');
          ringPatch(sh, ['floor'], 'floor');
          finishPatch(sh, floorFin);
          if (panelMap) bouncePatch(sh, true);
        };
        floorMat.customProgramCacheKey = () => (panelMap ? 'showroomFloorSplit' : 'showroomFloor') + (ringN ? 'Rings' + ringN : '');
        if (!baked.includes(floorMat)) baked.push(floorMat);
        o.material = floorMat;
        o.receiveShadow = true;
        floorMesh = o;
      } else if (name.startsWith('showroom-light')) {
        const k = ringOf(name);
        if (ringN && k) {
          if (!ringCells[k]) ringCells[k] = Object.assign(cellMat.clone(), { transparent: true, blending: T.AdditiveBlending, depthWrite: false });
          o.material = ringCells[k];
          o.updateMatrixWorld(true);
          ringArea[k] += downArea(o);
          const box = ringBox[k] || (ringBox[k] = new T.Box3());
          box.expandByObject(o);
        } else o.material = cellMat;
        o.userData.glow = true;
      } else if (name.startsWith('showroom-glass')) {
        o.material = glassMat;
      } else if (name.startsWith('showroom-room')) {
        if (!made.has(src)) {
          const m = new T.MeshStandardMaterial({ dithering: true, map: src.map, color: src.color.clone(), roughness: src.roughness, metalness: src.metalness, lightMap: src.emissiveMap, envMapIntensity: 1 });
          m.userData.base = src.color.clone();
          const isWall = name.startsWith('showroom-room-wall');
          if (isWall) { if (!m.map) m.map = white; wallFin.mat = m; wallFin.base = m.map; }
          m.onBeforeCompile = sh => { bakedLight(sh); ringPatch(sh, ['atlas'], 'atlas'); bouncePatch(sh, false); if (isWall) finishPatch(sh, wallFin); };
          m.customProgramCacheKey = () => 'showroomRoom' + (ringN ? 'Rings' + ringN : '') + (isWall ? 'Wall' : '');
          if (isWall) hasWall = true;
          made.set(src, m); live.push(m);
        }
        o.material = made.get(src);
      } else {
        if (!made.has(src)) { const m = new T.MeshBasicMaterial({ dithering: true, lightMap: src.map }); made.set(src, m); baked.push(m); }
        o.material = made.get(src);
      }
      if (src && src !== o.material) src.dispose();
    });
    if (!floorMesh) return null;
    const aniso = renderer && renderer.capabilities ? renderer.capabilities.getMaxAnisotropy() : 1;
    const sharpen = t => { if (t && t.anisotropy !== aniso) { t.anisotropy = aniso; t.needsUpdate = true; } };
    for (const m of [...baked, ...live]) { sharpen(m.map); sharpen(m.lightMap); }
    sharpen(panelMap);
    for (const maps of Object.values(ringPart)) for (const t of maps || []) sharpen(t);
    for (const f of Object.values(finishSrc)) for (const t of Object.values(f)) sharpen(t);
    for (const [k, t] of Object.entries(layerSrc)) if (k.includes('-bounce-')) sharpen(t);
    floorBase = floorMat.lightMap;
    function quadGeo(q) {
      const u = new T.Vector3().fromArray(q.u), v = new T.Vector3().fromArray(q.v), n = u.clone().cross(v).normalize(), o = local(q.o).addScaledVector(n, 0.012), pos = [], nor = [];
      for (const p of [o, o.clone().add(u), o.clone().add(u).add(v), o.clone().add(v)]) { pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); }
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      geo.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
      geo.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
      geo.setIndex([0, 1, 2, 0, 2, 3]);
      return { geo, n, o };
    }
    const mirrors = [], mirrorMats = [];
    for (const q of meta.mirrors || []) {
      const { geo, n, o } = quadGeo(q);
      const mat = new T.MeshStandardMaterial({ dithering: true, color: new T.Color(0.8, 0.8, 0.8), metalness: 1, roughness: 0, envMapIntensity: 1 });
      mat.onBeforeCompile = unlit;
      mat.customProgramCacheKey = () => 'showroomMirror';
      mirrorMats.push(mat);
      const mesh = new T.Mesh(geo, mat);
      turn.add(mesh);
      mirrors.push({ mesh, mat, normal: n.clone().applyAxisAngle(up, turnBy).toArray(), point: o.clone().applyAxisAngle(up, turnBy).toArray(), blur: 0, clip: true });
    }
    const floorGain = { value: 0.8, blur: 1, off: false };
    mirrors.push({ mesh: floorMesh, mat: floorMat, normal: [0, 1, 0], point: [0, 0, 0], blur: 2, clip: true, gain: floorGain });
    const FLOOR_LOOKS = {
      original: { gain: 0.9, blur: 1.0 }, 'gloss-white': { tint: 0.85, rough: 0.05, gain: 0.9, blur: 0.5 }, 'gloss-black': { tint: 0.02, rough: 0.04, dark: true, gain: 0.85, blur: 1.0, glowK: 2.5 },
      concrete: { roughK: 0.45, blur: 8, dark: true, gain: 2.0 }, 'marble-white': { roughK: 0.3, blur: 1.5 }, 'marble-black': { roughK: 0.3, blur: 1.5, dark: true, gain: 0.8, glowK: 3 }
    };
    const WALL_LOOKS = { original: {}, 'paint-white': { tint: 0.8, rough: 0.6 }, 'paint-black': { tint: 0.025, rough: 0.5, bounce: 'dark' } };
    const sizes = Object.fromEntries((meta.finishes || []).map(f => [f.id, f.size])), metals = Object.fromEntries((meta.finishes || []).map(f => [f.id, f.metal || 0]));
    const usable = (looks, part) => Object.keys(looks).filter(id => looks[id].tint != null || id === 'original' || (finishSrc[id] && (meta.finishes || []).some(f => f.id === id && f.part === part)));
    const floorIds = meta.floorLight ? usable(FLOOR_LOOKS, 'floor') : [], wallIds = hasWall ? usable(WALL_LOOKS, 'wall') : [];
    function applyFinish(U, id, look) {
      const src = finishSrc[id];
      U.finOn.value = id && id !== 'original' && (look.tint != null || src) ? 1 : 0;
      if (U.mat) U.mat.map = U.finOn.value && look.tint == null && src ? src.map : U.base;
      if (!U.finOn.value) return;
      U.finTex.value = look.tint != null ? 0 : 1;
      U.finTint.value.setScalar(look.tint != null ? look.tint : 1);
      U.finRoughSet.value = look.rough != null ? look.rough : -1;
      U.finRoughK.value = look.roughK || 1;
      U.finSize.value = sizes[id] || 1;
      U.finMetal.value = metals[id] || 0;
      if (src) U.finNR.value = src.nr;
    }
    const picked = { floor: 'original', walls: 'original' };
    function roomJob() {
      const part = (id, look) => ({ id, ...look, size: sizes[id] || 1, metal: metals[id] || 0 });
      return { mats: meta.blender || null, floor: part(picked.floor, FLOOR_LOOKS[picked.floor]), walls: part(picked.walls, WALL_LOOKS[picked.walls]) };
    }
    function setFinish(floor, walls) {
      const f = floorIds.includes(floor) ? floor : 'original', w = wallIds.includes(walls) ? walls : 'original';
      picked.floor = f; picked.walls = w;
      applyFinish(floorFin, f, FLOOR_LOOKS[f]);
      applyFinish(wallFin, w, WALL_LOOKS[w]);
      if (bounceOn) {
        const fk = FLOOR_LOOKS[f].dark ? 'dark' : 'light', wk = WALL_LOOKS[w].bounce || 'light';
        const pick = [wk + '-' + fk, 'light-' + fk, wk + '-light', 'light-light'].find(v => layerSrc['atlas-bounce-' + v] && layerSrc['floor-bounce-' + v]);
        bounceU.value = layerSrc['atlas-bounce-' + pick];
        const trim = BOUNCE_TRIM[pick] || [1, 1];
        bounceKA.value = trim[0]; bounceKF.value = trim[1];
        exposure[0] = EXPOSURE_TRIM;
        floorMat.lightMap = pick === 'light-light' && floorBase ? floorBase : layerSrc['floor-bounce-' + pick];
      }
      const fl = FLOOR_LOOKS[f];
      floorGain.off = fl.mirror === false;
      floorGain.blur = fl.blur || 1;
      floorGain.value = fl.gain || 0.8;
      floorGain.glowK = fl.glowK || 0;
    }
    const rects = [], shares = [], panelRects = [], roomRects = [], spots = [];
    const carAt = new T.Vector3(0, 0.4, 0), carReach = 2.8;
    for (const p of panels) {
      const c = p.c.clone().sub(spot).applyAxisAngle(up, turnBy), w = p.size.x, d = p.size.z;
      const share = p.area > 0 ? Math.min(1, p.area / (w * d)) : 1;
      panelRects.push({ c: c.toArray(), u: new T.Vector3(w / 2, 0, 0).applyAxisAngle(up, turnBy).toArray(), v: new T.Vector3(0, 0, d / 2).applyAxisAngle(up, turnBy).toArray(), k: p.area || w * d });
      if (live.length) {
        const r = new T.RectAreaLight(0xffffff, 1, w, d);
        r.position.set(c.x, c.y - 0.01, c.z);
        r.lookAt(c.x, 0, c.z);
        r.rotateOnWorldAxis(up, turnBy);
        r.userData.share = share;
        g.add(r); roomRects.push(r);
      }
      const split = p === main ? 2 : 1;
      for (let i = 0; i < split; i++) for (let j = 0; j < split; j++) {
        const sc = p.c.clone().add(new T.Vector3((i + 0.5) / split * w - w / 2, 0, (j + 0.5) / split * d - d / 2)).sub(spot).applyAxisAngle(up, turnBy);
        const r = new T.RectAreaLight(0xffffff, 1, w / split, d / split);
        r.position.set(sc.x, sc.y - 0.01, sc.z);
        r.lookAt(sc.x, 0, sc.z);
        r.rotateOnWorldAxis(up, turnBy);
        carLights.add(r); rects.push(r); shares.push(share);
        const dist = sc.distanceTo(carAt);
        const sp = new T.SpotLight(0xffffff, 0, 0, Math.min(1.2, Math.max(0.35, Math.atan(carReach / dist))), 1, 2);
        sp.position.set(sc.x, sc.y - 0.02, sc.z);
        sp.target.position.copy(carAt);
        sp.shadow.camera.up.set(0, 0, 1);
        sp.castShadow = true;
        sp.shadow.mapSize.set(split > 1 ? 2048 : 1024, split > 1 ? 2048 : 1024);
        sp.shadow.radius = split > 1 ? 3 : 6;
        sp.userData.soft = { radius: sp.shadow.radius / sp.shadow.mapSize.x * 1024, angle: sp.angle };
        sp.shadow.bias = -0.0004;
        sp.shadow.normalBias = 0.01;
        sp.shadow.camera.near = Math.max(0.1, dist - carReach - 0.5);
        sp.shadow.camera.far = dist + carReach + 0.5;
        carLights.add(sp, sp.target);
        spots.push(sp);
      }
    }
    function fitCar(box) { fitSpots(spots, box); }
    const lo = local(meta.room.lo), hi = local(meta.room.hi);
    const bloom = [0.8, 0.6], exposure = [1];
    const ringGeo = [];
    for (let k = 1; k <= ringN; k++) {
      const b = ringBox[k];
      if (!b || b.isEmpty()) continue;
      const corners = [b.min, b.max].map(v => v.clone().sub(spot).applyAxisAngle(up, turnBy));
      const mn = new T.Vector3().copy(corners[0]).min(corners[1]), mx = new T.Vector3().copy(corners[0]).max(corners[1]);
      const ex = mx.x - mn.x, ez = mx.z - mn.z, longX = ex >= ez, half = (longX ? ex : ez) / 2, r0 = (longX ? ez : ex) / 2, a = Math.max(0, half - r0);
      const w = ringArea[k] / Math.max(1e-3, 4 * a + 2 * Math.PI * r0);
      ringGeo.push({ k, c: [(mn.x + mx.x) / 2, mn.y, (mn.z + mx.z) / 2], ax: longX ? [1, 0] : [0, 1], a, r: Math.max(0.01, r0 - w / 2), w });
    }
    function setLights({ color, level, rings, floor, walls }) {
      setFinish(floor, walls);
      const c = new T.Color(color);
      cellMat.color.copy(c).multiplyScalar(meta.glow * level);
      if (!ringN) {
        for (const m of baked) { m.color.copy(c); m.lightMapIntensity = meta.scale * level; }
        for (const m of live) { m.color.copy(m.userData.base); if (m.metalness < 0.5) m.color.multiply(c); m.lightMapIntensity = (meta.roomScale || meta.scale) * level; }
        rects.forEach((r, i) => { r.color.copy(c); r.intensity = meta.glow * level * shares[i]; });
        for (const r of roomRects) { r.color.copy(c); r.intensity = meta.glow * level * r.userData.share; }
        return;
      }
      const w = ringU.ringW.value, mix = new T.Vector3();
      let total = 0;
      w[0].set(c.r * level, c.g * level, c.b * level);
      for (let k = 1; k <= ringN; k++) {
        const ring = rings && rings[k - 1], rc = ring ? new T.Color(ring.color) : c, rl = ring ? ring.level : level;
        w[k].set(rc.r * rl, rc.g * rl, rc.b * rl);
        if (ringCells[k]) ringCells[k].color.setRGB(rc.r, rc.g, rc.b).multiplyScalar(meta.glow * rl);
        ringLe[k - 1].set(rc.r, rc.g, rc.b).multiplyScalar(meta.glow * rl);
        mix.addScaledVector(w[k], ringArea[k]);
        total += ringArea[k];
      }
      if (total > 0) mix.divideScalar(total); else mix.copy(w[0]);
      const peak = Math.max(mix.x, mix.y, mix.z, 1e-6), mc = new T.Color(mix.x / peak, mix.y / peak, mix.z / peak);
      for (const m of baked) { m.color.setRGB(1, 1, 1); m.lightMapIntensity = meta.scale; }
      for (const m of live) { m.color.copy(m.userData.base); m.lightMapIntensity = meta.roomScale || meta.scale; }
      rects.forEach((r, i) => { r.color.copy(mc); r.intensity = meta.glow * peak * shares[i] * RECT_TRIM; });
      for (const r of roomRects) { r.color.copy(mc); r.intensity = meta.glow * peak * r.userData.share * RECT_TRIM; }
    }
    return {
      group: g, light: null, view: { yaw: 2.44, pitch: 0.12 }, reflect: 0, floorRough: 0.1, bloom, sink: 0.004, sealed: true, lift: 0, night: false,
      setLights, fitCar, occluders: [], carLights, beams: false, fog: null, floor: null, rings: ringN, floorIds, wallIds, tone: meta.tone || null, ringSpec: ringGeo.length ? { geo: ringGeo, le: ringLe } : null, ringSpecK: RING_SPEC_K, ringSpecGain: RING_SPEC_GAIN, carDiffuse: CAR_DIFFUSE, carSpec: CAR_SPEC, carSharp: CAR_SHARP, glassSpec: GLASS_SPEC,
      mirrors, floorVis: floorMat, reflectors: [floorMat, ...mirrorMats, ...live], panels: panelRects, filmic: true, blender: { spot: spot.toArray(), turn: turnBy, room: roomJob },
      envBox: (() => { const a = lo.clone().applyAxisAngle(up, turnBy), b = hi.clone().applyAxisAngle(up, turnBy); return { lo: [Math.min(a.x, b.x), Math.min(a.y, b.y), Math.min(a.z, b.z)], hi: [Math.max(a.x, b.x), Math.max(a.y, b.y) + 0.5, Math.max(a.z, b.z)] }; })(),
      room: { x0: Math.min(lo.x, hi.x) + 0.5, x1: Math.max(lo.x, hi.x) - 0.5, z0: Math.min(lo.z, hi.z) + 0.5, z1: Math.max(lo.z, hi.z) - 0.5, y1: Math.max(lo.y, hi.y) - 0.3, yaw: turnBy },
      exposure
    };
  }

  const STUDIO = { sky: [0.012, 0.012, 0.014], horizon: [0.02, 0.02, 0.022], ground: [0.02, 0.02, 0.022], floorAlbedo: 0.75, cal: { sky: [1.45, 1.496, 1.56], floor: [0.96, 0.954, 0.967] }, contact: 1, contactReach: 0.16, contactBlur: 4, ambient: 1, ringSamples: 32, ringBlur: 1.5, contactMargin: 1.6, inside: 2.5, exposure: 2.4, vignette: 0.18 };
  const STUDIO_RINGS = [{ y: 4.26, a: 1.77, r: 0.8, w: 0.079 }, { y: 4.1, a: 1.77, r: 1.4, w: 0.08 }, { y: 3.94, a: 1.77, r: 2, w: 0.08 }, { y: 3.78, a: 1.77, r: 2.6, w: 0.081 }], RING_GLOW = 5.054, RING_FADE = [0.3, 0.8], RING_STEPS = 3;
  const FLOOR_RING_STEPS = 8;
  const filmicY = t => ((((((-0.496356 * t + 0.606281) * t + 1.336041) * t - 1.193663) * t - 1.497628) * t + 0.767292) * t + 1.155027) * t + 0.333220;
  const filmicT = x => Math.max(-1, Math.min(1, (Math.log2(Math.max(x, 1e-6)) + 3.5) / 7.5));
  const FILMIC_TABLE = (() => { const n = 512, ts = [], ys = []; let top = -1; for (let i = 0; i <= n; i++) { const t = -0.9015 + 1.9015 * i / n, y = Math.min(1, filmicY(t)); if (y > top) { ts.push(t); ys.push(y); top = y; } } return { ts, ys }; })();
  function filmicInverse(y) {
    const { ts, ys } = FILMIC_TABLE;
    if (y <= ys[0]) return 0;
    if (y >= ys[ys.length - 1]) return Math.pow(2, ts[ts.length - 1] * 7.5 - 3.5);
    let lo = 0, hi = ys.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (ys[m] <= y) lo = m; else hi = m; }
    const t = ts[lo] + (ts[hi] - ts[lo]) * (y - ys[lo]) / (ys[hi] - ys[lo]);
    return Math.pow(2, t * 7.5 - 3.5);
  }
  function trueHue(out, pick, peak, exposure) {
    const top = Math.max(pick.r, pick.g, pick.b);
    if (top <= 0 || peak <= 0) return out.setRGB(0, 0, 0);
    const shown = Math.min(1, filmicY(filmicT(peak * exposure)));
    const lin = y => y <= 0.04045 ? y / 12.92 : Math.pow((y + 0.055) / 1.055, 2.4), k = filmicInverse(shown) / exposure / lin(shown);
    return out.setRGB(k * lin(shown * pick.r / top), k * lin(shown * pick.g / top), k * lin(shown * pick.b / top));
  }
  const FLOOR_RING_GLSL = 'uniform vec3 rgO, rgFar;\nuniform float rgY[ 4 ], rgA[ 4 ], rgR[ 4 ], rgW[ 4 ];\nuniform vec3 rgL[ 4 ];\nuniform int rgN, pnN;\nuniform vec4 pnP[ 64 ];\nuniform vec3 pnC[ 64 ];\n'
    + 'float ringPoint( vec3 p, vec3 q ) { vec3 d = q - p; float d2 = dot( d, d ); return d.y * d.y / ( d2 * d2 ); }\n'
    + 'vec3 ringFloor( vec3 p ) { vec3 e = vec3( 0.0 ); for ( int i = 0; i < 64; i ++ ) { if ( i >= pnN ) break; e += pnC[ i ] * pnP[ i ].w * ringPoint( p, rgO + pnP[ i ].xyz ); }'
    + ' for ( int k = 0; k < 4; k ++ ) { if ( k >= rgN ) break; vec3 o = rgO + vec3( 0.0, rgY[ k ], 0.0 ); float a = rgA[ k ], r = rgR[ k ], s = 0.0;'
    + ' float dS = 2.0 * a / ' + FLOOR_RING_STEPS + '.0, dC = PI * r / ' + FLOOR_RING_STEPS + '.0;'
    + ' for ( int i = 0; i < ' + FLOOR_RING_STEPS + '; i ++ ) { float f = ( float( i ) + 0.5 ) / ' + FLOOR_RING_STEPS + '.0; float u = - a + f * 2.0 * a; float t = - 0.5 * PI + f * PI; vec2 cs = vec2( cos( t ), sin( t ) ) * r;'
    + ' s += dS * ( ringPoint( p, o + vec3( u, 0.0, - r ) ) + ringPoint( p, o + vec3( u, 0.0, r ) ) ) + dC * ( ringPoint( p, o + vec3( a + cs.x, 0.0, cs.y ) ) + ringPoint( p, o + vec3( - a - cs.x, 0.0, cs.y ) ) ); }'
    + ' e += rgL[ k ] * rgW[ k ] * s; } return e; }\n';
  const PANEL_Y = 4.0, PANEL_HALF = 4.2, PANEL_RES = 2048, PANEL_BLOCK = 8, PANEL_HW = 0.06, PANEL_POINTS = 64;
  const pSat = v => v < 0 ? 0 : v > 1 ? 1 : v;
  const pBox = (x, y, bx, by, r = 0) => { const qx = Math.abs(x) - bx + r, qy = Math.abs(y) - by + r; return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r; };
  const pSeg = (px, py, ax, ay, bx, by) => { const pax = px - ax, pay = py - ay, bax = bx - ax, bay = by - ay, h = pSat((pax * bax + pay * bay) / (bax * bax + bay * bay)); return Math.hypot(pax - bax * h, pay - bay * h); };
  const pHex = (x, y) => { const ax = Math.abs(x), ay = Math.abs(y); return Math.max(ax, ax * 0.5 + ay * 0.8660254); };
  const pCell = (px, py) => {
    const s = 1.7320508, ax = Math.floor(px) + 0.5, ay = (Math.floor(py / s) + 0.5) * s, bx = Math.round(px), by = Math.round(py / s) * s;
    return (px - ax) ** 2 + (py - ay) ** 2 < (px - bx) ** 2 + (py - by) ** 2 ? [px - ax, py - ay, ax, ay] : [px - bx, py - by, bx, by];
  };
  const pRing = (cx, cy) => { const r = cy / 0.8660254, q = cx - r / 2; return Math.round((Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2); };
  const pNear = (n, dist) => { let best = 0, bd = 1e9; for (let k = 0; k < n; k++) { const d = dist(k); if (d < bd) { bd = d; best = k; } } return best; };
  const pNames = (word, n) => Array.from({ length: n }, (_, i) => word + ' ' + (i + 1));
  const PANELS = {
    rings: { name: 'Stepped rings', parts: ['Inner ring', 'Second ring', 'Third ring', 'Outer ring'] },
    strips: { name: 'Long strips', parts: pNames('Strip', 7), f: (x, y, hw) => { let d = 1e9; for (let k = 0; k < 7; k++) { const yy = (k - 3) * 0.75; d = Math.min(d, pSeg(x, y, -3, yy, 3, yy) - hw * 1.4); } return d; }, part: (x, y) => Math.max(0, Math.min(6, Math.round(y / 0.75) + 3)) },
    softbox: { name: 'One big softbox', parts: ['Softbox'], f: (x, y) => pBox(x, y, 2.6, 1.25, 0.12), part: () => 0 },
    grid: { name: 'Softbox grid', parts: pNames('Panel', 6), f: (x, y) => { let d = 1e9; for (const cx of [-1.8, 0, 1.8]) for (const cy of [-0.65, 0.65]) d = Math.min(d, pBox(x - cx, y - cy, 0.78, 0.52, 0.06)); return d; }, part: (x, y) => (y < 0 ? 0 : 3) + (x < -0.9 ? 0 : x > 0.9 ? 2 : 1) },
    nested: { name: 'Nested rectangles', parts: ['Inner rectangle', 'Second rectangle', 'Third rectangle', 'Outer rectangle'], f: (x, y, hw) => { let d = 1e9; for (const s of [0.65, 1.25, 1.85, 2.45]) d = Math.min(d, Math.abs(pBox(x, y, s * 1.4, s, 0.3)) - hw * 1.3); return d; }, part: (x, y) => pNear(4, k => { const s = 0.65 + k * 0.6; return Math.abs(pBox(x, y, s * 1.4, s, 0.3)); }) },
    slats: { name: 'Staggered slats', parts: pNames('Row', 7), f: (x, y, hw) => { const j = Math.max(-3, Math.min(3, Math.round(y / 0.62))), u = x - (j & 1 ? 0.75 : 0), k = Math.max(-2, Math.min(2, Math.round(u / 1.5))); return pBox(u - k * 1.5, y - j * 0.62, 0.55, hw * 1.3, hw * 1.3); }, part: (x, y) => Math.max(-3, Math.min(3, Math.round(y / 0.62))) + 3 },
    waves: { name: 'Wave tubes', parts: pNames('Wave', 6), f: (x, y, hw) => { let d = 1e9; for (let k = 0; k < 6; k++) d = Math.min(d, Math.abs(y - (k - 2.5) * 0.8 - 0.22 * Math.sin(x * 1.5 + k)) * 0.85); return Math.max(d - hw * 1.2, Math.abs(x) - 3.3); }, part: (x, y) => pNear(6, k => Math.abs(y - (k - 2.5) * 0.8 - 0.22 * Math.sin(x * 1.5 + k))) },
    chevrons: { name: 'Chevrons', parts: pNames('Chevron', 5), f: (x, y, hw) => { let d = 1e9; for (let k = -2; k <= 2; k++) { const cx = k * 1.25; d = Math.min(d, pSeg(x, y, cx + 0.5, 0, cx - 0.5, 1.7), pSeg(x, y, cx + 0.5, 0, cx - 0.5, -1.7)); } return d - hw * 1.2; }, part: (x, y) => pNear(5, k => { const cx = (k - 2) * 1.25; return Math.min(pSeg(x, y, cx + 0.5, 0, cx - 0.5, 1.7), pSeg(x, y, cx + 0.5, 0, cx - 0.5, -1.7)); }) },
    honeycomb: { name: 'Honeycomb', parts: ['Center', 'Middle', 'Outer', 'Frame'], f: (x, y, hw) => { const c = 0.95, [lx, ly] = pCell(x / c, y / c), d = (0.5 - pHex(lx, ly)) * c - hw, reg = pHex(x, y) - 3; return Math.min(Math.max(d, reg), Math.abs(reg) - hw * 1.4); }, part: (x, y) => { if (Math.abs(pHex(x, y) - 3) < 0.15) return 3; const [, , cx, cy] = pCell(x / 0.95, y / 0.95), r = pRing(cx, cy); return r <= 1 ? 0 : r === 2 ? 1 : 2; } },
    hextiles: { name: 'Hex tiles', parts: ['Center', 'Inner ring', 'Middle ring', 'Outer ring'], f: (x, y, hw) => { const c = 1.1, [lx, ly, cx, cy] = pCell(x / c, y / c); return Math.hypot(cx, cy) > 3.1 ? 0.3 : (pHex(lx, ly) - 0.5) * c + hw * 0.8; }, part: (x, y) => { const [, , cx, cy] = pCell(x / 1.1, y / 1.1); return Math.min(3, pRing(cx, cy)); } }
  };
  const RING_SHAPE = { f: (x, y, hw) => { let d = 1e9; for (const r of STUDIO_RINGS) d = Math.min(d, Math.abs(pSeg(x, y, -r.a, 0, r.a, 0) - r.r) - hw * 1.2); return d; }, part: (x, y) => pNear(STUDIO_RINGS.length, k => Math.abs(pSeg(x, y, -STUDIO_RINGS[k].a, 0, STUDIO_RINGS[k].a, 0) - STUDIO_RINGS[k].r)) };
  const ceilingShape = id => id === 'rings' || !PANELS[id] ? RING_SHAPE : PANELS[id].f ? PANELS[id] : { f: () => 1, part: () => 0 };
  const PANEL_PARTS = 7;
  function panelRaster(id) {
    const f = PANELS[id].f, part = PANELS[id].part, np = PANELS[id].parts.length, n = PANEL_RES, px = 2 * PANEL_HALF / n, B = PANEL_BLOCK, nb = n / B, bs = B * px, reach = bs * 0.75 + px;
    const rg = new Uint8Array(n * n * 2), area = new Float32Array(nb * nb * np);
    for (let bj = 0; bj < nb; bj++) for (let bi = 0; bi < nb; bi++) {
      const cx = -PANEL_HALF + (bi + 0.5) * bs, cz = -PANEL_HALF + (bj + 0.5) * bs, dc = f(cx, cz, PANEL_HW), at = (bj * nb + bi) * np;
      if (dc > reach) continue;
      for (let j = bj * B; j < bj * B + B; j++) {
        const z = -PANEL_HALF + (j + 0.5) * px;
        for (let i = bi * B; i < bi * B + B; i++) {
          const x = -PANEL_HALF + (i + 0.5) * px, v = dc < -reach ? 1 : pSat(0.5 - f(x, z, PANEL_HW) / px);
          if (v <= 0) continue;
          const p = np > 1 ? part(x, z) : 0, k = (j * n + i) * 2;
          rg[k] = Math.round(v * 255); rg[k + 1] = p * 32; area[at + p] += v * px * px;
        }
      }
    }
    const blocks = [];
    let ex = 1e-3, ez = 1e-3, total = 0;
    for (let bj = 0; bj < nb; bj++) for (let bi = 0; bi < nb; bi++) {
      const at = (bj * nb + bi) * np, parts = area.subarray(at, at + np);
      let a = 0;
      for (let p = 0; p < np; p++) a += parts[p];
      if (a <= 0) continue;
      const x = -PANEL_HALF + (bi + 0.5) * bs, z = -PANEL_HALF + (bj + 0.5) * bs;
      blocks.push({ x, z, a, parts }); total += a; ex = Math.max(ex, Math.abs(x)); ez = Math.max(ez, Math.abs(z));
    }
    const sumParts = list => { const s = new Float64Array(np); for (const b of list) for (let p = 0; p < np; p++) s[p] += b.parts[p]; return s; };
    const cells = 8, cw = 2 * PANEL_HALF / cells, byCell = Array.from({ length: cells * cells }, () => []), pts = [];
    for (const b of blocks) byCell[Math.min(cells - 1, Math.floor((b.z + PANEL_HALF) / cw)) * cells + Math.min(cells - 1, Math.floor((b.x + PANEL_HALF) / cw))].push(b);
    for (const list of byCell) {
      const a = list.reduce((s, b) => s + b.a, 0);
      if (a > 0) pts.push({ x: list.reduce((s, b) => s + b.x * b.a, 0) / a, z: list.reduce((s, b) => s + b.z * b.a, 0) / a, a, parts: sumParts(list) });
    }
    const wedges = [[], [], [], []];
    for (const b of blocks) wedges[Math.abs(b.x) / ex > Math.abs(b.z) / ez ? (b.x > 0 ? 2 : 3) : (b.z > 0 ? 0 : 1)].push(b);
    const spots = [], rects = [];
    wedges.forEach((list, w) => {
      const along = w < 2 ? 'x' : 'z';
      list.sort((p, q) => p[along] - q[along]);
      const sum = list.reduce((s, b) => s + b.a, 0);
      let sx = 0, sz = 0;
      for (const b of list) { sx += b.x * b.a; sz += b.z * b.a; }
      spots.push(sum > 0 ? [sx / sum, sz / sum] : null);
      const bins = [[], [], [], []];
      let run = 0;
      for (const b of list) { bins[Math.min(3, Math.floor(run / sum * 4))].push(b); run += b.a; }
      rects.push(bins.map(bin => {
        if (!bin.length) return null;
        let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
        for (const b of bin) { x0 = Math.min(x0, b.x); x1 = Math.max(x1, b.x); z0 = Math.min(z0, b.z); z1 = Math.max(z1, b.z); }
        const w2 = x1 - x0 + bs, h2 = z1 - z0 + bs;
        return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: w2, h: h2, parts: sumParts(bin).map(v => v / (w2 * h2)) };
      }));
    });
    return { rg, pts, spots, rects, np, area: total };
  }
  const panelCache = new Map(), panelJobs = new Map();
  let panelWorker = null, panelWorkerFailed = false;
  function panelFromRaster(r) {
    const tex = new T.DataTexture(r.rg, PANEL_RES, PANEL_RES, T.RGFormat, T.UnsignedByteType);
    tex.generateMipmaps = false; tex.minFilter = T.LinearFilter; tex.magFilter = T.LinearFilter; tex.needsUpdate = true;
    return { tex, pts: r.pts, spots: r.spots, rects: r.rects, np: r.np, area: r.area };
  }
  function panelWorkerSource() {
    const shapes = Object.entries(PANELS).filter(([, p]) => p.f).map(([k, p]) => k + ':{parts:{length:' + p.parts.length + '},f:' + p.f + ',part:' + p.part + '}');
    return ['const PANEL_HALF=' + PANEL_HALF + ',PANEL_RES=' + PANEL_RES + ',PANEL_BLOCK=' + PANEL_BLOCK + ',PANEL_HW=' + PANEL_HW + ';',
      'const pSat=' + pSat + ';', 'const pBox=' + pBox + ';', 'const pSeg=' + pSeg + ';', 'const pHex=' + pHex + ';', 'const pCell=' + pCell + ';', 'const pRing=' + pRing + ';', 'const pNear=' + pNear + ';',
      'const PANELS={' + shapes.join(',') + '};', panelRaster.toString(),
      'onmessage=e=>{const r=panelRaster(e.data);postMessage({id:e.data,r},[r.rg.buffer]);};'].join(';\n');
  }
  function panelReady(id) { return id === 'rings' || !PANELS[id] || !PANELS[id].f || panelCache.has(id); }
  function panelData(id) {
    if (!panelCache.has(id)) panelCache.set(id, panelFromRaster(panelRaster(id)));
    const p = panelCache.get(id);
    panelCache.delete(id); panelCache.set(id, p);
    return p;
  }
  function panelTrim(keep) {
    while (panelCache.size > 2) {
      const [k, p] = panelCache.entries().next().value;
      if (k === keep) { panelCache.delete(k); panelCache.set(k, p); continue; }
      p.tex.dispose(); panelCache.delete(k);
    }
  }
  function panelDone(id, r) {
    if (!panelJobs.has(id)) return;
    panelCache.set(id, panelFromRaster(r));
    const list = panelJobs.get(id);
    panelJobs.delete(id);
    for (const f of list) f();
  }
  function panelSoon(id, done) {
    if (panelReady(id)) { done(); return; }
    if (panelJobs.has(id)) { panelJobs.get(id).push(done); return; }
    panelJobs.set(id, [done]);
    if (!panelWorker && !panelWorkerFailed && window.Worker) {
      try {
        const url = URL.createObjectURL(new Blob([panelWorkerSource()], { type: 'text/javascript' }));
        panelWorker = new Worker(url);
        panelWorker.onmessage = e => panelDone(e.data.id, e.data.r);
        panelWorker.onerror = () => { panelWorkerFailed = true; panelWorker.terminate(); panelWorker = null; for (const k of [...panelJobs.keys()]) setTimeout(() => panelDone(k, panelRaster(k)), 0); };
        setTimeout(() => URL.revokeObjectURL(url), 10000);
      } catch (e) { panelWorkerFailed = true; panelWorker = null; }
    }
    if (panelWorker) panelWorker.postMessage(id); else setTimeout(() => panelDone(id, panelRaster(id)), 0);
  }
  function studio() {
    if (T.RectAreaLightUniformsLib && !ltcReady) { T.RectAreaLightUniformsLib.init(); ltcReady = true; }
    rectShadows();
    const g = new T.Group(), carLights = new T.Group();
    const col = a => new T.Color(a[0], a[1], a[2]);
    const skyGeo = new T.SphereGeometry(90, 64, 32), pos = skyGeo.attributes.position, cols = new Float32Array(pos.count * 3);
    const c = new T.Color(), top = col(STUDIO.sky), hor = col(STUDIO.horizon), bot = col(STUDIO.ground);
    for (let k = 0; k < pos.count; k++) {
      const y = pos.getY(k) / 90;
      if (y >= 0) c.copy(bot).lerp(hor, T.MathUtils.smoothstep(y, 0, 0.12)).lerp(top, T.MathUtils.smoothstep(y, 0.06, 0.6));
      else c.copy(hor).lerp(bot, Math.min(1, -y / 0.04));
      cols[k * 3] = c.r; cols[k * 3 + 1] = c.g; cols[k * 3 + 2] = c.b;
    }
    skyGeo.setAttribute('color', new T.BufferAttribute(cols, 3));
    const skyMat = new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide, toneMapped: true });
    g.add(new T.Mesh(skyGeo, skyMat));
    const groundMat = new T.MeshBasicMaterial({ color: new T.Color(STUDIO.floorAlbedo, STUDIO.floorAlbedo, STUDIO.floorAlbedo), toneMapped: true });
    const ground = new T.Mesh(new T.CircleGeometry(89, 96), groundMat);
    ground.rotation.x = -Math.PI / 2; ground.position.y = 0.001;
    g.add(ground);
    const contactRT = (w, h) => new T.WebGLRenderTarget(w, h, { minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: true });
    const nearA = contactRT(8, 8), nearB = contactRT(8, 8), wideA = new T.WebGLRenderTarget(8, 8, { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false }), wideB = new T.WebGLRenderTarget(8, 8, { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false }), hitRT = contactRT(8, 8), contactMap = contactRT(8, 8);
    const bakeCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const bakeMat = new T.ShaderMaterial({
      side: T.DoubleSide, uniforms: { floorY: { value: 0 }, reach: { value: 1 }, curve: { value: 1 } },
      vertexShader: 'varying float vH;\nuniform float floorY;\nvoid main() { vec4 w = modelMatrix * vec4( position, 1.0 ); vH = w.y - floorY; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: 'varying float vH;\nuniform float reach;\nuniform float curve;\nvoid main() { float a = pow( clamp( 1.0 - vH / reach, 0.0, 1.0 ), curve ); gl_FragColor = vec4( a, a, a, 1.0 ); }'
    });
    const castMat = new T.ShaderMaterial({
      side: T.DoubleSide, depthTest: false, depthWrite: false, uniforms: { lamp: { value: new T.Vector3() }, floorY: { value: 0 } },
      vertexShader: 'uniform vec3 lamp;\nuniform float floorY;\nvoid main() { vec4 w = modelMatrix * vec4( position, 1.0 ); float h = lamp.y - w.y; if ( h < 0.01 ) { gl_Position = vec4( 0.0, 0.0, 2.0, 1.0 ); return; } vec3 q = lamp + ( w.xyz - lamp ) * ( ( lamp.y - floorY ) / h ); q.y = floorY + 0.0005; gl_Position = projectionMatrix * viewMatrix * vec4( q, 1.0 ); }',
      fragmentShader: 'void main() { gl_FragColor = vec4( 1.0 ); }'
    });
    const addMat = new T.ShaderMaterial({
      depthTest: false, depthWrite: false, transparent: true, blending: T.AdditiveBlending, uniforms: { src: { value: null }, weight: { value: 0 } },
      vertexShader: 'varying vec2 vU;\nvoid main() { vU = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
      fragmentShader: 'varying vec2 vU;\nuniform sampler2D src;\nuniform float weight;\nvoid main() { float a = texture2D( src, vU ).r * weight; gl_FragColor = vec4( a, a, a, 1.0 ); }'
    });
    const quadCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), quadScene = new T.Scene();
    const blurMat = new T.ShaderMaterial({
      depthTest: false, depthWrite: false, uniforms: { src: { value: null }, step: { value: new T.Vector2() } },
      vertexShader: 'varying vec2 vU;\nvoid main() { vU = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
      fragmentShader: 'varying vec2 vU;\nuniform sampler2D src;\nuniform vec2 step;\nvoid main() { float w[5]; w[0] = 0.2270270; w[1] = 0.1945946; w[2] = 0.1216216; w[3] = 0.0540540; w[4] = 0.0162162; float s = texture2D( src, vU ).r * w[0]; for ( int i = 1; i < 5; i++ ) { s += texture2D( src, vU + step * float( i ) ).r * w[i]; s += texture2D( src, vU - step * float( i ) ).r * w[i]; } gl_FragColor = vec4( s, s, s, 1.0 ); }'
    });
    const mixMat = new T.ShaderMaterial({
      depthTest: false, depthWrite: false, uniforms: { nearMap: { value: null }, wideMap: { value: null }, nearK: { value: 1 }, wideK: { value: 1 } },
      vertexShader: 'varying vec2 vU;\nvoid main() { vU = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
      fragmentShader: 'varying vec2 vU;\nuniform sampler2D nearMap;\nuniform sampler2D wideMap;\nuniform float nearK;\nuniform float wideK;\nvoid main() { float a = 1.0 - ( 1.0 - texture2D( nearMap, vU ).r * nearK ) * ( 1.0 - texture2D( wideMap, vU ).r * wideK ); gl_FragColor = vec4( a, a, a, 1.0 ); }'
    });
    const quad = new T.Mesh(new T.PlaneGeometry(2, 2), blurMat);
    quad.frustumCulled = false;
    quadScene.add(quad);
    const contactU = { contactMap: { value: contactMap.texture }, contactView: { value: new T.Matrix4() }, contactOn: { value: 0 } };
    const floorRingU = { rgO: { value: new T.Vector3() }, rgFar: { value: new T.Vector3() }, rgY: { value: STUDIO_RINGS.map(r => r.y) }, rgA: { value: STUDIO_RINGS.map(r => r.a) }, rgR: { value: STUDIO_RINGS.map(r => r.r) }, rgW: { value: STUDIO_RINGS.map(r => r.w) }, rgL: { value: STUDIO_RINGS.map(() => new T.Vector3()) }, rgN: { value: STUDIO_RINGS.length }, pnN: { value: 0 }, pnP: { value: Array.from({ length: 64 }, () => new T.Vector4()) }, pnC: { value: Array.from({ length: 64 }, () => new T.Vector3()) } };
    let panel = null;
    groundMat.customProgramCacheKey = () => 'studio-ring-floor';
    groundMat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, contactU, floorRingU);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vContactW;').replace('#include <project_vertex>', '#include <project_vertex>\nvContactW = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vContactW;\nuniform sampler2D contactMap;\nuniform mat4 contactView;\nuniform float contactOn;\n' + FLOOR_RING_GLSL).replace('#include <tonemapping_fragment>', 'gl_FragColor.rgb = gl_FragColor.rgb * ringFloor( vContactW ) / PI + rgFar;\nif ( contactOn > 0.5 ) { vec4 cp = contactView * vec4( vContactW, 1.0 ); vec2 cu = cp.xy * 0.5 + 0.5; float ce = smoothstep( 0.0, 0.08, min( min( cu.x, 1.0 - cu.x ), min( cu.y, 1.0 - cu.y ) ) ); gl_FragColor.rgb *= 1.0 - texture2D( contactMap, clamp( cu, 0.0, 1.0 ) ).r * ce; }\n#include <tonemapping_fragment>');
    };
    function runQuad(renderer, mat, target) {
      quad.material = mat;
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(quadScene, quadCam);
    }
    function ringLamps(at) {
      const out = [], lamp = new T.Vector3();
      g.updateMatrixWorld(true);
      if (panel) {
        panel.pts.forEach((pt, i) => {
          lamp.set(pt.x, PANEL_Y, pt.z).applyMatrix4(g.matrixWorld);
          const dx = lamp.x - at.x, dy = lamp.y - at.y, dz = lamp.z - at.z, d2 = dx * dx + dy * dy + dz * dz, c = floorRingU.pnC.value[i];
          out.push({ p: lamp.clone(), w: pt.a * (0.2126 * c.x + 0.7152 * c.y + 0.0722 * c.z + 1e-6) * dy * dy / (d2 * d2) });
        });
      }
      if (!panel) STUDIO_RINGS.forEach(r => {
        const straight = 2 * r.a, bend = Math.PI * r.r, loop = 2 * straight + 2 * bend, n = STUDIO.ringSamples, step = loop / n;
        for (let i = 0; i < n; i++) {
          let d = (i + 0.5) * step;
          if (d < straight) lamp.set(-r.a + d, r.y, r.r);
          else if ((d -= straight) < bend) { const t = Math.PI / 2 - d / r.r; lamp.set(r.a + Math.cos(t) * r.r, r.y, Math.sin(t) * r.r); }
          else if ((d -= bend) < straight) lamp.set(r.a - d, r.y, -r.r);
          else { d -= straight; const t = -Math.PI / 2 - d / r.r; lamp.set(-r.a + Math.cos(t) * r.r, r.y, Math.sin(t) * r.r); }
          lamp.applyMatrix4(g.matrixWorld);
          const dx = lamp.x - at.x, dy = lamp.y - at.y, dz = lamp.z - at.z, d2 = dx * dx + dy * dy + dz * dz;
          out.push({ p: lamp.clone(), w: step * dy * dy / (d2 * d2) });
        }
      });
      const sum = out.reduce((a, l) => a + l.w, 0) || 1;
      for (const l of out) l.w /= sum;
      return out;
    }
    function blurPasses(renderer, a, b, passes, spread) {
      for (let i = 0; i < passes; i++) {
        blurMat.uniforms.src.value = a.texture; blurMat.uniforms.step.value.set(spread / a.width, 0); runQuad(renderer, blurMat, b);
        blurMat.uniforms.src.value = b.texture; blurMat.uniforms.step.value.set(0, spread / a.height); runQuad(renderer, blurMat, a);
      }
    }
    let bakedFor = '';
    function bakeContact(box, car, renderer) {
      const id = car.uuid + box.min.toArray().concat(box.max.toArray()).map(v => v.toFixed(3)).join();
      if (id === bakedFor) return;
      bakedFor = id;
      carLights.updateMatrixWorld(true);
      const size = box.getSize(new T.Vector3()), mid = box.getCenter(new T.Vector3());
      const hx = size.x / 2 + STUDIO.contactMargin, hz = size.z / 2 + STUDIO.contactMargin;
      const fy = carLights.matrixWorld.elements[13], w = new T.Vector3(mid.x, 0, mid.z).applyMatrix4(carLights.matrixWorld);
      bakeCam.left = -hx; bakeCam.right = hx; bakeCam.top = hz; bakeCam.bottom = -hz; bakeCam.near = 0; bakeCam.far = STUDIO.contactReach + 0.2;
      bakeCam.position.set(w.x, fy - 0.001, w.z); bakeCam.up.set(0, 0, 1); bakeCam.lookAt(w.x, fy + 1, w.z);
      bakeCam.updateProjectionMatrix(); bakeCam.updateMatrixWorld(true);
      const nw = 1024, nh = Math.max(64, Math.round(nw * hz / hx)), ww = 512, wh = Math.max(32, Math.round(ww * hz / hx));
      nearA.setSize(nw, nh); nearB.setSize(nw, nh); contactMap.setSize(nw, nh); wideA.setSize(ww, wh); wideB.setSize(ww, wh); hitRT.setSize(ww, wh);
      const swapped = [];
      car.traverse(o => {
        if (!o.isMesh) return;
        if (!o.visible || !o.castShadow) { if (o.visible) { o.visible = false; swapped.push([o, null]); } return; }
        swapped.push([o, o.material]); o.material = bakeMat;
      });
      const prevClear = renderer.autoClear, prevTarget = renderer.getRenderTarget(), prevColor = renderer.getClearColor(new T.Color()), prevAlpha = renderer.getClearAlpha(), prevAuto = renderer.shadowMap.autoUpdate;
      renderer.shadowMap.autoUpdate = false;
      renderer.setClearColor(0x000000, 1);
      bakeMat.uniforms.floorY.value = fy;
      bakeMat.uniforms.reach.value = STUDIO.contactReach; bakeMat.uniforms.curve.value = 1;
      renderer.setRenderTarget(nearA); renderer.clear(); renderer.render(car, bakeCam);
      for (const [o, m] of swapped) if (m) o.material = castMat;
      castMat.uniforms.floorY.value = fy;
      renderer.setRenderTarget(wideA); renderer.clear();
      for (const lamp of ringLamps(new T.Vector3(w.x, fy, w.z))) {
        castMat.uniforms.lamp.value.copy(lamp.p);
        renderer.setRenderTarget(hitRT); renderer.clear(); renderer.render(car, bakeCam);
        addMat.uniforms.src.value = hitRT.texture; addMat.uniforms.weight.value = lamp.w;
        quad.material = addMat; renderer.setRenderTarget(wideA); renderer.autoClear = false; renderer.render(quadScene, quadCam); renderer.autoClear = prevClear;
      }
      for (const [o, m] of swapped) { if (m) o.material = m; else o.visible = true; }
      blurPasses(renderer, nearA, nearB, 1, STUDIO.contactBlur);
      blurPasses(renderer, wideA, wideB, 1, STUDIO.ringBlur);
      mixMat.uniforms.nearMap.value = nearA.texture; mixMat.uniforms.wideMap.value = wideA.texture;
      mixMat.uniforms.nearK.value = STUDIO.contact; mixMat.uniforms.wideK.value = STUDIO.ambient;
      runQuad(renderer, mixMat, contactMap);
      renderer.setRenderTarget(prevTarget); renderer.setClearColor(prevColor, prevAlpha); renderer.shadowMap.autoUpdate = prevAuto;
      contactU.contactView.value.multiplyMatrices(bakeCam.projectionMatrix, bakeCam.matrixWorldInverse);
      contactU.contactOn.value = 1;
    }
    const ringGeo = STUDIO_RINGS.map((r, i) => ({ k: i + 1, c: [0, r.y, 0], ax: [1, 0], a: r.a, r: r.r, w: r.w })), ringLe = ringGeo.map(() => new T.Vector3()), ringPick = ringGeo.map(() => new T.Color(1, 1, 1));
    const ringMats = [], ringMeshes = [], ringRects = [], ringSpots = [], ringLook = new T.Vector3();
    const ringFade = (cam, step) => {
      if (!cam.isPerspectiveCamera) return 1;
      cam.getWorldDirection(ringLook);
      const span = (RING_FADE[1] - RING_FADE[0]) / (RING_STEPS + 1), from = RING_FADE[0] + step * span;
      const t = Math.max(0, Math.min(1, (Math.asin(Math.max(-1, Math.min(1, -ringLook.y))) - from) / (2 * span)));
      return 1 - t * t * (3 - 2 * t);
    };
    for (const r of ringGeo) {
      const loop = (path, rad) => {
        path.moveTo(-r.a, -rad); path.lineTo(r.a, -rad); path.absarc(r.a, 0, rad, -Math.PI / 2, Math.PI / 2, false); path.lineTo(-r.a, rad); path.absarc(-r.a, 0, rad, Math.PI / 2, Math.PI * 1.5, false);
        return path;
      };
      const shape = loop(new T.Shape(), r.r + r.w / 2);
      shape.holes.push(loop(new T.Path(), r.r - r.w / 2));
      const mat = new T.MeshBasicMaterial({ color: 0xffffff, side: T.DoubleSide, toneMapped: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending });
      const mesh = new T.Mesh(new T.ShapeGeometry(shape, 24), mat);
      mesh.rotation.x = Math.PI / 2; mesh.position.set(r.c[0], r.c[1], r.c[2]); mesh.userData.glow = true;
      const le = ringLe[ringMats.length], pick = ringPick[ringMats.length], step = Math.min(RING_STEPS - 1, ringGeo.length - 1 - ringMats.length);
      mesh.onBeforeRender = (rr, sc, cam) => trueHue(mat.color, pick, Math.max(le.x, le.y, le.z) * ringFade(cam, step), rr.toneMappingExposure || 1);
      g.add(mesh); ringMats.push(mat); ringMeshes.push(mesh);
      const bow = 2 * r.r / Math.PI;
      for (const [x, z, sx, sz, gain] of [[0, r.r, 2 * r.a, r.w, 1], [0, -r.r, 2 * r.a, r.w, 1], [r.a + bow, 0, r.w, 2 * r.r, Math.PI / 2], [-r.a - bow, 0, r.w, 2 * r.r, Math.PI / 2]]) {
        const rect = new T.RectAreaLight(0xffffff, 0, sx, sz);
        rect.position.set(r.c[0] + x, r.c[1] - 0.01, r.c[2] + z); rect.rotation.set(-Math.PI / 2, 0, 0);
        rect.userData.ring = ringRects.length >> 2; rect.userData.gain = gain; rect.userData.orig = { p: rect.position.clone(), w: sx, h: sz, gain };
        carLights.add(rect); ringRects.push(rect);
      }
    }
    const outer = ringGeo[ringGeo.length - 1], inner = ringGeo[0], high = (outer.c[1] + inner.c[1]) / 2, side = (outer.r + inner.r) / 2, end = (outer.a + inner.a) / 2 + 2 * side / Math.PI;
    for (const [x, z] of [[0, side], [0, -side], [end, 0], [-end, 0]]) {
      const sp = new T.SpotLight(0xffffff, 0, 0, Math.min(1.2, Math.max(0.35, Math.atan(2.8 / high))), 1, 2);
      sp.position.set(x, high - 0.02, z);
      sp.userData.orig = sp.position.clone();
      sp.shadow.camera.up.set(0, 0, 1);
      sp.castShadow = true;
      sp.shadow.mapSize.set(1024, 1024);
      sp.shadow.radius = 6;
      sp.userData.soft = { radius: 6, angle: sp.angle };
      sp.shadow.bias = -0.0004;
      sp.shadow.normalBias = 0.01;
      ringSpots.push(sp);
    }
    for (const sp of ringSpots) carLights.add(sp, sp.target);
    const partPick = Array.from({ length: PANEL_PARTS }, () => new T.Color(1, 1, 1)), partLe = Array.from({ length: PANEL_PARTS }, () => new T.Vector3()), partShow = Array.from({ length: PANEL_PARTS }, () => new T.Color());
    const panelU = { pnTex: { value: null }, pnCol: { value: partShow } };
    const panelMat = new T.MeshBasicMaterial({ color: 0xffffff, side: T.DoubleSide, toneMapped: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending });
    panelMat.customProgramCacheKey = () => 'studio-panel';
    panelMat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, panelU);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vPn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPn = uv;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vPn;\nuniform sampler2D pnTex;\nuniform vec3 pnCol[ ' + PANEL_PARTS + ' ];')
        .replace('vec4 diffuseColor = vec4( diffuse, opacity );', 'float pnA = texture2D( pnTex, vPn ).r; int pnId = int( texelFetch( pnTex, ivec2( vPn * vec2( textureSize( pnTex, 0 ) ) ), 0 ).g * 255.0 / 32.0 + 0.5 ); vec4 diffuseColor = vec4( pnCol[ pnId ], opacity * pnA );');
    };
    const panelMesh = new T.Mesh(new T.PlaneGeometry(2 * PANEL_HALF, 2 * PANEL_HALF), panelMat);
    panelMesh.rotation.x = Math.PI / 2; panelMesh.position.set(0, PANEL_Y, 0); panelMesh.userData.glow = true; panelMesh.visible = false;
    panelMesh.onBeforeRender = (rr, sc, cam) => { const f = ringFade(cam, 0), ex = rr.toneMappingExposure || 1; partShow.forEach((c, k) => trueHue(c, partPick[k], Math.max(partLe[k].x, partLe[k].y, partLe[k].z) * f, ex)); };
    g.add(panelMesh);
    const ringSpec = { geo: ringGeo, le: ringLe, panel: null }, partNames = Object.fromEntries(Object.entries(PANELS).map(([k, p]) => [k, p.parts]));
    let panelId = 'rings';
    function usePanel(id) {
      if (id === panelId) return;
      panelId = id; bakedFor = '';
      panel = id === 'rings' ? null : panelData(id);
      panelTrim(id);
      for (const m of ringMeshes) m.visible = !panel;
      panelMesh.visible = !!panel;
      floorRingU.rgN.value = panel ? 0 : STUDIO_RINGS.length;
      floorRingU.pnN.value = panel ? panel.pts.length : 0;
      if (panel) panel.pts.forEach((pt, i) => floorRingU.pnP.value[i].set(pt.x, PANEL_Y, pt.z, pt.a));
      ringSpec.geo = panel ? [] : ringGeo;
      ringSpec.panel = panel ? { shape: Object.keys(PANELS).indexOf(id), y: PANEL_Y, le: partLe } : null;
      panelU.pnTex.value = panel ? panel.tex : null;
      ringRects.forEach((rect, i) => {
        const o = rect.userData.orig, r = panel && panel.rects[i % 4][i >> 2];
        if (!panel) { rect.position.copy(o.p); rect.width = o.w; rect.height = o.h; rect.userData.gain = o.gain; rect.userData.parts = null; return; }
        rect.userData.gain = 0; rect.userData.parts = r ? r.parts : null;
        if (r) { rect.position.set(r.x, PANEL_Y - 0.01, r.z); rect.width = r.w; rect.height = r.h; }
      });
      ringSpots.forEach((sp, i) => {
        const s = panel && panel.spots[i];
        if (s) sp.position.set(s[0], PANEL_Y - 0.02, s[1]); else sp.position.copy(sp.userData.orig);
      });
    }
    function panelPng() {
      if (panel.png) return panel.png;
      const n = PANEL_RES, c = document.createElement('canvas');
      c.width = c.height = n;
      const cx = c.getContext('2d'), img = cx.createImageData(n, n), src = panel.tex.image.data, d = img.data;
      for (let j = 0; j < n; j++) {
        const row = (n - 1 - j) * n;
        for (let i = 0; i < n; i++) { const s = (j * n + i) * 2, t = (row + i) * 4; d[t] = src[s]; d[t + 1] = src[s + 1]; d[t + 3] = 255; }
      }
      cx.putImageData(img, 0, 0);
      return (panel.png = c.toDataURL('image/png').split(',')[1]);
    }
    function fitCar(box, car, renderer) {
      carLights.updateMatrixWorld(true);
      g.updateMatrixWorld(true); g.getWorldPosition(floorRingU.rgO.value);
      fitSpots(ringSpots, box);
      if (car && renderer) bakeContact(box, car, renderer);
    }
    function dispose() { for (const t of [nearA, nearB, wideA, wideB, hitRT, contactMap]) t.dispose(); for (const m of ringMats) m.dispose(); bakeMat.dispose(); castMat.dispose(); addMat.dispose(); blurMat.dispose(); mixMat.dispose(); quad.geometry.dispose(); }
    let lightTint = new T.Color(1, 1, 1), lightK = 1;
    function setLights({ color, level, rings, baseColor, baseLevel, ceiling }) {
      usePanel(PANELS[ceiling] ? ceiling : 'rings');
      const parts = panel ? rings : null;
      if (panel) rings = null;
      ringGeo.forEach((r, i) => {
        const ring = rings && rings[i], rc = new T.Color(ring ? ring.color : color), rl = ring ? ring.level : level;
        const lin = v => v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4), lc = new T.Color(lin(rc.r), lin(rc.g), lin(rc.b));
        ringLe[i].set(lc.r, lc.g, lc.b).multiplyScalar(RING_GLOW * rl);
        ringPick[i].copy(rc);
        floorRingU.rgL.value[i].copy(ringLe[i]);
        for (const rect of ringRects) if (rect.userData.ring === i) { rect.color.copy(lc); rect.intensity = RING_GLOW * rl * rect.userData.gain; }
      });
      if (panel) {
        const lin = v => v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
        for (let k = 0; k < PANEL_PARTS; k++) {
          const pt = parts && parts[k], pc = new T.Color(pt ? pt.color : color), pl = k < panel.np ? (pt ? pt.level : level) : 0;
          partPick[k].copy(pc); partLe[k].set(lin(pc.r), lin(pc.g), lin(pc.b)).multiplyScalar(RING_GLOW * pl);
        }
        const mix = (out, w, scale) => { out.set(0, 0, 0); for (let k = 0; k < panel.np; k++) out.addScaledVector(partLe[k], w[k] * scale); return out; };
        panel.pts.forEach((pt, i) => mix(floorRingU.pnC.value[i], pt.parts, 1 / pt.a));
        const v = new T.Vector3();
        for (const rect of ringRects) {
          if (!rect.userData.parts) { rect.intensity = 0; continue; }
          mix(v, rect.userData.parts, 1);
          const peak = Math.max(v.x, v.y, v.z);
          rect.intensity = peak; if (peak > 0) rect.color.setRGB(v.x / peak, v.y / peak, v.z / peak);
        }
      }
      const cl = new T.Color(baseColor || color), k = (baseLevel == null ? level : baseLevel) / 0.5;
      lightTint.copy(cl); lightK = k;
      skyMat.color.copy(cl).multiplyScalar(k);
      floorRingU.rgFar.value.set(bot.r, bot.g, bot.b).multiply(new T.Vector3(cl.r, cl.g, cl.b)).multiplyScalar(k);
    }
    return Promise.resolve({
      group: g, light: null, view: { yaw: 2.44, pitch: 0.08 }, reflect: 0, floorRough: 0, bloom: [0, 0], sink: 0, sealed: true, lift: 0, night: false,
      setLights, ceilingSoon: (id, done) => panelSoon(PANELS[id] ? id : 'rings', done), fitCar, dispose, occluders: [], carLights, beams: false, fog: null, floor: null, floorIds: [], wallIds: [], tone: null,
      carDiffuse: 1, carInside: STUDIO.inside, carSpec: CAR_SPEC, carSharp: CAR_SHARP, glassSpec: GLASS_SPEC, rings: ringGeo.length, ringSpec, ceilings: Object.fromEntries(Object.entries(PANELS).map(([k, p]) => [k, p.name])), ceilingParts: partNames, ceilingShape, ringSpecK: RING_SPEC_K, ringSpecGain: RING_SPEC_GAIN,
      mirrors: [], reflectors: [], panels: null, filmic: true, blender: null, studio: true,
      room: { r: 40, y1: 30, yaw: 0, home: false }, exposure: [STUDIO.exposure], vignette: STUDIO.vignette,
      studioJob: () => ({ cal: STUDIO.cal, sky: STUDIO.sky, horizon: STUDIO.horizon, ground: STUDIO.ground, floorAlbedo: STUDIO.floorAlbedo, tint: lightTint.toArray(), level: lightK, rings: panel ? [] : ringGeo.map((r, i) => ({ c: r.c, a: r.a, r: r.r, w: r.w, light: ringLe[i].toArray() })), panel: panel ? { y: PANEL_Y, half: PANEL_HALF, mask: panelPng(), parts: partLe.slice(0, panel.np).map(v => v.toArray()) } : null })
    });
  }

  return { build: (kind, data) => kind === 'showroom' ? showroom(data) : kind === 'studio' ? studio() : Promise.resolve(null) };
};
