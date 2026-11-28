import { CONFIG, SPRITE_PATHS, UNITS, BUILDINGS } from './config.js';
import { resolveSoftCollision } from './physics.js';
import { Cat, Building, ResourceNode, Animal, BubbleProjectile } from './entities.js';
import { MultiplayerManager } from './multiplayer.js';

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const jobMenu = document.getElementById('jobMenu');
const raidBtn = document.getElementById('raidBtn');
const raidBanner = document.getElementById('raidBanner');
const mp = new MultiplayerManager();

// Загрузка спрайтов
const sprites = {};
for (const [key, src] of Object.entries(SPRITE_PATHS)) {
  const img = new Image();
  img.src = src;
  sprites[key] = img;
}

// Состояние игры
const state = {
  mode: 'home', // 'home' | 'raid'
  res: { coins: 120, wood: 60, stone: 40, food: 50 },
  camera: { x: 1000, y: 1000 },
  cats: [],
  buildings: [],
  nodes: [],
  animals: [],
  projectiles: [],
  homeBackup: null,
  buildMode: null,
  selectedCat: null,
  passiveTimer: 0
};

// Инициализация домашней базы
function initHomeWorld() {
  state.buildings = [new Building(1000, 1000, 'castle', 'player', true)];
  state.cats = [
    new Cat(930, 1060, 'worker', 'player'),
    new Cat(1070, 1060, 'worker', 'player')
  ];
  state.nodes = [];
  const kinds = ['berry', 'tree', 'crystal'];
  for (let i = 0; i < 42; i++) {
    const angle = Math.random() * Math.PI * 2;
    const dist = 220 + Math.random() * 680;
    state.nodes.push(new ResourceNode(
      1000 + Math.cos(angle) * dist,
      1000 + Math.sin(angle) * dist,
      kinds[i % 3]
    ));
  }
}

function getStorageCap() {
  let cap = CONFIG.BASE_STORAGE_CAP;
  for (const b of state.buildings) {
    if (b.team === 'player' && b.built && b.kind === 'storage') {
      cap += BUILDINGS.storage.bonusCap;
    }
  }
  return cap;
}

function addResource(key, amount) {
  const cap = getStorageCap();
  state.res[key] = Math.min(cap, state.res[key] + amount);
}

function calcPower() {
  let p = 0;
  for (const c of state.cats) if (c.team === 'player') p += UNITS[c.type].power;
  for (const b of state.buildings) if (b.team === 'player' && b.built) p += BUILDINGS[b.kind].power;
  return p;
}

// Гарантия: при поражении всегда остаётся хотя бы 1 безработный котик
function enforceSurvivalRule() {
  const playerCats = state.cats.filter(c => c.team === 'player');
  if (playerCats.length === 0) {
    const survivor = new Cat(1000, 1090, 'worker', 'player');
    survivor.setJob('idle');
    state.cats.push(survivor);
  }
  const hasCastle = state.buildings.some(b => b.team === 'player' && b.kind === 'castle');
  if (!hasCastle) {
    const castle = new Building(1000, 1000, 'castle', 'player', true);
    castle.hp = castle.maxHp * 0.5;
    state.buildings.push(castle);
  }
}

// --- РЕСАЙЗ И КООРДИНАТЫ ---
function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, CONFIG.MAX_DPR);
  canvas.width = window.innerWidth * dpr;
  canvas.height = window.innerHeight * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

function screenToWorld(sx, sy) {
  return {
    x: sx - window.innerWidth / 2 + state.camera.x,
    y: sy - window.innerHeight / 2 + state.camera.y
  };
}

// --- УПРАВЛЕНИЕ (ПК + ТАЧ НА ТЕЛЕФОНАХ) ---
let dragging = false;
let lastPtr = { x: 0, y: 0 };
let longPressTimer = null;

function openJobMenuAt(screenX, screenY, worldPos) {
  const hit = state.cats.find(c =>
    c.team === 'player' && c.type === 'worker' &&
    Math.hypot(c.x - worldPos.x, c.y - worldPos.y) <= c.radius + 14
  );
  if (!hit) {
    jobMenu.classList.add('hidden');
    return;
  }
  state.selectedCat = hit;
  hit.jelly.squish(0.35);
  jobMenu.style.left = Math.min(window.innerWidth - 170, Math.max(10, screenX)) + 'px';
  jobMenu.style.top = Math.min(window.innerHeight - 190, Math.max(10, screenY)) + 'px';
  jobMenu.classList.remove('hidden');
}

canvas.addEventListener('contextmenu', e => {
  e.preventDefault();
  openJobMenuAt(e.clientX, e.clientY, screenToWorld(e.clientX, e.clientY));
});

canvas.addEventListener('pointerdown', e => {
  if (e.button === 2) return;
  jobMenu.classList.add('hidden');
  const worldPos = screenToWorld(e.clientX, e.clientY);

  // Режим строительства
  if (state.buildMode && state.mode === 'home') {
    const spec = BUILDINGS[state.buildMode];
    const canAfford = Object.entries(spec.cost).every(([k, v]) => state.res[k] >= v);
    if (canAfford) {
      for (const [k, v] of Object.entries(spec.cost)) state.res[k] -= v;
      state.buildings.push(new Building(worldPos.x, worldPos.y, state.buildMode, 'player', false));
      mp.uploadBase(state.buildings, calcPower());
    }
    state.buildMode = null;
    document.querySelectorAll('.build').forEach(b => b.classList.remove('active-mode'));
    return;
  }

  dragging = true;
  lastPtr = { x: e.clientX, y: e.clientY };

  // Долгое нажатие для мобильных устройств (вместо ПКМ)
  clearTimeout(longPressTimer);
  longPressTimer = setTimeout(() => {
    dragging = false;
    openJobMenuAt(e.clientX, e.clientY, worldPos);
  }, CONFIG.LONG_PRESS_MS);
});

canvas.addEventListener('pointermove', e => {
  if (!dragging) return;
  const dx = e.clientX - lastPtr.x;
  const dy = e.clientY - lastPtr.y;
  if (Math.hypot(dx, dy) > 6) clearTimeout(longPressTimer);
  state.camera.x = Math.max(200, Math.min(CONFIG.WORLD_W - 200, state.camera.x - dx));
  state.camera.y = Math.max(200, Math.min(CONFIG.WORLD_H - 200, state.camera.y - dy));
  lastPtr = { x: e.clientX, y: e.clientY };
});

window.addEventListener('pointerup', () => {
  dragging = false;
  clearTimeout(longPressTimer);
});

// --- КНОПКИ UI ---
jobMenu.addEventListener('click', e => {
  const job = e.target.dataset.job;
  if (job && state.selectedCat) {
    state.selectedCat.setJob(job);
    jobMenu.classList.add('hidden');
  }
});

document.querySelectorAll('[data-spawn]').forEach(btn => {
  btn.addEventListener('click', () => {
    if (state.mode !== 'home') return;
    const type = btn.dataset.spawn;
    const cost = UNITS[type].costCoins;
    if (state.res.coins < cost) return;
    state.res.coins -= cost;
    const castle = state.buildings.find(b => b.kind === 'castle' && b.team === 'player') || { x: 1000, y: 1000 };
    state.cats.push(new Cat(castle.x + (Math.random() - 0.5) * 90, castle.y + 85, type, 'player'));
  });
});

document.querySelectorAll('[data-build]').forEach(btn => {
  btn.addEventListener('click', () => {
    if (state.mode !== 'home') return;
    const kind = btn.dataset.build;
    state.buildMode = state.buildMode === kind ? null : kind;
    document.querySelectorAll('.build').forEach(b => b.classList.toggle('active-mode', b.dataset.build === state.buildMode));
  });
});

raidBtn.addEventListener('click', async () => {
  if (state.mode !== 'home' || calcPower() < CONFIG.RAID_POWER_REQ) return;
  const target = await mp.findRaidTarget();
  state.homeBackup = {
    buildings: state.buildings,
    nodes: state.nodes,
    animals: state.animals,
    workers: state.cats.filter(c => c.type === 'worker')
  };

  // Берём в рейд всех бойцов
  const army = state.cats.filter(c => c.type !== 'worker');
  if (army.length === 0) return alert('Найми хотя бы одного бойца (жёлтого или кактуса)!');

  state.mode = 'raid';
  state.nodes = [];
  state.animals = [];
  state.projectiles = [];
  state.buildings = target.buildings.map(b => new Building(b.x, b.y, b.kind, 'enemy', true));

  // Расставляем армию игрока и защитников врага
  army.forEach((c, i) => { c.x = 760 + (i % 5) * 45; c.y = 1220 + Math.floor(i / 5) * 45; });
  const defenders = [
    new Cat(960, 1040, 'melee', 'enemy'),
    new Cat(1040, 1040, 'ranged', 'enemy')
  ];
  state.cats = [...army, ...defenders];
  state.camera = { x: 1000, y: 1050 };

  document.getElementById('raidTargetName').textContent = `⚔️ Рейд: ${target.name}`;
  raidBanner.classList.remove('hidden');
});

function returnHome(won = false) {
  if (state.mode !== 'raid') return;
  const survivingArmy = state.cats.filter(c => c.team === 'player' && c.hp > 0);
  state.buildings = state.homeBackup.buildings;
  state.nodes = state.homeBackup.nodes;
  state.animals = state.homeBackup.animals;
  state.cats = [...state.homeBackup.workers, ...survivingArmy];
  state.projectiles = [];
  state.mode = 'home';
  raidBanner.classList.add('hidden');

  if (won) {
    addResource('coins', 150);
    addResource('wood', 80);
    addResource('stone', 60);
    alert('Победа в рейде! +150🪙 +80🪵 +60💎');
  }
  enforceSurvivalRule();
}
document.getElementById('retreatBtn').addEventListener('click', () => returnHome(false));

// --- ЛОГИКА И ОБНОВЛЕНИЕ ---
function findNearest(from, list, filterFn) {
  let best = null, bestD = Infinity;
  for (const item of list) {
    if (filterFn && !filterFn(item)) continue;
    const d = Math.hypot(item.x - from.x, item.y - from.y);
    if (d < bestD) { bestD = d; best = item; }
  }
  return { best, dist: bestD };
}

function update(dt) {
  // Пассивный доход и фермы/загоны дома
  if (state.mode === 'home') {
    state.passiveTimer += dt;
    if (state.passiveTimer >= 2.5) {
      state.passiveTimer = 0;
      addResource('coins', 5); // налог Аква-Замка
      for (const b of state.buildings) {
        if (!b.built) continue;
        if (b.kind === 'farm') { addResource('food', 6); b.jelly.squish(0.2); }
        if (b.kind === 'pen') {
          addResource('food', 4);
          addResource('coins', 6);
          if (state.animals.length < 18 && Math.random() < 0.35) {
            state.animals.push(new Animal(b.x + (Math.random() - 0.5) * 60, b.y + (Math.random() - 0.5) * 60));
          }
        }
      }
    }
  }

  // Животные в загонах
  for (const a of state.animals) {
    a.angle += (Math.random() - 0.5) * dt * 2;
    a.x += Math.cos(a.angle) * 28 * dt;
    a.y += Math.sin(a.angle) * 28 * dt;
  }

  // Здания (стрельба башен)
  for (const b of state.buildings) {
    if (b.built && b.kind === 'tower') {
      b.timer -= dt;
      if (b.timer <= 0) {
        const { best, dist } = findNearest(b, state.cats, c => c.team !== b.team && c.hp > 0);
        if (best && dist <= BUILDINGS.tower.range) {
          state.projectiles.push(new BubbleProjectile(b.x, b.y, best, BUILDINGS.tower.dmg, b.team));
          b.jelly.squish(0.25);
          b.timer = BUILDINGS.tower.cooldown;
        }
      }
    }
  }

  // ИИ котиков
  for (const c of state.cats) {
    c.cooldown = Math.max(0, c.cooldown - dt);
    let moving = false;

    if (c.type === 'worker' && state.mode === 'home') {
      let target = null, dist = Infinity;
      if (c.job === 'builder') {
        ({ best: target, dist } = findNearest(c, state.buildings, b => !b.built || b.hp < b.maxHp));
      } else {
        const wanted = c.job === 'miner' ? 'crystal' : c.job === 'lumberjack' ? 'tree' : 'berry';
        ({ best: target, dist } = findNearest(c, state.nodes, n => n.kind === wanted));
      }

      if (target) {
        if (dist > c.radius + target.radius + 10) {
          const ang = Math.atan2(target.y - c.y, target.x - c.x);
          c.x += Math.cos(ang) * c.speed * dt;
          c.y += Math.sin(ang) * c.speed * dt;
          moving = true;
        } else {
          c.workTimer += dt;
          if (c.workTimer >= 1.2) {
            c.workTimer = 0;
            c.jelly.squish(0.32);
            target.jelly.squish(0.25);
            if (c.job === 'builder') {
              target.hp = Math.min(target.maxHp, target.hp + 35);
              if (target.hp >= target.maxHp) target.built = true;
            } else if (c.job === 'miner') {
              addResource('stone', 6);
              addResource('coins', 5);
            } else if (c.job === 'lumberjack') {
              addResource('wood', 7);
            } else {
              addResource('food', 5);
              addResource('coins', 3);
            }
          }
        }
      }
    } else if (c.type !== 'worker') {
      // Боевой ИИ
      const enemies = [...state.cats, ...state.buildings].filter(e => e.team !== c.team && e.hp > 0);
      const { best, dist } = findNearest(c, enemies);
      const spec = UNITS[c.type];

      if (best) {
        if (dist > spec.range + best.radius) {
          const ang = Math.atan2(best.y - c.y, best.x - c.x);
          c.x += Math.cos(ang) * c.speed * dt;
          c.y += Math.sin(ang) * c.speed * dt;
          moving = true;
        } else if (c.cooldown <= 0) {
          c.cooldown = spec.cooldown;
          c.jelly.squish(0.38);
          if (c.type === 'ranged') {
            state.projectiles.push(new BubbleProjectile(c.x, c.y, best, spec.dmg, c.team));
          } else {
            best.takeDamage(spec.dmg);
          }
        }
      }
    }
    c._moving = moving;
  }

  // Пузыри-снаряды
  for (const p of state.projectiles) {
    if (!p.target || p.target.hp <= 0) { p.alive = false; continue; }
    const dx = p.target.x - p.x;
    const dy = p.target.y - p.y;
    const dist = Math.hypot(dx, dy);
    if (dist < p.target.radius + p.radius) {
      p.target.takeDamage(p.dmg);
      p.alive = false;
    } else {
      p.x += (dx / dist) * p.speed * dt;
      p.y += (dy / dist) * p.speed * dt;
    }
  }
  state.projectiles = state.projectiles.filter(p => p.alive);

  // Мягкие коллизии между котиками
  for (let i = 0; i < state.cats.length; i++) {
    for (let j = i + 1; j < state.cats.length; j++) {
      resolveSoftCollision(state.cats[i], state.cats[j], dt);
    }
  }

  // Удаление погибших и проверка победы/поражения
  state.cats = state.cats.filter(c => c.hp > 0);
  state.buildings = state.buildings.filter(b => b.hp > 0);

  if (state.mode === 'raid') {
    const enemyCastle = state.buildings.find(b => b.team === 'enemy' && b.kind === 'castle');
    const playerArmy = state.cats.filter(c => c.team === 'player');
    if (!enemyCastle) returnHome(true);
    else if (playerArmy.length === 0) {
      alert('Армия разбита! Возвращаемся на базу.');
      returnHome(false);
    }
  } else {
    enforceSurvivalRule();
  }

  // Обновление UI
  document.getElementById('res-coins').textContent = Math.floor(state.res.coins);
  document.getElementById('res-wood').textContent = Math.floor(state.res.wood);
  document.getElementById('res-stone').textContent = Math.floor(state.res.stone);
  document.getElementById('res-food').textContent = Math.floor(state.res.food);
  const power = calcPower();
  document.getElementById('res-power').textContent = power;
  raidBtn.disabled = state.mode !== 'home' || power < CONFIG.RAID_POWER_REQ;
  raidBtn.textContent = power >= CONFIG.RAID_POWER_REQ ? '⚔️ В рейд!' : `⚔️ Рейд (${power}/${CONFIG.RAID_POWER_REQ}⚡)`;
}

// --- РЕНДЕР В СТИЛЕ FRUTIGER AERO ---
function drawGlossyCircle(x, y, r, color, sx = 1, sy = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sx, sy);

  // Основной шар
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.stroke();

  // Верхний глянцевый блик
  ctx.beginPath();
  ctx.ellipse(0, -r * 0.35, r * 0.62, r * 0.32, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.fill();
  ctx.restore();
}

function render(dt) {
  const w = window.innerWidth;
  const h = window.innerHeight;
  ctx.clearRect(0, 0, w, h);

  ctx.save();
  ctx.translate(w / 2 - state.camera.x, h / 2 - state.camera.y);

  // Аква-сетка поля
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 1;
  const step = 80;
  const startX = Math.floor((state.camera.x - w / 2) / step) * step;
  const startY = Math.floor((state.camera.y - h / 2) / step) * step;
  ctx.beginPath();
  for (let x = startX; x < state.camera.x + w / 2; x += step) {
    ctx.moveTo(x, state.camera.y - h / 2);
    ctx.lineTo(x, state.camera.y + h / 2);
  }
  for (let y = startY; y < state.camera.y + h / 2; y += step) {
    ctx.moveTo(state.camera.x - w / 2, y);
    ctx.lineTo(state.camera.x + w / 2, y);
  }
  ctx.stroke();

  // Ресурсы
  for (const n of state.nodes) {
    const { sx, sy } = n.jelly.update(dt);
    const col = n.kind === 'berry' ? '#ff5e7e' : n.kind === 'tree' ? '#22c55e' : '#38bdf8';
    drawGlossyCircle(n.x, n.y, n.radius, col, sx, sy);
  }

  // Здания
  for (const b of state.buildings) {
    const { sx, sy } = b.jelly.update(dt);
    const spec = BUILDINGS[b.kind];
    ctx.globalAlpha = b.built ? 1 : 0.6;
    drawGlossyCircle(b.x, b.y, b.radius, b.team === 'enemy' ? '#f43f5e' : spec.color, sx, sy);
    ctx.globalAlpha = 1;

    ctx.fillStyle = '#033f63';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(spec.name, b.x, b.y + b.radius + 14);

    // Полоска HP
    const hpW = b.radius * 1.4;
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(b.x - hpW / 2, b.y - b.radius - 12, hpW, 6);
    ctx.fillStyle = b.team === 'enemy' ? '#ff4d6d' : '#4ade80';
    ctx.fillRect(b.x - hpW / 2, b.y - b.radius - 12, hpW * (b.hp / b.maxHp), 6);
  }

  // Животные
  for (const a of state.animals) {
    const { sx, sy } = a.jelly.update(dt, true);
    drawGlossyCircle(a.x, a.y, a.radius, '#fde047', sx, sy);
  }

  // Котики (спрайты + желейное масштабирование)
  for (const c of state.cats) {
    const { sx, sy } = c.jelly.update(dt, c._moving);
    const img = sprites[c.getSpriteKey()];
    const size = c.radius * 2.5;

    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.scale(sx, sy);

    // Тень под котиком
    ctx.beginPath();
    ctx.ellipse(0, c.radius * 0.75, c.radius * 0.85, c.radius * 0.32, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 70, 110, 0.22)';
    ctx.fill();

    if (img && img.complete && img.naturalWidth > 0) {
      ctx.drawImage(img, -size / 2, -size / 2, size, size);
    } else {
      drawGlossyCircle(0, 0, c.radius, '#4ade80');
    }
    ctx.restore();
  }

  // Пузыри
  for (const p of state.projectiles) {
    const { sx, sy } = p.jelly.update(dt, true);
    drawGlossyCircle(p.x, p.y, p.radius, 'rgba(180, 245, 255, 0.85)', sx, sy);
  }

  ctx.restore();
}

// Игровой цикл с защитой от скачков dt
let lastTime = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  update(dt);
  render(dt);
  requestAnimationFrame(loop);
}

initHomeWorld();
requestAnimationFrame(loop);
