import { CONFIG, SPRITE_PATHS, UNITS, BUILDINGS } from './config.js';
import { resolveSoftCollision } from './physics.js';
import { Cat, Building, ResourceNode } from './entities.js';
import { AuthManager } from './auth.js';
import { TileMap } from './tiles.js';

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const jobMenu = document.getElementById('jobMenu');
const accountMenu = document.getElementById('accountMenu');
const actionPanel = document.getElementById('actionPanel');
const moveBtn = document.getElementById('moveBtn');
const auth = new AuthManager();

// Загрузка спрайтов
const sprites = {};
for (const [key, src] of Object.entries(SPRITE_PATHS)) {
  const img = new Image();
  img.src = encodeURI(src);
  sprites[key] = img;
}

const state = {
  res: { coins: 120, wood: 60, ore: 40, food: 60 },
  camera: { x: 1000, y: 1000 },
  tileMap: new TileMap(),
  cats: [],
  buildings: [],
  nodes: [],
  buildMode: null,
  moveMode: false,
  dragged: null, // { kind: 'building'|'node'|'sidewalk', ref, x, y, fromCol, fromRow }
  selectedCat: null,
  passiveTimer: 0,
  foodTimer: 0,
  time: 0
};

function initCityWorld() {
  state.tileMap.generateNatural();
  state.buildings = [new Building(1000, 1000, 'town_hall', true)];
  state.cats = [
    new Cat(930, 1070, 'worker'),
    new Cat(1070, 1070, 'worker')
  ];
  state.nodes = [];

  for (const [kind, count] of Object.entries(CONFIG.NODE_COUNTS)) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = 210 + Math.random() * 720;
      const x = Math.round(1000 + Math.cos(angle) * dist);
      const y = Math.round(1000 + Math.sin(angle) * dist);
      const { col, row } = state.tileMap.worldToGrid(x, y);
      // Если ресурс попал на воду — меняем плитку под ним на траву
      if (state.tileMap.get(col, row) === 'water') {
        state.tileMap.set(col, row, 'grass');
      }
      state.nodes.push(new ResourceNode(x, y, kind));
    }
  }
}

function getStorageCap() {
  let cap = CONFIG.BASE_STORAGE_CAP;
  for (const b of state.buildings) {
    if (b.built && b.kind === 'storage') {
      cap += BUILDINGS.storage.bonusCap;
    }
  }
  return cap;
}

function addResource(key, amount) {
  const cap = getStorageCap();
  state.res[key] = Math.max(0, Math.min(cap, state.res[key] + amount));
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

// --- УПРАВЛЕНИЕ (ПК + ТАЧ) ---
let draggingCamera = false;
let lastPtr = { x: 0, y: 0 };
let longPressTimer = null;

function openJobMenuAt(screenX, screenY, worldPos) {
  const hit = state.cats.find(c =>
    c.type === 'worker' &&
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
  accountMenu.classList.add('hidden');
  const worldPos = screenToWorld(e.clientX, e.clientY);

  // 1. Режим перемещения объектов (здания, деревья, кусты, тротуары)
  if (state.moveMode) {
    const bHit = state.buildings.find(b => Math.hypot(b.x - worldPos.x, b.y - worldPos.y) <= b.radius + 12);
    if (bHit) {
      bHit.jelly.squish(0.35);
      state.dragged = { kind: 'building', ref: bHit };
      return;
    }

    const nHit = state.nodes.find(n =>
      (n.kind === 'tree' || n.kind === 'berry') &&
      Math.hypot(n.x - worldPos.x, n.y - worldPos.y) <= n.radius + 12
    );
    if (nHit) {
      nHit.jelly.squish(0.35);
      state.dragged = { kind: 'node', ref: nHit };
      return;
    }

    const { col, row } = state.tileMap.worldToGrid(worldPos.x, worldPos.y);
    if (state.tileMap.get(col, row) === 'sidewalk') {
      state.tileMap.set(col, row, 'grass');
      state.dragged = { kind: 'sidewalk', fromCol: col, fromRow: row, x: worldPos.x, y: worldPos.y };
      return;
    }
  }

  // 2. Режим строительства
  if (state.buildMode) {
    if (state.buildMode === 'sidewalk') {
      const { col, row } = state.tileMap.worldToGrid(worldPos.x, worldPos.y);
      const current = state.tileMap.get(col, row);
      const cost = CONFIG.SIDEWALK_COST.coins;
      if (current !== 'water' && current !== 'sidewalk' && state.res.coins >= cost) {
        state.res.coins -= cost;
        state.tileMap.set(col, row, 'sidewalk');
        saveNow();
      }
      return; // остаёмся в режиме тротуара, чтобы можно было класть дорожку подряд
    }

    const spec = BUILDINGS[state.buildMode];
    const canAfford = Object.entries(spec.cost).every(([k, v]) => state.res[k] >= v);
    if (canAfford) {
      for (const [k, v] of Object.entries(spec.cost)) state.res[k] -= v;
      state.buildings.push(new Building(worldPos.x, worldPos.y, state.buildMode, false));
      saveNow();
    }
    state.buildMode = null;
    document.querySelectorAll('.build').forEach(b => b.classList.remove('active-mode'));
    return;
  }

  // 3. Обычное перемещение камеры
  draggingCamera = true;
  lastPtr = { x: e.clientX, y: e.clientY };

  clearTimeout(longPressTimer);
  longPressTimer = setTimeout(() => {
    draggingCamera = false;
    openJobMenuAt(e.clientX, e.clientY, worldPos);
  }, CONFIG.LONG_PRESS_MS);
});

canvas.addEventListener('pointermove', e => {
  if (state.dragged) {
    const worldPos = screenToWorld(e.clientX, e.clientY);
    if (state.dragged.kind === 'sidewalk') {
      state.dragged.x = worldPos.x;
      state.dragged.y = worldPos.y;
    } else {
      state.dragged.ref.x = Math.max(60, Math.min(CONFIG.WORLD_W - 60, worldPos.x));
      state.dragged.ref.y = Math.max(60, Math.min(CONFIG.WORLD_H - 60, worldPos.y));
    }
    return;
  }

  if (!draggingCamera) return;
  const dx = e.clientX - lastPtr.x;
  const dy = e.clientY - lastPtr.y;
  if (Math.hypot(dx, dy) > 6) clearTimeout(longPressTimer);
  state.camera.x = Math.max(200, Math.min(CONFIG.WORLD_W - 200, state.camera.x - dx));
  state.camera.y = Math.max(200, Math.min(CONFIG.WORLD_H - 200, state.camera.y - dy));
  lastPtr = { x: e.clientX, y: e.clientY };
});

window.addEventListener('pointerup', () => {
  if (state.dragged) {
    if (state.dragged.kind === 'sidewalk') {
      const { col, row } = state.tileMap.worldToGrid(state.dragged.x, state.dragged.y);
      if (state.tileMap.get(col, row) !== 'water') {
        state.tileMap.set(col, row, 'sidewalk');
      } else {
        // Возвращаем на старое место, если бросили в воду
        state.tileMap.set(state.dragged.fromCol, state.dragged.fromRow, 'sidewalk');
      }
    } else {
      state.dragged.ref.jelly.squish(0.3);
    }
    state.dragged = null;
    saveNow(); // сразу сохраняем новое положение в аккаунт
  }

  draggingCamera = false;
  clearTimeout(longPressTimer);
});

// --- КНОПКИ UI ---
document.getElementById('accountBtn').addEventListener('click', () => {
  accountMenu.classList.toggle('hidden');
});

document.getElementById('shopBtn').addEventListener('click', () => {
  actionPanel.classList.toggle('hidden');
});

moveBtn.addEventListener('click', () => {
  state.moveMode = !state.moveMode;
  moveBtn.classList.toggle('active-mode', state.moveMode);
  if (state.moveMode) {
    state.buildMode = null;
    document.querySelectorAll('.build').forEach(b => b.classList.remove('active-mode'));
    actionPanel.classList.add('hidden');
  }
});

jobMenu.addEventListener('click', e => {
  const job = e.target.dataset.job;
  if (job && state.selectedCat) {
    state.selectedCat.setJob(job);
    jobMenu.classList.add('hidden');
  }
});

document.querySelectorAll('[data-spawn]').forEach(btn => {
  btn.addEventListener('click', () => {
    const type = btn.dataset.spawn;
    const cost = UNITS[type].costCoins;
    if (state.res.coins < cost) return;
    state.res.coins -= cost;
    const hall = state.buildings.find(b => b.kind === 'town_hall') || { x: 1000, y: 1000 };
    state.cats.push(new Cat(hall.x + (Math.random() - 0.5) * 100, hall.y + 90, type));
  });
});

document.querySelectorAll('[data-build]').forEach(btn => {
  btn.addEventListener('click', () => {
    const kind = btn.dataset.build;
    state.buildMode = state.buildMode === kind ? null : kind;
    if (state.buildMode) {
      state.moveMode = false;
      moveBtn.classList.remove('active-mode');
      actionPanel.classList.add('hidden');
    }
    document.querySelectorAll('.build').forEach(b =>
      b.classList.toggle('active-mode', b.dataset.build === state.buildMode)
    );
  });
});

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
  state.time += dt;

  // 1. Отрастание ягод
  for (const n of state.nodes) {
    if (n.kind === 'berry' && !n.hasBerries) {
      n.regrowTimer -= dt;
      if (n.regrowTimer <= 0) {
        n.hasBerries = true;
        n.jelly.squish(0.4);
      }
    }
  }

  // 2. Пассивный налог Мэрии
  state.passiveTimer += dt;
  if (state.passiveTimer >= 3) {
    state.passiveTimer = 0;
    addResource('coins', 4);
  }

  // 3. Расход еды
  state.foodTimer += dt;
  if (state.foodTimer >= CONFIG.FOOD_TICK_SEC) {
    state.foodTimer = 0;
    const eaten = state.cats.length * CONFIG.FOOD_PER_CAT;
    state.res.food = Math.max(0, state.res.food - eaten);
  }

  const speedMult = state.res.food > 0 ? 1 : 0.5;

  // 4. ИИ котиков
  for (const c of state.cats) {
    let moving = false;

    if (c.type === 'worker') {
      let target = null, dist = Infinity;
      if (c.job === 'builder') {
        ({ best: target, dist } = findNearest(c, state.buildings, b => !b.built || b.hp < b.maxHp));
      } else if (c.job === 'miner') {
        ({ best: target, dist } = findNearest(c, state.nodes, n => n.kind === 'ore'));
      } else if (c.job === 'lumberjack') {
        ({ best: target, dist } = findNearest(c, state.nodes, n => n.kind === 'tree'));
      } else {
        ({ best: target, dist } = findNearest(c, state.nodes, n => n.kind === 'berry' && n.hasBerries));
      }

      if (target) {
        if (dist > c.radius + target.radius + 10) {
          const ang = Math.atan2(target.y - c.y, target.x - c.x);
          c.x += Math.cos(ang) * c.speed * speedMult * dt;
          c.y += Math.sin(ang) * c.speed * speedMult * dt;
          moving = true;
        } else {
          c.workTimer += dt * speedMult;
          if (c.workTimer >= 1.2) {
            c.workTimer = 0;
            c.jelly.squish(0.32);
            target.jelly.squish(0.25);

            if (c.job === 'builder') {
              target.hp = Math.min(target.maxHp, target.hp + 35);
              if (target.hp >= target.maxHp) target.built = true;
            } else if (c.job === 'miner') {
              addResource('ore', 1);
              addResource('coins', 1);
              if (target.hit()) state.nodes = state.nodes.filter(n => n !== target);
            } else if (c.job === 'lumberjack') {
              addResource('wood', 1);
              addResource('coins', 1);
              if (target.hit()) state.nodes = state.nodes.filter(n => n !== target);
            } else if (target.harvestBerries()) {
              addResource('food', 12);
              addResource('coins', 4);
            }
          }
        }
      }
    } else {
      const { best: farm, dist } = findNearest(c, state.buildings, b => b.kind === 'meat_farm' && b.built);
      if (farm) {
        if (dist > c.radius + farm.radius + 12) {
          const ang = Math.atan2(farm.y - c.y, farm.x - c.x);
          c.x += Math.cos(ang) * c.speed * speedMult * dt;
          c.y += Math.sin(ang) * c.speed * speedMult * dt;
          moving = true;
        } else {
          c.workTimer += dt * speedMult;
          if (c.workTimer >= 2.0) {
            c.workTimer = 0;
            c.jelly.squish(0.35);
            farm.jelly.squish(0.22);
            addResource('food', UNITS[c.type].workBonus);
            addResource('coins', 5);
          }
        }
      } else {
        c.wanderAngle += (Math.random() - 0.5) * dt * 2;
        c.x += Math.cos(c.wanderAngle) * 24 * dt;
        c.y += Math.sin(c.wanderAngle) * 24 * dt;
        moving = true;
      }
    }
    c._moving = moving;
  }

  for (let i = 0; i < state.cats.length; i++) {
    for (let j = i + 1; j < state.cats.length; j++) {
      resolveSoftCollision(state.cats[i], state.cats[j], dt);
    }
  }

  document.getElementById('res-coins').textContent = Math.floor(state.res.coins);
  document.getElementById('res-wood').textContent = Math.floor(state.res.wood);
  document.getElementById('res-ore').textContent = Math.floor(state.res.ore);
  document.getElementById('res-food').textContent = Math.floor(state.res.food);
}

// --- РЕНДЕР ---
function drawGlossyCircle(x, y, r, color, sx = 1, sy = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sx, sy);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(0, -r * 0.35, r * 0.62, r * 0.32, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.fill();
  ctx.restore();
}

function drawSpriteOrFallback(img, x, y, size, sx, sy, fallbackColor, fallbackR, withShadow = true) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sx, sy);

  if (withShadow) {
    ctx.beginPath();
    ctx.ellipse(0, fallbackR * 0.72, fallbackR * 0.85, fallbackR * 0.32, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 70, 110, 0.2)';
    ctx.fill();
  }

  if (img && img.complete && img.naturalWidth > 0) {
    ctx.drawImage(img, -size / 2, -size / 2, size, size);
  } else {
    drawGlossyCircle(0, 0, fallbackR, fallbackColor);
  }
  ctx.restore();
}

function render(dt) {
  const w = window.innerWidth;
  const h = window.innerHeight;
  ctx.clearRect(0, 0, w, h);

  ctx.save();
  ctx.translate(w / 2 - state.camera.x, h / 2 - state.camera.y);

  // 1. Плитки земли, воды, грязи и тротуаров
  state.tileMap.render(ctx, state.camera, w, h, state.time);

  // 2. Перетаскиваемый тротуар (превью под курсором)
  if (state.dragged && state.dragged.kind === 'sidewalk') {
    const s = CONFIG.TILE_SIZE;
    ctx.save();
    ctx.globalAlpha = 0.8;
    state.tileMap.drawTile(ctx, state.dragged.x - s / 2, state.dragged.y - s / 2, 'sidewalk', state.time);
    ctx.restore();
  }

  // 3. Природа (деревья, кусты, руда)
  for (const n of state.nodes) {
    const { sx, sy } = n.jelly.update(dt);
    if (n.kind === 'tree') {
      drawSpriteOrFallback(sprites.tree, n.x, n.y, n.radius * 2.6, sx, sy, '#22c55e', n.radius);
    } else if (n.kind === 'berry') {
      const bushImg = n.hasBerries ? sprites.bush_full : sprites.bush_empty;
      drawSpriteOrFallback(bushImg, n.x, n.y, n.radius * 2.4, sx, sy, n.hasBerries ? '#ff5e7e' : '#4ade80', n.radius);
    } else {
      drawSpriteOrFallback(sprites.ore, n.x, n.y, n.radius * 2.6, sx, sy, '#38bdf8', n.radius);
    }
  }

  // 4. Здания (БЕЗ тени)
  for (const b of state.buildings) {
    const { sx, sy } = b.jelly.update(dt);
    const spec = BUILDINGS[b.kind];
    const img = sprites[b.kind];

    ctx.save();
    ctx.globalAlpha = b.built ? 1 : 0.6;
    ctx.translate(b.x, b.y);
    ctx.scale(sx, sy);

    if (img && img.complete && img.naturalWidth > 0) {
      const targetW = b.radius * 2.4;
      const aspect = img.naturalHeight / img.naturalWidth;
      const targetH = targetW * aspect;
      ctx.drawImage(img, -targetW / 2, b.radius * 0.85 - targetH, targetW, targetH);
    } else {
      drawGlossyCircle(0, 0, b.radius, spec.color);
    }
    ctx.restore();

    ctx.fillStyle = '#033f63';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(b.built ? spec.name : `${spec.name} (строится)`, b.x, b.y + b.radius + 16);
  }

  // 5. Котики
  for (const c of state.cats) {
    const { sx, sy } = c.jelly.update(dt, c._moving);
    const img = sprites[c.getSpriteKey()];
    drawSpriteOrFallback(img, c.x, c.y, c.radius * 2.5, sx, sy, '#4ade80', c.radius);
  }

  ctx.restore();
}

// --- СОХРАНЕНИЕ И АВТОРИЗАЦИЯ ---
function buildSaveData() {
  return {
    res: { ...state.res },
    tiles: state.tileMap.serialize(),
    buildings: state.buildings.map(b => ({
      x: Math.round(b.x), y: Math.round(b.y), kind: b.kind, hp: Math.round(b.hp), built: b.built
    })),
    cats: state.cats.map(c => ({
      x: Math.round(c.x), y: Math.round(c.y), type: c.type, job: c.job
    })),
    nodes: state.nodes.map(n => ({
      x: Math.round(n.x),
      y: Math.round(n.y),
      kind: n.kind,
      hitsLeft: n.kind === 'berry' ? null : n.hitsLeft,
      hasBerries: n.hasBerries,
      regrowTimer: Math.round(n.regrowTimer)
    })),
    updatedAt: Date.now()
  };
}

function loadFromSave(save) {
  initCityWorld();
  if (!save) return;
  if (save.res) state.res = { ...state.res, ...save.res };
  if (save.tiles) state.tileMap.load(save.tiles);
  if (Array.isArray(save.buildings) && save.buildings.length > 0) {
    state.buildings = save.buildings
      .filter(b => BUILDINGS[b.kind])
      .map(b => {
        const nb = new Building(b.x, b.y, b.kind, b.built);
        nb.hp = b.hp ?? nb.maxHp;
        return nb;
      });
  }
  if (!state.buildings.some(b => b.kind === 'town_hall')) {
    state.buildings.unshift(new Building(1000, 1000, 'town_hall', true));
  }
  if (Array.isArray(save.cats) && save.cats.length > 0) {
    state.cats = save.cats
      .filter(c => UNITS[c.type])
      .map(c => {
        const nc = new Cat(c.x, c.y, c.type);
        if (c.job) nc.job = c.job;
        return nc;
      });
  }
  if (Array.isArray(save.nodes)) {
    state.nodes = save.nodes.map(n => {
      const node = new ResourceNode(n.x, n.y, n.kind, n.hitsLeft);
      node.hasBerries = n.hasBerries ?? true;
      node.regrowTimer = n.regrowTimer ?? 0;
      return node;
    });
  }
}

async function saveNow() {
  if (!auth.currentUser) return;
  await auth.saveProgress(buildSaveData());
}

const authOverlay = document.getElementById('authOverlay');
const authLogin = document.getElementById('authLogin');
const authPass = document.getElementById('authPass');
const authError = document.getElementById('authError');
let gameStarted = false;
let lastTime = performance.now();

authLogin.value = localStorage.getItem('aerocats_last_login') || '';

function loop(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  update(dt);
  render(dt);
  requestAnimationFrame(loop);
}

async function handleAuth(isRegister) {
  authError.textContent = 'Загрузка...';
  try {
    const save = isRegister
      ? await auth.register(authLogin.value, authPass.value)
      : await auth.login(authLogin.value, authPass.value);

    document.getElementById('player-name').textContent = auth.currentUser;
    loadFromSave(save);
    authOverlay.classList.add('hidden');
    authError.textContent = '';

    if (!gameStarted) {
      gameStarted = true;
      lastTime = performance.now();
      requestAnimationFrame(loop);
      setInterval(saveNow, 15000);
    }
  } catch (err) {
    authError.textContent = err.message;
  }
}

document.getElementById('loginBtn').addEventListener('click', () => handleAuth(false));
document.getElementById('registerBtn').addEventListener('click', () => handleAuth(true));
document.getElementById('saveBtn').addEventListener('click', async () => {
  await saveNow();
  alert('Город сохранён!');
});
document.getElementById('logoutBtn').addEventListener('click', async () => {
  await saveNow();
  auth.logout();
  authPass.value = '';
  accountMenu.classList.add('hidden');
  authOverlay.classList.remove('hidden');
});
window.addEventListener('beforeunload', () => {
  if (auth.currentUser) saveNow();
});
