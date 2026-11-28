window.LiverySets = function (T, renderer, changed) {
  let rectShadowPatched = false;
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
    T.ShaderChunk.lights_fragment_begin = c.replace(call[0], '\t\t{ vec3 rdD = reflectedLight.directDiffuse; vec3 rdS = reflectedLight.directSpecular;\n'
      + call[0]
      + '\t\t#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS ) && defined( SHADOWMAP_TYPE_PCF )\n'
      + '\t\tfloat rsh = receiveShadow && rectAreaLight.color.r + rectAreaLight.color.g + rectAreaLight.color.b > 0.0 ? rectShadow( spotShadowMap[ i ], spotLightShadows[ i ].shadowMapSize, spotLightShadows[ i ].shadowBias, spotLightShadows[ i ].shadowRadius, vSpotLightCoord[ i ] ) : 1.0;\n'
      + '\t\treflectedLight.directDiffuse = rdD + ( reflectedLight.directDiffuse - rdD ) * rsh;\n'
      + '\t\treflectedLight.directSpecular = rdS + ( reflectedLight.directSpecular - rdS ) * rsh;\n'
      + '\t\t#elif defined( FLOOR_VIS )\n'
      + '\t\treflectedLight.directDiffuse = rdD + ( reflectedLight.directDiffuse - rdD ) * floorVis;\n'
      + '\t\treflectedLight.directSpecular = rdS + ( reflectedLight.directSpecular - rdS ) * floorVis;\n'
      + '\t\t#endif\n\t\t}\n');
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

  function lightPatches(root, cell) {
    root.updateMatrixWorld(true);
    const bins = new Map(), v = [new T.Vector3(), new T.Vector3(), new T.Vector3()], e1 = new T.Vector3(), e2 = new T.Vector3();
    root.traverse(o => {
      if (!o.isMesh || !o.material || !(o.material.name || '').startsWith('showroom-light')) return;
      const p = o.geometry.attributes.position, idx = o.geometry.index, n = idx ? idx.count : p.count;
      for (let i = 0; i < n; i += 3) {
        for (let j = 0; j < 3; j++) v[j].fromBufferAttribute(p, idx ? idx.getX(i + j) : i + j).applyMatrix4(o.matrixWorld);
        const f = e1.subVectors(v[1], v[0]).cross(e2.subVectors(v[2], v[0])), area = f.length() / 2;
        if (area <= 0) continue;
        const cx = (v[0].x + v[1].x + v[2].x) / 3, cy = (v[0].y + v[1].y + v[2].y) / 3, cz = (v[0].z + v[1].z + v[2].z) / 3;
        const key = Math.floor(cx / cell) + ',' + Math.floor(cz / cell);
        const b = bins.get(key) || { a: 0, down: 0, at: new T.Vector3(), n: new T.Vector3() };
        b.a += area;
        if (f.y < 0) {
          b.down += area;
          b.at.x += cx * area; b.at.y += cy * area; b.at.z += cz * area;
          b.n.addScaledVector(f, 0.5);
        }
        bins.set(key, b);
      }
    });
    const out = [];
    for (const b of bins.values()) if (b.down > 0) out.push({ c: b.at.divideScalar(b.down), area: b.a, dir: b.n.normalize() });
    return out;
  }

  async function showroom(buf) {
    if (!buf) return null;
    if (T.RectAreaLightUniformsLib) T.RectAreaLightUniformsLib.init();
    rectShadows();
    const gltf = await new Promise((ok, no) => new T.GLTFLoader().parse(buf, '', ok, no));
    const meta = JSON.parse(gltf.scene.userData.livrea || '{}');
    if (!meta.version) return null;
    const g = new T.Group(), carLights = new T.Group(), spot = new T.Vector3().fromArray(meta.spot);
    const panels = lightPanels(gltf.scene), PATCH = 0.9, patches = lightPatches(gltf.scene, PATCH);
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
    let floorMesh = null, floorMat = null, panelMap = null, floorAlbedo = null;
    const emitters = [];
    const ptCell = new T.MeshStandardMaterial({ color: 0x000000, roughness: 1, emissive: 0xffffff, emissiveIntensity: meta.glow });
    ptCell.userData.glow = meta.glow;
    const ptGlass = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, transparent: true, opacity: 0.06 });
    const ptMade = new Map();
    const cellMat = new T.MeshBasicMaterial({ color: new T.Color(meta.glow, meta.glow, meta.glow), toneMapped: true });
    const glassMat = new T.MeshBasicMaterial({ color: new T.Color(1, 1, 1), transparent: true, opacity: 0.06, depthWrite: false });
    room.traverse(o => {
      if (!o.isMesh) return;
      const src = o.material, name = (src && src.name) || '';
      if (name.startsWith('showroom-floor-albedo')) {
        floorAlbedo = src.map;
        o.visible = false;
        o.userData.ptSkip = true;
        return;
      }
      if (name.startsWith('showroom-floor')) {
        panelMap = panelMap || src.emissiveMap || null;
        floorMat = floorMat || new T.MeshStandardMaterial({ dithering: true, roughness: meta.floorRough * 0.5, metalness: 0, lightMap: src.map, envMapIntensity: 1 });
        floorMat.userData.floorVisOwn = true;
        floorMat.onBeforeCompile = sh => {
          unlit(sh);
          const split = panelMap
            ? '{\nvec3 pd = texture2D( panelMap, vLightMapUv ).rgb * lightMapIntensity * PI;\npd = min( pd, irradiance );\nirradiance = ( irradiance - pd ) * floorVis + pd * panelVis;\n}'
            : 'irradiance *= floorVis * floorVis * floorVis;';
          if (panelMap) {
            sh.uniforms.panelMap = { value: panelMap };
            sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D panelMap;');
          }
          sh.fragmentShader = sh.fragmentShader.replace('iblIrradiance = vec3( 0.0 );', 'iblIrradiance = vec3( 0.0 );\n#ifdef FLOOR_VIS\n' + split + '\n#endif');
        };
        floorMat.customProgramCacheKey = () => panelMap ? 'showroomFloorSplit' : 'showroomFloor';
        if (!baked.includes(floorMat)) baked.push(floorMat);
        o.material = floorMat;
        o.receiveShadow = true;
        floorMesh = o;
      } else if (name.startsWith('showroom-light')) {
        o.material = cellMat;
        o.userData.pt = ptCell;
        o.userData.glow = true;
        emitters.push(o);
      } else if (name.startsWith('showroom-glass')) {
        o.material = glassMat;
        o.userData.pt = ptGlass;
      } else if (name.startsWith('showroom-room')) {
        if (!made.has(src)) {
          const m = new T.MeshStandardMaterial({ dithering: true, map: src.map, color: src.color.clone(), roughness: src.roughness, metalness: src.metalness, lightMap: src.emissiveMap, envMapIntensity: 1 });
          m.userData.base = src.color.clone();
          m.onBeforeCompile = bakedLight;
          m.customProgramCacheKey = () => 'showroomRoom';
          made.set(src, m); live.push(m);
          ptMade.set(src, new T.MeshStandardMaterial({ map: src.map, color: src.color.clone(), roughness: src.roughness, metalness: src.metalness }));
        }
        o.material = made.get(src);
        o.userData.pt = ptMade.get(src);
      } else {
        if (!made.has(src)) { const m = new T.MeshBasicMaterial({ dithering: true, lightMap: src.map }); made.set(src, m); baked.push(m); }
        o.material = made.get(src);
      }
      if (src && src !== o.material) src.dispose();
    });
    if (!floorMesh) return null;
    floorMesh.userData.pt = new T.MeshStandardMaterial({ map: floorAlbedo, color: floorAlbedo ? 0xffffff : 0x808080, roughness: meta.floorRough, metalness: 0 });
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
      mesh.userData.pt = new T.MeshStandardMaterial({ color: new T.Color(0.8, 0.8, 0.8), metalness: 1, roughness: 0 });
      turn.add(mesh);
      mirrors.push({ mesh, mat, normal: n.clone().applyAxisAngle(up, turnBy).toArray(), point: o.clone().applyAxisAngle(up, turnBy).toArray(), blur: 0, clip: true });
    }
    mirrors.push({ mesh: floorMesh, mat: floorMat, normal: [0, 1, 0], point: [0, 0, 0], blur: 2, clip: true, gain: { value: 0.8 } });
    const rects = [], shares = [], panelRects = [], roomRects = [];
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
        sp.shadow.mapSize.set(1024, 1024);
        sp.shadow.radius = split > 1 ? 3 : 6;
        sp.shadow.bias = -0.0004;
        sp.shadow.normalBias = 0.01;
        sp.shadow.camera.near = Math.max(0.1, dist - carReach - 0.5);
        sp.shadow.camera.far = dist + carReach + 0.5;
        carLights.add(sp, sp.target);
      }
    }
    const pathRects = patches.map(q => {
      const c = q.c.clone().sub(spot).applyAxisAngle(up, turnBy), d = q.dir.clone().applyAxisAngle(up, turnBy);
      const r = new T.RectAreaLight(0xffffff, 1, PATCH, PATCH);
      r.position.copy(c).addScaledVector(d, 0.01);
      r.lookAt(c.clone().add(d));
      r.userData.share = q.area / (PATCH * PATCH);
      r.visible = false;
      g.add(r);
      return r;
    });
    const lo = local(meta.room.lo), hi = local(meta.room.hi);
    const bloom = [0.8, 0.6], exposure = [1];
    function setLights({ color, level }) {
      const c = new T.Color(color);
      for (const m of baked) { m.color.copy(c); m.lightMapIntensity = meta.scale * level; }
      for (const m of live) { m.color.copy(m.userData.base); if (m.metalness < 0.5) m.color.multiply(c); m.lightMapIntensity = (meta.roomScale || meta.scale) * level; }
      cellMat.color.copy(c).multiplyScalar(meta.glow * level);
      rects.forEach((r, i) => { r.color.copy(c); r.intensity = meta.glow * level * shares[i]; });
      for (const r of roomRects) { r.color.copy(c); r.intensity = meta.glow * level * r.userData.share; }
      for (const r of pathRects) { r.color.copy(c); r.intensity = meta.glow * level * r.userData.share; }
      ptCell.emissive.copy(c);
      ptCell.emissiveIntensity = meta.glow * level;
    }
    return {
      group: g, light: null, view: { yaw: 2.44, pitch: 0.12 }, reflect: 0, floorRough: 0.1, bloom, sink: 0.004, sealed: true, lift: 0, night: false,
      setLights, occluders: [], carLights, beams: false, fog: null, floor: null,
      mirrors, floorVis: floorMat, reflectors: [floorMat, ...mirrorMats, ...live], panels: panelRects, filmic: true, emitters, blender: { spot: spot.toArray(), turn: turnBy },
      room: { x0: Math.min(lo.x, hi.x) + 0.5, x1: Math.max(lo.x, hi.x) - 0.5, z0: Math.min(lo.z, hi.z) + 0.5, z1: Math.max(lo.z, hi.z) - 0.5, y1: Math.max(lo.y, hi.y) - 0.3, yaw: turnBy },
      exposure, pathLights: live.length && floorAlbedo && pathRects.length ? pathRects : null, pathCells: ptCell
    };
  }

  return { build: (kind, data) => kind === 'showroom' ? showroom(data) : Promise.resolve(null) };
};
