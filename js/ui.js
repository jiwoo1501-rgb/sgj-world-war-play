// 화면 UI: 시작 화면, 상단 정보, 생산, 선택 국가·공격, 뉴스, 밸런스 편집기
import { UNITS, UNIT_KEYS, DEFAULT_BAL, flagOf, josa, WIN_SHARE, UPGRADES, upgradeCost } from './game.js';
import { leaderOf, leaderText, leaderPhoto } from './leaders.js';
import { runTutorial } from './tutorial.js';
import { ADVISORS, advisorSvg, leaderMedal, rankInsignia } from './portraits.js';
import { PERSONAS, personaOf, leaderTitle, personaLine } from './personas.js';
import { DIFFS, DIFF_IDS, diffOfAggr, PERKS, perkOpen, RANKS, rankOf, ACH, getMeta, starTotal, achCount, gradeOf, goalBits } from './meta.js';
import { briefOf, goalTitle, goalDesc } from './goals.js';
import { SCENARIOS } from './scenarios.js';
import { MISSIONS } from './campaign.js';
import { say, sayLine } from './advisor.js';

const $ = (s, r = document) => r.querySelector(s);
// 값이 바뀔 때만 DOM에 씀 (같은 글자를 다시 써도 글자 노드가 바뀌어 스타일·레이아웃이 다시 계산됨)
const setT = (el, t) => { if (el && el._t !== t) { el._t = t; el.textContent = t; } };
const setW = (el, w) => { if (el && el._w !== w) { el._w = w; el.style.width = w; } };
const setC = (el, c, on) => { const k = '_c_' + c; if (el && el[k] !== on) { el[k] = on; el.classList.toggle(c, on); } };
// 전황 소식 맨 앞 이모지 → 직접 그린 아이콘 (기기마다 이모지 모양이 달라 통일감이 없었음)
const LOG_IC = [['☠️', 'fall'], ['☠', 'fall'], ['🚩', 'cflag'], ['💥', 'boom'], ['🏛️', 'capitol'], ['🏛', 'capitol'], ['⚔️', 'power'], ['⚔', 'power'], ['🕊️', 'dove'], ['🕊', 'dove'], ['🎖️', 'medal'], ['🎖', 'medal'],
  ['💾', 'save'], ['⚙️', 'gear'], ['⚙', 'gear'], ['⚠️', 'warn'], ['⚠', 'warn'], ['🤖', 'auto'], ['🎥', 'cam'], ['💰', 'gold']];
const SVGNS = 'http://www.w3.org/2000/svg';
// 국기 이모지를 못 그리는 환경(Windows 등은 «KR» 같은 글자로 보임)이면 지도 이름표·부대 표식에서 나라 색 깃발 칩으로 대신함
// 첫 화면을 늦추지 않게 한가할 때 확인 (이모지 글꼴을 처음 그리는 데 폰에서 수십 ms 걸림)
function flagCheck() {
  try {
    const c = document.createElement('canvas'); c.width = c.height = 20; const x = c.getContext('2d', { willReadFrequently: true });
    x.font = '16px sans-serif'; x.textBaseline = 'top'; x.fillStyle = '#000'; x.fillText('\u{1F1F0}\u{1F1F7}', 0, 0);
    const d = x.getImageData(0, 0, 20, 20).data; let col = false;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 100 && (Math.abs(d[i] - d[i + 1]) > 40 || Math.abs(d[i + 1] - d[i + 2]) > 40)) { col = true; break; }
    if (!col || /[?&]noflag\b/.test(location.search)) document.documentElement.classList.add('no-flag');
  } catch { /* 확인 못 하면 그대로 둠 */ }
}
(window.requestIdleCallback || ((f) => setTimeout(f, 1200)))(flagCheck, { timeout: 3000 });
export function svgIc(id, cls = 'ic') { const s = document.createElementNS(SVGNS, 'svg'); s.setAttribute('class', cls); const u = document.createElementNS(SVGNS, 'use'); u.setAttribute('href', '#i-' + id); s.append(u); return s; }
function iconize(msg) { // 문자열이면 맨 앞 이모지를 떼어 [아이콘, 나머지 글]로
  if (typeof msg !== 'string') return [null, msg];
  for (const [e, id] of LOG_IC) if (msg.startsWith(e)) return [svgIc(id, 'ic li-ic'), msg.slice(e.length).replace(/^\uFE0F?\s*/, '')];
  return [null, msg];
}
const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const fmt = (v) => v >= 1e4 ? (v / 1e3).toFixed(0) + 'k' : v >= 1000 ? (v / 1e3).toFixed(1) + 'k' : Math.round(v).toString();
const pick3 = (a, seed = 0) => a[Math.abs(Math.floor(seed)) % a.length];
const BAL_KEY = 'sgj-balance-v1';

// 안정성 회차(12-10): 저장·불러온 밸런스 값을 범위 안 숫자로 맞춤. 전엔 '{}'·숫자·nations:null 이 저장돼 있으면 밸런스 창과 새 게임이 예외로 멈췄고, 배율 0·글자가 들어가면 병력이 NaN이 됐음
const BAL_RANGE = { eco: [0.1, 10], atk: [0.1, 10], def: [0.1, 10], troops: [0.1, 10], aggr: [0, 5], gold: [0, 100000] };
const balNum = (v, [min, max], def) => (typeof v === 'number' && isFinite(v) ? Math.min(max, Math.max(min, v)) : def);
export function cleanBalance(b) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) b = {};
  const src = b.nations && typeof b.nations === 'object' && !Array.isArray(b.nations) ? b.nations : {};
  b.nations = {};
  for (const [id, v] of Object.entries(src)) {
    if (!v || typeof v !== 'object') continue;
    const o = {}; for (const k in BAL_RANGE) if (k in v) { const x = balNum(v[k], BAL_RANGE[k], null); if (x != null) o[k] = x; }
    if (Object.keys(o).length) b.nations[id] = o;
  }
  b.aggr = balNum(b.aggr, [0, 5], 1); b.playerFocus = balNum(b.playerFocus, [0, 5], 1);
  return b;
}
export function loadBalance() {
  try { return cleanBalance(JSON.parse(localStorage.getItem(BAL_KEY))); } catch { return cleanBalance(null); }
}
function saveBalance(b) { try { localStorage.setItem(BAL_KEY, JSON.stringify(b)); } catch {} }

export class UI {
  constructor(world) {
    this.world = world;
    this.bal = loadBalance();
    this.nationList = world.countries.filter((c) => !c.sov).map((c) => ({
      id: c.a2, name: c.name, flag: flagOf(c.a2), gdp: world.stats[c.a2]?.[0] ?? Math.round(4 + Math.sqrt(c.area) * 0.12),
    })).sort((a, b) => b.gdp - a.gdp);
    this.frac = 0.6;
    // 아이콘 버튼은 화면 낭독기가 읽을 수 있게 title을 이름으로도 씀
    document.querySelectorAll('button[title]:not([aria-label])').forEach((b) => b.setAttribute('aria-label', b.title));
    // 도움말: 메인 메뉴·게임 중 어디서든 바깥·닫기·Esc로 닫힘
    const help = $('#help');
    help.setAttribute('role', 'dialog'); help.setAttribute('aria-label', '조작법');
    help.onclick = (e) => { if (e.target === help || !e.target.closest('button')) help.hidden = true; };
    $('#help-close').onclick = () => { help.hidden = true; };
    $('#help-tut').onclick = () => { help.hidden = true; if (this.game) runTutorial({ pause: (on) => this.api?.pause(on) }); else this.pendingTutorial = true; };
    $('#m-credits').onclick = () => { $('#credits').hidden = false; $('#cr-close').focus(); };
    $('#cr-close').onclick = () => { $('#credits').hidden = true; };
    $('#credits').onclick = (e) => { if (e.target.id === 'credits') $('#credits').hidden = true; };
    // 10회차: 전적 · 업적 화면 (메뉴·일시정지 어디서든, 바깥·닫기·Esc로 닫힘)
    const rec = $('#records');
    rec.setAttribute('role', 'dialog'); rec.setAttribute('aria-label', '전적과 업적');
    rec.onclick = (e) => { if (e.target === rec) rec.hidden = true; };
    $('#rec-close').onclick = () => { rec.hidden = true; };
    $('#rec-tabs').querySelectorAll('button').forEach((b) => { b.onclick = () => this.renderRecords(b.dataset.tab); });
    $('#m-records').onclick = () => this.openRecords();
    // 메뉴 아래 참모 4명 (누르면 한마디 — 게임 밖이라 말풍선 대신 줄 아래 글자로)
    const staff = $('#m-staff');
    staff.innerHTML = Object.keys(ADVISORS).map((k) => `<button class="staff" data-who="${k}" aria-label="${ADVISORS[k].role} ${ADVISORS[k].name}">${advisorSvg(k, 'n', 56)}<small>${ADVISORS[k].role}</small></button>`).join('') + '<p class="staff-say" aria-live="polite">참모진이 대기 중입니다. 얼굴을 눌러 보세요.</p>';
    staff.querySelectorAll('.staff').forEach((b) => { b.onclick = () => this.staffTalk(b.dataset.who); });
  }

  staffTalk(who) {
    const A = ADVISORS[who], lines = { gen: ['공격과 방어는 제가 봅니다. 전쟁은 준비한 쪽이 이깁니다.', '약한 곳부터 치십시오. «목표 보기»가 길을 비춥니다.'], dip: ['싸우지 않고 이기는 길을 찾겠습니다.', '벅찬 상대와는 휴전을, 약한 이웃에는 항복 권고를 쓰시지요.'], fin: ['국고는 제게 맡기세요! 돈은 쌓아 두면 녹습니다.', '한도가 차면 동원령, 남으면 군사 연구입니다.'], spy: ['적이 움직이면 먼저 알려 드립니다.', '보고. 나라마다 과업 ★ 3개가 있습니다.'] }[who];
    this._staffN = ((this._staffN || 0) + 1) % lines.length;
    const staff = $('#m-staff');
    staff.querySelectorAll('.staff').forEach((b) => { const on = b.dataset.who === who; b.classList.toggle('on', on); b.querySelector('svg').outerHTML = advisorSvg(b.dataset.who, on ? 'h' : 'n', 56); });
    const p = staff.querySelector('.staff-say'); p.style.setProperty('--role', A.color);
    p.innerHTML = ''; const b = document.createElement('b'); b.textContent = `${A.role} ${A.name}`; p.append(b, ' “' + lines[this._staffN] + '”');
    this.sound?.talk?.(who);
  }

  // 계급 띠: 계급장 + «대위 · 전공 420 / 600» 막대 + ★ 합계
  rankStrip(el) {
    if (!el) return;
    const m = getMeta(), r = rankOf(m.xp);
    el.innerHTML = `<span class="rs-badge">${rankInsignia(r.i, 40)}</span><div class="rs-main"><b>${r.name}</b><small>전공 ${m.xp.toLocaleString()}${r.next != null ? ` / ${r.next.toLocaleString()} · 다음 ${r.nextName}` : ' · 최고 계급'}</small><span class="rs-bar"><i style="width:${(r.pct * 100).toFixed(1)}%"></i></span></div><span class="rs-stars" title="모은 국가 과업 ★"><svg class="ic st on"><use href="#i-star"/></svg>${starTotal()}</span>`;
  }

  openRecords(tab = 'ach') { const el = $('#records'); el.hidden = false; this.rankStrip($('#rec-rank')); this.renderRecords(tab); $('#rec-close').focus(); }
  renderRecords(tab) {
    const m = getMeta(), body = $('#rec-body');
    $('#rec-tabs').querySelectorAll('button').forEach((b) => { const on = b.dataset.tab === tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
    const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    if (tab === 'ach') {
      body.innerHTML = `<p class="rec-sum">업적 ${achCount()} / ${ACH.length}</p><div class="ach-grid">` + ACH.map((a) => { const on = !!m.ach[a.id]; return `<div class="ach ${on ? 'on' : ''}"><svg class="ic"><use href="#i-${on ? 'trophy' : 'lock'}"/></svg><div><b>${a.t}</b><small>${a.d}</small></div><em>+${a.xp}</em></div>`; }).join('') + '</div>';
    } else if (tab === 'runs') {
      body.innerHTML = m.runs.length ? `<p class="rec-sum">최근 ${m.runs.length}판 · 최고 장악률 ${(m.best.share || 0).toFixed(1)}%${m.best.day ? ` · 최단 정복 ${m.best.day}일` : ''}</p><ul class="run-list">` + m.runs.map((r) => `<li><span class="grade sm g-${esc(r.grade)}"><b>${esc(r.grade)}</b></span><div><b>${esc(r.flag || '')} ${esc(r.name || r.n)}</b><small>${DIFFS[r.diff]?.name || '정규전'}${r.scen ? ' · ' + esc(SCENARIOS.find((x) => x.id === r.scen)?.name || '시나리오') : ''} · ${r.day | 0}일 · 최대 ${(+r.peak || 0).toFixed(1)}% · ${r.win === true ? '승리' : r.win === false ? '패배' : '진행 중'}</small></div><em>${'★'.repeat(r.stars | 0)}${'☆'.repeat(3 - (r.stars | 0))}<small>전공 +${r.xp | 0}</small></em></li>`).join('') + '</ul>'
        : '<p class="rec-empty">아직 전적이 없습니다. 첫 판을 시작해 보세요.</p>';
    } else {
      const got = this.nationList.filter((n) => m.stars[n.id] > 0).sort((a, b) => m.stars[b.id] - m.stars[a.id]);
      const sc = SCENARIOS.map((x) => `<li><span class="fl"><svg class="ic"><use href="#i-scroll"/></svg></span><b>${x.name}</b><em>${'★'.repeat(m.scen[x.id] | 0)}${'☆'.repeat(3 - (m.scen[x.id] | 0))}</em></li>`).join('');
      body.innerHTML = `<p class="rec-sum">국가 과업 ★ ${starTotal()} / ${this.nationList.length * 3} · 완수한 나라 ${got.filter((n) => m.stars[n.id] >= 3).length}개</p><ul class="star-list">` + (got.length ? got.map((n) => `<li><span class="fl">${n.flag}</span><b>${n.name}</b><em>${'★'.repeat(m.stars[n.id])}${'☆'.repeat(3 - m.stars[n.id])}</em></li>`).join('') : '<li class="rec-empty">아직 ★이 없습니다. 나라마다 과업 3개가 있습니다.</li>') + `</ul><p class="rec-sum">시나리오</p><ul class="star-list">${sc}</ul>`;
    }
    body.scrollTop = 0;
  }

  // 진급 연출: 옛 계급장이 빠지고 새 계급장이 내려옴 (1.6초, 눌러서 닫기)
  // 진급이 연달아 오면(승리 때 업적 여러 개) 겹쳐 덮지 않고 차례로: 보여 주는 중이면 줄을 세우고, 밀린 것은 한 장으로 합침(처음 계급 → 마지막 계급)
  showRankUp(after, before) {
    const el = $('#rankup'); if (!el) return;
    if (this._ruBusy) { const q = this._ruQ; this._ruQ = q ? { after, before: q.before } : { after, before }; return; }
    this._ruBusy = true;
    el.querySelector('.ru-old').innerHTML = rankInsignia(before.i, 96); el.querySelector('.ru-new').innerHTML = rankInsignia(after.i, 96);
    el.querySelector('.ru-name').textContent = after.name;
    el.querySelector('.ru-sub').textContent = after.next != null ? `다음 계급 ${after.nextName}까지 전공 ${after.next - getMeta().xp}` : '최고 계급에 올랐습니다';
    el.hidden = false; el.classList.remove('in'); requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('in')));
    clearTimeout(this._ruT); const close = () => { el.classList.remove('in'); setTimeout(() => { el.hidden = true; this._ruBusy = false; const q = this._ruQ; this._ruQ = null; if (q) this.showRankUp(q.after, q.before); }, 300); };
    this._ruT = setTimeout(close, 1900); el.onclick = () => { clearTimeout(this._ruT); close(); };
    this.setRank();
  }
  setRank() { setT($('#me-rank'), rankOf(getMeta().xp).name + ' · 최고사령관'); }
  // 피격 비네트: 화면 가장자리가 0.8초 붉게 (3초에 한 번까지, «움직임 줄이기»에서는 끔)
  hit() {
    const now = performance.now(), hud = $('#hud');
    if (!hud || document.documentElement.classList.contains('calm') || now - (this._hitT || 0) < 3000) return;
    this._hitT = now; hud.classList.add('hit'); clearTimeout(this._hitOff); this._hitOff = setTimeout(() => hud.classList.remove('hit'), 800);
  }
  // 연습 판 표시: 밸런스를 고치거나 자동 운영을 켜면 그 판은 전공·업적·★ 기록에서 빠짐
  markPractice(quiet) {
    const g = this.game; if (!g) return;
    const was = g.practice; g.practice = true;
    $('#practice-chip').hidden = false;
    if (!was && !quiet) { this.toast('⚠️ 연습 판으로 바뀌었습니다 — 이 판은 전공·업적·★가 기록되지 않습니다'); sayLine('practice', {}, { cool: 30 }); }
  }

  // 열려 있는 창(도움말·설정·출처·밸런스) 하나를 닫음. 닫은 게 있으면 true
  closeTopModal() {
    for (const id of ['help', 'credits', 'settings', 'records', 'balance']) {
      const el = document.getElementById(id);
      if (el && !el.hidden) { el.hidden = true; if (id === 'balance') this.refresh(); if (!$('#menu').hidden) $('#m-new').focus(); return true; }
    }
    return false;
  }

  // ---------- 메인 메뉴 ----------
  showMenu(o) {
    this.menuOpts = o;
    const el = $('#menu'); el.hidden = false; $('#start').hidden = true;
    const cont = $('#m-continue');
    if (o.save) {
      const n = this.nationList.find((x) => x.id === o.save.opts.player);
      const d = new Date(2026, 0, 1); d.setDate(d.getDate() + Math.floor(o.save.day));
      $('#m-save-info').textContent = `${n ? n.flag + ' ' + n.name : ''} · ${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')} · 지방 ${o.save.owners.filter((x) => x === o.save.opts.player).length}곳`;
      cont.disabled = false; cont.classList.add('primary-item'); $('#m-new').classList.remove('primary-item');
    } else cont.disabled = true;
    cont.onclick = () => { el.hidden = true; o.onContinue(); };
    $('#m-new').onclick = () => { el.hidden = true; o.onNew(); };
    $('#m-settings').onclick = () => this.openSettings(o);
    this.rankStrip($('#m-rank'));
    $('#m-rec-info').textContent = `업적 ${achCount()} / ${ACH.length} · ★ ${starTotal()} · 최근 ${getMeta().runs.length}판`;
    $('#m-help').onclick = () => { $('#help').hidden = false; $('#help-close').focus(); };
    (cont.disabled ? $('#m-new') : cont).focus();
  }

  openSettings(o) {
    const el = $('#settings'); el.hidden = false;
    const st = o.getSettings();
    $('#set-quality').value = st.quality; $('#set-ui').value = String(st.ui);
    $('#set-contrast').checked = !!st.contrast; $('#set-calm').checked = !!st.calm;
    $('#set-contrast').onchange = (e) => o.applySettings({ contrast: e.target.checked });
    $('#set-calm').onchange = (e) => o.applySettings({ calm: e.target.checked });
    $('#set-quality').onchange = (e) => o.applySettings({ quality: e.target.value });
    $('#set-ui').onchange = (e) => o.applySettings({ ui: +e.target.value });
    const sd = this.sound;
    if (sd) {
      $('#set-mute').checked = !sd.pref.muted; $('#set-music').value = sd.pref.music; $('#set-sfx').value = sd.pref.sfx;
      $('#set-mute').onchange = (e) => sd.setPref('muted', !e.target.checked);
      $('#set-music').oninput = (e) => sd.setPref('music', +e.target.value);
      $('#set-sfx').oninput = (e) => sd.setPref('sfx', +e.target.value);
    }
    $('#set-close').onclick = () => { el.hidden = true; };
    $('#set-quality').focus();
  }

  togglePause(force) {
    const el = $('#pause'); if (!this.game || this.game.over) return;
    const open = force ?? el.hidden;
    el.hidden = !open; this.api.pause(open);
    if (!open) return;
    $('#p-resume').onclick = () => this.togglePause(false);
    $('#p-save').onclick = () => { const ok = this.api.save(); $('#p-save-info').textContent = ok ? '저장했습니다 ✓ (' + new Date().toLocaleTimeString('ko-KR') + ')' : '저장하지 못했습니다 (브라우저 저장 공간 확인)'; };
    $('#p-settings').onclick = () => this.openSettings(this.api);
    $('#p-help').onclick = () => { $('#help').hidden = false; $('#help-close').focus(); };
    $('#p-resume').focus();
    $('#p-quit').onclick = () => this.api.quit();
  }

  // ---------- 시작 화면 ----------
  // 10회차: 자유 전쟁/시나리오 탭, 나라 브리핑(초상·순위·체감 난이도·국가 과업 3개·획득 ★), 난이도 4단계, 개전 특전
  showStart(onStart) {
    const el = $('#start'); el.hidden = false; $('#menu').hidden = true; // «다시 도전»(#new)으로 바로 들어올 때도 메뉴 카드가 뒤에 남지 않게
    $('#start-back').onclick = () => { el.hidden = true; $('#menu').hidden = false; };
    const meta = getMeta(), bal = this.bal;
    let pick = this.nationList.some((n) => n.id === bal.lastPick) ? bal.lastPick : 'KR';
    let diff = DIFFS[bal.diff] ? bal.diff : diffOfAggr(bal.aggr);
    let perk = PERKS.some((p) => p.id === bal.perk && perkOpen(p)) ? bal.perk : null;
    let scen = null, q = '', freeDiff = diff;
    const list = $('#nation-list', el);
    const modded = () => Object.keys(bal.nations || {}).length > 0;
    const stars = (n) => (n > 0 ? `<em class="no-st" title="획득한 국가 과업 ★">${'★'.repeat(n)}</em>` : '');
    const renderList = () => {
      list.innerHTML = '';
      const allow = scen?.players;
      this.nationList.filter((n) => (!q || n.name.includes(q)) && (!allow || allow.includes(n.id))).sort((a, b) => (b.id === pick) - (a.id === pick)).forEach((n) => {
        const b = h(`<button class="nation-opt ${n.id === pick ? 'on' : ''}" data-id="${n.id}"><span class="fl">${n.flag}</span>${n.name}${leaderPhoto(n.id, 'ld-sm')}${stars(meta.stars[n.id] | 0)}<small>${leaderText(n.id) ? leaderText(n.id) + ' · ' : ''}GDP ${n.gdp >= 1000 ? (n.gdp / 1000).toFixed(1) + '조' : Math.round(n.gdp * 10) + '억'}$</small></button>`);
        b.onclick = () => { if (pick === n.id) return; pick = n.id; renderList(); renderBrief(); this.menuOpts?.onPick?.(pick); };
        list.appendChild(b);
      });
    };
    const renderBrief = () => {
      const n = this.nationList.find((x) => x.id === pick), B = briefOf(this.world, this.nationList, pick);
      const persona = personaOf(pick, B.mil, B.gdp), face = { id: pick, color: this.colorOf?.(pick) || '#3d6fb5', persona, mil: B.mil, gdp: B.gdp };
      // 어느 과업을 이뤘는지 그대로 칠함(전엔 앞에서부터 개수만큼 칠해 실제와 달랐음). 비트 기록이 없는 옛 기록은 머리줄 개수만
      const bits = goalBits(pick, scen?.id) || [false, false, false];
      const got = Math.max(bits.filter(Boolean).length, scen ? 0 : (meta.stars[pick] | 0));
      const dots = '<i class="on"></i>'.repeat(B.feel) + '<i></i>'.repeat(5 - B.feel);
      $('#brief', el).innerHTML = `${scen ? `<div class="br-scen"><svg class="ic in-ic"><use href="#i-scroll"/></svg><b>${scen.name}</b><p>${scen.desc}</p></div>` : ''}
        <div class="br-head"><span class="br-face">${leaderMedal(face, 72)}</span><div class="br-id"><b><span class="fl">${n.flag}</span> ${n.name}</b><small>${leaderTitle(face)}</small>
          <span class="br-meta">세계 ${B.rank}위 · 지방 ${B.prov}곳${B.coastal ? '' : ' · 내륙국'}</span><span class="br-feel" title="체감 난이도 (경제 순위 기준)">체감 난이도 <span class="dots">${dots}</span></span></div></div>
        <div class="br-goals-h"><span>국가 과업</span><em>${'★'.repeat(got)}${'☆'.repeat(3 - got)}</em></div>
        <ul class="br-goals">${B.goals.map((p, i) => `<li class="${bits[i] ? 'done' : ''}"><svg class="ic st ${bits[i] ? 'on' : ''}"><use href="#i-star"/></svg><div><b>${goalTitle(p)}</b><small>${goalDesc(p)}</small></div></li>`).join('')}</ul>`;
    };
    const renderDiff = () => {
      // 시나리오는 정해진 난이도로만(전공 배율·★ 기록이 시나리오마다 같게). 다른 칸은 잠금
      const lock = !!scen; if (lock) diff = scen.diff;
      $('#diff-lock', el).hidden = !lock; $('#diff-lock', el).textContent = lock ? `· 시나리오 고정: ${DIFFS[diff].name}` : '';
      $('#diff-grid', el).innerHTML = DIFF_IDS.map((k) => { const d = DIFFS[k], off = lock && k !== diff; return `<button class="diff-opt ${k === diff ? 'on' : ''} ${off ? 'locked' : ''}" data-diff="${k}" role="radio" aria-checked="${k === diff}" ${off ? 'disabled aria-disabled="true" title="시나리오는 난이도가 정해져 있습니다"' : ''}><b>${d.name}</b><small>${d.desc}</small><em>전공 ×${d.xp}${d.gold ? ` · 자금 +${d.gold}` : ''}</em></button>`; }).join('');
      $('#diff-grid', el).querySelectorAll('button').forEach((b) => { b.onclick = () => { if (scen) return; diff = b.dataset.diff; renderDiff(); }; });
    };
    const renderPerk = () => {
      const r = rankOf(meta.xp);
      $('#perk-note', el).textContent = PERKS.some(perkOpen) ? '· 하나를 고르세요' : `· ${RANKS[PERKS[0].rank][0]} 진급 시 해금`;
      $('#perk-grid', el).innerHTML = PERKS.map((p) => { const open = r.i >= p.rank; return `<button class="perk-opt ${p.id === perk ? 'on' : ''} ${open ? '' : 'locked'}" data-perk="${p.id}" role="radio" aria-checked="${p.id === perk}" ${open ? '' : 'aria-disabled="true"'}>${open ? '' : '<svg class="ic"><use href="#i-lock"/></svg>'}<b>${p.name}</b><small>${open ? p.desc : RANKS[p.rank][0] + '부터'}</small></button>`; }).join('');
      $('#perk-grid', el).querySelectorAll('button').forEach((b) => { b.onclick = () => { const p = PERKS.find((x) => x.id === b.dataset.perk); if (!perkOpen(p)) { this.sound?.error?.(); return; } perk = perk === p.id ? null : p.id; renderPerk(); }; });
    };
    const renderScen = () => {
      const box = $('#scen-list', el); box.hidden = !scen;
      $('#tab-free', el).classList.toggle('on', !scen); $('#tab-scen', el).classList.toggle('on', !!scen);
      $('#tab-free', el).setAttribute('aria-selected', !scen); $('#tab-scen', el).setAttribute('aria-selected', !!scen);
      if (!scen) return;
      box.innerHTML = SCENARIOS.map((x) => `<button class="scen-opt ${x.id === scen.id ? 'on' : ''}" data-scen="${x.id}"><b>${x.name}</b><small>${DIFFS[x.diff].name}${x.players ? ' · ' + x.players.map((id) => this.nationList.find((n) => n.id === id)?.name).join('/') : ' · 나라 자유'}</small><em>${'★'.repeat(meta.scen[x.id] | 0)}${'☆'.repeat(3 - (meta.scen[x.id] | 0))}</em></button>`).join('');
      box.querySelectorAll('button').forEach((b) => { b.onclick = () => setScen(SCENARIOS.find((x) => x.id === b.dataset.scen)); });
    };
    const setScen = (x) => {
      if (x && !scen) freeDiff = diff; else if (!x && scen) diff = freeDiff; // 시나리오를 나오면 고르던 난이도로
      scen = x;
      if (x) { diff = x.diff; if (x.players && !x.players.includes(pick)) pick = x.players[0]; }
      renderScen(); renderList(); renderBrief(); renderDiff(); note(); this.menuOpts?.onPick?.(pick);
    };
    const note = () => { $('#practice-note', el).hidden = !((modded() && !scen) || $('#auto-start', el).checked); };
    $('#tab-free', el).onclick = () => setScen(null);
    $('#tab-scen', el).onclick = () => { if (!scen) setScen(SCENARIOS[0]); };
    $('#nation-search', el).value = ''; $('#nation-search', el).oninput = (e) => { q = e.target.value.trim(); renderList(); };
    $('#auto-start', el).checked = !!bal.autoPlayer; $('#auto-start', el).onchange = note;
    $('#bal-reset', el).onclick = () => { bal.nations = {}; saveBalance(bal); note(); };
    this._startNote = note;
    renderScen(); renderList(); renderBrief(); renderDiff(); renderPerk(); note();
    this.menuOpts?.onPick?.(pick);
    $('#start-btn', el).onclick = () => {
      if (scen) diff = scen.diff; // 잠금을 한 번 더 보장
      const D = DIFFS[diff], keep = DIFFS[scen ? freeDiff : diff]; // 설정에는 자유 전쟁에서 고르던 난이도를 남김
      Object.assign(bal, { diff: scen ? freeDiff : diff, aggr: keep.aggr, playerFocus: keep.focus, lastPick: pick, perk, autoPlayer: $('#auto-start', el).checked }); saveBalance(bal);
      el.hidden = true;
      // 9회차: 누르자마자 카드가 닫히고 «작전 준비 중»이 보이게 한 박자 쉰 뒤 장면을 만듦
      //  (전엔 휴대폰에서 버튼이 0.2초 눌린 채 멈춰 있다가 한꺼번에 바뀜)
      const prep = document.createElement('div'); prep.className = 'prep-note'; prep.setAttribute('role', 'status'); prep.textContent = '작전 준비 중…';
      document.body.append(prep);
      const sb = scen ? scen.build(this.world, this.nationList, pick) : null;
      const opts = { player: pick, diff, aggr: D.aggr, playerFocus: D.focus, balance: sb ? sb.balance : bal.nations, autoPlayer: bal.autoPlayer, perk, scen: scen?.id || null, startGold: D.gold + (sb?.gold || 0) };
      const go = () => { try { onStart(opts); } finally { prep.classList.add('out'); setTimeout(() => prep.remove(), 500); } };
      requestAnimationFrame(() => setTimeout(go, 0));
    };
    $('#start-bal', el).onclick = () => this.openBalance();
  }

  // ---------- 게임 연결 ----------
  bind(game, api) {
    this.game = game; this.api = api;
    this.me = game.nations.get(game.opts.player);
    $('#hud').hidden = false;
    $('#me-flag').textContent = this.me.flag; $('#me-name').textContent = this.me.name;
    this.setRank(); $('#practice-chip').hidden = !game.practice;
    // 생산 패널
    const bp = $('#build-list'); bp.innerHTML = '';
    for (const k of UNIT_KEYS) {
      const u = UNITS[k];
      const row = h(`<div class="unit-row" data-k="${k}" title="${u.name} — 비용 ${u.cost}, 전력 ${u.pow}">
        <img class="u-img" alt="">
        <div class="u-info"><b>${u.name}</b><small><i class="coin"></i>${u.cost} · <svg class="ic in-ic"><use href="#i-power"/></svg>${u.pow}</small></div>
        <div class="u-cnt">0</div>
        <button class="b1">+1</button><button class="b10">+10</button></div>`);
      row.querySelector('.b1').onclick = () => this.buy(k, 1);
      row.querySelector('.b10').onclick = () => this.buy(k, 10);
      bp.appendChild(row);
    }
    // 국가 강화: 병력 한도에 막혀 돈이 쌓일 때 쓰는 곳
    const ICON = {
      cap: '<svg viewBox="0 0 48 36" aria-hidden="true"><g fill="none" stroke="#f2d88f" stroke-width="3" stroke-linejoin="round"><path d="M10 26l14-8 14 8"/><path d="M10 18l14-8 14 8"/></g><circle cx="24" cy="31" r="2.5" fill="#c9a45c"/></svg>',
      tech: '<svg viewBox="0 0 48 36" aria-hidden="true"><g fill="none" stroke="#8cc0ff" stroke-width="2.4"><ellipse cx="24" cy="18" rx="15" ry="6"/><ellipse cx="24" cy="18" rx="15" ry="6" transform="rotate(60 24 18)"/><ellipse cx="24" cy="18" rx="15" ry="6" transform="rotate(-60 24 18)"/></g><circle cx="24" cy="18" r="3" fill="#f2d88f"/></svg>',
    };
    for (const k of Object.keys(UPGRADES)) {
      const u = UPGRADES[k];
      const row = h(`<div class="unit-row upg-row" data-up="${k}" title="${u.name} — ${u.desc}">
        <span class="u-img u-svg">${ICON[k]}</span>
        <div class="u-info"><b>${u.name}</b><small>${u.desc}</small></div>
        <div class="u-cnt">Lv0</div>
        <button class="bup"><i class="coin"></i>0</button></div>`);
      row.querySelector('.bup').onclick = () => {
        if (this.game.upgrade(this.me.id, k)) {
          this.sound?.medal?.(); this.pop(row);
          this.log({ msg: `🏛️ ${u.name} ${this.me.upg[k]}단계 — ${u.desc}`, kind: 'mine', day: this.game.day });
        } else { this.sound?.error(); this.toast(this.me.upg[k] >= u.max ? `${u.name}은 최고 단계입니다` : '자금이 부족합니다'); }
        this.refresh();
      };
      bp.appendChild(row);
    }
    document.querySelectorAll('[data-speed]').forEach((b) => { b.onclick = () => api.setSpeed(+b.dataset.speed); });
    $('#bal-btn').onclick = () => this.openBalance();
    $('#home-btn').onclick = () => api.flyHome();
    $('#cam-btn').onclick = () => api.battleCam();
    const autoBtn = $('#auto-btn');
    const setAuto = (on, quiet) => { autoBtn.classList.toggle('on', on); api.setAuto(on); this.bal.autoPlayer = on; saveBalance(this.bal); if (on) this.markPractice(quiet); if (!quiet) this.toast(on ? '🤖 자동 운영: AI가 우리나라를 대신 운영합니다' : '🤖 자동 운영 해제: 직접 지휘합니다'); };
    autoBtn.onclick = () => setAuto(!autoBtn.classList.contains('on'));
    setAuto(!!game.opts.autoPlayer, true);
    $('#log-toggle').onclick = () => { const on = $('#log').classList.toggle('open'); document.documentElement.classList.toggle('log-open', on); }; // 폰에서 전황 보고를 열면 작전 목표 카드가 겹치지 않게 숨김
    this.bindSound();
    $('#menu-btn').onclick = () => this.togglePause(true);
    $('#help-btn').onclick = () => { $('#help').hidden = !$('#help').hidden; if (!$('#help').hidden) $('#help-close').focus(); };
    $('#info-close').onclick = () => api.select(null);
    // 휴대폰: 정보 창은 작전 명령만 보이게 접어 두고 «정보»로 펼침 (지도를 덜 가리게)
    $('#info-more').onclick = () => { const on = $('#info').classList.toggle('more'); $('#info-more').setAttribute('aria-expanded', on); $('#info-more').textContent = on ? '접기' : '정보'; };
    this.refresh();
    if (this.pendingTutorial) { this.pendingTutorial = false; setTimeout(() => runTutorial({ pause: (on) => api.pause(on) }), 1500); }
  }

  bindSound() {
    const sd = this.sound, pop = $('#snd-pop'), btn = $('#snd-btn');
    const icon = () => { btn.innerHTML = `<svg class="ic"><use href="#i-${sd.pref.muted ? 'mute' : 'snd'}"/></svg>`; };
    icon();
    btn.onclick = (e) => { e.stopPropagation(); pop.hidden = !pop.hidden; };
    $('#snd-music').value = sd.pref.music; $('#snd-sfx').value = sd.pref.sfx; $('#snd-mute').checked = !sd.pref.muted;
    $('#snd-music').oninput = (e) => sd.setPref('music', +e.target.value);
    $('#snd-sfx').oninput = (e) => sd.setPref('sfx', +e.target.value);
    $('#snd-mute').onchange = (e) => { sd.setPref('muted', !e.target.checked); icon(); };
    document.addEventListener('pointerdown', (e) => { if (!pop.hidden && !pop.contains(e.target) && e.target !== btn) pop.hidden = true; });
  }

  // 3D 모델 썸네일을 생산 카드에
  setThumbs(map) { document.querySelectorAll('.unit-row[data-k]').forEach((r) => { const src = map[r.dataset.k]; if (src) r.querySelector('.u-img').src = src; }); }

  buy(k, q) {
    const n = this.game.buy(this.me.id, k, q);
    if (n) { this.sound?.buy(); this.pop(document.querySelector(`.unit-row[data-k="${k}"]`)); } else this.sound?.error();
    if (!n) {
      const u = UNITS[k];
      const why = k === 'ship' && !this.me.coastal ? '바다가 없어 군함을 만들 수 없습니다' : this.me.gold < u.cost ? '자금이 부족합니다' : '병력 한도에 도달했습니다 — 영토를 늘리거나 «동원령»으로 한도를 올리세요';
      this.toast(why);
    }
    this.refresh();
  }

  // 생산·강화 칸 숫자가 톡 튀는 반응
  pop(row) { const c = row?.querySelector('.u-cnt'); if (!c) return; c.classList.remove('pop'); requestAnimationFrame(() => requestAnimationFrame(() => c.classList.add('pop'))); } // 강제 레이아웃 없이 애니메이션 다시 시작

  setSpeed(s) { document.querySelectorAll('[data-speed]').forEach((b) => b.classList.toggle('on', +b.dataset.speed === s)); }

  refresh() {
    const g = this.game, me = this.me;
    if (!g) return;
    setT($('#gold'), fmt(me.gold));
    setT($('#income'), '+' + g.income(me).toFixed(1));
    setT($('#power'), fmt(g.armyPow(me)));
    setT($('#cap'), fmt(g.cap(me)));
    const capR = g.armyPow(me) / Math.max(1, g.cap(me));
    setW($('#cap-bar'), Math.min(100, capR * 100).toFixed(1) + '%');
    setC($('#cap-bar'), 'full', capR > 0.97);
    // 세계 경제 순위 (살아 있는 나라 중)
    const myG = g.own(me.id).gdp; let rank = 1;
    for (const n of g.nations.values()) if (n.alive && n.id !== me.id && g.own(n.id).gdp > myG) rank++;
    setT($('#rank'), `세계 ${rank}위`);
    document.querySelectorAll('.upg-row').forEach((r) => {
      const k = r.dataset.up, u = UPGRADES[k], lv = me.upg[k], max = lv >= u.max, c = upgradeCost(me, k);
      setT(r.querySelector('.u-cnt'), 'Lv' + lv);
      { const t = max ? '최고' : '<i class="coin"></i>' + fmt(c); const b = r.querySelector('.bup'); if (b._t !== t) { b._t = t; b.innerHTML = t; } }
      setC(r, 'dis', max || me.gold < c);
      setC(r, 'ready', !max && me.gold >= c && capR > 0.97); // 한도에 막혔고 살 수 있으면 반짝
    });
    setT($('#terr'), String(g.owned(me.id).length));
    setT($('#share'), (g.gdpShare(me.id) * 100).toFixed(1) + '%');
    setW($('#share-bar'), Math.min(100, (g.gdpShare(me.id) / WIN_SHARE) * 100).toFixed(1) + '%');
    const d = new Date(2026, 0, 1); d.setDate(d.getDate() + Math.floor(g.day));
    setT($('#date'), `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`);
    setT($('#alive'), String([...g.nations.values()].filter((n) => n.alive).length));
    document.querySelectorAll('.unit-row[data-k]').forEach((r) => {
      const k = r.dataset.k, u = UNITS[k];
      setT(r.querySelector('.u-cnt'), String(Math.floor(me.units[k])));
      const can = me.gold >= u.cost && g.armyPow(me) + u.pow <= g.cap(me) && (k !== 'ship' || me.coastal);
      setC(r, 'dis', !can);
    });
    if (this.sel != null) this.renderInfo();
  }

  // ---------- 선택 국가 ----------
  select(idx) {
    this.sel = idx;
    $('#info').hidden = idx == null;
    if (idx != null) { this.renderInfo(true); this.fitInfo(); }
  }

  // 9회차: 데스크톱에서 정보 창이 화면 절반(52vh)에서 잘려 «외교» 칸이 스크롤 아래로 숨던 것 →
  //  오른쪽 아래 전황 보고(미니맵) 바로 위까지 늘림. 창을 열 때·화면 크기가 바뀔 때만 잼(매 프레임 아님)
  fitInfo() {
    const info = $('#info'), log = $('#log');
    if (info.hidden) return;
    info.style.maxHeight = '';
    if (!log || getComputedStyle(log).display === 'none') return;
    const a = info.getBoundingClientRect(), b = log.getBoundingClientRect();
    if (b.height < 40 || b.left > a.right || b.right < a.left || b.top <= a.top) return; // 겹치지 않는 배치(휴대폰 등)는 CSS 그대로
    const ui = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ui')) || 1;
    if (b.top - a.top - 10 > a.height) info.style.maxHeight = Math.round((b.top - a.top - 10) / ui) + 'px';
    if (!this._fitOn) { // 창 크기·전황 보고 높이가 바뀌면 다시 맞춤 (전황 보고가 자라며 정보 창과 겹치지 않게)
      this._fitOn = true; let q = 0; const re = () => { if (!q) q = requestAnimationFrame(() => { q = 0; this.fitInfo(); }); };
      addEventListener('resize', re); if (window.ResizeObserver) new ResizeObserver(re).observe(log);
    }
  }

  renderInfo(full = false) {
    const g = this.game, T = g.territories[this.sel], O = g.nations.get(T.owner), me = this.me;
    const occupied = T.owner !== T.home;
    const homeN = g.nations.get(T.home);
    const pow = g.armyPow(O) * O.tech;
    const key = `${this.sel}|${T.owner}`;
    if (full || this.infoKey !== key) {
      this.infoKey = key;
      $('#info').style.setProperty('--c', O.color);
      $('#info-flag').textContent = O.flag;
      // 머리줄 오른쪽에 그 나라 가상 지도자 얼굴(우리 땅·개인판 제외). 누르면 아래 지도자 칸으로
      const md = $('#info-medal'), showMd = O.id !== me.id && !leaderOf(O.id);
      md.hidden = !showMd;
      if (showMd) { md.innerHTML = leaderMedal(O, 40); md.title = `${O.name} 지도자 · ${leaderTitle(O)}`; md.onclick = () => { const m = $('#info-more'); if (m && m.offsetParent && m.getAttribute('aria-expanded') !== 'true') m.click(); requestAnimationFrame(() => $('#info-stats .leader')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })); }; }
      $('#info-title').textContent = T.name;
      const role = T.idx === O.capital ? ' · 수도' : '';
      $('#info-sub').textContent = occupied ? `${O.name} 점령지 · 원래 ${homeN.name}${role}` : `${T.cname}${T.sov ? ` (${O.name} 속령)` : ''}${role}${O.id === me.id ? ' · 우리 영토' : ''}`;
      const atk = $('#attack'); atk.hidden = O.id === me.id || !me.alive;
      $('#info-bal').onclick = () => this.openBalance(O.id);
      if (!atk.hidden) this.renderAttack();
    }
    const L = leaderOf(O.id);
    // 10회차: 판매판(실존 인물 비표시)에서는 가상 지도자 메달 + 직함·별칭 + 상황 대사 한 줄. 우리 땅이면 표시 안 함
    let lead = '';
    if (L) lead = `<div class="leader">${leaderPhoto(O.id, 'ld-big')}<span>${L[0]}</span><b>${L[1]}</b></div>`;
    else if (O.id !== me.id) {
      const ratio = g.milPow(me) / Math.max(1, g.milPow(O));
      const mood = g.truceLeft(me.id, O.id) > 0 ? 'truce' : g.atWar(me.id, O.id) ? 'war' : ratio >= 3 ? 'weak' : ratio < 0.8 ? 'strong' : 'neutral';
      lead = `<div class="leader vl">${leaderMedal(O, 64)}<span>${O.name} 지도자 · ${PERSONAS[O.persona]?.title || ''}형</span><b>${leaderTitle(O)}</b><q>${personaLine(O, mood)}</q></div>`;
    }
    const statsHtml = lead + `
      <div><span>소속 국가</span><b style="font-family:var(--body);font-size:14px">${O.flag} ${O.name}</b></div>
      <div><span>이 지방 방어력</span><b>${fmt(g.defensePower(O, T))}</b></div>
      <div><span>국가 전투력</span><b>${fmt(pow)}</b></div>
      <div><span>기술 수준</span><b>${O.tech.toFixed(2)}</b></div>
      <div><span>국가 수입</span><b>+${g.income(O).toFixed(1)}<small style="color:var(--muted)"> /일</small></b></div>
      <div><span>보유 지방</span><b>${g.owned(O.id).length}</b></div>
      <div><span>이 지방 경제</span><b>${T.gdp.toFixed(0)}</b></div>
      <div><span>면적</span><b>${fmt(T.area)}<small style="color:var(--muted)"> km²</small></b></div>
      <div class="units-mini">${UNIT_KEYS.map((k) => `<span title="${UNITS[k].name}"><svg class="ic in-ic"><use href="#i-${UNITS[k].ic}"/></svg>${Math.floor(O.units[k])}</span>`).join('')}</div>`;
    // 0.25초마다 불리므로 내용이 바뀔 때만 다시 씀 (예전엔 정보 창이 열려 있으면 매번 HTML 해석·사진 다시 붙임)
    if (full || this._statsHtml !== statsHtml) { this._statsHtml = statsHtml; $('#info-stats').innerHTML = statsHtml; }
    if (!$('#attack').hidden) this.updateAttack();
  }

  renderAttack() {
    const a = $('#attack');
    a.innerHTML = `
      <div class="sec-title">작전 명령</div>
      <div class="frac"><span>투입 병력</span><input type="range" min="0.2" max="1" step="0.05" value="${this.frac}" id="frac"><b id="frac-v">${Math.round(this.frac * 100)}%</b></div>
      <div class="atk-grid">
        <button data-kind="land"><i><svg class="ic"><use href="#i-land"/></svg></i>지상 진격<small></small></button>
        <button data-kind="sea"><i><svg class="ic"><use href="#i-sea"/></svg></i>상륙 작전<small></small></button>
        <button data-kind="air"><i><svg class="ic"><use href="#i-air"/></svg></i>공습<small></small></button>
        <button data-kind="missile"><i><svg class="ic"><use href="#i-missile"/></svg></i>미사일<small></small></button>
      </div>
      <div id="odds"></div>
      <div class="sec-title">외교</div>
      <div class="dip-grid">
        <button data-dip="truce"><i><svg class="ic"><use href="#i-dove"/></svg></i>휴전 제안<small></small></button>
        <button data-dip="annex"><i><svg class="ic"><use href="#i-capitol"/></svg></i>항복 권고<small></small></button>
      </div>`;
    $('#frac').oninput = (e) => { this.frac = +e.target.value; $('#frac-v').textContent = Math.round(this.frac * 100) + '%'; this.updateAttack(); };
    a.querySelectorAll('[data-kind]').forEach((b) => {
      b.onclick = () => {
        const e = this.game.launch(this.me.id, this.sel, b.dataset.kind, this.frac);
        if (!e) { const tl = this.game.truceLeft(this.me.id, this.game.territories[this.sel].owner); this.toast(tl > 0 ? `휴전 중이라 공격할 수 없습니다 (${Math.ceil(tl)}일 남음)` : '출동할 수 없습니다'); this.sound?.error(); } else this.refresh();
      };
    });
    // 8회차: 외교 — 군사로 막힌 중반에 휴전으로 숨 돌리기, 약한 이웃은 돈으로 통째 편입
    a.querySelectorAll('[data-dip]').forEach((b) => {
      b.onclick = () => {
        const g = this.game, O = g.territories[this.sel].owner;
        const ok = b.dataset.dip === 'truce' ? g.offerTruce(this.me.id, O) : g.annex(this.me.id, O);
        if (!ok) { this.sound?.error(); this.toast((b.dataset.dip === 'truce' ? g.truceInfo(this.me.id, O) : g.annexInfo(this.me.id, O)).why || '지금은 할 수 없습니다'); }
        this.refresh();
      };
    });
  }

  updateAttack() {
    const g = this.game, me = this.me, T = g.territories[this.sel], O = g.nations.get(T.owner);
    const opt = g.options(me.id, this.sel);
    const why = {
      land: opt.land ? `지상 전력 ${fmt(g.power(me.units, (u) => u.cls === 'ground') * this.frac)}` : '맞닿은 국경 없음',
      sea: opt.sea ? `군함 ${Math.floor(me.units.ship * this.frac)}척` : !T.coastal ? (O?.coastal ? '해안 아님' : '내륙국') : me.units.ship < 1 ? '군함 없음' : '출항할 항구 없음',
      air: opt.air ? `전투기 ${Math.floor(me.units.jet * this.frac)}대 (점령 불가)` : me.units.jet < 1 ? '전투기 없음' : '작전 반경 밖',
      missile: opt.missile ? `${Math.max(1, Math.floor(me.units.missile * Math.min(this.frac, 0.5)))}발 (점령 불가)` : me.units.missile < 1 ? '미사일 없음' : '사거리 밖',
    };
    const tl = g.truceLeft(me.id, O.id);
    document.querySelectorAll('#attack [data-kind]').forEach((b) => {
      const k = b.dataset.kind; b.disabled = !opt[k] || tl > 0; b.querySelector('small').textContent = tl > 0 && opt[k] ? `휴전 중 · ${Math.ceil(tl)}일` : why[k];
    });
    const dip = { truce: g.truceInfo(me.id, O.id), annex: g.annexInfo(me.id, O.id) };
    document.querySelectorAll('#attack [data-dip]').forEach((b) => {
      const d = dip[b.dataset.dip]; b.disabled = !d.ok; const sm = b.querySelector('small'); if (sm.textContent !== d.why) sm.textContent = d.why;
    });
    const my = g.power(me.units, (u) => u.cls === 'ground') * this.frac * me.tech * me.bal.atk;
    const def = g.defensePower(O, T);
    const r = my / (def + 0.01);
    const [txt, cls] = r > 2 ? ['압도적 우세', 'good'] : r > 1.3 ? ['우세', 'good'] : r > 0.9 ? ['박빙', 'mid'] : ['열세 — 병력을 늘리세요', 'bad'];
    const pos = Math.max(3, Math.min(97, 50 + Math.log2(Math.max(0.01, r)) * 22));
    $('#odds').innerHTML = `지상 공격 예상 <b class="${cls}">${txt}</b> <small>우리 ${fmt(my)} : 방어 ${fmt(def)}</small><div class="gauge"><i style="left:${pos}%"></i></div>`;
  }

  // ---------- 뉴스 ----------
  log({ msg, kind, day, at }) {
    const d = new Date(2026, 0, 1); d.setDate(d.getDate() + Math.floor(day));
    // HTML 해석 없이 바로 만들고, 한 프레임에 온 소식은 모아서 한 번에 붙임 (4배속 전투 중 초당 50건 가까이 와서 폰에서 무거웠음)
    const li = document.createElement('li'); if (kind) li.className = kind;
    const tm = document.createElement('time'); tm.textContent = `${d.getMonth() + 1}/${d.getDate()}`; const [ic, body] = iconize(msg); li.append(tm); if (ic) li.append(ic); li.append(body);
    if (at && this.api) { li.classList.add('go'); li.title = '눌러서 이동'; li.onclick = () => this.api.flyTo(at); }
    (this._logQ ||= []).push(li);
    if (this._logQ.length > 80) this._logQ.splice(0, this._logQ.length - 80);
    if (!this._logF) {
      this._logF = true;
      requestAnimationFrame(() => {
        this._logF = false; const q = this._logQ; this._logQ = []; const ul = $('#log-list'); if (!ul || !q.length) return;
        const fr = document.createDocumentFragment(); for (let i = q.length - 1; i >= 0; i--) fr.append(q[i]); // 새 소식이 위로
        ul.prepend(fr);
        let extra = ul.children.length - 80; while (extra-- > 0) ul.lastChild.remove();
      });
    }
    // 새 소식이 오면 전황 보고 버튼이 잠깐 반짝임 (화면 중앙 팝업은 쓰지 않음)
    // 강제 레이아웃(offsetWidth 읽기) 없이 다음 프레임에 한 번만 다시 반짝임 — 소식이 몰릴 때 폰에서 끊기던 원인
    const nowB = performance.now();
    if (!this._blinkQ && nowB - (this._blinkT || 0) > 1500) { // 반짝임은 1.5초에 한 번까지
      this._blinkQ = true; this._blinkT = nowB;
      requestAnimationFrame(() => { const tg = $('#log-toggle'); if (tg) tg.classList.remove('new'); requestAnimationFrame(() => { this._blinkQ = false; tg?.classList.add('new'); }); });
    }
  }
  // 안내·경고도 전황 보고에만 기록
  toast(msg, kind = '') {
    if (!this.game) return;
    const now = performance.now(); // 같은 안내가 연달아 쌓이지 않게
    if (this.lastToast === msg && now - this.lastToastT < 4000) return;
    this.lastToast = msg; this.lastToastT = now;
    const lead = LOG_IC.some(([e]) => msg.startsWith(e)); // 8회차: 🤖·🎥로 시작하는 안내도 직접 그린 아이콘으로 (앞에 › 를 붙이면 아이콘 바꾸기가 안 됐음)
    this.log({ msg: lead ? msg : '› ' + msg, kind: kind || 'info', day: this.game.day });
  }
  // 결과 화면: 등급 도장 → 참모 총평 → 이번 판 전공(숫자 올라가기)·계급 막대 → 새 업적·★ → 기존 숫자 칸
  // interim=true면 «국가 과업 완수» 중간 성적: 판을 끝내지 않고 닫으면 이어서 진행
  over({ win, stats, day, interim = false }) {
    const g = this.game, me = this.me, el = $('#over'); el.hidden = false;
    document.documentElement.classList.add('over-on'); // 결과 화면 위로 배너·참모 말풍선이 겹치지 않게
    const gr = gradeOf(g, win === true), m = getMeta(), r = rankOf(m.xp);
    el.querySelector('.over-kicker').textContent = interim ? '중간 성적' : '전쟁 결과';
    $('#over-title').textContent = interim ? '국가 과업 완수' : win ? '세계 정복 성공' : '패배';
    let sub = interim ? `${me.name}의 국가 과업 ★ 3개를 모두 이뤘습니다. 전쟁은 계속됩니다.` : win ? `${josa(me.name, '이가')} 세계 GDP의 60%를 장악했습니다.` : `${josa(me.name, '이가')} 멸망했습니다.`;
    if (!win && !interim && g.lastLoss) { const by = g.nations.get(g.lastLoss.by); sub += ` 마지막 지방 ${josa(g.lastLoss.t, '을를')} ${by ? by.name + '에게 ' : ''}빼앗겼습니다.`; }
    $('#over-sub').textContent = sub;
    const stamp = $('#over-grade'); stamp.className = 'grade g-' + gr.grade; stamp.querySelector('b').textContent = gr.grade; stamp.title = `점수 ${gr.score}`;
    requestAnimationFrame(() => requestAnimationFrame(() => stamp.classList.add('in'))); // 도장 찍히는 연출
    // 참모 총평: S·A 참모총장(기쁨) / B 재무장관 / C·D 외교수석(위로) / 패배 정보국장(심각)
    const lost = !win && !interim;
    const [who, mood, line] = lost ? ['spy', 's', pick3(['보고. 패인은 얇은 방어선. 다음엔 한도부터 채우십시오.', '보고. 휴전 한 번이면 시간을 벌 수 있었습니다.', '보고. 기록은 남았습니다. 다시 시작하면 됩니다.'], g.goals?.runId)]
      : gr.grade === 'S' || gr.grade === 'A' ? ['gen', 'h', gr.grade === 'S' ? '완벽한 지휘였습니다. 더 드릴 말씀이 없습니다.' : '훌륭한 전쟁이었습니다, 사령관님.']
      : gr.grade === 'B' ? ['fin', 'h', '수지 맞는 전쟁이었습니다! 다음엔 더 크게 벌어 보죠.']
      : ['dip', 'n', '아직 갈 길이 남았습니다. 약한 이웃부터, 그리고 외교를 섞어 보시지요.'];
    const A = ADVISORS[who];
    $('#over-say').innerHTML = `${advisorSvg(who, mood, 56)}<div><small style="color:${A.color}">${A.role} · ${A.name}</small><p></p></div>`; $('#over-say p').textContent = line;
    const xp = g.goals?.xp | 0;
    $('#over-xp').innerHTML = g.practice ? `<div class="ox-practice">연습 판 — 전공·업적·★가 기록되지 않았습니다</div>`
      : `<div class="ox-gain"><span>이번 판 전공</span><b id="over-xp-n">+0</b>${g.opts.diff && DIFFS[g.opts.diff].xp !== 1 ? `<em>${DIFFS[g.opts.diff].name} ×${DIFFS[g.opts.diff].xp}</em>` : ''}</div><div class="rank-strip" id="over-rank"></div>`;
    if (!g.practice) {
      this.rankStrip($('#over-rank'));
      const bar = $('#over-rank .rs-bar i'), to = bar.style.width; bar.style.width = '0%';
      const nEl = $('#over-xp-n'), t0 = performance.now();
      const step = (t) => { const k = Math.min(1, (t - t0) / 700), e = 1 - Math.pow(1 - k, 3); nEl.textContent = '+' + Math.round(xp * e).toLocaleString(); if (k < 1 && !el.hidden) requestAnimationFrame(step); else { nEl.textContent = '+' + xp.toLocaleString(); bar.style.width = to; } };
      requestAnimationFrame(step);
    }
    const newAch = (g.goals?.newAch || []).map((id) => ACH.find((a) => a.id === id)).filter(Boolean);
    const starRows = (g.goals?.list || []).map((p, i) => (g.goals.done?.[i] ? `<li class="st"><svg class="ic st on"><use href="#i-star"/></svg>${goalTitle(p)}</li>` : '')).join('');
    // 첫 승리처럼 업적이 한꺼번에 많이 뜨면 전공 큰 것 6개만 보이고 나머지는 «외 N개»(카드가 화면보다 길어지지 않게)
    const MAXCH = 6, shownAch = newAch.length > MAXCH + 1 ? [...newAch].sort((a, b) => b.xp - a.xp).slice(0, MAXCH) : newAch, restAch = newAch.length - shownAch.length;
    $('#over-new').innerHTML = starRows + shownAch.map((a) => `<li><svg class="ic"><use href="#i-trophy"/></svg>${a.t}<em>+${a.xp}</em></li>`).join('') + (restAch > 0 ? `<li class="more" title="전적 · 업적 화면에서 모두 볼 수 있습니다">외 업적 ${restAch}개<em>+${newAch.filter((a) => !shownAch.includes(a)).reduce((s, a) => s + a.xp, 0)}</em></li>` : '');
    $('#over-new').hidden = !starRows && !newAch.length;
    const items = [['경과 일수', Math.floor(day)], ['지방 점령', stats.captured], ['지방 상실', stats.lost], ['출정 횟수', stats.battles], ['방어 성공', stats.repelled], ['멸망시킨 나라', stats.eliminated], ['생산한 병력', stats.built], ['최대 장악률', (stats.peak * 100).toFixed(1) + '%'], ['작전 목표 달성', `${g.missions?.i ?? 0} / ${MISSIONS.length}`], ['국가 강화', stats.upgrades ?? 0], ['수도 함락', stats.capitals ?? 0], ['남은 지방', g.owned(me.id).length], ['평화 편입', stats.annexed ?? 0], ['휴전 합의', stats.truces ?? 0], ['국가 과업', `★ ${gr.stars} / 3`]];
    $('#over-stats').innerHTML = items.map(([k, v]) => `<div><b>${v}</b><span>${k}</span></div>`).join('');
    const btn = $('#over-btn'), menu = $('#over-menu');
    btn.textContent = interim ? '계속하기' : lost ? '다시 도전' : '새 게임';
    menu.hidden = interim;
    btn.onclick = interim ? () => { el.hidden = true; document.documentElement.classList.remove('over-on'); this.api.pause(false); } : () => { document.documentElement.classList.remove('over-on'); this.api.newGame(); };
    menu.onclick = () => location.reload();
    if (interim) this.api.pause(true);
    // 버튼에 초점을 주면 카드가 버튼 쪽으로 스크롤돼 등급 도장·제목이 화면 밖으로 밀렸음 → 스크롤 없이 초점, 맨 위에서 열기
    const card = el.querySelector('.over-card'); btn.focus({ preventScroll: true }); card.scrollTop = 0; requestAnimationFrame(() => { card.scrollTop = 0; });
  }


  // ---------- 밸런스 편집기 ----------
  openBalance(focusId) {
    const el = $('#balance'); el.hidden = false;
    const b = this.bal;
    const fields = [['eco', '경제력', 0.1, 10, 0.1], ['atk', '공격력', 0.1, 10, 0.1], ['def', '방어력', 0.1, 10, 0.1], ['troops', '병력', 0.1, 10, 0.1], ['aggr', 'AI 호전성', 0, 5, 0.1], ['gold', '추가 자금', 0, 100000, 100]];
    $('#g-aggr').value = b.aggr ?? 1; $('#g-focus').value = b.playerFocus ?? 1;
    $('#g-aggr').oninput = (e) => { b.aggr = balNum(+e.target.value, [0, 5], 1); if (this.game) { this.game.opts.aggr = b.aggr; this.markPractice(); } saveBalance(b); };
    $('#g-focus').oninput = (e) => { b.playerFocus = balNum(+e.target.value, [0, 5], 1); if (this.game) { this.game.opts.playerFocus = b.playerFocus; this.markPractice(); } saveBalance(b); };
    const tbody = $('#bal-rows');
    const render = (q = '') => {
      tbody.innerHTML = '';
      const list = this.nationList.filter((n) => !q || n.name.includes(q));
      list.sort((x, y) => (y.id === focusId) - (x.id === focusId) || (!!b.nations[y.id]) - (!!b.nations[x.id]) || y.gdp - x.gdp);
      list.slice(0, q ? 250 : 60).forEach((n) => {
        const cur = { ...DEFAULT_BAL, ...(b.nations[n.id] || {}) };
        const tr = h(`<tr class="${b.nations[n.id] ? 'mod' : ''} ${n.id === focusId ? 'focus' : ''}"><td class="nm"><span class="fl">${n.flag}</span>${n.name}</td></tr>`);
        for (const [k, , min, max, step] of fields) {
          const td = h(`<td><input type="number" min="${min}" max="${max}" step="${step}" value="${cur[k]}"></td>`);
          td.firstChild.onchange = (e) => { this.setBal(n.id, k, +e.target.value); tr.classList.add('mod'); };
          tr.appendChild(td);
        }
        const act = h(`<td class="act"><button class="x2">×2</button><button class="rs">↺</button></td>`);
        act.querySelector('.x2').onclick = () => { for (const k of ['eco', 'atk', 'def', 'troops']) this.setBal(n.id, k, +((b.nations[n.id]?.[k] ?? 1) * 2).toFixed(2)); render(q); };
        act.querySelector('.rs').onclick = () => { delete b.nations[n.id]; saveBalance(b); this.applyBal(n.id); this.markPractice(); render(q); };
        tr.appendChild(act);
        tbody.appendChild(tr);
      });
    };
    render();
    $('#bal-search').value = ''; $('#bal-search').oninput = (e) => render(e.target.value.trim());
    $('#bal-close').onclick = () => { el.hidden = true; this.refresh(); this._startNote?.(); };
    el.querySelectorAll('[data-preset]').forEach((btn) => { btn.onclick = () => { this.preset(btn.dataset.preset); render(); }; });
    $('#bal-export').onclick = () => {
      const blob = new Blob([JSON.stringify(b, null, 2)], { type: 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = '세계정복-밸런스.json'; a.click();
    };
    $('#bal-import').onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      try { const j = JSON.parse(await f.text()); if (!j || typeof j !== 'object' || Array.isArray(j)) throw 0; Object.assign(b, j); cleanBalance(b); saveBalance(b); Object.keys(b.nations).forEach((id) => this.applyBal(id)); this.markPractice(); render(); this.toast('밸런스를 불러왔습니다'); } catch { this.toast('파일을 읽을 수 없습니다'); }
    };
  }

  setBal(id, k, v) {
    const b = this.bal; v = balNum(v, BAL_RANGE[k] || [0, 1e9], DEFAULT_BAL[k] ?? 1); // 빈 칸·범위 밖 값은 범위 안으로
    b.nations[id] = { ...(b.nations[id] || {}), [k]: v };
    saveBalance(b); this.applyBal(id); this.markPractice();
  }

  // 게임 중이면 즉시 반영 (병력 배율을 올리면 그만큼 병력도 늘려준다)
  applyBal(id) {
    const n = this.game?.nations.get(id);
    if (!n) return;
    const nb = { ...DEFAULT_BAL, ...(this.bal.nations[id] || {}) };
    const ratio = nb.troops / n.bal.troops;
    if (ratio > 1 && isFinite(ratio)) for (const k of UNIT_KEYS) n.units[k] *= ratio; // 0에서 올리는 경우(무한대)는 곱하지 않음
    if (nb.gold > n.bal.gold) n.gold += nb.gold - n.bal.gold;
    n.bal = nb;
  }

  preset(p) {
    const b = this.bal;
    if (p === 'reset') { b.nations = {}; b.aggr = 1; b.playerFocus = 1; }
    if (p === 'korea') b.nations.KR = { eco: 3, atk: 2, def: 2, troops: 3, aggr: 1, gold: 5000 };
    if (p === 'eastasia') for (const id of ['CN', 'JP', 'KP', 'RU', 'US', 'TW']) b.nations[id] = { ...(b.nations[id] || {}), aggr: 2.5 };
    if (p === 'underdog') for (const n of this.nationList) if (n.gdp < 150) b.nations[n.id] = { ...(b.nations[n.id] || {}), troops: 2, def: 1.8 };
    if (p === 'nerf') for (const id of ['US', 'CN', 'RU']) b.nations[id] = { ...(b.nations[id] || {}), eco: 0.5, troops: 0.6 };
    saveBalance(b);
    if (this.game) { for (const n of this.game.nations.values()) this.applyBal(n.id); this.game.opts.aggr = b.aggr; this.markPractice(); }
    $('#g-aggr').value = b.aggr; $('#g-focus').value = b.playerFocus;
    this.toast('프리셋을 적용했습니다');
  }
}
