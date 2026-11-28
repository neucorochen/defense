export const CONFIG = {
  WORLD_W: 2000,
  WORLD_H: 2000,
  RAID_POWER_REQ: 100,
  BASE_STORAGE_CAP: 300,
  LONG_PRESS_MS: 420,
  MAX_DPR: 2 // оптимизация для экранов телефонов
};

export const SPRITE_PATHS = {
  idle: './assets/Снимок экрана 2026-11-28 163304-Photoroom.png',
  builder: './assets/Gemini_Generated_Image_3zqo283zqo283zqo-Photoroom.png',
  miner: './assets/Gemini_Generated_Image_h45zuhh45zuhh45z-Photoroom.png',
  lumberjack: './assets/Gemini_Generated_Image_h2fzjzh2fzjzh2fz-Photoroom.png',
  ranged: './assets/Gemini_Generated_Image_q1aywtq1aywtq1ay-Photoroom.png',
  melee: './assets/Снимок экрана 2026-11-28 165929-Photoroom.png'
};

export const UNITS = {
  worker: { costCoins: 30, hp: 70, speed: 95, power: 5, radius: 22 },
  ranged: { costCoins: 60, hp: 90, speed: 105, dmg: 14, range: 210, cooldown: 1.1, power: 25, radius: 24 },
  melee:  { costCoins: 55, hp: 160, speed: 90, dmg: 22, range: 44, cooldown: 0.9, power: 25, radius: 25 }
};

export const BUILDINGS = {
  castle:  { name: 'Аква-Замок', hp: 600, radius: 56, color: '#38bdf8', power: 20, cost: {} },
  farm:    { name: 'Ферма',      hp: 150, radius: 34, color: '#84cc16', power: 10, cost: { wood: 40 } },
  pen:     { name: 'Загон',      hp: 160, radius: 38, color: '#2dd4bf', power: 15, cost: { wood: 50, stone: 20 } },
  storage: { name: 'Склад',      hp: 220, radius: 36, color: '#60a5fa', power: 15, cost: { wood: 60, stone: 30 }, bonusCap: 250 },
  tower:   { name: 'Башня',      hp: 260, radius: 30, color: '#0284c7', power: 30, cost: { wood: 50, stone: 50 }, range: 260, dmg: 18, cooldown: 1.0 }
};
