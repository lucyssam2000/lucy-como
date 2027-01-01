/* =========================================================
   🎲 보드게임 · 🎹 피아노 · 📚 책장 — parlor.js
   Room 2: 할리갈리 · 젠가 · 짝맞추기 / 따뜻한 피아노 / 동화책 3권
   ========================================================= */
(function(){
  'use strict';
  const LC = window.LC;

  const FRUITS = [
    { id: 'lemon', name: '레몬', img: 'assets/fruit-lemon.webp' },
    { id: 'grape', name: '포도', img: 'assets/fruit-grape.webp' },
    { id: 'strawberry', name: '딸기', img: 'assets/fruit-strawberry.webp' },
    { id: 'peach', name: '복숭아', img: 'assets/fruit-peach.webp' }
  ];
  const FRUIT_BY_ID = {};
  FRUITS.forEach(f => { FRUIT_BY_ID[f.id] = f; });

  const STORIES = {
    1: {
      cover: 'assets/book-1.webp', kicker: '📚 꼬모 별장 동화 1', title: '벨라지오의 비 오는 밤',
      text: '비 오는 밤, 벨라지오 집집마다 노란 불빛이 켜졌어요.<br>레이스 커튼 뒤로 기다리는 마음이 반짝인답니다.'
    },
    2: {
      cover: 'assets/book-2.webp', kicker: '📚 꼬모 별장 동화 2', title: '호수 불빛 등대',
      text: '호수 가운데 작은 등대가 매일 밤 불빛을 비춰 주었어요.<br>반대편 수백 개의 불빛이 “고마워!” 하고 인사했어요.'
    },
    3: {
      cover: 'assets/book-3.webp', kicker: '📚 꼬모 별장 동화 3', title: '통나무 별장의 작은 램프',
      text: '통나무 별장의 작은 램프는 비 오는 밤 창가에 앉아요.<br>“우리 별장에 온 친구들, 이불 속에서 좋은 꿈 꾸렴.”'
    }
  };

  let active = false;
  let tab = 'board';
  let game = 'halli';
  let raf = 0, lastT = 0;

  /* =========================================================
     1) 🔔 할리갈리 — 한 장씩 뒤집는 루시 AI 대결
        · 접시마다 맨 위 카드 '한 장'만 보여요 (아래에 카드 더미 두께 + 남은 장수)
        · 내 카드와 루시 카드가 같은 과일이면서 합이 정확히 5가 되면 승부!
        · 루시 AI는 1.1~2.0초 사이에 종을 쳐요. 그 전에 내가 🔔 딩! 을 눌러야 이겨요.
     ========================================================= */
  const DECK_SIZE = 18;
  const H_COUNTS = [1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 4, 4, 5]; // 1~3 위주, 가끔 4·5
  const P_TRIGGER = 0.36;          // 루시와 맞붙는 재미를 위해 '합이 5'인 짝이 꽤 자주 나와요
  const AI_MIN = 1100, AI_MAX = 2000; // 루시 AI가 종을 치기까지 1.1초 ~ 2.0초

  const H = {
    score: { me: 0, ai: 0 },
    top: { a: null, b: null },     // 지금 앞면이 보이는 맨 위 카드 (딱 한 장씩)
    decks: { a: DECK_SIZE, b: DECK_SIZE },
    turn: 'a',                     // 'a' = 놀러 온 친구(플레이어) 차례, 'b' = 루시가 뒤집을 차례
    busy: false,                   // 루시가 카드를 뒤집는 중
    locked: false,                 // 판 정리 중
    ringable: false,
    aiTimer: 0,
    aiAt: 0,
    uid: 0
  };

  function halliNextCard(side){
    const opp = H.top[side === 'a' ? 'b' : 'a'];
    let fruit, count;
    if(opp && opp.count >= 1 && opp.count <= 4 && Math.random() < P_TRIGGER){
      fruit = opp.fruit;
      count = 5 - opp.count;
    } else {
      fruit = LC.pick(FRUITS).id;
      count = LC.pick(H_COUNTS);
    }
    return { uid: ++H.uid, fruit, count };
  }
  function halliIsFive(){
    const a = H.top.a, b = H.top.b;
    return !!(a && b && a.fruit === b.fruit && (a.count + b.count === 5));
  }
  function halliMsg(text){
    const el = LC.$('halli-msg');
    if(el) el.textContent = text;
  }
  function halliSyncScore(){
    const el = LC.$('halli-score');
    if(el) el.textContent = '🙋 나 ' + H.score.me + ' : ' + H.score.ai + ' 루시 👧';
  }
  function halliSyncDecks(){
    const a = LC.$('halli-count-a'), b = LC.$('halli-count-b');
    if(a) a.textContent = '🎴 ' + H.decks.a + '장';
    if(b) b.textContent = '🎴 ' + H.decks.b + '장';
  }
  function halliSyncTurn(){
    const ma = LC.$('halli-mat-a'), mb = LC.$('halli-mat-b');
    if(ma) ma.classList.toggle('active', H.turn === 'a' && !H.locked);
    if(mb) mb.classList.toggle('active', H.turn === 'b' && !H.locked);
    const deck = LC.$('halli-deck');
    if(deck) deck.classList.toggle('lucy-turn', H.turn === 'b' && !H.locked);
  }
  function halliRenderTop(side){
    const box = LC.$('halli-top-' + side);
    if(!box) return;
    const card = H.top[side];
    box.innerHTML = '';
    if(!card) return;
    const f = FRUIT_BY_ID[card.fruit];
    const el = document.createElement('div');
    el.className = 'hcard-top';
    el.dataset.n = String(card.count);
    el.dataset.fruit = card.fruit;
    el.innerHTML = Array.from({ length: card.count }, () => '<img src="' + f.img + '" alt="">').join('');
    box.appendChild(el);
  }
  function halliConfetti(){
    const box = LC.$('halli-confetti');
    if(!box) return;
    const emo = ['🎉','✨','🌟','💛','🍋','🍇','🍓','🍑','🔔'];
    for(let i = 0; i < 26; i++){
      const s = document.createElement('span');
      s.className = 'hconf';
      s.textContent = LC.pick(emo);
      const ang = LC.rand(-Math.PI, 0);
      const dist = LC.rand(70, 200);
      s.style.left = LC.rand(30, 70) + '%';
      s.style.top = LC.rand(30, 55) + '%';
      s.style.setProperty('--dx', (Math.cos(ang) * dist).toFixed(0) + 'px');
      s.style.setProperty('--dy', (Math.sin(ang) * dist - 30).toFixed(0) + 'px');
      s.style.setProperty('--rot', Math.round(LC.rand(-200, 200)) + 'deg');
      s.style.animationDelay = (Math.random() * 0.1).toFixed(2) + 's';
      box.appendChild(s);
      setTimeout(() => s.remove(), 1300);
    }
  }
  function halliDeal(side){
    const card = halliNextCard(side);
    H.top[side] = card;
    H.decks[side] -= 1;
    if(H.decks[side] <= 0){
      H.decks[side] = DECK_SIZE;
      LC.toast(side === 'a' ? '🎴 내 카드를 새로 섞었어요!' : '🎴 루시 카드를 새로 섞었어요!', 1100);
    }
    halliRenderTop(side);
    halliSyncDecks();
    try{ LC.sfx.cardFlip(); }catch(e){}
    if(halliIsFive()){
      H.ringable = true;
      const bell = LC.$('halli-bell');
      if(bell) bell.classList.add('ringable');
      halliMsg('…지금?! 종을 쳐! 🔔');
      // 루시 AI 반응 시간: 매번 1.1초 ~ 2.0초 사이로 랜덤
      const delay = AI_MIN + Math.random() * (AI_MAX - AI_MIN);
      H.aiAt = performance.now() + delay;
      clearTimeout(H.aiTimer);
      H.aiTimer = setTimeout(halliAiRing, delay);
    } else {
      halliMsg('같은 과일이 딱 5개면 종을 쳐!');
    }
  }
  function halliFlip(){
    if(H.locked || H.busy || H.ringable) return;
    if(H.turn !== 'a') return;
    halliDeal('a');
    if(H.ringable) return;           // 5가 됐으면 이제 종을 칠 차례!
    H.turn = 'b';
    H.busy = true;
    halliSyncTurn();
    halliMsg('👧 루시가 카드를 뒤집어요…');
    clearTimeout(H.autoTimer);
    H.autoTimer = setTimeout(() => {
      if(H.locked || H.ringable) return;
      H.busy = false;
      halliDeal('b');
      if(H.ringable) return;
      H.turn = 'a';
      halliSyncTurn();
      halliMsg('같은 과일이 딱 5개면 종을 쳐!');
    }, 620);
  }
  function halliAiRing(){
    if(!H.ringable || H.locked) return;
    H.ringable = false;
    H.locked = true;
    H.busy = false;
    clearTimeout(H.aiTimer); H.aiTimer = 0;
    const bell = LC.$('halli-bell');
    if(bell){
      bell.classList.remove('ringable');
      bell.classList.remove('ring'); void bell.offsetWidth; bell.classList.add('ring');
    }
    H.score.ai += 1;
    halliSyncScore();
    halliMsg('앗, 루시가 먼저 쳤어요! 👧🔔');
    try{
      LC.sfx.bellDing();
      LC.host.say('parlor', '앗~ 내가 먼저 쳤다! 🔔', { ms: 1900 });
    }catch(e){}
    const stage = LC.$('halli-stage');
    if(stage){ stage.classList.remove('ai-win'); void stage.offsetWidth; stage.classList.add('ai-win'); }
    setTimeout(halliNewRound, 1150);
  }
  function halliRing(){
    if(H.locked) return;
    const bell = LC.$('halli-bell');
    if(H.ringable){
      clearTimeout(H.aiTimer); H.aiTimer = 0;
      H.ringable = false;
      H.locked = true;
      H.busy = false;
      H.score.me += 1;
      halliSyncScore();
      halliMsg('딩—! 내가 먼저 쳤어! 🎉');
      if(bell){
        bell.classList.remove('ringable');
        bell.classList.remove('ring'); void bell.offsetWidth; bell.classList.add('ring');
      }
      halliConfetti();
      try{
        LC.sfx.bellDing();
        LC.host.cheer('parlor', '딩—! 정확해! 🔔');
      }catch(e){}
      setTimeout(halliNewRound, 1050);
    } else if(H.busy || H.turn === 'b'){
      halliMsg('잠깐! 루시가 카드를 뒤집는 중이야…');
    } else {
      halliMsg('앗, 5개가 아니에요! 😅');
      const stage = LC.$('halli-stage');
      if(stage){ stage.classList.remove('shake'); void stage.offsetWidth; stage.classList.add('shake'); }
      if(bell){ bell.classList.remove('ring'); void bell.offsetWidth; bell.classList.add('ring'); }
      try{ LC.sfx.bellWrong(); }catch(e){}
    }
  }
  function halliNewRound(){
    clearTimeout(H.aiTimer); H.aiTimer = 0;
    clearTimeout(H.autoTimer); H.autoTimer = 0;
    H.top.a = null; H.top.b = null;
    halliRenderTop('a'); halliRenderTop('b');
    H.ringable = false;
    H.locked = false;
    H.busy = false;
    H.turn = 'a';
    const bell = LC.$('halli-bell');
    if(bell) bell.classList.remove('ringable');
    const stage = LC.$('halli-stage');
    if(stage) stage.classList.remove('ai-win');
    halliSyncTurn();
    halliMsg('같은 과일이 딱 5개면 종을 쳐!');
  }
  function halliReset(){
    clearTimeout(H.aiTimer); H.aiTimer = 0;
    clearTimeout(H.autoTimer); H.autoTimer = 0;
    H.score.me = 0; H.score.ai = 0;
    H.decks.a = DECK_SIZE; H.decks.b = DECK_SIZE;
    halliNewRound();
    halliSyncScore();
    halliSyncDecks();
    try{ LC.sfx.popSoft(); }catch(e){}
  }
  function initHalli(){
    const deck = LC.$('halli-deck'), bell = LC.$('halli-bell'), reset = LC.$('halli-reset');
    LC.tap(deck, halliFlip);
    LC.tap(bell, halliRing);
    LC.tap(reset, halliReset);
    halliReset();
  }

  /* =========================================================
     2) 🪵 젠가
     ========================================================= */
  const JW = 900, JH = 760;
  const J = {
    layers: [],            // 층별 [1,1,1] 존재 여부 (0=뽑힘)
    pulled: 0,
    fly: null,             // 뽑아 옮기는 블록
    pieces: [],            // 와르르 조각들
    wobble: 0, wobblePh: 0,
    tumbling: false, tumbleAt: 0,
    tableImg: null, woodImg: null,
    msgTimer: null
  };
  let jCtx, jCanvas;

  function jLayout(){
    const n = Math.max(1, J.layers.length);
    const baseY = 690, bwRaw = 208, bhRaw = 40, gapRaw = 10, layerHRaw = 46;
    const maxH = baseY - 110;
    const s = Math.min(1, maxH / (n * layerHRaw));
    const bw = bwRaw * s, bh = bhRaw * s, gap = gapRaw * s, layerH = layerHRaw * s;
    const step = bw + gap;
    const cx = JW / 2;
    return { n, baseY, s, bw, bh, gap, layerH, step, cx };
  }
  function jBlockRect(l, i, lay){
    const half = lay.step * 0.5;
    const shift = (l % 2 === 0) ? -half * 0.5 : half * 0.5;
    const cxl = lay.cx + shift + (i - 1) * lay.step;
    const yc = lay.baseY - (l + 0.5) * lay.layerH;
    return { x: cxl - lay.bw / 2, y: yc - lay.bh / 2, w: lay.bw, h: lay.bh, cx: cxl, cy: yc };
  }
  function jBuildTower(){
    J.layers = [];
    for(let l = 0; l < 12; l++) J.layers.push([1, 1, 1]);
    J.pulled = 0;
    J.fly = null;
    J.pieces = [];
    J.wobble = 0;
    J.tumbling = false;
    jMsg('비켜 난 블록을 톡 눌러 뽑아 보세요!');
    jHeight();
  }
  function jHeight(){
    const el = LC.$('jenga-h');
    if(el) el.textContent = '🧱 ' + J.layers.filter(l => l.some(v => v)).length + '층';
  }
  function jMsg(text, ms){
    const el = LC.$('jenga-msg');
    if(!el) return;
    el.textContent = text;
    clearTimeout(J.msgTimer);
    if(ms){ J.msgTimer = setTimeout(() => { el.textContent = '비켜 난 블록을 톡 눌러 뽑아 보세요!'; }, ms); }
  }
  function jPick(x, y){
    if(J.fly || J.tumbling) return;
    const lay = jLayout();
    const top = J.layers.length - 1;
    // 위층부터 검사
    for(let l = top; l >= 0; l--){
      for(let i = 0; i < 3; i++){
        if(!J.layers[l][i]) continue;
        const r = jBlockRect(l, i, lay);
        if(x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h){
          if(l === top){ jMsg('맨 위 블록은 못 빼요! 다른 블록을 골라 줘 😊', 1900); try{ LC.sfx.tick(); }catch(e){} return; }
          jPull(l, i, r, lay);
          return;
        }
      }
    }
  }
  function jPull(l, i, r, lay){
    // 1) 뽑기
    J.layers[l][i] = 0;
    // 2) 맨 위에 쌓을 자리 정하기 (층이 꽉 차면 새 층)
    let topL = J.layers.length - 1;
    if(J.layers[topL].every(v => v)){ J.layers.push([0, 0, 0]); topL = J.layers.length - 1; }
    const ti = J.layers[topL].findIndex(v => !v);
    J.layers[topL][ti] = 1;
    const lay2 = jLayout();
    const target = jBlockRect(topL, ti, lay2);
    J.fly = {
      sx: r.cx, sy: r.cy, sw: r.w, sh: r.h, sx0: r.x, sy0: r.y,
      tx: target.cx, ty: target.cy, tw: target.w, th: target.h,
      l, i, fromLayer: l, t0: performance.now(), dur: 430, droop: 120
    };
    jMsg('조심조심… 🪵', 1400);
    jHeight();
    try{ LC.sfx.woodPull(); }catch(e){}
  }
  function jLand(){
    const f = J.fly; if(!f) return;
    J.fly = null;
    J.pulled++;
    J.wobble = 0.014 + Math.min(0.02, J.pulled * 0.0012);
    J.wobblePh = Math.random() * 6.28;
    try{ LC.sfx.woodPlace(); }catch(e){}
    // 위태로움 계산
    const emptyLayer = J.layers[f.fromLayer] && J.layers[f.fromLayer].every(v => !v);
    let missing = 0;
    for(let l = 0; l < J.layers.length - 1; l++) missing += J.layers[l].filter(v => !v).length;
    let risk = 0.022 + J.pulled * 0.007 + missing * 0.013;
    if(f.fromLayer === 0) risk += 0.10;
    else if(f.fromLayer === 1) risk += 0.045;
    if(emptyLayer) risk = 1;
    if(Math.random() < risk){ jTumble(); return; }
    jHeight();
    const lines = ['잘 뽑았다! 🪵', '아슬아슬~ 😮', '탑이 점점 높아져! 🧱', '조심조심… 🪵', '으아, 위태로워! 😆'];
    const maxL = J.layers.length;
    if(maxL >= 15) jMsg('우와, ' + maxL + '층! 하늘까지 닿겠어 🧱', 1900);
    else jMsg(LC.pick(lines), 1400);
    if(J.pulled > 0 && J.pulled % 4 === 0) { try{ LC.host.cheer('parlor'); }catch(e){} }
  }
  function jTumble(){
    const lay = jLayout();
    J.layers.forEach((layer, l) => {
      layer.forEach((v, i) => {
        if(!v) return;
        const r = jBlockRect(l, i, lay);
        J.pieces.push({
          x: r.cx, y: r.cy, w: r.w, h: r.h,
          vx: LC.rand(-160, 160), vy: LC.rand(-320, -40),
          rot: LC.rand(-.1, .1), vr: LC.rand(-4.2, 4.2),
          seed: (l * 3 + i) * 7.3, delay: LC.rand(0, 0.22)
        });
      });
    });
    const cx = lay.cx, cy = lay.baseY - lay.n * lay.layerH * 0.5;
    J.layers = [];
    J.tumbling = true;
    J.tumbleAt = performance.now();
    J.fly = null;
    jMsg('와르르~! 탑이 무너졌어! 🔄 다시 쌓기', 4000);
    jHeight();
    try{ LC.sfx.woodTumble(); LC.host.say('parlor', '와르르~! 괜찮아, 다시 쌓으면 돼 🪵', { ms: 2400 }); }catch(e){}
    const fx = LC.$('jenga-fx');
    if(fx){
      const r = fx.getBoundingClientRect();
      LC.sparks(fx, r.width * 0.5, r.height * 0.55, 12, ['💥','🪵','😵','💫']);
    }
  }
  function jEnsureImages(){
    if(!J.tableImg){
      LC.loadImg('assets/table-wood.webp').then(im => { J.tableImg = im; }).catch(() => {});
    }
  }
  function jDrawRounded(c, x, y, w, h, r){
    r = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }
  function jDrawBlock(c, x, y, w, h, seed, alpha){
    if(w <= 0 || h <= 0) return;
    const rad = Math.min(7, h * 0.24);
    c.save();
    if(alpha != null) c.globalAlpha = alpha;
    jDrawRounded(c, x, y, w, h, rad);
    c.clip();
    // 나무결 (수채화 탁자 텍스처에서 결을 가져와 블록마다 살짝 다르게)
    if(J.tableImg){
      const sx = (seed * 137) % 640, sy = (seed * 71) % 420;
      c.drawImage(J.tableImg, sx, sy, 230, 100, x, y, w, h);
    }
    // 은은한 밝고 따뜻한 결
    const g = c.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, 'rgba(255,232,190,.42)');
    g.addColorStop(0.35, 'rgba(255,220,170,.10)');
    g.addColorStop(0.8, 'rgba(120,70,25,.12)');
    g.addColorStop(1, 'rgba(70,38,10,.34)');
    c.fillStyle = g; c.fillRect(x, y, w, h);
    // 나뭇결 가는 선
    c.strokeStyle = 'rgba(110,66,28,.20)';
    c.lineWidth = Math.max(0.8, h * 0.035);
    c.beginPath();
    const gy = y + h * (0.34 + (seed % 0.22));
    c.moveTo(x + w * 0.08, gy);
    c.bezierCurveTo(x + w * 0.35, gy + h * 0.06, x + w * 0.65, gy - h * 0.06, x + w * 0.94, gy + h * 0.02);
    c.stroke();
    c.restore();
    // 테두리
    c.save();
    if(alpha != null) c.globalAlpha = alpha;
    jDrawRounded(c, x, y, w, h, rad);
    c.strokeStyle = 'rgba(92,54,20,.55)';
    c.lineWidth = Math.max(1, h * 0.06);
    c.stroke();
    // 윗면 하이라이트
    c.strokeStyle = 'rgba(255,244,214,.55)';
    c.lineWidth = Math.max(0.8, h * 0.045);
    c.beginPath();
    c.moveTo(x + rad, y + h * 0.16);
    c.lineTo(x + w - rad, y + h * 0.16);
    c.stroke();
    c.restore();
  }
  function jDraw(now){
    if(!jCtx) return;
    const c = jCtx;
    const dt = Math.min(0.05, Math.max(0.001, (now - lastT) / 1000));
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, JW, JH);
    // 탁자
    if(J.tableImg){
      c.drawImage(J.tableImg, 71, 0, 758, 640, 0, 0, JW, JH);
    } else {
      const g = c.createLinearGradient(0, 0, 0, JH);
      g.addColorStop(0, '#6b4a2e'); g.addColorStop(1, '#3c2717');
      c.fillStyle = g; c.fillRect(0, 0, JW, JH);
    }
    // 따뜻한 비네트
    const vg = c.createRadialGradient(JW / 2, JH * 0.52, 100, JW / 2, JH * 0.5, 620);
    vg.addColorStop(0, 'rgba(255,224,170,.10)');
    vg.addColorStop(0.72, 'rgba(40,22,10,.06)');
    vg.addColorStop(1, 'rgba(22,12,6,.44)');
    c.fillStyle = vg; c.fillRect(0, 0, JW, JH);

    if(J.layers.length){
      const lay = jLayout();
      // 탑 그림자
      c.save();
      const sh = c.createRadialGradient(lay.cx, lay.baseY + 4, 10, lay.cx, lay.baseY + 4, 260);
      sh.addColorStop(0, 'rgba(20,10,4,.42)'); sh.addColorStop(1, 'rgba(20,10,4,0)');
      c.fillStyle = sh;
      c.beginPath(); c.ellipse(lay.cx, lay.baseY + 2, 250, 34, 0, 0, Math.PI * 2); c.fill();
      c.restore();

      // 흔들흔들
      let ang = 0;
      if(J.wobble > 0.0005){
        J.wobble *= Math.pow(0.12, dt);
        ang = Math.sin(now * 0.022) * J.wobble;
      } else J.wobble = 0;
      c.save();
      c.translate(lay.cx, lay.baseY);
      c.rotate(ang);
      c.translate(-lay.cx, -lay.baseY);

      for(let l = 0; l < J.layers.length; l++){
        for(let i = 0; i < 3; i++){
          if(!J.layers[l][i]) continue;
          if(J.fly && l === J.fly.l && i === J.fly.i) continue;
          const r = jBlockRect(l, i, lay);
          const jw = Math.sin((l * 7 + i * 13) * 1.7) * 1.2;
          const rot = Math.sin((l * 3 + i * 11) * 2.1) * 0.008;
          c.save();
          c.translate(r.cx + jw, r.cy);
          c.rotate(rot);
          jDrawBlock(c, -r.w / 2, -r.h / 2, r.w, r.h, (l * 3 + i) * 3.1 + 1);
          c.restore();
        }
      }
      c.restore();
    }

    // 날아가는 중인 블록
    if(J.fly){
      const f = J.fly;
      const t = Math.min(1, (now - f.t0) / f.dur);
      const e = 1 - Math.pow(1 - t, 3);
      const x = f.sx + (f.tx - f.sx) * e;
      // 포물선: 위로 최고점에 부드럽게
      const arc = Math.sin(e * Math.PI) * 60;
      const y = f.sy + (f.ty - f.sy) * e + arc - (1 - e) * 0;
      const w = f.sw + (f.tw - f.sw) * e;
      const h = f.sh + (f.th - f.sh) * e;
      c.save();
      const rot = e * Math.PI * 0.25;
      c.translate(x, y); c.rotate(rot);
      jDrawBlock(c, -w / 2, -h / 2, w, h, 42.7);
      c.restore();
      if(t >= 1){ jLand(); }
    }

    // 와르르 조각들
    if(J.pieces.length){
      const pdt = 1 / 60;
      for(let i = J.pieces.length - 1; i >= 0; i--){
        const p = J.pieces[i];
        if(p.delay > 0){ p.delay -= pdt; continue; }
        p.vy += 1300 * pdt;
        p.x += p.vx * pdt; p.y += p.vy * pdt; p.rot += p.vr * pdt;
        if(p.y > JH + 120){ J.pieces.splice(i, 1); continue; }
        c.save();
        c.translate(p.x, p.y); c.rotate(p.rot);
        jDrawBlock(c, -p.w / 2, -p.h / 2, p.w, p.h, p.seed);
        c.restore();
      }
      if(J.tumbling && J.pieces.length === 0) J.tumbling = false;
    }
  }
  function initJenga(){
    jCanvas = LC.$('jenga-canvas');
    if(!jCanvas) return;
    jCtx = jCanvas.getContext('2d');
    jEnsureImages();
    jBuildTower();
    jCanvas.addEventListener('pointerdown', function(e){
      if(tab !== 'board' || game !== 'jenga') return;
      e.preventDefault();
      const r = jCanvas.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width * JW;
      const y = (e.clientY - r.top) / r.height * JH;
      jPick(x, y);
    });
    LC.tap(LC.$('jenga-reset'), () => {
      jBuildTower();
      jMsg('새 탑을 쌓았어! 천천히 뽑아 봐 🪵', 1900);
      try{ LC.sfx.woodPlace(); LC.sfx.popSoft(); }catch(e){}
    });
  }

  /* =========================================================
     3) 🃏 짝맞추기 (꼬모 호수 수채화 카드 8쌍)
     ========================================================= */
  const MEM_CARDS = [
    { id: 'pizza', name: '피자', img: 'assets/mc-pizza.webp' },
    { id: 'gelato', name: '젤라또', img: 'assets/mc-gelato.webp' },
    { id: 'pear', name: '배', img: 'assets/mc-pear.webp' },
    { id: 'lemon', name: '레몬', img: 'assets/fruit-lemon.webp' },
    { id: 'lighthouse', name: '등대', img: 'assets/mc-lighthouse.webp' },
    { id: 'umbrella', name: '우산', img: 'assets/mc-umbrella.webp' },
    { id: 'villa', name: '별장', img: 'assets/mc-villa.webp' },
    { id: 'moon', name: '달빛', img: 'assets/mc-moon.webp' }
  ];
  const M = { open: [], matched: {}, moves: 0, lock: false, deck: [] };

  function memShuffle(a){
    for(let i = a.length - 1; i > 0; i--){ const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  function memStat(){
    const el = LC.$('mem-stat');
    if(el) el.textContent = '🔄 ' + M.moves + '번';
  }
  function memMsg(t){ const el = LC.$('mem-msg'); if(el) el.textContent = t; }
  function memRender(){
    const grid = LC.$('mem-grid');
    if(!grid) return;
    grid.innerHTML = '';
    M.deck.forEach((card, idx) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'mcard';
      b.dataset.idx = String(idx);
      b.setAttribute('aria-label', '카드 ' + (idx + 1));
      b.innerHTML =
        '<span class="mcard-in">' +
          '<span class="mface mback"><img src="assets/card-back.webp" alt="" draggable="false"></span>' +
          '<span class="mface mfront"><img src="' + card.img + '" alt="" draggable="false"><em>' + card.name + '</em></span>' +
        '</span>';
      LC.tap(b, () => memClick(idx, b));
      grid.appendChild(b);
    });
  }
  function memClick(idx, el){
    if(M.lock) return;
    if(M.matched[idx] || M.open.indexOf(idx) >= 0) return;
    if(M.open.length >= 2) return;
    el.classList.add('open');
    try{ LC.sfx.cardFlip(); }catch(e){}
    M.open.push(idx);
    if(M.open.length === 2){
      M.moves++;
      memStat();
      const a = M.deck[M.open[0]], b = M.deck[M.open[1]];
      if(a.id === b.id){
        M.matched[M.open[0]] = true; M.matched[M.open[1]] = true;
        M.open.forEach(i => {
          const el2 = document.querySelector('.mcard[data-idx="' + i + '"]');
          if(el2) el2.classList.add('matched');
        });
        const pa = M.open.slice();
        M.open = [];
        try{ LC.sfx.matchOk(); }catch(e){}
        memMsg('짝! ' + a.name + ' 두 장이 만났어요 ✨');
        const fx = LC.$('mem-fx');
        const e0 = document.querySelector('.mcard[data-idx="' + pa[1] + '"]');
        if(fx && e0){
          const fr = fx.getBoundingClientRect(), er = e0.getBoundingClientRect();
          LC.sparks(fx, er.left - fr.left + er.width / 2, er.top - fr.top + er.height / 2, 8, ['✨','💛','⭐']);
        }
        if(Object.keys(M.matched).length === 16){
          memMsg('다 맞췄어! 정말 잘한다! 🎉');
          try{ LC.sfx.ding(); LC.host.cheer('parlor', '다 맞췄어! 정말 잘한다 👏'); }catch(e){}
        }
      } else {
        M.lock = true;
        memMsg('앗, 다른 그림이야! 다시 기억해 봐 😊');
        try{ LC.sfx.matchNo(); }catch(e){}
        const pa = M.open.slice();
        setTimeout(() => {
          pa.forEach(i => {
            const el2 = document.querySelector('.mcard[data-idx="' + i + '"]');
            if(el2) el2.classList.remove('open');
          });
          M.open = [];
          M.lock = false;
          if(Object.keys(M.matched).length < 16) memMsg('같은 그림 두 장을 맞춰 봐!');
        }, 760);
      }
    }
  }
  function memReset(){
    const base = MEM_CARDS.concat(MEM_CARDS);
    M.deck = memShuffle(base);
    M.open = []; M.matched = {}; M.moves = 0; M.lock = false;
    memStat();
    memMsg('같은 그림 두 장을 맞춰 봐!');
    memRender();
  }
  function initMemory(){
    LC.tap(LC.$('mem-reset'), () => {
      memReset();
      try{ LC.sfx.popSoft(); }catch(e){}
    });
    memReset();
  }

  /* =========================================================
     🎹 피아노 (도~도 따뜻한 펠트 피아노 + 비 오는 밤 연주곡)
     ========================================================= */
  const KEYS = [
    { midi: 60, name: '도' }, { midi: 62, name: '레' }, { midi: 64, name: '미' }, { midi: 65, name: '파' },
    { midi: 67, name: '솔' }, { midi: 69, name: '라' }, { midi: 71, name: '시' }, { midi: 72, name: '도' }
  ];
  const AUTO = {
    on: false, timers: [], token: 0,
    spb: 60 / 88,
    // 3/4 박자 잔잔한 오리지널 연주곡 (8마디 = 24박)
    melody: [
      [0, 76, 1], [1, 72, 1], [2, 74, 1],
      [3, 71, 1.5], [4.5, 67, 1.5],
      [6, 69, 1], [7, 65, 1], [8, 67, 1],
      [9, 64, 2], [11, 60, 1],
      [12, 76, 1], [13, 79, 1.5], [14.5, 76, 0.5],
      [15, 74, 1], [16, 71, 1.5], [17.5, 72, 0.5],
      [18, 74, 1], [19, 67, 1], [20, 71, 1],
      [21, 72, 2.6]
    ],
    bass: [
      [0, 48, 55], [3, 43, 50], [6, 45, 52], [9, 41, 48],
      [12, 48, 55], [15, 43, 50], [18, 41, 48], [20, 43, 50], [21, 48, 55]
    ]
  };
  let pianoKeysBox, pianoNoteTimer = null;

  function pianoHz(m){ return 440 * Math.pow(2, (m - 69) / 12); }
  function pianoTone(midi, vol, dur){
    try{
      const snd = LC.sound; const c = snd.ensure(); if(!c) return;
      if(snd._feltPiano) snd._feltPiano(pianoHz(midi), c.currentTime + 0.005, dur || 1.5, vol || 0.13, snd.master, true);
    }catch(e){}
  }
  function pianoShowNote(name){
    const el = LC.$('piano-note');
    if(!el) return;
    el.textContent = name + ' ♪';
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
    clearTimeout(pianoNoteTimer);
    pianoNoteTimer = setTimeout(() => el.classList.remove('show'), 900);
  }
  function pianoSpark(midi){
    const fx = LC.$('piano-fx');
    if(!fx) return;
    const keyEl = document.querySelector('.pkey[data-midi="' + midi + '"]');
    const r = fx.getBoundingClientRect();
    let x = r.width * 0.5, y = r.height * 0.8;
    if(keyEl){
      const kr = keyEl.getBoundingClientRect();
      x = kr.left - r.left + kr.width / 2;
      y = r.height - 12;
    }
    const s = document.createElement('span');
    s.className = 'note-spark';
    s.textContent = LC.pick(['♪','♫','♩','✨']);
    s.style.left = x + 'px';
    s.style.top = y + 'px';
    fx.appendChild(s);
    setTimeout(() => s.remove(), 1100);
  }
  function pianoPress(midi, name, fromAuto){
    const el = document.querySelector('.pkey[data-midi="' + midi + '"]');
    if(el){
      el.classList.remove('down');
      void el.offsetWidth;
      el.classList.add('down');
      setTimeout(() => el.classList.remove('down'), 180);
    }
    pianoTone(midi, 0.16, 1.6);
    pianoShowNote(name || '');
    pianoSpark(midi);
  }
  function pianoKeyEl(k, idx){
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'pkey' + (idx === 0 ? ' first' : '') + (idx === KEYS.length - 1 ? ' last' : '');
    b.dataset.midi = String(k.midi);
    b.setAttribute('aria-label', '피아노 ' + k.name + ' 건반');
    b.innerHTML = '<span class="pk-name">' + k.name + '</span>';
    LC.tap(b, () => {
      try{ LC.sfx.piano(k.midi); }catch(e){}
      pianoShowNote(k.name);
      pianoSpark(k.midi);
      b.classList.remove('down'); void b.offsetWidth; b.classList.add('down');
      setTimeout(() => b.classList.remove('down'), 180);
    });
    return b;
  }
  function stopAuto(){
    AUTO.on = false;
    AUTO.token++;
    AUTO.timers.forEach(t => clearTimeout(t));
    AUTO.timers = [];
    const btn = LC.$('piano-auto');
    if(btn){ btn.classList.remove('on'); btn.setAttribute('aria-pressed', 'false'); btn.textContent = '🎹 비 오는 밤 연주곡'; }
  }
  function scheduleAuto(token){
    if(!AUTO.on || token !== AUTO.token) return;
    const spbMs = AUTO.spb * 1000;
    AUTO.melody.forEach(([b, m, d]) => {
      const t = setTimeout(() => {
        if(!AUTO.on || token !== AUTO.token) return;
        const k = KEYS.find(kk => kk.midi === m);
        pianoPress(m, k ? k.name : '', true);
      }, b * spbMs + 60);
      AUTO.timers.push(t);
    });
    AUTO.bass.forEach(([b, m1, m2]) => {
      const t = setTimeout(() => {
        if(!AUTO.on || token !== AUTO.token) return;
        pianoTone(m1, 0.08, 2.2);
        pianoTone(m2, 0.06, 2.2);
      }, b * spbMs + 60);
      AUTO.timers.push(t);
    });
    const loopMs = 24 * spbMs;
    const tLoop = setTimeout(() => { scheduleAuto(token); }, loopMs - 80);
    AUTO.timers.push(tLoop);
  }
  function startAuto(){
    AUTO.on = true;
    AUTO.token++;
    const token = AUTO.token;
    const btn = LC.$('piano-auto');
    if(btn){ btn.classList.add('on'); btn.setAttribute('aria-pressed', 'true'); btn.textContent = '⏹️ 연주 멈추기'; }
    scheduleAuto(token);
  }
  function initPiano(){
    pianoKeysBox = LC.$('piano-keys');
    if(!pianoKeysBox) return;
    pianoKeysBox.innerHTML = '';
    KEYS.forEach((k, i) => pianoKeysBox.appendChild(pianoKeyEl(k, i)));
    LC.tap(LC.$('piano-auto'), () => {
      if(AUTO.on){ stopAuto(); try{ LC.sfx.tick(); }catch(e){} }
      else { startAuto(); try{ LC.sfx.popSoft(); }catch(e){} }
    });
  }

  /* =========================================================
     📚 책장 & 동화 모달
     ========================================================= */
  let storyModal = null;
  function openStory(id){
    const s = STORIES[id];
    if(!s || !storyModal) return;
    LC.$('story-cover').src = s.cover;
    LC.$('story-kicker').textContent = s.kicker;
    LC.$('story-title').textContent = s.title;
    LC.$('story-text').innerHTML = s.text;
    storyModal.hidden = false;
    requestAnimationFrame(() => storyModal.classList.add('show'));
    try{ LC.sfx.pageTurn(); }catch(e){}
  }
  function closeStory(){
    if(!storyModal || storyModal.hidden) return;
    storyModal.classList.remove('show');
    setTimeout(() => { storyModal.hidden = true; }, 220);
    try{ LC.sfx.popSoft(); LC.host.cheer('parlor', '동화가 참 따뜻하지? 📖'); }catch(e){}
  }
  function initBooks(){
    storyModal = LC.$('story-modal');
    if(!storyModal) return;
    document.querySelectorAll('.book-btn').forEach(b => LC.tap(b, () => {
      const id = b.getAttribute('data-book');
      b.classList.remove('glow'); void b.offsetWidth; b.classList.add('glow');
      openStory(id);
    }));
    LC.tap(LC.$('story-close'), closeStory);
    storyModal.addEventListener('pointerdown', (e) => { if(e.target === storyModal) closeStory(); });
  }

  /* =========================================================
     탭 · 게임 전환 & 루프
     ========================================================= */
  function setTab(t){
    tab = t;
    document.querySelectorAll('.parlor-tabs .tab').forEach(b => b.classList.toggle('on', b.getAttribute('data-parlor-tab') === t));
    LC.$('parlor-board').hidden = t !== 'board';
    LC.$('parlor-piano').hidden = t !== 'piano';
    LC.$('parlor-books').hidden = t !== 'books';
    if(t !== 'piano') stopAuto();
    if(t === 'board') jEnsureImages();
    try{ LC.sfx.tick(); }catch(e){}
  }
  function setGame(g){
    game = g;
    document.querySelectorAll('#game-pills .gpill').forEach(b => b.classList.toggle('on', b.getAttribute('data-game') === g));
    LC.$('game-halli').hidden = g !== 'halli';
    LC.$('game-jenga').hidden = g !== 'jenga';
    LC.$('game-memory').hidden = g !== 'memory';
    if(g === 'jenga') jEnsureImages();
    try{ LC.sfx.tick(); }catch(e){}
  }

  function loop(now){
    if(!active) return;
    if(tab === 'board' && game === 'jenga') jDraw(now);
    else if(tab === 'board' && game === 'halli') { /* CSS 애니메이션 */ }
    lastT = now;
    raf = requestAnimationFrame(loop);
  }

  function init(){
    document.querySelectorAll('.parlor-tabs .tab').forEach(b => LC.tap(b, () => setTab(b.getAttribute('data-parlor-tab'))));
    document.querySelectorAll('#game-pills .gpill').forEach(b => LC.tap(b, () => setGame(b.getAttribute('data-game'))));
    initHalli();
    initJenga();
    initMemory();
    initPiano();
    initBooks();
    setTab('board');
    setGame('halli');
  }

  LC.rooms.parlor = {
    enter(){
      active = true;
      lastT = performance.now();
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(loop);
    },
    leave(){
      active = false;
      cancelAnimationFrame(raf);
      stopAuto();
    },
    state: { H, J, M, AUTO, get tab(){ return tab; }, get game(){ return game; } },
    debug: { halliFlip, halliRing, halliReset, halliNewRound, halliDeal, halliAiRing, halliIsFive, halliRenderTop, halliSyncDecks, H, jPull, jTumble, jBuildTower, jPick, memReset, setTab, setGame, openStory, startAuto, stopAuto, KEYS }
  };

  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
