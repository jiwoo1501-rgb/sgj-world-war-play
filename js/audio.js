import { VOICE } from './voice-map.js'; // 녹음된 참모 대사(문장 → 파일 이름). tools/make_voice.mjs 가 만듦
// 배경음악·효과음: 파일 없이 Web Audio로 실시간 합성
// 음악은 D단조 전쟁 테마(현악 오스티나토 + 패드 + 타이코 + 스네어 + 금관), 전투 강도에 따라 층이 쌓인다.
const PREF_KEY = 'sgj-audio-v1';
// 실제 녹음 효과음 (sfx/CREDITS.md 참고) — 불러오기 전이나 실패 시에는 합성음 사용
const SAMPLES = ['explosion1', 'explosion2', 'explosion3', 'explosion_far', 'cannon', 'rifle1', 'rifle2', 'rifle3', 'rifle_heavy1', 'rifle_heavy2', 'pistol', 'gunshot', 'horn', 'jet', 'siren'];
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function loadPref() {
  const def = { music: 0.55, sfx: 0.8, muted: false };
  try {
    // 안정성 회차(12-10): 숫자가 아닌 값이 저장돼 있으면 기본값으로 (전엔 첫 터치에서 setTargetAtTime 예외 → 배경음악이 시작되지 않았음)
    const p = { ...def, ...JSON.parse(localStorage.getItem(PREF_KEY) || '{}') };
    for (const k of ['music', 'sfx']) p[k] = typeof p[k] === 'number' && isFinite(p[k]) ? clamp(p[k], 0, 1) : def[k];
    p.muted = p.muted === true;
    return p;
  } catch { return def; }
}

// 코드 진행 (근음 midi, 구성음 midi)
const SECTIONS = {
  A: [[38, [50, 53, 57]], [34, [46, 50, 53]], [41, [53, 57, 60]], [36, [48, 52, 55]]],      // Dm Bb F C
  B: [[43, [55, 58, 62]], [38, [50, 53, 57]], [45, [57, 61, 64]], [38, [50, 53, 57]]],      // Gm Dm A Dm
};
const FORM = ['A', 'A', 'B', 'A'];
// 금관 선율: [16분음표 위치, 길이(16분), midi]  — 2마디 단위
const MOTIF_A = [[0, 6, 62], [6, 2, 69], [8, 4, 65], [12, 4, 67], [16, 12, 69], [28, 4, 65]];
const MOTIF_B = [[0, 4, 67], [4, 4, 70], [8, 8, 69], [16, 4, 64], [20, 4, 65], [24, 8, 62]];

export class Sound {
  constructor() {
    this.pref = loadPref();
    this.ctx = null;
    this.intensity = 0.3; this.target = 0.3;
    this.last = {};
  }

  // 사용자 첫 조작 때 호출 (브라우저 자동재생 정책)
  unlock() {
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {} // iOS 무음 스위치가 켜져 있어도 재생
    if (this.ctx) { if (this.ctx.state !== 'running') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = this.ctx = new AC({ latencyHint: 'interactive' });
    if (c.state !== 'running') c.resume();
    this.master = c.createGain();
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.005; comp.release.value = 0.25;
    this.master.connect(comp).connect(c.destination);
    this.musicBus = c.createGain(); this.musicBus.connect(this.master);
    this.sfxBus = c.createGain(); this.sfxBus.connect(this.master);
    this.reverb = c.createConvolver(); // 8회차: 잔향·잡음 버퍼(약 65만 개 값)를 첫 터치 안에서 다 만들면 폰에서 0.1초 넘게 멈춤 → 버퍼만 만들고 값은 쉬는 틈에 나눠 채움
    this.fillQ = [];
    this.revGain = c.createGain(); this.revGain.gain.value = 0.35;
    this.reverb.connect(this.revGain).connect(this.master);
    this.noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    this.fillQ.push([(a, b) => { for (let i = a; i < b; i++) d[i] = Math.random() * 2 - 1; }, d.length]);
    this.ensureBuffers();
    const ir = this.impulse(2.8); this.fillQ.push([ir.fill, ir.n, () => { this.reverb.buffer = ir.b; }]); // 잔향은 다 채운 뒤 붙임(붙일 때 값을 복사하므로)
    this.runFill();
    this.loadSamples();
    this.applyPref();
    this.step = 0; this.nextT = c.currentTime + 0.1;
    this.timer = setInterval(() => this.schedule(), 25);
  }

  impulse(sec) {
    const c = this.ctx, n = c.sampleRate * sec, b = c.createBuffer(2, n, c.sampleRate);
    const d0 = b.getChannelData(0), d1 = b.getChannelData(1);
    return { b, n, fill: (a, e) => { for (let i = a; i < e; i++) { const k = Math.pow(1 - i / n, 2.6); d0[i] = (Math.random() * 2 - 1) * k; d1[i] = (Math.random() * 2 - 1) * k; } } };
  }
  // 큐: [채움 함수, 길이, (끝나면 부를 함수)] 묶음을 한 번에 2만 개씩, 화면을 멈추지 않게 이어서 채움
  runFill() {
    const q = this.fillQ; if (!q?.length && !this._job) return;
    let job = this._job; if (!job) { const [fn, n, done] = q.shift(); job = this._job = { fn, n, done, i: 0 }; }
    const e = Math.min(job.n, job.i + 20000); job.fn(job.i, e); job.i = e;
    if (e >= job.n) { this._job = null; job.done?.(); }
    if (q.length || this._job) setTimeout(() => this.runFill(), 0);
  }

  applyPref() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, p = this.pref;
    this.master.gain.setTargetAtTime(p.muted ? 0 : 1, t, 0.05);
    this.musicBus.gain.setTargetAtTime(p.music * 2.2, t, 0.1);
    this.sfxBus.gain.setTargetAtTime(p.sfx, t, 0.05);
  }
  setPref(k, v) { if (k !== 'muted') v = isFinite(v) ? clamp(+v, 0, 1) : this.pref[k]; this.pref[k] = v; try { localStorage.setItem(PREF_KEY, JSON.stringify(this.pref)); } catch {} this.applyPref(); }
  setIntensity(v) { this.target = clamp(v, 0, 1); }

  // ---------- 공통 부품 ----------
  env(g, t, a, peak, dec, sus = 0.0001) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, sus), t + a + dec);
  }
  noise(t, dur) { const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true; s.start(t, Math.random()); s.stop(t + dur); return s; }
  out(bus, pan = 0, rev = 0.2) {
    const c = this.ctx, g = c.createGain(), p = c.createStereoPanner ? c.createStereoPanner() : null;
    if (p) { p.pan.value = clamp(pan, -1, 1); g.connect(p).connect(bus); } else g.connect(bus);
    if (rev > 0) { const s = c.createGain(); s.gain.value = rev; g.connect(s).connect(this.reverb); }
    return g;
  }
  ok(key, gap) { // 같은 소리가 너무 자주 겹치지 않게
    if (!this.ctx || this.pref.muted) return false;
    const now = this.ctx.currentTime;
    if (now - (this.last[key] || 0) < gap) return false;
    this.last[key] = now; return true;
  }

  loadSamples() {
    this.smp = {};
    for (const n of SAMPLES) {
      fetch(`sfx/${n}.mp3`).then((r) => r.arrayBuffer())
        .then((b) => new Promise((ok, no) => { this.ctx.decodeAudioData(b, ok, no)?.catch?.(() => {}); }))
        .then((buf) => { this.smp[n] = buf; }).catch(() => {});
    }
  }
  play(name, out, t, { rate = 1, gain = 1, offset = 0, dur, fadeIn = 0, fadeOut = 0 } = {}) {
    const b = this.smp?.[name]; if (!b) return null;
    const c = this.ctx, s = c.createBufferSource(); s.buffer = b; s.playbackRate.value = rate;
    const g = c.createGain();
    if (fadeIn) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + fadeIn); } else g.gain.value = gain;
    const len = dur ?? (b.duration - offset) / rate;
    if (fadeOut) { g.gain.setValueAtTime(gain, t + Math.max(fadeIn, len - fadeOut)); g.gain.exponentialRampToValueAtTime(0.0001, t + len); }
    s.connect(g).connect(out); s.start(t, offset, dur ? dur * rate : undefined);
    return s;
  }
  whistle(vol = 1, pan = 0) { // 날아오는 포탄 소리
    if (vol < 0.15 || !this.ok('whis', 0.5)) return;
    const c = this.ctx, { g: o, t } = this.sfxOut(vol, pan, 0.2, 0);
    const s = c.createOscillator(); s.type = 'sine';
    s.frequency.setValueAtTime(2300, t); s.frequency.exponentialRampToValueAtTime(650, t + 0.9);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.1 * vol, t + 0.5); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.95);
    s.connect(g).connect(o); s.start(t); s.stop(t + 1);
  }

  // ---------- 효과음 (사실감: 거리 필터 + 지연 + 야외 메아리 + 여러 층) ----------
  // vol이 작을수록 멀리 있는 소리 → 고음이 깎이고 늦게 들리며 울림이 커진다
  // (안정성 회차 12-10: 이름이 voice였는데 아래 참모 목소리 voice(who, text)와 겹쳐 덮어써져, 소리가 켜진 뒤 전투 효과음마다 예외가 났음 → sfxOut으로 바꿈)
  sfxOut(vol, pan, rev = 0.25, echo = 0.2) {
    const c = this.ctx, far = clamp(1 - vol, 0, 1);
    const g = c.createGain();
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900 + 17000 * Math.pow(1 - far, 2.2); lp.Q.value = 0.3;
    const p = c.createStereoPanner ? c.createStereoPanner() : null;
    g.connect(lp);
    let tail = lp; if (p) { p.pan.value = clamp(pan, -1, 1); lp.connect(p); tail = p; }
    tail.connect(this.sfxBus);
    const rs = c.createGain(); rs.gain.value = rev + far * 0.5; tail.connect(rs).connect(this.reverb);
    if (echo > 0) { const es = c.createGain(); es.gain.value = echo * (0.5 + far); tail.connect(es).connect(this.echoIn); }
    return { g, t: c.currentTime + far * 0.22 + 0.005 }; // 먼 곳은 소리가 늦게 도착
  }
  buf(type, t, dur, rate = 1) { const s = this.ctx.createBufferSource(); s.buffer = type === 'brown' ? this.brownBuf : type === 'pink' ? this.pinkBuf : this.noiseBuf; s.loop = true; s.playbackRate.value = rate; s.start(t, Math.random() * 1.5); s.stop(t + dur); return s; }
  filt(type, f, q = 0.7) { const b = this.ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; }
  gainEnv(t, a, peak, dec) { const g = this.ctx.createGain(); this.env(g, t, a, peak, dec); return g; }
  ensureBuffers() {
    if (this.brownBuf) return;
    const c = this.ctx, n = c.sampleRate * 2;
    this.brownBuf = c.createBuffer(1, n, c.sampleRate); this.pinkBuf = c.createBuffer(1, n, c.sampleRate);
    const br = this.brownBuf.getChannelData(0), pk = this.pinkBuf.getChannelData(0);
    let last = 0, b0 = 0, b1 = 0, b2 = 0;
    const fill = (a, e) => { for (let i = a; i < e; i++) {
      const w = Math.random() * 2 - 1;
      last = (last + 0.02 * w) / 1.02; br[i] = last * 3.5;
      b0 = 0.99765 * b0 + w * 0.099; b1 = 0.963 * b1 + w * 0.2965; b2 = 0.57 * b2 + w * 1.0526; pk[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2;
    } };
    if (this.fillQ) this.fillQ.push([fill, n]); else fill(0, n);
    // 야외 메아리(산·건물 반사): 지연 + 피드백 + 고음 감쇠
    this.echoIn = c.createGain();
    const d = c.createDelay(1); d.delayTime.value = 0.29;
    const fb = c.createGain(); fb.gain.value = 0.32;
    const lp = this.filt('lowpass', 1600);
    this.echoIn.connect(d); d.connect(lp).connect(fb).connect(d); lp.connect(this.master);
    // 저음 펀치용 포화
    const cv = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; cv[i] = Math.tanh(x * 2.5); }
    this.shaperCurve = cv;
  }

  explosion(vol = 1, pan = 0, size = 1) {
    if (vol < 0.03 || !this.ok('exp', 0.06 / size)) return;
    this.ensureBuffers();
    const c = this.ctx, { g: o, t } = this.sfxOut(vol, pan, 0.3, 0.35);
    if (this.smp?.explosion1) {
      const name = vol < 0.3 ? pick(['explosion_far', 'explosion3']) : pick(['explosion1', 'explosion2', 'explosion3']);
      this.play(name, o, t, { rate: clamp((0.82 + Math.random() * 0.3) / Math.sqrt(size), 0.6, 1.25), gain: 0.9 * vol * Math.min(1.4, 0.6 + size * 0.5) });
      if (size < 0.8) return;
      // 큰 폭발은 초저음 충격을 덧댐
      const sub = c.createOscillator(); sub.frequency.setValueAtTime(58, t); sub.frequency.exponentialRampToValueAtTime(24, t + 0.8);
      sub.connect(this.gainEnv(t, 0.003, 0.9 * vol, 0.9 * size)).connect(o); sub.start(t); sub.stop(t + 1.3);
      return;
    }
    // 1) 순간 파열음
    if (vol > 0.35) { const cr = this.buf('white', t, 0.03); const g = this.gainEnv(t, 0.001, 0.9 * vol, 0.025); cr.connect(this.filt('highpass', 1200)).connect(g).connect(o); }
    // 2) 폭발 몸통: 갈색 잡음이 닫히는 필터
    const body = this.buf('brown', t, 3); const bf = this.filt('lowpass', 3500 * size);
    bf.frequency.setValueAtTime(3500 * size, t); bf.frequency.exponentialRampToValueAtTime(160, t + 0.9 * size);
    body.connect(bf).connect(this.gainEnv(t, 0.004, 1.3 * vol, 1.8 * size)).connect(o);
    // 3) 초저음 충격 (포화로 펀치감)
    const sub = c.createOscillator(); sub.frequency.setValueAtTime(62, t); sub.frequency.exponentialRampToValueAtTime(24, t + 0.9);
    const sg = this.gainEnv(t, 0.003, 1.2 * vol * Math.min(1.3, size), 1.1 * size);
    const ws = c.createWaveShaper(); ws.curve = this.shaperCurve;
    const sh = c.createGain(); sh.gain.value = 0.7;
    sub.connect(sg).connect(ws).connect(sh).connect(o); sub.start(t); sub.stop(t + 1.6);
    // 4) 긴 우르릉 여운
    const rum = this.buf('brown', t + 0.1, 4); rum.connect(this.filt('lowpass', 140)).connect(this.gainEnv(t + 0.1, 0.25, 0.7 * vol * size, 3 * size)).connect(o);
    // 5) 파편·흙 떨어지는 소리
    if (size > 0.7 && vol > 0.25) for (let i = 0; i < 7; i++) {
      const tt = t + 0.25 + Math.random() * 1.1; const d = this.buf('white', tt, 0.04);
      d.connect(this.filt('bandpass', 2000 + Math.random() * 4000, 2)).connect(this.gainEnv(tt, 0.001, 0.12 * vol * Math.random(), 0.03)).connect(o);
    }
  }
  shot(o, t, vol, heavy = false) { // 총성 한 발
    const cr = this.buf('white', t, 0.02); cr.connect(this.filt('highpass', 2500)).connect(this.gainEnv(t, 0.0005, 0.8 * vol, 0.012)).connect(o);
    const bd = this.buf('white', t, 0.15); bd.connect(this.filt('bandpass', heavy ? 700 : 1300 + Math.random() * 300, 1.1)).connect(this.gainEnv(t, 0.001, 0.55 * vol, heavy ? 0.14 : 0.08)).connect(o);
    const th = this.ctx.createOscillator(); th.frequency.setValueAtTime(heavy ? 120 : 190, t); th.frequency.exponentialRampToValueAtTime(60, t + 0.05);
    th.connect(this.gainEnv(t, 0.001, 0.35 * vol, 0.05)).connect(o); th.start(t); th.stop(t + 0.1);
  }
  gunfire(vol = 1, pan = 0) {
    if (vol < 0.05 || !this.ok('gun', 0.22)) return;
    this.ensureBuffers();
    const { g: o, t } = this.sfxOut(vol, pan, 0.2, 0.45);
    if (this.smp?.rifle1) {
      if (Math.random() < 0.6) { // 기관총 연사
        const k = 6 + Math.floor(Math.random() * 10); let tt = t;
        for (let i = 0; i < k; i++) { this.play(pick(['rifle1', 'rifle2', 'rifle3']), o, tt, { rate: 1.05 + Math.random() * 0.3, gain: 0.55 * vol }); tt += 0.07 + Math.random() * 0.015; }
      } else { // 소총 산발
        const k = 1 + Math.floor(Math.random() * 3); let tt = t;
        for (let i = 0; i < k; i++) { this.play(pick(['rifle_heavy1', 'rifle_heavy2', 'pistol', 'gunshot']), o, tt, { rate: 0.9 + Math.random() * 0.25, gain: 0.6 * vol }); tt += 0.18 + Math.random() * 0.4; }
      }
      return;
    }
    const auto = Math.random() < 0.6; // 기관총 연사 또는 소총 산발
    const k = auto ? 5 + Math.floor(Math.random() * 9) : 1 + Math.floor(Math.random() * 3);
    let tt = t;
    for (let i = 0; i < k; i++) { this.shot(o, tt, vol * (0.8 + Math.random() * 0.2), auto && Math.random() < 0.3); tt += auto ? 0.075 + Math.random() * 0.012 : 0.15 + Math.random() * 0.35; }
  }
  cannon(vol = 1, pan = 0) {
    if (vol < 0.05 || !this.ok('can', 0.12)) return;
    this.ensureBuffers();
    const c = this.ctx, { g: o, t } = this.sfxOut(vol, pan, 0.3, 0.6);
    if (this.smp?.cannon) {
      this.play('cannon', o, t, { rate: 0.85 + Math.random() * 0.25, gain: 0.95 * vol });
      const s = c.createOscillator(); s.frequency.setValueAtTime(80, t); s.frequency.exponentialRampToValueAtTime(30, t + 0.4);
      s.connect(this.gainEnv(t, 0.002, 0.7 * vol, 0.45)).connect(o); s.start(t); s.stop(t + 0.6);
      return;
    }
    const cr = this.buf('white', t, 0.04); cr.connect(this.filt('highpass', 800)).connect(this.gainEnv(t, 0.0005, 1.0 * vol, 0.03)).connect(o);
    const bm = this.buf('brown', t, 1.2); const f = this.filt('lowpass', 1400); f.frequency.exponentialRampToValueAtTime(200, t + 0.5);
    bm.connect(f).connect(this.gainEnv(t, 0.002, 1.2 * vol, 0.7)).connect(o);
    const s = c.createOscillator(); s.frequency.setValueAtTime(90, t); s.frequency.exponentialRampToValueAtTime(32, t + 0.4);
    s.connect(this.gainEnv(t, 0.002, 1.0 * vol, 0.45)).connect(o); s.start(t); s.stop(t + 0.6);
  }
  jet(vol = 1, pan = 0) {
    if (vol < 0.05 || !this.ok('jet', 0.9)) return;
    this.ensureBuffers();
    const c = this.ctx, { g: o, t } = this.sfxOut(vol, pan, 0.3, 0.2);
    if (this.smp?.jet) { // 실제 제트기 녹음 + 도플러
      const s = this.play('jet', o, t, { offset: Math.random() * 7, dur: 4.5, gain: 1.1 * vol, fadeIn: 1.2, fadeOut: 1.8 });
      if (s) { s.playbackRate.setValueAtTime(1.12, t); s.playbackRate.linearRampToValueAtTime(0.88, t + 4.5); }
      return;
    }
    const dur = 3.4, mid = t + 1.3;
    // 제트 굉음 (도플러: 다가올 땐 높고 지나가면 낮게)
    const roar = this.buf('pink', t, dur); const bp = this.filt('bandpass', 900, 0.6);
    bp.frequency.setValueAtTime(700, t); bp.frequency.exponentialRampToValueAtTime(1600, mid); bp.frequency.exponentialRampToValueAtTime(380, t + dur);
    const rg = c.createGain(); rg.gain.setValueAtTime(0.0001, t); rg.gain.exponentialRampToValueAtTime(0.9 * vol, mid); rg.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    roar.connect(bp).connect(rg).connect(o);
    const low = this.buf('brown', t, dur); const lg = c.createGain(); lg.gain.setValueAtTime(0.0001, t); lg.gain.exponentialRampToValueAtTime(0.8 * vol, mid + 0.15); lg.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    low.connect(this.filt('lowpass', 260)).connect(lg).connect(o);
    // 터빈 휘파람
    for (const det of [-10, 12]) {
      const w = c.createOscillator(); w.type = 'sawtooth'; w.detune.value = det;
      w.frequency.setValueAtTime(3300, t); w.frequency.exponentialRampToValueAtTime(2900, mid); w.frequency.exponentialRampToValueAtTime(1700, t + dur);
      const wg = c.createGain(); wg.gain.setValueAtTime(0.0001, t); wg.gain.exponentialRampToValueAtTime(0.03 * vol, mid - 0.2); wg.gain.exponentialRampToValueAtTime(0.0001, mid + 0.8);
      w.connect(this.filt('bandpass', 3000, 4)).connect(wg).connect(o); w.start(t); w.stop(t + dur);
    }
  }
  missile(vol = 1, pan = 0) {
    if (vol < 0.05 || !this.ok('mis', 0.35)) return;
    this.ensureBuffers();
    const c = this.ctx, { g: o, t } = this.sfxOut(vol, pan, 0.35, 0.5);
    // 점화 폭음
    const ig = this.buf('brown', t, 0.6); ig.connect(this.filt('lowpass', 900)).connect(this.gainEnv(t, 0.002, 1.1 * vol, 0.4)).connect(o);
    // 로켓 분사: 거친 굉음 + 지글거림
    const roar = this.buf('white', t, 3); const bp = this.filt('bandpass', 700, 0.5);
    bp.frequency.setValueAtTime(500, t); bp.frequency.exponentialRampToValueAtTime(1400, t + 0.6); bp.frequency.exponentialRampToValueAtTime(500, t + 3);
    const am = c.createGain(); am.gain.value = 0.6;
    const lfo = c.createOscillator(); lfo.type = 'square'; lfo.frequency.value = 23; const lg = c.createGain(); lg.gain.value = 0.35; lfo.connect(lg).connect(am.gain); lfo.start(t); lfo.stop(t + 3);
    roar.connect(bp).connect(am).connect(this.gainEnv(t, 0.05, 0.8 * vol, 2.8)).connect(o);
    const rb = this.buf('brown', t, 3); rb.connect(this.filt('lowpass', 200)).connect(this.gainEnv(t, 0.1, 0.9 * vol, 2.6)).connect(o);
  }
  horn(vol = 1, pan = 0) {
    if (vol < 0.05 || !this.ok('horn', 2)) return;
    this.ensureBuffers();
    const c = this.ctx, { g: o, t } = this.sfxOut(vol, pan, 0.5, 0.7);
    if (this.smp?.horn) { this.play('horn', o, t, { gain: 0.8 * vol, dur: 5, fadeOut: 1.5 }); return; }
    const f = this.filt('lowpass', 900, 0.8); const formant = this.filt('peaking', 320, 2); formant.gain.value = 8;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5 * vol, t + 0.25);
    g.gain.setValueAtTime(0.5 * vol, t + 1.6); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.3);
    formant.connect(f).connect(g).connect(o);
    const vib = c.createOscillator(); vib.frequency.value = 4; const vg = c.createGain(); vg.gain.value = 5; vib.connect(vg); vib.start(t); vib.stop(t + 2.4);
    for (const [fr, type] of [[73, 'sawtooth'], [146.5, 'sawtooth'], [110, 'square']]) {
      const s = c.createOscillator(); s.type = type; s.frequency.value = fr; vg.connect(s.detune);
      const sg = c.createGain(); sg.gain.value = type === 'square' ? 0.15 : 0.4; s.connect(sg).connect(formant); s.start(t); s.stop(t + 2.4);
    }
  }
  march(vol = 1, pan = 0) { // 전차 엔진 + 궤도 삐걱임 + 군화 발소리
    if (vol < 0.05 || !this.ok('march', 1)) return;
    this.ensureBuffers();
    const c = this.ctx, { g: o, t } = this.sfxOut(vol, pan, 0.15, 0.2);
    const eng = c.createOscillator(); eng.type = 'sawtooth'; eng.frequency.setValueAtTime(34, t); eng.frequency.linearRampToValueAtTime(46, t + 0.8);
    const am = c.createGain(); am.gain.value = 0.6; const lfo = c.createOscillator(); lfo.frequency.value = 11; const lg = c.createGain(); lg.gain.value = 0.35; lfo.connect(lg).connect(am.gain);
    eng.connect(this.filt('lowpass', 260)).connect(am).connect(this.gainEnv(t, 0.3, 0.6 * vol, 2)).connect(o);
    eng.start(t); eng.stop(t + 2.4); lfo.start(t); lfo.stop(t + 2.4);
    const rattle = this.buf('brown', t, 2.2, 1.5); rattle.connect(this.filt('bandpass', 180, 1)).connect(this.gainEnv(t, 0.3, 0.5 * vol, 1.8)).connect(o);
    for (let i = 0; i < 10; i++) { // 궤도 금속음
      const tt = t + 0.2 + i * 0.17 + Math.random() * 0.03; const n = this.buf('white', tt, 0.05);
      n.connect(this.filt('bandpass', 2600 + Math.random() * 800, 8)).connect(this.gainEnv(tt, 0.002, 0.2 * vol, 0.04)).connect(o);
    }
    for (let i = 0; i < 12; i++) { // 군화
      const tt = t + i * 0.14 + Math.random() * 0.02; const n = this.buf('pink', tt, 0.06);
      n.connect(this.filt('bandpass', 420, 1.5)).connect(this.gainEnv(tt, 0.002, 0.22 * vol, 0.05)).connect(o);
    }
  }
  // 전투 중 멀리서 들리는 포성·총성 (분위기)
  ambience(I) {
    if (!this.ctx || this.pref.muted || I < 0.35) return;
    if (Math.random() < 0.06 * I) this.explosion(0.12 + Math.random() * 0.15, Math.random() * 1.6 - 0.8, 1.2);
    else if (Math.random() < 0.05 * I) this.gunfire(0.1 + Math.random() * 0.12, Math.random() * 1.6 - 0.8);
  }
  alarm() {
    if (!this.ok('alarm', 6)) return;
    if (this.smp?.siren) { this.play('siren', this.out(this.sfxBus, 0, 0.3), this.ctx.currentTime, { gain: 0.35, dur: 3.5, fadeIn: 0.3, fadeOut: 1 }); return; }
    const c = this.ctx, t = c.currentTime, o = this.out(this.sfxBus, 0, 0.3);
    const s = c.createOscillator(); s.type = 'square';
    for (let i = 0; i < 3; i++) { s.frequency.setValueAtTime(620, t + i * 0.5); s.frequency.linearRampToValueAtTime(900, t + i * 0.5 + 0.4); }
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1800;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.05); g.gain.setValueAtTime(0.12, t + 1.3); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.5);
    s.connect(f).connect(g).connect(o); s.start(t); s.stop(t + 1.6);
  }
  brassChord(notes, t, dur, vol, bus = this.sfxBus) {
    const c = this.ctx, o = this.out(bus, 0, 0.45);
    for (const m of notes) {
      for (const det of [-6, 6]) {
        const s = c.createOscillator(); s.type = 'sawtooth'; s.frequency.value = mtof(m); s.detune.value = det;
        const f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 1.5;
        f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(2600, t + 0.08); f.frequency.exponentialRampToValueAtTime(1300, t + dur);
        const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol / notes.length, t + 0.05);
        g.gain.setValueAtTime(vol / notes.length, t + dur * 0.8); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.3);
        s.connect(f).connect(g).connect(o); s.start(t); s.stop(t + dur + 0.4);
      }
    }
  }
  victory() { // 우리 점령: 짧은 승리 팡파르
    if (!this.ok('fan', 2)) return;
    const t = this.ctx.currentTime + 0.05;
    this.brassChord([62, 66, 69], t, 0.18, 0.5); this.brassChord([62, 66, 69], t + 0.22, 0.12, 0.45);
    this.brassChord([64, 67, 71], t + 0.38, 0.18, 0.5); this.brassChord([66, 69, 74], t + 0.6, 1.1, 0.6);
    this.timpani(t + 0.6, 0.8);
  }
  // 정복 팡파르: level 1 = 지방 점령, 2 = 수도 함락·나라 멸망
  conquest(level = 1) {
    if (!this.ok('conq', level > 1 ? 2.5 : 1.8)) return;
    this.ensureBuffers();
    const c = this.ctx, t0 = c.currentTime + 0.05, big = level > 1;
    const bus = this.sfxBus;
    const o = this.out(bus, 0, 0.7);
    // 배경음악 잠시 낮춤
    this.musicBus.gain.setTargetAtTime(this.pref.music * 0.5, t0, 0.1);
    this.musicBus.gain.setTargetAtTime(this.pref.music * 2.2, t0 + (big ? 5 : 3.2), 0.6);
    // 1) 팀파니 크레셴도 롤
    const rollEnd = t0 + (big ? 1.2 : 0.8), hits = big ? 16 : 11;
    for (let i = 0; i < hits; i++) { const tt = t0 + (i / hits) * (rollEnd - t0); this.timpani(tt, 0.15 + 0.7 * (i / hits) ** 1.5, bus); }
    const T = rollEnd;
    // 2) 오케스트라 히트: 심벌 + 대북 + 금관 화음 + 현악 스웰
    const cym = this.buf('white', T, 3.5); cym.connect(this.filt('highpass', 4200)).connect(this.gainEnv(T, 0.005, 0.5, 3.0)).connect(o);
    const bd = c.createOscillator(); bd.frequency.setValueAtTime(70, T); bd.frequency.exponentialRampToValueAtTime(28, T + 0.8);
    bd.connect(this.gainEnv(T, 0.004, 1.3, 1.2)).connect(o); bd.start(T); bd.stop(T + 1.5);
    const ph1 = [38, 45, 50, 54, 57, 62, 66];                 // D장조 (D2 A2 D3 F#3 A3 D4 F#4)
    this.brassChord(ph1, T, big ? 1.1 : 1.8, 0.9, bus);
    this.choir(ph1.slice(2), T + 0.05, big ? 1.2 : 2.2, 0.35, bus);
    this.bells([74, 78, 81, 86], T + 0.1, 0.12);
    if (big) {
      // 3) 두 번째 악절: G장조 → D장조 해결 + 예포 3발
      const T2 = T + 1.25, T3 = T2 + 0.9;
      [T2, T2 + 0.45].forEach((tt, i) => this.timpani(tt, 0.8 - i * 0.2, bus));
      this.brassChord([43, 50, 55, 59, 62, 67], T2, 0.8, 0.85, bus);
      this.choir([55, 59, 62, 67], T2, 0.9, 0.3, bus);
      this.timpani(T3, 1.0, bus);
      const cym2 = this.buf('white', T3, 4); cym2.connect(this.filt('highpass', 3800)).connect(this.gainEnv(T3, 0.005, 0.55, 3.5)).connect(o);
      this.brassChord([38, 45, 50, 54, 57, 62, 66, 69], T3, 2.6, 1.0, bus);
      this.choir([50, 54, 57, 62, 66], T3, 2.8, 0.38, bus);
      this.bells([74, 78, 81, 86, 90], T3 + 0.05, 0.14);
      if (this.smp?.cannon) [T3 + 0.3, T3 + 1.2, T3 + 2.1].forEach((tt) => this.play('cannon', this.out(bus, (Math.random() - 0.5) * 0.8, 0.6), tt, { gain: 0.55, rate: 0.85 }));
    }
  }
  // 합창 "아—" (톱니파 + 모음 포먼트)
  choir(notes, t, dur, vol, bus = this.sfxBus) {
    const c = this.ctx, o = this.out(bus, 0, 0.8);
    const f1 = this.filt('bandpass', 730, 6), f2 = this.filt('bandpass', 1090, 8), mix = c.createGain(); mix.gain.value = 1;
    f1.connect(mix); f2.connect(mix);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.35); g.gain.setValueAtTime(vol, t + dur * 0.75); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.8);
    mix.connect(g).connect(o);
    for (const m of notes) for (const det of [-9, 0, 9]) {
      const s = c.createOscillator(); s.type = 'sawtooth'; s.frequency.value = mtof(m); s.detune.value = det + (Math.random() - 0.5) * 6;
      const vib = c.createOscillator(); vib.frequency.value = 5 + Math.random(); const vg = c.createGain(); vg.gain.value = 7; vib.connect(vg).connect(s.detune);
      const sg = c.createGain(); sg.gain.value = 0.4 / notes.length; s.connect(sg); sg.connect(f1); sg.connect(f2);
      s.start(t); s.stop(t + dur + 1); vib.start(t); vib.stop(t + dur + 1);
    }
  }
  // 종소리 (비정수배 배음)
  bells(notes, t, vol) {
    const c = this.ctx, o = this.out(this.sfxBus, 0.2, 0.7);
    notes.forEach((m, i) => {
      const tt = t + i * 0.09;
      for (const [r, a] of [[1, 1], [2.76, 0.4], [5.4, 0.2]]) {
        const s = c.createOscillator(); s.frequency.value = mtof(m) * r;
        s.connect(this.gainEnv(tt, 0.002, vol * a, 2.2 / r)).connect(o); s.start(tt); s.stop(tt + 2.5);
      }
    });
  }
  defeat() { // 우리 영토 상실
    if (!this.ok('def', 2)) return;
    const t = this.ctx.currentTime + 0.05;
    this.brassChord([57, 60, 64], t, 0.5, 0.45); this.brassChord([56, 59, 62], t + 0.55, 1.4, 0.45);
    this.timpani(t, 0.9);
  }
  timpani(t, vol, bus = this.sfxBus) {
    const c = this.ctx, o = this.out(bus, 0, 0.4);
    const s = c.createOscillator(); s.frequency.setValueAtTime(110, t); s.frequency.exponentialRampToValueAtTime(70, t + 0.5);
    const g = c.createGain(); this.env(g, t, 0.004, vol, 1.2); s.connect(g).connect(o); s.start(t); s.stop(t + 1.4);
    const n = this.noise(t, 0.2); const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 600;
    const ng = c.createGain(); this.env(ng, t, 0.002, vol * 0.4, 0.15); n.connect(f).connect(ng).connect(o);
  }
  gameOver(win) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + 0.1;
    if (win) { [[62, 66, 69], [67, 71, 74], [69, 73, 76], [74, 78, 81]].forEach((ch, i) => this.brassChord(ch, t + i * 0.45, i === 3 ? 2.5 : 0.4, 0.6)); }
    else { [[62, 65, 69], [58, 62, 65], [57, 61, 64], [50, 53, 57]].forEach((ch, i) => this.brassChord(ch, t + i * 0.8, i === 3 ? 3 : 0.75, 0.45)); }
    this.target = 0;
  }
  // ───── 세계 정복 피날레 ─────
  finaleIntro() {
    if (!this.ctx || this.pref.muted) return;
    this.ensureBuffers();
    const t = this.ctx.currentTime + 0.05, bus = this.sfxBus, o = this.out(bus, 0, 0.8);
    for (let i = 0; i < 22; i++) this.timpani(t + i * 0.1, 0.12 + 0.75 * (i / 22) ** 1.6, bus);   // 긴 팀파니 롤
    const T = t + 2.2;
    const cym = this.buf('white', T, 4); cym.connect(this.filt('highpass', 4000)).connect(this.gainEnv(T, 0.005, 0.55, 3.5)).connect(o);
    this.brassChord([38, 45, 50, 54, 57, 62, 66, 69], T, 2.4, 1.0, bus);
    this.choir([50, 54, 57, 62, 66], T, 2.6, 0.4, bus);
  }
  coronation() {
    if (!this.ctx || this.pref.muted) return;
    const t = this.ctx.currentTime + 0.05, bus = this.sfxBus;
    this.bells([74, 78, 81, 86, 90, 93], t, 0.16);
    [[43, 50, 55, 59, 62, 67], [45, 52, 57, 61, 64, 69], [38, 45, 50, 54, 57, 62, 66, 69]].forEach((ch, i) => {
      this.brassChord(ch, t + 0.3 + i * 0.7, i === 2 ? 2.8 : 0.6, 0.85, bus); this.timpani(t + 0.3 + i * 0.7, 0.8, bus);
    });
    this.choir([62, 66, 69, 74], t + 1.7, 3, 0.4, bus);
  }
  medal() {
    if (!this.ctx || this.pref.muted) return;
    const t = this.ctx.currentTime + 0.02;
    this.timpani(t, 0.45); this.bells([81, 86], t, 0.1);
  }
  bow(i = 0) {
    if (!this.ctx || this.pref.muted) return;
    const t = this.ctx.currentTime + 0.02;
    this.timpani(t, 0.5 + (i % 3) * 0.08);
    this.brassChord([[38, 45, 50], [41, 48, 53], [43, 50, 55]][i % 3], t, 0.25, 0.35);
  }
  anthem() {
    if (!this.ctx || this.pref.muted) return;
    const t = this.ctx.currentTime + 0.05, bus = this.sfxBus;
    // 승전 행진: D - G - A - D
    [[50, 54, 57, 62, 66], [55, 59, 62, 67, 71], [57, 61, 64, 69, 73], [50, 54, 57, 62, 66, 69, 74]].forEach((ch, i) => {
      this.brassChord(ch, t + i * 0.55, i === 3 ? 3 : 0.45, 0.8, bus); this.timpani(t + i * 0.55, 0.7, bus);
    });
    this.choir([62, 66, 69, 74, 78], t + 1.65, 3.5, 0.42, bus);
    this.bells([86, 90, 93, 98], t + 1.7, 0.14);
    if (this.smp?.cannon) [0.2, 1.1, 2.0, 2.9, 3.8].forEach((d) => this.play('cannon', this.out(bus, (Math.random() - 0.5) * 0.9, 0.7), t + 1.65 + d, { gain: 0.45, rate: 0.9 }));
  }
  firework() {
    if (!this.ok('fw', 0.25)) return;
    this.ensureBuffers();
    const c = this.ctx, t = c.currentTime + 0.02, o = this.out(this.sfxBus, (Math.random() - 0.5) * 1.2, 0.8);
    const n = this.buf('white', t, 1.2); n.connect(this.filt('bandpass', 1800 + Math.random() * 1500, 0.7)).connect(this.gainEnv(t, 0.003, 0.35, 0.9)).connect(o);
    const s = c.createOscillator(); s.frequency.setValueAtTime(90, t); s.frequency.exponentialRampToValueAtTime(40, t + 0.3);
    s.connect(this.gainEnv(t, 0.003, 0.5, 0.35)).connect(o); s.start(t); s.stop(t + 0.5);
  }
  click() {
    if (!this.ok('click', 0.03)) return;
    const c = this.ctx, t = c.currentTime, o = this.out(this.sfxBus, 0, 0);
    const s = c.createOscillator(); s.type = 'triangle'; s.frequency.setValueAtTime(900, t); s.frequency.exponentialRampToValueAtTime(500, t + 0.05);
    const g = c.createGain(); this.env(g, t, 0.002, 0.12, 0.06); s.connect(g).connect(o); s.start(t); s.stop(t + 0.1);
  }
  buy() {
    if (!this.ok('buy', 0.05)) return;
    const c = this.ctx, t = c.currentTime, o = this.out(this.sfxBus, 0, 0.1);
    // 장전·철컥 소리 + 짧은 확인음
    const n = this.noise(t, 0.12); const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2500; f.Q.value = 3;
    const g = c.createGain(); this.env(g, t, 0.002, 0.3, 0.07); n.connect(f).connect(g).connect(o);
    for (const [fr, dt] of [[880, 0.04], [1320, 0.09]]) {
      const s = c.createOscillator(); s.type = 'sine'; s.frequency.value = fr;
      const sg = c.createGain(); this.env(sg, t + dt, 0.003, 0.1, 0.12); s.connect(sg).connect(o); s.start(t + dt); s.stop(t + dt + 0.2);
    }
  }
  // 10회차: 참모 말소리 — 캐릭터별 음높이의 짧은 삼각파 3~5음 (직접 합성, 파일 없음)
  // 녹음된 참모 대사: 있으면 그 목소리를 틀고 true, 없으면 false(부르는 쪽이 talk() 삑삑 소리로 대신함)
  voice(who, text) {
    const id = VOICE[text]; if (!id || !this.ctx || this.pref.muted) return false;
    const V = this.vbuf || (this.vbuf = {});
    const go = (buf) => {
      try { this.vsrc?.stop(); } catch (e) {}
      const c = this.ctx, s = c.createBufferSource(); s.buffer = buf; s.playbackRate.value = { gen: 0.95, fin: 1.05, spy: 1 }[who] || 1;
      const g = c.createGain(); g.gain.value = 1.6; s.connect(g).connect(this.sfxBus); s.start(); this.vsrc = s;
    };
    const b = V[id];
    if (b && b !== 1) { go(b); return true; }
    if (!b) {
      V[id] = 1;
      fetch(`voice/${id}.m4a`).then((r) => { if (!r.ok) throw 0; return r.arrayBuffer(); })
        .then((a) => new Promise((ok, no) => { this.ctx.decodeAudioData(a, ok, no)?.catch?.(() => {}); })) // 돌려주는 약속도 받아 둠(안 받으면 깨진 파일에서 «처리 안 된 예외»가 콘솔에 남음)
        .then((buf) => { V[id] = buf; go(buf); }).catch(() => { delete V[id]; this.talk(who); }); // 못 받았으면 삑삑 소리로 대신
    }
    return true;
  }
  talk(who) {
    if (!this.ok('talk', 0.4)) return;
    const V = { gen: [150, 4, 0.95], dip: [300, 4, 1.12], fin: [235, 5, 1.2], spy: [190, 3, 1.0] }[who] || [220, 4, 1];
    const c = this.ctx, t = c.currentTime, o = this.out(this.sfxBus, 0, 0.05);
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = V[0] * 3.2; f.Q.value = 0.8; f.connect(o);
    for (let i = 0; i < V[1]; i++) {
      const at = t + i * 0.075, fr = V[0] * (1 + ((i * 7 + V[1]) % 5 - 2) * 0.07) * (i === V[1] - 1 ? V[2] : 1);
      const s = c.createOscillator(); s.type = 'triangle'; s.frequency.setValueAtTime(fr, at); s.frequency.linearRampToValueAtTime(fr * 0.94, at + 0.06);
      const g = c.createGain(); this.env(g, at, 0.006, 0.16, 0.055); s.connect(g).connect(f); s.start(at); s.stop(at + 0.09);
    }
  }
  error() {
    if (!this.ok('err', 0.2)) return;
    const c = this.ctx, t = c.currentTime, o = this.out(this.sfxBus, 0, 0);
    const s = c.createOscillator(); s.type = 'square'; s.frequency.value = 140;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 800;
    const g = c.createGain(); this.env(g, t, 0.005, 0.12, 0.2); s.connect(f).connect(g).connect(o); s.start(t); s.stop(t + 0.25);
  }

  // ---------- 배경음악 ----------
  schedule() {
    const c = this.ctx; if (!c) return;
    this.intensity += (this.target - this.intensity) * 0.02;
    const spb = 60 / 84 / 4; // 16분음표 길이
    if (Math.random() < 0.25) this.ambience(this.intensity);
    while (this.nextT < c.currentTime + 0.12) { this.playStep(this.step, this.nextT, spb); this.nextT += spb; this.step++; }
  }

  playStep(step, t, spb) {
    const I = this.intensity;
    const bar = Math.floor(step / 16), s = step % 16;
    const sec = FORM[Math.floor(bar / 8) % FORM.length];
    const chordIdx = Math.floor((bar % 8) / 2);
    const [root, tones] = SECTIONS[sec][chordIdx];
    const bus = this.musicBus;
    // 패드: 2마디마다 코드 전환
    if (s === 0 && bar % 2 === 0) this.pad([root, root + 12, ...tones], t, spb * 32, 0.05 + I * 0.03, 500 + I * 1200);
    // 현악 오스티나토 (8분음표, 강도 오르면 16분)
    const pat = [0, 2, 1, 2, 0, 2, 1, 2, 0, 2, 1, 2, 0, 2, 1, 2];
    const dense = I > 0.55;
    if (dense || s % 2 === 0) {
      const note = [tones[0], tones[2], tones[1]][pat[s]] + (s >= 8 && I > 0.35 ? 12 : 0) - 12;
      this.pluck(note, t, spb * 1.6, (0.035 + I * 0.05) * (s % 4 === 0 ? 1.3 : 1));
    }
    // 저음 베이스 (1·3박)
    if (s === 0 || (s === 8 && I > 0.3)) this.bass(root, t, spb * 7, 0.09 + I * 0.08);
    // 타이코 (전투 시)
    if (I > 0.3) {
      const taiko = [1, 0, 0, 0.5, 0, 0, 0.7, 0, 1, 0, 0.4, 0, 0.8, 0, 0.5, 0.5];
      if (taiko[s]) this.drum(t, taiko[s] * (0.25 + I * 0.45));
    } else if (s === 0 && bar % 2 === 0) this.drum(t, 0.18);
    // 스네어 행진 리듬
    if (I > 0.5) {
      const sn = [0, 0, 0, 0, 1, 0, 0, 0.3, 0, 0, 0, 0, 1, 0, 0.4, 0.6];
      if (sn[s]) this.snare(t, sn[s] * (I - 0.3) * 0.35);
    }
    // 금관 주제 (강도 높을 때, 2마디 동기)
    if (I > 0.45 && bar % 4 === 0 && s === 0) {
      const motif = sec === 'B' ? MOTIF_B : MOTIF_A;
      for (const [pos, len, m] of motif) this.brassNote(m - (sec === 'B' ? 0 : 0), t + pos * spb, len * spb, 0.07 + (I - 0.45) * 0.12);
    }
    // 섹션 시작 심벌 스웰
    if (I > 0.6 && bar % 8 === 7 && s === 0) this.swell(t, spb * 16, 0.08 * I);
  }

  pad(notes, t, dur, vol, cutoff) {
    const c = this.ctx, o = this.out(this.musicBus, 0, 0.6);
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff; f.Q.value = 0.5;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 1.5);
    g.gain.setValueAtTime(vol, t + dur - 0.8); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 1.2);
    f.connect(g).connect(o);
    for (const m of notes) for (const det of [-8, 8]) {
      const s = c.createOscillator(); s.type = 'sawtooth'; s.frequency.value = mtof(m); s.detune.value = det;
      const sg = c.createGain(); sg.gain.value = 1 / notes.length; s.connect(sg).connect(f); s.start(t); s.stop(t + dur + 1.3);
    }
  }
  pluck(m, t, dur, vol) {
    const c = this.ctx, o = this.out(this.musicBus, (Math.random() - 0.5) * 0.4, 0.3);
    const s = c.createOscillator(); s.type = 'sawtooth'; s.frequency.value = mtof(m);
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 2;
    f.frequency.setValueAtTime(2400, t); f.frequency.exponentialRampToValueAtTime(500, t + dur);
    const g = c.createGain(); this.env(g, t, 0.004, vol, dur);
    s.connect(f).connect(g).connect(o); s.start(t); s.stop(t + dur + 0.05);
  }
  bass(m, t, dur, vol) {
    const c = this.ctx, o = this.out(this.musicBus, 0, 0.1);
    const s = c.createOscillator(); s.type = 'triangle'; s.frequency.value = mtof(m);
    const s2 = c.createOscillator(); s2.type = 'sawtooth'; s2.frequency.value = mtof(m);
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 220;
    const g = c.createGain(); this.env(g, t, 0.02, vol, dur);
    s.connect(g); s2.connect(f).connect(g); g.connect(o);
    s.start(t); s2.start(t); s.stop(t + dur + 0.1); s2.stop(t + dur + 0.1);
  }
  drum(t, vol) {
    const c = this.ctx, o = this.out(this.musicBus, 0, 0.45);
    const s = c.createOscillator(); s.frequency.setValueAtTime(95, t); s.frequency.exponentialRampToValueAtTime(42, t + 0.35);
    const g = c.createGain(); this.env(g, t, 0.003, vol, 0.55); s.connect(g).connect(o); s.start(t); s.stop(t + 0.7);
    const n = this.noise(t, 0.15); const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 400;
    const ng = c.createGain(); this.env(ng, t, 0.002, vol * 0.5, 0.1); n.connect(f).connect(ng).connect(o);
  }
  snare(t, vol) {
    const c = this.ctx, o = this.out(this.musicBus, 0.15, 0.3);
    const n = this.noise(t, 0.2); const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 1800;
    const g = c.createGain(); this.env(g, t, 0.002, vol, 0.13); n.connect(f).connect(g).connect(o);
    const s = c.createOscillator(); s.type = 'triangle'; s.frequency.value = 190;
    const sg = c.createGain(); this.env(sg, t, 0.002, vol * 0.6, 0.06); s.connect(sg).connect(o); s.start(t); s.stop(t + 0.1);
  }
  brassNote(m, t, dur, vol) {
    const c = this.ctx, o = this.out(this.musicBus, -0.1, 0.5);
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 1.2;
    f.frequency.setValueAtTime(400, t); f.frequency.exponentialRampToValueAtTime(2200, t + 0.12); f.frequency.exponentialRampToValueAtTime(1100, t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.06);
    g.gain.setValueAtTime(vol * 0.85, t + dur * 0.85); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.25);
    const vib = c.createOscillator(); vib.frequency.value = 5.2; const vg = c.createGain(); vg.gain.value = 6; vib.connect(vg);
    f.connect(g).connect(o);
    for (const [type, det, m2] of [['sawtooth', -5, m], ['sawtooth', 5, m], ['square', 0, m - 12]]) {
      const s = c.createOscillator(); s.type = type; s.frequency.value = mtof(m2); s.detune.value = det; vg.connect(s.detune);
      const sg = c.createGain(); sg.gain.value = type === 'square' ? 0.25 : 0.5; s.connect(sg).connect(f); s.start(t); s.stop(t + dur + 0.3);
    }
    vib.start(t); vib.stop(t + dur + 0.3);
  }
  swell(t, dur, vol) {
    const c = this.ctx, o = this.out(this.musicBus, 0, 0.5);
    const n = this.noise(t, dur + 0.5); const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 5000;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + dur); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.4);
    n.connect(f).connect(g).connect(o);
  }
}
