// 가상 지도자 «성향» 데이터 — 순수 데이터(화면·DOM 없음). 규칙(game.js)과 화면(portraits.js·ui.js)이 함께 씀
// 실제 나라의 정치 성향을 흉내 내지 않음: 군사력·경제력 수치와 나라 코드 해시로만 정함. 개인 이름 없음(직함 + 별칭)

// 결정 거리 2: 성향이 AI 호전성·휴전 비용을 실제로 바꿀지. false로 두면 성향은 표시만 하고 규칙은 1.2.7과 같음
export const PERSONA_AFFECTS_AI = true;

export const PERSONAS = {
  iron: {
    title: '원수', epithets: ['강철 손의', '포화 속의', '무쇠 군화의', '천둥 포대의', '굽히지 않는'], aggr: 1.3, truce: 1.1,
    lines: {
      neutral: '국경은 지도가 아니라 군화가 정한다.',
      war: '후퇴는 없다. 마지막 포탄까지 쏜다.',
      truce: '휴전은 재장전하는 시간일 뿐이다.',
      weak: '…그대의 군세는 인정하지. 지금은.',
      strong: '그 병력으로 내 앞에 서겠다는 건가?',
    },
  },
  zealot: {
    title: '정복 군주', epithets: ['붉은 깃발의', '끝없는 야망의', '새벽 진군의', '타오르는 왕관의', '지평선을 삼키는'], aggr: 1.5, truce: 1.25,
    lines: {
      neutral: '세계는 하나의 깃발 아래 놓여야 한다. 내 깃발 아래.',
      war: '그대의 수도에 내 깃발이 오를 것이다!',
      truce: '숨을 고르라. 다음 진군은 더 멀리 간다.',
      weak: '오늘은 물러서지만 야망은 꺾이지 않는다.',
      strong: '작은 나라여, 길을 비켜라.',
    },
  },
  fox: {
    title: '재상', epithets: ['은빛 혀의', '천 개의 약속의', '미소 짓는', '장막 뒤의', '세 수 앞을 보는'], aggr: 0.8, truce: 0.8,
    lines: {
      neutral: '전쟁은 비쌉니다. 말로 풀 수 있는 일이 많지요.',
      war: '이 전쟁, 서로에게 손해 아니겠습니까?',
      truce: '현명한 선택이었습니다. 약속은 지키지요. 당분간은.',
      weak: '귀국과는 오래 우호를 나누고 싶군요.',
      strong: '충고 하나 드리지요. 친구를 가려 사귀십시오.',
    },
  },
  merchant: {
    title: '총독', epithets: ['금고지기', '저울을 든', '항구의 주인', '장부를 쥔', '황금 인장의'], aggr: 0.7, truce: 0.9,
    lines: {
      neutral: '포탄 한 발이면 빵이 백 덩이인데.',
      war: '이 전쟁의 청구서는 누가 냅니까?',
      truce: '평화는 언제나 남는 장사입니다.',
      weak: '값만 맞는다면야… 이야기를 들어 보지요.',
      strong: '우리 금고는 그쪽 군대보다 오래 버팁니다.',
    },
  },
  guardian: {
    title: '수호경', epithets: ['성벽의', '잠들지 않는', '등불을 지키는', '방패를 든', '마지막 관문의'], aggr: 0.6, truce: 0.9,
    lines: {
      neutral: '우리는 남의 땅을 탐하지 않는다. 우리 땅도 내주지 않는다.',
      war: '한 뼘도 내주지 않겠다.',
      truce: '칼을 거두면 우리도 거둔다.',
      weak: '백성만은 다치지 않게 해 주시오.',
      strong: '성벽 앞에서 돌아가라. 그것이 서로에게 좋다.',
    },
  },
  gambler: {
    title: '집정관', epithets: ['주사위를 쥔', '바람을 읽는', '판을 뒤집는', '마지막 패의', '웃으며 거는'], aggr: 1.0, truce: 1.0,
    lines: {
      neutral: '판세는 아침저녁으로 바뀌지. 그래서 재미있는 거야.',
      war: '한번 걸어 봤지. 패는 아직 남았어.',
      truce: '좋아, 이번 판은 비긴 걸로 하지.',
      weak: '센 쪽에 거는 게 내 방식이라서.',
      strong: '지금 나한테 걸면 배당이 좋을 텐데?',
    },
  },
};
export const PERSONA_IDS = Object.keys(PERSONAS);

// 문자열 → 32비트 해시 (FNV-1a + 섞기). 같은 나라 코드는 언제나 같은 값
export function hash(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); h ^= h >>> 15;
  return h >>> 0;
}

// 성향 배정: 군사력이 크면 원수·정복 군주 쪽, 경제는 큰데 군사력이 작으면 총독·재상 쪽, 나머지는 해시 가중치
const POOL = ['guardian', 'guardian', 'gambler', 'gambler', 'gambler', 'merchant', 'merchant', 'fox', 'fox', 'iron', 'iron', 'zealot', 'zealot'];
export function personaOf(id, mil = 0, gdp = 0) {
  const h = hash('p:' + id);
  if (mil >= 60) return h % 5 < 3 ? 'iron' : 'zealot';
  if (gdp >= 500 && mil < 45) return h % 5 < 3 ? 'merchant' : 'fox';
  return POOL[h % POOL.length];
}
export const personaData = (n) => PERSONAS[n?.persona] || PERSONAS[personaOf(n?.id || '', n?.mil, n?.gdp)];
// «강철 손의 원수» — 별칭 5개 중 하나는 나라 코드 해시로 고정
export function leaderTitle(n) {
  const p = personaData(n);
  return `${p.epithets[hash('e:' + n.id) % p.epithets.length]} ${p.title}`;
}
// 규칙에 쓰는 배수 (스위치가 꺼져 있으면 언제나 1)
export const personaAggr = (pid) => (PERSONA_AFFECTS_AI && PERSONAS[pid]?.aggr) || 1;
export const personaTruce = (pid) => (PERSONA_AFFECTS_AI && PERSONAS[pid]?.truce) || 1;
// 정보 창 대사 상황: 휴전 중 > 전쟁 중 > 우리 군사력 3배↑(weak) > 우리가 약함(strong) > 중립
export function personaLine(n, mood) { return personaData(n).lines[mood] || personaData(n).lines.neutral; }
