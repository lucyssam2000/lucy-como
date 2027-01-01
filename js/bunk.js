/* =========================================================
   🛏️ 호수 뷰 2층 침대 방 (도미토리) — bunk.js
   1층/2층 침대 · 💡 스탠드 끄기/켜기 · 🧸 쿠션·담요 덮기 · 🌧️ 자장가 빗소리
   ========================================================= */
(function(){
  'use strict';
  const LC = window.LC;
  const IMG_W = 756, IMG_H = 1344;

  const B = { level: 'lower', lampOn: true, cozy: false, lullaby: false };

  let stage, anchor, rainCanvas, rainCtx;
  let active = false, raf = 0, lastT = 0, drops = [], beads = [], starsBuilt = false;

  function rnd(a, b){ return a + Math.random() * (b - a); }

  /* ---------- 창문 물방울 (창 위치: 그림 기준 x40.0%~85.7%, y17.3%~77.5%) ---------- */
  function resetDrops(){
    drops = [];
    for(let i = 0; i < 16; i++) drops.push(newDrop(true));
    beads = [];
    for(let i = 0; i < 34; i++) beads.push({ x: rnd(0.06, 0.94), y: rnd(0.06, 0.94), r: rnd(0.004, 0.011), a: rnd(0.2, 0.5) });
  }
  function newDrop(init){
    return {
      x: rnd(0.07, 0.93),
      y: init ? rnd(0.05, 0.92) : rnd(-0.08, 0.05),
      r: rnd(0.007, 0.014),
      vy: rnd(0.035, 0.09),
      hold: rnd(0, 1.6),
      wob: rnd(0, 6.28)
    };
  }
  function windowClip(c, w, h){
    c.beginPath();
    c.moveTo(0, h * 0.205);
    c.lineTo(w * 0.52, 0);
    c.lineTo(w, h * 0.135);
    c.lineTo(w, h);
    c.lineTo(0, h);
    c.closePath();
  }
  function drawRain(now, dt){
    if(!rainCtx || !rainCanvas) return;
    const w = rainCanvas.width, h = rainCanvas.height;
    const c = rainCtx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, w, h);
    c.save();
    windowClip(c, w, h);
    c.clip();
    // 고인 물방울
    for(const b of beads){
      const tw = 0.7 + 0.3 * Math.sin(now * 0.0018 + b.x * 20);
      c.fillStyle = 'rgba(214,232,255,' + (b.a * tw).toFixed(3) + ')';
      c.beginPath(); c.arc(b.x * w, b.y * h, Math.max(0.8, b.r * w), 0, Math.PI * 2); c.fill();
      c.fillStyle = 'rgba(255,255,255,' + (b.a * 0.8 * tw).toFixed(3) + ')';
      c.beginPath(); c.arc(b.x * w - b.r * w * 0.3, b.y * h - b.r * w * 0.3, Math.max(0.5, b.r * w * 0.34), 0, Math.PI * 2); c.fill();
    }
    // 흐르는 빗방울
    for(const d of drops){
      if(d.hold > 0){ d.hold -= dt; }
      else {
        d.y += d.vy * dt;
        d.wob += dt * 2;
        if(Math.random() < dt * 0.22) d.hold = rnd(0.2, 0.9);
        if(d.y > 1.03) Object.assign(d, newDrop(false));
      }
      const x = d.x * w + Math.sin(d.wob) * 1.2;
      const y = d.y * h;
      const r = Math.max(1.2, d.r * w);
      c.strokeStyle = 'rgba(205,226,252,.26)';
      c.lineWidth = r * 0.9;
      c.lineCap = 'round';
      c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - r * 7); c.stroke();
      c.fillStyle = 'rgba(206,228,252,.78)';
      c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
      c.fillStyle = 'rgba(255,255,255,.86)';
      c.beginPath(); c.arc(x - r * 0.3, y - r * 0.32, r * 0.36, 0, Math.PI * 2); c.fill();
    }
    // 아주 옅은 유리 빗줄기
    c.strokeStyle = 'rgba(214,232,252,.12)';
    c.lineWidth = 1.2;
    for(let i = 0; i < 14; i++){
      const sx = ((i * 97 + (now * 0.02) * (6 + i % 4)) % 1) * w;
      const sy = ((i * 53 + (now * 0.06) * (8 + i % 5)) % 1) * h;
      c.beginPath(); c.moveTo(sx, sy); c.lineTo(sx - 3, sy - 20 - (i % 4) * 8); c.stroke();
    }
    c.restore();
  }
  function rainFrame(now){
    if(!active) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - lastT) / 1000));
    lastT = now;
    drawRain(now, dt);
    raf = requestAnimationFrame(rainFrame);
  }

  /* ---------- 별빛 · 전구 반짝임 ---------- */
  function buildStars(){
    if(starsBuilt) return;
    const box = LC.$('bunk-stars');
    if(!box) return;
    let seed = 20270101;
    const r = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    let html = '';
    // 창밖 밤하늘 별 (차가운 별빛)
    for(let i = 0; i < 18; i++){
      const x = 44 + r() * 36, y = 20 + r() * 26;
      const s = 1.6 + r() * 2.2;
      html += '<span class="bstar cool" style="left:' + x.toFixed(2) + '%;top:' + y.toFixed(2) + '%;--s:' + s.toFixed(2) + 'px;--t:' + (2.4 + r() * 2.8).toFixed(2) + 's;--d:' + (r() * 3).toFixed(2) + 's"></span>';
    }
    // 먼 마을 불빛 (호수 건너)
    for(let i = 0; i < 16; i++){
      const x = 44 + r() * 38, y = 56.5 + r() * 4.2;
      const s = 1.8 + r() * 1.8;
      html += '<span class="bstar warm" style="left:' + x.toFixed(2) + '%;top:' + y.toFixed(2) + '%;--s:' + s.toFixed(2) + 'px;--t:' + (2.0 + r() * 2.4).toFixed(2) + 's;--d:' + (r() * 3).toFixed(2) + 's"></span>';
    }
    // 천장 전구 줄 (왼쪽 대각선 · 오른쪽 수직) — 스탠드 꺼도 반짝
    const leftFair = [[3,17],[7,20],[11,22],[15,24.5],[19,27],[23,29],[27,31],[31,33],[35,35],[39,36.5]];
    leftFair.forEach(([x, y], i) => {
      html += '<span class="bstar bulb" style="left:' + x + '%;top:' + y + '%;--t:' + (2.6 + (i % 3) * 0.5).toFixed(2) + 's;--d:' + (i * 0.3).toFixed(2) + 's"></span>';
    });
    const rightFair = [[91,7],[90.5,12],[90,17],[89.5,22],[89,27],[88.5,32],[88,37],[87.5,42]];
    rightFair.forEach(([x, y], i) => {
      html += '<span class="bstar bulb" style="left:' + x + '%;top:' + y + '%;--t:' + (2.5 + (i % 3) * 0.4).toFixed(2) + 's;--d:' + (i * 0.25).toFixed(2) + 's"></span>';
    });
    box.innerHTML = html;
    starsBuilt = true;
  }

  /* ---------- 앵커(그림 좌표계) 크기 맞추기 ---------- */
  function sizeAnchor(){
    if(!stage || !anchor) return;
    const cw = stage.clientWidth, ch = stage.clientHeight;
    if(!cw || !ch) return;
    const sc = Math.max(cw / IMG_W, ch / IMG_H);
    const w = IMG_W * sc, h = IMG_H * sc;
    anchor.style.width = w.toFixed(1) + 'px';
    anchor.style.height = h.toFixed(1) + 'px';
    anchor.style.left = ((cw - w) / 2).toFixed(1) + 'px';
    anchor.style.top = ((ch - h) / 2).toFixed(1) + 'px';
  }

  /* ---------- 조작 ---------- */
  function syncLampBtn(){
    const btn = LC.$('bunk-lamp');
    if(!btn) return;
    btn.textContent = B.lampOn ? '💡 스탠드 끄기' : '💡 스탠드 켜기';
    btn.setAttribute('aria-pressed', String(B.lampOn));
    btn.classList.toggle('off-btn', !B.lampOn);
  }
  function syncCozyBtn(){
    const btn = LC.$('bunk-cozy');
    if(!btn) return;
    btn.textContent = B.cozy ? '🧸 쿠션·담요 치우기' : '🧸 쿠션·담요 덮기';
    btn.setAttribute('aria-pressed', String(B.cozy));
    btn.classList.toggle('on', B.cozy);
  }
  function syncLullabyBtn(){
    const btn = LC.$('bunk-lullaby');
    if(!btn) return;
    btn.textContent = B.lullaby ? '⏹️ 자장가 멈추기' : '🌧️ 자장가 빗소리';
    btn.setAttribute('aria-pressed', String(B.lullaby));
    btn.classList.toggle('on', B.lullaby);
  }
  function setLevel(level){
    B.level = level === 'upper' ? 'upper' : 'lower';
    document.querySelectorAll('#bunk-level .seg-btn').forEach(b => b.classList.toggle('on', b.getAttribute('data-bunk') === B.level));
    if(stage) stage.classList.toggle('level-upper', B.level === 'upper');
    const tag = LC.$('bunk-tag');
    if(tag) tag.textContent = B.level === 'upper' ? '🪜 2층 침대' : '🛏️ 1층 침대';
    try{ LC.sfx.tick(); }catch(e){}
    LC.host.say('bunk', B.level === 'upper' ? '2층은 아늑하고 좋지 🪜' : '1층은 포근하고 좋아 🛏️', { ms: 1900 });
    if(B.cozy){
      try{ LC.sfx.fluff(); }catch(e){}
    }
  }
  function toggleLamp(){
    B.lampOn = !B.lampOn;
    if(stage) stage.classList.toggle('lamp-off', !B.lampOn);
    syncLampBtn();
    try{
      LC.sfx.lampClick();
      if(B.lampOn){ LC.sfx.lampOnChime(); } else { LC.sfx.lampOffChime(); }
    }catch(e){}
    LC.toast(B.lampOn ? '💡 스탠드를 켰어요! 따뜻하다 ✨' : '💡 스탠드를 껐어요! 호수 별빛이 반짝여 ✨', 1700);
    LC.host.say('bunk', B.lampOn ? '따뜻한 불빛이 좋아 💡' : '와~ 별빛이 쏟아진다 ✨', { ms: 2100 });
  }
  function toggleCozy(){
    B.cozy = !B.cozy;
    if(stage) stage.classList.toggle('cozy', B.cozy);
    syncCozyBtn();
    try{ LC.sfx.fluff(); }catch(e){}
    LC.toast(B.cozy ? '🧸 포근한 쿠션과 담요를 덮었어요!' : '🧸 쿠션과 담요를 정리했어요', 1600);
    if(B.cozy) LC.host.say('bunk', '아늑하다아~ 꿀잠 오겠어 💤', { ms: 2000 });
  }
  function toggleLullaby(){
    B.lullaby = !B.lullaby;
    syncLullabyBtn();
    try{ LC.sound.setLullaby(B.lullaby); }catch(e){}
    try{ if(B.lullaby) LC.sfx.lullabyOn(); else LC.sfx.lullabyOff(); }catch(e){}
    LC.toast(B.lullaby ? '🌧️ 자장가 빗소리~ 스르르 잠이 와요 💤' : '자장가를 멈췄어요', 1700);
    if(B.lullaby) LC.host.say('bunk', '스르르~ 좋은 꿈 꿔 🌙', { ms: 2200 });
  }

  function init(){
    stage = LC.$('bunk-stage');
    anchor = LC.$('bunk-anchor');
    if(!stage || !anchor) return;
    rainCanvas = LC.$('bunk-rain');
    if(rainCanvas){
      rainCanvas.width = 420; rainCanvas.height = 560;
      rainCtx = rainCanvas.getContext('2d');
    }
    resetDrops();
    buildStars();
    sizeAnchor();
    window.addEventListener('resize', sizeAnchor);
    try{ new ResizeObserver(sizeAnchor).observe(stage); }catch(e){}
    document.querySelectorAll('#bunk-level .seg-btn').forEach(b => LC.tap(b, () => setLevel(b.getAttribute('data-bunk'))));
    LC.tap(LC.$('bunk-lamp'), toggleLamp);
    LC.tap(LC.$('bunk-cozy'), toggleCozy);
    LC.tap(LC.$('bunk-lullaby'), toggleLullaby);
    syncLampBtn(); syncCozyBtn(); syncLullabyBtn();
    setLevel('lower');
  }

  LC.rooms.bunk = {
    enter(){
      active = true;
      sizeAnchor();
      lastT = performance.now();
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(rainFrame);
      LC.host.say('bunk', '어서 와~ 비 오는 밤엔 이불 속이 최고지 🛏️', { ms: 2400 });
    },
    leave(){
      active = false;
      cancelAnimationFrame(raf);
      if(B.lullaby){
        B.lullaby = false;
        syncLullabyBtn();
        try{ LC.sound.setLullaby(false); }catch(e){}
      }
    },
    state: B,
    debug: { setLevel, toggleLamp, toggleCozy, toggleLullaby, sizeAnchor }
  };

  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
