const canvas = document.getElementById('cardCanvas');
const ctx = canvas.getContext('2d');

// キャンバス解像度設定（9:16縦長スマホ向け高解像度）
const CANVAS_WIDTH = 756;
const CANVAS_HEIGHT = 1344;
canvas.width = CANVAS_WIDTH;
canvas.height = CANVAS_HEIGHT;

// アセット定義（assets/ フォルダに画像を配置してください）
const assets = {
  tree: 'assets/tree.png',
  bg_cabin: 'assets/bg_cabin.jpg',
  bg_brick: 'assets/bg_brick.jpg',
  bg_fireplace: 'assets/bg_fireplace.jpg',
  gift: 'assets/gift.png'
};

const images = {};
let loadedCount = 0;
const totalAssets = Object.keys(assets).length;

// アニメーション状態
// 0: イントロ（星タップ待ち）
// 1: 星が頂点へ飛ぶ
// 2: イルミネーション点灯中
// 3: プレゼントタップ待ち
// 4: プレゼント開封・光の柱
// 5: フィナーレ（メッセージ表示＆花火）
let animState = 0;
let animTime = 0;
let currentBgKey = 'cabin';

// 録画状態
let isRecording = false;
let mediaRecorder = null;
let recordedChunks = [];
let startTime = 0;
let phaseStart = 0;
let camera = { z: 1, x: 0, y: 0 };
const duration = document.getElementById('duration');
const zoom = document.getElementById('zoom');
const preview = document.getElementById('preview');
let autoplay = false;

function smooth(t) {
  t = Math.max(0, Math.min(1, t));
  return t * t * (3 - 2 * t);
}

// Times are normalized to a 12-second cut. Hold on the gift for manual playback.
function updateScene(now) {
  const time = (now - startTime) * 12 / (+duration.value * 1000);
  if (autoplay) {
    const cues = [0, 2, 4, 6, 8, 10];
    animState = cues.filter(cue => cue <= time).length - 1;
    phaseStart = cues[animState];
  } else if (animState === 1 && time >= phaseStart + 2) {
    animState = 2;
    phaseStart += 2;
  } else if ((animState === 2 || animState === 4) && time >= phaseStart + 2) {
    animState++;
    phaseStart += 2;
  }
  const t = time - phaseStart;
  animTime = t * 60;
  if (animState === 5 && !burst) {
    burst = true;
    launchFireworks();
  }
  const focus = animState === 2 ? smooth((t - 0.35) / 1.65)
    : animState === 3 ? 1 : animState === 4 ? 1 - smooth((t - 0.25) / 1.75) : 0;
  const z = 1 + (+zoom.value - 1) * focus;
  const {x, w} = giftBoxRect;
  // Clamp the crop to the scene so no edge shows during the pullback.
  camera = { z, x: Math.max(756 * (1 - z), (378 - x - w/2) * focus * z + 378 * (1-z)),
    y: 1344 * (1 - z) };
  if (isRecording) {
    document.getElementById('recProgress').textContent = Math.min(100, Math.floor(time * 100 / 12));
    if (time >= 12 && mediaRecorder.state === 'recording') mediaRecorder.stop();
  }
}
let burst = false;

// パーティクル＆エフェクト
let snowParticles = [];
let sparkles = [];
let fireworks = [];
let starPosition = { x: CANVAS_WIDTH / 2, y: 1100 };
let starTarget = { x: CANVAS_WIDTH / 2, y: 230 }; // ツリー頂点
let starProgress = 0;

// プレゼント箱の位置
let giftBoxRect = { x: 380, y: 1040, w: 260, h: 260 };

// 各アセットの読み込み
function loadAssets() {
  for (const [key, src] of Object.entries(assets)) {
    images[key] = new Image();
    images[key].src = src;
    images[key].onload = () => {
      loadedCount++;
      if (loadedCount === totalAssets) {
        initApp();
      }
    };
    images[key].onerror = () => {
      console.warn('画像の読み込みに失敗しました:', src);
      loadedCount++;
      if (loadedCount === totalAssets) {
        initApp();
      }
    };
  }
}

function initApp() {
  lock(false);
  resetAnimation();
  animate();
}

function setupParticles() {
  snowParticles = [];
  for (let i = 0; i < 100; i++) {
    snowParticles.push({
      x: Math.random() * CANVAS_WIDTH,
      y: Math.random() * CANVAS_HEIGHT,
      r: Math.random() * 3 + 1,
      speedY: Math.random() * 1.5 + 0.8,
      speedX: Math.random() * 0.8 - 0.4,
      opacity: Math.random() * 0.6 + 0.4
    });
  }
}

function getSenderName() {
  return document.getElementById('senderName').value || 'サンタ';
}

function getMessage() {
  return document.getElementById('cardMessage').value || 'いつも光と平和と愛に包まれますように！';
}

function changeBackground(key) {
  currentBgKey = key;
  document.querySelectorAll('.bg-btn').forEach(btn => btn.classList.remove('active'));
  const activeBtn = Array.from(document.querySelectorAll('.bg-btn')).find(b => b.textContent.includes(
    key === 'cabin' ? '山小屋' : key === 'brick' ? '街の' : '暖炉'
  ));
  if (activeBtn) activeBtn.classList.add('active');

  if (key === 'fireplace') {
    starTarget = { x: 400, y: 265 };
    giftBoxRect = { x: 420, y: 1050, w: 220, h: 220 };
  } else if (key === 'brick') {
    starTarget = { x: 378, y: 265 };
    giftBoxRect = { x: 360, y: 1050, w: 230, h: 230 };
  } else {
    starTarget = { x: 378, y: 230 };
    giftBoxRect = { x: 380, y: 1040, w: 260, h: 260 };
  }
  resetAnimation();
}

function resetAnimation(auto = false) {
  autoplay = auto;
  burst = false;
  startTime = performance.now();
  phaseStart = 0;
  animState = 0;
  animTime = 0;
  starProgress = 0;
  starPosition = { x: CANVAS_WIDTH / 2, y: 1060 };
  sparkles = [];
  fireworks = [];
  setupParticles();
}

canvas.addEventListener('pointerdown', (e) => {
  if (autoplay) return;
  const rect = canvas.getBoundingClientRect();
  const scaleX = CANVAS_WIDTH / rect.width;
  const scaleY = CANVAS_HEIGHT / rect.height;
  const clickX = ((e.clientX - rect.left) * scaleX - camera.x) / camera.z;
  const clickY = ((e.clientY - rect.top) * scaleY - camera.y) / camera.z;

  if (animState === 0) {
    const distToStar = Math.hypot(clickX - starPosition.x, clickY - starPosition.y);
    if (distToStar < 80) {
      triggerStarFly();
    }
  } else if (animState === 3) {
    if (clickX >= giftBoxRect.x && clickX <= giftBoxRect.x + giftBoxRect.w &&
        clickY >= giftBoxRect.y && clickY <= giftBoxRect.y + giftBoxRect.h) {
      triggerGiftOpen();
    }
  }
});

function triggerStarFly() {
  phaseStart = elapsed();
  animState = 1;
  starProgress = 0;
}

function triggerGiftOpen() {
  phaseStart = elapsed();
  animState = 4;
  animTime = 0;
}

function elapsed() {
  return (performance.now() - startTime) * 12 / (+duration.value * 1000);
}

function animate() {
  ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  updateScene(performance.now());
  ctx.save();
  ctx.translate(camera.x, camera.y);
  ctx.scale(camera.z, camera.z);

  const bgImg = images['bg_' + currentBgKey];
  if (bgImg && bgImg.complete && bgImg.naturalWidth > 0) {
    ctx.drawImage(bgImg, 0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  } else {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  }

  const treeImg = images['tree'];
  if (treeImg && treeImg.complete && treeImg.naturalWidth > 0) {
    let tx = 0, ty = 140, tw = CANVAS_WIDTH, th = 1100;
    if (currentBgKey === 'fireplace') {
      tx = 100; ty = 180; tw = 600; th = 1050;
    } else if (currentBgKey === 'brick') {
      tx = -10; ty = 180; tw = 780; th = 1050;
    }
    ctx.drawImage(treeImg, tx, ty, tw, th);
  }

  if (animState >= 2) {
    drawIllumination();
  }

  drawGiftBox();
  drawStarAndMagic();


  if (animState === 4 || animState === 5) {
    drawLightPillarAndFireworks();
  }

  ctx.restore();
  drawSnow();
  drawTextOverlays();

  requestAnimationFrame(animate);
}

function drawSnow() {
  ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
  for (let p of snowParticles) {
    p.y += p.speedY;
    p.x += p.speedX;
    if (p.y > CANVAS_HEIGHT) {
      p.y = -10;
      p.x = Math.random() * CANVAS_WIDTH;
    }
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawStarAndMagic() {
  if (animState === 0) {
    starPosition = { x: CANVAS_WIDTH / 2, y: 1040 };
    const glow = 15 + Math.sin(animTime * 0.08) * 6;
    drawGlowingStar(starPosition.x, starPosition.y, glow, 36);

    ctx.fillStyle = '#fff';
    ctx.font = 'bold 24px sans-serif';
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(255,215,0,0.8)';
    ctx.shadowBlur = 10;
    if (!autoplay) ctx.fillText('✨ 星をタップ ✨', CANVAS_WIDTH / 2, starPosition.y + 65);
    ctx.shadowBlur = 0;
  } else if (animState === 1) {
    starProgress = smooth(animTime / 120);
    const t = starProgress;
    const ease = t * (2 - t);
    const startX = CANVAS_WIDTH / 2;
    const startY = 1040;
    starPosition.x = startX + (starTarget.x - startX) * ease;
    starPosition.y = startY + (starTarget.y - startY) * ease;

    if (Math.random() < 0.7) {
      sparkles.push({
        x: starPosition.x + (Math.random() * 20 - 10),
        y: starPosition.y + (Math.random() * 20 - 10),
        vx: (Math.random() - 0.5) * 2,
        vy: Math.random() * 2 + 1,
        size: Math.random() * 6 + 2,
        life: 30,
        color: `hsl(${40 + Math.random() * 20}, 100%, 75%)`
      });
    }
    drawGlowingStar(starPosition.x, starPosition.y, 25, 42);
  } else if (animState >= 2) {
    drawGlowingStar(starTarget.x, starTarget.y, 20 + Math.sin(animTime * 0.05) * 5, 48);
  }

  for (let i = sparkles.length - 1; i >= 0; i--) {
    let s = sparkles[i];
    s.x += s.vx;
    s.y += s.vy;
    s.life--;
    if (s.life <= 0) {
      sparkles.splice(i, 1);
      continue;
    }
    ctx.fillStyle = s.color;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.size * (s.life / 30), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawGlowingStar(x, y, glowRadius, size) {
  ctx.save();
  ctx.shadowColor = 'rgba(255, 230, 100, 0.9)';
  ctx.shadowBlur = glowRadius;

  const grad = ctx.createRadialGradient(x, y, 2, x, y, glowRadius * 2.2);
  grad.addColorStop(0, 'rgba(255, 255, 220, 1)');
  grad.addColorStop(0.3, 'rgba(255, 215, 0, 0.6)');
  grad.addColorStop(1, 'rgba(255, 165, 0, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, glowRadius * 2.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#fff9d0';
  ctx.beginPath();
  const spikes = 5;
  const outerRadius = size;
  const innerRadius = size * 0.4;
  let rot = Math.PI / 2 * 3;
  const step = Math.PI / spikes;

  ctx.moveTo(x, y - outerRadius);
  for (let i = 0; i < spikes; i++) {
    let px = x + Math.cos(rot) * outerRadius;
    let py = y + Math.sin(rot) * outerRadius;
    ctx.lineTo(px, py);
    rot += step;

    px = x + Math.cos(rot) * innerRadius;
    py = y + Math.sin(rot) * innerRadius;
    ctx.lineTo(px, py);
    rot += step;
  }
  ctx.lineTo(x, y - outerRadius);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawIllumination() {
  const dots = [
    { rx: 0.5, ry: 0.45, c: '#ff3366' }, { rx: 0.42, ry: 0.48, c: '#ffcc00' }, { rx: 0.58, ry: 0.47, c: '#33ccff' },
    { rx: 0.48, ry: 0.54, c: '#33ff99' }, { rx: 0.38, ry: 0.56, c: '#ff9900' }, { rx: 0.62, ry: 0.55, c: '#cc33ff' },
    { rx: 0.52, ry: 0.62, c: '#ff3333' }, { rx: 0.32, ry: 0.64, c: '#ffff33' }, { rx: 0.68, ry: 0.63, c: '#33ffcc' },
    { rx: 0.45, ry: 0.68, c: '#ff66cc' }, { rx: 0.55, ry: 0.70, c: '#3399ff' }, { rx: 0.37, ry: 0.73, c: '#ffcc00' },
    { rx: 0.63, ry: 0.72, c: '#ff3300' }, { rx: 0.50, ry: 0.78, c: '#00ff66' }, { rx: 0.28, ry: 0.75, c: '#cc66ff' },
    { rx: 0.72, ry: 0.76, c: '#ffff00' }, { rx: 0.42, ry: 0.82, c: '#ff3366' }, { rx: 0.58, ry: 0.83, c: '#33ccff' }
  ];

  const animProgress = animState === 2 ? Math.min(animTime / 60, 1) : 1;

  ctx.save();
  for (let d of dots) {
    let tx = 0, ty = 140, tw = CANVAS_WIDTH, th = 1100;
    if (currentBgKey === 'fireplace') {
      tx = 100; ty = 180; tw = 600; th = 1050;
    } else if (currentBgKey === 'brick') {
      tx = -10; ty = 180; tw = 780; th = 1050;
    }

    const px = tx + tw * d.rx;
    const py = ty + th * d.ry;

    const pulse = 1 + Math.sin(animTime * 0.1 + (d.rx * 10)) * 0.3;
    const alpha = animProgress * (0.7 + Math.sin(animTime * 0.08 + (d.ry * 5)) * 0.3);

    ctx.shadowColor = d.c;
    ctx.shadowBlur = 15 * pulse;
    ctx.fillStyle = d.c;
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(px, py, (6 + Math.sin(animTime * 0.05) * 2) * animProgress, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

}

function drawGiftBox() {
  const giftImg = images['gift'];
  const gx = giftBoxRect.x;
  const gy = giftBoxRect.y;
  const gw = giftBoxRect.w;
  const gh = giftBoxRect.h;
  const cx = gx + gw / 2;
  const cy = gy + gh / 2;

  ctx.save();
  let scale = 1.0;
  if (animState === 3) {
    scale = 1.0 + Math.sin(animTime * 0.1) * 0.025;
  }

  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  if (giftImg && giftImg.complete && giftImg.naturalWidth > 0) {
    // Trace the two angled seams in the supplied square gift illustration.
    const lift = animState === 5 ? 1 : animState === 4 ? smooth(animTime / 42) : 0;
    ctx.save();
    ctx.scale(gw / 280, gh / 280);
    ctx.translate(-140, -140);
    const seam = 'M39 105 L88 138 L243 122';
    ctx.save();
    ctx.clip(new Path2D(seam + ' L239 231 L89 254 L42 213 Z'));
    ctx.drawImage(giftImg, 0, 0, 280, 280);
    ctx.restore();
    if (lift > 0) {
      ctx.fillStyle = '#fff3b0';
      ctx.shadowColor = '#ffb936';
      ctx.shadowBlur = 25;
      ctx.globalAlpha = Math.min(1, lift * 5);
      ctx.fill(new Path2D(seam + ' L190 98 Z'));
    }
    ctx.globalAlpha = 1 - lift;
    ctx.translate(-55 * lift, -165 * lift);
    ctx.rotate(-0.27 * lift);
    ctx.clip(new Path2D(seam + ' L245 82 L210 57 L195 26 L88 26 L63 70 L37 74 Z'));
    ctx.drawImage(giftImg, 0, 0, 280, 280);
    ctx.restore();
  }

  const sender = getSenderName();
  ctx.fillStyle = '#8b0000';
  ctx.font = 'bold 28px "Hiragino Kaku Gothic ProN", sans-serif';
  ctx.textAlign = 'center';
  ctx.rotate(-0.08);
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText(sender, gw * 0.08, gh * 0.18, gw * 0.32);

  ctx.restore();

  if (animState === 3) {
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(255,215,0,0.8)';
    ctx.shadowBlur = 8;
    if (!autoplay) ctx.fillText('🎁 プレゼントをタップ 🎁', cx, gy - 20);
    ctx.shadowBlur = 0;
  }
}

function drawLightPillarAndFireworks() {
  const cx = giftBoxRect.x + giftBoxRect.w / 2;
  const cy = giftBoxRect.y + giftBoxRect.h * 0.44;

  if (animState === 4) {
    const duration = 120;
    const progress = Math.min(animTime / duration, 1);

    ctx.save();
    ctx.globalAlpha = smooth(progress * 6) * (1 - smooth((progress - 0.7) / 0.3));
    const grad = ctx.createLinearGradient(cx - 80, 0, cx + 80, 0);
    grad.addColorStop(0, 'rgba(255, 230, 150, 0)');
    grad.addColorStop(0.3, 'rgba(255, 240, 180, 0.6)');
    grad.addColorStop(0.5, 'rgba(255, 255, 255, 0.9)');
    grad.addColorStop(0.7, 'rgba(255, 240, 180, 0.6)');
    grad.addColorStop(1, 'rgba(255, 230, 150, 0)');

    ctx.fillStyle = grad;
    const currentHeight = cy * smooth(progress * 2);
    ctx.fillRect(cx - 70, cy - currentHeight, 140, currentHeight);

    for (let i = 0; i < 4; i++) {
      fireworks.push({
        x: cx + (Math.random() * 60 - 30),
        y: cy - (Math.random() * currentHeight),
        vx: (Math.random() - 0.5) * 5,
        vy: -Math.random() * 8 - 4,
        size: Math.random() * 5 + 2,
        color: `hsl(${35 + Math.random() * 25}, 100%, 75%)`,
        alpha: 1,
        life: 40
      });
    }
    ctx.restore();

  }

  for (let i = fireworks.length - 1; i >= 0; i--) {
    let f = fireworks[i];
    f.x += f.vx;
    f.y += f.vy;
    f.vy += 0.08;
    f.life--;
    if (f.life <= 0) {
      fireworks.splice(i, 1);
      continue;
    }
    ctx.fillStyle = f.color;
    ctx.globalAlpha = Math.max(f.life / 50, 0);
    ctx.shadowColor = f.color;
    ctx.shadowBlur = 6;
    ctx.beginPath();
    ctx.arc(f.x, f.y, f.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
  }
}

function launchFireworks() {
  for (let k = 0; k < 3; k++) {
    const fx = CANVAS_WIDTH * (0.25 + k * 0.25) + (Math.random() * 60 - 30);
    const fy = 200 + Math.random() * 120;
    const hue = [35, 190, 340][k];

    for (let i = 0; i < 50; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = Math.random() * 6 + 2;
      fireworks.push({
        x: fx,
        y: fy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: Math.random() * 4 + 1.5,
        color: `hsl(${hue + Math.random() * 20}, 100%, 75%)`,
        life: Math.random() * 40 + 30
      });
    }
  }
}

function drawTextOverlays() {
  if (animState === 0) {
    const sender = getSenderName();
    ctx.save();
    ctx.textAlign = 'center';

    ctx.fillStyle = '#ffd700';
    ctx.font = 'bold 36px "Hiragino Kaku Gothic ProN", sans-serif';
    ctx.shadowColor = 'rgba(255, 215, 0, 0.7)';
    ctx.shadowBlur = 12;
    ctx.fillText(sender, CANVAS_WIDTH / 2, 160);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px "Hiragino Kaku Gothic ProN", sans-serif';
    ctx.shadowColor = 'rgba(0,0,0,0.8)';
    ctx.shadowBlur = 6;
    ctx.fillText('さんからクリスマスのサプライズが届きました🎄', CANVAS_WIDTH / 2, 210);
    ctx.restore();
  } else if (animState === 5) {
    const progress = Math.min(animTime / 60, 1);
    ctx.save();
    ctx.globalAlpha = progress;
    ctx.textAlign = 'center';

    ctx.fillStyle = '#ffdf6d';
    ctx.font = 'bold 44px "Hiragino Kaku Gothic ProN", sans-serif';
    ctx.shadowColor = 'rgba(255, 215, 0, 0.8)';
    ctx.shadowBlur = 15;
    ctx.fillText('メリークリスマス！', CANVAS_WIDTH / 2, 68);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 19px "Hiragino Kaku Gothic ProN", sans-serif';
    ctx.shadowColor = 'rgba(0,0,0,0.9)';
    ctx.shadowBlur = 8;

    const msgLines = getMessage().split('\n');
    if (msgLines.length > 2) msgLines.splice(1, Infinity, msgLines.slice(1).join(' '));
    msgLines.forEach((line, idx) => {
      ctx.fillText(line, CANVAS_WIDTH / 2, 104 + idx * 26, 680);
    });

    ctx.fillStyle = '#ffea9f';
    ctx.font = 'bold 26px "Hiragino Kaku Gothic ProN", sans-serif';
    ctx.shadowColor = 'rgba(212, 175, 55, 0.7)';
    ctx.shadowBlur = 10;
    ctx.fillText(`From: ${getSenderName()}`, CANVAS_WIDTH / 2, 166);

    ctx.restore();
  }
}

function lock(value) {
  document.querySelectorAll('button, input, textarea, select').forEach(el => el.disabled = value);
  document.getElementById('recordingStatus').classList.toggle('active', isRecording);
}

function startExport() {
  if (location.protocol === "file:") return alert("動画保存にはWebサーバー経由で開いてください。");
  if (isRecording) return;
  let stream;
  function finish() {
    stream?.getTracks().forEach(track => track.stop());
    isRecording = false;
    lock(false);
  }
  try {
    const mimeType = ['video/mp4;codecs=avc1.42E028', 'video/mp4', 'video/webm;codecs=vp8', 'video/webm']
      .find(type => MediaRecorder.isTypeSupported(type));
    if (!mimeType) throw Error();
    stream = canvas.captureStream(30);
    mediaRecorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 6000000 });
    recordedChunks = [];
    mediaRecorder.ondataavailable = e => {
      if (e.data.size) recordedChunks.push(e.data);
    };
    let failed = false;
    mediaRecorder.onerror = () => { failed = true; };
    mediaRecorder.onstop = () => {
      finish();
      if (failed || !recordedChunks.length) return alert('録画に失敗しました');
      const blob = new Blob(recordedChunks, { type: mimeType.split(';')[0] });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'christmas_card.' + (mimeType.includes('mp4') ? 'mp4' : 'webm');
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    };
    resetAnimation(true);
    isRecording = true;
    lock(true);
    mediaRecorder.start();
  } catch (error) {
    console.warn(error.message);
    finish();
    alert('このブラウザでは動画を保存できません。PNG保存をお試しください。');
  }
}

function captureImage() {
  if (location.protocol === "file:") return alert("画像保存にはWebサーバー経由で開いてください。");
  const dataURL = canvas.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = dataURL;
  a.download = `christmas_card_${getSenderName()}.png`;
  a.click();
}

preview.onclick = () => {
  resetAnimation(true);
  canvas.scrollIntoView({block: 'center'});
};
duration.onchange = () => resetAnimation();
lock(true);
loadAssets();
