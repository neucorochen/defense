// Укажи свой URL Firebase Realtime Database (например, https://aerocats-default-rtdb.europe-west1.firebasedatabase.app)
// Если оставить пустым, игра автоматически использует локальных соперников для тестов.
const FIREBASE_DB_URL = 'https://console.firebase.google.com/project/defense-7d99c/database/defense-7d99c-default-rtdb/data/~2F';

export class MultiplayerManager {
  constructor() {
    this.playerId = localStorage.getItem('aerocats_uid') || ('cat_' + Math.random().toString(36).slice(2, 8));
    localStorage.setItem('aerocats_uid', this.playerId);
  }

  async uploadBase(buildings, powerScore) {
    if (!FIREBASE_DB_URL) return;
    const payload = {
      name: `База ${this.playerId}`,
      power: powerScore,
      updatedAt: Date.now(),
      buildings: buildings.map(b => ({ x: Math.round(b.x), y: Math.round(b.y), kind: b.kind }))
    };
    try {
      await fetch(`${FIREBASE_DB_URL}/bases/${this.playerId}.json`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
    } catch (e) {
      console.warn('Ошибка синхронизации базы:', e);
    }
  }

  async findRaidTarget() {
    if (FIREBASE_DB_URL) {
      try {
        const res = await fetch(`${FIREBASE_DB_URL}/bases.json`);
        const data = await res.json();
        if (data) {
          const others = Object.entries(data)
            .filter(([id]) => id !== this.playerId)
            .map(([, val]) => val);
          if (others.length > 0) {
            return others[Math.floor(Math.random() * others.length)];
          }
        }
      } catch (e) {
        console.warn('Не удалось загрузить игроков, запуск тренировочного рейда');
      }
    }

    // Встроенная база-соперник (работает сразу без сервера)
    return {
      name: 'Аква-Остров Соперника',
      power: 110,
      buildings: [
        { x: 1000, y: 1000, kind: 'castle' },
        { x: 880, y: 950, kind: 'tower' },
        { x: 1120, y: 950, kind: 'tower' },
        { x: 1000, y: 860, kind: 'storage' },
        { x: 920, y: 1100, kind: 'farm' }
      ]
    };
  }
}
