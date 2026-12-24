const canvas = document.getElementById('cardCanvas');
const ctx = canvas.getContext('2d');

// キャンバス解像度設定（9:16縦長スマホ向け高解像度）
const CANVAS_WIDTH = 756;
const CANVAS_HEIGHT = 1344;
canvas.width = CANVAS_WIDTH;
canvas.height = CANVAS_HEIGHT;

// アセット定義（assets/ フォルダに画像を配置してください）
const assets = {
  tree: 'assets/tree-off.png',
  original: 'assets/tree.png',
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
const cardName = document.getElementById('cardName');
const senderName = document.getElementById('senderName');
cardName.value = senderName.value;
cardName.addEventListener('input', () => { senderName.value = cardName.value; });
senderName.addEventListener('input', () => { cardName.value = senderName.value; });
cardName.addEventListener('focus', () => cardName.select());
cardName.addEventListener('keydown', event => {
  if (!event.isComposing && event.key === 'Enter') cardName.blur();
});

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
  starProgress = animState === 0 ? 0 : animState === 1 ? smooth(t / 2) : 1;
  starPosition.x = starStart.x + (starTarget.x - starStart.x) * starProgress
    + Math.sin(starProgress * Math.PI * 3) * 72;
  starPosition.y = starStart.y + (starTarget.y - starStart.y) * starProgress;
  while (animState === 5 && bursts < 12 && t >= bursts * 0.113) {
    launchFirework(bursts++);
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
let bursts = 0;

// パーティクル＆エフェクト
let snowParticles = [];
let sparkles = [];
let fireworks = [];
const tree = { x:CANVAS_WIDTH / 2 - 300, y:180, w:600, h:1050 };
const starTarget = { x:CANVAS_WIDTH / 2, y:265 };
const starStart = { x:280, y:1110 };
let starPosition = { ...starStart };
let starProgress = 0;

// プレゼント箱の位置
const giftBoxRect = { x: 420, y: 1050, w: 220, h: 220 };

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
  for (const button of document.querySelectorAll('[data-bg]')) {
    button.setAttribute('aria-pressed', String(button.dataset.bg === key));
  }
  resetAnimation();
}

function resetAnimation(auto = false) {
  autoplay = auto;
  bursts = 0;
  startTime = performance.now();
  phaseStart = 0;
  animState = 0;
  animTime = 0;
  starProgress = 0;
  starPosition = { ...starStart };
  sparkles = [];
  fireworks = [];
  setupParticles();
}

canvas.addEventListener('pointerdown', (e) => {
  cardName.blur();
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

// Restore the trunk and wrapped stand from the 756 × 1344 original.
function drawTreeBase() {
  ctx.save();
  ctx.translate(tree.x + tree.w / 2, tree.y + tree.h - 75);
  ctx.scale(1, .23);
  const shadow = ctx.createRadialGradient(0, 0, 0, 0, 0, 184);
  shadow.addColorStop(0, '#080909ae');
  shadow.addColorStop(1, '#08090900');
  ctx.fillStyle = shadow;
  ctx.fillRect(-184, -184, 368, 368);
  ctx.restore();
  if (images.original.naturalWidth) {
    ctx.drawImage(images.original, 223, 1136, 282, 130,
      tree.x + tree.w / 2 - 114, tree.y + tree.h - 145, 228, 105);
  }
}

function animate() {
  ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  updateScene(performance.now());
  cardName.hidden = autoplay || animState !== 0;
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

  if (images.tree.naturalWidth) {
    drawTreeBase();
    ctx.drawImage(images.tree, tree.x, tree.y, tree.w, tree.h);
    if (animState > 0) drawIllumination();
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

    const glow = 15 + Math.sin(animTime * 0.08) * 6;
    drawGlowingStar(starPosition.x, starPosition.y, glow, 36);

    ctx.fillStyle = '#fff';
    ctx.font = 'bold 30px sans-serif';
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(255,215,0,0.8)';
    ctx.shadowBlur = 10;
    if (!autoplay) ctx.fillText('✨ 星をタップ ✨', starPosition.x, starPosition.y + 119);
    ctx.shadowBlur = 0;
  } else if (animState === 1) {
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

// Pre-render soft glows once, shared by the garlands and fireworks.
function glowSprite(color) {
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = 80;
  const g = sprite.getContext('2d');
  const light = g.createRadialGradient(40,40,0,40,40,40);
  light.addColorStop(0, '#fff');
  light.addColorStop(.08, '#fffce9');
  light.addColorStop(.15, color);
  light.addColorStop(.35, color + '66');
  light.addColorStop(1, color + '00');
  g.fillStyle = light;
  g.fillRect(0,0,80,80);
  return sprite;
}
const bulbs = ['#ffbf54','#ff455f','#69e5ff','#ffdf85','#76ffbf'].map(glowSprite);
const lights = [];
for (let row = 0; row < 10; row++) {
  const radius = 39 + row * 21;
  const count = 5 + row * 2;
  for (let i = 0; i < count; i++) {
    const x = 2 * i / (count - 1) - 1;
    lights.push({
      x: starTarget.x + radius * x,
      y: 343 + row * 76 + 38 * (1 - x*x) + 10 * Math.sin(i * 7 + row),
      sprite: bulbs[(i + row * 2) % bulbs.length]
    });
  }
}

// Draw ornaments independently so the branches stay fixed during the reveal.
function makeBauble(highlight, mid, shade) {
  const ball = document.createElement('canvas');
  ball.width = ball.height = 96;
  const g = ball.getContext('2d');
  g.fillStyle = '#c89d4a';
  g.fillRect(46, 0, 3, 17);
  g.fillRect(37, 13, 22, 10);
  const finish = g.createRadialGradient(34, 35, 1, 48, 54, 39);
  for (const [at, color] of [[0,'white'],[.13,highlight],[.45,mid],[.83,shade],[1,mid]]) {
    finish.addColorStop(at, color);
  }
  g.fillStyle = finish;
  g.beginPath();
  g.arc(48, 54, 38, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#ffffff88';
  g.beginPath();
  g.ellipse(31, 32, 9, 4, -.65, 0, Math.PI * 2);
  g.fill();
  return ball;
}

const ornaments = [
  makeBauble('#ffaca4','#d31530','#590414'),
  makeBauble('#fffbd3','#eab854','#815115'),
  makeBauble('#e5f9ff','#629ace','#12345a'),
  makeBauble('#ffffff','#fff3d9','#96775f')
];
const baubles = [];
for (let row = 0; row < 9; row++) {
  const count = 2 + Math.floor(row / 2);
  for (let n = 0; n < count; n++) {
    const x = (n + .5) * 2 / count - 1;
    baubles.push({
      x: starTarget.x + x * (61 + row * 21) + 12 * Math.sin(row * 5 + n),
      y: 403 + row * 76 + 27 * (1 - x*x) + 9 * Math.cos(row + n),
      size: 35 + row * 1.6 + 5 * Math.sin(n * 3 + row),
      sprite: ornaments[(row + n * 3) % ornaments.length]
    });
  }
}

function drawIllumination() {
  ctx.save();
  for (const ball of baubles) {
    const reveal = smooth((ball.y - starPosition.y) / 95);
    if (!reveal) continue;
    const size = ball.size * reveal;
    ctx.globalAlpha = reveal;
    ctx.drawImage(ball.sprite, ball.x-size/2, ball.y-size/2, size, size);
  }
  ctx.globalCompositeOperation = 'lighter';
  const clock = performance.now() / 320;
  for (const [i, light] of lights.entries()) {
    const reveal = smooth((light.y - starPosition.y + 14) / 84);
    if (!reveal) continue;
    const pulse = Math.sin(clock + i * 4.7);
    const r = 24 + 5 * pulse + 15 * (1 - reveal);
    ctx.globalAlpha = reveal * (.82 + .18 * pulse);
    ctx.drawImage(light.sprite, light.x-r, light.y-r, r*2, r*2);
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
  ctx.textAlign = 'center';
  ctx.rotate(-0.08);
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText(sender, gw * 0.08, gh * 0.23, gw * 0.35);

  ctx.restore();

  if (animState === 3) {
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 26px sans-serif';
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(255,215,0,0.8)';
    ctx.shadowBlur = 8;
    if (!autoplay) ctx.fillText('🎁 プレゼントをタップ 🎁', cx, gy - 20, 300);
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
    ctx.globalAlpha = Math.min(1, f.life / 24);
    if (f.sprite) {
      const r = f.size * 4;
      ctx.drawImage(f.sprite, f.x-r, f.y-r, r*2, r*2);
    } else {
      ctx.fillStyle = f.color;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

function launchFirework(k) {
  const fx = [142,606,330,525,200,635,115,460,255,590,164,410][k];
  const fy = [340,415,515,298,615,565,440,665,320,386,530,395][k];
  for (let i = 0; i < 50; i++) {
    const angle = i * Math.PI * 2 / 50;
    const speed = 3 + Math.random() * 4;
    fireworks.push({
      x: fx, y: fy,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 1,
      size: Math.random() * 3 + 3,
      sprite: bulbs[k % bulbs.length],
      life: Math.random() * 24 + 36
    });
  }
}

const displayFace = '"Hiragino Mincho ProN", "Yu Mincho", "Noto Serif CJK JP", serif';
const bodyFace = '"Hiragino Sans", "Yu Gothic", sans-serif';

// Center the visible ink, including the side bearings of full-width punctuation.
function cardLine(text, y, size, gold = false, suffix = '') {
  const font = 'bold ' + size + 'px ' + (gold ? displayFace : bodyFace);
  const plain = '400 31px ' + bodyFace;
  ctx.save();
  ctx.textAlign = 'left';
  ctx.font = font;
  const main = ctx.measureText(text);
  const suffixX = main.width + 6;
  ctx.font = plain;
  const right = suffix ? suffixX + ctx.measureText(suffix).actualBoundingBoxRight
                       : main.actualBoundingBoxRight;
  const left = -main.actualBoundingBoxLeft;
  const scale = Math.min(1, (CANVAS_WIDTH - 64) / Math.max(1, right - left));
  ctx.translate(CANVAS_WIDTH / 2, 0);
  ctx.scale(scale, 1);
  const x = -(left + right) / 2;
  ctx.font = font;
  ctx.lineJoin = 'round';
  ctx.lineWidth = gold ? 5 : 4;
  ctx.strokeStyle = 'rgba(14,13,25,.72)';
  ctx.shadowColor = '#050918';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 3;
  ctx.strokeText(text, x, y);
  ctx.shadowOffsetY = 0;
  ctx.shadowBlur = gold ? 9 : 0;
  ctx.shadowColor = '#ffaf3766';
  const foil = ctx.createLinearGradient(0, y-size, 0, y);
  foil.addColorStop(0, '#fff2b0');
  foil.addColorStop(.45, '#fffbe3');
  foil.addColorStop(1, '#ffc558');
  ctx.fillStyle = gold ? foil : '#fffdf7';
  ctx.fillText(text, x, y);
  if (suffix) {
    ctx.font = plain;
    ctx.shadowColor = '#050918';
    ctx.lineWidth = 3;
    ctx.strokeText(suffix, x + suffixX, y);
    ctx.fillStyle = '#fffdf7';
    ctx.fillText(suffix, x + suffixX, y);
  }
  ctx.restore();
}

function drawTextOverlays() {
  if (animState !== 0 && animState !== 5) return;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const intro = animState === 0;
  if (!intro) ctx.globalAlpha = Math.min(animTime / 60, 1);
  const veil = ctx.createLinearGradient(0, 0, 0, intro ? 365 : 510);
  veil.addColorStop(0, '#080d20a8');
  veil.addColorStop(.65, '#080d2055');
  veil.addColorStop(1, '#080d2000');
  ctx.fillStyle = veil;
  ctx.fillRect(0, 0, CANVAS_WIDTH, intro ? 365 : 510);

  if (intro) {
    if (document.activeElement !== cardName) cardLine(getSenderName(), 208, 68, true, 'さん');
    cardLine('からクリスマスのサプライズが届きました！', 268, 31);
  } else {
    cardLine('メリークリスマス！', 148, 68, true);
    const lines = getMessage().split('\n');
    if (lines.length > 2) lines.splice(1, Infinity, lines.slice(1).join(' '));
    lines.forEach((line, index) => cardLine(line, 205 + index * 46, 34));
    cardLine('From ' + getSenderName(), 398, 54, true);
  }
  ctx.restore();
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
    stream = canvas.captureStream(30);
    mediaRecorder = null;
    for (const mimeType of ['video/mp4;codecs=avc1.42E028', 'video/mp4', 'video/webm;codecs=vp8', 'video/webm', '']) {
      if (mimeType && !MediaRecorder.isTypeSupported(mimeType)) continue;
      try {
        mediaRecorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 6000000 });
        mediaRecorder.start();
        break;
      } catch {
        mediaRecorder = null;
      }
    }
    if (!mediaRecorder) throw Error('録画形式が見つかりません');
    recordedChunks = [];
    mediaRecorder.ondataavailable = e => {
      if (e.data.size) recordedChunks.push(e.data);
    };
    let failed = false;
    mediaRecorder.onerror = () => { failed = true; };
    mediaRecorder.onstop = () => {
      finish();
      if (failed || !recordedChunks.length) return alert('録画に失敗しました');
      const mimeType = (recordedChunks[0].type || mediaRecorder.mimeType || 'video/webm').split(';')[0];
      const blob = new Blob(recordedChunks, { type: mimeType });
      recordedChunks = [];
      const name = 'christmas_card.' + (mimeType.includes('mp4') ? 'mp4' : 'webm');
      if (android) return showMovie(blob, name);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    };
    resetAnimation(true);
    isRecording = true;
    lock(true);
    showCard();
  } catch (error) {
    console.warn(error.message);
    finish();
    alert('このブラウザでは動画を保存できません。PNG保存をお試しください。');
  }
}

const settings = document.getElementById('settings');
const menuToggle = document.querySelector('.kui-nav__toggle');
function bindSheet(dialog, trigger, closeButton) {
  function toggle(open) {
    document.body.dataset.navState = open ? 'expanded' : 'collapsed';
    trigger.setAttribute('aria-expanded', String(open));
    if (open) {
      dialog.showModal();
      dialog.scrollTop = 0;
    } else if (dialog.open) {
      dialog.close();
      if (!trigger.disabled) trigger.focus({preventScroll: true});
    }
  }
  trigger.onclick = () => toggle(true);
  closeButton.onclick = () => toggle(false);
  dialog.oncancel = event => {
    event.preventDefault();
    toggle(false);
  };
  dialog.onclick = event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientY < rect.top || event.clientX < rect.left || event.clientX > rect.right) toggle(false);
  };
  return toggle;
}
const setMenu = bindSheet(settings, menuToggle, document.getElementById('closeMenu'));
const saveSheet = document.getElementById('saveOptions');
const quickSave = document.getElementById('quickSave');
const setSave = bindSheet(saveSheet, quickSave, document.getElementById('closeSave'));
// Snapshot immediately. The later share tap must retain user activation.
const stillPreview = document.getElementById('stillPreview');
const download = document.getElementById('saveStill');
const share = document.getElementById('shareStill');
const imageStatus = document.getElementById('imageStatus');
let generation = 0;
let stillURL;
let stillFile;

const android = navigator.userAgentData?.platform === 'Android' || /Android/i.test(navigator.userAgent);
const androidHelp = '保存先は Chrome の右上の「︙」から「ダウンロード」を開いて確認できます。';
const moviePreview = document.getElementById('moviePreview');
const movieDownload = document.getElementById('downloadMovie');
const movieShare = document.getElementById('shareMovie');
const movieStatus = document.getElementById('movieStatus');
if (android) {
  saveSheet.classList.add('android');
  share.textContent = '画像を共有';
  download.textContent = '画像をダウンロード（PNG）';
}
function switchPanel(movie) {
  document.getElementById('saveTitle').textContent = movie ? '動画ができました' : 'カードを保存';
  document.getElementById('moviePanel').hidden = !movie;
  document.getElementById('stillPanel').hidden = movie;
}
function showMovie(blob, name) {
  switchPanel(true);
  moviePreview.src = movieDownload.href = URL.createObjectURL(blob);
  movieDownload.download = name;
  movieDownload.textContent = '動画をダウンロード（' + name.split('.').pop().toUpperCase() + '）';
  movieStatus.textContent = androidHelp;
  movieDownload.onclick = () => {
    movieStatus.textContent = '確認が出たら「ダウンロード」を押してください。' + androidHelp;
  };
  movieShare.hidden = true;
  setSave(true);
  try {
    const files = [new File([blob], name, { type: blob.type })];
    if (!navigator.share || !navigator.canShare?.({files})) return;
    movieShare.hidden = false;
    movieShare.onclick = async () => {
      try {
        await navigator.share({files});
      } catch (error) {
        if (error.name !== 'AbortError') movieStatus.textContent = '共有できませんでした。動画をダウンロードしてください。';
      }
    };
  } catch {
    // The download link remains available without file sharing.
  }
}
function releaseURL(url) {
  // Some download managers consume the URL after the sheet closes.
  if (url) setTimeout(() => URL.revokeObjectURL(url), 60000);
}
function clearMovie() {
  if (!moviePreview.hasAttribute('src')) return;
  moviePreview.pause();
  releaseURL(moviePreview.src);
  moviePreview.removeAttribute('src');
  moviePreview.load();
  movieDownload.removeAttribute('href');
  movieShare.onclick = null;
}

function clearImage() {
  generation++;
  releaseURL(stillURL);
  stillURL = stillFile = null;
  stillPreview.removeAttribute('src');
  download.removeAttribute('href');
  stillPreview.hidden = download.hidden = share.hidden = true;
}

function prepareImage() {
  switchPanel(false);
  clearImage();
  const id = generation;
  imageStatus.textContent = '画像を準備中…';
  document.getElementById('saveMovie').textContent = '動画を最初から保存（' + duration.value + '秒）';
  const timeout = setTimeout(() => {
    if (id !== generation || !saveSheet.open) return;
    imageStatus.textContent = '準備に時間がかかっています。一度閉じて、もう一度「保存」を押してください。';
  }, 8000);
  const failed = () => {
    clearTimeout(timeout);
    imageStatus.textContent = '画像を作成できませんでした。ChromeやSafariで公開ページを開き直してください。';
  };
  try {
    canvas.toBlob(blob => {
      clearTimeout(timeout);
      if (id !== generation || !saveSheet.open) return;
      if (!blob || !blob.size) return failed();
      const name = 'christmas_card_' + getSenderName() + '.png';
      stillURL = URL.createObjectURL(blob);
      stillPreview.src = download.href = stillURL;
      download.download = name;
      stillPreview.hidden = download.hidden = false;
      imageStatus.textContent = android ? androidHelp : '画像を長押しして保存することもできます。';
      try {
        if (!navigator.share || !navigator.canShare) return;
        stillFile = new File([blob], name, { type: 'image/png' });
        if (!navigator.canShare({ files: [stillFile] })) return;
        share.hidden = false;
        imageStatus.textContent = android ? androidHelp : 'iPhoneでは共有メニューで「画像を保存」を選んでください。';
      } catch {
        // File sharing may be unavailable in embedded browsers.
      }
    }, 'image/png');
  } catch {
    failed();
  }
}

download.onclick = () => {
  imageStatus.textContent = android ? androidHelp + ' 保存が始まらない場合は画像を長押ししてください。' : '保存が始まらない場合は、上の画像を長押ししてください。';
};
share.onclick = async () => {
  const id = generation;
  try {
    await navigator.share({files: [stillFile]});
  } catch (error) {
    if (id === generation && error.name !== 'AbortError') {
      imageStatus.textContent = '共有できませんでした。画像を長押しするか、PNGをダウンロードしてください。';
    }
  }
};
saveSheet.addEventListener('close', () => {
  if (!saveSheet.open) {
    clearMovie();
    clearImage();
  }
});
quickSave.addEventListener('click', prepareImage);
document.getElementById('captureBtn').onclick = () => {
  setMenu(false);
  setSave(true);
  prepareImage();
};
document.getElementById('saveMovie').onclick = () => {
  setSave(false);
  startExport();
};
for (const button of document.querySelectorAll('[data-bg]')) {
  button.onclick = () => changeBackground(button.dataset.bg);
}
zoom.oninput = () => document.getElementById('zoomValue').value = zoom.value + '倍';
function showCard() {
  setMenu(false);
  window.scrollTo(0, 0);
}
preview.onclick = () => {
  resetAnimation(true);
  showCard();
};
duration.onchange = () => resetAnimation();
lock(true);
loadAssets();
