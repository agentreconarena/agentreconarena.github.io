/* Results gallery: GLB viewer (three.js, Draco), held-out-view images, split comparison. Lazy: starts when the section is near. */
// three.js (CDN, ~230 KB) is imported only when the gallery nears the viewport (load time, 2026-11-24), not with the page
let THREE, OrbitControls, GLTFLoader, DRACOLoader;

const $ = s => document.querySelector(s);
const sec = $('#gallery');
const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); start(); } }, { rootMargin: '300px' });
io.observe(sec);

async function start() {
  [THREE, { OrbitControls }, { GLTFLoader }, { DRACOLoader }] = await Promise.all([import('three'), import('three/addons/controls/OrbitControls.js'),
    import('three/addons/loaders/GLTFLoader.js'), import('three/addons/loaders/DRACOLoader.js')]);
  const D = await (await fetch('data.json')).json();
  const G = D.gallery;
  const st = { s: 0, m: G[0].methods[0].key, mode: 'img', cmp: 'gt', view: 0, split: 0.5 };
  const viewer = $('#viewer'), status = $('#v-status');
  const single = () => st.cmp === st.m;   // both sides the same method: full width, no split line / knob (user 2026-11-24)

  // ---------------------------------------------------------------- three
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false }); }
  catch (e) {   // no WebGL: held-out views only
    st.mode = 'img'; $('#g-mode').querySelector('[data-v="3d"]').disabled = true;
    renderer = { domElement: document.createElement('div'), setPixelRatio() {}, setClearColor() {}, setSize() {}, getPixelRatio: () => 1,
      setScissorTest() {}, setViewport() {}, setScissor() {}, render() {} };
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setClearColor(0xffffff, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  viewer.insertBefore(renderer.domElement, viewer.firstChild);
  const camera = new THREE.PerspectiveCamera(40, 1.6, 0.05, 200);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.dampingFactor = 0.12; controls.screenSpacePanning = true;
  const draco = new DRACOLoader(); draco.setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/libs/draco/gltf/');
  const loader = new GLTFLoader(); loader.setDRACOLoader(draco);
  const cache = new Map();
  const makeScene = () => {
    const s = new THREE.Scene();
    s.add(new THREE.HemisphereLight(0xffffff, 0x9a9a9a, 2.2));
    const d = new THREE.DirectionalLight(0xffffff, 1.6); d.position.set(3, 8, 4); s.add(d);
    return s;
  };
  const sceneA = makeScene(), sceneB = makeScene();
  let objA = null, objB = null, fitted = -1;

  function load(url, isGT) {
    if (cache.has(url)) return cache.get(url);
    const p = new Promise((res, rej) => loader.load(url, g => {
      const root = g.scene;
      root.traverse(o => {
        if (!o.isMesh) return;
        if (isGT) o.material = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
        else { const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach(m => { m.side = THREE.DoubleSide; }); }
      });
      res(root);
    }, undefined, rej));
    cache.set(url, p); return p;
  }
  const urlOf = (si, key) => key === 'gt' ? G[si].gt_glb : G[si].methods.find(m => m.key === key).glb;
  const labelOf = (si, key, mode) => key === 'gt' ? (mode === 'img' ? 'Photo (held-out)' : 'Ground truth (laser scan)') : G[si].methods.find(m => m.key === key).label;

  function fit(obj) {
    const box = new THREE.Box3().setFromObject(obj), c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
    const r = Math.max(size.x, size.z) * 0.62 + size.y * 0.3;
    camera.position.set(c.x + r * 0.55, c.y + r * 1.25, c.z + r * 0.95);
    camera.near = r / 100; camera.far = r * 20; camera.updateProjectionMatrix();
    controls.target.copy(c); controls.update();
  }

  let raf = 0;
  function render() {
    raf = 0;
    const w = viewer.clientWidth, h = viewer.clientHeight;
    if (renderer.domElement.width !== Math.round(w * renderer.getPixelRatio())) { renderer.setSize(w, h, false); }
    camera.aspect = w / h; camera.updateProjectionMatrix();
    renderer.setScissorTest(true);
    const sx = single() ? w : Math.round(w * st.split);
    renderer.setViewport(0, 0, w, h);
    renderer.setScissor(0, 0, sx, h); renderer.render(sceneA, camera);
    if (sx < w) { renderer.setScissor(sx, 0, w - sx, h); renderer.render(sceneB, camera); }
    renderer.setScissorTest(false);
  }
  const ask = () => { if (!raf) raf = requestAnimationFrame(render); };
  controls.addEventListener('change', ask);
  (function loop() { controls.update(); requestAnimationFrame(loop); })();
  new ResizeObserver(ask).observe(viewer);

  async function show3d() {
    const si = st.s, token = {}; show3d.t = token;
    status.style.display = ''; status.textContent = 'Loading 3D scene…';
    try {
      const [a, b] = await Promise.all([load(urlOf(si, st.m), st.m === 'gt'), single() ? null : load(urlOf(si, st.cmp), st.cmp === 'gt')]);
      if (show3d.t !== token) return;
      if (objA) sceneA.remove(objA); if (objB) sceneB.remove(objB);
      objA = a; sceneA.add(a);
      // the same cached object cannot sit in two scenes: clone for the right half
      objB = b ? (b === a ? b.clone() : b) : null; if (objB) sceneB.add(objB);
      if (fitted !== si) { const gt = await load(G[si].gt_glb, true); fit(gt); fitted = si; }
      status.style.display = 'none'; ask();
    } catch (e) { status.textContent = 'Could not load the scene.'; console.warn(e); }
  }

  // ---------------------------------------------------------------- held-out views
  const imgA = $('#v-img-a'), imgB = $('#v-img-b'), clip = $('#v-img-clip'), thumbs = $('#v-thumbs');
  const srcOf = (si, key, v) => key === 'gt' ? G[si].photos[v] : G[si].methods.find(m => m.key === key).renders[v];
  function showImg() {
    const g = G[st.s];
    st.view = Math.min(st.view, g.photos.length - 1);
    imgA.src = srcOf(st.s, st.m, st.view);
    clip.style.display = single() ? 'none' : '';
    if (!single()) imgB.src = srcOf(st.s, st.cmp, st.view);
    thumbs.innerHTML = g.photos.map((p, i) => `<img src="${p}" data-i="${i}" class="${i === st.view ? 'on' : ''}" alt="held-out view ${i + 1}">`).join('');
    status.style.display = 'none';
  }
  thumbs.addEventListener('click', e => { const i = e.target.dataset && e.target.dataset.i; if (i != null) { st.view = +i; showImg(); } });

  // ---------------------------------------------------------------- split slider
  const split = $('#v-split'), knob = $('#v-knob');
  function placeSplit() {
    const on = !single();
    split.style.display = on ? 'block' : 'none';
    split.style.left = (st.split * 100) + '%';
    clip.style.clipPath = `inset(0 0 0 ${st.split * 100}%)`;
    // both pickers stay visible when the two sides show the same method; only the split line and knob hide (user 2026-11-24)
    ask();
  }
  let dragging = false;
  knob.addEventListener('pointerdown', e => { dragging = true; knob.setPointerCapture(e.pointerId); e.stopPropagation(); e.preventDefault(); });
  knob.addEventListener('pointermove', e => {
    if (!dragging) return; const r = viewer.getBoundingClientRect();
    st.split = Math.min(0.98, Math.max(0.02, (e.clientX - r.left) / r.width)); placeSplit();
  });
  knob.addEventListener('pointerup', () => { dragging = false; });
  // in image mode the whole pane drags the split
  $('#v-img').addEventListener('pointermove', e => { if (st.mode !== 'img' || single() || e.buttons !== 1) return; const r = viewer.getBoundingClientRect(); st.split = Math.min(0.98, Math.max(0.02, (e.clientX - r.left) / r.width)); placeSplit(); });

  // ---------------------------------------------------------------- controls
  const chips = (host, items, on, cb) => {
    host.innerHTML = items.map(([k, l]) => `<button class="chip${k === on ? ' on' : ''}" data-k="${k}">${l}</button>`).join('');
    host.onclick = e => { const b = e.target.closest('button'); if (b) cb(b.dataset.k); };
  };
  function ui() {
    const g = G[st.s];
    chips($('#g-scene'), G.map((s, i) => [String(i), s.name]), String(st.s), k => { st.s = +k; const keys = [...G[st.s].methods.map(m => m.key), 'gt'];
      if (!keys.includes(st.m)) st.m = keys[0]; if (!keys.includes(st.cmp)) st.cmp = 'gt'; update(); });
    // left / right side of the comparison: two dropdowns over the same 9 options (8 base models + GT / photo)
    const opts = [...g.methods.map(m => [m.key, m.label]), ['gt', st.mode === 'img' ? 'Photo (held-out)' : 'Ground truth (laser scan)']];
    [['#g-left', 'm'], ['#g-right', 'cmp']].forEach(([id, k]) => { const sel = $(id);
      sel.innerHTML = opts.map(([v, l]) => `<option value="${v}"${v === st[k] ? ' selected' : ''}>${l}</option>`).join('');
      sel.onchange = () => { st[k] = sel.value; update(); };
      sel.title = opts.find(o => o[0] === st[k])[1]; });
    $('#g-mode').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === st.mode));
    // 3D: only the interaction hint below the viewer; 2D: no hint line (user 2026-11-24)
    $('#g-cap').textContent = st.mode === '3d' ? 'Drag to orbit, right-drag to pan.' : '';
    $('#g-cap').style.display = st.mode === '3d' ? '' : 'none';
  }
  $('#g-mode').onclick = e => { const b = e.target.closest('button'); if (b && !b.disabled) { st.mode = b.dataset.v; update(); } };
  function update() {
    ui(); placeSplit();
    const img = st.mode === 'img';
    $('#v-img').style.display = img ? '' : 'none'; renderer.domElement.style.display = img ? 'none' : '';
    thumbs.style.display = img ? 'flex' : 'none';
    fitBox();
    if (img) showImg(); else show3d();
  }
  // panel height equal in 3D and 2D (user 2026-11-24): 2D = image (photo ratio) + thumbnail row; 3D = a viewport taller by the
  // thumbnail row minus the one-line hint below it. Heights in px from the width and the held-out photos' ratio.
  let ar = 1.5;
  const sizeBox = () => {
    const W = viewer.clientWidth; if (!W) return;
    const imgH = W / ar, thumbsH = 8 + 92 / ar + 4,   /* margin + thumbnail (96 px border-box: 92 px image + 2 x 2 px border) */ cap = $('#g-cap'), capH = st.mode === '3d' ? cap.offsetHeight + parseFloat(getComputedStyle(cap).marginTop) : 0;
    viewer.style.aspectRatio = 'auto'; viewer.style.height = (st.mode === '3d' ? imgH + thumbsH - capH : imgH).toFixed(2) + 'px'; ask(); };
  addEventListener('resize', sizeBox);
  const fitBox = () => { sizeBox(); const im = new Image(); im.onload = () => { if (im.naturalWidth) { ar = im.naturalWidth / im.naturalHeight; sizeBox(); } }; im.src = G[st.s].photos[0]; };
  update();
}
