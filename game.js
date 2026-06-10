const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const healthText = document.getElementById("healthText");
const weaponText = document.getElementById("weaponText");
const scoreText = document.getElementById("scoreText");
const waveText = document.getElementById("waveText");
const messagePanel = document.getElementById("messagePanel");
const startButton = document.getElementById("startButton");
const attackButton = document.getElementById("attackButton");

const W = canvas.width;
const H = canvas.height;
const keys = new Set();
const moveButtons = new Map([
  ["up", "ArrowUp"],
  ["left", "ArrowLeft"],
  ["down", "ArrowDown"],
  ["right", "ArrowRight"],
]);

let player;
let ninjas;
let pickups;
let bullets;
let sparks;
let stars;
let score;
let wave;
let running;
let lastTime;
let spawnTimer;

const weapons = {
  Claws: { range: 54, damage: 22, cooldown: 420, color: "#f7e6b1", ammo: Infinity },
  Knife: { range: 76, damage: 34, cooldown: 330, color: "#ccd7df", ammo: 18 },
  Sword: { range: 106, damage: 48, cooldown: 450, color: "#9bd9ff", ammo: 14 },
  Gun: { range: 380, damage: 38, cooldown: 260, color: "#ffd86b", ammo: 24 },
};

function resetGame() {
  player = {
    x: W / 2,
    y: H / 2,
    r: 26,
    speed: 230,
    health: 120,
    direction: 0,
    weapon: "Claws",
    ammo: Infinity,
    lastAttack: -999,
    hurtFlash: 0,
    grace: 2.2,
  };

  ninjas = [];
  pickups = [];
  bullets = [];
  sparks = [];
  score = 0;
  wave = 1;
  spawnTimer = 0;
  lastTime = performance.now();
  running = true;
  messagePanel.classList.add("hidden");
  spawnWave();
  updateHud();
  requestAnimationFrame(loop);
}

function spawnWave() {
  const count = 3 + wave * 2;
  for (let i = 0; i < count; i += 1) {
    ninjas.push(makeNinja());
  }
  if (pickups.length < 4) {
    spawnPickup();
  }
}

function makeNinja() {
  const side = Math.floor(Math.random() * 4);
  const margin = 38;
  const pos = [
    { x: Math.random() * W, y: -margin },
    { x: W + margin, y: Math.random() * H },
    { x: Math.random() * W, y: H + margin },
    { x: -margin, y: Math.random() * H },
  ][side];

  return {
    x: pos.x,
    y: pos.y,
    r: 18,
    health: 52 + wave * 7,
    speed: 62 + wave * 6 + Math.random() * 16,
    attackCooldown: 0,
    wobble: Math.random() * Math.PI * 2,
  };
}

function spawnPickup() {
  const names = ["Knife", "Sword", "Gun"];
  const name = names[Math.floor(Math.random() * names.length)];
  pickups.push({
    name,
    x: 70 + Math.random() * (W - 140),
    y: 86 + Math.random() * (H - 150),
    r: 18,
    bob: Math.random() * Math.PI * 2,
  });
}

function loop(now) {
  if (!running) {
    return;
  }

  const dt = Math.min((now - lastTime) / 1000, 0.033);
  lastTime = now;

  update(dt, now);
  draw(now);

  if (running) {
    requestAnimationFrame(loop);
  }
}

function update(dt, now) {
  let vx = 0;
  let vy = 0;

  if (keys.has("ArrowLeft") || keys.has("a")) vx -= 1;
  if (keys.has("ArrowRight") || keys.has("d")) vx += 1;
  if (keys.has("ArrowUp") || keys.has("w")) vy -= 1;
  if (keys.has("ArrowDown") || keys.has("s")) vy += 1;

  if (vx || vy) {
    const len = Math.hypot(vx, vy);
    vx /= len;
    vy /= len;
    player.x += vx * player.speed * dt;
    player.y += vy * player.speed * dt;
    player.direction = Math.atan2(vy, vx);
  }

  player.x = clamp(player.x, player.r + 8, W - player.r - 8);
  player.y = clamp(player.y, 72, H - player.r - 8);
  player.hurtFlash = Math.max(0, player.hurtFlash - dt);
  player.grace = Math.max(0, player.grace - dt);

  for (const pickup of pickups) {
    pickup.bob += dt * 4;
  }

  collectPickups();
  updateNinjas(dt);
  updateBullets(dt);
  updateSparks(dt);

  spawnTimer -= dt;
  if (spawnTimer <= 0 && ninjas.length < Math.min(7 + wave, 15)) {
    ninjas.push(makeNinja());
    spawnTimer = Math.max(1.1, 2.4 - wave * 0.08);
  }

  if (ninjas.length === 0) {
    wave += 1;
    player.health = Math.min(120, player.health + 16);
    spawnWave();
  }

  if (pickups.length < 2 && Math.random() < dt * 0.55) {
    spawnPickup();
  }

  if (player.health <= 0) {
    endGame();
  }

  updateHud();
}

function updateNinjas(dt) {
  for (const ninja of ninjas) {
    const dx = player.x - ninja.x;
    const dy = player.y - ninja.y;
    const distance = Math.hypot(dx, dy) || 1;
    const sidestep = Math.sin(performance.now() / 350 + ninja.wobble) * 0.45;
    const nx = dx / distance;
    const ny = dy / distance;
    const sx = -ny * sidestep;
    const sy = nx * sidestep;

    ninja.x += (nx + sx) * ninja.speed * dt;
    ninja.y += (ny + sy) * ninja.speed * dt;
    ninja.attackCooldown -= dt;

    if (distance < player.r + ninja.r + 4 && ninja.attackCooldown <= 0 && player.grace <= 0) {
      player.health -= 6;
      player.hurtFlash = 0.16;
      ninja.attackCooldown = 0.85;
      pushSpark(player.x, player.y, "#ff6b5e", 8);
    }
  }
}

function updateBullets(dt) {
  for (const bullet of bullets) {
    bullet.x += bullet.vx * dt;
    bullet.y += bullet.vy * dt;
    bullet.life -= dt;

    for (const ninja of ninjas) {
      if (!bullet.hit && distance(bullet, ninja) < ninja.r + 6) {
        bullet.hit = true;
        ninja.health -= bullet.damage;
        pushSpark(ninja.x, ninja.y, "#ffd86b", 10);
      }
    }
  }

  bullets = bullets.filter((bullet) => {
    return !bullet.hit && bullet.life > 0 && bullet.x > -20 && bullet.x < W + 20 && bullet.y > -20 && bullet.y < H + 20;
  });

  removeDefeatedNinjas();
}

function updateSparks(dt) {
  for (const spark of sparks) {
    spark.x += spark.vx * dt;
    spark.y += spark.vy * dt;
    spark.life -= dt;
  }

  sparks = sparks.filter((spark) => spark.life > 0);
}

function collectPickups() {
  pickups = pickups.filter((pickup) => {
    if (distance(player, pickup) > player.r + pickup.r) {
      return true;
    }

    player.weapon = pickup.name;
    player.ammo = weapons[pickup.name].ammo;
    pushSpark(pickup.x, pickup.y, weapons[pickup.name].color, 16);
    return false;
  });
}

function attack() {
  if (!running) {
    resetGame();
    return;
  }

  const now = performance.now();
  const weapon = weapons[player.weapon];
  if (now - player.lastAttack < weapon.cooldown) {
    return;
  }

  player.lastAttack = now;

  if (player.weapon === "Gun") {
    fireGun(weapon);
  } else {
    swingWeapon(weapon);
  }

  if (player.weapon !== "Claws") {
    player.ammo -= 1;
    if (player.ammo <= 0) {
      player.weapon = "Claws";
      player.ammo = Infinity;
    }
  }

  updateHud();
}

function swingWeapon(weapon) {
  let hitSomething = false;
  for (const ninja of ninjas) {
    const d = distance(player, ninja);
    const angleTo = Math.atan2(ninja.y - player.y, ninja.x - player.x);
    const arc = Math.abs(angleDelta(player.direction, angleTo));
    if (d <= player.r + ninja.r + weapon.range && arc < 1.2) {
      ninja.health -= weapon.damage;
      hitSomething = true;
      pushSpark(ninja.x, ninja.y, weapon.color, 9);
    }
  }

  pushSpark(
    player.x + Math.cos(player.direction) * (player.r + 28),
    player.y + Math.sin(player.direction) * (player.r + 28),
    hitSomething ? "#fff0a6" : weapon.color,
    8
  );

  removeDefeatedNinjas();
}

function fireGun(weapon) {
  bullets.push({
    x: player.x + Math.cos(player.direction) * 30,
    y: player.y + Math.sin(player.direction) * 30,
    vx: Math.cos(player.direction) * 620,
    vy: Math.sin(player.direction) * 620,
    damage: weapon.damage,
    life: 0.72,
  });
  pushSpark(player.x + Math.cos(player.direction) * 36, player.y + Math.sin(player.direction) * 36, "#ffe58a", 5);
}

function removeDefeatedNinjas() {
  const before = ninjas.length;
  ninjas = ninjas.filter((ninja) => ninja.health > 0);
  const defeated = before - ninjas.length;
  if (defeated > 0) {
    score += defeated * 100;
    if (Math.random() < 0.4) {
      spawnPickup();
    }
  }
}

function endGame() {
  running = false;
  messagePanel.classList.remove("hidden");
  messagePanel.querySelector("h1").textContent = "The Ninjas Win";
  messagePanel.querySelector("p").textContent = `Final score: ${score}. Press start to send the bear back into the moonlit fight.`;
  startButton.textContent = "Play Again";
}

function updateHud() {
  healthText.textContent = Math.max(0, Math.ceil(player.health));
  weaponText.textContent = player.weapon === "Claws" ? "Claws" : `${player.weapon} ${player.ammo}`;
  scoreText.textContent = score;
  waveText.textContent = wave;
}

function draw(now) {
  drawBackground(now);
  drawPickups();
  drawBullets();
  drawNinjas();
  drawPlayer(now);
  drawSparks();
}

function drawBackground(now) {
  ctx.clearRect(0, 0, W, H);

  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, "#07111d");
  sky.addColorStop(0.6, "#122235");
  sky.addColorStop(1, "#122018");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = "rgba(246, 244, 210, 0.9)";
  ctx.beginPath();
  ctx.arc(820, 86, 38, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "rgba(255, 255, 255, 0.58)";
  for (const star of stars) {
    const twinkle = 0.45 + Math.sin(now / 600 + star.phase) * 0.24;
    ctx.globalAlpha = star.alpha * twinkle;
    ctx.fillRect(star.x, star.y, star.size, star.size);
  }
  ctx.globalAlpha = 1;

  ctx.fillStyle = "#172916";
  ctx.fillRect(0, H - 70, W, 70);
  ctx.fillStyle = "rgba(255, 255, 255, 0.05)";
  for (let x = -40; x < W + 40; x += 70) {
    ctx.beginPath();
    ctx.ellipse(x, H - 24, 40, 10, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = "rgba(255, 255, 255, 0.06)";
  ctx.lineWidth = 1;
  for (let y = 92; y < H; y += 42) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }
}

function drawPlayer(now) {
  ctx.save();
  ctx.translate(player.x, player.y);
  ctx.rotate(player.direction);

  if (player.hurtFlash > 0) {
    ctx.shadowColor = "#ff5f57";
    ctx.shadowBlur = 20;
  }

  if (player.grace > 0) {
    ctx.strokeStyle = "rgba(160, 215, 255, 0.78)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 38 + Math.sin(now / 120) * 3, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.fillStyle = "#5a371f";
  ctx.beginPath();
  ctx.ellipse(0, 0, 30, 24, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#754b2b";
  ctx.beginPath();
  ctx.arc(16, 0, 22, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#402414";
  ctx.beginPath();
  ctx.arc(10, -18, 8, 0, Math.PI * 2);
  ctx.arc(10, 18, 8, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#1c130c";
  ctx.beginPath();
  ctx.arc(28, -7, 3, 0, Math.PI * 2);
  ctx.arc(28, 7, 3, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = weapons[player.weapon].color;
  ctx.lineWidth = player.weapon === "Sword" ? 7 : 4;
  ctx.lineCap = "round";
  const swing = Math.max(0, 1 - (now - player.lastAttack) / weapons[player.weapon].cooldown);
  if (player.weapon !== "Claws") {
    ctx.beginPath();
    ctx.moveTo(22, 0);
    ctx.lineTo(42 + weapons[player.weapon].range * 0.45, Math.sin(swing * Math.PI) * 18);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(22, -10);
    ctx.lineTo(46, -18);
    ctx.moveTo(24, 0);
    ctx.lineTo(50, 0);
    ctx.moveTo(22, 10);
    ctx.lineTo(46, 18);
    ctx.stroke();
  }

  ctx.restore();
}

function drawNinjas() {
  for (const ninja of ninjas) {
    const angle = Math.atan2(player.y - ninja.y, player.x - ninja.x);
    ctx.save();
    ctx.translate(ninja.x, ninja.y);
    ctx.rotate(angle);

    ctx.fillStyle = "#111821";
    ctx.beginPath();
    ctx.arc(0, 0, ninja.r, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#283544";
    ctx.fillRect(-14, -8, 20, 16);

    ctx.fillStyle = "#d9e7ef";
    ctx.fillRect(5, -8, 10, 16);

    ctx.fillStyle = "#ff5f57";
    ctx.fillRect(10, -5, 3, 3);
    ctx.fillRect(10, 2, 3, 3);

    ctx.strokeStyle = "#d8dde3";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-10, -20);
    ctx.lineTo(14, -34);
    ctx.moveTo(-10, 20);
    ctx.lineTo(14, 34);
    ctx.stroke();

    ctx.restore();

    const barWidth = 36;
    ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
    ctx.fillRect(ninja.x - barWidth / 2, ninja.y - 32, barWidth, 5);
    ctx.fillStyle = "#ff7068";
    ctx.fillRect(ninja.x - barWidth / 2, ninja.y - 32, barWidth * clamp(ninja.health / (52 + wave * 7), 0, 1), 5);
  }
}

function drawPickups() {
  for (const pickup of pickups) {
    const y = pickup.y + Math.sin(pickup.bob) * 5;
    ctx.save();
    ctx.translate(pickup.x, y);
    ctx.shadowColor = weapons[pickup.name].color;
    ctx.shadowBlur = 15;
    ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
    ctx.beginPath();
    ctx.arc(0, 0, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = weapons[pickup.name].color;
    ctx.lineWidth = 4;
    ctx.lineCap = "round";

    if (pickup.name === "Gun") {
      ctx.beginPath();
      ctx.moveTo(-13, -4);
      ctx.lineTo(14, -4);
      ctx.lineTo(10, 5);
      ctx.lineTo(-4, 5);
      ctx.lineTo(-8, 14);
      ctx.stroke();
    } else if (pickup.name === "Sword") {
      ctx.beginPath();
      ctx.moveTo(-15, 15);
      ctx.lineTo(15, -15);
      ctx.moveTo(-9, 9);
      ctx.lineTo(-16, 2);
      ctx.moveTo(-9, 9);
      ctx.lineTo(-2, 16);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(-12, 13);
      ctx.lineTo(10, -12);
      ctx.moveTo(-16, 8);
      ctx.lineTo(-7, 16);
      ctx.stroke();
    }

    ctx.restore();
  }
}

function drawBullets() {
  ctx.fillStyle = "#ffe58a";
  for (const bullet of bullets) {
    ctx.beginPath();
    ctx.arc(bullet.x, bullet.y, 5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawSparks() {
  for (const spark of sparks) {
    ctx.globalAlpha = Math.max(0, spark.life / spark.maxLife);
    ctx.fillStyle = spark.color;
    ctx.beginPath();
    ctx.arc(spark.x, spark.y, spark.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function pushSpark(x, y, color, count) {
  for (let i = 0; i < count; i += 1) {
    const a = Math.random() * Math.PI * 2;
    const speed = 70 + Math.random() * 150;
    const life = 0.25 + Math.random() * 0.35;
    sparks.push({
      x,
      y,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed,
      color,
      size: 2 + Math.random() * 3,
      life,
      maxLife: life,
    });
  }
}

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function angleDelta(a, b) {
  return Math.atan2(Math.sin(b - a), Math.cos(b - a));
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function makeStars() {
  stars = [];
  for (let i = 0; i < 90; i += 1) {
    stars.push({
      x: Math.random() * W,
      y: Math.random() * (H * 0.62),
      size: 1 + Math.random() * 2,
      alpha: 0.35 + Math.random() * 0.65,
      phase: Math.random() * Math.PI * 2,
    });
  }
}

document.addEventListener("keydown", (event) => {
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " ", "w", "a", "s", "d"].includes(key)) {
    event.preventDefault();
  }
  if (key === " ") {
    attack();
  } else {
    keys.add(key);
  }
});

document.addEventListener("keyup", (event) => {
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  keys.delete(key);
});

canvas.addEventListener("pointerdown", (event) => {
  if (!running) {
    return;
  }
  const rect = canvas.getBoundingClientRect();
  const x = ((event.clientX - rect.left) / rect.width) * W;
  const y = ((event.clientY - rect.top) / rect.height) * H;
  player.direction = Math.atan2(y - player.y, x - player.x);
  attack();
});

for (const button of document.querySelectorAll("[data-move]")) {
  const key = moveButtons.get(button.dataset.move);
  const press = (event) => {
    event.preventDefault();
    keys.add(key);
  };
  const release = (event) => {
    event.preventDefault();
    keys.delete(key);
  };
  button.addEventListener("pointerdown", press);
  button.addEventListener("pointerup", release);
  button.addEventListener("pointercancel", release);
  button.addEventListener("pointerleave", release);
}

attackButton.addEventListener("pointerdown", (event) => {
  event.preventDefault();
  attack();
});

startButton.addEventListener("click", resetGame);

makeStars();
running = false;
player = { health: 120, weapon: "Claws", ammo: Infinity, grace: 0 };
score = 0;
wave = 1;
drawBackground(performance.now());
updateHud();
