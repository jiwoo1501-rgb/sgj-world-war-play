// 첫 게임 안내(튜토리얼): 화면 요소를 하나씩 비추며 설명. 건너뛰기 가능, 도움말에서 다시 보기
import { ADVISORS, advisorSvg } from './portraits.js';
const KEY = 'sgj-tutorial-v2';
// who: 그 단계를 설명하는 참모 (얼굴이 안내 상자 왼쪽에 나옴)
const STEPS = [
  { who: 'gen', sel: '.conquest', title: '목표: 세계 장악 60%', text: '세계 경제(GDP)의 60%를 차지하면 승리입니다. 막대 옆 «세계 N위»가 우리 경제 순위입니다. 처음 40일은 평화 기간이니 그동안 군을 키우십시오.' },
  { who: 'spy', sel: '#mission', title: '작전 목표와 국가 과업', text: '보고. 처음엔 이 카드만 따라가면 됩니다. «목표 보기»가 공격하기 좋은 곳을 비춥니다. 카드 아래 ★ 줄은 이 나라만의 과업 3개입니다. 달성하면 자금과 전공을 받습니다.' },
  { who: 'fin', sel: '#build', title: '군수 생산 · 국가 강화', text: '국고(금화)로 병력을 만듭니다! 병력 한도가 차면 오른쪽 «동원령»(한도↑)과 «군사 연구»(공격·방어↑)에 투자하세요. 돈은 쌓아 두면 녹습니다.' },
  { who: 'gen', sel: '.speed', title: '공격과 시간', text: '적 땅을 누르면 «작전 명령» 창이 열립니다. 점령은 지상군만 할 수 있습니다. 여기서 일시정지와 1×·2×·4× 속도를 고르고, ❔에서 조작법을 다시 볼 수 있습니다.' },
];

export const tutorialDone = () => { try { return !!localStorage.getItem(KEY); } catch { return true; } };
const markDone = () => { try { localStorage.setItem(KEY, '1'); } catch {} };

export function runTutorial({ pause } = {}) {
  if (document.getElementById('tut')) return;
  pause?.(true);
  const el = document.createElement('div');
  el.id = 'tut';
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'tut-title');
  el.innerHTML = `<div class="tut-hole"></div><div class="tut-box"><span class="tut-face"></span><small class="tut-n"></small><h3 id="tut-title"></h3><p></p>
    <div class="tut-btns"><button class="ghost tut-skip">건너뛰기</button><button class="tut-prev ghost">이전</button><button class="primary tut-next">다음</button></div></div>`;
  document.body.appendChild(el);
  const hole = el.querySelector('.tut-hole'), box = el.querySelector('.tut-box');
  let i = 0;
  const show = () => {
    const s = STEPS[i];
    const A = ADVISORS[s.who] || ADVISORS.gen;
    el.querySelector('.tut-n').textContent = `안내 ${i + 1} / ${STEPS.length} · ${A.role} ${A.name}`;
    el.querySelector('.tut-face').innerHTML = advisorSvg(s.who || 'gen', 'n', 56); // 직접 만든 SVG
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
