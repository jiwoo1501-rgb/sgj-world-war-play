// 참모 한마디: 참모 4명이 사건에 반응하고(즉시) 상황을 보고 조언한다(2초마다 규칙 검사)
// say()는 어디서든 부를 수 있음(작전 카드·과업·진급). 한 번에 한 줄, 대기 2줄, 1분에 4줄까지
import { josa, UPGRADES, upgradeCost } from './game.js';
import { ADVISORS, advisorSvg } from './portraits.js';

const $ = (s) => document.querySelector(s);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
// 글자 채우기: {n} 나라 이름, {n:이가} 조사 붙임, {t} 지방 이름, {x} 그 밖의 값
const JOSA = new Set(['이가', '을를', '은는', '과와', '으로']);
const fill = (s, v = {}) => s.replace(/\{(\w+)(?::([^}]+))?\}/g, (_, k, j) => (v[k] == null ? '' : !j ? String(v[k]) : JOSA.has(j) ? josa(String(v[k]), j) : String(v[k]) + j));

// 대사 표: [누가, 표정(n 보통·h 기쁨·s 심각), 문장]
export const LINES = {
  hello: [['gen', 'n', '사령관님, 40일의 평화가 있습니다. 그 전에 군을 키우십시오.'], ['gen', 'n', '참모총장 도르크입니다. 평화 기간 40일, 병력부터 채우십시오.'], ['gen', 'n', '지휘권을 확인했습니다. 첫 40일은 증강에 쓰십시오.']],
  back: [['gen', 'n', '복귀를 환영합니다, 사령관님. 전선은 그대로입니다.'], ['spy', 'n', '보고. 자리를 비우신 동안 특이 동향 없음.']],
  peaceEnd: [['spy', 's', '보고. 평화 기간 종료. 이제 누구든 움직일 수 있습니다.'], ['spy', 's', '보고. 40일 경과. 국경이 시끄러워질 겁니다.']],
  chance: [['gen', 'n', '지금이 기회입니다. 약한 곳부터 치십시오.'], ['gen', 'n', '병력이 놀고 있습니다. 진격 명령을 내리십시오.'], ['gen', 'h', '우리가 우세합니다. 망설일 이유가 없습니다.']],
  firstCap: [['gen', 'h', '첫 승전입니다. 이 기세를 놓치지 마십시오.'], ['gen', 'h', '깃발을 꽂았습니다. 다음 목표를 지시하십시오.']],
  capital: [['gen', 'h', '{n} 수도 함락. 적의 금고 절반이 우리 것입니다.'], ['fin', 'h', '{n:의} 금고를 접수했습니다! 장부가 두꺼워지네요.'], ['gen', 'h', '심장을 찔렀습니다. {n:은는} 오래 못 버팁니다.']],
  elim: [['gen', 'h', '{n} 멸망. 지도에서 이름 하나가 지워졌습니다.'], ['dip', 'n', '{n:이가} 사라졌습니다. 이웃 나라들이 우리를 보는 눈이 달라질 겁니다.'], ['fin', 'h', '{n:의} 남은 자금까지 모두 거두었습니다.']],
  warOnUs: [['dip', 's', '{n:이가} 선전포고했습니다. 버거우면 휴전도 방법입니다.'], ['dip', 's', '{n:과와}의 전쟁입니다. 국경 병력을 확인하시지요.'], ['gen', 's', '{n:이가} 쳐들어옵니다. 방어선을 채우십시오.']],
  lost: [['gen', 's', '{t} 상실. 병력을 채워 되찾아야 합니다.'], ['gen', 's', '{t:을를} 빼앗겼습니다. 방어가 얇습니다.'], ['spy', 's', '보고. {t} 함락. {n}군의 다음 목표를 추적 중.']],
  brink: [['spy', 's', '보고. 남은 지방 {x}곳. 휴전으로 시간을 버십시오.'], ['dip', 's', '더는 물러설 곳이 없습니다. 휴전을 서두르시지요.']],
  truce: [['dip', 'h', '{n:과와} 휴전했습니다. 120일, 다른 전선에 집중하시지요.'], ['dip', 'h', '합의가 이루어졌습니다. 칼보다 펜이 쌀 때가 있지요.']],
  annex: [['dip', 'h', '{n:이가} 스스로 깃발을 내렸습니다. 피 한 방울 없이요.'], ['dip', 'h', '{n} 편입 완료. 싸우지 않고 이기는 것이 최선입니다.'], ['fin', 'h', '{n:의} 세금이 오늘부터 우리 국고로 들어옵니다!']],
  mission: [['fin', 'h', '보상이 국고에 들어왔습니다. 바로 쓰시죠!'], ['fin', 'h', '목표 달성 보상입니다. 숫자가 예쁘네요.'], ['gen', 'n', '작전 목표 달성. 다음 목표를 확인하십시오.']],
  rankup: [['gen', 'h', '진급을 축하드립니다, {x}님.'], ['gen', 'h', '{x} 진급. 전공이 말해 주는 것입니다.'], ['gen', 'h', '{x} 계급장을 다셨습니다. 어깨가 무거워지셨습니다.']],
  star: [['spy', 'h', '보고. 국가 과업 «{x}» 달성. 본국이 기뻐합니다.'], ['spy', 'h', '보고. «{x}» 완수. 기록에 남겼습니다.']],
  allStars: [['gen', 'h', '국가 과업을 모두 완수했습니다. 이제 세계가 목표입니다.']],
  incoming: [['spy', 's', '보고. {n}군이 {t:으로} 접근 중.'], ['spy', 's', '보고. {t} 방면에 {n}군 접근. 방어를 확인하십시오.'], ['spy', 's', '경보. {n:이가} {t:을를} 노립니다.']],
  capFull: [['fin', 'n', '병력 한도가 찼습니다. 동원령에 투자하시죠.'], ['fin', 'n', '더 뽑을 자리가 없습니다. 동원령으로 한도를 늘리시죠.']],
  rich: [['fin', 'h', '국고가 잠자고 있습니다. 병력이든 연구든 쓰셔야죠!'], ['fin', 'n', '돈은 쌓아 두면 녹습니다. 군사 연구는 어떠십니까?']],
  annexable: [['dip', 'n', '{n:은는} 싸우지 않고도 얻을 수 있습니다. 항복을 권고하시지요.'], ['dip', 'n', '{n:이가} 우리 군세에 떨고 있습니다. 항복 권고가 통할 겁니다.']],
  truceAdvice: [['dip', 's', '{n:과와}는 휴전을 권합니다. 지금은 상대가 강합니다.'], ['dip', 's', '{n:은는} 벅찬 상대입니다. 휴전으로 숨을 돌리시지요.']],
  lowOdds: [['gen', 's', '아직 병력이 부족합니다. 우리 {x} — 키운 뒤 치십시오.'], ['gen', 's', '승산이 낮습니다. 우리 {x}. 생산과 동원령이 먼저입니다.']],
  noNavy: [['spy', 'n', '바다 건너를 노리려면 군함이 필요합니다.'], ['spy', 'n', '보고. 닿는 육로가 없습니다. 군함을 건조하십시오.']],
  noTarget: [['spy', 'n', '지금은 닿을 수 있는 적 지방이 없습니다. 군함이 있으면 바다를 건널 수 있습니다.']],
  practice: [['fin', 'n', '연습 판입니다. 이번 판은 전공·업적 기록에서 뺍니다.']],
  // 메뉴에서 얼굴을 누르면 하는 말
  menu_gen: [['gen', 'n', '참모총장 바렌 도르크. 공격과 방어는 제가 봅니다.'], ['gen', 'n', '전쟁은 준비한 쪽이 이깁니다, 사령관님.']],
  menu_dip: [['dip', 'n', '외교수석 세리 아말입니다. 싸우지 않고 이기는 길을 찾겠습니다.'], ['dip', 'h', '휴전과 항복 권고, 필요할 때 말씀드리겠습니다.']],
  menu_fin: [['fin', 'h', '재무장관 미로 탄입니다! 국고는 제게 맡기세요.'], ['fin', 'n', '수입, 생산, 강화. 숫자는 거짓말을 안 합니다.']],
  menu_spy: [['spy', 'n', '녹스. 정보국. 적이 움직이면 먼저 알려 드립니다.'], ['spy', 'n', '보고할 것이 생기면 나타나겠습니다.']],
};
export const lineCount = () => Object.values(LINES).reduce((a, l) => a + l.length, 0);

// ---------- 말풍선 (한 번에 하나, 대기 2개) ----------
let queue = [], showing = null, hideT = 0, sound = null;
const coolUntil = new Map(); // key → 다시 말해도 되는 시각(ms)
const recent = [];           // 최근 60초 동안 띄운 시각 (1분 4줄 제한)
export const advisorStats = { shown: 0, dropped: 0, log: [] }; // 확인용
export function setAdvisorSound(s) { sound = s; }

// who: gen|dip|fin|spy. opts: mood, act{label, fn}, dur(ms), key·cool(초) 같은 key는 cool초 안 다시 안 뜸, force 제한 무시
export function say(who, text, { mood = 'n', act = null, dur = 5200, key = null, cool = 0, force = false } = {}) {
  const now = performance.now();
  if (key) { if ((coolUntil.get(key) || 0) > now) return false; }
  while (recent.length && now - recent[0] > 60000) recent.shift();
  if (!force && recent.length + queue.length >= 4) { advisorStats.dropped++; return false; }
  if (key && cool) coolUntil.set(key, now + cool * 1000);
  const item = { who: ADVISORS[who] ? who : 'gen', text, mood, act, dur };
  if (force) { queue.length = 0; queue.push(item); if (showing) { clearTimeout(hideT); hide(true); } else next(); return true; }
  queue.push(item);
  if (queue.length > 2) queue.splice(0, queue.length - 2); // 밀린 말은 최근 2개만
  if (!showing) next();
  return true;
}
// 대사 표에서 골라 말하기
export function sayLine(k, vars, opts = {}) {
  const l = LINES[k]; if (!l) return false;
  const [who, mood, text] = pick(opts.who ? (l.filter((x) => x[0] === opts.who).length ? l.filter((x) => x[0] === opts.who) : l) : l);
  return say(who, fill(text, vars), { mood, key: k, ...opts });
}
function hide(fast) {
  const box = $('#advisor'); if (!box) return;
  box.classList.remove('in'); showing = null; document.documentElement.classList.remove('adv-on', 'adv-tight');
  setTimeout(() => { if (!showing) { box.hidden = true; next(); } }, fast ? 120 : 280);
}
function next() {
  const box = $('#advisor'); if (!box || showing) return;
  const b = queue.shift(); if (!b) return;
  showing = b;
  const A = ADVISORS[b.who];
  box.dataset.who = b.who; box.style.setProperty('--role', A.color);
  box.querySelector('.adv-face').innerHTML = advisorSvg(b.who, b.mood, 56); // 직접 만든 SVG 문자열
  box.querySelector('.adv-who').textContent = `${A.role} · ${A.name}`;
  box.querySelector('.adv-line').textContent = b.text;
  const btn = box.querySelector('.adv-act');
  btn.hidden = !b.act; if (b.act) { btn.textContent = b.act.label; btn.onclick = () => { try { b.act.fn(); } finally { clearTimeout(hideT); hide(true); } }; }
  box.querySelector('.adv-x').onclick = () => { clearTimeout(hideT); hide(true); };
  box.hidden = false; document.documentElement.classList.add('adv-on');
  place(box); watchMission();
  requestAnimationFrame(() => requestAnimationFrame(() => box.classList.add('in'))); // 강제 레이아웃 없이 등장 전환
  recent.push(performance.now()); advisorStats.shown++; advisorStats.log.push([Math.round(performance.now()), b.who, b.text]); if (advisorStats.log.length > 60) advisorStats.log.shift();
  if (!sound?.voice?.(b.who, b.text)) sound?.talk?.(b.who); // 녹음된 대사가 있으면 목소리, 없으면 삑삑
  clearTimeout(hideT); hideT = setTimeout(() => hide(false), b.dur + (b.act ? 1800 : 0));
}
// 말풍선과 작전 카드가 서로 가리지 않게 (말풍선 하나에 한 번만 잼)
//  휴대폰 세로: 작전 카드를 숨기지 않고 한 줄 요약으로 줄인 뒤 말풍선을 그 위에 얹음(전엔 말풍선이 뜨면 작전 카드가 사라져 첫 목표가 안 보였음)
//  넓은 화면: 큰 글자에서 펼친 과업 목록이 말풍선에 닿으면 목록만 접음(adv-tight)
function place(box) {
  const root = document.documentElement, ms = $('#mission');
  root.classList.remove('adv-tight'); box.style.removeProperty('--adv-b');
  if (!ms || ms.hidden) return;
  const ui = parseFloat(getComputedStyle(root).getPropertyValue('--ui')) || 1;
  let mr = ms.getBoundingClientRect(); if (!mr.width) return; // 정보 창·전황 보고가 열려 작전 카드가 숨은 상태
  if (matchMedia('(max-width: 760px), (orientation: portrait) and (max-width: 1100px)').matches) {
    box.style.setProperty('--adv-b', ((innerHeight - mr.top) / ui + 6).toFixed(1) + 'px');
    return;
  }
  const ar = box.getBoundingClientRect();
  if (mr.bottom > ar.top - 8 && mr.right > ar.left && mr.left < ar.right) root.classList.add('adv-tight');
}
// 말풍선이 떠 있는 동안 작전 카드 크기가 바뀌면(과업 줄 펼침·새 작전) 다시 맞춤
let msWatch = false;
function watchMission() {
  if (msWatch || !window.ResizeObserver) return; const ms = $('#mission'); if (!ms) return;
  msWatch = true; new ResizeObserver(() => { const box = $('#advisor'); if (showing && box && !box.hidden) place(box); }).observe(ms);
}
export function clearAdvisor() { queue = []; clearTimeout(hideT); if (showing) hide(true); }

// ---------- 게임 연결 ----------
export class Advisor {
  // api: flyTo({x,z}), select(지방 번호), showTarget() 목표 보기
  constructor({ game, me, ui, api, resumed = false }) {
    Object.assign(this, { game, me, ui, api });
    this.tick = 0; this.lastLaunch = game.t; this.peaceSaid = resumed || game.t >= game.peace; this.firstCap = game.stats.captured > 0;
    const g = game, id = me.id;
    g.on('launch', (e) => {
      if (e.owner === id) { this.lastLaunch = g.t; return; }
      if (e.defender !== id || e.kind === 'missile') return;
      const A = g.nations.get(e.owner), T = g.territories[e.target];
      sayLine('incoming', { n: A.name, t: T.name }, { cool: 25, act: { label: '보기', fn: () => { api.flyTo({ x: T.cx, z: T.cy }); api.select(T.idx); } } });
    });
    g.on('capture', ({ t, from, to }) => {
      if (to.id === id) {
        if (!this.firstCap) { this.firstCap = true; sayLine('firstCap'); }
      } else if (from.id === id) {
        const left = g.owned(id).length;
        if (left > 0 && left <= 3) sayLine('brink', { x: left }, { cool: 120 });
        else sayLine('lost', { t: t.name, n: to.name }, { cool: 60 });
      }
    });
    // 수도 함락·멸망은 우리가 한 것만 (전적 숫자가 올랐는지로 판별)
    let caps = g.stats.capitals, elims = g.stats.eliminated, annexSaid = false;
    g.on('capital', (D) => { if (g.stats.capitals > caps) { caps = g.stats.capitals; sayLine('capital', { n: D.name }, { cool: 20 }); } });
    g.on('annex', ({ from, to }) => { if (to.id === id) { annexSaid = true; sayLine('annex', { n: from.name }, { cool: 8 }); } });
    g.on('eliminated', (D) => { if (g.stats.eliminated > elims) { elims = g.stats.eliminated; caps = g.stats.capitals; if (annexSaid) { annexSaid = false; return; } sayLine('elim', { n: D.name }, { cool: 20 }); } });
    g.on('war', (w) => { if (w.b !== id) return; const A = g.nations.get(w.a); const c = g.territories[A.capital]; sayLine('warOnUs', { n: A.name }, { cool: 30, act: { label: '보기', fn: () => { api.flyTo({ x: c.cx, z: c.cy }); api.select(c.idx); } } }); });
    g.on('truce', ({ me: m, D }) => { if (m.id === id) sayLine('truce', { n: D.name }, { cool: 8 }); });
    setTimeout(() => sayLine(resumed ? 'back' : 'hello', {}, { dur: 6000, who: resumed ? undefined : 'gen' }), 900);
  }

  // 0.25초 틱에서 불림 → 8번에 한 번(2초) 규칙 검사, 한 번에 하나만 말함
  update() {
    if ((this.tick = (this.tick + 1) & 7) !== 5) return;
    const g = this.game, me = this.me;
    if (g.over || !me.alive || g.opts.autoPlayer) return;
    if (!this.peaceSaid && g.t >= g.peace) { this.peaceSaid = true; this.lastLaunch = g.t; sayLine('peaceEnd'); return; }
    const cap = g.cap(me), pow = g.armyPow(me), income = g.income(me);
    // ① 한도가 찼고 동원령을 살 수 있음
    if (pow / Math.max(1, cap) > 0.97 && me.upg.cap < UPGRADES.cap.max && me.gold >= upgradeCost(me, 'cap')) {
      if (sayLine('capFull', {}, { cool: 150, act: { label: '강화 칸 보기', fn: () => this.flashUpg('cap') } })) return;
    }
    // ② 자금이 수입 60일치 넘게 쌓임
    if (me.gold > Math.max(300, income * 60)) { if (sayLine('rich', {}, { cool: 180 })) return; }
    if (g.t < g.peace) return;
    // ③ 항복 권고가 통하는 이웃 ④ 벅찬 상대와 전쟁 중이면 휴전
    // 편입 권고는 가까운 나라부터: 과업 대상(예: 한반도 통일의 북한) → 국경을 맞댄 나라 → 전쟁 중인 나라 → 수도가 가까운 나라
    //  (전엔 나라 표에서 처음 걸리는 나라를 골라 대한민국에서 북한 대신 먼 나라를 권했음)
    let annexT = null, annexS = Infinity, truceT = null;
    const myMil = g.milPow(me), myGdp = g.own(me.id).gdp, border = this.borderIds(), home = g.territories[me.capital];
    const unifyOpen = (g.goals?.list || []).some((p, i) => p?.k === 'unify' && !g.goals.done?.[i]);
    for (const n of g.nations.values()) {
      if (!n.alive || n.id === me.id) continue;
      if (!truceT && g.atWar(me.id, n.id) && g.milPow(n) > myMil * 1.5 && g.truceInfo(me.id, n.id).ok) truceT = n;
      if (g.own(n.id).gdp > myGdp * 0.5) continue;
      const c = g.territories[n.capital], dist = c && home ? Math.hypot(c.cx - home.cx, c.cy - home.cy) : 9999;
      const score = (unifyOpen && n.id === 'KP' ? 0 : border.has(n.id) ? 1e4 : g.atWar(me.id, n.id) ? 2e4 : 3e4) + dist;
      if (score >= annexS || !g.annexInfo(me.id, n.id).ok) continue;
      annexT = n; annexS = score;
    }
    const goTo = (n) => () => { const c = g.territories[n.capital]; this.api.flyTo({ x: c.cx, z: c.cy }); this.api.select(c.idx); };
    if (truceT && sayLine('truceAdvice', { n: truceT.name }, { key: 'truce:' + truceT.id, cool: 200, act: { label: '보기', fn: goTo(truceT) } })) return;
    if (annexT && sayLine('annexable', { n: annexT.name }, { key: 'annex:' + annexT.id, cool: 240, act: { label: '보기', fn: goTo(annexT) } })) return;
    // ⑤ 60일 동안 출정이 없고 가장 약한 이웃보다 우세 ⑦ 군함이 없고 닿는 육로가 없음
    if (g.t - this.lastLaunch > 60 && !g.expeditions.some((e) => e.owner === me.id)) {
      const my = g.power(me.units, (u) => u.cls === 'ground') * 0.8 * me.tech * me.bal.atk;
      let weakest = Infinity, border = false;
      const seen = new Set();
      for (const m of g.owned(me.id)) for (const j of m.land) {
        if (seen.has(j)) continue; seen.add(j);
        const t = g.territories[j]; if (t.owner === me.id) continue;
        border = true;
        if (g.truceLeft(me.id, t.owner) > 0) continue;
        const d = g.defensePower(g.nations.get(t.owner), t); if (d < weakest) weakest = d;
      }
      if (border && my >= weakest * 1.3) { if (sayLine('chance', {}, { cool: 120, act: { label: '목표 보기', fn: () => this.api.showTarget() } })) { this.lastLaunch = g.t; return; } }
      if (!border && me.coastal && me.units.ship < 1) { if (sayLine('noNavy', {}, { cool: 240 })) return; }
    }
  }

  // 우리 땅과 육지 국경을 맞댄 나라들
  borderIds() {
    const g = this.game, id = this.me.id, out = new Set();
    for (const m of g.owned(id)) for (const j of m.land) { const o = g.territories[j].owner; if (o && o !== id) out.add(o); }
    return out;
  }

  // 강화 칸을 비춤 (휴대폰은 가로로 밀려 있을 수 있어 보이게 옮김)
  flashUpg(k) {
    const row = document.querySelector(`.upg-row[data-up="${k}"]`); if (!row) return;
    row.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    row.classList.remove('hint'); requestAnimationFrame(() => requestAnimationFrame(() => row.classList.add('hint')));
    setTimeout(() => row.classList.remove('hint'), 2600);
  }
}
