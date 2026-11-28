import { CONFIG } from './config.js';

export class TileMap {
  constructor() {
    this.size = CONFIG.TILE_SIZE;
    this.cols = Math.ceil(CONFIG.WORLD_W / this.size);
    this.rows = Math.ceil(CONFIG.WORLD_H / this.size);
    // Храним только нестандартные плитки (вода, грязь, тротуар), остальное — трава
    this.tiles = {}; // ключ "col,row" -> 'water' | 'mud' | 'sidewalk'
  }

  key(col, row) {
    return `${col},${row}`;
  }

  worldToGrid(x, y) {
    return {
      col: Math.floor(x / this.size),
      row: Math.floor(y / this.size)
    };
  }

  get(col, row) {
    return this.tiles[this.key(col, row)] || 'grass';
  }

  set(col, row, type) {
    if (col < 0 || row < 0 || col >= this.cols || row >= this.rows) return;
    if (type === 'grass') {
      delete this.tiles[this.key(col, row)];
    } else {
      this.tiles[this.key(col, row)] = type;
    }
  }

  // Генерация озёр (воды) и участков грязи вокруг города
  generateNatural() {
    this.tiles = {};
    const centerCol = Math.floor(1000 / this.size);
    const centerRow = Math.floor(1000 / this.size);

    const makePatch = (type, count, radiusMin, radiusMax) => {
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const dist = 4 + Math.random() * 7;
        const cx = Math.round(centerCol + Math.cos(angle) * dist);
        const cy = Math.round(centerRow + Math.sin(angle) * dist);
        const r = radiusMin + Math.floor(Math.random() * (radiusMax - radiusMin + 1));

        for (let dx = -r; dx <= r; dx++) {
          for (let dy = -r; dy <= r; dy++) {
            if (dx * dx + dy * dy <= r * r + 0.5) {
              const col = cx + dx;
              const row = cy + dy;
              // Не заливаем центр вокруг Мэрии
              if (Math.hypot(col - centerCol, row - centerRow) > 2.5) {
                this.set(col, row, type);
              }
            }
          }
        }
      }
    };

    makePatch('water', 4, 1, 2);
    makePatch('mud', 5, 1, 2);
  }

  serialize() {
    return { ...this.tiles };
  }

  load(savedTiles) {
    if (savedTiles && typeof savedTiles === 'object') {
      this.tiles = { ...savedTiles };
    } else {
      this.generateNatural();
    }
  }

  // Отрисовка одной плитки (используется и для поля, и для перетаскивания тротуара)
  drawTile(ctx, x, y, type, time = 0) {
    const s = this.size;
    const pad = 2;

    if (type === 'grass') {
      ctx.fillStyle = ((Math.floor(x / s) + Math.floor(y / s)) % 2 === 0) ? '#8be86b' : '#81df62';
      ctx.fillRect(x, y, s, s);
      // Лёгкий контур плитки земли
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, s - 1, s - 1);
      return;
    }

    if (type === 'water') {
      const grad = ctx.createLinearGradient(x, y, x, y + s);
      grad.addColorStop(0, '#4fd1ff');
      grad.addColorStop(1, '#199ef3');
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, s, s);

      // Бегущие волны (Frutiger Aero)
      const shift = Math.sin(time * 2.5 + x * 0.05) * 4;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + 12, y + s * 0.35 + shift);
      ctx.quadraticCurveTo(x + s * 0.5, y + s * 0.25 + shift, x + s - 12, y + s * 0.35 + shift);
      ctx.moveTo(x + 16, y + s * 0.7 - shift);
      ctx.quadraticCurveTo(x + s * 0.5, y + s * 0.6 - shift, x + s - 16, y + s * 0.7 - shift);
      ctx.stroke();
      return;
    }

    if (type === 'mud') {
      ctx.fillStyle = '#8b5e3c';
      ctx.fillRect(x, y, s, s);
      // Текстура комков грязи
      ctx.fillStyle = '#6f472b';
      ctx.beginPath();
      ctx.ellipse(x + s * 0.3, y + s * 0.32, 13, 9, 0.3, 0, Math.PI * 2);
      ctx.ellipse(x + s * 0.7, y + s * 0.65, 15, 10, -0.2, 0, Math.PI * 2);
      ctx.ellipse(x + s * 0.65, y + s * 0.25, 8, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
      ctx.strokeRect(x + 0.5, y + 0.5, s - 1, s - 1);
      return;
    }

    if (type === 'sidewalk') {
      ctx.fillStyle = '#a8b5c2';
      ctx.fillRect(x + pad, y + pad, s - pad * 2, s - pad * 2);

      // Каменные плитки тротуара с глянцевым бликом
      const bricks = [
        [6, 6, 32, 20], [42, 6, 32, 20],
        [6, 30, 20, 20], [30, 30, 44, 20],
        [6, 54, 38, 20], [48, 54, 26, 20]
      ];
      for (const [bx, by, bw, bh] of bricks) {
        ctx.fillStyle = '#cfd9e3';
        ctx.fillRect(x + bx, y + by, bw, bh);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
        ctx.fillRect(x + bx + 2, y + by + 2, bw - 4, 4);
        ctx.strokeStyle = '#7f8f9f';
        ctx.lineWidth = 1;
        ctx.strokeRect(x + bx, y + by, bw, bh);
      }
    }
  }

  // Рисуем только видимые на экране плитки (максимальная оптимизация)
  render(ctx, camera, viewW, viewH, time) {
    const startCol = Math.max(0, Math.floor((camera.x - viewW / 2) / this.size) - 1);
    const endCol = Math.min(this.cols - 1, Math.ceil((camera.x + viewW / 2) / this.size) + 1);
    const startRow = Math.max(0, Math.floor((camera.y - viewH / 2) / this.size) - 1);
    const endRow = Math.min(this.rows - 1, Math.ceil((camera.y + viewH / 2) / this.size) + 1);

    for (let r = startRow; r <= endRow; r++) {
      for (let c = startCol; c <= endCol; c++) {
        const type = this.get(c, r);
        this.drawTile(ctx, c * this.size, r * this.size, type, time);
      }
    }
  }
}
