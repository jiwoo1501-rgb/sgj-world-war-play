import * as THREE from 'three';
import { leaderText, leaderPhoto } from './leaders.js';
import { playFinale } from './finale.js';
import { MapControls } from 'three/addons/controls/MapControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { Game, UNITS } from './game.js';
import { WorldMap, LAND_H } from './map.js';
import { makeUnit, makeFlag, flagTime, setNationInfo, prewarm, makeInstanced, trimUnitCache } from './models.js';
import { FX, setParticleBudget } from './fx.js';
import { makeArrow, computeFront, FrontLine } from './warfx.js';
import { WarMap, precomputeBorders } from './warmap.js';
import { Minimap } from './minimap.js';
import { Garrisons } from './garrison.js';
import { UI, svgIc } from './ui.js';
import { Sound } from './audio.js';
import { runTutorial, tutorialDone } from './tutorial.js';
import { VERSION } from './config.js';
import { Campaign, showBanner } from './campaign.js';
import { josa } from './game.js';
import { Meta, DIFFS, diffOfAggr } from './meta.js';
import { Goals, goalTitle } from './goals.js';
import { Advisor, say, sayLine, setAdvisorSound, advisorStats } from './advisor.js';
import { leaderMedal } from './portraits.js';
import { leaderTitle } from './personas.js';
import { setCoinSound } from './campaign.js';

const U = 0.2; // 유닛 크기 배율(지도 단위) — 도시 모형보다 작게
// 8회차: 지도 데이터를 «나머지(JSON)» + «경계 좌표(이진)» 두 파일로 나눠 동시에 받음(1.26MB → 0.73MB, 손실 없음, tools/pack_world2.py)
// 경계 좌표 = 100배 정수의 차이값을 지그재그 가변 길이 정수로 이어 붙인 것 → 원래 좌표로 되돌림
const [world, ringBuf] = await Promise.all([
  fetch('data/world.m.json?v=20261210h').then((r) => r.json()),
  fetch('data/world.rings.bin?v=20261210h').then((r) => { if (!r.ok) throw new Error('rings ' + r.status); return r.arrayBuffer(); }),
]);
{
  const B = new Uint8Array(ringBuf); let o = 0;
  const uv = () => { let n = 0, sh = 0, b; do { b = B[o++]; n += (b & 0x7f) * 2 ** sh; sh += 7; } while (b & 0x80); return n; };
  const sv = () => { const z = uv(); return z % 2 ? -(z + 1) / 2 : z / 2; };
  for (const g of [world.provinces, world.countries]) for (const p of g) {
    const rings = new Array(p.nr);
    for (let i = 0; i < p.nr; i++) {
      const n = uv(), r = new Array(n * 2); let x = 0, y = 0;
      for (let k = 0; k < n * 2; k += 2) { x += sv(); y += sv(); r[k] = x / 100; r[k + 1] = y / 100; }
      rings[i] = r;
    }
    p.rings = rings; delete p.nr;
    p.coastal ??= false; p.sea ??= []; if (g === world.provinces) p.cap ??= 0; // 빠진 기본값 되돌림 (나라 목록엔 cap 필드가 원래 없음)
  }
  if (o !== B.length) throw new Error('rings size');
}

// ---------- 렌더러·장면 ----------
// 폰·태블릿 판별: 화면을 손가락으로 조작하는 기기
const IS_MOBILE = matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
window.__mobile = IS_MOBILE;
if (IS_MOBILE) document.documentElement.classList.add('touch'); // 손가락 조작: 나라 이름표가 작은 지방을 가려 눌리지 않던 문제 → 이름표는 터치를 통과시킴
setParticleBudget(IS_MOBILE ? 2200 : 6000);
// 폰은 계단 현상 방지(안티에일리어싱) 대신 해상도로 보정 — 3배 밀도 화면에서 가장 큰 부담
const renderer = new THREE.WebGLRenderer({ antialias: !IS_MOBILE, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(2, devicePixelRatio));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = !IS_MOBILE; // 폰은 그림자 없음 (도중에 켜고 끄면 재컴파일로 멈추므로 처음부터 결정)
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
document.getElementById('view').appendChild(renderer.domElement);
const labels = new CSS2DRenderer();
labels.setSize(innerWidth, innerHeight);
labels.domElement.className = 'labels';
document.getElementById('view').appendChild(labels.domElement);

const scene = new THREE.Scene();
scene.matrixAutoUpdate = false; // 장면 뿌리는 움직이지 않음 → 매 프레임 모든 물체 행렬을 강제로 다시 곱하던 것 없앰
scene.background = new THREE.Color(0x061019);
scene.fog = new THREE.Fog(0x061019, 160, 460);
const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.1, 1200);

const controls = new MapControls(camera, renderer.domElement);
controls.enableDamping = true; controls.dampingFactor = 0.08;
controls.minDistance = 3; controls.maxDistance = 280;
controls.maxPolarAngle = 1.2; controls.zoomToCursor = true;
controls.screenSpacePanning = false;
controls.autoRotate = true; controls.autoRotateSpeed = 0.35; // 시작 화면에선 지도가 천천히 회전

scene.add(new THREE.HemisphereLight(0xd6e8ff, 0x273322, 1.25));
const sun = new THREE.DirectionalLight(0xfff0d8, 2.4);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 120 });
sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02;
scene.add(sun, sun.target);

const map = new WorldMap(scene, world);
const fx = new FX(scene);
const ui = new UI(world);
const sound = new Sound();
ui.sound = sound;
setAdvisorSound(sound); setCoinSound(() => sound.buy());
// 브라우저 정책상 첫 터치/클릭 때 소리를 켠다
// iOS는 touchend/click에서만 소리를 켤 수 있어 여러 이벤트에 걸어 둠
for (const ev of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(ev, () => sound.unlock(), true);
document.addEventListener('visibilitychange', () => { if (!document.hidden) sound.unlock(); });
addEventListener('click', (e) => { if (e.target.closest?.('button')) sound.click(); }, true);

// 화면 위치 기준 소리 크기·좌우
const tmpS = new THREE.Vector3();
function sfxAt(x, z, always = false) {
  const camD = camera.position.distanceTo(controls.target);
  const d = Math.hypot(x - controls.target.x, z - controls.target.z);
  const range = Math.max(14, camD * 0.9);
  let vol = Math.pow(Math.max(0, 1 - d / range), 1.5) * THREE.MathUtils.clamp(35 / camD, 0.3, 1);
  if (always) vol = Math.max(vol, 0.45);
  tmpS.set(x, 0.2, z).project(camera);
  return [vol, THREE.MathUtils.clamp(tmpS.x, -1, 1) * 0.8];
}
// 화면 흔들림
let shake = 0;
function shakeAt(x, z, amt) { if (settings.calm) return; const [v] = sfxAt(x, z); shake = Math.min(1.2, shake + amt * v); }

setNationInfo(new Map(world.countries.map((c) => [c.a2, { lon: c.lon, lat: c.lat }])));
const KR = world.countries.find((c) => c.a2 === 'KR');
// 시작 화면 배경: 나라 색으로 미리 칠해 둠
{ const pv = new Game(world, { player: 'KR', aggr: 1, balance: {} }); for (const t of pv.territories) map.setColor(t.idx, new THREE.Color(pv.nations.get(t.owner).color).lerp(new THREE.Color(0x8c8a70), 0.22));
  const colors = new Map([...pv.nations.values()].map((n) => [n.id, n.color])); ui.colorOf = (id) => colors.get(id); } // 나라 색은 나라 고르기 브리핑 초상에도 씀
setView(KR.cx, KR.cy, 150, false);

// 화면 크기 변경·폰 회전 대응 (iOS는 회전 직후 크기가 늦게 바뀌어 여러 번 다시 잰다)
let lastW = 0, lastH = 0;
function resize() {
  const w = document.documentElement.clientWidth || innerWidth, h = document.documentElement.clientHeight || innerHeight;
  if (w === lastW && h === lastH) return;
  lastW = w; lastH = h;
  camera.aspect = w / h;
  // 세로로 긴 화면은 세로 시야각을 넓혀 가로로 보이는 범위를 유지
  const hfov = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(20)) * (16 / 9));
  camera.fov = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(hfov / 2) / camera.aspect)), 40, 72);
  camera.updateProjectionMatrix();
  // UI 배율: 화면 크기에 맞춰 패널·버튼·글자 전체를 키우거나 줄임
  const phoneP = w <= 760 || (h > w && w <= 1100), phoneL = h <= 520 && w > 560;
  const ui = phoneP ? THREE.MathUtils.clamp(w / 400, 0.82, w > 760 ? 1.5 : 1.2)
    : phoneL ? THREE.MathUtils.clamp(h / 400, 0.8, 1.1)
    : THREE.MathUtils.clamp(Math.min(w / 1250, h / 860), 0.62, 1.5);
  document.documentElement.style.setProperty('--ui', (ui * (window.__uiMult || 1)).toFixed(3));
  renderer.setSize(w, h); labels.setSize(w, h);
}
resize();
addEventListener('resize', resize);
// 상단 바가 두 줄로 접히면(큰 글자) 작전 카드가 도구 버튼을 덮었음 → 상단 바의 실제 높이를 알려 작전 카드를 그 아래로 내림
{ const topEl = document.getElementById('top'), root = document.documentElement;
  const syncTop = () => { const b = topEl.getBoundingClientRect().bottom; if (b > 0) root.style.setProperty('--top-h', (b / (parseFloat(root.style.getPropertyValue('--ui')) || 1)).toFixed(1) + 'px'); };
  if (window.ResizeObserver) new ResizeObserver(syncTop).observe(topEl); addEventListener('resize', syncTop); }
visualViewport?.addEventListener('resize', resize);
addEventListener('orientationchange', () => { for (const t of [50, 200, 500, 1000]) setTimeout(resize, t); });
// iOS 사파리의 페이지 확대(핀치·더블탭) 막기 — 지도 확대와 충돌
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });

// 카메라 이동 (부드럽게)
let fly = null;
function setView(x, z, d, animate = true) {
  const to = new THREE.Vector3(x, 0, z);
  const off = new THREE.Vector3(0, d * 0.72, d * 0.7);
  if (!animate) { controls.target.copy(to); camera.position.copy(to).add(off); controls.update(); return; }
  fly = { t: 0, fromT: controls.target.clone(), fromP: camera.position.clone(), toT: to, toP: to.clone().add(off) };
}

// ---------- 게임 ----------
let game = null, speed = 1, acc = 0, warMap = null, garrisons = null, minimap = null;
const strikes = []; // 전투기 폭격 연출
const nationVis = new Map();   // 나라별 수도 도시·국기·주둔군·라벨
const expVis = new Map();      // 원정군 3D 그룹
const occFlags = new Map();    // 점령지에 꽂힌 국기
// 6회차: 점령지 국기는 한 묶음에 담음. 멀리 볼 땐 묶음째 숨겨 매 프레임 수천 개를 훑던 일을 없앰 (후반 느려짐 원인)
const occRoot = new THREE.Group(); occRoot.matrixAutoUpdate = false; occRoot.matrixWorldAutoUpdate = false; occRoot.userData.noCSS2D = true; occRoot.visible = false;
occRoot.updateMatrixWorld = () => {}; // 안의 국기는 꽂을 때 한 번만 행렬 계산 (three r169는 자식을 항상 훑으므로 직접 막음)
scene.add(occRoot);

const landColor = (n) => new THREE.Color(n.color).lerp(new THREE.Color(0x8c8a70), 0.22);
const tY = (idx) => map.heightOf(idx);
const citySize = (t) => THREE.MathUtils.clamp(Math.sqrt(world.countries[t.country].area) / 500, 0.85, 1.6);

// ---------- 저장 · 설정 ----------
const SAVE_KEY = 'sgj-save-v2', SET_KEY = 'sgj-settings-v2'; // v2: 폰 기본 품질을 '낮음'으로 바꾸면서 이전 저장값 무시
// 안정성 회차(12-10): 깨진 저장본은 «저장 없음»으로 취급. 전엔 지방 수만 봐서, opts가 없는 저장본 하나로 첫 화면조차 안 떴고(showMenu 예외) 나라·전쟁 목록이 빠진 저장본은 «이어하기»가 멈췄음
const NATION_IDS = new Set(world.countries.filter((c) => !c.sov).map((c) => c.a2));
function validSave(s) {
  if (!s || typeof s !== 'object' || !Array.isArray(s.owners) || s.owners.length !== world.provinces.length) return false; // 지도 데이터가 바뀐 옛 저장은 무시
  if (!s.opts || typeof s.opts !== 'object' || !NATION_IDS.has(s.opts.player)) return false;
  if (!s.nations || typeof s.nations !== 'object' || !s.nations[s.opts.player]) return false;
  if (!Number.isFinite(s.day) || !Number.isFinite(s.t) || s.day < 0) return false;
  return s.owners.every((o) => NATION_IDS.has(o));
}
const readSave = () => { try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); return validSave(s) ? s : null; } catch { return null; } };
function saveGame() {
  if (!game || game.over) return false;
  try { meta?.touchRun(); } catch {} // 전적 한 줄(진행 중)도 함께 남김
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(game.serialize())); return true; } catch { return false; }
}
setInterval(() => { if (game && !game.over && speed > 0) saveGame(); }, 30000); // 자동 저장
let settings = { quality: IS_MOBILE ? 'low' : 'mid', ui: 1 };
try { settings = { ...settings, ...JSON.parse(localStorage.getItem(SET_KEY) || '{}') }; } catch {}
function applySettings(ns) {
  settings = { ...settings, ...ns };
  // 안정성 회차(12-10): 저장된 값이 깨졌으면 기본값으로 (글자 크기 -3·1000 같은 값이면 화면이 뒤집히거나 넘쳐 아무것도 못 누름)
  if (!['low', 'mid', 'high'].includes(settings.quality)) settings.quality = IS_MOBILE ? 'low' : 'mid';
  settings.ui = Math.min(1.5, Math.max(0.85, +settings.ui || 1));
  try { localStorage.setItem(SET_KEY, JSON.stringify(settings)); } catch {}
  const q = settings.quality;
  const dpr = devicePixelRatio || 1;
  renderer.setPixelRatio(IS_MOBILE ? Math.min(dpr, q === 'low' ? 1.25 : q === 'high' ? 2 : 1.6) : q === 'low' ? 1 : Math.min(q === 'high' ? 2 : 1.5, dpr));
  // 그림자를 켜고 끄면 모든 재질을 다시 컴파일해야 해서 멈춤 → 대신 해상도와 갱신 빈도만 조절
  const sz = q === 'high' ? 2048 : q === 'low' ? 512 : 1024;
  if (sun.shadow.mapSize.x !== sz) { sun.shadow.mapSize.set(sz, sz); sun.shadow.map?.dispose(); sun.shadow.map = null; }
  window.__uiMult = +settings.ui || 1;
  document.documentElement.classList.toggle('hc', !!settings.contrast); // 고대비
  document.documentElement.classList.toggle('calm', !!settings.calm);   // 움직임 줄이기
  if (settings.calm) { controls.autoRotate = false; shake = 0; }
  lastW = 0; // UI 배율 다시 계산
}
applySettings({});
document.getElementById('m-ver').textContent = 'v' + VERSION;

// 메인 메뉴 → 새 게임(나라 선택) 또는 이어하기
ui.showMenu({
  save: readSave(),
  onNew: () => ui.showStart(startGame),
  onContinue: () => { const s = readSave(); if (s) startGame(s.opts, s); },
  getSettings: () => settings,
  applySettings,
  // 나라 고르기에서 나라를 고르면 배경 지도가 그 나라로 (넓은 화면은 카드가 왼쪽을 가리므로 나라가 오른쪽에 오게)
  onPick: (id) => { const c = world.countries.find((x) => x.a2 === id && !x.sov); if (!c) return; controls.autoRotate = false; const wide = innerWidth > 1100, d = THREE.MathUtils.clamp(Math.sqrt(c.area) / 28 + 34, 40, 120); setView(c.cx - (wide ? d * 0.42 : 0), c.cy + (wide ? 0 : -d * 0.12), d); },
});
// (모듈 뒤쪽 선언들이 준비된 다음에 실행되도록 한 박자 늦춤)
setTimeout(() => { try { if (sessionStorage.getItem('sgj-resume')) { sessionStorage.removeItem('sgj-resume'); const s = readSave(); if (s) { document.getElementById('menu').hidden = true; startGame(s.opts, s); } } } catch (e) { console.error(e); } }, 0);
if (location.hash === '#new') { history.replaceState(null, '', location.pathname); ui.showStart(startGame); }

function startGame(opts, saved) {
  controls.autoRotate = false;
  if (!DIFFS[opts.diff]) opts.diff = diffOfAggr(opts.aggr); // 옛 저장(1.2.x)은 호전성 값에서 가장 가까운 난이도로
  game = new Game(world, opts);
  if (saved) game.restore(saved);
  else {
    // 새 판: 난이도·시나리오 시작 자금, 개전 특전, 연습 판 여부
    const me0 = game.nations.get(opts.player);
    me0.gold += (opts.startGold || 0) + (opts.perk === 'gold' ? 300 : 0);
    if (opts.perk === 'reserve') me0.capBonus += 0.08;
    if (opts.perk === 'elite') me0.tech += 0.03;
    if (opts.perk === 'envoy') opts.dipMult = 0.85;
    if (opts.diff === 'war') for (const n of game.nations.values()) if (!n.isPlayer) for (const k in n.units) n.units[k] = Math.round(n.units[k] * 1.15); // 세계대전: AI 시작 병력 +15% (추정값)
    game.practice = !!opts.autoPlayer || (!opts.scen && Object.keys(opts.balance || {}).length > 0); // 밸런스를 고쳤거나 자동 운영이면 연습 판
  }
  for (const t of game.territories) map.setColor(t.idx, landColor(game.nations.get(t.owner)));
  for (const n of game.nations.values()) if (n.alive) buildNationVis(n);
  for (const t of game.territories) if (t.owner !== t.home) placeOccFlag(t, game.nations.get(t.owner));
  prewarm([...game.nations.keys()]);
  warMap = new WarMap(scene, world, game, { tY, makeUnit, U, fx, sound, sfxAt });
  garrisons = new Garrisons(scene, world, game, { tY, U, citySize, mobile: IS_MOBILE, sharedSegs: (i, j) => warMap.sharedSegs(i, j) });
  game.on('war', () => { warMap.dirty = true; garrisons.dirty = true; });
  game.on('peace', () => { warMap.dirty = true; garrisons.dirty = true; });
  game.on('capture', ({ from, to }) => { warMap.dirty = true; garrisons.dirty = true; warMap.markNames(from.id, to.id); });
  game.on('eliminated', (n) => { warMap.dirty = true; garrisons.dirty = true; warMap.markNames(n.id); });
  game.on('capital', (n) => warMap.markNames(n.id));
  game.on('log', (l) => { ui.log(l); if (l.kind === 'danger' && /진격|상륙|공습|발사/.test(l.msg)) sound.alarm(); });
  game.on('launch', (e) => {
    buildExp(e);
    const mine = e.owner === ui.me.id || e.defender === ui.me.id;
    const [v, p] = sfxAt(e.from.x, e.from.y, e.owner === ui.me.id);
    const vol = mine ? Math.max(v, 0.35) : v;
    ({ land: () => sound.march(vol, p), sea: () => sound.horn(vol, p), air: () => sound.jet(vol, p), missile: () => sound.missile(vol, p) })[e.kind]();
  });
  game.on('end', (e) => removeExp(e));
  game.on('capture', onCapture);
  game.on('capital', (n) => moveNationVis(n));
  game.on('eliminated', (n) => removeNationVis(n));
  game.on('impact', ({ e, x, y, n }) => {
    const mine = e.owner === ui.me.id || e.defender === ui.me.id;
    for (let i = 0; i < Math.min(5, n); i++) setTimeout(() => {
      fx.explosion(x + (Math.random() - 0.5) * 1.2, tY(e.target), y + (Math.random() - 0.5) * 1.2, 1.5);
      const [v, p] = sfxAt(x, y, mine); sound.explosion(v, p, 1.3); shakeAt(x, y, 0.6);
    }, i * 140);
    fx.burn(x, tY(e.target), y, 10, 1.2);
  });
  game.on('over', (o) => {
    speed = 0; try { localStorage.removeItem(SAVE_KEY); } catch {}
    try { meta?.endRun({ win: !!o.win }); } catch (err) { console.error(err); }
    const show = () => ui.over({ ...o, stats: game.stats, day: game.day });
    if (!o.win) { sound.gameOver(false); show(); return; }
    // 승리: 수도를 비추고 대관식·복종 의식 피날레 후 결과 화면
    const c = game.territories[ui.me.capital]; setView(c.cx, c.cy, 26);
    sound.target = 0;
    playFinale({ game, me: ui.me, stats: game.stats, day: game.day, sound, mobile: IS_MOBILE }).then(show);
  });
  minimap = new Minimap(document.getElementById('minimap'), world, game, (x, z) => setView(x, z, 30));
  game.on('capture', () => { minimap.dirty = true; });
  // 8회차 외교: 평화 편입은 지방 여럿을 한꺼번에 우리 색으로 (폭발 없이 물결처럼 차례로 칠함)
  game.on('annex', ({ list, from, to }) => {
    warMap.dirty = true; garrisons.dirty = true; minimap.dirty = true; warMap.markNames(from.id, to.id);
    list.forEach((t, i) => setTimeout(() => { map.setColor(t.idx, landColor(to), true); map.clearOcc(t.idx); placeOccFlag(t, to); if (ui.sel === t.idx) ui.renderInfo(true); }, Math.min(i * 60, 1200)));
    if (to.id === ui.me.id) {
      const c = game.territories[from.capital]; fx.burn?.(c.cx, tY(c.idx), c.cy, 6, 0.6);
      sound.conquest(2);
      showBanner({ kind: 'big', kicker: '평화 편입', title: `${from.flag} ${josa(from.name, '이가')} 항복했습니다`, sub: `지방 ${list.length}곳 편입 · 장악률 ${(game.gdpShare(ui.me.id) * 100).toFixed(1)}%`, dur: 3400 });
    }
  });
  game.on('truce', ({ me, D }) => {
    if (me.id !== ui.me.id) return;
    sound.victory?.();
    showBanner({ kind: 'mine', kicker: '외교 · 휴전', title: `${D.flag} ${josa(D.name, '과와')} 120일 휴전`, sub: '그동안 서로 공격하지 않습니다 · 다른 전선에 집중하세요', dur: 3000 });
  });
  ui.bind(game, {
    setSpeed: (s) => { speed = s; ui.setSpeed(s); },
    flyHome: () => { const c = game.territories[ui.me.capital]; setView(c.cx, c.cy, 30); },
    select: (i) => select(i),
    flyTo: (at) => setView(at.x, at.z, 16),
    battleCam: () => battleCam(),
    setAuto: (on) => { game.opts.autoPlayer = on; },
    save: () => saveGame(),
    pause: (on) => { if (on) { speedBeforePause = speed || speedBeforePause; speed = 0; } else speed = speedBeforePause || 1; ui.setSpeed(speed); },
    getSettings: () => settings,
    applySettings,
    quit: () => { saveGame(); location.reload(); },
    newGame: () => { location.hash = 'new'; location.reload(); },
  });
  // 10회차: 메타 진행(전공·계급·업적) → 국가 과업 → 작전 목표 → 참모 순으로 연결
  meta = new Meta({ game, me: ui.me, hooks: {
    onAch: (a) => { showBanner({ kind: 'mission', kicker: '업적 달성', title: a.t, sub: `${a.d} · 전공 +${a.xp}`, dur: 3000 }); sound.medal(); ui.log({ msg: `🎖️ 업적 달성: ${a.t} (전공 +${a.xp})`, kind: 'good', day: game.day }); },
    onXp: () => ui.setRank(),
    onRank: (after, before) => { setTimeout(() => { ui.showRankUp(after, before); sound.medal(); setTimeout(() => sound.victory(), 350); sayLine('rankup', { x: after.name }, { cool: 5 }); }, 900); ui.log({ msg: `🎖️ ${after.name} 진급`, kind: 'good', day: game.day }); },
  } });
  goals = new Goals({ game, me: ui.me, meta, world, nationList: ui.nationList, hooks: {
    onStar: (nth, p, gold) => {
      const xp = game.practice ? 0 : Math.round(60 * meta.mult);
      showBanner({ kind: 'mission', kicker: `국가 과업 ★ ${nth + 1} / 3`, title: goalTitle(p), sub: `보상 · 자금 +${gold.toLocaleString()}${xp ? ` · 전공 +${xp}` : ''}`, dur: 3400, coins: 8 });
      sound.victory(); sayLine('star', { x: goalTitle(p) }, { cool: 5 });
      ui.log({ msg: `🎖️ 국가 과업 ★ 달성: ${goalTitle(p)} (자금 +${gold})`, kind: 'good', day: game.day });
    },
    onAll: () => setTimeout(() => {
      showBanner({ kind: 'big', kicker: '국가 과업 완수', title: `${ui.me.flag} ${ui.me.name} ★★★`, sub: '과업 3개를 모두 이뤘습니다 · 세계 정복까지 계속할 수 있습니다', dur: 4200 });
      sound.conquest(2);
      say('gen', '국가 과업을 모두 완수했습니다. 계속 정복하시겠습니까, 성적부터 보시겠습니까?', { mood: 'h', force: true, dur: 14000, act: { label: '지금 성적 보기', fn: () => ui.over({ win: null, interim: true, stats: game.stats, day: game.day }) } });
    }, 3800),
  } });
  campaign = new Campaign({ game, me: ui.me, ui, sound, meta, api: { flyTo: (at) => setView(at.x, at.z + (innerHeight > innerWidth ? 10 : 0), 18), select: (i) => select(i) } }); // 세로 화면은 아래쪽 정보 창에 가리지 않게 대상을 위로
  // 우리와 관련된 큰 사건은 화면 위쪽 배너로 (나머지는 전황 보고에만)
  game.on('war', (w) => {
    const me = ui.me.id; if (w.b !== me) return;
    const A = game.nations.get(w.a);
    showBanner({ kind: 'danger', kicker: '경보 · 선전포고', title: `${A.flag} ${josa(A.name, '이가')} 우리를 공격합니다`, sub: `${leaderTitle(A)} · 국경 지방의 병력을 확인하세요`, face: leaderMedal(A, 44), dur: 3200 });
    ui.hit();
  });
  game.on('launch', (e) => { if (e.defender === ui.me.id && e.owner !== ui.me.id) ui.hit(); }); // 우리 땅으로 원정 출발 → 붉은 비네트
  advisor = new Advisor({ game, me: ui.me, ui, resumed: !!saved, api: { flyTo: (at) => setView(at.x, at.z + (innerHeight > innerWidth ? 10 : 0), 18), select: (i) => select(i), showTarget: () => campaign.showTarget() } });
  if (game.practice) ui.markPractice(true);
  ui.setSpeed(1);
  // 새로 생긴 재질(셰이더)을 백그라운드에서 미리 컴파일 — 첫 프레임에 한꺼번에 컴파일하느라 폰에서 0.3초 멈추던 문제
  holdRender = true; const release = () => { holdRender = false; };
  try { renderer.compileAsync(scene, camera).then(release, release); } catch { release(); }
  setTimeout(release, 1500);
  if (!saved && !tutorialDone()) setTimeout(() => runTutorial({ pause: (on) => { if (on) { speedBeforePause = speed || speedBeforePause; speed = 0; } else speed = speedBeforePause || 1; ui.setSpeed(speed); } }), 1600);
  ui.setThumbs(renderThumbs(game.nations.get(opts.player)));
  const me = game.nations.get(opts.player);
  const c = game.territories[me.capital];
  setView(c.cx, c.cy, 32);
  ui.log(saved ? { msg: `💾 저장된 게임을 불러왔습니다 (${me.flag} ${me.name})`, kind: 'mine', day: game.day }
    : { msg: `${me.flag} ${me.name} 지도자님, 세계 GDP 60%를 장악하면 승리합니다. 40일간 평화가 유지됩니다.`, kind: 'mine', day: 0 });
}
let speedBeforePause = 1, campaign = null, holdRender = false, meta = null, goals = null, advisor = null;
let slowT = 0; // 큰 순간(우리가 수도 함락·나라 멸망) 느린 화면 + 카메라 밀기: 남은 시간(초)

function buildNationVis(n) {
  const t = game.territories[n.capital];
  const g = new THREE.Group();
  const s = citySize(t);
  const city = makeUnit('city', n.color, n.id); city.scale.setScalar(s); city.receiveShadow = true; g.add(city);
  const flag = makeFlag(n.color); flag.position.set(0, 1.0 * s, 0); flag.scale.setScalar(s * 1.2); g.add(flag);
  const gar = null; // 수도 경비 병력은 garrison.js가 한꺼번에 그림
  const div = document.createElement('div');
  div.className = 'nlabel' + (n.isPlayer ? ' me' : '');
  const ld = leaderText(n.id);
  div.innerHTML = `${leaderPhoto(n.id, 'ld-ph')}<span class="fl">${n.flag}</span><span class="nm">${n.name}${ld ? `<small class="ld">${ld}</small>` : ''}</span><span class="pw"></span>`;
  div.style.setProperty('--c', n.color);
  div.onclick = () => select(n.capital);
  const lab = new CSS2DObject(div); lab.position.set(0, 1.5 * s + 0.3, 0); g.add(lab);
  g.position.set(t.cx, tY(t.idx), t.cy);
  freezeStatic(g);
  scene.add(g);
  nationVis.set(n.id, { g, gar, lab, div, pw: div.querySelector('.pw'), s });
}
// 움직이지 않는 모형은 행렬을 한 번만 계산 (1,300개 넘는 물체를 매 프레임 다시 계산하던 것 → 폰에서 프레임당 시간 절약)
// 위치를 옮길 땐 updateMatrix()를 직접 부름 (moveNationVis). keepRoot: 뿌리는 자동 갱신을 남김
function freezeStatic(root, keepRoot) {
  root.traverse((o) => { if (keepRoot && o === root) return; o.updateMatrix(); o.matrixAutoUpdate = false; });
}
function moveNationVis(n) { const v = nationVis.get(n.id); const t = game.territories[n.capital]; if (v) { v.g.position.set(t.cx, tY(t.idx), t.cy); v.g.updateMatrix(); } }
function removeNationVis(n) { const v = nationVis.get(n.id); if (!v) return; v.lab.element.remove(); scene.remove(v.g); nationVis.delete(n.id); }

// 점령 지점 위로 떠오르는 글자
const floats = [];
function floatText(t, text, cls) {
  const d = document.createElement('div'); d.className = 'float-txt ' + cls; d.textContent = text;
  const o = new CSS2DObject(d); o.position.set(t.cx, tY(t.idx) + 0.6, t.cy); scene.add(o);
  floats.push({ o, d, life: 0 });
}
function updateFloats(dt) {
  for (let i = floats.length - 1; i >= 0; i--) {
    const f = floats[i]; f.life += dt; f.o.position.y += dt * 0.8;
    if (f.life > 0.9) f.d.style.opacity = (1 - (f.life - 0.9) / 0.7).toFixed(2); // 사라지기 시작할 때부터만 씀
    if (f.life > 1.6) { scene.remove(f.o); f.d.remove(); floats.splice(i, 1); }
  }
}
function onCapture({ t, from, to }) {
  // 점령 진행 중이던 땅은 이미 공격국 색이므로 바로 확정, 아니면 깜빡이며 전환
  map.setColor(t.idx, landColor(to), !map.hasOcc(t.idx));
  map.clearOcc(t.idx);
  const mine = to.id === ui.me.id || from.id === ui.me.id;
  for (let i = 0; i < 4; i++) setTimeout(() => {
    fx.explosion(t.cx + (Math.random() - 0.5) * 1.5, tY(t.idx), t.cy + (Math.random() - 0.5) * 1.5, 1.1);
    const [v, p] = sfxAt(t.cx, t.cy, mine); sound.explosion(v, p, 1); shakeAt(t.cx, t.cy, 0.35);
  }, i * 150);
  fx.burn(t.cx, tY(t.idx), t.cy, 12, 1);
  // 우리가 점령하면 웅장한 팡파르 (수도 함락·멸망시키면 더 크게)
  if (to.id === ui.me.id) sound.conquest(t.cap || game.owned(from.id).length === 0 ? 2 : 1);
  else if (from.id === ui.me.id) sound.defeat();
  const rank = () => { const g = game.own(ui.me.id).gdp; let r = 1; for (const n of game.nations.values()) if (n.alive && n.id !== ui.me.id && game.own(n.id).gdp > g) r++; return r; };
  if (to.id === ui.me.id) {
    floatText(t, '+1 지방', 'gain');
    const sub = `장악률 ${(game.gdpShare(ui.me.id) * 100).toFixed(1)}% · 세계 ${rank()}위`;
    if ((game.owned(from.id).length === 0 || t.idx === from.capital) && !settings.calm) slowT = 0.6;
    if (game.owned(from.id).length === 0) showBanner({ kind: 'big', kicker: '나라 멸망', title: `${from.flag} ${from.name} 멸망`, sub: '남은 자금을 모두 거두었습니다 · ' + sub, dur: 3400 });
    else if (t.idx === from.capital) { showBanner({ kind: 'big', kicker: '수도 함락', title: `${from.flag} ${from.name} 수도 ${t.name} 함락`, sub: '자금의 절반을 빼앗았습니다 · ' + sub, dur: 3400 }); }
    else showBanner({ kind: 'mine', kicker: '점령', title: `${t.name} 점령`, sub: `${from.flag} ${from.name}에게서 · ` + sub, merge: 'cap' });
  } else if (from.id === ui.me.id) {
    floatText(t, '-1 지방', 'loss'); ui.hit();
    showBanner({ kind: 'danger', kicker: '영토 상실', title: `${t.name} 상실`, sub: `${to.flag} ${josa(to.name, '이가')} 점령했습니다`, merge: 'lost' });
  }
  placeOccFlag(t, to);
  if (ui.sel === t.idx) ui.renderInfo(true);
}
// 점령지에 정복국 국기
const POLE_GEO = new THREE.CylinderGeometry(0.012, 0.012, 0.9, 6), POLE_MAT = new THREE.MeshStandardMaterial({ color: 0xdddddd });
function placeOccFlag(t, to) {
  const old = occFlags.get(t.idx);
  if (old) { occRoot.remove(old); occFlags.delete(t.idx); }
  if (to.id !== t.home) {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(POLE_GEO, POLE_MAT); // 깃대 모델·재질은 모든 점령지가 공유
    pole.position.y = 0.45; g.add(pole);
    const f = makeFlag(to.color); f.position.y = 0.75; f.scale.setScalar(0.9); g.add(f);
    const nv = nationVis.get(t.home);
    g.position.set(t.cx + (nv ? -0.35 : 0), tY(t.idx), t.cy);
    g.visible = false; // 가까이 볼 때만 updateLabels에서 켬
    freezeStatic(g); occRoot.add(g); g.updateMatrixWorld(true); occFlags.set(t.idx, g);
  }
  if (ui.sel === t.idx) ui.renderInfo(true);
}

// ---------- 원정군 ----------
function buildExp(e) {
  const n = game.nations.get(e.owner);
  const g = new THREE.Group();
  const members = [];
  const add = (type, count, spacing) => {
    for (let i = 0; i < count; i++) {
      const m = makeUnit(type, n.color, n.id); m.scale.setScalar(U * (type === 'ship' ? 1.1 : 1));
      const lat = count > 1 ? (i / (count - 1) - 0.5) : 0; // -0.5~0.5: 횡대 위치
      m.userData = { type, lat, back: (type === 'inf' ? 0.55 : 0) + (i % 2) * spacing * 0.5 + Math.random() * 0.25, ph: Math.random() * 6, slot: i / Math.max(1, count - 1) };
      g.add(m); members.push(m);
    }
  };
  const u = e.units;
  if (e.kind === 'land') { add('tank', Math.min(6, Math.max(u.tank > 0 ? 1 : 0, Math.ceil(u.tank / 5))), 0.6); add('inf', Math.min(10, Math.max(1, Math.ceil(u.inf / 10))), 0.3); }
  if (e.kind === 'sea') add('ship', Math.min(4, Math.max(1, Math.ceil(u.ship / 3))), 1.1);
  if (e.kind === 'air') add('jet', Math.min(5, Math.max(1, Math.ceil(u.jet / 3))), 0.8);
  if (e.kind === 'missile') add('missile', Math.min(4, Math.max(1, Math.round(u.missile))), 0.5);
  const div = document.createElement('div'); div.className = 'elabel' + (n.isPlayer ? ' me' : '');
  div.style.setProperty('--c', n.color);
  // 진군 표식: 운영체제 이모지 대신 직접 그린 아이콘 + 숫자 (숫자만 바뀔 때 씀)
  div.append(svgIc(UNITS[{ land: 'tank', sea: 'ship', air: 'jet', missile: 'missile' }[e.kind]].ic, 'ic in-ic'));
  const divNum = document.createElement('span'); div.append(divNum);
  const lab = new CSS2DObject(div); lab.position.set(0, 1.2, 0); g.add(lab);
  scene.add(g);
  const dx = e.to.x - e.from.x, dz = e.to.y - e.from.y, L = Math.hypot(dx, dz) || 1;
  // 진격 화살표 (우리나라를 노리는 공격은 붉게 깜빡이는 테두리)
  const pw = game.power(u);
  const width = e.kind === 'missile' ? 0.14 : e.kind === 'air' ? 0.25 : 0.3 + Math.log10(pw + 1) * 0.22;
  const arrow = makeArrow({ x: e.from.x, z: e.from.y }, { x: e.to.x, z: e.to.y }, n.color, width, LAND_H + 0.09, e.defender === ui.me.id);
  scene.add(arrow);
  expVis.set(e.id, { g, members, e, div, divNum, lab, dir: [dx / L, dz / L], fire: 0, arrow, spread: e.kind === 'land' ? 1.2 + Math.min(2.2, members.length * 0.18) : 1.4 });
  if (e.kind === 'missile') members.forEach((m, i) => { m.userData.delay = i * 0.12; });
}
function clearFront(v) {
  if (v.fl) { v.fl.dispose(); v.fl = null; map.fadeOcc(v.e.target); }
  clearModels(v);
}
function clearModels(v) {
  if (v.defs) { scene.remove(v.defs); v.defs = null; }
  if (v.landers) { v.landers.forEach((m) => v.g.remove(m)); v.landers = null; }
  if (v.arty) { v.arty.forEach((m) => v.g.remove(m)); v.arty = null; }
}
function removeExp(e) {
  const v = expVis.get(e.id); if (!v) return;
  v.lab.element.remove(); scene.remove(v.g); clearFront(v);
  // 화살표는 서서히 사라지게
  v.arrow.userData.fade = true; fadingArrows.push(v.arrow);
  expVis.delete(e.id);
}
const fadingArrows = [];
window.__sgj = { expVis, get game() { return game; }, get warMap() { return warMap; }, get garrisons() { return garrisons; }, get minimap() { return minimap; }, map, sound, renderer, scene, camera, fx, nationVis }; // 디버그용
function updateArrows(dt) {
  for (let i = fadingArrows.length - 1; i >= 0; i--) {
    const a = fadingArrows[i], u = a.material.uniforms;
    u.uTime.value += dt; u.uAlpha.value -= dt * 0.8;
    if (u.uAlpha.value <= 0) { scene.remove(a); a.geometry.dispose(); a.material.dispose(); fadingArrows.splice(i, 1); }
  }
}

// 전투가 시작되면 실제 국경을 따라 전선을 긋고 양측 병력을 전선에 흩어 배치
// (전선과 점령 진행은 모든 전투에, 3D 병력은 카메라 근처 전투에만)
function setupFront(v) {
  const e = v.e;
  const front = computeFront(world, e.src, e.target, e.kind, { x: e.from.x, z: e.from.y });
  v.fl = new FrontLine(scene, front, tY(e.target) + 0.06);
  v.def0 = Math.max(0.01, e.def);
  map.setOcc(e.target, front.pts, landColor(game.nations.get(e.owner)));
}
function setupFrontModels(v) {
  const e = v.e;
  const D = game.nations.get(e.defender);
  v.defs = new THREE.Group();
  const nd = Math.min(9, Math.max(2, Math.ceil(v.def0 / 18)));
  const tankShare = D.units.tank * 4 / Math.max(1, D.units.tank * 4 + D.units.inf);
  for (let i = 0; i < nd; i++) {
    const m = makeUnit(Math.random() < tankShare ? 'tank' : 'inf', D.color, D.id); m.scale.setScalar(U);
    m.userData = { slot: (i + 0.5) / nd, ph: Math.random() * 6 };
    v.defs.add(m);
  }
  scene.add(v.defs);
  const A0 = game.nations.get(e.owner);
  v.arty = [0.25, 0.75].map((slot) => { const m = makeUnit('arty', A0.color, A0.id); m.scale.setScalar(U); m.userData = { slot }; v.g.add(m); return m; });
  if (e.kind === 'sea') { // 상륙군
    const A = game.nations.get(e.owner);
    v.landers = [];
    const nl = Math.min(8, Math.max(2, Math.ceil(game.power(e.units, (u) => u.cls === 'ground') / 12)));
    for (let i = 0; i < nl; i++) { const m = makeUnit(i % 3 === 0 ? 'tank' : 'inf', A.color, A.id); m.scale.setScalar(U); m.userData = { slot: (i + 0.5) / nl, ph: Math.random() * 6, type: 'lander' }; v.g.add(m); v.landers.push(m); }
  }
}

const tmpA = new THREE.Vector3();
function updateExp(v, dt, time) {
  const e = v.e; const [dx, dz] = v.dir;
  const back = e.state === 'return';
  const camD = camera.position.distanceTo(controls.target);
  // 화살표
  const au = v.arrow.material.uniforms; au.uTime.value += dt;
  const aTarget = back ? 0 : (e.owner === ui.me.id || e.defender === ui.me.id ? 0.95 : 0.7);
  au.uAlpha.value += (aTarget - au.uAlpha.value) * Math.min(1, dt * 3);
  let p = Math.min(e.p, 1);
  const cx = e.from.x + (e.to.x - e.from.x) * p, cz = e.from.y + (e.to.y - e.from.y) * p;
  const near = Math.hypot(cx - controls.target.x, cz - controls.target.z) < Math.max(25, camD * 1.3);
  const heading = Math.atan2(-(back ? -dz : dz), back ? -dx : dx);
  const perp = [-dz, dx];
  const pw = game.power(e.units);
  { const t = String(Math.round(pw)); if (v.divT !== t) { v.divT = t; v.divNum.textContent = t; } } // 바뀔 때만 DOM에 씀
  v.lab.visible = e.kind !== 'missile';
  v.g.visible = near || e.kind === 'missile';
  const alive = Math.max(1, Math.ceil(v.members.length * Math.min(1, pw / (v.pw0 ||= pw || 1)) + 0.001));
  const battle = e.state === 'battle' && (e.kind === 'land' || e.kind === 'sea');
  if (battle && !v.fl) setupFront(v);
  if (!battle && v.fl) clearFront(v);
  if (v.fl && near && !v.defs) setupFrontModels(v);
  if (v.fl && !near && v.defs) clearModels(v);
  if (v.fl) { // 점령 진행: 방어력이 깎인 만큼 전선에서부터 땅이 넘어감
    const prog = THREE.MathUtils.clamp(1 - e.def / v.def0, 0, 1);
    const target = v.fl.front.reach * Math.pow(prog, 0.85);
    v.fl.adv += (target - v.fl.adv) * Math.min(1, dt * 2.5);
    map.setOccAdv(e.target, v.fl.adv);
  }
  const push = v.fl ? THREE.MathUtils.clamp(1 - e.def / v.def0, 0, 1) * 0.9 : 0;
  const pts = v.fl?.front.pts;
  const slotPt = (slot, side, extra = 0) => {
    const i = Math.min(pts.length - 1, Math.floor(slot * (pts.length - 1) + 0.5));
    const [x, z, nx, nz] = v.fl.place(i, push, side);
    return [x - nx * extra, z - nz * extra, nx, nz];
  };
  v.members.forEach((m, i) => {
    m.visible = i < alive;
    const { lat, back: bk, ph, type, slot } = m.userData;
    // 진격할수록 횡대로 넓게 퍼진다
    const spread = e.kind === 'land' ? v.spread * (0.35 + 0.65 * Math.min(1, p * 1.6)) : v.spread;
    const fwd = back ? bk : -bk;
    let x = cx + dx * fwd + perp[0] * lat * spread, z = cz + dz * fwd + perp[1] * lat * spread, y = 0.16;
    let rotY = heading, rotZ = 0, rotX = 0;
    if (v.fl && (type === 'tank' || type === 'inf')) { // 전선 배치: 공격군은 국경 바깥쪽에서 안쪽을 향함
      const [fx2, fz2, nx, nz] = slotPt(slot, -1, type === 'tank' ? 0.35 : 0);
      const surge = Math.sin(time * 1.1 + ph) * 0.12;
      x = fx2 + nx * surge; z = fz2 + nz * surge; rotY = Math.atan2(-nz, nx);
    }
    if (type === 'inf') y += Math.abs(Math.sin(time * 9 + ph)) * 0.04;
    if (type === 'tank') y += Math.sin(time * 20 + ph) * 0.004;
    if (type === 'ship') {
      if (v.fl) { const [fx2, fz2, nx, nz] = slotPt(slot, -1, 1.6); x = fx2; z = fz2; rotY = Math.atan2(-nz, nx) + Math.PI / 2; }
      y = -0.02 + Math.sin(time * 2 + ph) * 0.02; rotZ = Math.sin(time * 1.6 + ph) * 0.05;
      if (!v.fl && Math.random() < 0.5) fx.wake(x - dx * 0.4, z - dz * 0.4);
    }
    if (type === 'jet') {
      y = 2.2 + Math.sin(Math.PI * p) * 2.5 + Math.sin(time * 2 + ph) * 0.1;
      if (e.state === 'battle') { // 목표 상공 선회하며 폭격
        const a = time * 1.4 + i * 1.3; x = e.to.x + Math.cos(a) * 1.5; z = e.to.y + Math.sin(a) * 1.5; y = 2.0 + i * 0.2;
        rotY = -a - Math.PI / 2; rotX = 0.5;
      }
      if (Math.random() < 0.6) fx.trail(x - Math.cos(rotY) * 0.35, y, z + Math.sin(rotY) * 0.35);
    }
    if (type === 'missile') {
      const q = Math.max(0, Math.min(1, e.p - (m.userData.delay || 0) * 0.3));
      const H = THREE.MathUtils.clamp(e.len * 0.25, 3, 30);
      x = e.from.x + (e.to.x - e.from.x) * q + perp[0] * lat * (1 - q);
      z = e.from.y + (e.to.y - e.from.y) * q + perp[1] * lat * (1 - q);
      y = 0.3 + Math.sin(Math.PI * q) * H;
      rotZ = Math.atan(Math.cos(Math.PI * q) * Math.PI * H / e.len);
      fx.trail(x - Math.cos(heading) * 0.3, y, z + Math.sin(heading) * 0.3, true);
    }
    m.position.set(x, y, z);
    m.rotation.set(rotX, rotY, rotZ, 'YZX');
  });
  if (v.landers) v.landers.forEach((m, i) => {
    const [x, z, nx, nz] = slotPt(m.userData.slot, -1, 0.1);
    const s = Math.sin(time * 1.3 + m.userData.ph) * 0.1;
    m.position.set(x + nx * s, 0.16, z + nz * s); m.rotation.set(0, Math.atan2(-nz, nx), 0);
    m.visible = i < Math.ceil(v.landers.length * Math.min(1, game.power(e.units, (u) => u.cls === 'ground') / Math.max(1, v.g0 ||= game.power(e.units, (u) => u.cls === 'ground'))));
  });
  if (v.defs) {
    const nd = v.defs.children.length, vis = Math.ceil(nd * e.def / v.def0);
    v.defs.children.forEach((m, i) => {
      const [x, z, nx, nz] = slotPt(m.userData.slot, 1, 0);
      const s = Math.sin(time * 1.2 + m.userData.ph) * 0.1;
      m.position.set(x + nx * s, 0.16, z + nz * s); m.rotation.set(0, Math.atan2(nz, -nx), 0);
      m.visible = i < vis;
    });
  }
  if (v.fl) v.fl.update(dt, push);
  if (v.arty) v.arty.forEach((m) => { const [x, z, nx, nz] = slotPt(m.userData.slot, -1, e.kind === 'sea' ? 1.2 : 2.6); m.position.set(x, 0.16, z); m.rotation.set(0, Math.atan2(-nz, nx), 0); });
  const center = v.fl ? slotPt(0.5, 0) : [cx, cz];
  v.lab.position.set(center[0] - v.g.position.x, (e.kind === 'air' ? 4 : 1.4), center[1] - v.g.position.z);
  // 전투 연출: 양측 사격, 포격, 전선 폭발
  if (e.state === 'battle' && near) {
    v.fire -= dt;
    if (v.fire <= 0) {
      v.fire = 0.08 + Math.random() * 0.18;
      const ty = tY(e.target);
      const mine = e.owner === ui.me.id || e.defender === ui.me.id;
      const [vol, pan] = sfxAt(center[0], center[1], mine && camD < 60);
      const atk = [...v.members.slice(0, alive), ...(v.landers || [])].filter((m) => m.visible);
      const defs = v.defs ? v.defs.children.filter((m) => m.visible) : [];
      const m = atk[Math.floor(Math.random() * atk.length)];
      const d = defs[Math.floor(Math.random() * defs.length)];
      const tgt = d ? [d.position.x, d.position.y + 0.15, d.position.z] : [e.to.x + (Math.random() - 0.5) * 1.4, ty + 0.2, e.to.y + (Math.random() - 0.5) * 1.4];
      if (m) {
        tmpA.set(Math.cos(m.rotation.y) * 0.45, m.userData.type === 'jet' ? 0 : 0.2, -Math.sin(m.rotation.y) * 0.45).add(m.position);
        fx.muzzle(tmpA.x, tmpA.y, tmpA.z);
        for (let k = 0; k < 3; k++) fx.tracer(tmpA.x, tmpA.y, tmpA.z, tgt[0] + (Math.random() - 0.5) * 0.3, tgt[1], tgt[2] + (Math.random() - 0.5) * 0.3);
        const big = m.userData.type === 'tank' || m.userData.type === 'ship';
        if (big) sound.cannon(vol * 0.8, pan); else sound.gunfire(vol * 0.7, pan);
      }
      if (d && m) { // 방어군 응사
        const dm = [d.position.x - Math.cos(d.rotation.y) * -0.4, d.position.y + 0.2, d.position.z];
        fx.muzzle(dm[0], dm[1], dm[2]);
        for (let k = 0; k < 2; k++) fx.tracer(dm[0], dm[1], dm[2], m.position.x + (Math.random() - 0.5) * 0.3, m.position.y + 0.15, m.position.z + (Math.random() - 0.5) * 0.3);
        if (Math.random() < 0.5) sound.gunfire(vol * 0.5, pan);
      }
      if (Math.random() < 0.5) { // 포탄이 전선 양쪽에 떨어짐
        const sz = 0.4 + Math.random() * 0.55;
        let ex, ez;
        if (v.fl) { const [x, z] = slotPt(Math.random(), Math.random() < 0.65 ? 1.6 : -1.4); ex = x; ez = z; }
        else { ex = e.to.x + (Math.random() - 0.5) * 1.6; ez = e.to.y + (Math.random() - 0.5) * 1.6; }
        fx.explosion(ex, ty, ez, sz);
        sound.explosion(vol * 0.65, pan, sz); if (mine) shakeAt(ex, ez, 0.12);
      }
      if (v.fl && Math.random() < 0.12) { const [x, z] = slotPt(Math.random(), 0.3); fx.burn(x, ty, z, 5, 0.55); }
    }
    // 포병 사격: 후방에서 포탄이 날아가 적진에 떨어짐 (방어군도 반격)
    v.artT = (v.artT ?? 0.5) - dt;
    if (v.fl && v.artT <= 0) {
      v.artT = 0.9 + Math.random() * 1.6;
      const ty = tY(e.target);
      const own = Math.random() < 0.7;
      const gunM = own && v.arty ? v.arty[Math.floor(Math.random() * v.arty.length)] : null;
      const [sx, sz] = gunM ? [gunM.position.x + Math.cos(gunM.rotation.y) * 0.45, gunM.position.z - Math.sin(gunM.rotation.y) * 0.45] : slotPt(Math.random(), own ? -1 : 1, own ? 3.2 : -3.2);
      const [tx, tz] = slotPt(Math.random(), own ? 1.9 + Math.random() : -1.6 - Math.random());
      fx.muzzle(sx, ty + 0.2, sz);
      const [vv, pp] = sfxAt(sx, sz); sound.cannon(vv * 0.6, pp);
      fx.shell(sx, ty + 0.2, sz, tx, ty, tz, 1.1 + Math.random() * 0.4, (x, y, z) => {
        fx.explosion(x, y, z, 0.8); const [v2, p2] = sfxAt(x, z); sound.explosion(v2 * 0.8, p2, 0.9); shakeAt(x, z, 0.15);
      });
      const [v3, p3] = sfxAt(tx, tz); if (v3 > 0.5) setTimeout(() => sound.whistle(v3, p3), 250);
    }
    // 공군 지원: 공격국에 전투기가 있으면 주기적으로 폭격
    v.airT = (v.airT ?? 3 + Math.random() * 4) - dt;
    const A = game.nations.get(e.owner);
    if (v.fl && v.airT <= 0 && A.units.jet >= 1) { v.airT = 7 + Math.random() * 7; airStrike(v, A); }
  }
}

// ---------- 선택 ----------
const ray = new THREE.Raycaster(); const ndc = new THREE.Vector2();
const pickPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -LAND_H), pickPt = new THREE.Vector3();
let down = null;
renderer.domElement.addEventListener('pointerdown', (ev) => { down = [ev.clientX, ev.clientY]; });
renderer.domElement.addEventListener('pointerup', (ev) => {
  if (!down || !game) return;
  if (Math.hypot(ev.clientX - down[0], ev.clientY - down[1]) > 6) return;
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  // 땅 윗면 높이의 평면과 만나는 점 → 격자 색인으로 지방 찾기 (삼각형 광선 판정보다 수십 배 빠름)
  const hitP = ray.ray.intersectPlane(pickPlane, pickPt);
  select(hitP ? map.pickAt(hitP.x, hitP.z) : null);
});
function select(i) {
  ui.select(i);
  if (i == null) { map.outline(null); return; }
  const t = game.territories[i];
  map.outline(i, t.owner === ui.me.id ? 0x7fd0ff : 0xffd24a);
}
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && ui.closeTopModal()) { e.preventDefault(); return; } // 열린 창이 있으면 먼저 닫음
  if (!game || e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
  if (e.code === 'Space' && e.target.tagName === 'BUTTON') return; // 버튼에 초점이 있을 땐 Space = 그 버튼 누르기
  if (e.code === 'Space') { speed = speed ? 0 : 1; ui.setSpeed(speed); e.preventDefault(); }
  if (e.key === '1' || e.key === '2' || e.key === '3') { speed = [1, 2, 4][+e.key - 1]; ui.setSpeed(speed); }
  if (e.key === 'Escape') { if (ui.sel != null) select(null); else ui.togglePause(); }
});

// ---------- 루프 ----------
const clock = new THREE.Clock();
let uiT = 0, labT = 0, musT = 0, labFrame = 0, shadowTick = 0, rzN = 0, trimT = 10;
const lastCamM = new THREE.Matrix4();
// 느린 기기 보호: 5초 평균이 25fps 아래면 그래픽 품질을 한 단계 낮춤 (한 번만)
let perfAcc = 0, perfN = 0, perfDone = false;
function watchPerf(rawDt) {
  if (perfDone || !game || document.hidden || rawDt > 0.5) return; // 탭 전환 직후의 긴 간격은 무시
  perfAcc += rawDt; perfN++;
  if (perfAcc < 5) return;
  const fps = perfN / perfAcc; perfAcc = 0; perfN = 0;
  if (fps < 25 && settings.quality !== 'low') {
    const next = settings.quality === 'high' ? 'mid' : 'low';
    applySettings({ quality: next });
    ui.log({ msg: `⚙️ 화면이 느려 그래픽 품질을 '${next === 'low' ? '낮음' : '보통'}'으로 낮췄습니다 (☰ 메뉴 → 설정에서 변경)`, kind: 'info', day: game.day });
    if (next === 'low') perfDone = true;
  }
}
function frame(forceDt) {
  const rawDt = clock.getDelta();
  const dt = forceDt ?? Math.min(0.05, rawDt);
  if (!forceDt) watchPerf(rawDt);
  // 화면 크기 확인은 16프레임에 한 번 (매 프레임 clientWidth를 읽으면 강제 레이아웃이 생김 — 크기 변경은 resize 이벤트가 따로 처리)
  if ((rzN = (rzN + 1) & 15) === 0) resize();
  const time = clock.elapsedTime;
  if (game && speed > 0 && !game.over) {
    // 느린 화면: 0.25배에서 0.6초에 걸쳐 원래 속도로 (실제 시간 기준이라 4배속에서도 길이가 같음)
    const slow = slowT > 0 ? 0.25 + 0.75 * (1 - slowT / 0.6) : 1;
    acc += dt * speed * slow;
    while (acc >= 0.1) { game.step(0.1); acc -= 0.1; }
  }
  if (fly) {
    fly.t = Math.min(1, fly.t + dt / 1.2); const k = 1 - Math.pow(1 - fly.t, 3);
    controls.target.lerpVectors(fly.fromT, fly.toT, k); camera.position.lerpVectors(fly.fromP, fly.toP, k);
    if (fly.t >= 1) fly = null;
  }
  controls.target.x = THREE.MathUtils.clamp(controls.target.x, -200, 200);
  controls.target.z = THREE.MathUtils.clamp(controls.target.z, world.yN, world.yS);
  controls.update();
  const camD = camera.position.distanceTo(controls.target);
  // 멀리서 볼 땐 그림자가 거의 안 보이므로 20프레임에 한 번만 갱신
  const slowShadow = camD > 45 || settings.quality === 'low';
  // 7회차: 가까이 볼 때도 그림자는 2프레임에 한 번(이 맥 GPU 시간의 약 45%가 그림자) — 60fps에서 1프레임 늦는 정도라 눈으로 구별 안 됨
  renderer.shadowMap.autoUpdate = false;
  if ((shadowTick = (shadowTick + 1) % (slowShadow ? (settings.quality === 'low' ? 45 : 20) : (settings.quality === 'high' ? 1 : 2))) === 0) renderer.shadowMap.needsUpdate = true;
  // 그림자 영역을 화면 중심에 맞춤
  const sh = THREE.MathUtils.clamp(camD * 0.55, 8, 60);
  Object.assign(sun.shadow.camera, { left: -sh, right: sh, top: sh, bottom: -sh }); sun.shadow.camera.updateProjectionMatrix();
  sun.position.copy(controls.target).add(new THREE.Vector3(-25, 45, 20)); sun.target.position.copy(controls.target);
  map.update(dt); fx.update(dt); flagTime.value = time;
  if (game) {
    for (const v of expVis.values()) updateExp(v, dt, time);
    updateArrows(dt);
    warMap?.update(dt, camD, controls.target);
    garrisons?.update(dt, camD, controls.target);
    updateStrikes(dt);
    updateFloats(dt);
    minimap?.update(dt, controls.target, camD, camera.aspect);
    uiT -= dt; if (uiT <= 0) { uiT = 0.25; ui.refresh(); campaign?.update(); meta?.update(); goals?.update(); advisor?.update(); }
    labT -= dt; if (labT <= 0) { labT = 0.3; updateLabels(camD); }
    trimT -= dt; if (trimT <= 0) { trimT = 10; trimUnitCache(scene); } // 안 쓰는 유닛 모델 정리(10초에 한 번, 120개를 넘을 때만 장면을 훑음)
  }
  if (game) { musT -= dt; if (musT <= 0) { musT = 0.5; updateMusic(); } }
  let saved = null;
  if (shake > 0.01) {
    saved = camera.position.clone();
    const a = shake * shake * 0.35 * Math.min(1, camD / 20);
    camera.position.add(new THREE.Vector3((Math.random() - 0.5) * a, (Math.random() - 0.5) * a, (Math.random() - 0.5) * a));
    shake *= Math.pow(0.02, dt);
  }
  if (slowT > 0) { // 카메라를 살짝 밀었다가 돌아옴 (그릴 때만 옮기고 바로 되돌려 조작에 영향 없음)
    saved ||= camera.position.clone();
    const k = Math.sin(Math.PI * (1 - slowT / 0.6));
    camera.position.lerp(controls.target, Math.min(0.2, (2 / Math.max(6, camD)) * k));
    slowT = Math.max(0, slowT - dt);
  }
  if (!holdRender || forceDt) renderer.render(scene, camera);
  // 지도 라벨(HTML)은 카메라가 움직일 때만 매번, 멈춰 있으면 6프레임에 한 번 (폰에서 가장 무거운 부분)
  const moved = !camera.matrixWorld.equals(lastCamM); if (moved) lastCamM.copy(camera.matrixWorld);
  labFrame = (labFrame + 1) % 6;
  if (forceDt || (moved ? labFrame % (IS_MOBILE ? 2 : 1) === 0 : labFrame === 0)) {
    // 바로 앞 renderer.render가 이미 행렬을 갱신했으므로 라벨 그리기에서는 다시 하지 않음 (예전엔 매번 두 번 계산)
    if (holdRender && !forceDt) scene.updateMatrixWorld();
    scene.matrixWorldAutoUpdate = false; labels.render(scene, camera); scene.matrixWorldAutoUpdate = true;
  }
  if (saved) camera.position.copy(saved);
}
let lastFrameT = 0;
renderer.setAnimationLoop((now) => {
  if (now - lastFrameT < (IS_MOBILE && settings.quality === 'low' ? 1000 / 45 : 1000 / 62)) return; // 120Hz 화면에서도 60fps(폰 저품질은 45fps)로 제한
  lastFrameT = now;
  try { frame(); } catch (err) { // 한 프레임에서 오류가 나도 게임 전체가 멈추지 않게
    if (!frameErr) { frameErr = true; console.error('프레임 오류', err); ui.log?.({ msg: '⚠️ 일시적인 오류가 있었지만 계속 진행합니다', kind: 'info', day: game?.day ?? 0 }); }
  }
});
let frameErr = false;
// 폰에서 메모리 부족 등으로 그래픽 장치가 초기화되면: 저장 후 자동으로 다시 불러오기
renderer.domElement.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  try { saveGame(); } catch {}
  const d = document.createElement('div'); d.id = 'ctx-lost'; d.className = 'modal';
  d.innerHTML = '<div class="start-card small-card" style="text-align:center"><h2 class="card-title">그래픽 재설정 중</h2><p class="lead">게임을 저장했습니다. 잠시 후 이어서 불러옵니다.</p></div>';
  document.body.appendChild(d);
  try { sessionStorage.setItem('sgj-resume', '1'); } catch {}
  setTimeout(() => location.reload(), 1500);
});
window.__sgj.fx = fx; window.__sgj.strikes = strikes;
window.__sgj.finale = () => game.emit('over', { win: true });
Object.defineProperties(window.__sgj, { meta: { get: () => meta }, goals: { get: () => goals }, campaign: { get: () => campaign } }); window.__sgj.advisorStats = advisorStats; window.__sgj.say = say; window.__sgj.ui = ui;
window.__sgj.view = (x, z, d) => setView(x, z, d, false);
window.__sgj.frame = (n = 1, dt = 1 / 30) => { for (let i = 0; i < n; i++) frame(dt); };

function updateLabels(camD) {
  // 점령지 국기: 가까이 볼 때 화면 근처 것만 (수백 개가 쌓이면 폰에서 크게 느려짐)
  const fr = camD * 1.1 + 3, tx = controls.target.x, tz = controls.target.z;
  occRoot.visible = camD < 40;
  if (occRoot.visible) for (const g of occFlags.values()) g.visible = Math.abs(g.position.x - tx) < fr && Math.abs(g.position.z - tz) < fr;
  for (const [id, v] of nationVis) {
    const n = game.nations.get(id);
    const pw = game.armyPow(n) * n.tech;
    const pwT = pw >= 1000 ? (pw / 1000).toFixed(1) + 'k' : String(Math.round(pw));
    if (v.pwT !== pwT) { v.pwT = pwT; v.pw.textContent = pwT; } // 바뀔 때만 DOM에 씀
    const big = n.gdp * n.bal.eco;
    const show = n.isPlayer || (IS_MOBILE ? (camD < 30 || (camD < 70 && big > 400) || (camD < 50 && big > 100)) : (camD < 45 || (camD < 90 && big > 250) || (camD < 70 && big > 60)));
    v.lab.visible = show;
    v.g.visible = camD < 90 || n.isPlayer; // 멀리서는 도시 모형·국기 생략 (라벨만)
  }
  declutter();
}

// 이름표 겹침 정리: 화면에서 서로 겹치면 중요한 것(우리나라 > 큰 나라 > 부대 표식)만 남김
// 크기는 처음 한 번만 재서 저장 (매번 재면 레이아웃 계산이 생겨 오히려 느려짐)
const dcV = new THREE.Vector3();
function labRect(obj, pad) {
  const el = obj.element;
  if (!el._w) { const w = el.offsetWidth, h = el.offsetHeight; if (!w) return null; el._w = w; el._h = h; }
  obj.getWorldPosition(dcV).project(camera);
  if (dcV.z > 1 || Math.abs(dcV.x) > 1.1 || Math.abs(dcV.y) > 1.1) return null;
  const x = (dcV.x + 1) / 2 * lastW, y = (1 - dcV.y) / 2 * lastH, hw = el._w / 2 + pad, hh = el._h / 2 + pad;
  return [x - hw, y - hh, x + hw, y + hh];
}
const hit = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
const dcM = new THREE.Matrix4(); let dcT = 0;
const dcSet = (el, on) => { if (el._dc !== on) { el._dc = on; el.classList.toggle('dc-hide', on); } }; // 바뀔 때만 DOM에 씀
function declutter() {
  // 카메라가 그대로면 1.2초에 한 번만 다시 계산
  const now = performance.now();
  if (dcM.equals(camera.matrixWorld) && now - dcT < 1200) return;
  dcM.copy(camera.matrixWorld); dcT = now;
  const placed = [], pad = IS_MOBILE ? 2 : 1;
  const cand = [];
  for (const [id, v] of nationVis) if (v.lab.visible) { const n = game.nations.get(id); cand.push([n.isPlayer ? 1e12 : n.gdp * n.bal.eco, v]); }
  cand.sort((a, b) => b[0] - a[0]);
  for (const [, v] of cand) {
    const r = labRect(v.lab, pad);
    const over = r && placed.some((q) => hit(r, q));
    dcSet(v.lab.element, !!over);
    if (r && !over) placed.push(r);
  }
  // 전선 부대 표식은 나라 이름표에 가리면 숨김 (서로 겹치는 표식끼리도 하나만)
  if (warMap) for (const c of warMap.counters) {
    if (!c.obj.visible) { c.hideOv = false; continue; }
    const r = labRect(c.obj, 0);
    c.hideOv = !!(r && placed.some((q) => hit(r, q)));
    if (r && !c.hideOv) placed.push(r);
    dcSet(c.obj.element, c.hideOv);
  }
}

// 전투 강도에 따라 배경음악이 달라진다: 평시 → 긴장 → 전면전
function updateMusic() {
  let mine = 0, near = 0;
  for (const e of game.expeditions) {
    if (e.owner === ui.me.id || e.defender === ui.me.id) mine += e.state === 'battle' ? 1 : 0.5;
    if (e.state === 'battle' && sfxAt(e.to.x, e.to.y)[0] > 0.2) near++;
  }
  sound.setIntensity(game.over ? 0 : 0.32 + Math.min(3, mine) * 0.2 + Math.min(4, near) * 0.06);
}

// 전투기가 전선을 가로질러 날며 폭탄을 떨어뜨림
function airStrike(v, A) {
  const pts = v.fl.front.pts, e = v.e;
  const i = Math.floor(Math.random() * pts.length), p = pts[i];
  const px = -p.snz, pz = p.snx; // 전선 방향
  const cx = p.x + p.snx * 1.2, cz = p.z + p.snz * 1.2;
  const dir = Math.random() < 0.5 ? 1 : -1;
  const from = new THREE.Vector3(cx - px * 8 * dir - p.snx * 5, 2.4, cz - pz * 8 * dir - p.snz * 5);
  const to = new THREE.Vector3(cx + px * 8 * dir + p.snx * 3, 2.8, cz + pz * 8 * dir + p.snz * 3);
  const m = makeUnit('jet', A.color, A.id); m.scale.setScalar(U);
  scene.add(m);
  const [v0, p0] = sfxAt(cx, cz); sound.jet(Math.max(v0, 0.2), p0);
  strikes.push({ m, from, to, t: 0, dur: 3.2, drops: [0.42, 0.5, 0.58], y: tY(e.target) });
}
function updateStrikes(dt) {
  for (let i = strikes.length - 1; i >= 0; i--) {
    const s = strikes[i]; s.t += dt; const k = s.t / s.dur;
    s.m.position.lerpVectors(s.from, s.to, k);
    const d = s.to.clone().sub(s.from);
    s.m.rotation.set(Math.sin(k * 6) * 0.15, Math.atan2(-d.z, d.x), 0, 'YZX');
    if (Math.random() < 0.7) fx.trail(s.m.position.x, s.m.position.y, s.m.position.z);
    while (s.drops.length && k >= s.drops[0]) {
      s.drops.shift();
      const bx = s.m.position.x, bz = s.m.position.z;
      fx.shell(bx, s.m.position.y - 0.1, bz, bx + d.x * 0.03, s.y, bz + d.z * 0.03, 0.55, (x, y, z) => {
        fx.explosion(x, y, z, 1.1); fx.burn(x, y, z, 6, 0.7);
        const [vv, pp] = sfxAt(x, z); sound.explosion(vv, pp, 1.1); shakeAt(x, z, 0.3);
      });
    }
    if (k >= 1) { scene.remove(s.m); strikes.splice(i, 1); }
  }
}
// 🎥 전장 관전: 진행 중인 전투를 차례로 비춤 (우리나라 전투 우선)
let camIdx = 0;
function battleCam() {
  const list = [...expVis.values()].filter((v) => v.e.state === 'battle' || v.e.state === 'move')
    .sort((a, b) => ((b.e.owner === ui.me.id || b.e.defender === ui.me.id) - (a.e.owner === ui.me.id || a.e.defender === ui.me.id)) || ((b.e.state === 'battle') - (a.e.state === 'battle')));
  if (!list.length) {
    const c = warMap?.counters?.[Math.floor(Math.random() * (warMap.counters.length || 1))];
    if (c) { setView(c.p.x, c.p.z, 14); return ui.toast('전선을 비춥니다'); }
    return ui.toast('지금은 진행 중인 전투가 없습니다');
  }
  const v = list[camIdx++ % list.length];
  const e = v.e, A = game.nations.get(e.owner), D = game.nations.get(e.defender);
  const x = v.fl ? v.fl.front.anchor[0] : e.from.x + (e.to.x - e.from.x) * e.p;
  const z = v.fl ? v.fl.front.anchor[1] : e.from.y + (e.to.y - e.from.y) * e.p;
  setView(x, z, 12);
  ui.toast(`🎥 ${A.flag} ${A.name} → ${D.flag} ${D.name} (${list.length}곳 중 ${((camIdx - 1) % list.length) + 1})`);
}

// 생산 카드용 3D 썸네일: 작은 렌더러로 유닛을 비스듬히 찍어 이미지로
function renderThumbs(nation) {
  const color = nation.color;
  const out = {};
  const W = 384, H = 276; // 2배로 그려서 줄이면 계단 현상이 줄어듦
  const rt = new THREE.WebGLRenderTarget(W, H); rt.texture.colorSpace = THREE.SRGBColorSpace;
  const sc = new THREE.Scene();
  sc.add(new THREE.HemisphereLight(0xdfeaff, 0x3a3020, 1.6));
  const d = new THREE.DirectionalLight(0xfff2da, 2.6); d.position.set(3, 5, 4); sc.add(d);
  const cam = new THREE.PerspectiveCamera(30, W / H, 0.1, 50);
  const buf = new Uint8Array(W * H * 4);
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const cx = cv.getContext('2d');
  const small = document.createElement('canvas'); small.width = 192; small.height = 138; const sx = small.getContext('2d');
  const prevClear = renderer.getClearColor(new THREE.Color()), prevAlpha = renderer.getClearAlpha();
  try {
    const shots = { inf: ['inf', 1.5, 0.55], tank: ['tank', 2.4, 0.3], jet: ['jet', 3.0, 0.1], ship: ['ship', 3.2, 0.25], missile: ['missile', 1.7, 0.05] };
    renderer.setClearColor(0x000000, 0);
    for (const [k, [type, dist, h]] of Object.entries(shots)) {
      const m = makeUnit(type, color, nation.id);
      if (type === 'missile') m.rotation.z = 0.5;
      sc.add(m);
      const box = new THREE.Box3().setFromObject(m), c = box.getCenter(new THREE.Vector3());
      cam.position.set(c.x + dist * 0.75, c.y + dist * 0.45 + h, c.z + dist * 0.8); cam.lookAt(c);
      renderer.setRenderTarget(rt); renderer.clear(); renderer.render(sc, cam);
      renderer.readRenderTargetPixels(rt, 0, 0, W, H, buf);
      const img = cx.createImageData(W, H);
      for (let y = 0; y < H; y++) img.data.set(buf.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4); // 위아래 뒤집기
      cx.putImageData(img, 0, 0);
      sx.clearRect(0, 0, 192, 138); sx.drawImage(cv, 0, 0, 192, 138);
      out[k] = small.toDataURL('image/png');
      sc.remove(m);
    }
  } catch (err) { console.warn('썸네일 생성 실패', err); }
  renderer.setRenderTarget(null); renderer.setClearColor(prevClear, prevAlpha); rt.dispose();
  return out;
}

// 셰이더 미리 컴파일: 화살표·전선·유닛·국기 등을 처음 쓰는 순간 멈추지 않도록 메뉴 화면에서 미리 준비
async function warmupShaders() {
  const g = new THREE.Group(); g.position.set(0, -30, 0);
  const add = (o) => { g.add(o); return o; };
  add(makeArrow({ x: 0, z: 0 }, { x: 5, z: 0 }, '#ffffff', 0.4, 0.2, true));
  for (const t of ['inf', 'tank', 'arty', 'jet', 'ship', 'missile', 'city']) add(makeUnit(t, '#888888', 'KR'));
  add(makeFlag('#888888'));
  for (const lod of [false, true]) { const im = makeInstanced('tank', 1, 'KR', lod); im.count = 1; im.setMatrixAt(0, new THREE.Matrix4()); add(im); }
  const tex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); tex.needsUpdate = true;
  add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })));
  const pts = [0, 1, 2].map((i) => ({ x: i, z: 0, nx: 0, nz: 1, snx: 0, snz: 1, lim: 5 }));
  const fl = new FrontLine(g, { pts, anchor: [0, 0], maxPush: 1, reach: 2 }, 0.2);
  scene.add(g);
  try { await (renderer.compileAsync ? renderer.compileAsync(scene, camera) : Promise.resolve(renderer.compile(scene, camera))); } catch {}
  fl.dispose(); scene.remove(g);
}
setTimeout(() => warmupShaders(), 300);
setTimeout(() => precomputeBorders(world), 600); // 국경선 미리 계산 (게임 시작 시 멈춤 방지)
