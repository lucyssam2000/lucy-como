/* =========================================================
   🇮🇹 루시의 꼬모 별장 — core.js
   상태 · 저장 · 수채화 사운드(🌧️ 빗소리 / 🎵 음악 / 🔊 효과음) · 내비 · 도우미
   ========================================================= */
(function(){
  'use strict';
  const LC = window.LC = window.LC || {};
  LC.rooms = LC.rooms || {};
  LC.YEAR = new Date().getFullYear();

  /* ---------- 저장소 ---------- */
  LC.store = {
    get(key, def){
      try{
        const raw = localStorage.getItem('lucyComo.' + key + '.v1');
        return raw == null ? def : JSON.parse(raw);
      }catch(e){ return def; }
    },
    set(key, val){
      try{ localStorage.setItem('lucyComo.' + key + '.v1', JSON.stringify(val)); return true; }
      catch(e){ return false; }
    }
  };

  LC.$ = function(id){ return document.getElementById(id); };
  LC.rand = function(min, max){ return min + Math.random() * (max - min); };
  LC.pick = function(arr){ return arr[Math.floor(Math.random() * arr.length)]; };
  LC.clamp = function(v, a, b){ return Math.max(a, Math.min(b, v)); };
  LC.fileStamp = function(d){
    d = d || new Date();
    const p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}${p(d.getMonth()+1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}`;
  };

  /* ---------- 토스트 ---------- */
  let toastTimer = null;
  LC.toast = function(msg, ms){
    const el = LC.$('toast');
    if(!el) return;
    el.textContent = msg;
    // 침대 방은 컴팩트 조종판 버튼을 가리지 않도록 판 바로 위에 띄워요
    if(LC.current === 'bunk'){
      const p = document.querySelector('.bunk-panel');
      el.style.bottom = p ? Math.round(p.getBoundingClientRect().height + 36) + 'px' : '';
    } else {
      el.style.bottom = '';
    }
    el.hidden = false;
    clearTimeout(toastTimer);
    requestAnimationFrame(() => el.classList.add('show'));
    toastTimer = setTimeout(() => {
      el.classList.remove('show');
      setTimeout(() => { el.hidden = true; }, 240);
    }, ms || 2000);
  };

  /* ---------- 즉시 반응 탭 (스크롤 오터치 방지) ---------- */
  LC.tap = function(el, fn){
    if(!el) return;
    let last = 0;
    el.addEventListener('pointerdown', function(e){
      if(e.pointerType === 'mouse' && e.button !== 0) return;
      if(e.cancelable) e.preventDefault();
      const now = performance.now();
      if(now - last < 60) return;
      last = now;
      el.classList.add('pressed');
      setTimeout(() => el.classList.remove('pressed'), 140);
      try{ fn(e); }catch(err){ console.error(err); }
    });
    el.addEventListener('keydown', function(e){
      if(e.key === 'Enter' || e.key === ' '){
        e.preventDefault();
        try{ fn(e); }catch(err){ console.error(err); }
      }
    });
  };

  /* ---------- 이미지 미리 불러오기 ---------- */
  const imgCache = {};
  LC.loadImg = function(src){
    if(imgCache[src]) return imgCache[src];
    imgCache[src] = new Promise((resolve, reject) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = () => reject(new Error('image load failed: ' + src));
      im.src = src;
    });
    return imgCache[src];
  };
  LC.ASSETS = {
    'avatar-lucy': 'assets/avatar-lucy-cozy.webp',
    'lucy-face': 'assets/avatar-lucy-face.webp',
    'fruit-lemon': 'assets/fruit-lemon.webp',
    'fruit-grape': 'assets/fruit-grape.webp',
    'fruit-strawberry': 'assets/fruit-strawberry.webp',
    'fruit-peach': 'assets/fruit-peach.webp',
    'bell-brass': 'assets/bell-brass.webp',
    'jenga-block': 'assets/jenga-block.webp',
    'card-back': 'assets/card-back.webp',
    'mc-pizza': 'assets/mc-pizza.webp',
    'mc-gelato': 'assets/mc-gelato.webp',
    'mc-pear': 'assets/mc-pear.webp',
    'mc-lighthouse': 'assets/mc-lighthouse.webp',
    'mc-umbrella': 'assets/mc-umbrella.webp',
    'mc-villa': 'assets/mc-villa.webp',
    'mc-moon': 'assets/mc-moon.webp',
    'book-1': 'assets/book-1.webp',
    'book-2': 'assets/book-2.webp',
    'book-3': 'assets/book-3.webp',
    'pasta-plain': 'assets/pasta-plain.webp',
    'sauce-cream': 'assets/sauce-cream.webp',
    'sauce-tomato': 'assets/sauce-tomato.webp',
    'top-shrimp': 'assets/top-shrimp.webp',
    'top-mushroom': 'assets/top-mushroom.webp',
    'top-bacon': 'assets/top-bacon.webp',
    'top-basil': 'assets/top-basil.webp',
    'focaccia': 'assets/focaccia.webp',
    'rosemary': 'assets/rosemary.webp',
    'soup-tomato': 'assets/soup-tomato.webp',
    'hotchoco': 'assets/hotchoco.webp',
    'espresso': 'assets/espresso.webp',
    'marshmallow': 'assets/marshmallow.webp',
    'crouton': 'assets/crouton.webp',
    'pillow': 'assets/pillow.webp',
    'blanket': 'assets/blanket.webp',
    'bg-lake-window': 'assets/bg-lake-window.webp',
    'bg-lace-curtain': 'assets/bg-lace-curtain.webp',
    'bg-bunk-window': 'assets/bg-bunk-window.webp',
    'bg-terrace': 'assets/bg-terrace.webp',
    'window-view': 'assets/window-view.webp',
    'table-wood': 'assets/table-wood.webp',
    'piano-upright': 'assets/piano-upright.webp',
    'bookshelf': 'assets/bookshelf.webp'
  };
  LC.preload = function(){
    Object.values(LC.ASSETS).forEach(src => { LC.loadImg(src).catch(() => {}); });
  };

  /* ---------- 캔버스 저장 ---------- */
  LC.downloadCanvas = function(canvas, filename){
    try{
      canvas.toBlob(function(blob){
        if(!blob){ LC.toast('저장에 실패했어요 😢'); return; }
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = filename;
        document.body.appendChild(a);
        a.click();
        setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1500);
        LC.toast('💾 ' + filename + ' 으로 저장했어요!');
      }, 'image/png');
    }catch(e){
      console.error(e);
      LC.toast('저장에 실패했어요 😢');
    }
  };

  /* ---------- 저작권 서명 워터마크 (저장 이미지 우측 하단에 아주 작고 은은하게) ---------- */
  LC.WATERMARK = '@lucy_ssam_2000';
  LC.drawWatermark = function(c, w, h, opts){
    opts = opts || {};
    c.save();
    const size = opts.size || Math.max(12, Math.round(Math.min(w, h) * 0.0205));
    const pad = opts.pad == null ? Math.round(size * 0.8) : opts.pad;
    c.font = '700 ' + size + 'px Pretendard, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
    c.textAlign = 'right'; c.textBaseline = 'bottom';
    try{ c.letterSpacing = '0.02em'; }catch(e){}
    const x = w - pad, y = h - pad;
    c.lineJoin = 'round';
    c.lineWidth = Math.max(2, size * 0.24);
    c.strokeStyle = 'rgba(255,253,248,.60)';
    c.strokeText(LC.WATERMARK, x, y);
    c.fillStyle = opts.color || 'rgba(126,108,196,.62)';
    c.fillText(LC.WATERMARK, x, y);
    c.restore();
  };

  /* ---------- 반짝이 ---------- */
  LC.sparks = function(container, x, y, count, emojis){
    if(!container) return;
    count = count || 10;
    emojis = emojis || ['✨','💫','⭐','🌟','💛'];
    for(let i = 0; i < count; i++){
      const s = document.createElement('span');
      s.className = 'spark';
      s.textContent = LC.pick(emojis);
      const ang = Math.random() * Math.PI * 2;
      const dist = LC.rand(40, 110);
      s.style.left = x + 'px';
      s.style.top = y + 'px';
      s.style.setProperty('--dx', (Math.cos(ang) * dist).toFixed(1) + 'px');
      s.style.setProperty('--dy', (Math.sin(ang) * dist - 24).toFixed(1) + 'px');
      s.style.setProperty('--rot', Math.round(LC.rand(-90, 90)) + 'deg');
      s.style.animationDelay = (Math.random() * 0.12).toFixed(2) + 's';
      container.appendChild(s);
      setTimeout(() => s.remove(), 1300);
    }
  };

  /* =========================================================
     사운드 — 🌧️ 빗소리(ASMR) / 🎵 음악 / 🔊 효과음 완전 분리
     ========================================================= */
  function hz(midi){ return 440 * Math.pow(2, (midi - 69) / 12); }

  const Sound = LC.sound = {
    // 🔇 v2.1 — 모든 앱은 소리 OFF에서 시작 (사용자가 직접 켤 때만)
    rainOn: false,
    musicOn: false,
    sfxOn: false,
    rainLevel: 'downpour',
    masterBase: 1.0,
    ctx: null,
    master: null,
    sfxOut: null,
    musicOut: null,
    rainOut: null,
    _rain: null,
    _pink: null,
    _music: null,
    _lullaby: null,
    rainListeners: [],
    init(){
      if(this.ctx) return this.ctx;
      const AC = window.AudioContext || window.webkitAudioContext;
      if(!AC) return null;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 1.0;
      this.master.connect(this.ctx.destination);
      this.sfxOut = this.ctx.createGain(); this.sfxOut.gain.value = 1; this.sfxOut.connect(this.master);
      this.musicOut = this.ctx.createGain(); this.musicOut.gain.value = 0; this.musicOut.connect(this.master);
      this.rainOut = this.ctx.createGain(); this.rainOut.gain.value = 0; this.rainOut.connect(this.master);
      this._buildRain();
      return this.ctx;
    },
    ensure(){
      const c = this.init();
      // 🔇 v2.1 — 빗소리·음악·효과음이 모두 OFF면 깨우지 않는다
      if(c && c.state === 'suspended' && (this.rainOn || this.musicOn || this.sfxOn)) c.resume().catch(() => {});
      return c;
    },
    pinkBuffer(){
      const c = this.ctx;
      if(this._pink) return this._pink;
      const len = Math.floor(c.sampleRate * 5);
      const buf = c.createBuffer(1, len, c.sampleRate);
      const d = buf.getChannelData(0);
      // Paul Kellet pink noise (부드러운 소나기 질감)
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for(let i = 0; i < len; i++){
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
        b6 = white * 0.115926;
      }
      // 이음새 완벽을 위해 살짝 페이드
      const fade = Math.floor(c.sampleRate * 0.15);
      for(let i = 0; i < fade; i++){
        const k = i / fade;
        d[i] *= k;
        d[len - 1 - i] *= k;
      }
      this._pink = buf;
      return buf;
    },
    _buildRain(){
      if(this._rain) return;
      const c = this.ctx;
      const src = c.createBufferSource();
      src.buffer = this.pinkBuffer(); src.loop = true;
      // 1) 낮은 빗소리 울림(지붕·호수)
      const lowF = c.createBiquadFilter(); lowF.type = 'lowpass'; lowF.frequency.value = 380; lowF.Q.value = 0.45;
      const lowG = c.createGain(); lowG.gain.value = 0.58;
      src.connect(lowF); lowF.connect(lowG); lowG.connect(this.rainOut);
      // 2) 포근한 빗줄기 몸통
      const midF = c.createBiquadFilter(); midF.type = 'bandpass'; midF.frequency.value = 1150; midF.Q.value = 0.5;
      const midG = c.createGain(); midG.gain.value = 0.78;
      src.connect(midF); midF.connect(midG); midG.connect(this.rainOut);
      // 3) 유리창에 부딪히는 잔비 (아주 여리게)
      const hiF = c.createBiquadFilter(); hiF.type = 'bandpass'; hiF.frequency.value = 4600; hiF.Q.value = 0.55;
      const hiG = c.createGain(); hiG.gain.value = 0.10;
      src.connect(hiF); hiF.connect(hiG); hiG.connect(this.rainOut);
      // 천천히 숨 쉬는 빗소리 LFO
      const lfo1 = c.createOscillator(); lfo1.frequency.value = 0.07;
      const lfo1g = c.createGain(); lfo1g.gain.value = 0.13;
      lfo1.connect(lfo1g); lfo1g.connect(midG.gain); lfo1.start();
      const lfo2 = c.createOscillator(); lfo2.frequency.value = 0.19;
      const lfo2g = c.createGain(); lfo2g.gain.value = 0.032;
      lfo2.connect(lfo2g); lfo2g.connect(hiG.gain); lfo2.start();
      src.start();
      this._rain = { src, lowG, midG, hiG, lfo1, lfo2 };
      // 물방울 톡톡 (지나치게 규칙적이지 않게)
      setInterval(() => {
        if(!this.ctx || !this.rainOn || !this._unlocked) return;
        if(this.ctx.state !== 'running') return;
        const p = this.rainLevel === 'drizzle' ? 0.45 : (this.rainLevel === 'storm' ? 1 : 0.75);
        if(Math.random() < p) this._drip();
        if(this.rainLevel === 'storm' && Math.random() < 0.30) this._drip();
      }, 150);
    },
    _drip(){
      const c = this.ctx; if(!c) return;
      const t0 = c.currentTime + Math.random() * 0.05;
      // 유리창 물방울 '또롱'
      const f = 760 + Math.random() * 1500;
      const o = c.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(f, t0);
      o.frequency.exponentialRampToValueAtTime(f * 0.62, t0 + 0.05);
      const g = c.createGain();
      const v = (0.010 + Math.random() * 0.020) * (this.rainLevel === 'storm' ? 1.5 : 1);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(v, t0 + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.06 + Math.random() * 0.04);
      o.connect(g); g.connect(this.rainOut);
      o.start(t0); o.stop(t0 + 0.16);
      // 가끔 처마 빗물 '툭'
      if(Math.random() < 0.16){
        const t1 = t0 + 0.06;
        const o2 = c.createOscillator(); o2.type = 'sine';
        o2.frequency.setValueAtTime(150 + Math.random() * 70, t1);
        o2.frequency.exponentialRampToValueAtTime(70, t1 + 0.12);
        const g2 = c.createGain();
        g2.gain.setValueAtTime(0.0001, t1);
        g2.gain.exponentialRampToValueAtTime(0.024, t1 + 0.008);
        g2.gain.exponentialRampToValueAtTime(0.0001, t1 + 0.16);
        o2.connect(g2); g2.connect(this.rainOut);
        o2.start(t1); o2.stop(t1 + 0.22);
      }
    },
    rainTarget(){
      if(!this.rainOn) return 0;
      if(this.rainLevel === 'drizzle') return 0.15;
      if(this.rainLevel === 'storm') return 0.40;
      return 0.27;
    },
    applyRainGain(smooth){
      if(!this.ctx || !this.rainOut) return;
      const t = this.ctx.currentTime;
      const v = this.rainTarget();
      try{
        this.rainOut.gain.cancelScheduledValues(t);
        this.rainOut.gain.setValueAtTime(Math.max(0.0001, this.rainOut.gain.value), t);
        this.rainOut.gain.linearRampToValueAtTime(Math.max(0.0001, v), t + (smooth == null ? 0.9 : smooth));
      }catch(e){}
    },
    setRainLevel(level){
      this.rainLevel = level;
      this.applyRainGain(0.5);
      this.rainListeners.forEach(fn => { try{ fn(level); }catch(e){} });
    },
    onRainLevel(fn){ this.rainListeners.push(fn); },
    startAmbient(){
      if(document.hidden) return;
      if(!this.rainOn && !this.musicOn && !this.sfxOn) return;   // 🔇 아무것도 켜지 않았으면 시작하지 않는다
      this.wake();
      if(!this.ctx) return;
      this._unlocked = true;
      if(this.rainOn) this.applyRainGain(1.6);
      if(this.musicOn) this.startMusic();
    },
    toggleRain(){
      this.rainOn = !this.rainOn;
      this.init();
      LC.store.set('rain', this.rainOn);
      if(this.rainOn){
        this._unlocked = true;
        this.wake();
        this.applyRainGain(0.8);
      } else {
        // 🔇 빗소리 OFF → 즉시 0
        this.hardStopRain();
        this.suspendIfAllOff();
      }
      this.syncButtons();
      if(this.rainOn) LC.sfx.tick();
    },
    /* ---------- 🎵 음악: 비 오는 날의 보사노바 느낌 피아노 ---------- */
    startMusic(){
      if(!this.ctx || !this.musicOn) return;
      try{
        this.musicOut.gain.cancelScheduledValues(this.ctx.currentTime);
        this.musicOut.gain.setValueAtTime(Math.max(0.0001, this.musicOut.gain.value), this.ctx.currentTime);
        this.musicOut.gain.linearRampToValueAtTime(0.9, this.ctx.currentTime + 1.2);
      }catch(e){}
      if(this._music) return;
      this._music = { alive: true };
      this._scheduleMusicLoop();
    },
    stopMusic(){
      // 🔇 v2.1 — 예약된 음까지 즉시 0 (타이머 정리)
      this.hardStopMusic();
    },
    _scheduleMusicLoop(){
      if(!this._music || !this.musicOn || !this.ctx) return;
      const c = this.ctx;
      const bpm = 72, spb = 60 / bpm;
      const t0 = c.currentTime + 0.12;
      const CH = [
        { chord: [53, 57, 60, 64], root: 41, fifth: 48 },   // Fmaj7
        { chord: [52, 55, 59, 62], root: 40, fifth: 47 },   // Em7
        { chord: [50, 53, 57, 60], root: 38, fifth: 45 },   // Dm7
        { chord: [48, 52, 55, 59], root: 36, fifth: 43 },   // Cmaj7
        { chord: [53, 57, 60, 64], root: 41, fifth: 48 },   // Fmaj7
        { chord: [52, 55, 59, 62], root: 40, fifth: 47 },   // Em7
        { chord: [50, 53, 57, 60], root: 38, fifth: 43 },   // Dm7 -> G7
        { chord: [48, 52, 55, 59], root: 36, fifth: 43 }    // Cmaj7
      ];
      const MELODY = [
        [0.5, 76, 1.4], [2, 72, 0.9], [3, 74, 0.9],
        [4.5, 71, 1.8], [7, 67, 0.9],
        [8, 69, 0.9], [9.5, 65, 1.3], [11, 67, 0.9],
        [12.5, 64, 2.4],
        [16.5, 76, 0.9], [17.5, 79, 1.4], [19, 76, 0.9],
        [20.5, 74, 0.9], [21.5, 71, 1.4], [23, 67, 0.9],
        [24.5, 69, 0.9], [25.5, 72, 0.9], [26.5, 71, 0.7], [27.25, 69, 0.7],
        [28.5, 67, 1.4], [30.2, 64, 1.8]
      ];
      const beatToT = b => t0 + b * spb;
      // 코드 컴핑 (부드러운 보사노바 느낌)
      CH.forEach((bar, i) => {
        const base = i * 4;
        [[0, 0.055], [1.5, 0.036], [2.5, 0.042], [3.5, 0.032]].forEach(([b, v]) => {
          bar.chord.forEach((m, k) => {
            this._feltPiano(hz(m), beatToT(base + b) + k * 0.012, 1.5 * spb, v, this.musicOut);
          });
        });
        // 베이스
        this._bass(hz(bar.root), beatToT(base), 1.3 * spb, 0.075);
        this._bass(hz(bar.fifth), beatToT(base + 2), 1.1 * spb, 0.055);
      });
      // 멜로디
      MELODY.forEach(([b, m, dur]) => {
        this._feltPiano(hz(m), beatToT(b), dur * spb + 0.5, 0.050, this.musicOut, true);
      });
      // 아주 여린 브러시 셰이커 & 클릭
      const loopBeats = 32;
      for(let b = 0; b < loopBeats; b += 0.5){
        this._brush(beatToT(b), b % 1 === 0 ? 0.012 : 0.006);
        if(b % 2 === 1) this._rim(beatToT(b), 0.012);
      }
      const loopMs = loopBeats * spb * 1000;
      this._musicTimer = setTimeout(() => { this._scheduleMusicLoop(); }, loopMs - 350);
    },
    _feltPiano(freq, t, dur, vol, dest, soft){
      const c = this.ctx; if(!c) return;
      dest = dest || this.musicOut;
      const g = c.createGain();
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = soft ? 1650 : 1250; lp.Q.value = 0.4;
      const o1 = c.createOscillator(); o1.type = 'sine'; o1.frequency.value = freq;
      const o2 = c.createOscillator(); o2.type = 'triangle'; o2.frequency.value = freq * 1.002; o2.detune.value = 4;
      const o3 = c.createOscillator(); o3.type = 'sine'; o3.frequency.value = freq * 2; 
      const g3 = c.createGain(); g3.gain.value = 0.16;
      const g2 = c.createGain(); g2.gain.value = 0.30;
      o1.connect(g); o2.connect(g2); g2.connect(g); o3.connect(g3); g3.connect(g);
      g.connect(lp); lp.connect(dest);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0003, vol), t + 0.018);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0001, vol * 0.42), t + Math.min(0.45, dur * 0.5));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.35);
      [o1, o2, o3].forEach(o => { o.start(t); o.stop(t + dur + 0.45); });
    },
    _bass(freq, t, dur, vol){
      const c = this.ctx; if(!c) return;
      const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = freq;
      const o2 = c.createOscillator(); o2.type = 'triangle'; o2.frequency.value = freq * 2;
      const g2 = c.createGain(); g2.gain.value = 0.22;
      const g = c.createGain();
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420;
      o.connect(g); o2.connect(g2); g2.connect(g); g.connect(lp); lp.connect(this.musicOut);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.15);
      o.start(t); o.stop(t + dur + 0.2); o2.start(t); o2.stop(t + dur + 0.2);
    },
    _brush(t, vol){
      const c = this.ctx; if(!c) return;
      const src = c.createBufferSource(); src.buffer = this.pinkBuffer(); src.loop = true;
      const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 5200;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
      src.connect(f); f.connect(g); g.connect(this.musicOut);
      src.start(t, Math.random() * 2); src.stop(t + 0.16);
    },
    _rim(t, vol){
      const c = this.ctx; if(!c) return;
      const o = c.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(900, t);
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
      o.connect(g); g.connect(this.musicOut);
      o.start(t); o.stop(t + 0.09);
    },
    toggleMusic(){
      this.musicOn = !this.musicOn;
      this.init();
      LC.store.set('music', this.musicOn);
      if(this.musicOn){
        this._unlocked = true;
        this.wake();
        this.startMusic();
      } else {
        this.stopMusic();
        this.suspendIfAllOff();
      }
      this.syncButtons();
      if(this.sfxOn) LC.sfx.tick();
    },
    toggleSfx(){
      this.sfxOn = !this.sfxOn;
      LC.store.set('sfx', this.sfxOn);
      if(this.sfxOn){
        this.wake();
        this.setGainNow(this.sfxOut, 1);
      } else {
        // 🔇 효과음 OFF → 빗소리·자장가까지 즉시 정지, 효과음 문 닫기(마스터 0), 모두 꺼졌으면 ctx 재움
        this.rainOn = false; LC.store.set('rain', false);
        this.hardStopRain();
        this.hardStopSfx();
        this.suspendIfAllOff();
      }
      this.syncButtons();
      if(this.sfxOn) LC.sfx.tick();
    },
    /* ---------- 🌧️ 자장가 빗소리 (2층 침대 방) ---------- */
    setLullaby(on){
      this.init(); if(!this.ctx) return;
      if(on){
        this._unlocked = true;
        this.wake();
        if(!this.rainOn){ this.rainOn = true; LC.store.set('rain', true); this.applyRainGain(0.8); this.syncButtons(); }
        if(this._lullaby) return;
        this._lullaby = { alive: true };
        this._scheduleLullabyLoop();
      } else {
        this.hardStopLullaby();
      }
    },
    _scheduleLullabyLoop(){
      if(!this._lullaby || !this.ctx) return;
      const c = this.ctx;
      const spb = 60 / 62;
      const t0 = c.currentTime + 0.15;
      // 오리지널 자장가 멜로디 (C 장조, 부드러운 오르골)
      const notes = [
        [0, 72, 1], [1, 76, 1], [2, 79, 1.5], [3.5, 76, 0.5],
        [4, 74, 1], [5, 71, 1], [6, 67, 2],
        [8, 72, 1], [9, 76, 1], [10, 81, 1.5], [11.5, 79, 0.5],
        [12, 76, 1], [13, 74, 1], [14, 72, 2],
        [16, 69, 1], [17, 72, 1], [18, 77, 1.5], [19.5, 76, 0.5],
        [20, 74, 1], [21, 71, 1], [22, 67, 1.5], [23.5, 69, 0.5],
        [24, 72, 1], [25, 74, 1], [26, 76, 1], [27, 72, 1],
        [28, 67, 1], [29, 71, 1], [30, 72, 2.2]
      ];
      const dest = c.destination;
      const master = c.createGain(); master.gain.value = 0.5; master.connect(this.master);
      notes.forEach(([b, m, d], i) => {
        const t = t0 + b * spb;
        // 오르골 셀레스타
        [[1, 0.12], [2, 0.03], [3, 0.012]].forEach(([mul, v]) => {
          const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = hz(m) * mul;
          const g = c.createGain();
          g.gain.setValueAtTime(0.0001, t);
          g.gain.exponentialRampToValueAtTime(v, t + 0.008);
          g.gain.exponentialRampToValueAtTime(0.0001, t + d * spb + 1.4);
          o.connect(g); g.connect(master);
          o.start(t); o.stop(t + d * spb + 1.5);
        });
        if(i % 4 === 0){
          // 아주 낮은 포근한 베이스
          const bs = [48, 45, 41, 40, 45, 43, 48, 48][Math.floor(i / 4) % 8] || 48;
          const bo = c.createOscillator(); bo.type = 'sine'; bo.frequency.value = hz(bs);
          const bg = c.createGain();
          bg.gain.setValueAtTime(0.0001, t);
          bg.gain.exponentialRampToValueAtTime(0.05, t + 0.25);
          bg.gain.exponentialRampToValueAtTime(0.0001, t + 3.4);
          bo.connect(bg); bg.connect(master);
          bo.start(t); bo.stop(t + 3.6);
        }
      });
      const loopMs = 32 * spb * 1000;
      this._lullabyTimer = setTimeout(() => { this._scheduleLullabyLoop(); }, loopMs - 250);
    },
    syncButtons(){
      document.querySelectorAll('[data-rain]').forEach(b => {
        b.textContent = this.rainOn ? '🌧️ 빗소리' : '🔇 빗소리';
        b.classList.toggle('on', this.rainOn); b.classList.toggle('off', !this.rainOn);
        b.setAttribute('aria-pressed', String(this.rainOn));
      });
      document.querySelectorAll('[data-music]').forEach(b => {
        b.textContent = this.musicOn ? '🎵 음악' : '🔇 음악';
        b.classList.toggle('on', this.musicOn); b.classList.toggle('off', !this.musicOn);
        b.setAttribute('aria-pressed', String(this.musicOn));
      });
      document.querySelectorAll('[data-sfx]').forEach(b => {
        b.textContent = this.sfxOn ? '🔊 효과음' : '🔇 효과음';
        b.classList.toggle('on', this.sfxOn); b.classList.toggle('off', !this.sfxOn);
        b.setAttribute('aria-pressed', String(this.sfxOn));
      });
    }
  };
  // 🔇 v2.1 — 이전에 저장된 '켬' 상태는 무시한다. 페이지를 열면 늘 소리 OFF로 시작.
  Sound.rainOn = false;
  Sound.musicOn = false;
  Sound.sfxOn = false;

  /* ---------- 🔇 v2.1 — 모든 소리 즉시 정지 도우미 ---------- */
  Sound.setGainNow = function(node, v){
    if(!this.ctx || !node) return;
    try{
      const t = this.ctx.currentTime;
      node.gain.cancelScheduledValues(t);
      node.gain.setValueAtTime(v, t);
      node.gain.value = v;
    }catch(e){}
  };
  Sound.muteMaster = function(v){ this.setGainNow(this.master, v); };
  Sound.hardStopRain = function(){ this.setGainNow(this.rainOut, 0); };
  Sound.hardStopMusic = function(){
    if(this._musicTimer){ clearTimeout(this._musicTimer); this._musicTimer = 0; }
    this._music = null;
    this.setGainNow(this.musicOut, 0);
  };
  Sound.hardStopLullaby = function(){
    if(this._lullabyTimer){ clearTimeout(this._lullabyTimer); this._lullabyTimer = 0; }
    this._lullaby = null;
  };
  Sound.hardStopSfx = function(){
    this.setGainNow(this.sfxOut, 0);
    this.hardStopLullaby();
  };
  Sound.suspendIfAllOff = function(){
    if(this.rainOn || this.musicOn || this.sfxOn) return;
    this.muteMaster(0);
    try{ if(this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {}); }catch(e){}
  };
  Sound.wake = function(){
    this.init();
    if(!this.ctx) return;
    this.muteMaster(this.masterBase);
    if(this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  };
  // 🔇 앱을 나가거나 숨기거나 닫을 때: 빗소리·물방울·자장가·음악·효과음 전부 즉시 정지
  Sound.silenceAll = function(){
    Sound.rainOn = false; Sound.musicOn = false; Sound.sfxOn = false;
    document.querySelectorAll('audio').forEach(a => {
      try{ a.pause(); }catch(e){}
      try{ a.currentTime = 0; }catch(e){}
    });
    this.hardStopRain();
    this.hardStopMusic();
    this.hardStopSfx();
    this.muteMaster(0);
    try{ if(this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {}); }catch(e){}
    try{ this.syncButtons(); }catch(e){}
  };
  document.addEventListener('visibilitychange', function(){ if(document.hidden) Sound.silenceAll(); });
  window.addEventListener('pagehide', function(){ Sound.silenceAll(); });
  window.addEventListener('beforeunload', function(){ Sound.silenceAll(); });

  /* ---------- 효과음 도우미 ---------- */
  function tone(o){
    if(!Sound.sfxOn) return;
    const c = Sound.ensure(); if(!c) return;
    const t0 = c.currentTime + (o.delay || 0);
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(Math.max(20, o.f), t0);
    if(o.f2) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.f2), t0 + o.dur);
    if(o.detune) osc.detune.value = o.detune;
    const vol = Math.max(0.0002, o.vol == null ? 0.25 : o.vol);
    const atk = o.attack == null ? 0.006 : o.attack;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
    if(o.lp){
      const flt = c.createBiquadFilter();
      flt.type = 'lowpass'; flt.frequency.setValueAtTime(o.lp, t0);
      if(o.lp2) flt.frequency.exponentialRampToValueAtTime(Math.max(60, o.lp2), t0 + o.dur);
      flt.Q.value = o.q == null ? 0.7 : o.q;
      osc.connect(flt); flt.connect(g);
    } else {
      osc.connect(g);
    }
    g.connect(Sound.sfxOut);
    osc.start(t0); osc.stop(t0 + o.dur + 0.05);
  }
  function noise(o){
    if(!Sound.sfxOn) return;
    const c = Sound.ensure(); if(!c) return;
    const t0 = c.currentTime + (o.delay || 0);
    const src = c.createBufferSource();
    src.buffer = Sound.pinkBuffer();
    src.loop = true;
    const flt = c.createBiquadFilter();
    flt.type = o.type || 'bandpass';
    flt.Q.value = o.q == null ? 1 : o.q;
    flt.frequency.setValueAtTime(Math.max(30, o.f || 1000), t0);
    if(o.f2) flt.frequency.exponentialRampToValueAtTime(Math.max(30, o.f2), t0 + o.dur);
    const g = c.createGain();
    const vol = Math.max(0.0002, o.vol == null ? 0.15 : o.vol);
    const atk = o.attack == null ? 0.005 : o.attack;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
    src.connect(flt); flt.connect(g); g.connect(Sound.sfxOut);
    src.start(t0, Math.random() * 3); src.stop(t0 + o.dur + 0.05);
  }

  LC.sfx = {
    tone, noise,
    tick(){ tone({ f: 880, type: 'sine', dur: .04, vol: .06 }); },
    popSoft(){
      tone({ f: 600, f2: 240, type: 'sine', dur: .09, vol: .22 });
      noise({ dur: .03, vol: .05, type: 'lowpass', f: 1200 });
    },
    swoosh(){ noise({ dur: .22, vol: .07, type: 'bandpass', f: 480, f2: 2000, q: 1.2 }); },
    // 🚌 입장 — 다정한 두 음 초인종 (멀리서 들리는 배 종소리)
    door(){
      const bell = (f, delay, vol) => {
        tone({ f, type: 'sine', dur: 1.2, vol, delay, attack: 0.025 });
        tone({ f: f * 2, type: 'sine', dur: 0.6, vol: vol * 0.22, delay, attack: 0.018 });
        tone({ f: f / 2, type: 'sine', dur: 0.8, vol: vol * 0.28, delay, attack: 0.04 });
      };
      bell(587.33, 0, 0.15);     // 레
      bell(440, 0.38, 0.14);     // 라
    },
    ding(){
      [1046.5, 1318.51, 1567.98].forEach((f, i) => {
        tone({ f, type: 'sine', dur: .8, vol: .13, delay: i * .07 });
        tone({ f: f * 2, type: 'sine', dur: .35, vol: .03, delay: i * .07 });
      });
    },
    sparkle(){
      [1046.5, 1318.51, 1567.98, 2093].forEach((f, i) => {
        tone({ f, type: 'sine', dur: .6 + i * .12, vol: .10, delay: i * .05 });
      });
      noise({ dur: .3, vol: .035, type: 'highpass', f: 5200, attack: .05 });
    },
    // ✨ 호수 불빛 톡
    lightShimmer(){
      [783.99, 987.77, 1174.66, 1567.98, 1975.53].forEach((f, i) => {
        tone({ f, type: 'sine', dur: 1.1, vol: 0.085 - i * 0.01, delay: i * 0.06, attack: 0.02 });
        tone({ f: f * 2, type: 'sine', dur: 0.5, vol: 0.02, delay: i * 0.06 });
      });
    },
    // 🧽 유리창 김 닦기 (부드러운 천 쓱)
    wipe(){
      noise({ dur: .22, vol: .05, type: 'bandpass', f: 1150 + Math.random() * 300, f2: 720, q: 1.1, attack: .04 });
    },
    // 🃏 카드 뒤집기
    cardFlip(){
      noise({ dur: .12, vol: .09, type: 'bandpass', f: 1900, f2: 3200, q: 1.2, attack: .02 });
      tone({ f: 520, f2: 700, type: 'sine', dur: .05, vol: .04 });
    },
    // 🔔 할리갈리 정답 — 맑고 포근한 놋쇠 종
    bellDing(){
      [[1318.5, 1.0, 0.16], [1760, 0.7, 0.10], [2637, 0.4, 0.05], [659.3, 0.9, 0.07]].forEach(([f, d, v]) => {
        tone({ f, type: 'sine', dur: d, vol: v, attack: 0.004 });
        tone({ f: f * 1.5, type: 'sine', dur: d * 0.5, vol: v * 0.2, attack: 0.003 });
      });
      noise({ dur: .04, vol: .12, type: 'bandpass', f: 3600, q: 1.2 });
    },
    bellWrong(){
      tone({ f: 330, f2: 262, type: 'triangle', dur: .16, vol: .16 });
      tone({ f: 262, f2: 196, type: 'triangle', dur: .22, vol: .13, delay: .14 });
    },
    // 🪵 젠가 블록 뽑기
    woodPull(){
      noise({ dur: .18, vol: .10, type: 'bandpass', f: 520, f2: 300, q: 1.3, attack: .03 });
      tone({ f: 170, f2: 96, type: 'triangle', dur: .12, vol: .13, lp: 600, delay: .04 });
    },
    woodPlace(){
      tone({ f: 210, f2: 120, type: 'triangle', dur: .10, vol: .18, lp: 800 });
      noise({ dur: .04, vol: .07, type: 'lowpass', f: 900 });
      tone({ f: 640, type: 'sine', dur: .05, vol: .03, delay: .01 });
    },
    woodTumble(){
      for(let i = 0; i < 9; i++){
        const d = i * (0.07 + Math.random() * 0.04);
        tone({ f: 180 + Math.random() * 140, f2: 90, type: 'triangle', dur: .12, vol: .13 * (1 - i * 0.06), lp: 900, delay: d });
        noise({ dur: .05, vol: .06, type: 'bandpass', f: 500 + Math.random() * 500, q: 1.2, delay: d });
      }
    },
    // 🃏 짝맞추기
    matchOk(){
      tone({ f: 880, type: 'sine', dur: .3, vol: .10 });
      tone({ f: 1318.5, type: 'sine', dur: .45, vol: .10, delay: .09 });
    },
    matchNo(){
      tone({ f: 330, f2: 262, type: 'sine', dur: .16, vol: .09 });
    },
    // 🎹 피아노 건반 (따뜻한 펠트 피아노)
    piano(midi){
      const c = Sound.ensure(); if(!c) return;
      Sound._feltPiano(hz(midi), c.currentTime + 0.005, 1.5, 0.17, Sound.master, true);
    },
    // 📚 동화책 넘기기
    pageTurn(){
      noise({ dur: .22, vol: .07, type: 'bandpass', f: 1700, f2: 2600, q: 1.1, attack: .04 });
      tone({ f: 1046.5, type: 'sine', dur: .3, vol: .035, delay: .1 });
    },
    // 🍝 주방
    plop(){
      tone({ f: 420 + Math.random() * 160, f2: 160, type: 'sine', dur: .10, vol: .18 });
      noise({ dur: .035, vol: .05, type: 'lowpass', f: 1300 });
    },
    sauceSpoon(){
      noise({ dur: .20, vol: .07, type: 'bandpass', f: 600, f2: 900, q: 1.5, attack: .05 });
      tone({ f: 220, f2: 180, type: 'sine', dur: .1, vol: .05 });
    },
    oilDrizzle(){
      noise({ dur: .09, vol: .05, type: 'bandpass', f: 1500 + Math.random() * 500, f2: 2300, q: 2.2, attack: .02 });
    },
    bite(){
      noise({ dur: .10, vol: .10, type: 'bandpass', f: 1100, f2: 700, q: 1.1, attack: .01 });
      tone({ f: 260, f2: 150, type: 'triangle', dur: .09, vol: .09 });
    },
    nom(){
      [0, .16, .32].forEach((d, i) => {
        tone({ f: 300 - i * 28, f2: 150, type: 'triangle', dur: .12, vol: .15, delay: d });
        noise({ dur: .07, vol: .06, type: 'bandpass', f: 900, q: 1.4, delay: d });
      });
    },
    sweep(){
      noise({ dur: .34, vol: .07, type: 'bandpass', f: 900, f2: 1500, q: .9, attack: .08 });
      tone({ f: 660, type: 'sine', dur: .25, vol: .04, delay: .18 });
    },
    // 🛏️ 침대 방
    lampClick(){
      tone({ f: 1200, f2: 500, type: 'triangle', dur: .025, vol: .08 });
      noise({ dur: .025, vol: .06, type: 'bandpass', f: 2200, q: 1.5 });
    },
    lampOffChime(){
      tone({ f: 659.3, type: 'sine', dur: .9, vol: .07, delay: .05 });
      tone({ f: 523.3, type: 'sine', dur: 1.1, vol: .06, delay: .28 });
    },
    lampOnChime(){
      tone({ f: 523.3, type: 'sine', dur: .7, vol: .06 });
      tone({ f: 659.3, type: 'sine', dur: .9, vol: .07, delay: .16 });
    },
    fluff(){
      noise({ dur: .3, vol: .06, type: 'bandpass', f: 520, f2: 760, q: .8, attack: .08 });
      noise({ dur: .2, vol: .03, type: 'lowpass', f: 500, attack: .05, delay: .1 });
      tone({ f: 783.99, type: 'sine', dur: .4, vol: .035, delay: .18 });
    },
    // 🧸 이불을 사라락 덮는 소리 (부드러운 천 부스럭)
    rustle(){
      noise({ dur: .52, vol: .055, type: 'bandpass', f: 360, f2: 920, q: .85, attack: .16 });
      noise({ dur: .46, vol: .036, type: 'lowpass', f: 760, attack: .12, delay: .15 });
      tone({ f: 523.3, type: 'sine', dur: .55, vol: .028, delay: .3 });
    },
    lullabyOn(){
      [659.3, 783.99, 1046.5].forEach((f, i) => tone({ f, type: 'sine', dur: .8, vol: .06, delay: i * .12 }));
    },
    lullabyOff(){ tone({ f: 659.3, f2: 523.3, type: 'sine', dur: .4, vol: .05 }); },
    // 📸 카메라 셔터
    shutter(){
      noise({ dur: .035, vol: .26, type: 'bandpass', f: 3200, q: 1.6 });
      tone({ f: 1400, f2: 380, type: 'square', dur: .03, vol: .05 });
      noise({ dur: .05, vol: .20, type: 'bandpass', f: 2100, q: 1.3, delay: .06 });
      tone({ f: 210, f2: 120, type: 'triangle', dur: .07, vol: .15, delay: .05 });
    },
    stamp(){
      tone({ f: 320, f2: 140, type: 'sine', dur: .09, vol: .22 });
      noise({ dur: .05, vol: .09, type: 'lowpass', f: 1100 });
      tone({ f: 880, type: 'sine', dur: .07, vol: .05, delay: .03 });
    },
    cheer(){
      tone({ f: 988, type: 'sine', dur: .08, vol: .05 });
      tone({ f: 1319, type: 'sine', dur: .1, vol: .06, delay: .07 });
    }
  };

  LC.buildBars = function(){
    document.querySelectorAll('.bar-sounds').forEach(box => {
      box.innerHTML =
        '<button class="sound-btn rain-btn" data-rain type="button" aria-label="빗소리 켜기/끄기">🌧️ 빗소리</button>' +
        '<button class="sound-btn music-btn" data-music type="button" aria-label="배경 음악 켜기/끄기">🎵 음악</button>' +
        '<button class="sound-btn sfx-btn" data-sfx type="button" aria-label="효과음 켜기/끄기">🔊 효과음</button>';
    });
    document.querySelectorAll('[data-rain]').forEach(b => LC.tap(b, () => Sound.toggleRain()));
    document.querySelectorAll('[data-music]').forEach(b => LC.tap(b, () => Sound.toggleMusic()));
    document.querySelectorAll('[data-sfx]').forEach(b => LC.tap(b, () => Sound.toggleSfx()));
    Sound.syncButtons();
  };

  /* =========================================================
     호스트 루시 — 5개 방 코너에 상시 동행 (말풍선은 완전 무음!)
     ========================================================= */
  const HOST_LINES = {
    window: {
      hello: ['우와, 비 진짜 많이 오네 🌧️', '유리창에 김 서렸어! 쓱 닦아 봐 ✨'],
      cheer: ['와, 호수가 반짝반짝! ✨', '정말 잘한다 👏', '불빛이 다 켜졌어! 🌟', '비멍 최고의 밤이야 🌙']
    },
    parlor: {
      hello: ['보드게임 할까? 🎲', '피아노 칠까? 책 읽을까? 📚'],
      cheer: ['와, 완벽해! 👏', '정말 잘한다! 🎉', '할리갈리 달인이다! 🔔', '젠가 장인! 🪵', '동화가 참 따뜻하다 📖']
    },
    kitchen: {
      hello: ['치아오! 오늘은 뭘 만들어 볼까? 🍝', '따뜻한 파스타 어때? 🥰'],
      cheer: ['냠냠! 최고야 😋', '이탈리아 셰프 같아! 👨‍🍳', '정말 잘한다 👏', '냄새가 호수 건너까지 가겠어 🍝']
    },
    bunk: {
      hello: ['비 오는 밤엔 이불 속이 최고지 🛏️', '스르르~ 자장가 들을래? 🌧️'],
      cheer: ['아늑하다아~ 💤', '정말 잘한다 👏', '꿈나라로 출발! 🌙', '호수 별빛이 반짝여 ✨']
    },
    snap: {
      hello: ['치아오! 예쁘게 찍어 줄게 📸', '비 오는 꼬모에서 찰칵! 🌧️'],
      cheer: ['치아오! 너무 예뻐! ✨', '정말 잘한다 👏', '꼬모 화보처럼 나왔어! 📸', '호수보다 더 반짝여! 🌟']
    }
  };
  const HOST_ROOMS = ['window', 'parlor', 'kitchen', 'bunk', 'snap'];
  const hostTimers = {};

  LC.host = {
    el: {},
    build(){
      HOST_ROOMS.forEach(room => {
        const screen = LC.$('screen-' + room);
        const parent = screen ? screen.querySelector('.room-body') : null;
        if(!parent || LC.$('host-' + room)) return;
        const d = document.createElement('div');
        d.className = 'host host-' + room;
        d.id = 'host-' + room;
        d.setAttribute('aria-hidden', 'true');
        d.innerHTML =
          '<div class="host-figure" id="host-figure-' + room + '">' +
            '<span class="host-clap">👏</span>' +
            '<img src="assets/avatar-lucy-face.webp" alt="" draggable="false">' +
          '</div>' +
          '<div class="host-bubble" id="host-bubble-' + room + '"></div>';
        parent.appendChild(d);
        LC.host.el[room] = d;
      });
    },
    say(room, text, opts){
      opts = opts || {};
      const d = LC.host.el[room] || LC.$('host-' + room);
      if(!d || !text) return;
      LC.host.el[room] = d;
      const bubble = d.querySelector('.host-bubble');
      const fig = d.querySelector('.host-figure');
      bubble.textContent = text;
      bubble.classList.remove('show');
      void bubble.offsetWidth;
      bubble.classList.add('show');
      if(opts.clap){
        fig.classList.remove('cheer');
        void fig.offsetWidth;
        fig.classList.add('cheer');
      } else {
        fig.classList.remove('hop');
        void fig.offsetWidth;
        fig.classList.add('hop');
      }
      d.classList.add('talking');
      clearTimeout(hostTimers[room]);
      const ms = opts.ms || (opts.clap ? 2900 : 2400);
      hostTimers[room] = setTimeout(() => {
        bubble.classList.remove('show');
        fig.classList.remove('cheer', 'hop');
        d.classList.remove('talking');
      }, ms);
    },
    greet(room){
      const L = HOST_LINES[room];
      if(!L) return;
      LC.host.say(room, LC.pick(L.hello), { ms: 2600 });
    },
    cheer(room, text){
      const L = HOST_LINES[room];
      if(!L) return;
      LC.host.say(room, text || LC.pick(L.cheer), { clap: true });
    },
    lines: HOST_LINES
  };

  /* =========================================================
     🌙 비 오는 밤 / 🌇 호수 노을 / 🌅 새벽 안개 — 무드 토글 (기본: 비 오는 밤)
     ========================================================= */
  const THEME_KEY = 'lucyComo.theme.v1';
  const THEME_CYCLE = ['night', 'sunset', 'dawn'];
  const THEME_INFO = {
    night: { ico: '🌙', label: '비 오는 밤' },
    sunset: { ico: '🌇', label: '호수 노을' },
    dawn: { ico: '🌅', label: '새벽 안개' }
  };
  LC.theme = {
    mode: 'night',
    frames(){ return [LC.$('entry-frame'), LC.$('hub-stage')].filter(Boolean); },
    apply(){
      const eff = THEME_CYCLE.indexOf(this.mode) >= 0 ? this.mode : 'night';
      this.frames().forEach(f => f.setAttribute('data-theme', eff));
      const info = THEME_INFO[eff];
      const next = THEME_CYCLE[(THEME_CYCLE.indexOf(eff) + 1) % THEME_CYCLE.length];
      document.querySelectorAll('[data-theme-btn]').forEach(b => {
        b.textContent = info.ico + ' ' + info.label;
        b.setAttribute('aria-label', '배경 무드: ' + info.label + ' — 누르면 ' + THEME_INFO[next].label);
      });
    },
    set(mode){
      if(THEME_CYCLE.indexOf(mode) < 0) mode = 'night';
      this.mode = mode;
      try{ localStorage.setItem(THEME_KEY, mode); }catch(e){}
      this.apply();
    },
    cycle(){
      const next = THEME_CYCLE[(THEME_CYCLE.indexOf(this.mode) + 1) % THEME_CYCLE.length];
      this.set(next);
      try{ LC.sfx.tick(); }catch(e){}
      LC.toast(THEME_INFO[next].ico + ' ' + THEME_INFO[next].label + ' 무드로 바꿨어요');
    },
    init(){
      try{
        const m = localStorage.getItem(THEME_KEY);
        if(m && THEME_CYCLE.indexOf(m) >= 0) this.mode = m;
      }catch(e){}
      this.apply();
      document.querySelectorAll('[data-theme-btn]').forEach(b => LC.tap(b, () => this.cycle()));
    }
  };

  /* =========================================================
     저작권 3종 — 첫 방문 1회용 「사용 약속」 모달 · 대각선 워터마크 · 연도
     ========================================================= */
  LC.buildWatermark = function(){
    const row = Array(4).fill(LC.WATERMARK).join('      ');
    let html = '';
    for(let i = 0; i < 9; i++) html += '<span>' + row + '</span>';
    ['watermark', 'snap-watermark'].forEach(id => {
      const wm = LC.$(id);
      if(wm && !wm.childElementCount) wm.innerHTML = html;
    });
    document.querySelectorAll('.js-year').forEach(el => { el.textContent = String(LC.YEAR); });
  };
  LC.promise = {
    init(){
      const el = LC.$('promise-modal');
      if(!el) return;
      if(LC.store.get('promise', false)){ el.hidden = true; return; }
      el.hidden = false;
      requestAnimationFrame(() => el.classList.add('show'));
      const btn = LC.$('promise-ok');
      const close = () => {
        if(el.hidden || el.classList.contains('closing')) return;
        el.classList.add('closing');
        LC.store.set('promise', true);
        el.classList.remove('show');
        setTimeout(() => { el.hidden = true; el.classList.remove('closing'); }, 280);
        try{ LC.sfx.ding(); }catch(e){}
      };
      LC.tap(btn, close);
      el.addEventListener('keydown', e => { if(e.key === 'Enter' || e.key === ' ') close(); });
      let coarse = false;
      try{ coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches; }catch(e){}
      if(!coarse) setTimeout(() => { try{ btn.focus({ preventScroll: true }); }catch(e){} }, 80);
    }
  };

  /* =========================================================
     화면 이동
     ========================================================= */
  const SCREENS = ['entry', 'hub', 'window', 'parlor', 'kitchen', 'bunk', 'snap'];
  LC.current = 'entry';
  LC.go = function(name, opts){
    if(SCREENS.indexOf(name) < 0) name = 'entry';
    const prev = LC.current;
    if(prev === name) return;
    const pr = LC.rooms[prev];
    if(pr && pr.leave){ try{ pr.leave(); }catch(e){ console.error(e); } }
    document.querySelectorAll('.screen').forEach(s => s.classList.toggle('active', s.dataset.screen === name));
    document.body.classList.toggle('on-snap', name === 'snap');
    LC.current = name;
    if(!opts || opts.hash !== false){
      try{ history.replaceState(null, '', '#' + name); }catch(e){}
    }
    const nr = LC.rooms[name];
    if(nr && nr.enter){ try{ nr.enter(); }catch(e){ console.error(e); } }
    if(HOST_LINES[name]){
      const d = LC.host.el[name] || LC.$('host-' + name);
      if(d){ try{ LC.host.greet(name); }catch(e){ console.error(e); } }
    }
  };
  LC.initNav = function(){
    let unlocked = false;
    const unlock = () => {
      if(unlocked) return; unlocked = true;
      // 🔇 v2.1 — 첫 터치에서 자동으로 빗소리·음악을 켜지 않는다
      if(Sound.rainOn || Sound.musicOn || Sound.sfxOn) Sound.startAmbient();
    };
    window.addEventListener('pointerdown', unlock, { capture: true, passive: true });
    window.addEventListener('keydown', unlock, { capture: true });

    document.querySelectorAll('[data-go]').forEach(b => LC.tap(b, () => {
      LC.sfx.swoosh(); LC.sfx.popSoft();
      LC.go(b.getAttribute('data-go'));
    }));
    document.querySelectorAll('[data-home]').forEach(b => LC.tap(b, () => {
      LC.sfx.swoosh();
      LC.go('hub');
    }));
    const enter = () => {
      LC.sfx.door();
      LC.go('hub');
      setTimeout(() => { if(LC.current === 'hub') LC.host.say('window', '비 오는 꼬모 별장에 오신 걸 환영해요 🌧️', { ms: 2600 }); }, 500);
    };
    LC.tap(LC.$('enter-btn'), enter);

    const fromHash = () => {
      const h = (location.hash || '').replace('#', '');
      if(SCREENS.indexOf(h) >= 0 && h !== LC.current) LC.go(h, { hash: false });
    };
    window.addEventListener('hashchange', fromHash);
    fromHash();
  };

  LC.init = function(){
    if(LC._inited) return;
    LC._inited = true;
    LC.buildBars();
    LC.host.build();
    LC.theme.init();
    LC.buildWatermark();
    LC.promise.init();
    LC.preload();
    LC.initNav();
  };
})();
