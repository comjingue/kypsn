// 크리스마스 스윙 재즈 + 패널 토크용 잔잔한 BGM (즉석 생성 음악, Web Audio — 음원 파일·저작권 걱정 없음)
// 곡: Jingle Bells(1857)·Deck the Halls(전통 민요) — 둘 다 저작권 만료(퍼블릭 도메인) 멜로디를 재즈 화성으로 편곡
// 첼레스타 멜로디 + 일렉트릭 피아노 컴핑 + 워킹 베이스 + 브러시 + 썰매 방울. 사회자 말할 때는 duck(true)로 소리를 줄인다
(function () {
  let ctx = null, master = null, duckGain = null, playing = false, timer = null, nextBar = 0, barNo = 0, cycle = 0;
  let mode = "xmas";                       // "xmas" 크리스마스 스윙 / "calm" 패널 토크용 가벼운 보사 BGM
  const BPM = 108, BEAT = 60 / BPM, CALM_BEAT = 60 / 92;
  const beatLen = () => (mode === "calm" ? CALM_BEAT : BEAT);
  const vols = { xmas: 0.5, calm: 0.35 };
  const TITLES = { xmas: ["XMAS", "JAZZ"], calm: ["PANEL", "BGM"] };
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);
  const SW = b => (b % 1 === 0.5 ? Math.floor(b) + 0.66 : b);   // 8분음표 스윙
  let noiseBuf = null;

  // 코드 (근음 / 3도 간격 / 일렉트릭 피아노 보이싱)
  const C = {
    Fma7: { root: 41, q: 4, v: [53, 57, 60, 64] },
    F6:   { root: 41, q: 4, v: [57, 60, 62, 65] },
    F7:   { root: 41, q: 4, v: [51, 55, 57, 62] },
    FA:   { root: 45, q: 3, v: [53, 57, 60, 64] },   // F/A
    Dm7:  { root: 50, q: 3, v: [53, 57, 60, 64] },
    Gm7:  { root: 43, q: 3, v: [53, 57, 58, 62] },
    G7:   { root: 43, q: 4, v: [53, 57, 59, 64] },
    C7:   { root: 48, q: 4, v: [52, 55, 58, 62] },
    Bbma7:{ root: 46, q: 4, v: [57, 58, 62, 65] }
  };
  // 음 이름 → MIDI
  const N = { E4: 64, F4: 65, G4: 67, A4: 69, Bb4: 70, C5: 72 };
  const { E4, F4, G4, A4, Bb4, C5 } = N;

  // 마디: { ch: [[박, 코드]...], mel: [[박, 음, 길이]...] }
  const one = c => [[0, C[c]]];
  const half = (a, b) => [[0, C[a]], [2, C[b]]];
  const JB_A = [[0, A4, 1], [1, A4, 1], [2, A4, 2]];
  const JB_3 = [[0, A4, 1], [1, C5, 1], [2, F4, 1.5], [3.5, G4, .5]];
  const JB_4 = [[0, A4, 4]];
  const JB_5 = [[0, Bb4, 1], [1, Bb4, 1], [2, Bb4, 1.5], [3.5, Bb4, .5]];
  const JB_6 = [[0, Bb4, 1], [1, A4, 1], [2, A4, 1], [3, A4, .5], [3.5, A4, .5]];
  const JINGLE = [
    { ch: one("Fma7"), mel: JB_A }, { ch: one("Dm7"), mel: JB_A }, { ch: one("Gm7"), mel: JB_3 }, { ch: one("C7"), mel: JB_4 },
    { ch: one("Bbma7"), mel: JB_5 }, { ch: one("FA"), mel: JB_6 }, { ch: one("G7"), mel: [[0, A4, 1], [1, G4, 1], [2, G4, 1], [3, A4, 1]] }, { ch: one("C7"), mel: [[0, G4, 2], [2, C5, 2]] },
    { ch: one("Fma7"), mel: JB_A }, { ch: one("Dm7"), mel: JB_A }, { ch: one("Gm7"), mel: JB_3 }, { ch: one("F7"), mel: JB_4 },
    { ch: one("Bbma7"), mel: JB_5 }, { ch: one("FA"), mel: JB_6 }, { ch: half("Gm7", "C7"), mel: [[0, C5, 1], [1, C5, 1], [2, Bb4, 1], [3, G4, 1]] }, { ch: one("F6"), mel: [[0, F4, 4]] }
  ];
  const DK = [
    { ch: one("Fma7"), mel: [[0, C5, 1.5], [1.5, Bb4, .5], [2, A4, 1], [3, G4, 1]] },
    { ch: one("Bbma7"), mel: [[0, F4, 1], [1, G4, 1], [2, A4, 1], [3, F4, 1]] },
    { ch: half("Gm7", "C7"), mel: [[0, G4, .5], [.5, A4, .5], [1, Bb4, .5], [1.5, G4, .5], [2, A4, 1.5], [3.5, G4, .5]] },
    { ch: one("Fma7"), mel: [[0, F4, 1], [1, E4, 1], [2, F4, 2]] }
  ];
  const DECK = DK.concat(DK);
  const strip = arr => arr.map(b => ({ ch: b.ch }));          // 멜로디 없이 같은 화성 (즉흥 구간)
  const TURN = ["Fma7", "Dm7", "Gm7", "C7"].map(c => ({ ch: one(c) }));
  const INTRO = TURN.map(b => ({ ch: b.ch, intro: true }));
  const SONG = [].concat(JINGLE, strip(JINGLE).map(b => Object.assign({ solo: true }, b)), DECK, TURN);

  function barAt(i) { return i < INTRO.length ? INTRO[i] : SONG[(i - INTRO.length) % SONG.length]; }

  function init() {
    if (ctx) return;
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = 0.0;
    duckGain = ctx.createGain(); duckGain.gain.value = 1;
    const comp = ctx.createDynamicsCompressor();
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 9000;
    master.connect(duckGain); duckGain.connect(lp); lp.connect(comp); comp.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.3, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  function ep(t, midi, dur, vel) {   // 일렉트릭 피아노 비슷한 소리
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
    o1.type = "sine"; o2.type = "triangle"; o1.frequency.value = hz(midi); o2.frequency.value = hz(midi) * 2.001;
    const g2 = ctx.createGain(); g2.gain.value = 0.18;
    f.type = "lowpass"; f.frequency.value = 2400;
    o1.connect(g); o2.connect(g2); g2.connect(g); g.connect(f); f.connect(master);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + 0.012); g.gain.exponentialRampToValueAtTime(vel * 0.35, t + 0.4); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o1.start(t); o2.start(t); o1.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
  }
  function celesta(t, midi, dur, vel) {   // 첼레스타·글로켄 비슷한 맑은 종소리
    const f0 = hz(midi + 12), parts = [[1, 1], [2.001, 0.28], [3.98, 0.08], [5.4, 0.04]];
    const g = ctx.createGain(); g.connect(master);
    const len = Math.max(0.9, dur + 0.6);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + 0.004); g.gain.exponentialRampToValueAtTime(vel * 0.25, t + 0.25); g.gain.exponentialRampToValueAtTime(0.0006, t + len);
    parts.forEach(([m, a]) => { const o = ctx.createOscillator(), ga = ctx.createGain(); o.type = "sine"; o.frequency.value = f0 * m; ga.gain.value = a; o.connect(ga); ga.connect(g); o.start(t); o.stop(t + len + 0.05); });
  }
  function bass(t, midi, dur) {
    const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
    o.type = "triangle"; o.frequency.value = hz(midi); f.type = "lowpass"; f.frequency.value = 600;
    o.connect(f); f.connect(g); g.connect(master);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.42, t + 0.02); g.gain.exponentialRampToValueAtTime(0.06, t + dur * 0.9); g.gain.linearRampToValueAtTime(0, t + dur);
    o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(t, vel, len, hp, bp) {
    const s = ctx.createBufferSource(), g = ctx.createGain(), f = ctx.createBiquadFilter();
    s.buffer = noiseBuf; f.type = bp ? "bandpass" : "highpass"; f.frequency.value = hp; if (bp) f.Q.value = 6;
    s.connect(f); f.connect(g); g.connect(master);
    g.gain.setValueAtTime(vel, t); g.gain.exponentialRampToValueAtTime(0.0005, t + len);
    s.start(t, Math.random() * 0.2); s.stop(t + len + 0.02);
  }
  const brush = (t, vel, len) => noise(t, vel, len, 6500);
  function sleigh(t, vel) {   // 썰매 방울: 작은 방울 여러 개가 조금씩 어긋나 울림
    for (let k = 0; k < 6; k++) noise(t + Math.random() * 0.035, vel * (0.5 + Math.random() * 0.5), 0.07 + Math.random() * 0.05, 7000 + Math.random() * 3500, true);
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = "sine"; o.frequency.value = 5200 + Math.random() * 900;
    o.connect(g); g.connect(master); g.gain.setValueAtTime(vel * 0.25, t); g.gain.exponentialRampToValueAtTime(0.0004, t + 0.12); o.start(t); o.stop(t + 0.15);
  }

  function scheduleBar(t, i) {
    const b = barAt(i), nb = barAt(i + 1);
    const chs = b.ch, nextRoot = nb.ch[0][1].root;
    // 워킹 베이스: 코드 하나면 근음·3도·5도·다음 근음 반음 접근, 두 개면 근음·5도 | 근음·접근
    let walk;
    if (chs.length === 1) { const c = chs[0][1]; walk = [c.root, c.root + c.q, c.root + 7, nextRoot + (Math.random() < .5 ? 1 : -1)]; }
    else { const a = chs[0][1], c = chs[1][1]; walk = [a.root, a.root + 7, c.root, nextRoot + (Math.random() < .5 ? 1 : -1)]; }
    walk.forEach((m, k) => bass(t + k * BEAT, m, BEAT * 0.95));
    // 피아노 컴핑: 스윙 박에 코드
    const chordAt = beat => { let c = chs[0][1]; chs.forEach(([s, cc]) => { if (beat >= s) c = cc; }); return c; };
    const hits = [[0, .9], [1.66, .5], [2.66, .7]];
    if (chs.length > 1) hits.push([2, .7]);
    if (Math.random() < .4) hits.push([3.66, .35]);
    const compVel = b.mel ? 0.055 : 0.07;
    hits.forEach(([bt, v]) => { const tt = t + bt * BEAT + Math.random() * 0.02; chordAt(bt).v.forEach((m, k) => ep(tt + k * 0.008, m, BEAT * (bt === 0 ? 1.8 : 1.1), compVel * v)); });
    // 멜로디: 캐럴은 첼레스타로, 두 바퀴째부터는 한 옥타브 위 피아노와 번갈아
    if (b.mel) {
      const useCel = cycle % 2 === 0;
      b.mel.forEach(([bt, m, d]) => {
        const tt = t + SW(bt) * BEAT;
        if (useCel) celesta(tt, m, d * BEAT, 0.11); else { ep(tt, m + 12, d * BEAT * 1.2, 0.075); celesta(tt, m, d * BEAT, 0.04); }
      });
    } else if (b.solo || b.intro) {
      // 즉흥 구간: F 장조 펜타토닉으로 가끔 짧은 방울 소리 프레이즈
      const scale = [65, 67, 69, 72, 74, 77, 79, 81];
      const n = b.intro ? (Math.random() < .5 ? 2 : 0) : 1 + Math.floor(Math.random() * 3);
      let bt = 0.66 + Math.floor(Math.random() * 2);
      for (let k = 0; k < n && bt < 3.7; k++) { celesta(t + bt * BEAT, scale[Math.floor(Math.random() * scale.length)], BEAT * .6, 0.06); bt += [0.34, 0.66, 1][Math.floor(Math.random() * 3)]; }
    }
    // 브러시 + 썰매 방울(2·4박, 캐럴 구간은 스윙 8분으로 계속)
    for (let k = 0; k < 4; k++) {
      brush(t + k * BEAT, k % 2 ? 0.05 : 0.03, 0.12); brush(t + (k + 0.66) * BEAT, 0.018, 0.06);
      if (k % 2) sleigh(t + k * BEAT, 0.09);
      if (b.mel || b.intro) { sleigh(t + (k + 0.66) * BEAT, 0.035); if (!(k % 2)) sleigh(t + k * BEAT, 0.04); }
    }
  }
  // ── 패널 토크용 BGM: 가벼운 보사노바·카페 그루브. 말소리를 가리지 않게 중음역은 얇게, 리듬으로 활기 ──
  // 자작 진행 Fmaj9 → Am7 → Dm9 → B♭maj9 → Gm9 → Am7 → B♭maj9 → C9sus (8마디 반복)
  const CALM = [
    { root: 41, v: [57, 60, 64, 67] }, { root: 45, v: [55, 60, 64, 67] }, { root: 38, v: [53, 57, 60, 64] }, { root: 46, v: [57, 60, 62, 65] },
    { root: 43, v: [53, 57, 58, 62] }, { root: 45, v: [55, 60, 64, 67] }, { root: 46, v: [57, 60, 62, 65] }, { root: 48, v: [53, 58, 62, 67] }
  ];
  const CALM_TONES = [72, 74, 76, 79, 81, 84];   // F 장조 펜타토닉 윗음
  function pad(t, midi, dur, vel) {   // 바닥에 얇게 깔리는 패드
    const g = ctx.createGain(), f = ctx.createBiquadFilter();
    f.type = "lowpass"; f.frequency.value = 900; f.connect(g); g.connect(master);
    [-4, 4].forEach(dt => { const o = ctx.createOscillator(); o.type = "sine"; o.frequency.value = hz(midi); o.detune.value = dt; o.connect(f); o.start(t); o.stop(t + dur + 1); });
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + 0.6); g.gain.setValueAtTime(vel, t + dur - 0.2); g.gain.linearRampToValueAtTime(0, t + dur + 0.9);
  }
  function softBass(t, midi, dur, vel) {
    const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
    o.type = "triangle"; o.frequency.value = hz(midi); f.type = "lowpass"; f.frequency.value = 500; o.connect(f); f.connect(g); g.connect(master);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + 0.015); g.gain.exponentialRampToValueAtTime(vel * 0.2, t + dur * 0.85); g.gain.linearRampToValueAtTime(0, t + dur);
    o.start(t); o.stop(t + dur + 0.05);
  }
  function softKick(t, vel) {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = "sine";
    o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.12); o.connect(g); g.connect(master);
    g.gain.setValueAtTime(vel, t); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.25); o.start(t); o.stop(t + 0.3);
  }
  const shaker = (t, vel) => noise(t, vel, 0.05, 8500);
  const rim = (t, vel) => noise(t, vel, 0.035, 1900, true);
  // 클라베: 2마디 한 묶음 (3-2 보사 패턴)
  const CLAVE = [[0, 1.5, 3], [1, 2.5]];
  let calmMel = 74;
  function scheduleCalmBar(t, i) {
    const B = CALM_BEAT, c = CALM[i % CALM.length], nx = CALM[(i + 1) % CALM.length];
    c.v.forEach(m => pad(t, m, B * 4, 0.011));
    // 베이스: 보사 패턴 (근음 · 5도 · 5도 · 근음 · 다음 코드로 반음 접근)
    [[0, c.root, 1.4], [1.5, c.root + 7, .45], [2, c.root + 7, 1], [3, c.root, .45], [3.5, nx.root + (Math.random() < .5 ? 1 : -1), .45]]
      .forEach(([bt, m, d]) => softBass(t + bt * B, m, d * B, bt === 0 ? 0.3 : 0.22));
    // 북: 1·3박 아주 작은 킥, 8분 셰이커(뒷박 강세), 림 클라베
    softKick(t, 0.16); softKick(t + 2 * B, 0.11);
    for (let k = 0; k < 8; k++) shaker(t + k * B / 2 + Math.random() * 0.01, k % 2 ? 0.03 : 0.014);
    CLAVE[i % 2].forEach(bt => rim(t + bt * B, 0.05));
    // 피아노: 엇박 컴핑 (1박, 2박 반, 3박 반, 가끔 4박 반)
    const hits = [[0, 1, 1.2], [1.5, .7, .8], [2.5, .8, .9]];
    if (Math.random() < .5) hits.push([3.5, .55, .5]);
    hits.forEach(([bt, v, d]) => c.v.forEach((m, k) => ep(t + bt * B + k * 0.006 + Math.random() * 0.01, m, d * B, 0.04 * v)));
    // 멜로디: 4마디 중 앞 2마디는 짧은 프레이즈(3–5음, 이웃음으로 움직임), 뒤 2마디는 한두 음으로 쉼
    const phrase = (i % 4) < 2, n = phrase ? 3 + Math.floor(Math.random() * 3) : (Math.random() < .5 ? 1 : 0);
    let bt = phrase ? [0.5, 1, 1.5][Math.floor(Math.random() * 3)] : 2.5;
    for (let k = 0; k < n && bt < 3.9; k++) {
      let idx = CALM_TONES.indexOf(calmMel); if (idx < 0) idx = 1;
      idx = Math.max(0, Math.min(CALM_TONES.length - 1, idx + [-1, -1, 1, 1, 2, -2][Math.floor(Math.random() * 6)]));
      calmMel = CALM_TONES[idx];
      const d = [.5, .5, 1][Math.floor(Math.random() * 3)];
      celesta(t + bt * B, calmMel, d * B, 0.05); ep(t + bt * B, calmMel, d * B * 1.3, 0.025);
      bt += d;
    }
  }
  // 아이폰은 무음 스위치가 켜져 있으면 Web Audio 소리를 막는다.
  // 미디어 재생으로 분류되게 바꾸고(Safari 17+), 예전 기종은 무음 오디오를 같이 틀어 미디어 채널을 연다
  let unlocked = false;
  function unlockMobile() {
    try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch (e) {}
    if (unlocked) return; unlocked = true;
    try {
      const sr = 8000, n = sr / 2, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
      const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
      w(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); w(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
      v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, "data"); v.setUint32(40, n * 2, true);
      const a = new Audio(URL.createObjectURL(new Blob([buf], { type: "audio/wav" })));
      a.loop = true; a.setAttribute("playsinline", ""); a.volume = 0.01; const p = a.play(); if (p && p.catch) p.catch(() => {});
    } catch (e) {}
  }
  // 화면을 다시 켜면(휴대폰 잠금 해제 등) 멈춘 소리를 되살린다
  document.addEventListener("visibilitychange", () => { if (ctx && playing && document.visibilityState === "visible") ctx.resume(); });
  function loop() {
    while (nextBar < ctx.currentTime + 1.2) {
      if (mode === "calm") scheduleCalmBar(nextBar, barNo); else scheduleBar(nextBar, barNo);
      barNo++; if (mode !== "calm" && barNo >= INTRO.length && (barNo - INTRO.length) % SONG.length === 0) cycle++;
      nextBar += beatLen() * 4;
    }
  }
  const api = {
    get title() { return TITLES[mode]; },
    get on() { return playing; },
    get mode() { return mode; },
    // 곡 바꾸기: 재생 중이면 1초 동안 줄였다가 새 곡을 처음부터 올린다
    setMode(m) {
      if (!TITLES[m] || m === mode) return;
      mode = m; api.volume = vols[m];
      if (!ctx || !playing) return;
      const now = ctx.currentTime;
      master.gain.cancelScheduledValues(now); master.gain.setValueAtTime(master.gain.value, now); master.gain.linearRampToValueAtTime(0, now + 1);
      clearInterval(timer);
      setTimeout(() => {
        if (!playing) return;
        barNo = 0; cycle = 0; nextBar = Math.max(nextBar, ctx.currentTime + 0.1);
        master.gain.cancelScheduledValues(ctx.currentTime); master.gain.setValueAtTime(0, ctx.currentTime); master.gain.linearRampToValueAtTime(api.volume, nextBar + 2);
        loop(); timer = setInterval(loop, 300);
      }, 1100);
    },
    start() {
      unlockMobile();
      init(); ctx.resume(); if (playing) return; playing = true;
      nextBar = ctx.currentTime + 0.1; barNo = 0; cycle = 0; master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setValueAtTime(master.gain.value, ctx.currentTime); master.gain.linearRampToValueAtTime(api.volume, ctx.currentTime + 2);
      clearInterval(timer); loop(); timer = setInterval(loop, 300);
    },
    stop() {
      if (!playing) return; playing = false;
      master.gain.cancelScheduledValues(ctx.currentTime); master.gain.setValueAtTime(master.gain.value, ctx.currentTime); master.gain.linearRampToValueAtTime(0, ctx.currentTime + 1.5);
      setTimeout(() => { if (!playing) clearInterval(timer); }, 1600);
    },
    toggle() { playing ? api.stop() : api.start(); return playing; },
    volume: 0.5,
    setVolume(v) { api.volume = vols[mode] = Math.max(0, Math.min(1, v)); if (ctx && playing) master.gain.linearRampToValueAtTime(api.volume, ctx.currentTime + 0.3); },
    duck(on) { if (!ctx) return; duckGain.gain.cancelScheduledValues(ctx.currentTime); duckGain.gain.linearRampToValueAtTime(on ? 0.3 : 1, ctx.currentTime + 0.6); }
  };
  window.KJazz = api;
})();
