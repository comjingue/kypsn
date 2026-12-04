// 크리스마스 스윙 재즈 + 막간 BGM(연사 이동·빈 시간용 브리지) (즉석 생성 음악, Web Audio — 음원 파일·저작권 걱정 없음)
// 곡: Jingle Bells(1857)·Deck the Halls(전통 민요) — 둘 다 저작권 만료(퍼블릭 도메인) 멜로디를 재즈 화성으로 편곡
// 첼레스타 멜로디 + 일렉트릭 피아노 컴핑 + 워킹 베이스 + 브러시 + 썰매 방울. 사회자 말할 때는 duck(true)로 소리를 줄인다
(function () {
  let ctx = null, master = null, duckGain = null, playing = false, timer = null, nextBar = 0, barNo = 0, cycle = 0;
  let mode = "xmas";                       // "xmas" 크리스마스 스윙 / "calm" 막간 BGM (뉴스 코너 사이 같은 당찬 브리지)
  const BPM = 108, BEAT = 60 / BPM, CALM_BEAT = 60 / 116;
  const beatLen = () => (mode === "calm" ? CALM_BEAT : BEAT);
  const vols = { xmas: 0.5, calm: 0.4 };
  const TITLES = { xmas: ["XMAS", "JAZZ"], calm: ["BREAK", "BGM"] };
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
  // ── 막간 BGM: 연사 이동·빈 시간을 채우는 브리지 (12/5) ──
  // 뉴스 코너 사이 배경음 느낌: 116 BPM, D 장조, 8분음표로 밀고 가는 신스 코드 + 8분 베이스 + 4박 킥, 8마디마다 상승 모티프
  // 자작 진행 D → Bm → G → A | D → F#m → G → A (8마디 반복). 처음 2마디는 북 없이 들어온다
  const BR = [
    { root: 38, v: [62, 66, 69] }, { root: 35, v: [62, 66, 71] }, { root: 43, v: [62, 67, 71] }, { root: 45, v: [61, 64, 69] },
    { root: 38, v: [62, 66, 69] }, { root: 42, v: [61, 66, 69] }, { root: 43, v: [62, 67, 71] }, { root: 45, v: [61, 64, 69] }
  ];
  function synth(t, midi, dur, vel, cut, type) {   // 톱니파 두 개를 살짝 어긋나게 → 저역통과로 둥글게
    const g = ctx.createGain(), f = ctx.createBiquadFilter();
    f.type = "lowpass"; f.frequency.value = cut; f.connect(g); g.connect(master);
    [-6, 6].forEach(dt => { const o = ctx.createOscillator(); o.type = type || "sawtooth"; o.frequency.value = hz(midi); o.detune.value = dt; o.connect(f); o.start(t); o.stop(t + dur + 0.1); });
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + 0.008); g.gain.exponentialRampToValueAtTime(vel * 0.3, t + dur * 0.6); g.gain.linearRampToValueAtTime(0, t + dur);
  }
  function strings(t, midi, dur, vel) {   // 천천히 부푸는 현악 패드
    const g = ctx.createGain(), f = ctx.createBiquadFilter();
    f.type = "lowpass"; f.frequency.value = 1300; f.connect(g); g.connect(master);
    [-8, 0, 8].forEach(dt => { const o = ctx.createOscillator(); o.type = "sawtooth"; o.frequency.value = hz(midi); o.detune.value = dt; o.connect(f); o.start(t); o.stop(t + dur + 0.8); });
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + 0.5); g.gain.setValueAtTime(vel, t + dur - 0.1); g.gain.linearRampToValueAtTime(0, t + dur + 0.6);
  }
  function brass(t, midi, dur, vel) {   // 금관 비슷한 소리: 필터가 열리며 '빠밤' 하고 들어온다
    const g = ctx.createGain(), f = ctx.createBiquadFilter();
    f.type = "lowpass"; f.Q.value = 2; f.connect(g); g.connect(master);
    f.frequency.setValueAtTime(500, t); f.frequency.linearRampToValueAtTime(2600, t + 0.07); f.frequency.linearRampToValueAtTime(1400, t + dur);
    [-5, 5].forEach(dt => { const o = ctx.createOscillator(); o.type = "sawtooth"; o.frequency.value = hz(midi); o.detune.value = dt; o.connect(f); o.start(t); o.stop(t + dur + 0.25); });
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + 0.03); g.gain.setValueAtTime(vel * 0.8, t + dur * 0.8); g.gain.linearRampToValueAtTime(0, t + dur + 0.2);
  }
  function kick(t, vel) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = "sine"; o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    o.connect(g); g.connect(master);
    g.gain.setValueAtTime(vel, t); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.3);
    o.start(t); o.stop(t + 0.32);
  }
  function scheduleCalmBar(t, i) {
    const B = CALM_BEAT, c = BR[i % BR.length], drums = i >= 2;
    c.v.forEach(m => strings(t, m - 12, B * 4, 0.009));
    // 신스 코드: 8분음표로 계속 밀고 감, 1·3박 강세 + 4박 뒤 8분에 살짝 당김
    const acc = [1, .45, .7, .5, .9, .45, .7, .75];
    acc.forEach((a, n) => c.v.forEach(m => synth(t + n * B / 2, m, B * 0.42, 0.022 * a, 1700)));
    // 베이스: 근음 8분음표, 마지막 8분은 옥타브 위로 튕겨 다음 마디로
    for (let n = 0; n < 8; n++) synth(t + n * B / 2, c.root + (n === 7 ? 12 : 0), B * 0.45, n % 2 ? 0.07 : 0.09, 420);
    if (drums) {
      for (let k = 0; k < 4; k++) {
        kick(t + k * B, k % 2 ? 0.3 : 0.38);
        noise(t + (k + 0.5) * B, 0.016, 0.04, 8000);                 // 닫힌 하이햇 (뒤 8분)
        if (k % 2) { noise(t + k * B, 0.05, 0.13, 1700, true); noise(t + k * B + 0.012, 0.035, 0.1, 2600, true); }   // 2·4박 가벼운 박수
      }
    }
    // 4마디마다 첫 박: 금관 코드 '빠밤' + 심벌
    if (i % 4 === 0) {
      c.v.forEach(m => brass(t, m, B * 1.5, 0.028));
      if (drums && i % 8 === 0) noise(t, 0.05, 0.28, 5000);
    }
    // 4·8번째 마디 끝: 당당하게 올라가는 모티프로 다음 마디를 연다 (A → B → C# → D)
    if (i % 4 === 3) [[2, 69, 0.45], [2.5, 71, 0.45], [3, 73, 0.45], [3.5, 74, 0.6]].forEach(([bt, m, d]) => brass(t + bt * B, m, B * d, 0.03));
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
