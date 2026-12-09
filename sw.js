// 오프라인 실행용 서비스 워커
// - 게임 파일(같은 주소): 처음 한 번 받아 두고, 이후엔 저장본을 먼저 쓰고 뒤에서 새 판으로 갱신
// - 글꼴은 fonts/ 폴더에 포함되어 있어 외부 요청 없음
const VER = 'sgj-20261209b';
const CORE = [
  './', 'index.html', 'manifest.webmanifest', 'css/style.css', 'data/world.json', 'vendor/three.module.js',
  'vendor/addons/controls/MapControls.js', 'vendor/addons/controls/OrbitControls.js', 'vendor/addons/renderers/CSS2DRenderer.js',
  "vendor/addons/utils/BufferGeometryUtils.js",
  'js/main.js', 'js/game.js', 'js/ui.js', 'js/leaders.js', 'js/finale.js', 'js/warfx.js', 'js/models.js', 'js/fx.js', 'js/audio.js',
  'js/warmap.js', 'js/map.js', 'js/garrison.js', 'js/cities.js', 'js/minimap.js', 'js/config.js', 'js/tutorial.js',
  'fonts/BlackHanSans-Regular.ttf', 'fonts/Rajdhani-Medium.ttf', 'fonts/Rajdhani-SemiBold.ttf', 'fonts/Rajdhani-Bold.ttf',
  'img/icon.svg', 'img/icon-192.png', 'img/icon-512.png',
  ...['explosion1', 'explosion2', 'explosion3', 'explosion_far', 'cannon', 'rifle1', 'rifle2', 'rifle3', 'rifle_heavy1', 'rifle_heavy2', 'pistol', 'gunshot', 'horn', 'jet', 'siren'].map((n) => `sfx/${n}.mp3`),
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VER).then((c) => Promise.all(CORE.map((u) => c.add(u).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VER).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const same = url.origin === self.location.origin;
  const font = /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  if (!same && !font) return;
  e.respondWith(caches.open(VER).then(async (c) => {
    // ?v= 캐시 무효화 꼬리표는 무시하고 같은 파일로 취급
    const key = same ? url.origin + url.pathname : req.url;
    const hit = await c.match(key);
    const net = fetch(req).then((r) => { if (r && (r.ok || r.type === 'opaque')) c.put(key, r.clone()); return r; }).catch(() => null);
    if (hit) { e.waitUntil(net); return hit; }
    const r = await net;
    if (r) return r;
    if (req.mode === 'navigate') { const idx = await c.match(self.location.origin + self.location.pathname.replace(/sw\.js$/, '')); if (idx) return idx; }
    return new Response('', { status: 504, statusText: 'offline' });
  }));
});
