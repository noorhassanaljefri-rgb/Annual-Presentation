/* =====================================================================
   3D WORLD — the SAPTCO logo as a real-time WebGL object (Three.js r128)
   - Logo extruded from traced vector data (window.LOGO): exact shape,
     ~11 KB instead of a mesh file, so no Draco/GLB download is needed.
   - Custom GLSL shaders: background atmosphere, light-pool floor,
     energy ring, gold dust, and a light-sweep on the logo surface.
   - Scroll keyframes: each <section data-scene="..."> moves the logo,
     camera and atmosphere; the engine eases between them.
   - Interaction: pointer parallax, drag/touch to rotate (with inertia),
     hover glow, click to spin the star.
   ===================================================================== */
(function () {
  'use strict';
  const SCENE = window.SCENE3D = { ok: false };

  function hasWebGL() {
    try { const c = document.createElement('canvas'); return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl'))); }
    catch (e) { return false; }
  }
  if (!window.THREE || !window.LOGO || !hasWebGL()) { document.documentElement.classList.add('no-gl'); return; }

  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canvas = document.getElementById('gl');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  } catch (e) { document.documentElement.classList.add('no-gl'); return; }

  const isSmall = () => innerWidth < 760;
  let maxDPR = Math.min(devicePixelRatio || 1, isSmall() ? 1.5 : 1.75);
  renderer.setPixelRatio(maxDPR);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.78;
  renderer.outputEncoding = THREE.sRGBEncoding;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x0a0908, 16, 40);
  if (THREE.RoomEnvironment) {
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(new THREE.RoomEnvironment(), 0.04).texture;
  }
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 200);

  /* ---------------- shared uniforms ---------------- */
  const U = {
    uTime: { value: 0 },
    uTint: { value: new THREE.Color(0xd1a743) },
    uGlow: { value: 1 },
    uBeam: { value: 1 },
    uBeamX: { value: -0.25 },
    uFloor: { value: 1 },
    uRing: { value: 0.6 },
    uDust: { value: 1 },
    uRes: { value: new THREE.Vector2(1, 1) },
    uPulse: { value: 0 }
  };

  /* ---------------- background atmosphere (full-screen shader) ---------------- */
  const NOISE = `
    float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    float noise(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x),u.y);}
    float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*noise(p);p*=2.02;a*=.5;}return v;}`;
  const bgMat = new THREE.ShaderMaterial({
    uniforms: U, depthWrite: false, depthTest: false,
    vertexShader: `varying vec2 vUv; void main(){vUv=uv; gl_Position=vec4(position.xy,0.9999,1.0);}`,
    fragmentShader: `
      uniform float uTime,uGlow,uBeam,uBeamX; uniform vec3 uTint; uniform vec2 uRes; varying vec2 vUv;
      ${NOISE}
      void main(){
        vec2 uv=vUv; float asp=uRes.x/uRes.y; vec2 p=(uv-.5)*vec2(asp,1.);
        vec3 base=vec3(.039,.035,.031);
        // warm horizon glow behind the logo
        float g=exp(-pow(length((p-vec2(uBeamX*asp,-.08))*vec2(.55,1.6)),2.)*2.2)*uGlow;
        // slow volumetric smoke
        float sm=fbm(p*1.6+vec2(uTime*.02,-uTime*.015)); float sm2=fbm(p*3.1-vec2(uTime*.03,0.));
        // light shaft from above
        float bx=p.x-uBeamX*asp; float w=.10+.32*(1.-uv.y);
        float beam=smoothstep(w,0.,abs(bx))*smoothstep(.0,.9,uv.y)*uBeam;
        beam*=.55+.45*sm2;
        vec3 col=base+uTint*(g*.22+beam*.1+sm*sm*.045*uGlow);
        // vignette + subtle grain
        col*=1.-smoothstep(.45,1.25,length(p*vec2(.85,1.2)));
        col+= (hash(uv*uRes+uTime)-.5)*.012;
        gl_FragColor=vec4(col,1.);
      }`
  });
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bgMat);
  bg.frustumCulled = false; bg.renderOrder = -10; scene.add(bg);

  /* ---------------- 3D logo ---------------- */
  const L = window.LOGO, SX = 10 / L.bbox[2];
  const toV = p => new THREE.Vector2((p[0] - L.bbox[0] - L.bbox[2] / 2) * SX, -(p[1] - L.bbox[1] - L.bbox[3] / 2) * SX);
  function shape(o) { const s = new THREE.Shape(o.map(toV)); return s; }
  function partGeometry(isStarPart) {
    const shapes = [];
    L.shapes.forEach(sh => {
      const cx = sh.o.reduce((a, p) => a + p[0], 0) / sh.o.length;
      if ((cx > 3450) !== isStarPart) return;
      const s = shape(sh.o); sh.h.forEach(h => s.holes.push(new THREE.Path(h.map(toV)))); shapes.push(s);
    });
    const g = new THREE.ExtrudeGeometry(shapes, { depth: 0.7, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.04, bevelSegments: 4, curveSegments: 2 });
    g.translate(0, 0, -0.35); g.computeBoundingBox();
    const c = new THREE.Vector3(); g.boundingBox.getCenter(c); g.translate(-c.x, -c.y, 0);
    return { g, c };
  }
  // gold with a moving light-sweep injected into the standard PBR shader
  function goldMaterial(face) {
    const m = new THREE.MeshPhysicalMaterial(face
      ? { color: 0x9a6a1c, metalness: 1, roughness: 0.3, clearcoat: 0.3, clearcoatRoughness: 0.3, envMapIntensity: 0.42 }
      : { color: 0x4e3410, metalness: 1, roughness: 0.45, envMapIntensity: 0.3 });
    m.onBeforeCompile = sh => {
      sh.uniforms.uTime = U.uTime; sh.uniforms.uPulse = U.uPulse; sh.uniforms.uHover = HOVER;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWPos=(modelMatrix*vec4(transformed,1.)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime,uPulse,uHover; varying vec3 vWPos;')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          float sweep=smoothstep(.55,0.,abs(vWPos.x+vWPos.y*.6-mod(uTime*2.2,26.)+13.));
          totalEmissiveRadiance+=vec3(1.,.74,.36)*(sweep*.28+uHover*.12+uPulse*.45);`);
    };
    return m;
  }
  const HOVER = { value: 0 };
  const matFace = goldMaterial(true), matSide = goldMaterial(false);
  const logo = new THREE.Group(); scene.add(logo);
  const word = partGeometry(false), star = partGeometry(true);
  const wordMesh = new THREE.Mesh(word.g, [matFace, matSide]); wordMesh.position.copy(word.c);
  const starPivot = new THREE.Group(); starPivot.position.copy(star.c);
  const starMesh = new THREE.Mesh(star.g, [matFace, matSide]); starPivot.add(starMesh);
  logo.add(wordMesh, starPivot);
  const LOGO_H = L.bbox[3] * SX, FLOOR_Y = -LOGO_H / 2 - 0.25;

  // mirrored reflection (fades into the floor shader)
  const reflMatF = matFace.clone(), reflMatS = matSide.clone();
  [reflMatF, reflMatS].forEach(m => { m.transparent = true; m.opacity = 0.22; m.depthWrite = false; m.onBeforeCompile = () => { }; });
  const refl = new THREE.Group(); refl.scale.y = -1; scene.add(refl);
  const rWord = new THREE.Mesh(word.g, [reflMatF, reflMatS]); rWord.position.copy(word.c);
  const rStarPivot = new THREE.Group(); rStarPivot.position.copy(star.c);
  rStarPivot.add(new THREE.Mesh(star.g, [reflMatF, reflMatS])); refl.add(rWord, rStarPivot);


  /* ---------------- FLEET: depot opening + closing garage ----------------
     Procedural Yutong-style Jeddah buses (rounded silver body, black glass band and
     front, roof pods, doors, real «حافلات جدة» decal, LED sign, headlights) drawn as
     InstancedMesh parts. Opening: parked → ignition (lights, idle shake) → drive out.
     Closing: buses roll back in and park.                                        */
  const fleet = new THREE.Group(); scene.add(fleet);
  const BW = 0.9, BH = 1.15, BL = 4.1, CLR = 0.14;
  const ROWS = 3, PER_ROW = isSmall() ? 4 : 9, GAP = 1.45, ROWZ = [-1.4, -6.4, -11.4];
  const TL = new THREE.TextureLoader();
  function profile(len, h, rt, rb) { const s = new THREE.Shape(), a = -len / 2, b = len / 2;
    s.moveTo(a + rb, 0); s.lineTo(b - rb, 0); s.quadraticCurveTo(b, 0, b, rb); s.lineTo(b, h - rt); s.quadraticCurveTo(b, h, b - rt, h);
    s.lineTo(a + rt, h); s.quadraticCurveTo(a, h, a, h - rt); s.lineTo(a, rb); s.quadraticCurveTo(a, 0, a + rb, 0); return s; }
  function sideBody(len, h, rt, rb, w) { // side profile extruded across the width → rounded bus shell, front at +z
    const g = new THREE.ExtrudeGeometry(profile(len, h, rt, rb), { depth: w, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2, curveSegments: 6 });
    g.translate(0, 0, -w / 2); g.rotateY(-Math.PI / 2); return g; }
  const mSilver = new THREE.MeshStandardMaterial({ color: 0x8c9197, metalness: 0.6, roughness: 0.36, envMapIntensity: 0.5 });
  const mGlass = new THREE.MeshStandardMaterial({ color: 0x050608, metalness: 0.9, roughness: 0.08, envMapIntensity: 1.2 });
  const mBlack = new THREE.MeshStandardMaterial({ color: 0x0c0c0e, metalness: 0.4, roughness: 0.45 });
  const mTyre = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.9 });
  const mHub = new THREE.MeshStandardMaterial({ color: 0xb8bcc2, metalness: 0.9, roughness: 0.25 });
  const decalTex = TL.load('img/jb-decal.jpg'); decalTex.encoding = THREE.sRGBEncoding;
  const mDecal = new THREE.MeshStandardMaterial({ map: decalTex, metalness: 0.3, roughness: 0.45 });
  const mLight = () => new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const poolTex = TL.load('img/pool.jpg');
  const mPool = new THREE.MeshBasicMaterial({ map: poolTex, color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const DX = BW / 2 + 0.035;
  // [geometry, material, offsets [x,y,z,rotY], lightKind]  lightKind: 1 headlight, 2 LED sign, 3 floor pool
  const PARTS = [
    [sideBody(BL, BH, 0.3, 0.1, BW - 0.06), mSilver, [[0, CLR, 0, 0]]],
    [sideBody(BL * 0.92, BH * 0.4, 0.14, 0.05, BW - 0.015), mGlass, [[0, CLR + BH * 0.5, -0.1, 0]]],
    [new THREE.BoxGeometry(BW * 0.86, BH * 0.55, 0.05), mGlass, [[0, CLR + BH * 0.66, BL / 2 + 0.03, 0]]],
    [new THREE.BoxGeometry(BW * 0.9, BH * 0.16, 0.05), mBlack, [[0, CLR + BH * 0.21, BL / 2 + 0.03, 0]]],
    [new THREE.BoxGeometry(BW * 0.62, 0.14, BL * 0.22), mSilver, [[0, CLR + BH + 0.07, 0.6, 0], [0, CLR + BH + 0.07, -0.95, 0]]],
    [new THREE.BoxGeometry(0.02, BH * 0.62, 0.5), mGlass, [[-(BW / 2 + 0.02), CLR + BH * 0.42, BL * 0.33, 0], [-(BW / 2 + 0.02), CLR + BH * 0.42, -BL * 0.06, 0]]],
    [new THREE.PlaneGeometry(0.46, 0.34), mDecal, [[-DX, CLR + BH * 0.3, BL * 0.1, -Math.PI / 2], [DX, CLR + BH * 0.3, BL * 0.1, Math.PI / 2]]],
    [new THREE.CylinderGeometry(0.21, 0.21, 0.16, 22).rotateZ(Math.PI / 2), mTyre, [[-BW / 2 + 0.06, 0.21, BL * 0.3, 0], [BW / 2 - 0.06, 0.21, BL * 0.3, 0], [-BW / 2 + 0.06, 0.21, -BL * 0.28, 0], [BW / 2 - 0.06, 0.21, -BL * 0.28, 0]]],
    [new THREE.CylinderGeometry(0.11, 0.11, 0.17, 16).rotateZ(Math.PI / 2), mHub, [[-BW / 2 + 0.06, 0.21, BL * 0.3, 0], [BW / 2 - 0.06, 0.21, BL * 0.3, 0], [-BW / 2 + 0.06, 0.21, -BL * 0.28, 0], [BW / 2 - 0.06, 0.21, -BL * 0.28, 0]]],
    [new THREE.BoxGeometry(0.19, 0.06, 0.03), mLight(), [[-BW * 0.33, CLR + BH * 0.19, BL / 2 + 0.06, 0], [BW * 0.33, CLR + BH * 0.19, BL / 2 + 0.06, 0]], 1],
    [new THREE.BoxGeometry(BW * 0.6, 0.1, 0.03), mLight(), [[0, CLR + BH * 0.93, BL / 2 + 0.065, 0]], 2],
    [new THREE.PlaneGeometry(1.7, 3.4).rotateX(-Math.PI / 2), mPool, [[0, 0.02, BL / 2 + 1.8, 0]], 3]
  ];
  const slots = []; let seed = 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let r = 0; r < ROWS; r++) for (let i = 0; i < PER_ROW; i++) {
    const mid = (PER_ROW - 1) / 2;
    slots.push({ x: (i - mid) * GAP, z: ROWZ[r], s: r * 0.2 + Math.abs(i - mid) * 0.02 + rnd() * 0.05, a: r * 0.12 + Math.abs(i - mid) * 0.03, ph: rnd() * 6.28 });
  }
  const N_BUS = slots.length, smallScreen = isSmall();
  const inst = PARTS.map(([g, m, offs, kind]) => {
    const im = new THREE.InstancedMesh(g, m, N_BUS * offs.length); im.frustumCulled = false;
    im.castShadow = !kind && !smallScreen; if (kind) im.setColorAt(0, new THREE.Color(0)); if (kind === 3) im.renderOrder = 6;
    fleet.add(im); return { im, offs, kind };
  });
  const COL = { 1: new THREE.Color(1, 0.96, 0.86), 2: new THREE.Color(1, 0.36, 0.1), 3: new THREE.Color(0.55, 0.5, 0.42) }, _c = new THREE.Color();
  const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(1, 1, 1), _o = new THREE.Vector3();
  const clamp01 = v => Math.min(1, Math.max(0, v));
  function placeFleet(drive, park, t) {
    const show = drive < 0.999 || park > 0.001; fleet.visible = show; if (!show) return;
    slots.forEach((b, k) => {
      let dz = 0, lights = 0, shake = 0;
      if (park > 0.001) { // closing: roll in from behind and park, lights on
        const e = 1 - Math.pow(1 - clamp01((park - b.a) / (1 - b.a * 0.9)), 3);
        dz = -(1 - e) * 16; lights = 0.75;
      } else {            // opening: ignition, idle, then accelerate forward out of the depot
        const lt = clamp01((drive - b.s * 0.55) / 0.45);
        lights = clamp01(lt / 0.12);
        const mv = clamp01((lt - 0.14) / 0.86);
        dz = Math.pow(mv, 2.1) * 30;
        shake = lights * (1 - mv) * 0.012;
      }
      const bob = shake ? Math.sin(t * 38 + b.ph) * shake : 0;
      inst.forEach(({ im, offs, kind }) => offs.forEach((o, j) => {
        _p.set(b.x + o[0], FLOOR_Y + o[1] + (kind === 3 ? 0 : bob), b.z + dz + o[2]);
        _q.setFromEuler(_e.set(0, o[3], kind === 3 ? 0 : bob * 0.6)); _m.compose(_p, _q, _s);
        const n = k * offs.length + j; im.setMatrixAt(n, _m);
        if (kind) { _c.copy(COL[kind]).multiplyScalar(kind === 2 ? 0.15 + 0.85 * lights : lights); im.setColorAt(n, _c); }
      }));
    });
    inst.forEach(({ im, kind }) => { im.instanceMatrix.needsUpdate = true; if (kind) im.instanceColor.needsUpdate = true; });
  }

  /* depot environment: bay lines, ceiling light strips, pillars, back wall */
  const depot = new THREE.Group(); scene.add(depot);
  const fadeMats = [];
  const fm = (m, op) => { m.transparent = true; m.userData.op = op; fadeMats.push(m); return m; };
  const lineMat = fm(new THREE.MeshBasicMaterial({ color: 0xd9d2c2, depthWrite: false }), 0.55);
  const laneMat = fm(new THREE.MeshBasicMaterial({ color: 0xd1a743, depthWrite: false }), 0.6);
  const W_ALL = PER_ROW * GAP;
  ROWZ.forEach(z => {
    for (let i = 0; i <= PER_ROW; i++) { const l = new THREE.Mesh(new THREE.PlaneGeometry(0.05, BL + 0.7).rotateX(-Math.PI / 2), lineMat); l.position.set((i - PER_ROW / 2) * GAP, FLOOR_Y + 0.012, z); l.renderOrder = 5; depot.add(l); }
    const lane = new THREE.Mesh(new THREE.PlaneGeometry(W_ALL, 0.07).rotateX(-Math.PI / 2), laneMat); lane.position.set(0, FLOOR_Y + 0.013, z + BL / 2 + 0.45); lane.renderOrder = 5; depot.add(lane);
  });
  const stripMat = fm(new THREE.MeshBasicMaterial({ color: 0xfff1d6, toneMapped: false }), 1);
  [-0.5, -5, -9.6, -14].forEach(z => { const s = new THREE.Mesh(new THREE.BoxGeometry(W_ALL + 3, 0.06, 0.22), stripMat); s.position.set(0, FLOOR_Y + 7.2, z); depot.add(s); });
  const pillarMat = fm(new THREE.MeshStandardMaterial({ color: 0x0f0d0b, roughness: 0.9, metalness: 0.1, envMapIntensity: 0.2 }), 1);
  ROWZ.forEach(z => [-1, 1].forEach(sd => { const p = new THREE.Mesh(new THREE.BoxGeometry(0.45, 9, 0.45), pillarMat); p.position.set(sd * (W_ALL / 2 + 1.1), FLOOR_Y + 4.5, z - 2.4); depot.add(p); }));
  const wallMat = fm(new THREE.MeshStandardMaterial({ color: 0x15120f, roughness: 0.95, envMapIntensity: 0 }), 1);
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(70, 16), wallMat); wall.position.set(0, FLOOR_Y + 8, -16.4); depot.add(wall);
  const bayLights = ROWZ.map(z => { const l = new THREE.PointLight(0xffe7bf, 0, 14, 1.6); l.position.set(0, FLOOR_Y + 6.6, z + 1); scene.add(l); return l; });
  function setDepot(v) { depot.visible = v > 0.01; fadeMats.forEach(m => m.opacity = m.userData.op * v); bayLights.forEach(l => l.intensity = 2.2 * v); }

  /* soft contact shadows for the fleet (desktop) */
  let shadowPlane = null, sun = null;
  if (!smallScreen) {
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    sun = new THREE.DirectionalLight(0xfff0d8, 0.9); sun.position.set(-6, 14, 10); sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 50 }); sun.shadow.bias = -0.0005;
    scene.add(sun, sun.target); sun.target.position.set(0, FLOOR_Y, -6);
    shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.55, depthWrite: false }));
    shadowPlane.position.y = FLOOR_Y + 0.008; shadowPlane.receiveShadow = true; shadowPlane.renderOrder = 4; scene.add(shadowPlane);
  }
  /* ---------------- floor: light pool + fine grid (shader) ---------------- */
  const floorMat = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false,
    vertexShader: `varying vec2 vP; void main(){vP=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `uniform float uTime,uFloor; uniform vec3 uTint; varying vec2 vP;
      void main(){
        float d=length(vP*vec2(.55,1.)); float pool=exp(-d*d*.045);
        vec2 gp=abs(fract(vP*.5)-.5); float grid=smoothstep(.03,0.,min(gp.x,gp.y))*exp(-d*.12)*.35;
        float a=(.72-pool*.55)*uFloor;          // dark veil; thinner in the pool so the reflection shows
        vec3 col=mix(vec3(.04,.035,.03),uTint*.55,pool*.55)+uTint*grid*.25;
        gl_FragColor=vec4(col,clamp(a+pool*.25*uFloor,0.,1.));
      }`
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(90, 60), floorMat);
  floor.rotation.x = -Math.PI / 2; floor.position.y = FLOOR_Y; floor.renderOrder = 2; scene.add(floor);

  /* ---------------- energy ring under the logo (shader) ---------------- */
  const ringMat = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vUv; void main(){vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `uniform float uTime,uRing,uPulse; uniform vec3 uTint; varying vec2 vUv;
      void main(){ vec2 p=vUv-.5; float r=length(p)*2.;
        float rings=0.; for(int i=0;i<3;i++){ float t=fract(uTime*.12+float(i)/3.); rings+=smoothstep(.02,0.,abs(r-t))*(1.-t); }
        float core=smoothstep(1.,.2,r)*.15; float a=(rings*.8+core)*(uRing+uPulse*1.5);
        gl_FragColor=vec4(uTint*a, a); }`
  });
  const ring = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), ringMat);
  ring.rotation.x = -Math.PI / 2; ring.position.y = FLOOR_Y + 0.01; ring.renderOrder = 3; scene.add(ring);

  /* ---------------- gold dust (shader points) ---------------- */
  const N = isSmall() ? 900 : 1800, pos = new Float32Array(N * 3), sz = new Float32Array(N), ph = new Float32Array(N);
  for (let i = 0; i < N; i++) { pos[i * 3] = (Math.random() - .5) * 46; pos[i * 3 + 1] = Math.random() * 18 - 3; pos[i * 3 + 2] = (Math.random() - .5) * 30 - 4; sz[i] = Math.random() * 1.6 + .4; ph[i] = Math.random() * 6.28; }
  const dg = new THREE.BufferGeometry();
  dg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); dg.setAttribute('aSize', new THREE.BufferAttribute(sz, 1)); dg.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1));
  const dust = new THREE.Points(dg, new THREE.ShaderMaterial({
    uniforms: Object.assign({ uPR: { value: renderer.getPixelRatio() } }, U), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `uniform float uTime,uPR,uPulse; attribute float aSize,aPhase; varying float vA;
      void main(){ vec3 p=position; p.y+=sin(uTime*.25+aPhase)*.35; p.x+=cos(uTime*.18+aPhase)*.25;
        vec4 mv=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv;
        gl_PointSize=aSize*uPR*(26./-mv.z)*(1.+uPulse);
        vA=.45+.55*sin(uTime*1.3+aPhase*3.); }`,
    fragmentShader: `uniform vec3 uTint; uniform float uDust; varying float vA;
      void main(){ float d=length(gl_PointCoord-.5); float a=smoothstep(.5,0.,d)*vA*uDust; gl_FragColor=vec4(mix(uTint,vec3(1.,.93,.8),.4)*a,a); }`
  }));
  scene.add(dust);

  /* ---------------- lights ---------------- */
  scene.add(new THREE.AmbientLight(0xffffff, 0.08));
  const key = new THREE.SpotLight(0xffe2b0, 2.3, 70, Math.PI / 6, 0.6, 1.2); key.position.set(-8, 12, 10); scene.add(key, key.target);
  const rim = new THREE.SpotLight(0xffb85c, 3.6, 60, Math.PI / 5, 0.6, 1.2); rim.position.set(8, 6, -10); scene.add(rim, rim.target);
  const fill = new THREE.DirectionalLight(0xbfd2ff, 0.2); fill.position.set(6, 2, 10); scene.add(fill);

  /* ---------------- scroll keyframes ----------------
     lx,ly,lz: logo position · rx,ry: rotation · sc: scale · sep: star separation (0..1)
     word: word opacity · tint: atmosphere colour · glow/beam/floor/ring/dust: shader levels
     dim: canvas brightness under content (keeps text readable) · bx: beam x (−.5...5)          */
  const KF = {
    depot:    { lx: 0, ly: 3.4, lz: -15.6, rx: 0, ry: 0, sc: 1.05, sep: 0, word: 1, tint: 0xc9963a, glow: 0.45, beam: 0.25, bx: 0, floor: 1, ring: 0, dust: 0.35, dim: 1, drive: 0, depot: 1, cam: [0, 5.6, 15.5] },
    hero:     { lx: -3.7, ly: 0.15, lz: 0, rx: 0, ry: 0.38, sc: 0.72, sep: 0, word: 1, tint: 0xc9963a, glow: 1, beam: 1, bx: -0.26, floor: 1, ring: 0.5, dust: 0.9, dim: 1, cam: [1.6, 1.0, 15] },
    summary:  { lx: -7.2, ly: 3.4, lz: -11, rx: 0.15, ry: 0.6, sc: 0.85, sep: 0, word: 1, tint: 0xb98a35, glow: 0.6, beam: 0.4, bx: -0.35, floor: 0.9, ring: 0.2, dust: 0.7, dim: 0.26, cam: [0, 1.2, 15] },
    ride:     { lx: -7.2, ly: 3.4, lz: -11, rx: 0.15, ry: 0.9, sc: 1, sep: 1, word: 0.15, tint: 0xc9a45e, glow: 0.55, beam: 0.3, bx: -0.38, floor: 0.8, ring: 0.15, dust: 0.8, dim: 0.26, cam: [0, 1.4, 15] },
    revenue:  { lx: -7.2, ly: 3.4, lz: -11, rx: 0.15, ry: 1.1, sc: 1, sep: 1, word: 0.15, tint: 0xc98e3c, glow: 0.6, beam: 0.3, bx: -0.38, floor: 0.8, ring: 0.15, dust: 0.8, dim: 0.24, cam: [0, 1.4, 15] },
    violations:{ lx: -7.2, ly: 3.4, lz: -11, rx: 0.15, ry: 1.5, sc: 0.9, sep: 0.6, word: 0.1, tint: 0xa8823a, glow: 0.5, beam: 0.2, bx: -0.36, floor: 0.7, ring: 0.1, dust: 0.7, dim: 0.24, cam: [0, 1.4, 15] },
    compare:  { lx: -7.2, ly: 3.4, lz: -11, rx: 0.15, ry: 0.5, sc: 1.05, sep: 0, word: 1, tint: 0xb98a35, glow: 0.6, beam: 0.5, bx: -0.34, floor: 0.9, ring: 0.3, dust: 0.7, dim: 0.26, cam: [0, 1.6, 15] },
    ops:      { lx: -7.2, ly: 3.4, lz: -11, rx: 0.15, ry: -0.12, sc: 1.1, sep: 0, word: 1, tint: 0x9c8a70, glow: 0.45, beam: 0.2, bx: -0.2, floor: 0.4, ring: 0, dust: 0.5, dim: 0.34, cam: [0, 1.0, 14] },
    team:     { lx: -7.2, ly: 3.4, lz: -11, rx: 0.15, ry: 0.7, sc: 1.15, sep: 1, word: 0, tint: 0xb98a35, glow: 0.5, beam: 0.35, bx: -0.36, floor: 0.8, ring: 0.2, dust: 0.8, dim: 0.24, cam: [0, 1.4, 15] },
    fac:      { lx: -7.2, ly: 3.4, lz: -11, rx: 0.15, ry: 1.0, sc: 1.05, sep: 1, word: 0, tint: 0xad7c30, glow: 0.5, beam: 0.3, bx: -0.36, floor: 0.8, ring: 0.2, dust: 0.8, dim: 0.24, cam: [0, 1.4, 15] },
    achieve:  { lx: -7.2, ly: 3.4, lz: -11, rx: 0.15, ry: 0.4, sc: 1.05, sep: 0, word: 1, tint: 0xd1a743, glow: 0.8, beam: 0.6, bx: -0.34, floor: 1, ring: 0.5, dust: 1, dim: 0.28, cam: [0, 1.3, 15] },
    next:     { lx: -7.2, ly: 3.4, lz: -11, rx: 0.15, ry: 0.6, sc: 1, sep: 0.5, word: 0.6, tint: 0xb98a35, glow: 0.5, beam: 0.35, bx: -0.36, floor: 0.9, ring: 0.2, dust: 0.8, dim: 0.26, cam: [0, 1.3, 15] },
    end:      { lx: 0, ly: 2.2, lz: -2, rx: 0.08, ry: 0, sc: 0.62, sep: 0, word: 1, tint: 0xc9963a, glow: 0.9, beam: 0.7, bx: 0, floor: 0.75, ring: 0.35, dust: 0.9, dim: 1, garage: 1, cam: [0, 4.4, 17] }
  };
  const KEYS = ['lx', 'ly', 'lz', 'rx', 'ry', 'sc', 'sep', 'word', 'glow', 'beam', 'bx', 'floor', 'ring', 'dust', 'dim', 'garage', 'drive', 'depot'];
  const DEF = { drive: 1, garage: 0, depot: 0 };
  const kv = (o, k) => o[k] ?? DEF[k] ?? 0;
  const cur = {}, tgt = {}; const tintCur = new THREE.Color(KF.depot.tint), tintTgt = new THREE.Color(), camCur = new THREE.Vector3(...KF.depot.cam), camTgt = new THREE.Vector3();
  KEYS.forEach(k => cur[k] = kv(KF.depot, k));

  let anchors = [];
  function measure() {
    anchors = [...document.querySelectorAll('[data-scene]')].map(el => {
      const r = el.getBoundingClientRect(); const top = r.top + scrollY;
      return { y: top + Math.min(r.height, innerHeight) * 0.5, k: KF[el.dataset.scene] || KF.hero };
    }).sort((a, b) => a.y - b.y);
  }
  const ss = t => t * t * (3 - 2 * t);
  function computeTarget() {
    const y = scrollY + innerHeight * 0.5;
    let a = anchors[0], b = anchors[0], t = 0;
    for (let i = 0; i < anchors.length; i++) {
      if (anchors[i].y <= y) { a = anchors[i]; b = anchors[i + 1] || anchors[i]; }
    }
    if (a && b && b !== a) t = ss(Math.min(1, Math.max(0, (y - a.y) / (b.y - a.y))));
    if (!a) return;
    KEYS.forEach(k => tgt[k] = kv(a.k, k) + (kv(b.k, k) - kv(a.k, k)) * t);
    tintTgt.set(a.k.tint).lerp(new THREE.Color(b.k.tint), t);
    camTgt.set(...a.k.cam).lerp(new THREE.Vector3(...b.k.cam), t);
  }

  /* ---------------- interaction ---------------- */
  const pointer = { x: 0, y: 0, nx: 0, ny: 0 }, drag = { on: false, x: 0, vy: 0, rot: 0, rotX: 0 };
  let spin = 0, pulse = 0, hover = 0;
  addEventListener('pointermove', e => {
    pointer.x = e.clientX; pointer.y = e.clientY;
    pointer.nx = e.clientX / innerWidth * 2 - 1; pointer.ny = -(e.clientY / innerHeight) * 2 + 1;
    if (drag.on) { const dx = e.clientX - drag.x; drag.x = e.clientX; drag.vy = dx * 0.006; drag.rot += drag.vy; }
  }, { passive: true });
  const ray = new THREE.Raycaster();
  function overLogo() {
    if (cur.dim < 0.7) return false;
    ray.setFromCamera({ x: pointer.nx, y: pointer.ny }, camera);
    return ray.intersectObjects([wordMesh, starMesh]).length > 0;
  }
  const stage = () => document.querySelectorAll('[data-stage]');
  function bindStage(el) {
    el.addEventListener('pointerdown', e => {
      if (e.target.closest('a,button,[data-chart]')) return;
      drag.on = true; drag.x = e.clientX; drag.vy = 0; el.classList.add('dragging');
    });
    el.addEventListener('click', e => { if (e.target.closest('a,button')) return; if (overLogo()) { spin += Math.PI * 2; pulse = 1; } });
  }
  addEventListener('pointerup', () => { drag.on = false; stage().forEach(s => s.classList.remove('dragging')); });
  addEventListener('pointercancel', () => { drag.on = false; });

  /* ---------------- resize / quality ---------------- */
  function resize() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false); camera.aspect = w / h;
    camera.fov = w < 760 ? 44 : 32; camera.updateProjectionMatrix();
    U.uRes.value.set(w, h); measure();
  }
  addEventListener('resize', resize); new ResizeObserver(measure).observe(document.body);

  let last = performance.now(), slow = 0, running = true, t0 = performance.now();
  document.addEventListener('visibilitychange', () => { running = !document.hidden; if (running) { last = performance.now(); requestAnimationFrame(frame); } });

  function frame(now) {
    if (!running) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    // adaptive resolution if frames are slow
    if (dt > 0.034) { if (++slow > 40 && renderer.getPixelRatio() > 1) { renderer.setPixelRatio(Math.max(1, renderer.getPixelRatio() - 0.25)); slow = 0; } } else slow = Math.max(0, slow - 1);
    const t = reduce ? 0 : (now - t0) / 1000;
    U.uTime.value = t;
    computeTarget();
    const k = 1 - Math.exp(-dt * 3.2);
    KEYS.forEach(n => cur[n] += ((tgt[n] ?? cur[n]) - cur[n]) * k);
    tintCur.lerp(tintTgt, k); camCur.lerp(camTgt, k);
    const small = isSmall(), mx = small ? 0.12 : 1, ms = small ? 0.5 : 1, my = small ? 1.5 * cur.dim * (1 - cur.garage) * (1 - cur.depot) + 0.6 * cur.garage : 0;

    // logo pose
    const float = reduce ? 0 : Math.sin(t * 0.8) * 0.12;
    if (!drag.on) { drag.vy *= 0.94; drag.rot += drag.vy; drag.rot *= 0.985; }
    spin *= 0.94;
    logo.position.set(cur.lx * mx, cur.ly + my + float, cur.lz);
    logo.rotation.set(cur.rx + pointer.ny * 0.05, cur.ry + drag.rot + (reduce ? 0 : Math.sin(t * 0.3) * 0.06) + pointer.nx * 0.12, 0);
    logo.scale.setScalar(cur.sc * ms);
    // star separates from the word and turns on its own axis
    starPivot.position.set(star.c.x + cur.sep * 1.4, star.c.y + cur.sep * 1.1, cur.sep * 1.6);
    starPivot.rotation.set(0, cur.sep * (reduce ? 0.6 : t * 0.5) + spin, cur.sep * 0.25);
    wordMesh.visible = cur.word > 0.02;
    wordMesh.scale.setScalar(0.7 + 0.3 * cur.word); wordMesh.position.z = word.c.z - (1 - cur.word) * 3;

    placeFleet(cur.drive, cur.garage, t); setDepot(cur.depot);
    if (shadowPlane) { shadowPlane.visible = fleet.visible; shadowPlane.material.opacity = 0.55 * Math.max(cur.depot, cur.garage); sun.intensity = 0.9 * Math.max(cur.depot, cur.garage); }
    // reflection mirrors the logo across the floor
    refl.visible = cur.floor > 0.1 && Math.abs(cur.rx) < 0.6 && cur.garage < 0.5 && cur.depot < 0.5;
    refl.position.set(logo.position.x, 2 * FLOOR_Y - logo.position.y, logo.position.z);
    refl.rotation.set(-logo.rotation.x, logo.rotation.y, 0); refl.scale.set(logo.scale.x, -logo.scale.y, logo.scale.z);
    rWord.visible = wordMesh.visible; rWord.scale.copy(wordMesh.scale); rWord.position.copy(wordMesh.position);
    rStarPivot.position.copy(starPivot.position); rStarPivot.rotation.copy(starPivot.rotation);
    reflMatF.opacity = reflMatS.opacity = 0.22 * cur.floor;
    ring.position.x = logo.position.x; ring.position.z = logo.position.z;

    // hover + click pulse
    const h = overLogo() ? 1 : 0; hover += (h - hover) * 0.15; HOVER.value = hover;
    document.documentElement.classList.toggle('logo-hover', h === 1);
    pulse *= 0.93; U.uPulse.value = pulse;

    // atmosphere
    U.uTint.value.copy(tintCur); U.uGlow.value = cur.glow; U.uBeam.value = cur.beam; U.uBeamX.value = cur.bx * (small ? 0.4 : 1);
    U.uFloor.value = cur.floor; U.uRing.value = cur.ring; U.uDust.value = cur.dust;
    key.target.position.copy(logo.position); rim.target.position.copy(logo.position);

    // camera with pointer parallax
    // closing garage: widen the view and lift the fleet into the upper part of the screen,
    // so the parked buses never sit behind «شكراً لكم» (matters most on wide, short screens)
    const wide = Math.max(0, Math.min(1, (innerWidth / innerHeight - 1.4) / 0.8));
    const baseFov = innerWidth < 760 ? 44 : 32, fov = baseFov + cur.garage * (6 + 6 * wide);
    const lift = cur.garage * (0.09 + 0.05 * wide);
    if (Math.abs(camera.fov - fov) > 0.01 || Math.abs((camera.view ? camera.view.offsetY : 0) - lift * innerHeight) > 0.5) {
      camera.fov = fov;
      if (lift > 0.001) camera.setViewOffset(innerWidth, innerHeight, 0, lift * innerHeight, innerWidth, innerHeight); else camera.clearViewOffset();
      camera.updateProjectionMatrix();
    }
    camera.position.set(camCur.x + pointer.nx * 0.6, camCur.y + pointer.ny * 0.35, camCur.z);
    camera.lookAt(logo.position.x * 0.25 * (1 - cur.depot), 0.1 - cur.garage * 1.9 - cur.depot * 0.9, -2 - cur.garage * 3 - cur.depot * 5);
    canvas.style.opacity = (cur.dim * (small && cur.dim < 0.9 ? 0.6 : 1)).toFixed(3);

    renderer.render(scene, camera);
    if (!reduce || drag.on) requestAnimationFrame(frame);
  }

  SCENE.ok = true;
  SCENE.start = function () {
    resize(); computeTarget(); KEYS.forEach(n => cur[n] = tgt[n] ?? cur[n]); tintCur.copy(tintTgt); camCur.copy(camTgt);
    stage().forEach(bindStage);
    if (reduce) { addEventListener('scroll', () => requestAnimationFrame(frame), { passive: true }); addEventListener('pointermove', () => requestAnimationFrame(frame), { passive: true }); }
    requestAnimationFrame(frame);
    document.documentElement.classList.add('gl-ready');
  };
  SCENE.burst = () => { pulse = 1; spin += Math.PI * 2; };
  SCENE.measure = measure;
})();
