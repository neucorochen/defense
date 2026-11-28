export const CONFIG = {
  FIREBASE_DB_URL: 'https://console.firebase.google.com/project/defense-7d99c/database/defense-7d99c-default-rtdb/data/~2F', // Твоя ссылка Firebase без слэша на конце
  WORLD_W: 2000,
  WORLD_H: 2000,
  TILE_SIZE: 80,
  SIDEWALK_COST: { coins: 5 },
  BASE_STORAGE_CAP: 300,
  NODE_COUNTS: { tree: 16, ore: 16, berry: 16 },
  NODE_MAX_HITS: 10,
  BUSH_REGROW_TIME: 16,
  FOOD_TICK_SEC: 4,
  FOOD_PER_CAT: 0.7,
  LONG_PRESS_MS: 420,
  MAX_DPR: 2
};

export const SPRITE_PATHS = {
  // Котики
  idle: './assets/Снимок экрана 2026-11-28 163304-Photoroom.png',
  builder: './assets/Gemini_Generated_Image_3zqo283zqo283zqo-Photoroom.png',
  miner: './assets/Gemini_Generated_Image_h45zuhh45zuhh45z-Photoroom.png',
  lumberjack: './assets/Gemini_Generated_Image_h2fzjzh2fzjzh2fz-Photoroom.png',
  yellow: './assets/Gemini_Generated_Image_q1aywtq1aywtq1ay-Photoroom.png',
  cactus: './assets/Снимок экрана 2026-11-28 165929-Photoroom.png',

  // Природа
  tree: './assets/Gemini_Generated_Image_7jadw97jadw97jad-Photoroom.png',
  bush_full: './assets/Gemini_Generated_Image_tgsi35tgsi35tgsi-Photoroom.png',
  bush_empty: './assets/Gemini_Generated_Image_f1pvmbf1pvmbf1pv-Photoroom.png',
  ore: './assets/изображение-Photoroom(19).png',

  // Здания
  meat_farm: './assets/изображение-Photoroom(23).png',
  storage: './assets/изображение-Photoroom(24).png',
  town_hall: './assets/изображение-Photoroom(25).png'
};

export const UNITS = {
  worker: { costCoins: 30, speed: 95, radius: 22 },
  yellow: { costCoins: 55, speed: 100, radius: 24, workBonus: 8 },
  cactus: { costCoins: 55, speed: 90, radius: 25, workBonus: 10 }
};

export const BUILDINGS = {
  town_hall: { name: 'Мэрия',         hp: 500, radius: 58, color: '#38bdf8', cost: {} },
  meat_farm: { name: 'Ферма с мясом', hp: 160, radius: 40, color: '#fb7185', cost: { wood: 45, ore: 15 } },
  storage:   { name: 'Хранилище',     hp: 220, radius: 36, color: '#60a5fa', cost: { wood: 60, ore: 30 }, bonusCap: 250 }
};
