import { UNITS, BUILDINGS } from './config.js';
import { JellyBody } from './physics.js';

export class Cat {
  constructor(x, y, type = 'worker', team = 'player') {
    this.id = Math.random().toString(36).slice(2, 9);
    this.x = x;
    this.y = y;
    this.type = type; // 'worker' | 'ranged' | 'melee'
    this.job = 'idle'; // для worker: 'idle' | 'builder' | 'miner' | 'lumberjack'
    this.team = team;

    const spec = UNITS[type];
    this.hp = spec.hp;
    this.maxHp = spec.hp;
    this.speed = spec.speed;
    this.radius = spec.radius;
    this.cooldown = 0;
    this.workTimer = 0;
    this.jelly = new JellyBody();
    this.jelly.squish(0.35);
    this.targetX = x;
    this.targetY = y;
  }

  getSpriteKey() {
    return this.type === 'worker' ? this.job : this.type;
  }

  setJob(newJob) {
    if (this.type !== 'worker') return;
    this.job = newJob;
    this.jelly.squish(0.45);
  }

  takeDamage(amount) {
    this.hp -= amount;
    this.jelly.squish(0.35);
  }
}

export class Building {
  constructor(x, y, kind, team = 'player', built = false) {
    const spec = BUILDINGS[kind];
    this.x = x;
    this.y = y;
    this.kind = kind;
    this.team = team;
    this.radius = spec.radius;
    this.maxHp = spec.hp;
    this.hp = built ? spec.hp : Math.floor(spec.hp * 0.25);
    this.built = built;
    this.isStatic = true;
    this.timer = 0;
    this.jelly = new JellyBody(140, 8);
    this.jelly.squish(0.3);
  }

  takeDamage(amount) {
    this.hp -= amount;
    this.jelly.squish(0.25);
  }
}

export class ResourceNode {
  constructor(x, y, kind) {
    this.x = x;
    this.y = y;
    this.kind = kind; // 'berry' | 'tree' | 'crystal'
    this.radius = kind === 'berry' ? 18 : 26;
    this.amount = 100;
    this.isStatic = true;
    this.jelly = new JellyBody(150, 9);
  }
}

export class Animal {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.radius = 14;
    this.angle = Math.random() * Math.PI * 2;
    this.jelly = new JellyBody(160, 7);
    this.breedTimer = 15;
  }
}

export class BubbleProjectile {
  constructor(x, y, target, dmg, team) {
    this.x = x;
    this.y = y;
    this.target = target;
    this.dmg = dmg;
    this.team = team;
    this.speed = 320;
    this.radius = 9;
    this.alive = true;
    this.jelly = new JellyBody(220, 6);
    this.jelly.squish(0.4);
  }
}
