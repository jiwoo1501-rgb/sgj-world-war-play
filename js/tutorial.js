// 첫 게임 안내(튜토리얼): 화면 요소를 하나씩 비추며 설명. 건너뛰기 가능, 도움말에서 다시 보기
const KEY = 'sgj-tutorial-v1';
const STEPS = [
  { sel: '.conquest', title: '목표: 세계 장악 60%', text: '세계 경제(GDP)의 60%를 차지하면 승리합니다. 이 막대가 지금 우리 몫입니다. 처음 40일은 평화 기간이니 그동안 군대를 키우세요.' },
  { sel: '#build', title: '군수 생산', text: '국고(💰)로 보병·전차·전투기·군함·미사일을 만듭니다. 영토가 늘면 수입과 병력 한도도 함께 늘어납니다.' },
  { sel: null, title: '공격하기', text: '지도에서 다른 나라 땅을 누르면 정보 창이 열립니다. «작전 명령»에서 지상 진격·상륙 작전·공습·미사일 가운데 하나를 고르세요. 점령은 지상군만 할 수 있습니다.' },
  { sel: '.speed', title: '시간 조절', text: '일시정지와 1×·2×·4× 속도를 고릅니다. 키보드: Space 일시정지, 1·2·3 속도.' },
  { sel: '#log', title: '전황 보고', text: '세계 곳곳의 전투 소식이 올라옵니다. 소식을 누르면 그 장소로 이동합니다.' },
  { sel: '.tools', title: '도구', text: '🤖 자동 운영 · 🎥 전투 관전 · 🔊 소리 · 🏠 우리 수도 · ⚖️ 밸런스 · ❔ 도움말 · ☰ 메뉴(저장·설정). 30초마다 자동 저장됩니다.' },
];

export const tutorialDone = () => { try { return !!localStorage.getItem(KEY); } catch { return true; } };
const markDone = () => { try { localStorage.setItem(KEY, '1'); } catch {} };

export function runTutorial({ pause } = {}) {
  if (document.getElementById('tut')) return;
  pause?.(true);
  const el = document.createElement('div');
  el.id = 'tut';
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'tut-title');
  el.innerHTML = `<div class="tut-hole"></div><div class="tut-box"><small class="tut-n"></small><h3 id="tut-title"></h3><p></p>
    <div class="tut-btns"><button class="ghost tut-skip">건너뛰기</button><button class="tut-prev ghost">이전</button><button class="primary tut-next">다음</button></div></div>`;
  document.body.appendChild(el);
  const hole = el.querySelector('.tut-hole'), box = el.querySelector('.tut-box');
  let i = 0;
  const show = () => {
    const s = STEPS[i];
    el.querySelector('.tut-n').textContent = `안내 ${i + 1} / ${STEPS.length}`;
    el.querySelector('h3').textContent = s.title;
    el.querySelector('p').textContent = s.text;
    el.querySelector('.tut-prev').hidden = i === 0;
    el.querySelector('.tut-next').textContent = i === STEPS.length - 1 ? '시작하기' : '다음';
    const t = s.sel && document.querySelector(s.sel);
    const r = t && t.offsetParent !== null ? t.getBoundingClientRect() : null;
    const W = innerWidth, H = innerHeight;
    if (r && r.width) {
      const p = 6;
      Object.assign(hole.style, { display: 'block', left: r.left - p + 'px', top: r.top - p + 'px', width: r.width + p * 2 + 'px', height: r.height + p * 2 + 'px' });
      const bw = Math.min(360, W - 32);
      box.style.width = bw + 'px';
      const below = r.bottom + 14, bh = box.offsetHeight || 180;
      const top = below + bh < H - 8 ? below : Math.max(8, r.top - 14 - bh);
      box.style.left = Math.max(16, Math.min(W - bw - 16, r.left + r.width / 2 - bw / 2)) + 'px';
      box.style.top = top + 'px';
    } else {
      hole.style.display = 'none';
      const bw = Math.min(400, W - 32);
      Object.assign(box.style, { width: bw + 'px', left: (W - bw) / 2 + 'px', top: Math.max(16, H / 2 - 110) + 'px' });
    }
    el.querySelector('.tut-next').focus();
  };
  const close = () => { markDone(); el.remove(); removeEventListener('resize', show); removeEventListener('keydown', key, true); pause?.(false); };
  const key = (e) => {
    if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); close(); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); next(); }
    else if (e.key === 'ArrowLeft' && i > 0) { e.preventDefault(); i--; show(); }
    else if (e.key === ' ' ) e.stopPropagation(); // 안내 중에는 Space가 게임 일시정지를 바꾸지 않게
  };
  const next = () => { if (i < STEPS.length - 1) { i++; show(); } else close(); };
  el.querySelector('.tut-next').onclick = next;
  el.querySelector('.tut-prev').onclick = () => { if (i > 0) { i--; show(); } };
  el.querySelector('.tut-skip').onclick = close;
  addEventListener('resize', show);
  addEventListener('keydown', key, true);
  requestAnimationFrame(show);
}
