// 게임 규칙: 경제, 병력, 원정(지상·상륙·공습·미사일), 전투, AI — 화면과 분리된 순수 로직
import { personaOf, personaAggr, personaTruce } from './personas.js'; // 순수 데이터 (가상 지도자 성향)
export const UNITS = {
  inf:     { name: '보병',   icon: '🪖', ic: 'inf', cost: 8,  pow: 1,  cls: 'ground' },
  tank:    { name: '전차',   icon: '🛡️', ic: 'land', cost: 30, pow: 4,  cls: 'ground' },
  jet:     { name: '전투기', icon: '✈️', ic: 'air', cost: 60, pow: 7,  cls: 'air' },
  ship:    { name: '군함',   icon: '🚢', ic: 'sea', cost: 80, pow: 8,  cls: 'sea' },
  missile: { name: '미사일', icon: '🚀', ic: 'missile', cost: 50, pow: 12, cls: 'strike' },
};
export const UNIT_KEYS = Object.keys(UNITS);
export const WIN_SHARE = 0.6; // 세계 GDP 60%를 장악하면 승리
export const SPEED = { land: 1.6, sea: 3.2, air: 14, missile: 22 };
const AIR_RANGE = 70, MISSILE_RANGE = 130;

// 국가 강화(돈을 쓰는 두 번째 길): 동원령 = 병력 한도 +12%/단계, 군사 연구 = 기술 +0.05/단계
export const UPGRADES = {
  cap:  { name: '동원령',   desc: '병력 한도 +12%', base: 250, grow: 1.55, max: 12 },
  tech: { name: '군사 연구', desc: '공격·방어 +5%',  base: 400, grow: 1.65, max: 10 },
};
export function upgradeCost(n, key) { const u = UPGRADES[key]; return Math.round(u.base * Math.pow(u.grow, n.upg[key]) * (1 + n.gdp / 4000)); }

export const DEFAULT_BAL = { eco: 1, atk: 1, def: 1, troops: 1, aggr: 1, gold: 0 };

const PALETTE = {
  KR: '#1f6fe5', KP: '#b23a3a', JP: '#e58a2e', CN: '#d24a43', US: '#3f8f5f', RU: '#7b5ea8', TW: '#2fb3a1',
  IN: '#e0a030', GB: '#a33b5c', FR: '#4a78c2', DE: '#6b6b6b', MN: '#c9a14a', VN: '#c7524a', PH: '#5a9bd4',
  AU: '#d9824a', CA: '#c0504d', BR: '#58a55c', IR: '#6aa36f', SA: '#2e8b57', TR: '#c44b4b', PK: '#3f7f3f',
  IL: '#5b8bd6', UA: '#e2c043', ID: '#b85a5a', TH: '#8c6bb1', MX: '#6ba35a', EG: '#c8a86a', IT: '#5aa36a',
};

export function flagOf(a2) {
  if (!/^[A-Z]{2}$/.test(a2) || a2.startsWith('X')) return '🏳️';
  return String.fromCodePoint(...[...a2].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
}

// 한국어 조사: josa('미국','이가') → '미국이'
export function josa(w, pair) {
  const c = w.charCodeAt(w.length - 1);
  const has = c >= 0xac00 && c <= 0xd7a3 ? (c - 0xac00) % 28 : 0;
  if (pair === '으로') return w + (has && has !== 8 ? '으로' : '로');
  const [a, b] = { 이가: ['이', '가'], 을를: ['을', '를'], 은는: ['은', '는'], 과와: ['과', '와'] }[pair];
  return w + (has ? a : b);
}
const rand = (a, b) => a + Math.random() * (b - a);
const dist = (a, b) => Math.hypot(a.cx - b.cx, a.cy - b.cy);

export class Game {
  constructor(world, opts) {
    this.world = world;
    this.opts = opts; // { player, aggr, balance }
    this.t = 0; this.day = 0;
    this.listeners = {};
    this.expeditions = []; this.nextExpId = 1;
    // 게임의 최소 단위는 '지방' (나라마다 면적에 따라 1~44개)
    this.territories = world.provinces.map((p, i) => { const c = world.countries[p.c]; return { ...p, idx: i, a2: c.a2, sov: c.sov, country: p.c, cname: c.name }; });
    this.nations = new Map();
    this.peace = 40; // 시작 후 AI 공격 금지 시간(초)
    this.wars = new Map(); // 'A|B' → { a, b, since, last }
    this.truces = new Map(); // 8회차 외교: 'A|B' → 휴전 끝나는 날 (그때까지 서로 공격 안 함)
    this.stats = { battles: 0, captured: 0, lost: 0, repelled: 0, built: 0, peak: 0, eliminated: 0, capitals: 0, upgrades: 0, seaCaps: 0 }; // 우리나라 전적 (seaCaps: 상륙으로 점령한 지방)
    this.practice = false; // 1.3.0: 연습 판(밸런스 수정·자동 운영) — 전공·업적·★ 기록 안 함
    this.goals = null;     // 1.3.0: 국가 과업·판 시작 기록 (meta.js·goals.js가 채움, 저장됨)
    this.over = false;
    this.build();
  }
  on(ev, fn) { (this.listeners[ev] ||= []).push(fn); }
  emit(ev, d) { (this.listeners[ev] || []).forEach((f) => f(d)); }
  log(msg, kind = '', at = null) { this.emit('log', { msg, kind, day: this.day, at }); }

  build() {
    const S = this.world.stats, T = this.territories;
    let hue = 0;
    // 1) 나라 만들기 (속령이 아닌 나라마다)
    this.world.countries.forEach((c, ci) => {
      if (c.sov) return;
      const nid = c.a2;
      const s = S[nid];
      const gdp = s ? s[0] : 4 + Math.sqrt(c.area) * 0.12;
      const pop = s ? s[1] : 0.5 + Math.sqrt(c.area) * 0.008;
      const mil = s ? s[2] : 3 + Math.sqrt(c.area) / 90;
      const tech = s ? s[3] : 0.72;
      hue = (hue + 137.508) % 360;
      const bal = { ...DEFAULT_BAL }; { const ob = this.opts.balance?.[nid]; if (ob && typeof ob === 'object') for (const k in bal) if (typeof ob[k] === 'number' && Number.isFinite(ob[k]) && ob[k] >= 0) bal[k] = ob[k]; } // 숫자가 아닌 값·음수는 무시
      const color = PALETTE[nid] || `hsl(${hue.toFixed(0)}, ${40 + (hue % 25)}%, ${50 + (hue % 12)}%)`;
      const provs = c.provs.map((i) => T[i]);
      const cap = provs.find((t) => t.cap) || provs[0];
      // 경제력 배분: 수도권 30% + 나머지는 면적 비례
      const tot = provs.reduce((a, t) => a + Math.sqrt(t.area + 1), 0) || 1;
      for (const t of provs) t.gdp = (provs.length === 1 ? gdp : gdp * (t === cap ? 0.3 : 0) + gdp * (provs.length === 1 ? 0 : 0.7) * Math.sqrt(t.area + 1) / tot);
      this.nations.set(nid, {
        id: nid, name: c.name, flag: flagOf(nid), color, gdp, pop, mil, tech, bal, persona: personaOf(nid, mil, gdp), // 성향은 나라 코드로 다시 계산되므로 저장하지 않음
        units: { inf: 0, tank: 0, jet: 0, ship: 0, missile: 0 },
        gold: 50 + gdp * 0.3 + bal.gold, alive: true, capital: cap.idx, coastal: false,
        isPlayer: nid === this.opts.player, hostile: new Map(), busy: 0, upg: { cap: 0, tech: 0 }, capBonus: 0,
        nextAI: rand(1, 4), nextBuild: rand(0.5, 2), attacked: 0,
      });
    });
    // 2) 지방 주인 정하기 (속령은 본국 소유)
    for (const t of T) {
      const nid = t.sov || t.a2;
      t.owner = nid; t.home = nid;
      if (t.sov) t.gdp = 2 + Math.sqrt(t.area) * 0.04;
      if (!this.nations.has(nid)) { t.owner = t.home = t.a2; }
    }
    for (const n of this.nations.values()) {
      n.coastal = this.owned(n.id).some((t) => t.coastal);
      const p = this.cap(n) * Math.min(0.85, 0.25 + n.mil / 150);
      const mix = n.coastal ? { inf: 0.36, tank: 0.26, jet: 0.16, ship: 0.14, missile: 0.08 } : { inf: 0.45, tank: 0.3, jet: 0.17, ship: 0, missile: 0.08 };
      if (n.tech < 0.8) { mix.inf += mix.missile; mix.missile = 0; }
      for (const k of UNIT_KEYS) n.units[k] = Math.round((p * mix[k]) / UNITS[k].pow);
      if (n.units.inf < 2) n.units.inf = 2;
    }
    for (const n of this.nations.values()) this.recalcCap(n);
    this.worldGdp = this.territories.reduce((s, t) => s + t.gdp, 0);
  }

  // 나라별 보유 지방·경제 합계를 캐시 (지방이 1,400개라 매번 훑으면 느림) — 소유가 바뀔 때만 무효화
  own(nid) {
    let c = this._own?.get(nid);
    if (!c) {
      (this._own ||= new Map());
      const list = this.territories.filter((t) => t.owner === nid);
      c = { list, gdp: list.reduce((s, t) => s + t.gdp, 0) };
      this._own.set(nid, c);
    }
    return c;
  }
  owned(nid) { return this.own(nid).list; }
  invalidateOwn(...ids) { if (!this._own) return; if (!ids.length) this._own.clear(); else for (const id of ids) this._own.delete(id); }
  cap(n) { return (n.pop * 0.8 + n.mil * 8 + 10 + (n.terrCap ?? n.gdp * 0.02)) * n.bal.troops * (1 + 0.12 * n.upg.cap + n.capBonus); }
  // 영토가 늘면 병력 한도도 는다 (점령지는 GDP 비례 + 기본 15)
  recalcCap(n) { n.terrCap = this.owned(n.id).reduce((s, t) => s + (t.home === n.id ? t.gdp * 0.02 : 4 + t.gdp * 0.04), 0); }
  power(units, filter) {
    let p = 0; for (const k of UNIT_KEYS) if (!filter || filter(UNITS[k])) p += (units[k] || 0) * UNITS[k].pow; return p;
  }
  armyPow(n) { return this.power(n.units); }
  income(n) { return (1 + this.own(n.id).gdp * 0.012) * n.bal.eco; }
  gdpShare(nid) { return this.own(nid).gdp / this.worldGdp; }

  buy(nid, key, qty = 1) {
    const n = this.nations.get(nid); const u = UNITS[key];
    let bought = 0;
    while (bought < qty && n.gold >= u.cost && this.armyPow(n) + u.pow <= this.cap(n)) {
      if (key === 'ship' && !n.coastal) break;
      n.gold -= u.cost; n.units[key]++; bought++;
    }
    if (n.isPlayer) this.stats.built += bought;
    return bought;
  }

  upgrade(nid, key) {
    const n = this.nations.get(nid), u = UPGRADES[key];
    if (!n || !u || n.upg[key] >= u.max) return false;
    const c = upgradeCost(n, key);
    if (n.gold < c) return false;
    n.gold -= c; n.upg[key]++;
    if (key === 'tech') n.tech += 0.05;
    if (n.isPlayer) this.stats.upgrades++;
    this.emit('upgrade', { n, key });
    return true;
  }

  // 공격 가능 여부와 출발지
  options(nid, tIdx) {
    const n = this.nations.get(nid); const T = this.territories[tIdx];
    const mine = this.owned(nid);
    const res = { land: null, sea: null, air: null, missile: null };
    if (!mine.length || T.owner === nid) return res;
    const landSrc = mine.filter((m) => m.land.includes(tIdx));
    if (landSrc.length && this.power(n.units, (u) => u.cls === 'ground') >= 1) res.land = nearest(landSrc, T);
    if (T.coastal && n.units.ship >= 1) {
      const coast = mine.filter((m) => m.coastal);
      if (coast.length) res.sea = nearest(coast, T);
    }
    const near = nearest(mine, T);
    const d = dist(near, T);
    if (n.units.jet >= 1 && d <= AIR_RANGE) res.air = near;
    if (n.units.missile >= 1 && (d <= MISSILE_RANGE || n.tech >= 1.2)) res.missile = near;
    return res;
  }

  // 원정 출발
  launch(nid, tIdx, kind, frac = 0.6) {
    const n = this.nations.get(nid); const T = this.territories[tIdx];
    const src = this.options(nid, tIdx)[kind];
    if (!src || this.truceLeft(nid, T.owner) > 0) return null;
    const units = { inf: 0, tank: 0, jet: 0, ship: 0, missile: 0 };
    const take = (k, f) => { const c = Math.max(k === 'missile' ? 1 : 0, Math.floor(n.units[k] * f)); const q = Math.min(c, n.units[k]); units[k] = q; n.units[k] -= q; };
    if (kind === 'land') { take('inf', frac); take('tank', frac); }
    else if (kind === 'sea') {
      take('ship', frac);
      const capacity = units.ship * 12; // 군함 1척당 지상 전력 12까지 수송
      const f = Math.min(frac, capacity / Math.max(1, this.power(n.units, (u) => u.cls === 'ground')));
      take('inf', f); take('tank', f);
    } else if (kind === 'air') take('jet', frac);
    else if (kind === 'missile') take('missile', Math.min(frac, 0.5));
    if (this.power(units) <= 0) { for (const k in units) n.units[k] += units[k]; return null; }
    const e = {
      id: this.nextExpId++, owner: nid, target: tIdx, src: src.idx, kind, units,
      from: { x: src.cx, y: src.cy }, to: { x: T.cx, y: T.cy }, p: 0, state: 'move', battleT: 0, def: 0, defender: T.owner,
    };
    e.len = Math.max(1, Math.hypot(e.to.x - e.from.x, e.to.y - e.from.y));
    this.expeditions.push(e);
    n.busy++;
    if (n.isPlayer) this.stats.battles++;
    const dn = this.nations.get(T.owner);
    this.touchWar(n, dn);
    dn.hostile.set(nid, (dn.hostile.get(nid) || 0) + 1);
    const verb = { land: '지상군을 진격시켰습니다', sea: '상륙 함대를 보냈습니다', air: '공습을 개시했습니다', missile: '미사일을 발사했습니다' }[kind];
    this.log(`${n.flag} ${josa(n.name, '이가')} ${T.name === dn.name ? T.name : `${T.name}(${dn.name})`}에 ${verb}`, dn.isPlayer ? 'danger' : n.isPlayer ? 'mine' : '', { x: T.cx, z: T.cy });
    this.emit('launch', e);
    return e;
  }

  defensePower(dn, T) {
    const terrs = this.owned(dn.id);
    const total = this.own(dn.id).gdp || 1;
    const share = terrs.length === 1 ? 1 : T.idx === dn.capital ? 0.55 : 0.2 + 0.6 * (T.gdp / total);
    const raw = this.power(dn.units, (u) => u.cls !== 'strike') * share;
    return (raw + 2) * dn.tech * dn.bal.def * 1.25;
  }

  killUnits(n, rawLoss, filter) {
    const tot = this.power(n.units, filter);
    if (tot <= 0) return;
    const f = Math.min(1, rawLoss / tot);
    for (const k of UNIT_KEYS) if (filter(UNITS[k])) n.units[k] = Math.max(0, n.units[k] - n.units[k] * f);
  }
  killExp(e, loss) {
    const tot = this.power(e.units);
    if (tot <= 0) return;
    const f = Math.min(1, loss / tot);
    for (const k of UNIT_KEYS) e.units[k] = Math.max(0, e.units[k] * (1 - f));
  }

  step(dt) {
    if (this.over) return;
    this.t += dt; this.day += dt;
    for (const n of this.nations.values()) {
      if (!n.alive) continue;
      n.gold += this.income(n) * dt;
      if (!n.isPlayer || this.opts.autoPlayer) this.ai(n, dt); // 자동 운영이면 내 나라도 AI가 운영
    }
    for (const e of this.expeditions) this.stepExp(e, dt);
    if (Math.floor(this.day) !== Math.floor(this.day - dt)) this.checkPeace();
    const done = this.expeditions.filter((e) => e.state === 'done');
    if (done.length) {
      done.forEach((e) => { const n = this.nations.get(e.owner); n.busy = Math.max(0, n.busy - 1); this.emit('end', e); });
      this.expeditions = this.expeditions.filter((e) => e.state !== 'done');
    }
    const me = this.nations.get(this.opts.player);
    this.stats.peak = Math.max(this.stats.peak, this.gdpShare(me.id));
    if (!me.alive) { this.over = true; this.emit('over', { win: false }); }
    else if (this.gdpShare(me.id) >= WIN_SHARE) { this.over = true; this.won = true; this.emit('over', { win: true }); }
  }

  stepExp(e, dt) {
    const A = this.nations.get(e.owner);
    const T = this.territories[e.target];
    if (e.state === 'move') {
      e.p += (SPEED[e.kind] * dt) / e.len;
      if (e.p >= 1) {
        e.p = 1;
        if (!A.alive) { e.state = 'done'; return; }
        if (T.owner === e.owner) { this.returnHome(e); return; }
        const D = this.nations.get(T.owner);
        e.defender = D.id;
        if (e.kind === 'missile') {
          const dmg = e.units.missile * UNITS.missile.pow * A.tech * A.bal.atk;
          this.killUnits(D, dmg / (D.tech * D.bal.def), (u) => u.cls !== 'strike');
          this.emit('impact', { e, x: T.cx, y: T.cy, n: e.units.missile });
          this.log(`💥 ${T.name}에 미사일 ${Math.round(e.units.missile)}발 명중`, D.isPlayer ? 'danger' : '', { x: T.cx, z: T.cy });
          e.state = 'done'; return;
        }
        e.state = 'battle'; e.battleT = 0;
        e.def = this.defensePower(D, T);
        this.emit('battle', e);
      }
      return;
    }
    if (e.state === 'battle') {
      // 안정성 회차(12-10): 싸우는 도중 본국이 멸망한 원정군은 해산 (이동 중과 같은 처리). 전엔 그대로 싸워 이기면 «멸망한 나라»가 땅을 가진 채 남았음
      if (!A.alive) { e.state = 'done'; return; }
      const D = this.nations.get(T.owner);
      if (T.owner === e.owner || !D.alive) { this.returnHome(e); return; }
      e.battleT += dt;
      const aPow = this.power(e.units) * A.tech * A.bal.atk;
      const r = 0.06 * dt;
      const lossA = e.def * r * rand(0.7, 1.3) * (e.kind === 'air' ? 0.35 : 1);
      const lossD = aPow * r * rand(0.7, 1.3);
      this.killExp(e, lossA / (A.tech * A.bal.atk));
      e.def = Math.max(0, e.def - lossD);
      this.killUnits(D, lossD / (D.tech * D.bal.def * 1.25), (u) => u.cls !== 'strike');
      const groundLeft = this.power(e.units, (u) => u.cls === 'ground');
      if (e.kind === 'air') {
        if (e.battleT > 4 || this.power(e.units) < 0.5) this.returnHome(e);
        return;
      }
      if (e.def <= 0.5 && groundLeft >= 0.5) { this.capture(e, T, A, D); return; }
      if (groundLeft < 0.5) {
        if (D.isPlayer) this.stats.repelled++;
        this.log(`${A.flag} ${A.name}의 ${T.name} 공격이 격퇴되었습니다`, D.isPlayer ? 'good' : A.isPlayer ? 'danger' : '');
        this.returnHome(e);
      }
    }
    if (e.state === 'return') {
      e.p -= (SPEED[e.kind === 'land' ? 'land' : e.kind] * 1.5 * dt) / e.len;
      if (e.p <= 0) { for (const k of UNIT_KEYS) A.units[k] += e.units[k]; e.state = 'done'; }
    }
  }

  returnHome(e) {
    if (this.power(e.units) < 0.3) { e.state = 'done'; return; }
    e.state = 'return';
    this.emit('return', e);
  }

  capture(e, T, A, D) {
    T.owner = A.id;
    this.invalidateOwn(A.id, D.id);
    for (const k of UNIT_KEYS) A.units[k] += e.units[k];
    e.units = { inf: 0, tank: 0, jet: 0, ship: 0, missile: 0 };
    e.state = 'done';
    A.coastal = A.coastal || T.coastal;
    this.recalcCap(A); this.recalcCap(D);
    this.touchWar(A, D);
    if (A.isPlayer) { this.stats.captured++; if (e.kind === 'sea') this.stats.seaCaps = (this.stats.seaCaps || 0) + 1; }
    if (D.isPlayer) this.lastLoss = { t: T.name, by: A.id, day: this.day }; // 결과 화면 «패배 원인» 한 줄용
    if (D.isPlayer) this.stats.lost++;
    this.emit('capture', { t: T, from: D, to: A, kind: e.kind });
    this.log(`🚩 ${A.flag} ${josa(A.name, '이가')} ${josa(T.name, '을를')} 점령했습니다`, A.isPlayer ? 'mine' : D.isPlayer ? 'danger' : '', { x: T.cx, z: T.cy });
    const left = this.owned(D.id);
    if (!left.length) {
      D.alive = false;
      if (A.isPlayer) { this.stats.eliminated++; if (T.idx === D.capital) this.stats.capitals++; }
      this.log(`☠️ ${D.flag} ${josa(D.name, '이가')} 멸망했습니다`, D.isPlayer ? 'danger' : 'big');
      A.gold += D.gold; D.gold = 0;
      for (const [k, w] of this.wars) if (w.a === D.id || w.b === D.id) { this.wars.delete(k); this.emit('peace', w); }
      this.emit('eliminated', D);
    } else if (T.idx === D.capital) {
      if (A.isPlayer) this.stats.capitals++;
      D.capital = left.sort((a, b) => b.gdp - a.gdp)[0].idx;
      const loot = D.gold * 0.5; D.gold -= loot; A.gold += loot;
      this.log(`🏛️ ${D.name} 수도가 함락되어 ${josa(this.territories[D.capital].name, '으로')} 천도`, 'big');
      this.emit('capital', D);
    }
  }

  // ---------- 저장 / 불러오기 ----------
  serialize() {
    const nations = {};
    const units = new Map();
    for (const e of this.expeditions) { const u = units.get(e.owner) || {}; for (const k of UNIT_KEYS) u[k] = (u[k] || 0) + e.units[k]; units.set(e.owner, u); } // 이동 중 병력은 본국으로 복귀 처리
    for (const n of this.nations.values()) {
      const u = { ...n.units }; const add = units.get(n.id); if (add) for (const k of UNIT_KEYS) u[k] += add[k];
      nations[n.id] = { gold: Math.round(n.gold), units: u, alive: n.alive, capital: n.capital, bal: n.bal, hostile: [...n.hostile], coastal: n.coastal, upg: n.upg, capBonus: n.capBonus, tech: n.tech };
    }
    return { v: 1, savedAt: Date.now(), opts: { player: this.opts.player, aggr: this.opts.aggr, playerFocus: this.opts.playerFocus, autoPlayer: !!this.opts.autoPlayer, balance: this.opts.balance, diff: this.opts.diff, perk: this.opts.perk, scen: this.opts.scen, dipMult: this.opts.dipMult },
      goals: this.goals, practice: !!this.practice, lastLoss: this.lastLoss,
      missions: this.missions, truces: [...this.truces], t: this.t, day: this.day, owners: this.territories.map((t) => t.owner), wars: [...this.wars.values()], nations, stats: this.stats };
  }
  restore(s) {
    this.t = s.t; this.day = s.day; this.peace = 0;
    s.owners.forEach((o, i) => { if (this.territories[i]) this.territories[i].owner = o; });
    this.invalidateOwn();
    // 안정성 회차(12-10): 저장본 값이 빠졌거나 숫자가 아니면 기본값으로 (전엔 units가 없는 나라 하나로 매 프레임 예외, 자금 NaN이 화면에 그대로 나옴)
    const num = (v, def, min = -Infinity) => (typeof v === 'number' && Number.isFinite(v) && v >= min ? v : def);
    for (const [id, d] of Object.entries(s.nations || {})) {
      const n = this.nations.get(id); if (!n || !d || typeof d !== 'object') continue;
      const units = {}; for (const k of UNIT_KEYS) units[k] = num(d.units?.[k], 0, 0);
      const upg = { cap: Math.min(UPGRADES.cap.max, num(d.upg?.cap, 0, 0)), tech: Math.min(UPGRADES.tech.max, num(d.upg?.tech, 0, 0)) };
      const bal = { ...DEFAULT_BAL }; for (const k in bal) bal[k] = num(d.bal?.[k], bal[k], 0);
      Object.assign(n, { gold: num(d.gold, n.gold, 0), units, alive: d.alive !== false, capital: d.capital, bal, hostile: new Map(Array.isArray(d.hostile) ? d.hostile.filter((h) => Array.isArray(h) && this.nations.has(h[0])) : []), coastal: !!d.coastal, busy: 0, upg, capBonus: num(d.capBonus, 0, 0), tech: num(d.tech, n.tech, 0.01) });
    }
    // 땅과 생사·수도가 어긋난 저장본 바로잡기: 땅이 없으면 멸망, (옛 판의 «멸망했는데 땅이 남은 나라»는) 땅이 있으면 살아 있음, 수도는 자기 땅이어야 함
    for (const n of this.nations.values()) {
      const mine = this.owned(n.id);
      n.alive = mine.length > 0;
      if (n.alive && this.territories[n.capital]?.owner !== n.id) n.capital = [...mine].sort((a, b) => b.gdp - a.gdp)[0].idx;
      if (n.alive) n.coastal = n.coastal || mine.some((t) => t.coastal);
    }
    this.wars = new Map((Array.isArray(s.wars) ? s.wars : []).filter((w) => w && this.nations.get(w.a)?.alive && this.nations.get(w.b)?.alive && w.a !== w.b).map((w) => [this.warKey(w.a, w.b), { a: w.a, b: w.b, since: num(w.since, this.day), last: num(w.last, this.day) }]));
    this.truces = new Map((Array.isArray(s.truces) ? s.truces : []).filter((x) => Array.isArray(x) && typeof x[0] === 'string' && Number.isFinite(x[1])));
    for (const [k, v] of Object.entries(s.stats && typeof s.stats === 'object' ? s.stats : {})) if (Number.isFinite(v)) this.stats[k] = v;
    this.missions = s.missions && Number.isInteger(s.missions.i) && s.missions.i >= 0 ? s.missions : undefined; // 깨졌으면 작전 목표를 지금 상태에서 다시 맞춤(campaign.js)
    this.goals = s.goals && typeof s.goals === 'object' ? s.goals : null; this.practice = !!s.practice; this.lastLoss = s.lastLoss && typeof s.lastLoss === 'object' ? s.lastLoss : null; // 옛 저장(1.2.x)에는 없음 → 기본값
    for (const n of this.nations.values()) this.recalcCap(n);
  }

  // ---------- 전쟁 상태 ----------
  warKey(a, b) { return a < b ? a + '|' + b : b + '|' + a; }
  atWar(a, b) { return this.wars.has(this.warKey(a, b)); }
  touchWar(A, D) {
    const k = this.warKey(A.id, D.id);
    const w = this.wars.get(k);
    if (w) { w.last = this.day; return; }
    const nw = { a: A.id, b: D.id, since: this.day, last: this.day };
    this.wars.set(k, nw);
    this.log(`⚔️ ${A.flag} ${josa(A.name, '이가')} ${D.flag} ${D.name}에 선전포고했습니다`, A.isPlayer || D.isPlayer ? 'danger' : 'war', this.warAt(A, D));
    this.emit('war', nw);
  }
  warAt(A, D) { const t = this.territories[D.capital]; return { x: t.cx, z: t.cy }; }
  // 90일 동안 싸움이 없으면 휴전
  checkPeace() {
    for (const [k, d] of this.truces) if (this.day >= d) { this.truces.delete(k); const [a, b] = k.split('|'); const A = this.nations.get(a), B = this.nations.get(b); if (A?.alive && B?.alive && (A.isPlayer || B.isPlayer)) this.log(`⚔️ ${A.flag} ${josa(A.name, '과와')} ${B.flag} ${B.name}의 휴전이 끝났습니다`, 'war'); }
    for (const [k, w] of this.wars) {
      if (this.day - w.last < 90) continue;
      if (this.expeditions.some((e) => (e.owner === w.a && e.defender === w.b) || (e.owner === w.b && e.defender === w.a))) continue;
      this.wars.delete(k);
      const A = this.nations.get(w.a), B = this.nations.get(w.b);
      this.log(`🕊️ ${A.flag} ${josa(A.name, '과와')} ${B.flag} ${josa(B.name, '이가')} 휴전했습니다`, '');
      this.emit('peace', w);
    }
  }

  // ---------- 외교 (8회차: 중반 벽 — 군사 말고 다른 길) ----------
  truceLeft(a, b) { const d = this.truces.get(this.warKey(a, b)); return d == null ? 0 : Math.max(0, d - this.day); }
  milPow(n) { return this.armyPow(n) * n.tech * n.bal.atk; }
  // 휴전 제안: 전쟁 중인 나라에 돈을 주고 120일 동안 서로 공격하지 않기로 함. 상대가 셀수록 비쌈
  truceCost(me, D) { return Math.round((60 + this.own(D.id).gdp * 0.04) * Math.min(4, Math.max(0.5, this.milPow(D) / Math.max(1, this.milPow(me)))) * personaTruce(D.persona) * this.dipMult(me)); }
  dipMult(me) { return me.isPlayer ? (this.opts.dipMult || 1) : 1; } // 개전 특전 «외교 인맥»: 휴전·편입 비용 ×0.85
  truceInfo(meId, dId) {
    const me = this.nations.get(meId), D = this.nations.get(dId);
    if (!me?.alive || !D?.alive || meId === dId) return { ok: false, why: '' };
    const left = this.truceLeft(meId, dId);
    if (left > 0) return { ok: false, why: `휴전 중 · ${Math.ceil(left)}일 남음` };
    if (!this.atWar(meId, dId)) return { ok: false, why: '전쟁 중이 아님' };
    const cost = this.truceCost(me, D);
    return { ok: me.gold >= cost, cost, why: me.gold >= cost ? `${cost} 금 · 120일` : `${cost} 금 필요` };
  }
  offerTruce(meId, dId) {
    const info = this.truceInfo(meId, dId); if (!info.ok) return false;
    const me = this.nations.get(meId), D = this.nations.get(dId);
    me.gold -= info.cost; D.gold += info.cost;
    const k = this.warKey(meId, dId);
    const w = this.wars.get(k); this.wars.delete(k);
    this.truces.set(k, this.day + 120);
    me.hostile.delete(dId); D.hostile.delete(meId);
    for (const e of this.expeditions) if (e.state !== 'done' && e.state !== 'return' && ((e.owner === meId && e.defender === dId) || (e.owner === dId && e.defender === meId) || (e.owner === dId && this.territories[e.target].owner === meId) || (e.owner === meId && this.territories[e.target].owner === dId))) this.returnHome(e);
    if (me.isPlayer) this.stats.truces = (this.stats.truces || 0) + 1;
    this.log(`🕊️ ${me.flag} ${josa(me.name, '과와')} ${D.flag} ${josa(D.name, '이가')} 120일 휴전에 합의했습니다`, me.isPlayer ? 'good' : '', this.warAt(me, D));
    this.emit('peace', w || { a: meId, b: dId });
    this.emit('truce', { me, D, cost: info.cost });
    return true;
  }
  // 항복 권고(평화 병합): 우리 군사력이 3배 이상이고 경제가 우리 절반을 넘지 않는 가까운 나라(수도가 전투기 반경 안)를 돈으로 통째로 편입
  annexCost(me, D) { return Math.round((300 + this.owned(D.id).length * 30 + this.own(D.id).gdp * 2.5 + D.gold) * this.dipMult(me)); }
  annexInfo(meId, dId) {
    const me = this.nations.get(meId), D = this.nations.get(dId);
    if (!me?.alive || !D?.alive || meId === dId) return { ok: false, why: '' };
    const mine = this.owned(meId), theirs = this.owned(dId);
    if (!theirs.length) return { ok: false, why: '' };
    const c = this.territories[D.capital]; // 외교는 국경이 아니어도 됨: 상대 수도가 우리 땅에서 전투기 작전 반경 안이면 압박이 닿음
    if (!mine.some((m) => Math.hypot(m.cx - c.cx, m.cy - c.cy) <= AIR_RANGE)) return { ok: false, why: '너무 멀어 압박이 닿지 않음' };
    const ratio = this.milPow(me) / Math.max(1, this.milPow(D));
    if (this.own(dId).gdp > this.own(meId).gdp * 0.5) return { ok: false, why: '상대 경제가 너무 큼' };
    if (ratio < 3) return { ok: false, why: `군사력 3배 필요 (지금 ${ratio.toFixed(1)}배)` };
    const cost = this.annexCost(me, D);
    return { ok: me.gold >= cost, cost, ratio, why: me.gold >= cost ? `${cost} 금 · 지방 ${theirs.length}곳` : `${cost} 금 필요` };
  }
  annex(meId, dId) {
    const info = this.annexInfo(meId, dId); if (!info.ok) return false;
    const me = this.nations.get(meId), D = this.nations.get(dId);
    me.gold -= info.cost;
    const list = [...this.owned(dId)];
    for (const e of this.expeditions) if (e.state !== 'done' && (e.owner === dId || this.territories[e.target].owner === dId)) { if (e.owner === dId) e.state = 'done'; else this.returnHome(e); }
    for (const t of list) { t.owner = meId; me.coastal = me.coastal || t.coastal; }
    for (const k of UNIT_KEYS) { me.units[k] += Math.floor(D.units[k] * 0.5); D.units[k] = 0; } // 항복한 군대 절반이 합류 (한도 넘으면 새로 못 뽑을 뿐)
    this.invalidateOwn(meId, dId);
    this.recalcCap(me);
    D.alive = false; D.gold = 0;
    for (const [k, w] of this.wars) if (w.a === dId || w.b === dId) { this.wars.delete(k); this.emit('peace', w); }
    if (me.isPlayer) { this.stats.captured += list.length; this.stats.eliminated++; this.stats.annexed = (this.stats.annexed || 0) + 1; }
    this.log(`🏛️ ${D.flag} ${josa(D.name, '이가')} 항복하고 ${me.flag} ${me.name}에 편입되었습니다 (지방 ${list.length}곳)`, me.isPlayer ? 'mine' : 'big', this.warAt(me, D));
    this.emit('annex', { list, from: D, to: me, cost: info.cost });
    this.emit('eliminated', D);
    return true;
  }

  // ---------- AI ----------
  ai(n, dt) {
    n.nextBuild -= dt; n.nextAI -= dt;
    if (n.nextBuild <= 0) {
      n.nextBuild = rand(1, 2.5);
      const w = n.coastal ? [['inf', 0.32], ['tank', 0.3], ['jet', 0.16], ['ship', 0.14], ['missile', 0.08]] : [['inf', 0.42], ['tank', 0.34], ['jet', 0.16], ['missile', 0.08]];
      for (let i = 0; i < 6 && n.gold > 8; i++) {
        let r = Math.random(), k = 'inf';
        for (const [kk, p] of w) { if ((r -= p) <= 0) { k = kk; break; } }
        if (k === 'missile' && n.tech < 0.8) k = 'tank';
        if (!this.buy(n.id, k, Math.max(1, Math.floor(n.gold / UNITS[k].cost / 3)))) break;
      }
    }
    if (n.nextAI > 0) return;
    n.nextAI = rand(5, 12);
    if (n.gold > 8 * upgradeCost(n, 'cap')) this.upgrade(n.id, 'cap'); // AI도 돈이 많이 쌓이면 한도를 늘림 (플레이어보다 느리게)
    if (this.t < this.peace || n.busy > 0) return;
    if (this.expeditions.length > 60) return;
    const aggr = this.opts.aggr * n.bal.aggr * personaAggr(n.persona); // 성향 배수 (personas.js의 PERSONA_AFFECTS_AI=false면 1)
    const angry = [...n.hostile.entries()].sort((a, b) => b[1] - a[1])[0];
    // 미사일 보복
    if (angry && n.units.missile >= 1 && Math.random() < 0.3 * aggr) {
      const foe = this.nations.get(angry[0]);
      if (foe?.alive && !this.truceLeft(n.id, foe.id)) {
        const t = this.territories[foe.capital];
        if (this.options(n.id, t.idx).missile) { this.launch(n.id, t.idx, 'missile', 0.3); return; }
      }
    }
    if (Math.random() > 0.12 * aggr) return;
    const mine = this.owned(n.id);
    const myGround = this.power(n.units, (u) => u.cls === 'ground') * n.tech * n.bal.atk;
    let best = null, bestScore = 0;
    const seen = new Set();
    for (const m of mine) {
      for (const j of [...m.land, ...(n.units.ship >= 1 ? m.sea : [])]) {
        if (seen.has(j)) continue; seen.add(j);
        const t = this.territories[j];
        if (t.owner === n.id) continue;
        const D = this.nations.get(t.owner);
        if (this.truces.size && this.truceLeft(n.id, D.id) > 0) continue;
        const kind = m.land.includes(j) ? 'land' : 'sea';
        const send = kind === 'land' ? myGround * 0.7 : Math.min(myGround * 0.6, n.units.ship * 0.6 * 12 + n.units.ship * 0.6 * 8);
        const ratio = send / (this.defensePower(D, t) + 1);
        let score = ratio * (1 + (n.hostile.get(D.id) || 0) * 0.3) * (0.6 + t.gdp / 500) * (this.atWar(n.id, D.id) ? 1.8 : 1);
        if (D.isPlayer) score *= this.opts.playerFocus ?? 1;
        if (ratio > 1.8 / Math.max(0.3, aggr) && score > bestScore) { bestScore = score; best = [j, kind]; }
      }
    }
    if (best) this.launch(n.id, best[0], best[1], 0.7);
    else if (n.units.jet >= 3 && angry && Math.random() < 0.3 * aggr) {
      const foe = this.nations.get(angry[0]);
      if (foe?.alive && !this.truceLeft(n.id, foe.id)) { const t = this.territories[foe.capital]; if (this.options(n.id, t.idx).air) this.launch(n.id, t.idx, 'air', 0.5); }
    }
  }
}

function nearest(list, T) {
  let b = list[0], bd = Infinity;
  for (const m of list) { const d = dist(m, T); if (d < bd) { bd = d; b = m; } }
  return b;
}
