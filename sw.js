// 오프라인 실행용 서비스 워커
// - 게임 파일(같은 주소): 처음 한 번 받아 두고, 이후엔 저장본을 먼저 쓰고 뒤에서 새 판으로 갱신
// - 글꼴은 fonts/ 폴더에 포함되어 있어 외부 요청 없음
const VER = 'sgj-20261210h';
const CORE = [
  './', 'index.html', 'manifest.webmanifest', 'css/style.css', 'data/world.m.json', 'data/world.rings.bin', 'vendor/three.module.min.js',
  'vendor/addons/controls/MapControls.js', 'vendor/addons/controls/OrbitControls.js', 'vendor/addons/renderers/CSS2DRenderer.js',
  "vendor/addons/utils/BufferGeometryUtils.js",
  'js/main.js', 'js/game.js', 'js/ui.js', 'js/leaders.js', 'js/finale.js', 'js/warfx.js', 'js/models.js', 'js/fx.js', 'js/audio.js',
  'js/warmap.js', 'js/map.js', 'js/garrison.js', 'js/cities.js', 'js/minimap.js', 'js/config.js', 'js/tutorial.js', 'js/campaign.js',
  'js/personas.js', 'js/portraits.js', 'js/advisor.js', 'js/meta.js', 'js/goals.js', 'js/scenarios.js', 'js/voice-map.js',
  'fonts/BlackHanSans-Regular-sub.woff2', 'fonts/Rajdhani-Medium-sub.woff2', 'fonts/Rajdhani-SemiBold-sub.woff2', 'fonts/Rajdhani-Bold-sub.woff2',
  'img/icon.svg', 'img/icon-192.png', 'img/icon-512.png',
  ...['explosion1', 'explosion2', 'explosion3', 'explosion_far', 'cannon', 'rifle1', 'rifle2', 'rifle3', 'rifle_heavy1', 'rifle_heavy2', 'pistol', 'gunshot', 'horn', 'jet', 'siren'].map((n) => `sfx/${n}.mp3`),
  ...["68f9926019", "483ee69bc4", "282d2b9d61", "25dbbec60b", "cfb3b12198", "0d9a370e23", "e1a5181563", "6870b761e7", "02aa53d5c4", "57d8069486", "3e5351f69d", "ddebb96864", "424214fd7f", "d15e2c44bd", "6535b29ef9", "9aae92ec32", "c0692d4107", "7a5a6ce8e5", "8f56a5182c", "ca4f88e6cd", "2b94ed5cc1", "04347d4090", "67153ba403", "4ab3004a79", "3730aed441", "174e321283", "132c6b9869", "ab1fd0e9a4", "11ba90e011", "73d17bc72d"].map((n) => `voice/${n}.m4a`), // 참모 목소리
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
