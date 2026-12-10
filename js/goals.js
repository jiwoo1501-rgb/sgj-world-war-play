// 국가 과업 ★3: 나라마다 다른 «닿는 승리» 3개. 틀 8종(+대한민국 전용 1종)을 시작 경제 순위로 골라 배정
// 문구는 게임 없이 순위만으로 나옴(나라 고르기 브리핑에서도 같은 함수를 씀). 판정·진행은 게임 상태로
import { econRank } from './meta.js';

const pct = (v) => (v * 100).toFixed(1) + '%';

// t 이름, d 설명, ok(g, me, s, p) 달성 여부, v(g, me, s, p) 진행 글자, r(…) 0~1 진행률
export const TEMPLATES = {
  unify: {
    t: () => '한반도 통일', d: () => '북한의 원래 지방을 모두 차지하세요 (항복 권고로 평화 편입해도 됩니다)',
    cnt: (g, me) => { let a = 0, b = 0; for (const t of g.territories) if (t.home === 'KP') { b++; if (t.owner === me.id) a++; } return [a, b || 1]; },
    ok(g, me) { const [a, b] = this.cnt(g, me); return a >= b; }, v(g, me) { const [a, b] = this.cnt(g, me); return `${a} / ${b}곳`; }, r(g, me) { const [a, b] = this.cnt(g, me); return a / b; },
  },
  neighbor: {
    t: (p) => (p.n > 1 ? `나라 ${p.n}개 병합` : '첫 병합'), d: (p) => `나라 ${p.n > 1 ? p.n + '개를' : '하나를'} 멸망시키거나 항복 권고로 평화 편입하세요`,
    cur: (g, s) => g.stats.eliminated - (s.elim || 0),
    ok(g, me, s, p) { return this.cur(g, s) >= p.n; }, v(g, me, s, p) { return `${Math.min(this.cur(g, s), p.n)} / ${p.n}`; }, r(g, me, s, p) { return this.cur(g, s) / p.n; },
  },
  capitals: {
    t: (p) => `수도 ${p.n}곳 함락`, d: (p) => `적국의 수도 지방을 ${p.n}곳 점령하세요`,
    cur: (g, s) => g.stats.capitals - (s.capitals || 0),
    ok(g, me, s, p) { return this.cur(g, s) >= p.n; }, v(g, me, s, p) { return `${Math.min(this.cur(g, s), p.n)} / ${p.n}`; }, r(g, me, s, p) { return this.cur(g, s) / p.n; },
  },
  double: {
    t: () => '영토 2배', d: () => '보유 지방을 시작의 2배로 늘리세요 (작은 나라는 +8곳)',
    need: (s) => (s.prov < 5 ? s.prov + 8 : s.prov * 2),
    ok(g, me, s) { return g.owned(me.id).length >= this.need(s); }, v(g, me, s) { return `${g.owned(me.id).length} / ${this.need(s)}곳`; }, r(g, me, s) { return (g.owned(me.id).length - s.prov) / Math.max(1, this.need(s) - s.prov); },
  },
  rankup: {
    t: (p) => `세계 ${p.n}위`, d: (p) => `경제 순위를 세계 ${p.n}위까지 올리세요`,
    ok: (g, me, s, p) => econRank(g, me.id) <= p.n, v: (g, me, s, p) => `지금 ${econRank(g, me.id)}위`, r: (g, me, s, p) => { const c = econRank(g, me.id); return (s.rank - c) / Math.max(1, s.rank - p.n); },
  },
  share: {
    t: (p) => `장악률 +${p.n}%p`, d: (p) => `세계 장악률을 시작보다 ${p.n}%p 올리세요`,
    ok: (g, me, s, p) => g.gdpShare(me.id) >= s.share + p.n / 100, v: (g, me, s, p) => `${pct(g.gdpShare(me.id))} / ${pct(s.share + p.n / 100)}`, r: (g, me, s, p) => (g.gdpShare(me.id) - s.share) / (p.n / 100),
  },
  sea: {
    t: () => '바다 건너', d: () => '상륙 작전으로 지방 1곳을 점령하세요 (군함이 필요합니다)',
    cur: (g, s) => (g.stats.seaCaps || 0) - (s.seaCaps || 0),
    ok(g, me, s) { return this.cur(g, s) >= 1; }, v(g, me, s) { return `${Math.min(1, this.cur(g, s))} / 1`; }, r(g, me, s) { return this.cur(g, s); },
  },
  defend: {
    t: () => '철벽 300일', d: () => '300일 동안 지방을 하나도 잃지 마세요',
    ok: (g, me, s) => g.day - (s.day || 0) >= 300 && g.stats.lost === (s.lost || 0),
    v: (g, me, s) => (g.stats.lost > (s.lost || 0) ? '영토를 잃어 실패' : `${Math.min(300, Math.floor(g.day - (s.day || 0)))} / 300일`), r: (g, me, s) => (g.stats.lost > (s.lost || 0) ? 0 : (g.day - (s.day || 0)) / 300),
    failed: (g, me, s) => g.stats.lost > (s.lost || 0),
  },
  peace: {
    t: () => '외교의 승리', d: () => '휴전 합의 1회와 평화 편입 1회를 이루세요',
    cur: (g, s) => Math.min(1, (g.stats.annexed || 0) - (s.annexed || 0)) + Math.min(1, (g.stats.truces || 0) - (s.truces || 0)),
    ok(g, me, s) { return this.cur(g, s) >= 2; }, v(g, me, s) { return `${this.cur(g, s)} / 2`; }, r(g, me, s) { return this.cur(g, s) / 2; },
  },
};

// 과업 배정. ctx = { id, rank(시작 경제 순위), coastal }
export function pickGoals({ id, rank, coastal }) {
  if (id === 'KR') return [{ k: 'unify' }, { k: 'capitals', n: 2 }, { k: 'rankup', n: 8 }];
  if (rank === 1) return [{ k: 'capitals', n: 3 }, { k: 'share', n: 10 }, { k: 'neighbor', n: 5 }];
  if (rank <= 5) return [{ k: 'capitals', n: 3 }, { k: 'share', n: 10 }, { k: 'rankup', n: 1 }];
  if (rank <= 30) return [{ k: 'neighbor', n: 1 }, { k: 'double' }, { k: 'rankup', n: Math.max(3, rank - 5) }];
  return [{ k: 'defend' }, coastal ? { k: 'sea' } : { k: 'neighbor', n: 1 }, { k: 'double' }];
}
export const goalTitle = (p) => TEMPLATES[p.k].t(p);
export const goalDesc = (p) => TEMPLATES[p.k].d(p);
// 체감 난이도 점 1~5 (경제 순위가 낮을수록 어려움)
export const feelOf = (rank) => (rank <= 5 ? 1 : rank <= 15 ? 2 : rank <= 40 ? 3 : rank <= 100 ? 4 : 5);
// ★ 보상 자금: 시작 수입에 비례(작은 나라 300·800·1,500 바닥) — 숫자는 추정
export function starGold(i, income = 20) { const k = [45, 110, 200][i] ?? 200, min = [300, 800, 1500][i] ?? 1500; return Math.max(min, Math.round(income * k / 50) * 50); }

// 나라 고르기 브리핑용: 게임을 만들지 않고 세계 데이터만으로 (임시 Game 생성은 무거움)
export function briefOf(world, nationList, id) {
  const i = nationList.findIndex((n) => n.id === id);
  const c = world.countries.find((x) => x.a2 === id && !x.sov);
  const rank = i < 0 ? nationList.length : i + 1;
  const coastal = !!c && (c.coastal || c.provs.some((p) => world.provinces[p].coastal));
  const s = world.stats[id];
  const gdp = nationList[i]?.gdp ?? 0, mil = s ? s[2] : 3 + Math.sqrt(c?.area || 0) / 90;
  const income = 1 + gdp * 0.012; // 속령 뺀 근사값(게임 안 실제 수입과 조금 다를 수 있음)
  return { id, rank, coastal, prov: c ? c.provs.length : 0, gdp, mil, income, feel: feelOf(rank), goals: pickGoals({ id, rank, coastal }) };
}

export class Goals {
  // hooks: onStar(i 몇 번째 ★, p 과업, gold), onAll()
  constructor({ game, me, meta, world, nationList, hooks = {} }) {
    Object.assign(this, { game, me, meta, hooks });
    const g = game; g.goals ||= {};
    if (!Array.isArray(g.goals.list) || g.goals.list.length !== 3 || g.goals.list.some((p) => !TEMPLATES[p?.k])) {
      g.goals.list = briefOf(world, nationList, me.id).goals; g.goals.done = [false, false, false];
    }
    if (!Array.isArray(g.goals.done) || g.goals.done.length !== 3) g.goals.done = [false, false, false];
    this.tick = 0; this.open = false;
    this.el = document.querySelector('#mission .ms-goals');
    if (this.el) { this.el.hidden = false; this.el.onclick = () => { this.open = !this.open; this.render(true); }; }
    this.render(true);
  }
  get list() { return this.game.goals.list; }
  get done() { return this.game.goals.done; }
  get stars() { return this.done.filter(Boolean).length; }

  update() {
    if ((this.tick = (this.tick + 1) & 7) !== 3) return; // 업적 검사와 엇갈리게
    const g = this.game, s = g.goals.start;
    for (let i = 0; i < 3; i++) {
      if (this.done[i]) continue;
      const p = this.list[i], T = TEMPLATES[p.k];
      let ok = false; try { ok = T.ok(g, this.me, s, p); } catch { ok = false; }
      if (!ok) continue;
      this.done[i] = true;
      const nth = this.stars - 1, gold = starGold(nth, s.income);
      this.me.gold += gold;
      if (!g.practice) { this.meta?.addXp(60); this.meta?.setStars(this.done); }
      this.hooks.onStar?.(nth, p, gold);
      if (this.stars === 3) this.hooks.onAll?.();
      this.render(true);
      return; // 한 번에 하나
    }
    this.render();
  }

  // 작전 카드 아래 한 줄: ★☆☆ + 다음 과업 · 진행. 누르면 3개 펼침. 값이 바뀔 때만 DOM에 씀
  render(full) {
    const el = this.el; if (!el) return;
    const g = this.game, s = g.goals.start;
    const rows = this.list.map((p, i) => { const T = TEMPLATES[p.k]; let v = ''; try { v = this.done[i] ? '달성' : T.v(g, this.me, s, p); } catch { v = ''; } return { t: T.t(p), d: T.d(p), v, done: this.done[i], fail: !this.done[i] && !!T.failed?.(g, this.me, s) }; });
    const stars = rows.map((r) => `<svg class="ic st ${r.done ? 'on' : ''}"><use href="#i-star"/></svg>`).join('');
    const next = rows.find((r) => !r.done);
    const head = `<span class="mg-stars" aria-label="국가 과업 ★ ${this.stars} / 3">${stars}</span><span class="mg-next">${next ? `<b>${next.t}</b><em>${next.v}</em>` : '<b>국가 과업 완수</b>'}</span><span class="mg-caret">${this.open ? '▴' : '▾'}</span>`;
    const body = this.open ? `<ul class="mg-list">${rows.map((r) => `<li class="${r.done ? 'done' : r.fail ? 'fail' : ''}"><svg class="ic st ${r.done ? 'on' : ''}"><use href="#i-star"/></svg><div><b>${r.t}</b><small>${r.d}</small></div><em>${r.v}</em></li>`).join('')}</ul>` : '';
    const html = head + body; // 과업 문구는 이 파일의 고정 글자와 숫자뿐
    if (full || this._html !== html) { this._html = html; el.innerHTML = html; el.setAttribute('aria-expanded', this.open); }
  }
}
