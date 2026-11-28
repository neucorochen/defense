export class JellyBody {
  constructor(stiffness = 180, damping = 10) {
    this.scaleX = 1;
    this.scaleY = 1;
    this.velX = 0;
    this.velY = 0;
    this.stiffness = stiffness;
    this.damping = damping;
    this.wobblePhase = Math.random() * Math.PI * 2;
  }

  // Импульс сжатия/растяжения
  squish(amount = 0.28) {
    this.velX += amount * 14;
    this.velY -= amount * 14;
  }

  update(dt, isMoving = false) {
    // Закон Гука для возврата к (1, 1)
    const forceX = (1 - this.scaleX) * this.stiffness;
    const forceY = (1 - this.scaleY) * this.stiffness;

    this.velX = (this.velX + forceX * dt) * Math.exp(-this.damping * dt);
    this.velY = (this.velY + forceY * dt) * Math.exp(-this.damping * dt);

    this.scaleX += this.velX * dt;
    this.scaleY += this.velY * dt;

    // Лёгкое «дыхание» и пружинистая походка
    this.wobblePhase += dt * (isMoving ? 10 : 3);
    const wave = Math.sin(this.wobblePhase) * (isMoving ? 0.07 : 0.025);

    return {
      sx: Math.max(0.55, Math.min(1.5, this.scaleX + wave)),
      sy: Math.max(0.55, Math.min(1.5, this.scaleY - wave))
    };
  }
}

// Мягкое желейное отталкивание двух кругов
export function resolveSoftCollision(a, b, dt) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const distSq = dx * dx + dy * dy;
  const minDist = a.radius + b.radius;

  if (distSq > 0.001 && distSq < minDist * minDist) {
    const dist = Math.sqrt(distSq);
    const overlap = (minDist - dist) * 0.5;
    const nx = dx / dist;
    const ny = dy / dist;
    const push = overlap * Math.min(1, dt * 12);

    if (!a.isStatic) { a.x -= nx * push; a.y -= ny * push; }
    if (!b.isStatic) { b.x += nx * push; b.y += ny * push; }
  }
}
