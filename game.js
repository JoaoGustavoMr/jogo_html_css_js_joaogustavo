const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
let W = window.innerWidth;
let H = window.innerHeight;

function resizeCanvas() {
  W = window.innerWidth;
  H = window.innerHeight;
  canvas.width = W;
  canvas.height = H;
}
resizeCanvas();
window.addEventListener('resize', () => {
  resizeCanvas();
  if (state !== 'playing') initStars();
});

// ─── UTILS ───────────────────────────────────────────────────────────────────
const rnd = (a, b) => a + Math.random() * (b - a);
const rndInt = (a, b) => Math.floor(rnd(a, b + 1));
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// ─── STATE ───────────────────────────────────────────────────────────────────
let state = 'menu';
let score = 0, best = 0, frame = 0;
let shield = 100;
let speed = 2.2;
let keys = {};
let mouseX = W / 2, mouseY = H / 2;
let usingMouse = false;
let shakeT = 0;

// ─── STARS ───────────────────────────────────────────────────────────────────
let stars = [], nebulae = [];

function initStars() {
  stars = [];
  for (let i = 0; i < 220; i++) {
    stars.push({
      x: rnd(0, W), y: rnd(0, H),
      r: rnd(0.2, 1.8),
      spd: rnd(0.3, 2.2),
      bright: rnd(0.3, 1),
      twinkle: rnd(0, Math.PI * 2),
    });
  }
  nebulae = [];
  for (let i = 0; i < 5; i++) {
    nebulae.push({
      x: rnd(0, W), y: rnd(0, H),
      r: rnd(80, 180),
      color: ['#1a0033', '#001a33', '#0a001a', '#001a0a', '#1a1a00'][i % 5],
      spd: rnd(0.1, 0.4),
      alpha: rnd(0.15, 0.35),
    });
  }
}

// ─── ROCKET ──────────────────────────────────────────────────────────────────
const rocket = {
  x: W / 2, y: H - 120,
  vx: 0, vy: 0,
  w: 22, h: 48,
  thrustParticles: [],
  angle: 0,
  dead: false,
  invincible: 0,
  flash: 0,
};

// ─── OBSTACLES ───────────────────────────────────────────────────────────────
let asteroids = [], enemies = [], blackholes = [], bullets = [], collectibles = [];
let nextSpawn = 80, nextEnemy = 300, nextBH = 800, nextCollect = 200;

// ─── PARTICLES ───────────────────────────────────────────────────────────────
let particles = [];

function burst(x, y, color, n, spd, life = 1) {
  for (let i = 0; i < n; i++) {
    const a = rnd(0, Math.PI * 2);
    const s = rnd(spd * 0.3, spd);
    particles.push({ x, y, vx: Math.cos(a)*s, vy: Math.sin(a)*s,
      life, maxLife: life, decay: life / rnd(30, 60),
      r: rnd(1.5, 5), color });
  }
}

function thrustStream() {
  for (let i = 0; i < 3; i++) {
    const spread = rnd(-8, 8);
    const spd = rnd(3, 7);
    rocket.thrustParticles.push({
      x: rocket.x + spread * 0.4,
      y: rocket.y + rocket.h / 2 + 4,
      vx: spread * 0.08,
      vy: spd,
      life: 1,
      decay: rnd(0.04, 0.09),
      r: rnd(3, 7),
    });
  }
}

// ─── SPAWN HELPERS ────────────────────────────────────────────────────────────
function spawnAsteroid() {
  const size = rnd(14, 38);
  const x = rnd(size, W - size);
  const vx = rnd(-1.2, 1.2);
  const vy = rnd(speed * 0.6, speed * 1.6);
  const pts = [];
  const n = rndInt(7, 11);
  for (let i = 0; i < n; i++) {
    const a = (Math.PI * 2 / n) * i + rnd(-0.3, 0.3);
    const r2 = size * rnd(0.65, 1.1);
    pts.push({ x: Math.cos(a) * r2, y: Math.sin(a) * r2 });
  }
  asteroids.push({ x, y: -size - 10, vx, vy, r: size, pts,
    rot: 0, rotSpd: rnd(-0.025, 0.025),
    color: ['#6b6b7b','#7a6a5a','#5a5a6b','#8a7a6a'][rndInt(0,3)] });
}

function spawnEnemy() {
  const side = Math.random() > 0.5 ? 1 : -1;
  const x = side === 1 ? -30 : W + 30;
  const y = rnd(H * 0.05, H * 0.5);
  const tx = rnd(W * 0.2, W * 0.8);
  const ty = rnd(H * 0.3, H * 0.7);
  const spd = rnd(1.8, 3.2);
  const ang = Math.atan2(ty - y, tx - x);
  enemies.push({ x, y, vx: Math.cos(ang)*spd, vy: Math.sin(ang)*spd,
    r: 18, rot: ang, shootCd: rndInt(40, 100), hp: 2, color: '#ff4444' });
}

function spawnBlackhole() {
  const x = rnd(60, W - 60);
  blackholes.push({ x, y: -80, vy: rnd(0.4, 0.9), r: 38, angle: 0, pullRadius: 110 });
}

function spawnCollectible() {
  const x = rnd(20, W - 20);
  collectibles.push({ x, y: -20, vy: rnd(1.2, 2.2), r: 10, pulse: rnd(0, Math.PI * 2) });
}

function enemyShoot(e) {
  const ang = Math.atan2(rocket.y - e.y, rocket.x - e.x);
  bullets.push({ x: e.x, y: e.y, vx: Math.cos(ang)*4.5, vy: Math.sin(ang)*4.5, r: 4 });
}

// ─── DRAW ─────────────────────────────────────────────────────────────────────
function drawBackground() {
  ctx.fillStyle = '#02040a';
  ctx.fillRect(0, 0, W, H);

  for (const n of nebulae) {
    ctx.save();
    ctx.globalAlpha = n.alpha;
    ctx.beginPath();
    ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
    const g2 = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, n.r);
    g2.addColorStop(0, n.color);
    g2.addColorStop(1, 'transparent');
    ctx.fillStyle = g2;
    ctx.fill();
    ctx.restore();
    n.y += n.spd;
    if (n.y > H + n.r) { n.y = -n.r; n.x = rnd(0, W); }
  }

  const t = frame * 0.02;
  for (const s of stars) {
    s.y += s.spd * (speed / 2.2) * 0.5;
    if (s.y > H + 2) { s.y = -2; s.x = rnd(0, W); }
    const twinkle = 0.5 + 0.5 * Math.sin(t * s.spd + s.twinkle);
    ctx.save();
    ctx.globalAlpha = s.bright * (0.5 + 0.5 * twinkle);
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  ctx.globalAlpha = 0.12;
  const pg = ctx.createRadialGradient(340, 200, 0, 340, 200, 90);
  pg.addColorStop(0, '#4488ff');
  pg.addColorStop(0.6, '#224488');
  pg.addColorStop(1, 'transparent');
  ctx.fillStyle = pg;
  ctx.beginPath(); ctx.arc(340, 200, 90, 0, Math.PI*2); ctx.fill();
  ctx.restore();
}

function drawAsteroid(a) {
  ctx.save();
  ctx.translate(a.x, a.y);
  ctx.rotate(a.rot);
  ctx.beginPath();
  ctx.moveTo(a.pts[0].x, a.pts[0].y);
  for (let i = 1; i < a.pts.length; i++) ctx.lineTo(a.pts[i].x, a.pts[i].y);
  ctx.closePath();
  const ag = ctx.createRadialGradient(-a.r*0.3, -a.r*0.3, 0, 0, 0, a.r);
  ag.addColorStop(0, '#a09090');
  ag.addColorStop(1, a.color);
  ctx.fillStyle = ag; ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.08)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.beginPath(); ctx.arc(a.r*0.2, -a.r*0.2, a.r*0.18, 0, Math.PI*2); ctx.fill();
  ctx.beginPath(); ctx.arc(-a.r*0.35, a.r*0.1, a.r*0.12, 0, Math.PI*2); ctx.fill();
  ctx.restore();
}

function drawEnemy(e) {
  ctx.save();
  ctx.translate(e.x, e.y);
  ctx.rotate(e.rot + Math.PI / 2);
  ctx.shadowColor = '#ff4444'; ctx.shadowBlur = 20;
  ctx.beginPath();
  ctx.moveTo(0,-22); ctx.lineTo(14,12); ctx.lineTo(0,6); ctx.lineTo(-14,12);
  ctx.closePath();
  const eg = ctx.createLinearGradient(0,-22,0,12);
  eg.addColorStop(0,'#ff6666'); eg.addColorStop(1,'#880000');
  ctx.fillStyle = eg; ctx.fill();
  ctx.fillStyle = '#cc2222';
  ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(-22,18); ctx.lineTo(-10,8); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(22,18); ctx.lineTo(10,8); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffaa00'; ctx.shadowColor = '#ffaa00'; ctx.shadowBlur = 15;
  ctx.beginPath(); ctx.arc(0,10,4,0,Math.PI*2); ctx.fill();
  ctx.restore();
}

function drawBlackhole(bh) {
  ctx.save();
  ctx.translate(bh.x, bh.y);
  bh.angle += 0.03;
  for (let i = 3; i >= 0; i--) {
    ctx.globalAlpha = 0.04 + i * 0.02;
    ctx.strokeStyle = `hsl(${270+i*20},80%,60%)`;
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(0, 0, bh.pullRadius - i*15, 0, Math.PI*2); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.save();
  ctx.rotate(bh.angle);
  for (let i = 0; i < 3; i++) {
    const rr = bh.r + 8 + i*6;
    ctx.globalAlpha = 0.6 - i * 0.15;
    ctx.strokeStyle = `hsl(${270+i*30},100%,${60+i*10}%)`;
    ctx.lineWidth = 3 - i;
    ctx.shadowColor = `hsl(${270+i*30},100%,60%)`; ctx.shadowBlur = 12;
    ctx.beginPath(); ctx.arc(0,0,rr,0,Math.PI*1.7); ctx.stroke();
    ctx.save(); ctx.rotate(Math.PI); ctx.globalAlpha = (0.6-i*0.15)*0.5;
    ctx.beginPath(); ctx.arc(0,0,rr,0,Math.PI*0.9); ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
  ctx.globalAlpha = 1; ctx.shadowColor = '#9933ff'; ctx.shadowBlur = 30;
  const cg = ctx.createRadialGradient(0,0,0,0,0,bh.r);
  cg.addColorStop(0,'#000'); cg.addColorStop(0.7,'#110022'); cg.addColorStop(1,'#220044');
  ctx.fillStyle = cg;
  ctx.beginPath(); ctx.arc(0,0,bh.r,0,Math.PI*2); ctx.fill();
  ctx.restore();
}

function drawBullet(b) {
  ctx.save();
  ctx.shadowColor = '#ff6600'; ctx.shadowBlur = 12;
  const bg = ctx.createRadialGradient(b.x,b.y,0,b.x,b.y,b.r*2);
  bg.addColorStop(0,'#ffcc00'); bg.addColorStop(1,'transparent');
  ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(b.x,b.y,b.r*2,0,Math.PI*2); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(b.x,b.y,b.r,0,Math.PI*2); ctx.fill();
  ctx.restore();
}

function drawCollectible(c) {
  const p = 0.5 + 0.5 * Math.sin(c.pulse);
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.shadowColor = '#00ffaa'; ctx.shadowBlur = 20 + p*10;
  ctx.beginPath();
  ctx.moveTo(0,-c.r*1.3); ctx.lineTo(c.r,0); ctx.lineTo(0,c.r*1.1); ctx.lineTo(-c.r,0);
  ctx.closePath();
  const cg = ctx.createLinearGradient(0,-c.r,0,c.r);
  cg.addColorStop(0,'#00ffcc'); cg.addColorStop(0.5,'#00ff88'); cg.addColorStop(1,'#00aa55');
  ctx.fillStyle = cg; ctx.fill();
  ctx.restore();
}

function drawRocket() {
  if (rocket.dead) return;
  if (rocket.invincible > 0 && Math.floor(rocket.invincible/5) % 2 === 0) return;

  ctx.save();
  ctx.translate(rocket.x, rocket.y);
  ctx.rotate(rocket.angle);

  if (state === 'playing') {
    const eg = ctx.createRadialGradient(0,28,0,0,28,30);
    eg.addColorStop(0,'rgba(100,160,255,0.6)'); eg.addColorStop(1,'transparent');
    ctx.fillStyle = eg;
    ctx.beginPath(); ctx.arc(0,28,30,0,Math.PI*2); ctx.fill();
  }

  ctx.shadowColor = '#64b4ff'; ctx.shadowBlur = 16;
  const bg = ctx.createLinearGradient(-11,-24,11,24);
  bg.addColorStop(0,'#dde8ff'); bg.addColorStop(0.4,'#a0b8e8'); bg.addColorStop(1,'#5070b0');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.moveTo(0,-rocket.h/2);
  ctx.bezierCurveTo(rocket.w/2,-rocket.h/4, rocket.w/2,rocket.h/4, rocket.w/2-4,rocket.h/2);
  ctx.lineTo(-(rocket.w/2-4),rocket.h/2);
  ctx.bezierCurveTo(-rocket.w/2,rocket.h/4, -rocket.w/2,-rocket.h/4, 0,-rocket.h/2);
  ctx.closePath(); ctx.fill();

  ctx.fillStyle = 'rgba(100,180,255,0.4)';
  ctx.fillRect(-4,-8,8,16);

  ctx.shadowColor = '#ffffff'; ctx.shadowBlur = 12;
  const wg = ctx.createRadialGradient(-2,-10,1,0,-10,7);
  wg.addColorStop(0,'#ffffff'); wg.addColorStop(0.5,'#88ccff'); wg.addColorStop(1,'#224488');
  ctx.fillStyle = wg;
  ctx.beginPath(); ctx.arc(0,-10,7,0,Math.PI*2); ctx.fill();

  ctx.shadowBlur = 4; ctx.fillStyle = '#5070b0';
  ctx.beginPath();
  ctx.moveTo(-rocket.w/2+4,rocket.h/2-10); ctx.lineTo(-rocket.w/2-12,rocket.h/2+4); ctx.lineTo(-rocket.w/2+4,rocket.h/2+4);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(rocket.w/2-4,rocket.h/2-10); ctx.lineTo(rocket.w/2+12,rocket.h/2+4); ctx.lineTo(rocket.w/2-4,rocket.h/2+4);
  ctx.closePath(); ctx.fill();

  ctx.fillStyle = '#334466';
  ctx.fillRect(-6,rocket.h/2,12,6);

  if (rocket.flash > 0) {
    ctx.globalAlpha = rocket.flash / 10;
    ctx.fillStyle = '#ff4444';
    ctx.beginPath(); ctx.arc(0,0,34,0,Math.PI*2); ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function drawThrustParticles() {
  for (let i = rocket.thrustParticles.length - 1; i >= 0; i--) {
    const p = rocket.thrustParticles[i];
    p.x += p.vx; p.y += p.vy; p.life -= p.decay;
    if (p.life <= 0) { rocket.thrustParticles.splice(i,1); continue; }
    ctx.save();
    ctx.globalAlpha = p.life * 0.7;
    ctx.shadowColor = p.life > 0.6 ? '#ffffff' : '#4488ff'; ctx.shadowBlur = 8;
    ctx.fillStyle = p.life > 0.6 ? '#ffffff' : p.life > 0.3 ? '#88aaff' : '#224488';
    ctx.beginPath(); ctx.arc(p.x,p.y,p.r*p.life,0,Math.PI*2); ctx.fill();
    ctx.restore();
  }
}

function drawParticles() {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx; p.y += p.vy; p.vx *= 0.94; p.vy *= 0.94; p.life -= p.decay;
    if (p.life <= 0) { particles.splice(i,1); continue; }
    ctx.save();
    ctx.globalAlpha = p.life;
    ctx.shadowColor = p.color; ctx.shadowBlur = 8; ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x,p.y,p.r*p.life,0,Math.PI*2); ctx.fill();
    ctx.restore();
  }
}

// ─── DESTRUCTION ZONE ─────────────────────────────────────────────────────────
let zoneY = H + 60;
const warningEl = document.getElementById('zone-warning');

function drawZone() {
  const zy = zoneY;
  ctx.save();
  const pulse = 0.5 + 0.5 * Math.sin(frame * 0.08);
  ctx.fillStyle = `rgba(255,30,30,${0.07+pulse*0.05})`;
  ctx.fillRect(0, zy, W, H - zy);
  for (let x = 0; x < W; x += 4) {
    const h2 = 6 + Math.sin(frame*0.15+x*0.15)*5 + Math.sin(frame*0.09+x*0.08)*4;
    const fire = ctx.createLinearGradient(x, zy-h2, x, zy+4);
    fire.addColorStop(0,'transparent');
    fire.addColorStop(0.4,`rgba(255,100,0,${0.5+pulse*0.3})`);
    fire.addColorStop(1,`rgba(255,30,0,${0.7+pulse*0.2})`);
    ctx.fillStyle = fire;
    ctx.fillRect(x, zy-h2, 4, h2+4);
  }
  ctx.fillStyle = `rgba(200,0,0,${0.18+pulse*0.08})`;
  ctx.fillRect(0, zy+2, W, H);
  ctx.strokeStyle = `rgba(255,60,0,${0.8+pulse*0.2})`;
  ctx.lineWidth = 2; ctx.shadowColor = '#ff3300'; ctx.shadowBlur = 12;
  ctx.beginPath(); ctx.moveTo(0,zy); ctx.lineTo(W,zy); ctx.stroke();
  ctx.restore();

  const distToZone = rocket.y - zy;
  warningEl.style.opacity = (distToZone < 180 && state === 'playing')
    ? `${clamp((180-distToZone)/180, 0, 1)}` : '0';
}

// ─── HIT / DIE ────────────────────────────────────────────────────────────────
function hitRocket(dmg = 30) {
  if (rocket.invincible > 0) return;
  shield -= dmg; rocket.invincible = 70; rocket.flash = 10; shakeT = 16;
  updateShieldUI();
  if (shield <= 0) { shield = 0; updateShieldUI(); die(); }
}

function updateShieldUI() {
  const pct = Math.max(0, shield);
  document.getElementById('shieldFill').style.width = pct + '%';
  document.getElementById('shieldPct').textContent = Math.floor(pct) + '%';
  const fill = document.getElementById('shieldFill');
  if (pct > 60) fill.style.background = 'linear-gradient(90deg,#00b4d8,#90e0ef)';
  else if (pct > 30) fill.style.background = 'linear-gradient(90deg,#ffa500,#ffcc00)';
  else fill.style.background = 'linear-gradient(90deg,#ff2200,#ff6600)';
}

function die() {
  rocket.dead = true; state = 'dead';
  burst(rocket.x, rocket.y, '#ff6600', 40, 8);
  burst(rocket.x, rocket.y, '#ffcc00', 25, 5);
  burst(rocket.x, rocket.y, '#ffffff', 15, 10);
  if (score > best) best = score;
  document.getElementById('bestEl').textContent = best;
  setTimeout(() => {
    document.querySelector('.ov-eyebrow').textContent = '— MISSÃO FALHOU —';
    document.querySelector('.ov-title').innerHTML = 'FOGUETE<br><span>DESTRUÍDO</span>';
    document.querySelector('.ov-title').style.fontSize = '46px';
    document.querySelector('.ov-sub').innerHTML =
      `<div class="score-display">${score}</div><div class="score-best">RECORDE: ${best}</div>`;
    document.getElementById('btnPlay').textContent = 'TENTAR NOVAMENTE';
    document.getElementById('overlay').classList.remove('hidden');
  }, 900);
}

// ─── UPDATE ───────────────────────────────────────────────────────────────────
function update() {
  frame++;
  score = Math.floor(frame * 0.4 * (speed / 2.2));
  document.getElementById('scoreEl').textContent = score;

  speed = Math.min(2.2 + frame * 0.00055, 7.5);

  const pressure = Math.sin(frame * 0.0035) * 0.5 + 0.5;
  const targetZoneY = H * 0.62 + pressure * (H * 0.32);
  zoneY = lerp(zoneY, targetZoneY, 0.004);

  let targetX = rocket.x, targetY = rocket.y;
  if (usingMouse) {
    targetX = mouseX; targetY = mouseY;
  } else {
    if (keys['ArrowLeft']  || keys['a'] || keys['A']) targetX -= 5;
    if (keys['ArrowRight'] || keys['d'] || keys['D']) targetX += 5;
    if (keys['ArrowUp']    || keys['w'] || keys['W']) targetY -= 5;
    if (keys['ArrowDown']  || keys['s'] || keys['S']) targetY += 5;
  }

  const dx = targetX - rocket.x, dy = targetY - rocket.y;
  rocket.vx = lerp(rocket.vx, dx * (usingMouse ? 0.12 : 1), usingMouse ? 0.18 : 0.28);
  rocket.vy = lerp(rocket.vy || 0, dy * (usingMouse ? 0.12 : 1), usingMouse ? 0.18 : 0.28);
  rocket.x = clamp(rocket.x + rocket.vx, 20, W - 20);
  rocket.y = clamp(rocket.y + rocket.vy, 20, H - 20);
  rocket.angle = clamp(rocket.vx * 0.04, -0.35, 0.35);

  if (rocket.flash > 0) rocket.flash--;
  if (rocket.invincible > 0) rocket.invincible--;
  if (shakeT > 0) shakeT--;
  if (frame % 2 === 0) thrustStream();

  // Asteroids
  if (frame > nextSpawn) {
    spawnAsteroid();
    nextSpawn = frame + rnd(35,80) * Math.max(0.5, 2.2/speed);
  }
  for (let i = asteroids.length-1; i >= 0; i--) {
    const a = asteroids[i];
    a.x += a.vx; a.y += a.vy * (speed/2.2); a.rot += a.rotSpd;
    if (a.y > H+60) { asteroids.splice(i,1); continue; }
    if (dist(rocket,a) < a.r*0.8+11) {
      hitRocket(25); burst(rocket.x,rocket.y,'#ff8833',12,4); burst(a.x,a.y,a.color,10,3);
      asteroids.splice(i,1);
    }
  }

  // Enemies
  if (frame > nextEnemy) { spawnEnemy(); nextEnemy = frame + rnd(120,260); }
  for (let i = enemies.length-1; i >= 0; i--) {
    const e = enemies[i];
    e.x += e.vx; e.y += e.vy;
    e.rot = Math.atan2(rocket.y-e.y, rocket.x-e.x) - Math.PI/2;
    if (--e.shootCd <= 0) { enemyShoot(e); e.shootCd = rndInt(55,120); }
    if (e.x<-60||e.x>W+60||e.y>H+60||e.y<-60) { enemies.splice(i,1); continue; }
    if (dist(rocket,e) < e.r*0.8+11) {
      hitRocket(35); burst(e.x,e.y,'#ff2200',18,6); enemies.splice(i,1);
    }
  }

  // Bullets
  for (let i = bullets.length-1; i >= 0; i--) {
    const b = bullets[i];
    b.x += b.vx; b.y += b.vy;
    if (b.x<0||b.x>W||b.y<0||b.y>H) { bullets.splice(i,1); continue; }
    if (dist(rocket,b) < b.r+11) {
      hitRocket(18); burst(b.x,b.y,'#ff8800',8,3); bullets.splice(i,1);
    }
  }

  // Black holes
  if (frame > nextBH) { spawnBlackhole(); nextBH = frame + rnd(400,700); }
  for (let i = blackholes.length-1; i >= 0; i--) {
    const bh = blackholes[i];
    bh.y += bh.vy;
    if (bh.y > H+100) { blackholes.splice(i,1); continue; }
    const d = dist(rocket,bh);
    if (d < bh.pullRadius) {
      const ang = Math.atan2(bh.y-rocket.y, bh.x-rocket.x);
      rocket.vx += Math.cos(ang) * (1 - d/bh.pullRadius) * 1.8;
      if (d < bh.r+12) { hitRocket(50); burst(rocket.x,rocket.y,'#aa00ff',20,7); }
    }
  }

  // Collectibles
  if (frame > nextCollect) { spawnCollectible(); nextCollect = frame + rnd(150,300); }
  for (let i = collectibles.length-1; i >= 0; i--) {
    const c = collectibles[i];
    c.y += c.vy; c.pulse += 0.08;
    if (c.y > H+30) { collectibles.splice(i,1); continue; }
    if (dist(rocket,c) < c.r+14) {
      shield = Math.min(100, shield+20); updateShieldUI();
      burst(c.x,c.y,'#00ffaa',16,4); collectibles.splice(i,1);
    }
  }

  if (rocket.y > zoneY - 10) hitRocket(60);
}

// ─── DRAW LOOP ────────────────────────────────────────────────────────────────
function draw() {
  ctx.save();
  if (shakeT > 0) {
    ctx.translate((Math.random()-0.5)*shakeT*0.9, (Math.random()-0.5)*shakeT*0.9);
  }
  drawBackground();
  drawZone();
  for (const a of asteroids) drawAsteroid(a);
  for (const bh of blackholes) drawBlackhole(bh);
  for (const e of enemies) drawEnemy(e);
  for (const b of bullets) drawBullet(b);
  for (const c of collectibles) drawCollectible(c);
  drawThrustParticles();
  drawParticles();
  drawRocket();
  ctx.restore();
}

function loop() {
  if (state === 'playing') update();
  draw();
  requestAnimationFrame(loop);
}

// ─── INPUT ────────────────────────────────────────────────────────────────────
document.addEventListener('keydown', e => { keys[e.key] = true; usingMouse = false; });
document.addEventListener('keyup',   e => { keys[e.key] = false; });

canvas.addEventListener('mousemove', e => {
  const r = canvas.getBoundingClientRect();
  mouseX = (e.clientX - r.left) * (W / r.width);
  mouseY = (e.clientY - r.top)  * (H / r.height);
  usingMouse = true;
});

canvas.addEventListener('touchmove', e => {
  e.preventDefault();
  const r = canvas.getBoundingClientRect();
  mouseX = (e.touches[0].clientX - r.left) * (W / r.width);
  mouseY = (e.touches[0].clientY - r.top)  * (H / r.height);
  usingMouse = true;
}, { passive: false });

// ─── START ────────────────────────────────────────────────────────────────────
function startGame() {
  frame = 0; score = 0; shield = 100; speed = 2.2;
  rocket.x = W/2; rocket.y = H - 120;
  rocket.vx = 0; rocket.vy = 0; rocket.dead = false;
  rocket.invincible = 0; rocket.flash = 0; rocket.angle = 0;
  rocket.thrustParticles = [];
  asteroids = []; enemies = []; blackholes = []; bullets = []; collectibles = []; particles = [];
  zoneY = H + 60;
  nextSpawn = 80; nextEnemy = 300; nextBH = 800; nextCollect = 200;
  shakeT = 0; usingMouse = false;
  updateShieldUI();
  document.getElementById('scoreEl').textContent = '0';
  document.getElementById('overlay').classList.add('hidden');
  state = 'playing';
}

document.getElementById('btnPlay').addEventListener('click', startGame);

// ─── FULLSCREEN ───────────────────────────────────────────────────────────────
document.getElementById('btnFS').addEventListener('click', () => {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen();
    document.getElementById('btnFS').textContent = '✕ SAIR';
  } else {
    document.exitFullscreen();
    document.getElementById('btnFS').textContent = '⛶ TELA CHEIA';
  }
});
document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement)
    document.getElementById('btnFS').textContent = '⛶ TELA CHEIA';
});

initStars();
loop();
