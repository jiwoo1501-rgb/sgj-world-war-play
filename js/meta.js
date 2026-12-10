// 메타 진행(판 밖에 남는 것): 전공 → 계급 11단계, 업적 24개, 나라별 ★, 최근 전적
// 게임 저장(sgj-save-v2)과 따로 'sgj-meta-v1'에 둠 — 새 게임·패배로 지워지지 않고, 달성 즉시 저장됨
// 문턱·배율 숫자는 사람 시험 전의 추정값 (자동 플레이로만 맞춤)
const KEY = 'sgj-meta-v1';

// 난이도 4단계 — aggr·playerFocus는 1.2.7의 «AI 호전성» 선택값과 같음(규칙을 새로 짜지 않음)
export const DIFFS = {
  easy:   { name: '훈련',     desc: '이웃이 얌전합니다. 처음이라면 여기서', aggr: 0.5, focus: 0.5, gold: 300, xp: 0.5 },
  normal: { name: '정규전',   desc: '표준 난이도',                         aggr: 1,   focus: 1,   gold: 0,   xp: 1 },
  hard:   { name: '총력전',   desc: '강대국이 먼저 칩니다',                 aggr: 1.6, focus: 1.4, gold: 0,   xp: 1.5 },
  war:    { name: '세계대전', desc: '모두가 싸우고, 모두가 당신을 노립니다', aggr: 2.5, focus: 2,   gold: 0,   xp: 2 },
};
export const DIFF_IDS = Object.keys(DIFFS);
// 옛 저장·옛 설정(aggr 숫자만 있음)은 가장 가까운 단계로
export function diffOfAggr(a) { let best = 'normal', bd = Infinity; for (const k of DIFF_IDS) { const d = Math.abs(DIFFS[k].aggr - (a ?? 1)); if (d < bd) { bd = d; best = k; } } return best; }

// 재검(12-10): 첫 승리 한 번에 11단계 중 7단계가 풀리던 것 → 뒤쪽 문턱을 늘리고 승리 전공을 절반으로(첫 승리 ≈ 대령, 추정)
export const RANKS = [['소위', 0], ['중위', 100], ['대위', 300], ['소령', 700], ['중령', 1300], ['대령', 2200], ['준장', 3400], ['소장', 5000], ['중장', 7000], ['대장', 9500], ['원수', 13000]];
export const WIN_XP = 500; // 승리로 판을 끝냈을 때(난이도 배율 적용). 업적 «세계 정복» 500과 따로
export function rankOf(xp) {
  let i = 0; while (i < RANKS.length - 1 && xp >= RANKS[i + 1][1]) i++;
  const cur = RANKS[i][1], next = RANKS[i + 1]?.[1] ?? null;
  return { i, name: RANKS[i][0], cur, next, nextName: RANKS[i + 1]?.[0] ?? null, pct: next == null ? 1 : Math.max(0, Math.min(1, (xp - cur) / (next - cur))) };
}

// 개전 특전: 계급이 오르면 한 칸씩 풀림. 새 게임에서 하나 고름
export const PERKS = [
  { id: 'gold',    name: '군자금',   desc: '시작 자금 +300',          rank: 2 },
  { id: 'reserve', name: '예비군',   desc: '병력 한도 +8%',           rank: 4 },
  { id: 'elite',   name: '정예 훈련', desc: '공격·방어 기술 +0.03',    rank: 6 },
  { id: 'envoy',   name: '외교 인맥', desc: '휴전·편입 비용 −15%',     rank: 8 },
];

export function econRank(g, id) { const my = g.own(id).gdp; let r = 1; for (const n of g.nations.values()) if (n.alive && n.id !== id && g.own(n.id).gdp > my) r++; return r; }

// 업적: ok(g, me, s) — s는 판 시작 시점 기록(game.goals.start). 보유·순위 업적은 «시작보다 나아졌을 때»만
const owned = (g, me) => g.owned(me.id).length;
const hardUp = (g) => g.opts.diff === 'hard' || g.opts.diff === 'war';
export const ACH = [
  { id: 'first',    t: '첫 승전',            d: '지방 1곳 점령',                         xp: 60,  ok: (g) => g.stats.captured >= 1 },
  { id: 'arms',     t: '군수왕',              d: '병력 300 생산',                         xp: 40,  ok: (g) => g.stats.built >= 300 },
  { id: 'capital',  t: '심장을 찌르다',        d: '수도 1곳 함락',                         xp: 80,  ok: (g) => g.stats.capitals >= 1 },
  { id: 'capital5', t: '수도 수집가',          d: '수도 5곳 함락',                         xp: 150, ok: (g) => g.stats.capitals >= 5 },
  { id: 'elim',     t: '지도에서 지우다',      d: '나라 1개 멸망·편입',                     xp: 80,  ok: (g) => g.stats.eliminated >= 1 },
  { id: 'elim10',   t: '제국의 그림자',        d: '나라 10개 멸망·편입',                    xp: 250, ok: (g) => g.stats.eliminated >= 10 },
  { id: 'annex',    t: '피 흘리지 않는 승리',   d: '항복 권고로 평화 편입 1회',              xp: 80,  ok: (g) => (g.stats.annexed || 0) >= 1 },
  { id: 'annex5',   t: '은빛 혀',             d: '평화 편입 5회',                         xp: 200, ok: (g) => (g.stats.annexed || 0) >= 5 },
  { id: 'truce',    t: '숨 고르기',            d: '휴전 합의 1회',                         xp: 40,  ok: (g) => (g.stats.truces || 0) >= 1 },
  { id: 'wall',     t: '철벽',                d: '방어 성공 10회',                        xp: 100, ok: (g) => g.stats.repelled >= 10 },
  { id: 'clean',    t: '무결점 개전',          d: '200일 안에 상실 없이 5곳 점령',          xp: 120, ok: (g) => g.day <= 200 && g.stats.lost === 0 && g.stats.captured >= 5 },
  { id: 'landing',  t: '상륙 성공',            d: '상륙 작전으로 지방 1곳 점령',            xp: 80,  ok: (g) => (g.stats.seaCaps || 0) >= 1 },
  { id: 'reform',   t: '국가 개조',            d: '국가 강화 10회',                        xp: 100, ok: (g) => g.stats.upgrades >= 10 },
  { id: 'big',      t: '대국',                d: '지방 50곳 보유 (시작보다 10곳 이상 늘려서)', xp: 100, ok: (g, me, s) => owned(g, me) >= 50 && owned(g, me) >= s.prov + 10 },
  { id: 'huge',     t: '대륙의 주인',          d: '지방 200곳 보유',                       xp: 250, ok: (g, me, s) => owned(g, me) >= 200 && owned(g, me) > s.prov },
  { id: 'power',    t: '열강의 반열',          d: '장악률 3% 미만인 나라로 시작해 5% 달성',  xp: 150, ok: (g, me, s) => s.share < 0.03 && g.gdpShare(me.id) >= 0.05 },
  { id: 'super',    t: '초강대국',             d: '장악률 25% (시작보다 5%p 이상 올려서)',   xp: 300, ok: (g, me, s) => g.gdpShare(me.id) >= 0.25 && g.gdpShare(me.id) >= s.share + 0.05 },
  { id: 'top3',     t: '세계 3강',             d: '6위 밖에서 시작해 경제 3위 이내',         xp: 200, ok: (g, me, s) => s.rank > 5 && econRank(g, me.id) <= 3 },
  { id: 'model',    t: '모범 사령관',          d: '작전 목표 10단계 달성',                  xp: 150, ok: (g) => (g.missions?.i ?? 0) >= 10 },
  { id: 'stars3',   t: '과업 완수',            d: '한 판에서 국가 과업 ★ 3개',             xp: 300, ok: (g) => (g.goals?.done || []).filter(Boolean).length >= 3 },
  { id: 'miracle',  t: '약소국의 기적',        d: '40위 밖 나라로 시작해 15위 이내',         xp: 400, ok: (g, me, s) => s.rank > 40 && econRank(g, me.id) <= 15 },
  { id: 'survive',  t: '총력전 생존',          d: '총력전 이상에서 500일 뒤에도 시작 영토 유지', xp: 200, ok: (g, me, s) => hardUp(g) && g.day >= 500 && owned(g, me) >= s.prov },
  { id: 'blitz',    t: '전격전',              d: '120일 안에 10곳 점령',                   xp: 150, ok: (g) => g.day <= 120 && g.stats.captured >= 10 },
  { id: 'win',      t: '세계 정복',            d: '세계 GDP 60% 장악으로 승리',             xp: 500, ok: (g) => !!g.won },
];

// bits: 어느 과업을 이뤘는지(비트 1·2·4 = 과업 1·2·3). 열쇠는 나라 코드, 시나리오는 '시나리오:나라'. stars·scen은 그 개수(옛 저장 호환)
const blank = () => ({ v: 1, xp: 0, ach: {}, stars: {}, scen: {}, bits: {}, runs: [], best: { share: 0, day: 0 } });
const pop3 = (m) => (m & 1) + ((m >> 1) & 1) + ((m >> 2) & 1);
let data = null;
export function getMeta() {
  if (data) return data;
  try { data = { ...blank(), ...(JSON.parse(localStorage.getItem(KEY)) || {}) }; } catch { data = blank(); }
  if (typeof data.xp !== 'number' || !isFinite(data.xp) || data.xp < 0) data.xp = 0;
  for (const k of ['ach', 'stars', 'scen', 'bits', 'best']) if (!data[k] || typeof data[k] !== 'object' || Array.isArray(data[k])) data[k] = blank()[k];
  if (!Array.isArray(data.runs)) data.runs = [];
  // 안정성 회차(12-10): 값 범위까지 맞춤. 전엔 ★ 값이 3을 넘거나 전적 줄이 null이면 전적 화면·새 게임 화면이 예외로 안 열렸음('☆'.repeat(음수))
  const int = (v, max) => Math.max(0, Math.min(max, Number.isFinite(+v) ? Math.floor(+v) : 0));
  for (const k of ['stars', 'scen']) for (const id in data[k]) data[k][id] = int(data[k][id], 3);
  for (const id in data.bits) data.bits[id] = int(data.bits[id], 7);
  data.runs = data.runs.filter((r) => r && typeof r === 'object' && !Array.isArray(r)).slice(0, 10);
  data.best = { share: Number.isFinite(data.best.share) ? data.best.share : 0, day: Number.isFinite(data.best.day) ? data.best.day : 0 };
  return data;
}
export function saveMeta() { try { localStorage.setItem(KEY, JSON.stringify(getMeta())); return true; } catch { return false; } } // 저장 못 해도 게임은 계속
export const starTotal = () => Object.values(getMeta().stars).reduce((a, b) => a + (b | 0), 0);
export const achCount = () => Object.keys(getMeta().ach).length;
// 브리핑·전적용: 과업 3개 중 어느 것을 이뤘는지 [bool×3]. 비트 기록이 없는 옛 기록은 개수만 알므로 null(화면은 개수만 보여 줌)
export function goalBits(id, scen = null) {
  const m = getMeta(), k = scen ? scen + ':' + id : id, b = m.bits[k];
  if (typeof b !== 'number') return null;
  return [!!(b & 1), !!(b & 2), !!(b & 4)];
}
export const perkOpen = (p) => rankOf(getMeta().xp).i >= p.rank;

// 결과 화면 등급 (문턱은 추정): 최대 장악률×400 + 작전 단계×10 + ★×40 + 멸망·편입×8 + 승리 300
export function gradeOf(g, win) {
  const stars = (g.goals?.done || []).filter(Boolean).length;
  const score = Math.round(g.stats.peak * 400 + (g.missions?.i ?? 0) * 10 + stars * 40 + g.stats.eliminated * 8 + (win ? 300 : 0));
  return { score, stars, grade: score >= 400 ? 'S' : score >= 250 ? 'A' : score >= 150 ? 'B' : score >= 70 ? 'C' : 'D' };
}

export class Meta {
  // hooks: onAch(업적), onRank(새 계급, 옛 계급), onXp(얻은 전공)
  constructor({ game, me, hooks = {} }) {
    Object.assign(this, { game, me, hooks });
    this.data = getMeta();
    const g = game;
    g.goals ||= {};
    if (typeof g.goals.start !== 'object') g.goals.start = null; if (!Number.isFinite(g.goals.xp)) g.goals.xp = 0; if (!Array.isArray(g.goals.newAch)) g.goals.newAch = []; // 깨진 저장본 대비
    // 판 시작 시점 기록 (옛 저장을 이어하면 지금 상태가 기준이 됨)
    g.goals.start ||= { prov: g.owned(me.id).length, rank: econRank(g, me.id), share: g.gdpShare(me.id), income: g.income(me), day: g.day, elim: g.stats.eliminated, capitals: g.stats.capitals, lost: g.stats.lost, seaCaps: g.stats.seaCaps || 0, annexed: g.stats.annexed || 0, truces: g.stats.truces || 0 };
    g.goals.xp ||= 0; g.goals.newAch ||= []; g.goals.runId ||= Date.now();
    this.tick = 0;
  }
  get rank() { return rankOf(this.data.xp); }
  get mult() { return DIFFS[this.game.opts.diff]?.xp ?? 1; }

  // 전공 얻기. 연습 판이면 0. mult=false는 업적(배율 없음)
  addXp(n, { mult = true } = {}) {
    if (this.game.practice || !(n > 0)) return 0;
    const gain = Math.max(1, Math.round(n * (mult ? this.mult : 1)));
    const before = rankOf(this.data.xp);
    this.data.xp += gain; this.game.goals.xp += gain;
    saveMeta();
    this.hooks.onXp?.(gain);
    const after = rankOf(this.data.xp);
    if (after.i > before.i) this.hooks.onRank?.(after, before);
    return gain;
  }

  // 0.25초 틱에서 불림 → 8번에 한 번(2초) 아직 못 딴 업적만 검사. 한 번에 하나씩(배너가 밀리지 않게)
  update() {
    if ((this.tick = (this.tick + 1) & 7) !== 0 || this.game.practice) return;
    this.check();
  }
  check() {
    const g = this.game, s = g.goals.start;
    for (const a of ACH) {
      if (this.data.ach[a.id]) continue;
      let ok = false; try { ok = a.ok(g, this.me, s); } catch { ok = false; }
      if (!ok) continue;
      this.data.ach[a.id] = Date.now();
      g.goals.newAch.push(a.id);
      saveMeta();
      this.hooks.onAch?.(a);
      this.addXp(a.xp, { mult: false });
      return a;
    }
    return null;
  }

  // done = 이번 판의 과업 달성 여부 [bool×3]. 판을 넘어 쌓임(못 한 과업을 다음 판에 이어서 채움)
  setStars(done) {
    if (this.game.practice) return;
    const sc = this.game.opts.scen, id = this.me.id, D = this.data;
    const mask = (done[0] ? 1 : 0) | (done[1] ? 2 : 0) | (done[2] ? 4 : 0);
    const add = (k) => { D.bits[k] = ((typeof D.bits[k] === 'number' ? D.bits[k] : 0) | mask) & 7; return pop3(D.bits[k]); };
    if (sc) D.scen[sc] = Math.max(D.scen[sc] | 0, add(sc + ':' + id));
    D.stars[id] = Math.max(D.stars[id] | 0, add(id));
    saveMeta();
  }

  // 전적 한 줄(최근 10판). 같은 판은 한 줄을 고쳐 씀 — 판이 안 끝나도(저장·나가기) 남음
  touchRun(win = null) {
    const g = this.game; if (g.practice) return;
    const gr = gradeOf(g, win === true);
    const row = { id: g.goals.runId, n: this.me.id, name: this.me.name, flag: this.me.flag, diff: g.opts.diff || 'normal', scen: g.opts.scen || null, day: Math.floor(g.day), peak: +(g.stats.peak * 100).toFixed(1), stars: gr.stars, grade: gr.grade, xp: g.goals.xp, win, at: Date.now() };
    const runs = this.data.runs, i = runs.findIndex((r) => r.id === row.id);
    if (i >= 0) runs.splice(i, 1);
    runs.unshift(row); if (runs.length > 10) runs.length = 10;
    this.data.best.share = Math.max(this.data.best.share || 0, row.peak);
    if (win) this.data.best.day = this.data.best.day ? Math.min(this.data.best.day, row.day) : row.day;
    saveMeta();
  }
  endRun({ win }) {
    if (win && !this.game.practice) { this.game.won = true; while (this.check()) { /* 남은 업적 모두 */ } this.addXp(WIN_XP); }
    this.touchRun(!!win);
  }
}
