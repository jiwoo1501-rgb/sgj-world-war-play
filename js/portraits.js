// 초상 생성기: 참모 4명(표정 3종)과 나라별 가상 지도자 메달, 계급장 — 전부 코드 안에서 조립하는 오리지널 SVG
// 외부 그림·사진 없음. 실존 인물 표(leaders.js)를 쓰지 않음. 같은 입력은 언제나 같은 그림(문자열 캐시)
// 규칙: viewBox 96, 외곽선 #0b1118 2.5·둥근 끝, 평면 색 + 오른쪽 반 어두운 면 한 단, 금테는 index.html의 #ig-gold 재사용
import { hash, personaOf } from './personas.js';

export const ADVISORS = {
  gen: { name: '바렌 도르크', role: '참모총장', color: '#c0503c' },
  dip: { name: '세리 아말', role: '외교수석', color: '#4a8fd6' },
  fin: { name: '미로 탄', role: '재무장관', color: '#d9a93a' },
  spy: { name: '녹스', role: '정보국장', color: '#7d6bd1' },
};

const O = '#0b1118';
const ST = `stroke="${O}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"`;
const st = (w) => `stroke="${O}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;
const line = (d, w = 2.2, extra = '') => `<path d="${d}" fill="none" ${st(w)} ${extra}/>`;

// 여러 초상이 함께 쓰는 그라데이션·자르기 틀은 한 번만 문서에 넣음 (크기 0인 svg — display:none이면 일부 브라우저에서 참조가 끊김)
let defsDone = false;
function ensureDefs() {
  if (defsDone || typeof document === 'undefined') return;
  defsDone = true;
  const bg = (id, a, b) => `<radialGradient id="pg-bg-${id}" cx=".32" cy=".24" r=".95"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></radialGradient>`;
  const el = document.createElement('div');
  el.innerHTML = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
    <clipPath id="pg-clip"><circle cx="48" cy="48" r="43"/></clipPath>
    <clipPath id="pg-right"><rect x="48" y="0" width="48" height="96"/></clipPath>
    ${bg('gen', '#d8705a', '#5a1f18')}${bg('dip', '#74b2ee', '#173a66')}${bg('fin', '#f0c860', '#6e4c10')}${bg('spy', '#9d8de6', '#2a2160')}
    <radialGradient id="pg-hl" cx=".3" cy=".22" r=".9"><stop offset="0" stop-color="#fff" stop-opacity=".38"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".34"/></radialGradient>
    <linearGradient id="pg-shade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0a0818" stop-opacity=".72"/><stop offset=".5" stop-color="#0a0818" stop-opacity=".5"/><stop offset=".62" stop-color="#0a0818" stop-opacity="0"/></linearGradient>
  </defs></svg>`;
  (document.body || document.documentElement).appendChild(el.firstChild);
}

// ---------- 공통 부품 ----------
const FACE = {
  square: 'M33 37c0-10 6-16 15-16s15 6 15 16v9c0 6-3 10-7 13l-3 2.200c-3 2-7 2-10 0L40 59c-4-3-7-7-7-13z',
  slim: 'M34 38c0-10.500 5.500-17 14-17s14 6.500 14 17v7c0 7.500-4 12.500-8.500 15.500-3.400 2.200-7.600 2.200-11 0C38 57.500 34 52.500 34 45z',
  round: 'M32 40c0-11 6.500-18 16-18s16 7 16 18v5c0 10-7 17-16 17s-16-7-16-17z',
};
const SHOULDERS = 'M6 100c0-16 8-25 23-28l11-3.500h16L67 72c15 3 23 12 23 28z';
const NECK = 'M41.500 53h13v14c0 3-3 5-6.500 5s-6.500-2-6.500-5z';
const frame = (size, bg, body, cls = '') => `<svg class="pt ${cls}" viewBox="0 0 96 96" width="${size}" height="${size}" aria-hidden="true" focusable="false">${bg}<g clip-path="url(#pg-clip)">${body}</g><circle cx="48" cy="48" r="44.500" fill="none" stroke="url(#ig-gold)" stroke-width="4.200"/><circle cx="48" cy="48" r="46.900" fill="none" stroke="${O}" stroke-width="1.400"/><circle cx="48" cy="48" r="42.200" fill="none" stroke="${O}" stroke-width="1" opacity=".7"/></svg>`;
// 얼굴 + 오른쪽 반 그늘
const faceLayer = (d, fill, shade = 0.2) => `<path d="${d}" fill="${fill}" ${ST}/><path d="${d}" fill="#000" opacity="${shade}" clip-path="url(#pg-right)"/>`;

// 표정: 눈썹·눈·입만 바뀜. ey 눈 높이, by 눈썹 높이, my 입 높이
function eyes(mood, ey, col = O, glow = false) {
  if (glow) { // 정보국장: 그늘 속 청록 눈빛
    const ry = mood === 's' ? 1.300 : mood === 'h' ? 1.900 : 2.200;
    return [41.500, 54.500].map((x) => `<ellipse cx="${x}" cy="${ey}" rx="4.600" ry="${ry + 2.200}" fill="${col}" opacity=".28"/><ellipse cx="${x}" cy="${ey}" rx="2.600" ry="${ry}" fill="${col}"/><circle cx="${x + 0.700}" cy="${ey - 0.500}" r=".8" fill="#fff"/>`).join('');
  }
  if (mood === 'h') return line(`M38.600 ${ey + 1.200}q2.900-4.200 5.800 0`, 2.400) + line(`M51.600 ${ey + 1.200}q2.900-4.200 5.800 0`, 2.400);
  const ry = mood === 's' ? 1.700 : 2.400;
  return [41.500, 54.500].map((x) => `<ellipse cx="${x}" cy="${ey}" rx="2.300" ry="${ry}" fill="${col}"/><circle cx="${x + 0.800}" cy="${ey - 0.800}" r=".8" fill="#fff"/>`).join('');
}
function brows(mood, by, col = O, w = 2.400) {
  const p = (d) => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round"/>`;
  if (mood === 'h') return p(`M37 ${by - 1.500}q4.500-3.200 9-.6`) + p(`M50 ${by - 2.100}q4.500-2.600 9 .6`);
  if (mood === 's') return p(`M37 ${by - 2.200}l9 3.400`) + p(`M59 ${by - 2.200}l-9 3.400`);
  return p(`M37.200 ${by}q4.300-1.800 8.600-.2`) + p(`M50.200 ${by - 0.200}q4.300-1.600 8.600 .2`);
}
function mouth(mood, my, lip = '#7a2b2b') {
  if (mood === 'h') return `<path d="M42 ${my - 1.500}q6 7.500 12 0z" fill="#fff" ${st(2)}/><path d="M44.200 ${my + 1.600}q3.800 2.600 7.600 0" fill="none" stroke="${lip}" stroke-width="1.400" stroke-linecap="round" opacity=".7"/>`;
  if (mood === 's') return line(`M43.500 ${my + 1.200}q4.500-3 9 0`, 2.200);
  return line(`M43.500 ${my}q4.500 1.800 9 0`, 2.200);
}
const nose = (ey) => `<path d="M48.800 ${ey + 2.500}v5h-2.600" fill="none" ${st(1.700)} opacity=".5"/>`;
const blush = (ey) => `<ellipse cx="37.300" cy="${ey + 6.500}" rx="3.200" ry="2" fill="#ff6f5e" opacity=".3"/><ellipse cx="58.700" cy="${ey + 6.500}" rx="3.200" ry="2" fill="#ff6f5e" opacity=".3"/>`;
const ears = (fill, y = 43) => `<ellipse cx="32.600" cy="${y}" rx="2.800" ry="4" fill="${fill}" ${ST}/><ellipse cx="63.400" cy="${y}" rx="2.800" ry="4" fill="${fill}" ${ST}/>`;

// ---------- 참모 4명 ----------
const BUILD = {
  // 바렌 도르크 대장 — 각진 턱, 회색 짧은 머리·콧수염, 왼쪽 눈썹 흉터, 올리브 제복·붉은 깃·금 견장
  gen(mood, small) {
    const skin = '#dba57c', ey = 42.500, by = 36.800;
    return `<path d="${SHOULDERS}" fill="#5d6a3c" ${ST}/><path d="${SHOULDERS}" fill="#000" opacity=".2" clip-path="url(#pg-right)"/>
      <path d="M48 72v28" ${st(1.600)} opacity=".55"/>
      ${small ? '' : `<path d="M9 79l17-7.500 3 6.500-17 8z" fill="url(#ig-gold)" ${st(2)}/><path d="M87 79l-17-7.500-3 6.500 17 8z" fill="url(#ig-gold)" ${st(2)}/><circle cx="48" cy="82" r="2" fill="url(#ig-gold)" ${st(1.200)}/><circle cx="48" cy="90.500" r="2" fill="url(#ig-gold)" ${st(1.200)}/><path d="M26 84h10v5H26z" fill="#c0503c" ${st(1.400)}/><path d="M29.300 84v5M32.700 84v5" stroke="#f2d88f" stroke-width="1.400"/>`}
      <path d="${NECK}" fill="#c48e66" ${ST}/>
      <path d="M40.500 66l-6.500 4 7 9.500 7-7z" fill="#c0503c" ${ST}/><path d="M55.500 66l6.500 4-7 9.500-7-7z" fill="#a23f2e" ${ST}/>
      ${ears(skin)}${faceLayer(FACE.square, skin)}
      <path d="M31.300 39.500c-2.600-13.500 5-22.500 16.700-22.500s19.300 9 16.700 22.500l-2.900-6.500c-.9-3.400-2.900-5.100-5.800-5.600-5.200-.9-10.800-.9-16 0-2.900.5-4.900 2.200-5.800 5.600z" fill="#b4bbc1" ${ST}/><path d="M48 17c11.700 0 19.300 9 16.700 22.500l-2.900-6.500c-.9-3.400-2.900-5.100-5.800-5.600-2.600-.45-5.300-.7-8-.7z" fill="#000" opacity=".16"/>
      ${brows(mood, by, '#8f979e', 3)}${mood === 'h' ? blush(ey) : ''}${eyes(mood, ey)}${nose(ey)}
      <path d="M38.200 33.200l3.600 7.400" stroke="#9c4a3a" stroke-width="1.700" stroke-linecap="round"/>
      ${mood === 'h' ? '<path d="M43 55q5 4.500 10 0z" fill="#fff" ' + st(1.800) + '/>' : mood === 's' ? line('M44.300 56.800q3.700-1.800 7.400 0', 2) : line('M44.300 56.200h7.400', 2)}
      <path d="M39.500 52.200c2.200-3.400 6.300-3.800 8.500-1.400 2.200-2.400 6.300-2 8.500 1.400-2.800 2-5.700 2.200-8.500.7-2.800 1.500-5.700 1.300-8.500-.7z" fill="#d3d8dc" ${st(1.800)}/>`;
  },
  // 세리 아말 — 갸름한 얼굴, 짙은 남색 단발, 남색 정장·흰 깃, 은 비둘기 브로치
  dip(mood, small) {
    const skin = '#c58f68', ey = 43, by = 37.500;
    return `<path d="M28.500 50c-3.500-19 4.500-32.500 19.500-32.500S71 31 67.500 50c-.8 4.800-2.800 8-5.500 9.800-1.500-3-2-6.500-1.500-10.300h-25c.5 3.800 0 7.300-1.500 10.300-2.700-1.800-4.700-5-5.500-9.800z" fill="#27386b" ${ST}/>
      <path d="${SHOULDERS}" fill="#2c4480" ${ST}/><path d="${SHOULDERS}" fill="#000" opacity=".2" clip-path="url(#pg-right)"/>
      <path d="${NECK}" fill="#ad7a56" ${ST}/>
      <path d="M40 66.500l8 12.500 8-12.500-2.500-2.500h-11z" fill="#f4f7fa" ${ST}/>
      <path d="M40 66l-7.500 4.500L44 88l4-9z" fill="#22356a" ${ST}/><path d="M56 66l7.500 4.500L52 88l-4-9z" fill="#1b2a56" ${ST}/>
      ${small ? '' : `<path d="M22.500 84.500q5-.6 7.400-5.600 2.200 2.600 6.100 1.400-1.200 6.200-7.300 7.200-3.900.5-6.200-3z" fill="#e9eff5" ${st(1.500)}/><circle cx="33.200" cy="80.600" r=".8" fill="${O}"/>`}
      ${faceLayer(FACE.slim, skin)}
      <path d="M57 22.800c-9.500-4.200-21.500.2-23.900 12.700l.3 6c8.200-2.400 15.400-7.600 20.300-14.800 2.600 5.600 5.800 9.800 9.700 13.800.9-8.200-1.200-14.400-6.400-17.700z" fill="#2f4380" ${ST}/><path d="M53.700 26.700c2.600 5.600 5.800 9.800 9.700 13.800.9-8.200-1.200-14.400-6.400-17.700z" fill="#000" opacity=".2"/>
      <path d="M37.500 30q5.500-6 14-6.200" fill="none" stroke="#7f97da" stroke-width="1.700" stroke-linecap="round" opacity=".85"/>
      ${small ? '' : '<circle cx="33.500" cy="50.500" r="1.900" fill="url(#ig-gold)" ' + st(1) + '/><circle cx="62.500" cy="50.500" r="1.900" fill="url(#ig-gold)" ' + st(1) + '/>'}
      ${brows(mood, by, '#1a2548', 2.200)}${mood === 'h' ? blush(ey) : ''}${eyes(mood, ey)}
      ${mood === 'h' ? '' : `<path d="M37.800 ${ey - 2.200}l-1.800-1.200M58.200 ${ey - 2.200}l1.800-1.200" stroke="${O}" stroke-width="1.500" stroke-linecap="round"/>`}
      ${nose(ey)}${mood === 'h' ? '<path d="M42.500 52.500q5.500 6.500 11 0z" fill="#fff" stroke="#8a2f3a" stroke-width="2" stroke-linejoin="round"/>' : mood === 's' ? '<path d="M44 54.800q4-2.600 8 0" fill="none" stroke="#8a2f3a" stroke-width="2.400" stroke-linecap="round"/>' : '<path d="M43.800 53.600q4.200 2.400 8.400 0" fill="none" stroke="#8a2f3a" stroke-width="2.600" stroke-linecap="round"/>'}`;
  },
  // 미로 탄 — 둥근 얼굴, 둥근 금테 안경, 곱슬 갈색 머리, 녹색 조끼·금 넥타이, 금화 배지
  fin(mood, small) {
    const skin = '#f2c9a3', ey = 43.500, by = 35.500;
    return `<path d="M27 40c-3.500-3-3-8.500.5-10.500C26.500 23 31 19 36 19.800c2-5 9-6.500 12.500-2.800 4-3.700 11-2 12.500 3 5.500-.5 9.500 4 8.500 9.500 3.500 2.500 3.500 8-.5 10.500 1 4-1 7-4.500 7.500H31c-3.500-.5-5-3.500-4-7.500z" fill="#7a4a2a" ${ST}/>
      <path d="${SHOULDERS}" fill="#eef2f5" ${ST}/>
      <path d="M21 100V79l15-9.500L48 84l12-14.500L75 79v21z" fill="#2f7d57" ${ST}/><path d="M48 84l12-14.500L75 79v21H48z" fill="#000" opacity=".2"/>
      <path d="${NECK}" fill="#dcae86" ${ST}/>
      <path d="M40.500 66l7.500 9 7.500-9-2.500-2.500h-10z" fill="#fff" ${ST}/>
      <path d="M45.300 71.500h5.400l1.600 4-2.100 3 2.600 12.500-4.800 5-4.800-5 2.600-12.500-2.100-3z" fill="url(#ig-gold)" ${st(2)}/>
      ${small ? '' : `<circle cx="65.500" cy="88" r="4.600" fill="url(#ig-gold)" ${st(1.600)}/><path d="M65.500 85.600v4.800M63.700 88h3.600" stroke="#7a5a1e" stroke-width="1.300" stroke-linecap="round"/>`}
      ${ears(skin, 44)}${faceLayer(FACE.round, skin)}
      <path d="M33 35c.5-5.500 5-8 8.500-5.500 2-4.500 9-4.500 11.500-.2 3.500-2.800 8.500-.3 9.500 5.200-9.500-3-20-3-29.500.5z" fill="#8b5632" ${ST}/>
      ${brows(mood, by, '#5c3519', 2.400)}${mood === 'h' ? blush(ey + 1) : ''}
      <circle cx="41.300" cy="${ey}" r="6.300" fill="rgba(255,255,255,.2)" ${st(3.800)}/><circle cx="54.700" cy="${ey}" r="6.300" fill="rgba(255,255,255,.2)" ${st(3.800)}/>
      <circle cx="41.300" cy="${ey}" r="6.300" fill="none" stroke="#f0c45a" stroke-width="1.900"/><circle cx="54.700" cy="${ey}" r="6.300" fill="none" stroke="#f0c45a" stroke-width="1.900"/><path d="M47.500 ${ey - 0.800}h1" stroke="#f0c45a" stroke-width="2" stroke-linecap="round"/>
      ${eyes(mood, ey)}<path d="M48.600 ${ey + 4.500}q-1.800 3 .9 3.600" fill="none" ${st(1.600)} opacity=".5"/>
      ${mood === 'h' ? '<path d="M41.500 53.500q6.500 8.500 13 0z" fill="#fff" ' + st(2) + '/><path d="M44.500 57.200q3.500 2 7 0" fill="none" stroke="#c0503c" stroke-width="1.600" stroke-linecap="round"/>' : mood === 's' ? '<ellipse cx="48" cy="56" rx="2.600" ry="2.200" fill="#5a2018" ' + st(1.600) + '/>' : line('M43.500 54.500q4.500 3 9 0', 2.200)}
      ${mood === 's' && !small ? '<path d="M66 33.500c1.800 2.600 2.600 4.200 1.400 5.600-1.100 1.200-3 .5-3-1.300 0-1.200.8-2.400 1.600-4.300z" fill="#9fd8ff" ' + st(1.100) + '/>' : ''}`;
  },
  // 녹스 — 깃 세운 짙은 보라 코트, 한쪽 귀 헤드셋, 얼굴 위 절반 그늘, 청록 눈빛
  spy(mood, small) {
    const skin = '#dcc3b2', ey = 43.500, by = 38.200;
    return `<path d="${SHOULDERS}" fill="#3b2f6b" ${ST}/><path d="${SHOULDERS}" fill="#000" opacity=".22" clip-path="url(#pg-right)"/>
      <path d="${NECK}" fill="#17152a" ${ST}/><path d="M40 68.500h16l-2 9H42z" fill="#17152a" ${ST}/>
      <path d="M29.500 55.500L22 76l17.500 9.500 4.500-15z" fill="#4c3e8c" ${ST}/><path d="M66.500 55.500L74 76l-17.500 9.500-4.500-15z" fill="#3a2f70" ${ST}/>
      ${small ? '' : `<path d="M26 79.500l11 5.800" stroke="#8f80e0" stroke-width="1.500" stroke-linecap="round" opacity=".8"/><path d="M70 79.500l-11 5.800" stroke="#8f80e0" stroke-width="1.500" stroke-linecap="round" opacity=".5"/>`}
      ${faceLayer(FACE.slim, skin)}<path d="${FACE.slim}" fill="url(#pg-shade)"/>
      <path d="M32.600 40.500C32 28 38 19.500 48 19.500S64 28 63.400 40.500c-1.900-5.700-5-9-9.400-10.300-6.200 3.800-13.300 6.900-21.400 10.300z" fill="#1d1b2e" ${ST}/>
      <path d="M38.500 26.500q5-3.800 11-3.600" fill="none" stroke="#5a5582" stroke-width="1.500" stroke-linecap="round"/>
      ${small ? '' : `<path d="M30.500 41c-.5-15.500 6.500-25 17.500-25s18 9.500 17.500 25" fill="none" ${st(5.600)}/><path d="M30.500 41c-.5-15.500 6.500-25 17.500-25s18 9.500 17.500 25" fill="none" stroke="#4a4670" stroke-width="2.800" stroke-linecap="round"/>
      <rect x="61" y="37" width="8" height="13" rx="3.500" fill="#35315a" ${st(2)}/><circle cx="65" cy="43.500" r="1.600" fill="#59ead6"/>
      <path d="M64.500 50c.2 6.500-3.600 9.800-9.500 10.200" fill="none" ${st(3.400)}/><path d="M64.500 50c.2 6.500-3.600 9.800-9.500 10.200" fill="none" stroke="#4a4670" stroke-width="1.600" stroke-linecap="round"/><ellipse cx="54.300" cy="60.300" rx="2.600" ry="1.900" fill="#35315a" ${st(1.400)}/>`}
      ${brows(mood === 'h' ? 'n' : mood, by, '#0d0b18', 2.200)}${eyes(mood, ey, '#59ead6', true)}
      <path d="M48.800 ${ey + 3}v4.600h-2.400" fill="none" ${st(1.600)} opacity=".45"/>
      ${mood === 'h' ? line('M43.800 54.200q5.200 2.600 9.200-2', 2.200) : mood === 's' ? line('M44.200 54.800q3.800-1.600 7.600 0', 2.200) : line('M44.300 54.300h7.400', 2.200)}`;
  },
};

const cache = new Map();
// 참모 초상. mood: 'n' 보통 · 'h' 기쁨 · 's' 심각
export function advisorSvg(id, mood = 'n', size = 56) {
  if (!BUILD[id]) id = 'gen';
  if (!'nhs'.includes(mood)) mood = 'n';
  const key = `a|${id}|${mood}|${size}`;
  let s = cache.get(key);
  if (!s) {
    ensureDefs();
    s = frame(size, `<circle cx="48" cy="48" r="44" fill="url(#pg-bg-${id})"/>`, BUILD[id](mood, size <= 28), `pt-adv pt-${id}`);
    cache.set(key, s);
  }
  return s;
}

// ---------- 나라별 가상 지도자 메달 ----------
// 나라 색 바탕 위에 흰색·검정 투명도만으로 그린 흉상(주화·훈장 느낌). 부품은 나라 코드 해시로만 고름 — 나라에 맞춰 손보지 않음
const LF = 'rgba(255,238,221,.93)'; // 얼굴·귀: 나라 색이 회색·어두워도 얼굴이 잿빛으로 보이지 않게 따뜻한 상아색(재검 12-10)
const L1 = 'rgba(255,255,255,.84)', L2 = 'rgba(255,255,255,.55)', L3 = 'rgba(255,255,255,.3)', D1 = 'rgba(8,12,18,.5)', D2 = 'rgba(8,12,18,.78)';
const M_HAIR = [
  // 0 짧은 머리
  (c) => `<path d="M31.600 40c-2.600-13.500 4.800-22.500 16.400-22.500S67 26.500 64.400 40l-2.900-6.500c-8.500-3.800-18.500-3.800-27 0z" fill="${c}" ${ST}/>`,
  // 1 올림머리
  (c) => `<circle cx="48" cy="15" r="7.500" fill="${c}" ${ST}/><path d="M31.600 40C29.500 27 36.500 19 48 19s18.500 8 16.400 21c-3-7.500-8.500-11-16.400-11s-13.400 3.500-16.400 11z" fill="${c}" ${ST}/>`,
  // 2 단발 (뒷머리는 따로 먼저 그림)
  (c) => `<path d="M57 22.800c-9.500-4.200-21.500.2-23.900 12.700l.3 6c8.200-2.400 15.400-7.600 20.300-14.800 2.600 5.600 5.800 9.800 9.700 13.800.9-8.200-1.200-14.400-6.400-17.700z" fill="${c}" ${ST}/>`,
  // 3 민머리
  () => `<path d="M38 26q5-3.600 11-3" fill="none" stroke="#fff" stroke-width="1.800" stroke-linecap="round" opacity=".6"/>`,
  // 4 군모
  (c) => `<path d="M29 33.500C28 23 36.500 16.500 48 16.500S68 23 67 33.500z" fill="${c}" ${ST}/><path d="M29.500 32.500h37v5.500h-37z" fill="${L2}" ${ST}/><path d="M30 38h36l4.500 5.200c-13.500-3-31.500-3-45 0z" fill="${D2}" ${ST}/><circle cx="48" cy="25.500" r="3" fill="${L1}" ${st(1.400)}/>`,
  // 5 베레
  (c) => `<path d="M29.500 33c1.500-10.500 10.500-15.500 21.500-14.500 11.500 1 18 7 16 13.500-10.500-3.500-24-3.200-37.500 1z" fill="${c}" ${ST}/><path d="M57 18.500l2.500-3.500" ${st(2.200)}/>`,
];
const M_BEARD = [
  () => '',
  () => `<path d="M39.800 52.300c2.200-3.200 6-3.600 8.200-1.300 2.200-2.300 6-1.900 8.200 1.300-2.700 1.900-5.500 2.100-8.200.7-2.700 1.400-5.500 1.200-8.200-.7z" fill="${D2}" ${st(1.400)}/>`,
  () => `<path d="M33.800 46.500c1 9.500 6.200 16 14.200 16s13.200-6.500 14.200-16c-3.200 4.200-8 5.500-14.200 5.500s-11-1.300-14.200-5.500z" fill="${D2}" ${st(1.800)}/>`,
  () => `<path d="M43.800 56.500q4.200 2 8.400 0l-1.700 6.200q-2.500 2-5 0z" fill="${D2}" ${st(1.500)}/>`,
];
const M_GLASS = [
  () => '',
  (ey) => `<circle cx="41.300" cy="${ey}" r="5.600" fill="rgba(255,255,255,.18)" ${st(2)}/><circle cx="54.700" cy="${ey}" r="5.600" fill="rgba(255,255,255,.18)" ${st(2)}/><path d="M46.900 ${ey - 0.500}h2.200M35.700 ${ey - 0.500}l-2.700-1M60.300 ${ey - 0.500}l2.700-1" ${st(1.800)}/>`,
  (ey) => `<path d="M35.300 ${ey - 3.200}h11.400v4.200c0 2.600-2 4.400-5.700 4.400s-5.700-1.800-5.700-4.400zM49.300 ${ey - 3.200}h11.400v4.200c0 2.600-2 4.400-5.700 4.400s-5.700-1.800-5.700-4.400z" fill="${D2}" ${st(1.600)}/><path d="M46.700 ${ey - 2}h2.600" ${st(1.800)}/><path d="M37.300 ${ey - 1.400}l3 0M51.300 ${ey - 1.400}l3 0" stroke="#fff" stroke-width="1.200" stroke-linecap="round" opacity=".5"/>`,
];
// 성향별 옷 (어깨 위에 얹는 장식)
const M_CLOTH = {
  iron: (sm) => `<path d="M40.500 66l-6 4 6.500 9 7-6.500z" fill="${L2}" ${ST}/><path d="M55.500 66l6 4-6.500 9-7-6.500z" fill="${L3}" ${ST}/>${sm ? '' : `<path d="M9 79l17-7.500 3 6.500-17 8z" fill="${L1}" ${st(2)}/><path d="M87 79l-17-7.500-3 6.500 17 8z" fill="${L2}" ${st(2)}/><path d="M30 76l32 22" stroke="${L3}" stroke-width="3.500"/><circle cx="48" cy="84" r="2" fill="${L1}" ${st(1.200)}/><circle cx="48" cy="92" r="2" fill="${L1}" ${st(1.200)}/>`}`,
  zealot: (sm) => `<path d="M31 53.500L20 80l22 6 3.500-16z" fill="${D2}" ${ST}/><path d="M65 53.500L76 80l-22 6-3.500-16z" fill="${D2}" ${ST}/>${sm ? '' : `<path d="M24 78l20 6" stroke="${L3}" stroke-width="1.600" stroke-linecap="round"/><path d="M72 78l-20 6" stroke="${L3}" stroke-width="1.600" stroke-linecap="round"/>`}<circle cx="48" cy="76.500" r="4.200" fill="${L1}" ${st(1.800)}/>${sm ? '' : `<path d="M48 73.800l.9 1.900 2 .2-1.500 1.400.4 2-1.800-1-1.800 1 .4-2-1.500-1.400 2-.2z" fill="${D2}"/>`}`,
  fox: (sm) => `<path d="M40.500 66l7.500 11 7.500-11-2.500-2.500h-10z" fill="${L1}" ${ST}/><path d="M40 66l-7.500 4.500L44 88l4-9z" fill="${D1}" ${ST}/><path d="M56 66l7.500 4.500L52 88l-4-9z" fill="${D2}" ${ST}/><path d="M46 73.500h4l1.200 3-1.600 2.400 1.900 10-3.500 4-3.500-4 1.900-10-1.600-2.400z" fill="${D2}" ${st(1.600)}/>${sm ? '' : `<path d="M26 82h8" stroke="${L2}" stroke-width="2" stroke-linecap="round"/>`}`,
  merchant: (sm) => `<path d="M40.500 66l7.500 9 7.500-9-2.500-2.500h-10z" fill="${L1}" ${ST}/><path d="M21 100V79l15-9.500L48 84l12-14.500L75 79v21z" fill="${D1}" ${ST}/>${sm ? '' : `<path d="M30 84q18 14 36 0" fill="none" stroke="${L1}" stroke-width="2.600" stroke-dasharray=".1 4.600" stroke-linecap="round"/><circle cx="48" cy="92.500" r="3" fill="${L1}" ${st(1.300)}/>`}`,
  guardian: (sm) => `<path d="M38.500 58h19v15h-19z" fill="${D1}" ${ST}/><path d="M38.500 62.500h19" stroke="${L2}" stroke-width="1.800"/><path d="M48 70v30" ${st(1.600)} opacity=".6"/>${sm ? '' : `<path d="M24 79h11v6.500c0 3.600-2.300 6-5.500 7.200-3.200-1.200-5.500-3.600-5.500-7.200z" fill="${L1}" ${st(1.800)}/><path d="M29.500 81.500v8" stroke="${D2}" stroke-width="1.400"/><path d="M26.500 84.500h6" stroke="${D2}" stroke-width="1.400"/>`}`,
  gambler: (sm) => `<path d="M38 62.500q10 6.500 20 0l2.500 7q-12.500 7.500-25 0z" fill="${L1}" ${ST}/><path d="M52 70l9 3-3 17-8-2z" fill="${L2}" ${ST}/>${sm ? '' : `<path d="M54 76l5 1.500M53 82l5 1.500" stroke="${D1}" stroke-width="1.400" stroke-linecap="round"/><path d="M22 80l10 12" stroke="${L3}" stroke-width="2" stroke-linecap="round"/>`}`,
};

// { id, color, persona? } — 같은 id면 언제나 같은 그림
export function leaderMedal(n, size = 64) {
  const id = String(n?.id || '??'), color = n?.color || '#5c6b7c';
  const persona = M_CLOTH[n?.persona] ? n.persona : personaOf(id, n?.mil, n?.gdp);
  const key = `m|${id}|${color}|${persona}|${size}`;
  let s = cache.get(key);
  if (s) return s;
  ensureDefs();
  const h = hash('m:' + id), sm = size <= 28;
  const faceK = ['square', 'slim', 'round'][h % 3];
  let hair = (h >>> 3) % 6;
  if (persona === 'iron' && (h >>> 6) % 5 < 3) hair = 4; // 원수형은 군모가 많음
  const brow = ['n', 'h', 's'][(h >>> 9) % 3];
  let beard = (h >>> 12) % 4, glass = (h >>> 15) % 5; glass = glass > 2 ? 0 : glass; // 안경은 5명 중 2명
  if (hair === 1 || hair === 2) beard = 0; // 올림머리·단발에는 수염을 붙이지 않음
  const darkHair = (h >>> 18) % 3 !== 0 || hair === 2 || hair === 1, hc = darkHair ? D2 : L2; // 단발·올림머리는 언제나 어두운 머리(두건처럼 보이지 않게)
  const ey = faceK === 'round' ? 43.500 : 43, by = ey - 6;
  const browD = brow === 'h' ? [`M37 ${by - 1.500}q4.500-3 9-.6`, `M50 ${by - 2.100}q4.500-2.400 9 .6`] : brow === 's' ? [`M37 ${by - 1.800}l9 3`, `M59 ${by - 1.800}l-9 3`] : [`M37.200 ${by}q4.300-1.600 8.600-.2`, `M50.200 ${by - 0.200}q4.300-1.400 8.600 .2`];
  const body = `${hair === 2 ? `<path d="M28.500 50c-3.500-19 4.500-32.500 19.500-32.500S71 31 67.500 50c-.8 4.800-2.800 8-5.500 9.800-1.500-3-2-6.500-1.500-10.300h-25c.5 3.800 0 7.300-1.500 10.300-2.700-1.800-4.700-5-5.500-9.800z" fill="${hc}" ${ST}/>` : ''}
    <path d="${SHOULDERS}" fill="${D1}" ${ST}/><path d="${SHOULDERS}" fill="#000" opacity=".18" clip-path="url(#pg-right)"/>
    <path d="${NECK}" fill="${L2}" ${ST}/>${M_CLOTH[persona](sm)}
    ${hair === 2 ? '' : `<ellipse cx="32.600" cy="43.500" rx="2.800" ry="4" fill="${LF}" ${ST}/><ellipse cx="63.400" cy="43.500" rx="2.800" ry="4" fill="${LF}" ${ST}/>`}
    <path d="${FACE[faceK]}" fill="${color}"/>${faceLayer(FACE[faceK], LF, 0.1)}
    ${M_BEARD[beard]()}${M_HAIR[hair](hc)}
    ${glass === 2 ? '' : `<path d="${browD[0]}" fill="none" ${st(2.400)}/><path d="${browD[1]}" fill="none" ${st(2.400)}/>`}
    ${glass === 2 ? '' : `<ellipse cx="41.500" cy="${ey}" rx="2.200" ry="2.300" fill="${O}"/><ellipse cx="54.500" cy="${ey}" rx="2.200" ry="2.300" fill="${O}"/>`}
    ${M_GLASS[glass](ey)}
    <path d="M48.800 ${ey + 2.500}v5h-2.600" fill="none" ${st(1.700)} opacity=".55"/>
    ${beard === 2 ? `<path d="M44 55.500h8" stroke="#fff" stroke-width="1.800" stroke-linecap="round" opacity=".75"/>` : line(`M43.800 ${beard === 1 ? 56 : 54.500}${(h >>> 21) % 2 ? 'q4.200 1.800 8.400 0' : 'h8.400'}`, 2.100)}`;
  const bg = `<circle cx="48" cy="48" r="44" fill="${color}"/><circle cx="48" cy="48" r="44" fill="url(#pg-hl)"/>${sm ? '' : `<circle cx="48" cy="48" r="39.200" fill="none" stroke="rgba(255,255,255,.32)" stroke-width="1.800" stroke-dasharray=".1 4.300" stroke-linecap="round"/>`}`;
  s = frame(size, bg, body, 'pt-medal');
  cache.set(key, s);
  return s;
}

// ---------- 계급장 (0 소위 … 10 원수) — 갈매기·별만 쓴 가상 표식 ----------
export function rankInsignia(i, size = 40) {
  i = Math.max(0, Math.min(10, i | 0));
  const key = `r|${i}|${size}`;
  let s = cache.get(key);
  if (s) return s;
  const star = (cx, cy, r) => { let d = ''; for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? r * 0.42 : r; d += (k ? 'L' : 'M') + (cx + Math.cos(a) * rr).toFixed(1) + ' ' + (cy + Math.sin(a) * rr).toFixed(1); } return `<path d="${d}z" fill="url(#ig-gold)" stroke="#6d4f1d" stroke-width="1"/>`; };
  const chev = (y) => `<path d="M12 ${y + 7}l12-8 12 8" fill="none" stroke="#6d4f1d" stroke-width="5.400" stroke-linecap="round" stroke-linejoin="round"/><path d="M12 ${y + 7}l12-8 12 8" fill="none" stroke="url(#ig-gold)" stroke-width="3.200" stroke-linecap="round" stroke-linejoin="round"/>`;
  let inner = '';
  if (i <= 2) { const n = i + 1, y0 = 24 - n * 4.500; for (let k = 0; k < n; k++) inner += chev(y0 + k * 9 - 2); }
  else if (i <= 5) { const n = i - 2, y0 = 30 - n * 4.500; inner += star(24, 11.500, 6.500); for (let k = 0; k < n; k++) inner += chev(y0 + k * 8 - 1); }
  else if (i <= 9) { const n = i - 5; const P = { 1: [[24, 24, 11]], 2: [[15, 24, 8.500], [33, 24, 8.500]], 3: [[24, 15, 8], [14.500, 31, 8], [33.500, 31, 8]], 4: [[15, 15, 7.500], [33, 15, 7.500], [15, 33, 7.500], [33, 33, 7.500]] }[n]; inner = P.map((p) => star(...p)).join(''); }
  else inner = `<path d="M10 34c-4-8-3-17 3-24M38 34c4-8 3-17-3-24" fill="none" stroke="url(#ig-gold)" stroke-width="2.600" stroke-linecap="round"/><path d="M8 26l4 1M8.500 19l4 2M11.500 13l3.500 3M40 26l-4 1M39.500 19l-4 2M36.500 13l-3.500 3" stroke="url(#ig-gold)" stroke-width="2.200" stroke-linecap="round"/>${star(24, 22, 12)}<path d="M16 39h16" stroke="url(#ig-gold)" stroke-width="2.600" stroke-linecap="round"/>`;
  const tier = i <= 2 ? '#2a3a4c' : i <= 5 ? '#27405f' : i <= 9 ? '#5a2a26' : '#4a3a12';
  s = `<svg class="rk" viewBox="0 0 48 48" width="${size}" height="${size}" aria-hidden="true" focusable="false"><path d="M6 4h36v25c0 8-8 13-18 16C14 42 6 37 6 29z" fill="${tier}" stroke="url(#ig-gold)" stroke-width="2.200" stroke-linejoin="round"/><path d="M24 4h18v25c0 8-8 13-18 16z" fill="#000" opacity=".18"/>${inner}</svg>`;
  cache.set(key, s);
  return s;
}
