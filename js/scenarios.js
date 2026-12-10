// 시나리오 5종: 정해진 밸런스로 시작하는 판. 기존 opts.balance 구조를 그대로 씀(규칙 추가 없음)
// 정해진 조건이라 연습 판이 아님(전공·업적 인정). 클리어 = 국가 과업 ★ 3개. 수치는 추정(사람 시험 전)
// players: 고를 수 있는 나라(없으면 아무 나라), build(world, nationList, player) → { balance, gold }
const neighborsOf = (world, id) => {
  const out = new Set();
  const nid = (ci) => { const c = world.countries[ci]; return c.sov || c.a2; };
  world.provinces.forEach((p) => { if (nid(p.c) !== id) return; for (const j of p.land || []) { const o = nid(world.provinces[j].c); if (o !== id) out.add(o); } });
  return [...out];
};

export const SCENARIOS = [
  {
    id: 'peninsula', name: '한반도 위기', players: ['KR'], diff: 'hard',
    desc: '북쪽 이웃이 병력을 1.5배로 불리고 호시탐탐 남쪽을 노립니다. 버티고, 밀어내고, 통일하십시오.',
    build: () => ({ balance: { KP: { troops: 1.5, aggr: 2.5 } }, gold: 0 }),
  },
  {
    id: 'underdog', name: '약소국의 반란', players: null, diff: 'normal',
    desc: '작은 나라들이 모두 병력 2배·방어 1.8배로 무장했습니다. 강대국으로 하면 가시밭, 약소국으로 하면 기회입니다.',
    build: (world, list) => { const balance = {}; for (const n of list) if (n.gdp < 150) balance[n.id] = { troops: 2, def: 1.8 }; return { balance, gold: 0 }; },
  },
  {
    id: 'powers', name: '열강의 시대', players: null, diff: 'hard',
    desc: '경제 상위 10개국이 일제히 팽창에 나섭니다(호전성 2배). 고래 싸움 속에서 살아남으십시오.',
    build: (world, list) => { const balance = {}; for (const n of list.slice(0, 10)) balance[n.id] = { aggr: 2 }; return { balance, gold: 0 }; },
  },
  {
    id: 'islands', name: '섬나라 제국', players: ['JP', 'GB'], diff: 'normal',
    desc: '바다가 성벽이자 길입니다. 넉넉한 군자금(+2,000)으로 함대를 만들어 대륙에 상륙하십시오.',
    build: () => ({ balance: {}, gold: 2000 }),
  },
  {
    id: 'alone', name: '홀로 서기', players: null, diff: 'hard',
    desc: '우리 경제는 1.5배로 튼튼하지만, 국경을 맞댄 이웃이 모두 적대적입니다(호전성 2배).',
    build: (world, list, player) => { const balance = { [player]: { eco: 1.5 } }; for (const id of neighborsOf(world, player)) balance[id] = { aggr: 2 }; return { balance, gold: 0 }; },
  },
];
export const scenarioOf = (id) => SCENARIOS.find((s) => s.id === id) || null;
