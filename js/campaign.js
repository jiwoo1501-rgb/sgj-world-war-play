// 작전 목표(미션) 사슬과 보상, 화면 가운데 사건 배너
// 한 번에 목표 하나를 보여 주고, 달성하면 배너·효과음·보상(자금·병력 한도)을 준다
import { advisorSvg } from './portraits.js';
import { sayLine } from './advisor.js';
const $ = (s) => document.querySelector(s);
const fmt = (v) => v >= 1e4 ? (v / 1e3).toFixed(0) + 'k' : v >= 1000 ? (v / 1e3).toFixed(1) + 'k' : Math.round(v).toString();

// p: (game, me) → [현재, 목표], r: 보상 { gold, cap(병력 한도 비율) }, hint: '목표 보기' 버튼이 찾을 대상, by: 이 목표를 낸 참모
export const MISSIONS = [
  { id: 'army', by: 'fin', t: '군대 증강', d: '아래 생산 칸의 + 버튼으로 병력을 20 이상 만드세요', p: (g) => [g.stats.built, 20], r: { gold: 150 } },
  { id: 'first', by: 'gen', t: '첫 점령', d: '이웃 나라 땅을 눌러 «지상 진격»이나 «상륙 작전»으로 지방 1곳을 점령하세요', p: (g) => [g.stats.captured, 1], r: { gold: 400, cap: 0.05 }, hint: 'weak' },
  { id: 'upg', by: 'fin', t: '국가 강화', d: '생산 칸 오른쪽 «동원령»이나 «군사 연구»를 한 번 진행하세요', p: (g) => [g.stats.upgrades, 1], r: { gold: 300 } },
  { id: 'five', by: 'gen', t: '교두보 확보', d: '지방 5곳을 점령하세요', p: (g) => [g.stats.captured, 5], r: { gold: 700, cap: 0.05 }, hint: 'weak' },
  { id: 'capital', by: 'gen', t: '수도 함락', d: '적국의 수도 지방을 점령하세요. 수도를 잃은 나라는 자금 절반을 빼앗깁니다', p: (g) => [g.stats.capitals, 1], r: { gold: 1200, cap: 0.08 }, hint: 'capital' },
  { id: 'twenty', by: 'gen', t: '지역 강국', d: '지방 20곳을 점령하세요', p: (g) => [g.stats.captured, 20], r: { gold: 1500, cap: 0.08 }, hint: 'weak' },
  { id: 'elim', by: 'dip', t: '첫 멸망', d: '한 나라의 지방을 모두 점령하거나, 군사력이 3배 넘는 약한 이웃에 «항복 권고»로 평화 편입하세요', p: (g) => [g.stats.eliminated, 1], r: { gold: 2500, cap: 0.1 }, hint: 'weakNation' },
  { id: 'fifty', by: 'gen', t: '대국의 길', d: '지방 50곳을 점령하세요', p: (g) => [g.stats.captured, 50], r: { gold: 4000, cap: 0.1 }, hint: 'weak' },
  { id: 's3', by: 'fin', t: '세계 장악 3%', d: '경제가 큰 지방(수도권·대도시)을 노리면 장악률이 빨리 오릅니다', p: (g, me) => [g.gdpShare(me.id) * 100, 3], r: { gold: 3000, cap: 0.1 }, pct: true, hint: 'rich' },
  { id: 's6', by: 'dip', t: '세계 장악 6%', d: '강대국과는 «휴전 제안»으로 숨을 돌리고, 그동안 약한 나라를 편입해 몸집을 키우세요', p: (g, me) => [g.gdpShare(me.id) * 100, 6], r: { gold: 6000, cap: 0.12 }, pct: true, hint: 'rich' },
  { id: 'elim3', by: 'dip', t: '패권 확립', d: '나라 3개를 멸망시키거나 평화 편입하세요', p: (g) => [g.stats.eliminated, 3], r: { gold: 8000, cap: 0.12 }, hint: 'weakNation' },
  { id: 's12', by: 'fin', t: '세계 장악 12%', d: '세계 10대 경제권을 무너뜨리면 판도가 바뀝니다', p: (g, me) => [g.gdpShare(me.id) * 100, 12], r: { gold: 12000, cap: 0.15 }, pct: true, hint: 'rich' },
  { id: 's25', by: 'spy', t: '세계 장악 25%', d: '초강대국의 반열에 오릅니다', p: (g, me) => [g.gdpShare(me.id) * 100, 25], r: { gold: 20000, cap: 0.15 }, pct: true, hint: 'rich' },
  { id: 's40', by: 'spy', t: '세계 장악 40%', d: '이제 세계가 우리를 두려워합니다', p: (g, me) => [g.gdpShare(me.id) * 100, 40], r: { gold: 30000, cap: 0.2 }, pct: true, hint: 'rich' },
  { id: 'win', by: 'gen', t: '세계 정복', d: '세계 GDP 60%를 장악하면 승리합니다', p: (g, me) => [g.gdpShare(me.id) * 100, 60], r: {}, pct: true, hint: 'rich' },
];

export class Campaign {
  constructor({ game, me, ui, sound, api, meta }) {
    Object.assign(this, { game, me, ui, sound, api, meta });
    // 이어하기: 저장된 진행 상태, 새 게임: 처음부터 이미 이룬 목표(큰 나라의 장악률 등)는 보상 없이 넘김
    if (!game.missions) {
      game.missions = { i: 0 };
      while (this.cur && this.done(this.cur)) game.missions.i++;
    }
    this.el = $('#mission');
    this.el.hidden = false;
    this.el.querySelector('.ms-go').onclick = () => this.showTarget();
    this.el.querySelector('.ms-head').onclick = () => this.el.classList.toggle('min');
    this.render(true);
  }
  get cur() { return MISSIONS[this.game.missions.i]; }
  done(m) { const [a, b] = m.p(this.game, this.me); return a >= b; }

  update() {
    const m = this.cur; if (!m) return;
    if (this.done(m) && m.id !== 'win') {
      this.game.missions.i++;
      const r = m.r, parts = [];
      if (r.gold) { this.me.gold += r.gold; parts.push(`자금 +${fmt(r.gold)}`); }
      if (r.cap) { this.me.capBonus += r.cap; this.game.recalcCap(this.me); parts.push(`병력 한도 +${Math.round(r.cap * 100)}%`); }
      const xp = this.meta?.addXp(20) || 0; if (xp) parts.push(`전공 +${xp}`);
      this.banner({ kind: 'mission', kicker: '작전 목표 달성', title: m.t, sub: '보상 · ' + parts.join(' · '), coins: r.gold ? 6 : 0 });
      this.sound?.victory?.();
      sayLine('mission', {}, { cool: 45 });
      this.ui.log({ msg: `🎖️ 작전 목표 달성: ${m.t} (${parts.join(', ')})`, kind: 'good', day: this.game.day });
      this.el.classList.remove('min');
      this.el.classList.remove('flash'); requestAnimationFrame(() => requestAnimationFrame(() => this.el.classList.add('flash'))); // 강제 레이아웃 없이 다시 반짝임
      this.render(true);
      return;
    }
    this.render();
  }

  render(full) {
    const m = this.cur, el = this.el;
    if (!m) { el.hidden = true; return; }
    const [a, b] = m.p(this.game, this.me);
    const pct = Math.max(0, Math.min(1, a / b));
    if (full) {
      el.querySelector('.ms-n').textContent = `작전 ${this.game.missions.i + 1} / ${MISSIONS.length}`;
      el.querySelector('.ms-by').innerHTML = advisorSvg(m.by || 'gen', 'n', 24); // 이 목표를 낸 참모 얼굴 (직접 만든 SVG)
      el.querySelector('.ms-t').textContent = m.t;
      el.querySelector('.ms-d').textContent = m.d;
      const r = m.r, parts = [];
      if (r.gold) parts.push(`<i class="coin"></i>${fmt(r.gold)}`);
      if (r.cap) parts.push(`한도 +${Math.round(r.cap * 100)}%`);
      el.querySelector('.ms-r').innerHTML = parts.length ? '보상 ' + parts.join(' · ') : ''; // 숫자·고정 문구만 들어감
      el.querySelector('.ms-go').hidden = !m.hint;
    }
    el.querySelector('.ms-bar i').style.width = (pct * 100).toFixed(1) + '%';
    el.querySelector('.ms-v').textContent = m.pct ? `${a.toFixed(1)}% / ${b}%` : `${Math.min(Math.floor(a), b)} / ${b}`;
  }

  // 지금 목표에 맞는 공격 대상을 찾아 카메라를 옮기고 선택
  showTarget() {
    const g = this.game, me = this.me, kind = this.cur?.hint;
    if (!kind) return;
    let best = null;
    for (const m of g.owned(me.id)) for (const j of [...m.land, ...m.sea]) {
      const t = g.territories[j]; if (t.owner === me.id) continue;
      const o = g.options(me.id, j); if (!o.land && !o.sea) continue;
      const D = g.nations.get(t.owner);
      const def = g.defensePower(D, t);
      let score = -def;
      if (kind === 'capital') score = (t.idx === D.capital ? 1e6 : 0) - def;
      if (kind === 'rich') score = t.gdp / (def + 5);
      if (kind === 'weakNation') score = -g.armyPow(D) * D.tech - g.owned(D.id).length * 20;
      if (!best || score > best.score) best = { j, score };
    }
    if (!best) { this.ui.toast('지금은 닿을 수 있는 적 지방이 없습니다. 군함을 만들면 바다 건너도 공격할 수 있습니다'); sayLine('noTarget', {}, { force: true }); return; }
    const t = g.territories[best.j];
    this.api.flyTo({ x: t.cx, z: t.cy });
    this.api.select(best.j);
    // 승산이 낮으면 무작정 보내지 말라고 알려 줌 (지상 공격 기준, 투입 80%)
    const my = g.power(me.units, (u) => u.cls === 'ground') * 0.8 * me.tech * me.bal.atk;
    const def = g.defensePower(g.nations.get(t.owner), t);
    if (my < def * 1.1) sayLine('lowOdds', { x: `지상 전력 ${Math.round(my)} : 방어 ${Math.round(def)}` }, { force: true, dur: 5600 }); // 10회차: 배너 대신 참모총장이 말함
  }

  // 화면 위쪽 가운데 큰 알림. 같은 종류가 연달아 오면 하나로 합침
  banner(b) { showBanner(b); }
}

let queue = [], showing = null, hideT = 0;
// face: 배너 왼쪽에 넣을 44px SVG 문자열(상대 지도자 메달·참모), coins: 도착 뒤 국고 칸으로 날릴 금화 수
export function showBanner({ kind = '', kicker = '', title = '', sub = '', merge = null, dur = 2600, face = '', coins = 0 }) {
  const box = $('#banner');
  if (!box) return;
  if (merge && showing && showing.merge === merge) {
    showing.count = (showing.count || 1) + 1;
    box.querySelector('.bn-t').textContent = merge === 'cap' ? `지방 ${showing.count}곳 점령` : merge === 'lost' ? `지방 ${showing.count}곳 상실` : title;
    box.querySelector('.bn-s').textContent = sub;
    clearTimeout(hideT); hideT = setTimeout(next, dur);
    return;
  }
  queue.push({ kind, kicker, title, sub, merge, dur, face, coins });
  if (queue.length > 3) { // 밀린 알림은 최근 것만 — 밀려난 보상 금화는 연출 없이 숫자만 튐
    for (const b of queue.splice(0, queue.length - 3)) if (b.coins) popGold();
  }
  if (!showing) next();
}
function next() {
  const box = $('#banner');
  if (showing) { box.classList.remove('in'); showing = null; setTimeout(next, 260); return; }
  const b = queue.shift(); if (!b) return;
  showing = b;
  box.className = 'banner ' + b.kind + (b.face ? ' has-face' : '');
  box.querySelector('.bn-face').innerHTML = b.face || ''; // 직접 만든 SVG 문자열만 들어옴
  box.querySelector('.bn-k').textContent = b.kicker;
  box.querySelector('.bn-t').textContent = b.title;
  box.querySelector('.bn-s').textContent = b.sub;
  box.hidden = false; void box.offsetWidth; box.classList.add('in');
  if (b.coins) setTimeout(() => flyCoins(box, b.coins), 420);
  hideT = setTimeout(next, b.dur);
}

// ---------- 보상 손맛: 금화가 국고 칸으로 날아감 ----------
const calm = () => document.documentElement.classList.contains('calm') || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
function popGold() { const g = $('#gold'); if (!g) return; g.classList.remove('pop'); requestAnimationFrame(() => requestAnimationFrame(() => g.classList.add('pop'))); }
let coinSound = null;
export function setCoinSound(fn) { coinSound = fn; }
// fromEl 위치에서 #gold로 금화 n개(60ms 간격·600ms). «움직임 줄이기»에서는 숫자만 튐
export function flyCoins(fromEl, n = 6) {
  const gold = $('#gold'); if (!gold || !fromEl) return;
  if (calm() || $('#hud')?.hidden) { popGold(); return; }
  const a = fromEl.getBoundingClientRect(), b = gold.getBoundingClientRect(); // 보상 때 한 번만 잼(매 프레임 아님)
  if (!a.width || !b.width) { popGold(); return; }
  const x0 = a.left + a.width / 2, y0 = a.top + a.height * 0.7, x1 = b.left + b.width / 2, y1 = b.top + b.height / 2;
  n = Math.max(1, Math.min(8, n));
  for (let i = 0; i < n; i++) {
    const c = document.createElement('i'); c.className = 'coin fly-coin';
    const sx = x0 + (Math.random() - 0.5) * Math.min(160, a.width * 0.5), sy = y0 + (Math.random() - 0.5) * 16;
    c.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) scale(1.25)`;
    document.body.appendChild(c);
    setTimeout(() => { c.style.transform = `translate(${x1.toFixed(1)}px, ${y1.toFixed(1)}px) scale(0.7)`; c.style.opacity = '0.85'; }, 30 + i * 60);
    setTimeout(() => { c.remove(); if (i === 0 || i === n - 1) popGold(); if (i === 0) coinSound?.(); }, 660 + i * 60);
  }
}
