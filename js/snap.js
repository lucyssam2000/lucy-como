/* =========================================================
   📸 꼬모 별장 스냅사진관 — snap.js  (v2.0)
   ✅ 카메라 미리보기는 가볍게 60fps! (실시간 AI 누끼 없음 → 버튼 먹통 0)
   ✅ AI 누끼는 '찰칵' 찍은 정지 사진 / 올린 사진에만 딱 한 번
      (1순위 @mediapipe/tasks-vision · 2순위 @imgly/background-removal
       — 타임아웃·취소·아치 창 폴백으로 절대 멈추지 않아요)
   ✅ “배경 정리 중…” 알약은 사진 위에만 — 다시 찍기·버튼은 100% 살아 있어요
   ✅ “COMO 2027” 스탬프 · 사진/얼굴 위 워터마크 0건
   ========================================================= */
(function(){
  'use strict';
  const LC = window.LC;
  const W = 900, H = 1125;
  const STORE_KEY = 'lucyComo.snapShot.v1';

  const BGS = {
    lake:    { src: 'assets/bg-lake-window.webp', name: '통유리 호수 야경', pos: 0.50 },
    lace:    { src: 'assets/bg-lace-curtain.webp', name: '벨라지오 레이스 커튼', pos: 0.50 },
    bunk:    { src: 'assets/bg-bunk-window.webp', name: '2층 침대 창가', pos: 0.50 },
    terrace: { src: 'assets/bg-terrace.webp', name: '비 오는 호수 테라스', pos: 0.50 }
  };
  const FILTERS = {
    rainynight: { name: '비 오는 밤', css: 'saturate(1.05) brightness(1.02) contrast(1.03) hue-rotate(-4deg)' },
    dawn:       { name: '새벽 안개', css: 'saturate(.80) brightness(1.13) contrast(.93) sepia(.10) hue-rotate(8deg)' },
    bw:         { name: '흑백', css: 'grayscale(1) contrast(1.08) brightness(1.03)' }
  };

  const S = {
    src: 'avatar-lucy', bg: 'lake', filter: 'rainynight', bokeh: 55, stamp: true,
    shotTaken: false, shooting: false, frozen: false,
    cutout: true, sticker: true, processing: false
  };
  let canvas, ctx, bdCanvas, bdCtx, video, flashEl, countEl, markEl, saveBtn, printBtn, shootBtn;
  let active = false, rafId = 0, dirty = true, bdDirty = true;
  let camStream = null, uploadImg = null, uploadUrl = null;
  let avatarImgs = {};
  let bdImg = null, bdImgKey = '';
  let subjectCanvas = null, sctx = null;   // 찍은 순간에 얼어붙은 인물(배경·필터 제외)
  let photoCanvas = null, pctx = null;     // 필터·스탬프를 입힌 사진 레이어
  let countdownIv = null;
  let stillCanvas = null;                  // 찍은 순간 얼어붙은 원본 사진(4:5) — AI 누끼는 여기에만!
  let cutToken = 0;                        // 다시 찍으면 올라가는 번호 — 늦게 끝난 누끼는 버려요

  function seeded(seed){ let s = seed; return function(){ s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }
  const rnd = seeded(2027);
  const BOKEH = Array.from({ length: 20 }, () => ({
    x: rnd() * W, y: rnd() * H * 0.85, r: 26 + rnd() * 58,
    a: 0.10 + rnd() * 0.16, warm: rnd() > 0.35
  }));

  function drawCover(c, img, dx, dy, dw, dh, focusY){
    const iw = img.videoWidth || img.naturalWidth || img.width;
    const ih = img.videoHeight || img.naturalHeight || img.height;
    if(!iw || !ih) return;
    const s = Math.max(dw / iw, dh / ih);
    const sw = Math.min(iw, dw / s), sh = Math.min(ih, dh / s);
    const sx = (iw - sw) / 2;
    const fy = focusY == null ? 0.5 : focusY;
    const sy = (ih - sh) * fy;
    c.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
  }
  function archPath(c, cx, w, topY, bottomY){
    const r = w / 2;
    c.beginPath();
    c.moveTo(cx - r, bottomY);
    c.lineTo(cx - r, topY + r);
    c.arc(cx, topY + r, r, Math.PI, 0);
    c.lineTo(cx + r, bottomY);
    c.closePath();
  }
  function rr(c, x, y, w, h, r){
    r = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  /* =========================================================
     AI 인물 자동 누끼 — 1순위 @imgly/background-removal (브라우저 안에서만!)
                  2순위 @mediapipe/tasks-vision selfie_segmenter (폴백)
     ========================================================= */
  const IMGLY_URL = 'https://esm.sh/@imgly/background-removal@1.5.8';
  const MP_CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
  const MP_MODEL = 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite';
  const AI = { state: 'idle', engine: '', imgly: null, segmenter: null, promise: null, error: '' };

  function loadAI(){
    if(AI.promise) return AI.promise;
    AI.state = 'loading'; syncAiUI();
    AI.promise = (async () => {
      // 1) @mediapipe/tasks-vision selfie_segmenter (가볍고 빠른 1순위 · 브라우저 안에서만!)
      try{
        const mod = await import(/* @vite-ignore */ MP_CDN + '/vision_bundle.mjs');
        const vision = await mod.FilesetResolver.forVisionTasks(MP_CDN + '/wasm');
        let seg = null, lastErr = null;
        for(const delegate of ['GPU', 'CPU']){
          try{
            seg = await mod.ImageSegmenter.createFromOptions(vision, {
              baseOptions: { modelAssetPath: MP_MODEL, delegate: delegate },
              runningMode: 'IMAGE',
              outputCategoryMask: false,
              outputConfidenceMasks: true
            });
            break;
          }catch(err){ lastErr = err; }
        }
        if(!seg) throw (lastErr || new Error('segmenter create failed'));
        AI.segmenter = seg;
        AI.engine = 'mediapipe';
        AI.state = 'ready';
        syncAiUI();
        try{ onAiStateChanged(); }catch(e){}
        return true;
      }catch(e){
        console.warn('mediapipe cutout unavailable, trying imgly', e);
      }
      // 2) @imgly/background-removal (ONNX · 브라우저 안에서 실행) 폴백
      try{
        const mod = await import(/* @vite-ignore */ IMGLY_URL);
        const fn = mod.removeBackground || (mod.default && mod.default.removeBackground) || mod.default;
        if(typeof fn !== 'function') throw new Error('imgly export missing');
        AI.imgly = fn;
        AI.engine = 'imgly';
        AI.state = 'ready';
        syncAiUI();
        try{ onAiStateChanged(); }catch(e){}
        return true;
      }catch(e){
        console.warn('AI cutout unavailable', e);
        AI.state = 'failed';
        AI.engine = '';
        AI.error = String((e && e.message) || e);
        syncAiUI();
        try{ onAiStateChanged(); }catch(err){}
        throw e;
      }
    })();
    return AI.promise;
  }
  function resetAI(){
    AI.promise = null; AI.state = 'idle'; AI.error = '';
  }
  function ensureAI(){
    if(!S.cutout) return;
    if(AI.state === 'idle') loadAI().catch(() => {});
  }

  /* 작업용 캔버스 (누끼 계산은 작은 해상도로 빠르게) */
  let workCanvas = null, workCtx = null;
  function ensureWork(w, h){
    if(!workCanvas) workCanvas = document.createElement('canvas');
    if(workCanvas.width !== w || workCanvas.height !== h){ workCanvas.width = w; workCanvas.height = h; }
    workCtx = workCanvas.getContext('2d', { willReadFrequently: true });
    return workCtx;
  }

  let cutData = null;         // { canvas, width, height }
  let stickerCanvas = null, stCtx = null, silCanvas = null, silCtx = null;
  let stickerValid = false;
  let segBusy = false, lastSegAt = 0, cutNoticeShown = false;

  function ensureSnapLayers(){
    if(!stickerCanvas){
      stickerCanvas = document.createElement('canvas'); stickerCanvas.width = W; stickerCanvas.height = H;
      stCtx = stickerCanvas.getContext('2d');
    }
    if(!silCanvas){
      silCanvas = document.createElement('canvas'); silCanvas.width = W; silCanvas.height = H;
      silCtx = silCanvas.getContext('2d');
    }
  }
  function cutRect(cut){
    const maxH = H * 0.82, maxW = W * 0.80;
    const s = Math.min(maxH / cut.height, maxW / cut.width);
    const dw = cut.width * s, dh = cut.height * s;
    return { dx: (W - dw) / 2, dy: H * 0.985 - dh, dw: dw, dh: dh };
  }
  function rebuildSticker(){
    if(!cutData){ stickerValid = false; return; }
    ensureSnapLayers();
    stCtx.setTransform(1, 0, 0, 1, 0, 0);
    stCtx.clearRect(0, 0, W, H);
    const r = cutRect(cutData);
    stCtx.drawImage(cutData.canvas, r.dx, r.dy, r.dw, r.dh);
    if(S.sticker){
      // 사람 실루엣을 흰색으로 → 살짝 둘레로 퍼뜨려 도톰한 흰 스티커 테두리
      silCtx.setTransform(1, 0, 0, 1, 0, 0);
      silCtx.clearRect(0, 0, W, H);
      silCtx.drawImage(stickerCanvas, 0, 0);
      silCtx.globalCompositeOperation = 'source-in';
      silCtx.fillStyle = '#fffdf8';
      silCtx.fillRect(0, 0, W, H);
      silCtx.globalCompositeOperation = 'source-over';
      const R = 15, N = 14;
      for(let i = 0; i < N; i++){
        const a = i / N * Math.PI * 2;
        stCtx.drawImage(silCanvas, Math.cos(a) * R, Math.sin(a) * R);
      }
      stCtx.drawImage(silCanvas, 0, 0);
      stCtx.drawImage(cutData.canvas, r.dx, r.dy, r.dw, r.dh);
    }
    stickerValid = true;
  }
  function maskToAlpha(m, w, h){
    const out = new Uint8ClampedArray(w * h);
    const d = m.data, mw = m.w, mh = m.h;
    const sx = mw / w, sy = mh / h;
    for(let y = 0; y < h; y++){
      const my = Math.min(mh - 1, Math.floor(y * sy));
      for(let x = 0; x < w; x++){
        const mx = Math.min(mw - 1, Math.floor(x * sx));
        let v = d[my * mw + mx];
        let a = (v - 0.30) / 0.32;
        a = a < 0 ? 0 : (a > 1 ? 1 : a);
        out[y * w + x] = Math.round((a * a * (3 - 2 * a)) * 255);
      }
    }
    return out;
  }
  async function segmentCanvas(workC){
    const seg = AI.segmenter;
    if(!seg) return null;
    try{
      const res = await seg.segment(workC);
      const mask = res && res.confidenceMasks && res.confidenceMasks[0];
      if(!mask){ try{ res && res.close && res.close(); }catch(e){} return null; }
      const mw = mask.width, mh = mask.height;
      const raw = mask.getAsFloat32Array();
      const data = new Float32Array(raw.length);
      data.set(raw);
      try{ res.close && res.close(); }catch(e){}
      return { data: data, w: mw, h: mh };
    }catch(e){
      console.warn('segment failed', e);
      return null;
    }
  }
  // 공통: 알파가 있는 캔버스에서 사람 부분만 잘라 cutData에 저장
  function storeCutFromAlphaCanvas(alphaCanvas, w, h){
    const cc = alphaCanvas.getContext('2d', { willReadFrequently: true });
    const img = cc.getImageData(0, 0, w, h);
    const d = img.data;
    let minX = w, minY = h, maxX = -1, maxY = -1, cnt = 0;
    for(let y = 0; y < h; y += 2){
      for(let x = 0; x < w; x += 2){
        if(d[(y * w + x) * 4 + 3] > 128){
          cnt++;
          if(x < minX) minX = x; if(x > maxX) maxX = x;
          if(y < minY) minY = y; if(y > maxY) maxY = y;
        }
      }
    }
    const frac = (cnt * 4) / (w * h);
    const cornerAll = d[(2 * w + 2) * 4 + 3] > 200 && d[(2 * w + (w - 3)) * 4 + 3] > 200 && d[((h - 3) * w + 2) * 4 + 3] > 200 && d[((h - 3) * w + (w - 3)) * 4 + 3] > 200;
    if(frac < 0.008 || frac > 0.96 || cornerAll || maxX < 0) return false;
    const pad = Math.max(2, Math.round(Math.max(w, h) * 0.02));
    minX = Math.max(0, minX - pad); minY = Math.max(0, minY - pad);
    maxX = Math.min(w - 1, maxX + pad); maxY = Math.min(h - 1, maxY + pad);
    const cw = maxX - minX + 1, ch = maxY - minY + 1;
    const crop = document.createElement('canvas'); crop.width = cw; crop.height = ch;
    crop.getContext('2d').drawImage(alphaCanvas, minX, minY, cw, ch, 0, 0, cw, ch);
    cutData = { canvas: crop, width: cw, height: ch };
    rebuildSticker();
    dirty = true;
    return true;
  }

  // 원본 프레임(비디오/이미지)에서 사람만 오려내 cutData에 저장
  async function makeCut(source, srcW, srcH, mirrored, maxDim){
    if(AI.state !== 'ready') return false;
    if(!srcW || !srcH) return false;
    const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
    const w = Math.max(32, Math.round(srcW * scale)), h = Math.max(32, Math.round(srcH * scale));
    const wc = ensureWork(w, h);
    wc.setTransform(1, 0, 0, 1, 0, 0);
    wc.clearRect(0, 0, w, h);
    if(mirrored){
      wc.save(); wc.translate(w, 0); wc.scale(-1, 1);
      wc.drawImage(source, 0, 0, w, h);
      wc.restore();
    } else {
      wc.drawImage(source, 0, 0, w, h);
    }

    if(AI.engine === 'imgly' && AI.imgly){
      try{
        const blobIn = await new Promise(res => workCanvas.toBlob(res, 'image/png'));
        if(!blobIn) return false;
        const outBlob = await AI.imgly(blobIn, { model: 'isnet_quint8', output: { format: 'image/png', quality: 1 } });
        if(!outBlob) return false;
        let bmp = null;
        try{ bmp = await createImageBitmap(outBlob); }catch(e){ bmp = null; }
        if(!bmp){
          bmp = await new Promise((resolve, reject) => {
            const url = URL.createObjectURL(outBlob);
            const im = new Image();
            im.onload = () => { resolve(im); setTimeout(() => URL.revokeObjectURL(url), 500); };
            im.onerror = () => { URL.revokeObjectURL(url); reject(new Error('imgly output decode failed')); };
            im.src = url;
          });
        }
        const bw = bmp.width || bmp.naturalWidth, bh = bmp.height || bmp.naturalHeight;
        const oc = document.createElement('canvas'); oc.width = bw; oc.height = bh;
        const octx = oc.getContext('2d', { willReadFrequently: true });
        octx.drawImage(bmp, 0, 0, bw, bh);
        if(bmp.close) try{ bmp.close(); }catch(e){}
        return storeCutFromAlphaCanvas(oc, bw, bh);
      }catch(e){
        console.warn('imgly segment failed', e);
        return false;
      }
    }

    if(AI.engine === 'mediapipe' && AI.segmenter){
      const m = await segmentCanvas(workCanvas);
      if(!m) return false;
      const alpha = maskToAlpha(m, w, h);
      const img = wc.getImageData(0, 0, w, h);
      const d = img.data;
      for(let i = 0, p = 3; i < alpha.length; i++, p += 4){ d[p] = Math.min(d[p], alpha[i]); }
      wc.putImageData(img, 0, 0);
      return storeCutFromAlphaCanvas(workCanvas, w, h);
    }
    return false;
  }

  /* 타임아웃 가드 — 무슨 일이 있어도 화면이 멈추지 않게 */
  function withTimeout(promise, ms, label){
    return new Promise((resolve, reject) => {
      let done = false;
      const t = setTimeout(() => {
        if(!done){ done = true; reject(new Error((label || 'timeout') + ' timeout')); }
      }, ms);
      Promise.resolve(promise).then(v => {
        if(!done){ done = true; clearTimeout(t); resolve(v); }
      }, e => {
        if(!done){ done = true; clearTimeout(t); reject(e); }
      });
    });
  }
  function clearCut(){
    cutData = null; stickerValid = false; cutNoticeShown = false;
    if(stCtx){ stCtx.setTransform(1, 0, 0, 1, 0, 0); stCtx.clearRect(0, 0, W, H); }
    dirty = true;
  }
  /* “배경 정리 중…” 알약 — 사진 위에만 살짝 띄워요 (pointer-events:none → 버튼은 그대로!) */
  function setProcessing(on, text){
    S.processing = !!on;
    const pill = LC.$('snap-processing');
    const pt = LC.$('snap-processing-text');
    if(pill) pill.hidden = !on;
    if(pt && text) pt.textContent = text;
  }

  /* 찍는 순간의 사진을 4:5 판(900×1125)으로 얼려요 (카메라는 좌우반전) */
  function grabStill(){
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const cc = c.getContext('2d');
    if(S.src === 'cam'){
      if(!(video && video.readyState >= 2 && video.videoWidth)) return null;
      cc.save();
      cc.translate(W, 0); cc.scale(-1, 1);
      drawCover(cc, video, 0, 0, W, H, 0.42);
      cc.restore();
    } else if(S.src === 'upload' && uploadImg){
      cc.drawImage(uploadImg, 0, 0, W, H);
    } else {
      return null;
    }
    return c;
  }

  /* 얼어붙은 '한 장의 사진'에만 AI 누끼를 딱 한 번! (진행 중에도 다시 찍기·버튼 100% 동작) */
  async function runCutOnStill(still, token, maxDim){
    if(!S.cutout || !still) return false;
    setProcessing(true, '배경 정리 중…');
    try{
      if(AI.state !== 'ready'){
        if(AI.state === 'failed') resetAI();
        await withTimeout(loadAI(), 25000, 'ai-load');
      }
      if(token !== cutToken) return false;
      const cutMs = AI.engine === 'imgly' ? 30000 : 15000;
      const ok = await withTimeout(makeCut(still, W, H, false, maxDim || 640), cutMs, 'cutout');
      if(token !== cutToken) return false;        // 그새 다시 찍었어요 → 이 결과는 버려요
      if(ok){
        if(S.frozen) applyCutToSubject();
        dirty = true;
        if(active) render();
        if(S.frozen) persist();
      } else if(!cutNoticeShown){
        cutNoticeShown = true;
        LC.toast('🙈 사람을 못 찾았어요! 아치 창으로 예쁘게 담았어요 🖼️', 2200);
      }
      return ok;
    }catch(err){
      if(token === cutToken){
        console.warn('cutout failed → arch fallback', err);
        if(!cutNoticeShown){
          cutNoticeShown = true;
          LC.toast('🖼️ 배경 정리는 건너뛰고 아치 창으로 담았어요!', 1900);
        }
      }
      return false;
    }finally{
      if(token === cutToken) setProcessing(false);
    }
  }
  /* 누끼 결과를 '얼어붙은 사진'의 인물 레이어에 반영 */
  function applyCutToSubject(){
    if(!cutReady() || !S.frozen || !subjectCanvas) return;
    sctx.setTransform(1, 0, 0, 1, 0, 0);
    sctx.clearRect(0, 0, W, H);
    sctx.drawImage(stickerCanvas, 0, 0);
  }
  /* 아치 창 폴백 — 얼어붙은 사진(still)을 아치 창 안에 담아요 */
  function drawArchStill(c, still){
    const cx = W / 2, w = W * 0.66, topY = H * 0.10, bottomY = H + 6;
    const r = w / 2;
    c.save();
    c.save();
    archPath(c, cx, w + 16, topY - 8, bottomY); c.fillStyle = 'rgba(10,16,36,.32)'; c.fill();
    c.restore();
    c.save();
    archPath(c, cx, w, topY, bottomY);
    c.clip();
    c.fillStyle = '#e9e2d4'; c.fillRect(cx - r, topY, w, bottomY - topY);
    if(still) drawCover(c, still, cx - r, topY, w, bottomY - topY, 0.42);
    c.restore();
    c.save();
    archPath(c, cx, w, topY, bottomY);
    c.lineWidth = 18; c.strokeStyle = 'rgba(255,250,240,.96)'; c.stroke();
    c.lineWidth = 5; c.strokeStyle = 'rgba(150,120,85,.55)'; c.stroke();
    c.restore();
  }
  /* 찍은 순간의 인물 레이어 만들기 (누끼가 아직 없으면 아치 창으로 바로!) */
  function composeSubjectForShot(still){
    ensureSubject();
    sctx.setTransform(1, 0, 0, 1, 0, 0);
    sctx.clearRect(0, 0, W, H);
    if(S.src === 'avatar-lucy'){ drawAvatar(sctx); return; }
    if(cutReady()){ sctx.drawImage(stickerCanvas, 0, 0); return; }
    drawArchStill(sctx, still);
  }

  /* ---------- AI 상태 표시 ---------- */
  function syncAiUI(){
    const cutBtn = LC.$('snap-cutout');
    const note = LC.$('snap-ai-note');
    if(cutBtn){
      cutBtn.classList.toggle('on', S.cutout && AI.state !== 'failed');
      cutBtn.classList.toggle('pending', AI.state === 'loading');
      cutBtn.setAttribute('aria-pressed', String(S.cutout && AI.state !== 'failed'));
      cutBtn.textContent = AI.state === 'failed' ? '✂️ 누끼 불가 · 아치'
        : AI.state === 'loading' ? '✂️ 누끼 준비 중…'
        : '✂️ 자동 누끼';
    }
    const stkBtn = LC.$('snap-sticker');
    if(stkBtn){
      stkBtn.classList.toggle('on', S.sticker);
      stkBtn.setAttribute('aria-pressed', String(S.sticker));
      stkBtn.disabled = !S.cutout || AI.state === 'failed';
    }
    if(note){
      if(AI.state === 'failed') note.textContent = '😢 AI 누끼를 못 불러와 아치 창으로 찍어요';
      else if(AI.state === 'loading') note.textContent = '✂️ AI 자동 누끼 준비 중… (처음 한 번만!)';
      else if(AI.state === 'ready') note.textContent = '🔒 사진은 휴대폰 안에서만 처리돼요 · 서버 전송 0건';
      else note.textContent = '📸 찍으면 배경을 예쁘게 정리해 줘요 · 휴대폰 안에서만!';
    }
  }

  /* ---------- 배경(보케 블러) 캔버스 ---------- */
  function renderBackdrop(){
    bdCtx.setTransform(1, 0, 0, 1, 0, 0);
    bdCtx.clearRect(0, 0, W, H);
    bdCtx.fillStyle = '#16223d'; bdCtx.fillRect(0, 0, W, H);
    const img = bdImg;
    if(!img){ bdDirty = false; return; }
    const blurK = 100 - S.bokeh;            // 0 = 선명, 100 = 흐림
    const blurPx = blurK / 100 * 30;
    bdCtx.save();
    bdCtx.filter = 'blur(' + blurPx.toFixed(1) + 'px)';
    const m = Math.ceil(blurPx * 1.6) + 14;
    drawCover(bdCtx, img, -m, -m, W + m * 2, H + m * 2, BGS[S.bg].pos);
    bdCtx.restore();
    // 보케 알갱이 (호수 불빛 · 빗방울 반짝)
    if(blurK > 8){
      const k = blurK / 100;
      bdCtx.save();
      for(const b of BOKEH){
        const g = bdCtx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
        const col = b.warm ? '255,224,160' : '190,220,255';
        g.addColorStop(0, 'rgba(' + col + ',' + (b.a * k).toFixed(3) + ')');
        g.addColorStop(0.7, 'rgba(' + col + ',' + (b.a * k * 0.5).toFixed(3) + ')');
        g.addColorStop(1, 'rgba(' + col + ',0)');
        bdCtx.fillStyle = g;
        bdCtx.beginPath(); bdCtx.arc(b.x, b.y, b.r, 0, Math.PI * 2); bdCtx.fill();
      }
      bdCtx.restore();
    }
    // 은은한 밤 베일 + 비네트
    const vg = bdCtx.createRadialGradient(W / 2, H * 0.48, H * 0.28, W / 2, H * 0.5, H * 0.78);
    vg.addColorStop(0, 'rgba(18,28,56,0)');
    vg.addColorStop(1, 'rgba(8,14,32,.46)');
    bdCtx.fillStyle = vg; bdCtx.fillRect(0, 0, W, H);
    bdDirty = false;
  }

  /* ---------- 인물 ---------- */
  function drawAvatar(c){
    const img = avatarImgs['avatar-lucy'];
    if(!img) return;
    const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    if(!iw || !ih) return;
    const targetH = H * 0.90;
    const targetW = targetH * iw / ih;
    const bx = W / 2 - targetW / 2 + 6;
    const by = H - targetH + 14;
    // 바닥 그림자
    c.save();
    const sg = c.createRadialGradient(W / 2, H - 26, 10, W / 2, H - 26, targetW * 0.52);
    sg.addColorStop(0, 'rgba(10,16,36,.40)'); sg.addColorStop(1, 'rgba(10,16,36,0)');
    c.fillStyle = sg;
    c.beginPath(); c.ellipse(W / 2, H - 22, targetW * 0.5, 34, 0, 0, Math.PI * 2); c.fill();
    c.restore();
    c.drawImage(img, bx, by, targetW, targetH);
  }
  // 폴백: AI 누끼를 못 쓸 때 아치 창 안에 크롭 (우아한 폴백)
  function drawArchSubject(c){
    const cx = W / 2, w = W * 0.66, topY = H * 0.10, bottomY = H + 6;
    const r = w / 2;
    c.save();
    c.save();
    archPath(c, cx, w + 16, topY - 8, bottomY); c.fillStyle = 'rgba(10,16,36,.32)'; c.fill();
    c.restore();
    c.save();
    archPath(c, cx, w, topY, bottomY);
    c.clip();
    c.fillStyle = '#e9e2d4'; c.fillRect(cx - r, topY, w, bottomY - topY);
    if(S.src === 'cam' && video && video.readyState >= 2 && video.videoWidth){
      c.save();
      c.translate(2 * cx, 0); c.scale(-1, 1);
      drawCover(c, video, cx - r, topY, w, bottomY - topY, 0.42);
      c.restore();
    } else if(S.src === 'upload' && uploadImg){
      drawCover(c, uploadImg, cx - r, topY, w, bottomY - topY, 0.42);
    }
    c.restore();
    // 아치 창 테두리
    c.save();
    archPath(c, cx, w, topY, bottomY);
    c.lineWidth = 18; c.strokeStyle = 'rgba(255,250,240,.96)'; c.stroke();
    c.lineWidth = 5; c.strokeStyle = 'rgba(150,120,85,.55)'; c.stroke();
    c.restore();
  }
  function cutReady(){
    return S.cutout && AI.state === 'ready' && cutData && stickerValid;
  }
  function drawLiveSubject(c){
    if(S.src === 'cam'){
      // 카메라 미리보기는 가벼운 아치 창 라이브 영상만! (실시간 AI 누끼 0)
      drawArchSubject(c);
    } else if(S.src === 'upload'){
      if(cutReady()) c.drawImage(stickerCanvas, 0, 0);
      else drawArchSubject(c);
    } else {
      drawAvatar(c);
    }
  }

  /* ---------- 스탬프 ---------- */
  function drawStamp(c){
    if(!S.stamp) return;
    c.save();
    c.font = 'italic 700 46px Georgia, "Times New Roman", serif';
    c.textAlign = 'right'; c.textBaseline = 'alphabetic';
    try{ c.letterSpacing = '3px'; }catch(e){}
    const x = W - 44, y = H - 46;
    const label = 'COMO ' + LC.YEAR;
    c.lineWidth = 6; c.strokeStyle = 'rgba(20,24,50,.55)';
    c.strokeText(label, x, y);
    c.fillStyle = '#ffc46b';
    c.fillText(label, x, y);
    c.restore();
  }

  function ensureSubject(){
    if(!subjectCanvas){
      subjectCanvas = document.createElement('canvas');
      subjectCanvas.width = W; subjectCanvas.height = H;
      sctx = subjectCanvas.getContext('2d');
    }
    return subjectCanvas;
  }

  /* ---------- 찍힌 사진(폴라로이드) 렌더링 ---------- */
  function renderPolaroid(c){
    if(!photoCanvas){
      photoCanvas = document.createElement('canvas');
      photoCanvas.width = W; photoCanvas.height = H;
      pctx = photoCanvas.getContext('2d');
    }
    pctx.setTransform(1, 0, 0, 1, 0, 0);
    pctx.clearRect(0, 0, W, H);
    const canFilter = (typeof pctx.filter === 'string');
    pctx.save();
    if(canFilter) pctx.filter = FILTERS[S.filter].css;
    pctx.drawImage(bdCanvas, 0, 0);
    pctx.drawImage(subjectCanvas, 0, 0);
    pctx.restore();
    if(S.stamp) drawStamp(pctx);

    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, W, H);
    // 밤하늘 종이 바탕
    const bg = c.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#fdf7ec'); bg.addColorStop(1, '#f0e4d2');
    c.fillStyle = bg; c.fillRect(0, 0, W, H);
    // 폴라로이드 흰 프레임 (그림자 포함)
    const fx = 40, fy = 34, fw = W - fx * 2, fh = H - fy - 116;   // 820 × 975
    c.save();
    c.shadowColor = 'rgba(40,30,18,.34)'; c.shadowBlur = 26; c.shadowOffsetY = 12;
    c.fillStyle = '#fffdf8';
    rr(c, fx - 22, fy - 22, fw + 44, H - 2 * (fy - 22), 26); c.fill();
    c.restore();
    // 사진 (찍은 순간 그대로 · 필터 입힘)
    c.save();
    rr(c, fx, fy, fw, fh, 12); c.clip();
    const s = Math.max(fw / W, fh / H);
    const dw = W * s, dh = H * s;
    c.drawImage(photoCanvas, fx + (fw - dw) / 2, fy + (fh - dh) / 2, dw, dh);
    c.restore();
    c.strokeStyle = 'rgba(120,90,60,.16)'; c.lineWidth = 3;
    rr(c, fx, fy, fw, fh, 12); c.stroke();
    // 아래 여백 캡션
    c.textAlign = 'center'; c.textBaseline = 'alphabetic';
    try{ c.letterSpacing = '2px'; }catch(e){}
    c.fillStyle = '#5a4433';
    c.font = '40px Jua, "Apple SD Gothic Neo", sans-serif';
    c.fillText('루시의 꼬모 별장 스냅', W / 2, H - 62);
    c.fillStyle = '#b07a3a';
    c.font = 'italic 700 27px Georgia, "Times New Roman", serif';
    c.fillText('Como · ' + LC.YEAR, W / 2, H - 24);
    try{ c.letterSpacing = '0px'; }catch(e){}
    // 사진·얼굴 위에는 워터마크를 절대 넣지 않아요 (ZERO watermark on photo/face frame!)
    c.restore();
  }

  function render(){
    if(bdDirty || !bdImg){ renderBackdrop(); }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if(S.frozen && subjectCanvas){
      renderPolaroid(ctx);
      canvas.style.filter = 'none';
    } else {
      ctx.drawImage(bdCanvas, 0, 0);
      drawLiveSubject(ctx);
      drawStamp(ctx);
      canvas.style.filter = FILTERS[S.filter].css;
    }
    dirty = false;
  }

  function loop(now){
    if(!active) return;
    let live = false;
    if(!S.frozen && S.src === 'cam' && video && video.readyState >= 2 && video.videoWidth){
      live = true;                 // 라이브 카메라: 영상만 찍찍 그려요 (AI 추론 없음 → 60fps)
    }
    if(dirty || bdDirty || live) render();
    rafId = requestAnimationFrame(loop);
  }

  /* ---------- 소스 전환 ---------- */
  function stopCam(){
    if(camStream){ camStream.getTracks().forEach(t => { try{ t.stop(); }catch(e){} }); camStream = null; }
    if(video){ try{ video.srcObject = null; }catch(e){} }
  }
  function cancelCountdown(){
    if(countdownIv){ clearInterval(countdownIv); countdownIv = null; }
    if(countEl) countEl.hidden = true;
    if(S.shooting){ S.shooting = false; }
    if(shootBtn) shootBtn.disabled = false;
  }
  function setSource(src){
    if(src === 'upload'){
      try{ LC.$('snap-file').click(); }catch(e){}
      return;
    }
    cancelCountdown();
    const wasFrozen = S.frozen;
    if(wasFrozen) clearShot(false);
    if(S.src === 'cam' && src !== 'cam') stopCam();
    if(src === S.src){
      syncSourceChips();
      if(src === 'cam') startCam();
      else { dirty = true; if(wasFrozen) LC.sfx.popSoft(); }
      return;
    }
    S.src = src;
    cutToken++;
    setProcessing(false);
    clearCut();
    syncSourceChips();
    if(src === 'cam'){
      startCam();
    } else {
      dirty = true;
      LC.sfx.popSoft();
    }
  }
  function startCam(){
    if(!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia){
      LC.toast('이 브라우저에서는 카메라를 못 써요. 캐릭터로 찍어 봐요! 👧');
      S.src = 'avatar-lucy'; syncSourceChips(); dirty = true;
      return Promise.resolve(false);
    }
    LC.toast('📷 카메라를 켜는 중...');
    // 카메라 미리보기 중에는 AI를 미리 불러오지 않아요 (무거운 추론 0 → 버튼이 늘 살아 있어요)
    return navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false
    }).then(stream => {
      stopCam();
      camStream = stream;
      video.srcObject = stream;
      video.muted = true;
      return video.play().catch(() => {});
    }).then(() => {
      S.src = 'cam'; syncSourceChips(); dirty = true;
      LC.sfx.popSoft();
      LC.toast('📷 카메라 켜짐! 꼬모 호수 배경 앞에서 포즈를 잡아 보세요 ✨');
      return true;
    }).catch(err => {
      console.warn('camera failed', err);
      stopCam();
      S.src = 'avatar-lucy'; syncSourceChips(); dirty = true;
      LC.toast('카메라를 쓸 수 없어요 😢 캐릭터나 사진으로 찍어 봐요!');
      return false;
    });
  }
  function onFile(e){
    const f = e.target.files && e.target.files[0];
    if(!f) return;
    const url = URL.createObjectURL(f);
    const im = new Image();
    im.onload = () => {
      const uc = document.createElement('canvas');
      uc.width = W; uc.height = H;
      drawCover(uc.getContext('2d'), im, 0, 0, W, H, 0.42);
      uploadImg = uc;
      if(uploadUrl){ try{ URL.revokeObjectURL(uploadUrl); }catch(err){} }
      uploadUrl = url;
      cancelCountdown();
      if(S.frozen) clearShot(false);
      if(S.src === 'cam') stopCam();
      S.src = 'upload';
      cutToken++;
      setProcessing(false);
      clearCut();
      syncSourceChips();
      dirty = true;
      LC.sfx.popSoft();
      LC.toast('🖼️ 사진을 꼬모 호수 배경 앞에 세웠어요!');
      // 올린 정지 사진에도 한 번만 누끼를 돌려요 (진행 중에도 버튼 100% 동작)
      if(S.cutout){
        const token = ++cutToken;
        runCutOnStill(uploadImg, token, 640).then(ok => {
          if(ok && token === cutToken){ dirty = true; if(active) render(); }
        });
      }
    };
    im.onerror = () => {
      LC.toast('사진을 열 수 없어요 😢');
      try{ URL.revokeObjectURL(url); }catch(err){}
    };
    im.src = url;
    e.target.value = '';
  }
  function syncSourceChips(){
    document.querySelectorAll('#snap-source .chip').forEach(c => c.classList.toggle('on', c.dataset.src === S.src));
  }
  function setBg(bg){
    if(!BGS[bg]) return;
    S.bg = bg;
    bdDirty = true; dirty = true;
    watchBg();
    document.querySelectorAll('#snap-bg .chip').forEach(c => c.classList.toggle('on', c.dataset.bg === bg));
    const row = LC.$('snap-bg'), chip = row ? row.querySelector('[data-bg="' + bg + '"]') : null;
    if(row && chip && row.scrollWidth > row.clientWidth + 4){
      const rr = row.getBoundingClientRect(), cr = chip.getBoundingClientRect();
      const left = row.scrollLeft + (cr.left - rr.left) - (rr.width - cr.width) / 2;
      try{ row.scrollTo({ left: Math.max(0, left), behavior: 'smooth' }); }catch(e){ row.scrollLeft = Math.max(0, left); }
    }
    LC.sfx.popSoft();
  }
  function setFilter(f){
    if(!FILTERS[f]) return;
    S.filter = f;
    document.querySelectorAll('#snap-filter .fchip[data-filter]').forEach(c => c.classList.toggle('on', c.dataset.filter === f));
    dirty = true;
    LC.sfx.popSoft();
  }
  function setBokeh(v){
    S.bokeh = LC.clamp(Number(v) || 0, 0, 100);
    const out = LC.$('snap-bokeh-out');
    if(out) out.textContent = String(S.bokeh);
    bdDirty = true; dirty = true;
  }
  function setCutout(on){
    if(AI.state === 'failed'){ resetAI(); }
    S.cutout = !!on;
    if(S.cutout){
      if(S.frozen && stillCanvas){          // 얼어붙은 사진이 있으면 그 사진에만 한 번!
        const token = ++cutToken;
        runCutOnStill(stillCanvas, token, 600).then(ok => {
          if(ok && token === cutToken){ dirty = true; if(active) render(); }
        });
      } else if(S.src === 'upload' && uploadImg && !S.frozen){
        const token = ++cutToken;
        runCutOnStill(uploadImg, token, 640).then(ok => {
          if(ok && token === cutToken){ dirty = true; if(active) render(); }
        });
      } else if(S.src === 'cam' && !S.frozen){
        LC.toast('📸 찍고 나면 배경을 예쁘게 정리해 줄게요!', 1600);
      }
    } else {
      cutToken++;                            // 돌고 있는 누끼 결과 무시
      setProcessing(false);
    }
    syncAiUI();
    dirty = true;
    LC.sfx.tick();
  }
  function setSticker(on){
    S.sticker = !!on;
    if(cutData) rebuildSticker();
    if(S.frozen && cutData && S.cutout && AI.state === 'ready'){ rebuildSticker(); applyCutToSubject(); }
    syncAiUI();
    dirty = true;
    LC.sfx.tick();
  }
  function onAiStateChanged(){
    if(AI.state === 'ready' && cutData && S.frozen) applyCutToSubject();
    dirty = true;
  }

  /* ---------- 촬영 ---------- */
  function beep(f, d, v){
    LC.sfx.tone({ f: f, type: 'sine', dur: d || .1, vol: v || .14 });
  }
  function setShootLabel(){
    if(!shootBtn) return;
    shootBtn.textContent = S.frozen ? '🔄 다시 찍기' : '📸 찰칵!';
    shootBtn.classList.toggle('retake', S.frozen);
  }
  function clearShot(silent){
    cutToken++;                         // 돌고 있던 누끼 결과는 조용히 버려요
    setProcessing(false);
    S.frozen = false;
    S.shotTaken = false;
    stillCanvas = null;
    clearCut();
    if(sctx){ sctx.setTransform(1, 0, 0, 1, 0, 0); sctx.clearRect(0, 0, W, H); }
    if(saveBtn) saveBtn.disabled = true;
    if(printBtn) printBtn.disabled = true;
    setShootLabel();
    try{ sessionStorage.removeItem(STORE_KEY); }catch(e){}
    dirty = true;
    if(!silent) LC.sfx.tick();
  }
  function shoot(){
    if(S.shooting) return;
    if(S.frozen){
      clearShot(true);
      if(S.src === 'cam'){
        startCam().then(ok => { if(ok) countdown(); });
      } else {
        countdown();
      }
      return;
    }
    countdown();
  }
  function countdown(){
    S.shooting = true;
    shootBtn.disabled = true;
    let n = 3;
    countEl.hidden = false; countEl.textContent = String(n);
    beep(660, .1, .13);
    clearInterval(countdownIv);
    countdownIv = setInterval(() => {
      n--;
      if(n > 0){
        countEl.textContent = String(n);
        beep(660, .1, .13);
      } else {
        clearInterval(countdownIv); countdownIv = null;
        countEl.hidden = true;
        doCapture();
      }
    }, 420);
  }
  async function doCapture(){
    if(S.src === 'cam' && !(video && video.readyState >= 2 && video.videoWidth)){
      S.shooting = false;
      shootBtn.disabled = false;
      LC.toast('📷 카메라 화면을 아직 못 읽었어요. 잠시 뒤 다시 찍어 주세요!');
      return;
    }
    if(bdDirty || !bdImg) renderBackdrop();

    // 1) 찍는 순간의 사진을 '즉시' 얼려요 — 무거운 AI는 여기서 절대 기다리지 않아요!
    let still = null;
    if(S.src === 'cam' || S.src === 'upload'){
      still = grabStill();
      if(!still){
        S.shooting = false;
        shootBtn.disabled = false;
        LC.toast('📷 사진을 못 읽었어요. 잠시 뒤 다시 찍어 주세요!');
        return;
      }
    }
    if(S.src === 'cam') stopCam();
    stillCanvas = still;
    cutToken++;                              // 이전에 돌던 누끼가 있으면 버려요
    clearCut();
    setProcessing(false);
    composeSubjectForShot(still);            // 누끼가 없으면 아치 창으로 바로 담아요
    S.frozen = true;
    S.shotTaken = true;
    S.shooting = false;
    shootBtn.disabled = false;
    saveBtn.disabled = false;
    printBtn.disabled = false;
    setShootLabel();
    dirty = true;
    render();
    persist();

    // 2) 셔터 연출
    flashEl.classList.remove('go');
    void flashEl.offsetWidth;
    flashEl.classList.add('go');
    LC.sfx.shutter();
    markEl.hidden = false;
    clearTimeout(doCapture._t);
    doCapture._t = setTimeout(() => { markEl.hidden = true; }, 1500);
    LC.host.cheer('snap', '치아오! 너무 예뻐! ✨');

    // 3) 이제서야 AI 누끼를 '얼어붙은 한 장의 사진'에만 딱 한 번!
    //    진행 중에도 다시 찍기·배경·필터·저장 등 모든 버튼이 100% 살아 있어요
    if(S.cutout && still){
      const token = ++cutToken;
      runCutOnStill(still, token, 640).then(ok => {
        if(ok && token === cutToken){ dirty = true; if(active) render(); }
      });
    }
  }

  /* ---------- 사진 유지(새로고침 대비) ---------- */
  function persist(){
    try{
      if(!subjectCanvas) return;
      const data = subjectCanvas.toDataURL('image/png');
      sessionStorage.setItem(STORE_KEY, JSON.stringify({
        subject: data, bg: S.bg, bokeh: S.bokeh, filter: S.filter, stamp: S.stamp, src: S.src
      }));
    }catch(e){}
  }
  function restore(){
    let raw = null;
    try{ raw = sessionStorage.getItem(STORE_KEY); }catch(e){}
    if(!raw) return;
    try{
      const d = JSON.parse(raw);
      if(!d || !d.subject) return;
      if(BGS[d.bg]) S.bg = d.bg;
      if(FILTERS[d.filter]) S.filter = d.filter;
      if(typeof d.bokeh === 'number') S.bokeh = LC.clamp(d.bokeh, 0, 100);
      S.stamp = d.stamp !== false;
      S.src = 'avatar-lucy';
      const im = new Image();
      im.onload = () => {
        const sc = ensureSubject();
        sctx.setTransform(1, 0, 0, 1, 0, 0);
        sctx.clearRect(0, 0, W, H);
        sctx.drawImage(im, 0, 0, W, H);
        S.frozen = true; S.shotTaken = true;
        saveBtn.disabled = false; printBtn.disabled = false;
        setShootLabel();
        dirty = true;
        if(active) render();
      };
      im.src = d.subject;
    }catch(e){ console.warn(e); }
  }
  function syncAllUI(){
    syncSourceChips();
    document.querySelectorAll('#snap-bg .chip').forEach(c => c.classList.toggle('on', c.dataset.bg === S.bg));
    document.querySelectorAll('#snap-filter .fchip[data-filter]').forEach(c => c.classList.toggle('on', c.dataset.filter === S.filter));
    const stampBtn = LC.$('snap-stamp-btn');
    if(stampBtn){ stampBtn.classList.toggle('on', S.stamp); stampBtn.setAttribute('aria-pressed', String(S.stamp)); }
    const bk = LC.$('snap-bokeh');
    if(bk) bk.value = String(S.bokeh);
    const out = LC.$('snap-bokeh-out');
    if(out) out.textContent = String(S.bokeh);
    syncAiUI();
    setShootLabel();
  }

  function buildExportCanvas(){
    render();
    const ex = document.createElement('canvas');
    ex.width = W; ex.height = H;
    const c = ex.getContext('2d');
    c.fillStyle = '#fffdf8'; c.fillRect(0, 0, W, H);
    if(S.frozen){
      c.drawImage(canvas, 0, 0);
    } else {
      c.save();
      if(typeof c.filter === 'string') c.filter = FILTERS[S.filter].css;
      c.drawImage(canvas, 0, 0);
      c.restore();
    }
    return ex;
  }
  function saveSnap(){
    const ex = buildExportCanvas();
    LC.downloadCanvas(ex, 'como-snap_' + LC.fileStamp() + '.png');
    LC.sfx.sparkle();
    if(S.frozen) LC.toast('💾 찍은 사진을 저장했어요! 사진은 그대로 남아 있어요 📸', 1800);
    LC.host.cheer('snap');
  }
  function printSnap(){
    const ex = buildExportCanvas();
    const url = ex.toDataURL('image/png');
    const area = LC.$('print-area');
    area.innerHTML = '';
    const im = document.createElement('img');
    im.src = url; im.alt = '꼬모 별장 스냅사진';
    area.appendChild(im);
    LC.sfx.popSoft();
    setTimeout(() => { try{ window.print(); }catch(e){ console.error(e); } }, 120);
  }

  function init(){
    canvas = LC.$('snap-canvas');
    if(!canvas) return;
    ctx = canvas.getContext('2d');
    bdCanvas = document.createElement('canvas');
    bdCanvas.width = W; bdCanvas.height = H;
    bdCtx = bdCanvas.getContext('2d');
    video = LC.$('snap-video');
    flashEl = LC.$('snap-flash');
    countEl = LC.$('snap-count');
    markEl = LC.$('snap-shot-mark');
    saveBtn = LC.$('snap-save');
    printBtn = LC.$('snap-print');
    shootBtn = LC.$('snap-shoot');

    document.querySelectorAll('#snap-source .chip').forEach(b => LC.tap(b, () => setSource(b.dataset.src)));
    document.querySelectorAll('#snap-bg .chip').forEach(b => LC.tap(b, () => setBg(b.dataset.bg)));
    document.querySelectorAll('#snap-filter .fchip[data-filter]').forEach(b => LC.tap(b, () => setFilter(b.dataset.filter)));
    const stampBtn = LC.$('snap-stamp-btn');
    LC.tap(stampBtn, () => {
      S.stamp = !S.stamp;
      stampBtn.classList.toggle('on', S.stamp);
      stampBtn.setAttribute('aria-pressed', String(S.stamp));
      dirty = true; LC.sfx.tick();
    });
    const cutBtn = LC.$('snap-cutout'), stkBtn = LC.$('snap-sticker');
    if(cutBtn) LC.tap(cutBtn, () => setCutout(!S.cutout));
    if(stkBtn) LC.tap(stkBtn, () => setSticker(!S.sticker));
    LC.$('snap-bokeh').addEventListener('input', (e) => setBokeh(e.target.value));
    LC.$('snap-file').addEventListener('change', onFile);
    LC.tap(shootBtn, shoot);
    LC.tap(saveBtn, saveSnap);
    LC.tap(printBtn, printSnap);

    ['avatar-lucy'].forEach(k => {
      LC.loadImg(LC.ASSETS[k]).then(im => { avatarImgs[k] = im; dirty = true; }).catch(() => {});
    });

    restore();
    syncAllUI();
  }

  async function loadBg(){
    const key = S.bg;
    try{
      const im = await LC.loadImg(BGS[key].src);
      if(S.bg !== key) return;
      bdImg = im; bdImgKey = key; bdDirty = true; dirty = true;
    }catch(e){ console.warn(e); }
  }
  let lastBgKey = '';
  function watchBg(){
    if(lastBgKey !== S.bg){ lastBgKey = S.bg; loadBg(); }
  }
  LC.rooms.snap = {
    enter(){
      active = true;
      watchBg();
      dirty = true; bdDirty = true;
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(loop);
    },
    leave(){
      active = false;
      cancelAnimationFrame(rafId);
      cancelCountdown();
      if(S.src === 'cam' && !S.frozen){ stopCam(); S.src = 'avatar-lucy'; clearCut(); syncSourceChips(); dirty = true; }
    },
    state: S,
    debug: {
      render, buildExportCanvas, setSource, setBg, setBokeh, setFilter, clearShot, shoot, doCapture,
      loadAI, makeCut, rebuildSticker, setCutout, setSticker, AI,
      grabStill, runCutOnStill, withTimeout, applyCutToSubject, composeSubjectForShot,
      get stillCanvas(){ return stillCanvas; },
      get cutToken(){ return cutToken; },
      get cutData(){ return cutData; }
    }
  };

  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
