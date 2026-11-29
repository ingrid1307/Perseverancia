import * as THREE from 'three';

/* ---------- Ruido ---------- */
function hash(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return (
    hash(xi, yi) * (1 - u) * (1 - v) + hash(xi + 1, yi) * u * (1 - v) +
    hash(xi, yi + 1) * (1 - u) * v + hash(xi + 1, yi + 1) * u * v
  );
}
function fbm(x, y, oct = 5) {
  let a = 0.5, f = 1, s = 0;
  for (let i = 0; i < oct; i++) { s += a * vnoise(x * f, y * f); f *= 2.03; a *= 0.5; }
  return s;
}

/* Altura del terreno: dunas con cresta asimetrica (barjan) + detalle */
function heightAt(x, z) {
  const wx = x + 30 * fbm(x * 0.004, z * 0.004, 3);
  const wz = z + 30 * fbm(x * 0.004 + 9, z * 0.004 + 4, 3);
  const phase = (wx * 0.8 + wz * 0.6) * 0.035 + fbm(wx * 0.01, wz * 0.01, 3) * 6;
  const t = phase - Math.floor(phase);
  const ridge = t < 0.75 ? Math.pow(t / 0.75, 1.6) : Math.pow((1 - t) / 0.25, 1.1);
  const big = fbm(x * 0.006, z * 0.006, 4);
  const detail = fbm(x * 0.08, z * 0.08, 3);
  const ripples = Math.sin((wx * 0.9 + wz * 0.5) * 0.9 + detail * 6) * 0.05;
  return ridge * (5 + big * 14) + big * 6 + detail * 0.6 + ripples;
}

/* Buscar una cresta cercana para ver el paisaje desde arriba */
const camBase = new THREE.Vector3(0, -1e9, 70);
for (let x = -70; x <= 70; x += 4) {
  for (let z = 40; z <= 110; z += 4) {
    const h = heightAt(x, z);
    if (h > camBase.y) camBase.set(x, h, z);
  }
}
camBase.y += 4.5;

/* ---------- Escena ---------- */
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const FOG = new THREE.Color(0xd9955a);
scene.fog = new THREE.FogExp2(FOG, 0.0042);

const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.5, 3000);

/* Sol bajo, tarde */
const sunElev = THREE.MathUtils.degToRad(11);
const sunAz = THREE.MathUtils.degToRad(-62);
const VIEW_YAW = THREE.MathUtils.degToRad(-32);
const sunDir = new THREE.Vector3(
  Math.sin(sunAz) * Math.cos(sunElev), Math.sin(sunElev), -Math.cos(sunAz) * Math.cos(sunElev)
).normalize();

/* ---------- Cielo ---------- */
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  toneMapped: false,
  depthWrite: false,
  fog: false,
  uniforms: { sunDir: { value: sunDir } },
  vertexShader: `
    varying vec3 vDir;
    void main() {
      vDir = normalize(position);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: `
    varying vec3 vDir;
    uniform vec3 sunDir;
    float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
    float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
      return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
    void main() {
      vec3 d = normalize(vDir);
      float up = clamp(d.y, 0.0, 1.0);
      vec3 horizon = vec3(0.92, 0.55, 0.26);
      vec3 mid     = vec3(0.74, 0.40, 0.18);
      vec3 zenith  = vec3(0.36, 0.17, 0.10);
      vec3 col = mix(horizon, mid, smoothstep(0.0, 0.22, up));
      col = mix(col, zenith, smoothstep(0.12, 0.85, up));
      float s = max(dot(d, normalize(sunDir)), 0.0);
      col += vec3(1.0, 0.62, 0.28) * pow(s, 5.0) * 0.35;
      col += vec3(1.0, 0.72, 0.38) * pow(s, 36.0) * 0.55;
      col += vec3(0.50, 0.65, 0.90) * pow(s, 300.0) * 0.45;       /* halo azulado marciano */
      col = mix(col, vec3(1.0, 0.93, 0.80) * 1.6, smoothstep(0.99935, 0.99975, s));   /* disco solar */
      /* bandas de polvo */
      vec2 uv = d.xz / (d.y + 0.35) * 1.6;
      float dust = n(uv * 1.3) * 0.6 + n(uv * 3.1) * 0.4;
      float band = smoothstep(0.35, 0.8, dust) * (1.0 - smoothstep(0.0, 0.6, up)) * 0.35;
      col = mix(col, horizon * 1.05, band);
      float below = smoothstep(0.0, -0.08, d.y);
      col = mix(col, vec3(0.85, 0.58, 0.35), below);
      gl_FragColor = vec4(col, 1.0);
      #include <colorspace_fragment>
    }`,
});
const sky = new THREE.Mesh(new THREE.SphereGeometry(1500, 48, 24), skyMat);
scene.add(sky);

/* ---------- Luces ---------- */
const sun = new THREE.DirectionalLight(0xffb36b, 3.2);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -90; sun.shadow.camera.right = 90;
sun.shadow.camera.top = 90; sun.shadow.camera.bottom = -90;
sun.shadow.camera.near = 1; sun.shadow.camera.far = 400;
sun.shadow.bias = -0.0006;
sun.shadow.normalBias = 0.4;
sun.shadow.radius = 5;
scene.add(sun, sun.target);
scene.add(new THREE.HemisphereLight(0xf0a878, 0x9a5230, 1.5));

/* ---------- Terreno ---------- */
const SIZE = 800, SEG = 480;
const tGeo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
tGeo.rotateX(-Math.PI / 2);
{
  const pos = tGeo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) pos.setY(i, heightAt(pos.getX(i), pos.getZ(i)));
  tGeo.computeVertexNormals();
  const nor = tGeo.attributes.normal;
  const cLow = new THREE.Color(0x9a4a26), cMid = new THREE.Color(0xc8743a), cHigh = new THREE.Color(0xe4ad6c);
  const cDark = new THREE.Color(0x6a3320), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i), ny = nor.getY(i);
    const t = THREE.MathUtils.clamp((y + 2) / 14, 0, 1);
    c.copy(cLow).lerp(cMid, Math.min(t * 2, 1)).lerp(cHigh, Math.max(t * 2 - 1, 0));
    c.lerp(cDark, THREE.MathUtils.clamp((0.85 - ny) * 3.0, 0, 0.6));
    const v = 0.9 + 0.2 * fbm(pos.getX(i) * 0.3, pos.getZ(i) * 0.3, 2);
    colors[i * 3] = c.r * v; colors[i * 3 + 1] = c.g * v; colors[i * 3 + 2] = c.b * v;
  }
  tGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}
const terrain = new THREE.Mesh(tGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 }));
terrain.receiveShadow = true;
scene.add(terrain);

/* ---------- Rocas ---------- */
function makeRockGeo() {
  const g = new THREE.IcosahedronGeometry(1, 3);
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const k = 0.78 + 0.5 * fbm(v.x * 1.6 + 5, v.y * 1.6 + v.z * 1.3, 3);
    v.multiplyScalar(k);
    v.y *= 0.75;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}
const ROCKS = 420;
const rocks = new THREE.InstancedMesh(
  makeRockGeo(), new THREE.MeshStandardMaterial({ color: 0x6b3a28, roughness: 0.95, flatShading: true }), ROCKS
);
rocks.castShadow = true; rocks.receiveShadow = true;
{
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3();
  const col = new THREE.Color();
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < ROCKS; i++) {
    const r = 14 + Math.pow(rnd(), 0.8) * 230;
    const a = (rnd() - 0.5) * Math.PI * 1.6 - Math.PI / 2 + VIEW_YAW;
    const x = camBase.x + Math.cos(a) * r, z = camBase.z + Math.sin(a) * r;
    const size = 0.3 + Math.pow(rnd(), 3.5) * (r < 40 ? 1.6 : 3.2);
    p.set(x, heightAt(x, z) + size * 0.15, z);
    e.set(rnd() * 0.5, rnd() * 6.28, rnd() * 0.5);
    q.setFromEuler(e);
    s.set(size * (0.8 + rnd() * 0.5), size * (0.7 + rnd() * 0.5), size * (0.8 + rnd() * 0.5));
    m.compose(p, q, s);
    rocks.setMatrixAt(i, m);
    rocks.setColorAt(i, col.setHSL(0.04 + rnd() * 0.02, 0.45, 0.2 + rnd() * 0.12));
  }
}
scene.add(rocks);

/* ---------- Lunas ---------- */
function makeMoon(radius, color, seed, stretch) {
  const g = new THREE.IcosahedronGeometry(radius, 4);
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    const crater = fbm(v.x * 3 + seed, v.y * 3 + v.z * 3, 4);
    const k = 1 + (crater - 0.5) * 0.28;
    p.setXYZ(i, v.x * radius * k * stretch.x, v.y * radius * k * stretch.y, v.z * radius * k * stretch.z);
  }
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, roughness: 1, fog: false }));
  return m;
}
const phobos = makeMoon(40, 0xb89a84, 3, new THREE.Vector3(1.25, 0.95, 1));
const deimos = makeMoon(17, 0xd0b49c, 11, new THREE.Vector3(1.1, 0.9, 1));
function placeInSky(mesh, azDeg, elDeg, dist) {
  const az = THREE.MathUtils.degToRad(azDeg), el = THREE.MathUtils.degToRad(elDeg);
  mesh.position.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).multiplyScalar(dist);
}
placeInSky(phobos, -14, 25, 1100);
placeInSky(deimos, -46, 31, 1250);
scene.add(phobos, deimos);

/* ---------- Polvo en suspension ---------- */
function dustSprite() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,214,160,0.9)'); gr.addColorStop(1, 'rgba(255,214,160,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
const DUST = 1800;
const dGeo = new THREE.BufferGeometry();
const dPos = new Float32Array(DUST * 3);
for (let i = 0; i < DUST; i++) {
  dPos[i * 3] = (Math.random() - 0.5) * 220;
  dPos[i * 3 + 1] = Math.random() * 30;
  dPos[i * 3 + 2] = (Math.random() - 0.5) * 220;
}
dGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3));
const dust = new THREE.Points(dGeo, new THREE.PointsMaterial({
  map: dustSprite(), size: 1.2, transparent: true, opacity: 0.16, depthWrite: false, color: 0xffc58a,
}));
dust.frustumCulled = false;
scene.add(dust);

/* ---------- Camara y bucle ---------- */
const clock = new THREE.Clock();

function frame() {
  const t = clock.getElapsedTime();
  const cx = camBase.x + Math.sin(t * 0.07) * 3;
  const cz = camBase.z;
  const cy = Math.max(camBase.y + Math.sin(t * 0.3) * 0.15, heightAt(cx, cz) + 3);
  camera.position.set(cx, cy, cz);
  const yaw = VIEW_YAW + Math.sin(t * 0.05) * 0.05;
  camera.lookAt(cx + Math.sin(yaw) * 120, cy + 16, cz - Math.cos(yaw) * 120);

  sun.position.copy(camera.position).addScaledVector(sunDir, 200);
  sun.target.position.copy(camera.position).add(new THREE.Vector3(Math.sin(VIEW_YAW) * 45, 0, -Math.cos(VIEW_YAW) * 45));
  sun.target.updateMatrixWorld();

  const pa = dGeo.attributes.position;
  for (let i = 0; i < DUST; i++) {
    let x = pa.getX(i) + 0.05 + Math.sin(t + i) * 0.004;
    if (x > 110) x -= 220;
    pa.setX(i, x);
  }
  pa.needsUpdate = true;
  dust.position.set(camera.position.x, camera.position.y - 4, camera.position.z - 70);

  phobos.rotation.y = t * 0.02;
  deimos.rotation.y = -t * 0.015;

  renderer.render(scene, camera);
  window.__ready = true;
  requestAnimationFrame(frame);
}
frame();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
