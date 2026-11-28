import { CONFIG, UNITS, BUILDINGS } from './config.js';
import { JellyBody } from './physics.js';

export class Cat {
  constructor(x, y, type = 'worker') {
    this.id = Math.random().toString(36).slice(2, 9);
    this.x = x;
    this.y = y;
    this.type = type; // 'worker' | 'yellow' | 'cactus'
    this.job = 'idle'; // для worker: 'idle' | 'builder' | 'miner' | 'lumberjack'

    const spec = UNITS[type] || UNITS.worker;
    this.speed = spec.speed;
    this.radius = spec.radius;
    this.workTimer = 0;
    this.jelly = new JellyBody();
    this.jelly.squish(0.35);
    this.wanderAngle = Math.random() * Math.PI * 2;
  }

  getSpriteKey() {
    return this.type === 'worker' ? this.job : this.type;
  }

  setJob(newJob) {
    if (this.type !== 'worker') return;
    this.job = newJob;
    this.jelly.squish(0.45);
  }
}

export class Building {
  constructor(x, y, kind, built = false) {
    const spec = BUILDINGS[kind];
    this.x = x;
    this.y = y;
    this.kind = kind;
    this.radius = spec.radius;
    this.maxHp = spec.hp;
    this.hp = built ? spec.hp : Math.floor(spec.hp * 0.25);
    this.built = built;
    this.isStatic = true;
    this.jelly = new JellyBody(140, 8);
    this.jelly.squish(0.3);
  }
}

export class ResourceNode {
  constructor(x, y, kind, hitsLeft = null) {
    this.x = x;
    this.y = y;
    this.kind = kind; // 'berry' | 'tree' | 'ore'
    this.radius = kind === 'tree' ? 36 : kind === 'berry' ? 28 : 22;
    this.isStatic = true;
    this.hasBerries = true;
    this.regrowTimer = 0;
    this.hitsLeft = kind === 'berry' ? Infinity : (hitsLeft ?? CONFIG.NODE_MAX_HITS);
    this.jelly = new JellyBody(150, 9);
  }

  harvestBerries() {
    if (this.kind !== 'berry' || !this.hasBerries) return false;
    this.hasBerries = false;
    this.regrowTimer = CONFIG.BUSH_REGROW_TIME;
    this.jelly.squish(0.35);
    return true;
  }

  // Удар по дереву или руде: возвращает true, если объект разрушен
  hit() {
    if (this.kind === 'berry') return false;
    this.hitsLeft -= 1;
    this.jelly.squish(0.3);
    return this.hitsLeft <= 0;
  }
}
