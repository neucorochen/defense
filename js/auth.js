import { CONFIG } from './config.js';

async function hashPassword(password) {
  if (window.crypto && window.crypto.subtle) {
    const data = new TextEncoder().encode(password);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(hashBuffer))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Запасной хэш, если игра открыта не по HTTPS
  let hash = 5381;
  for (let i = 0; i < password.length; i++) {
    hash = ((hash << 5) + hash) + password.charCodeAt(i);
  }
  return 'fb_' + (hash >>> 0).toString(16);
}

function sanitizeLogin(login) {
  return login.trim().toLowerCase().replace(/[^a-z0-9а-яё_-]/gi, '');
}

export class AuthManager {
  constructor() {
    this.currentUser = null;
  }

  get dbUrl() {
    return (CONFIG.FIREBASE_DB_URL || '').trim().replace(/\/+$/, '');
  }

  async _readUser(login) {
    if (this.dbUrl) {
      const res = await fetch(`${this.dbUrl}/users/${encodeURIComponent(login)}.json`);
      if (!res.ok) {
        if (res.status === 401) throw new Error('Нет доступа к Firebase (проверь вкладку Rules → users).');
        if (res.status === 404) throw new Error('Неверная ссылка FIREBASE_DB_URL в config.js.');
        throw new Error(`Ошибка Firebase (${res.status}).`);
      }
      return await res.json();
    }
    const raw = localStorage.getItem(`aerocats_user_${login}`);
    return raw ? JSON.parse(raw) : null;
  }

  async _writeUser(login, data) {
    if (this.dbUrl) {
      const res = await fetch(`${this.dbUrl}/users/${encodeURIComponent(login)}.json`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
      if (!res.ok) {
        if (res.status === 401) throw new Error('Firebase запретил запись (проверь Rules → .write: true).');
        throw new Error(`Не удалось сохранить аккаунт (${res.status}).`);
      }
    } else {
      localStorage.setItem(`aerocats_user_${login}`, JSON.stringify(data));
    }
  }

  async register(rawLogin, password) {
    const login = sanitizeLogin(rawLogin);
    if (login.length < 3) throw new Error('Логин от 3 символов (буквы/цифры).');
    if (password.length < 4) throw new Error('Пароль от 4 символов.');

    const existing = await this._readUser(login);
    if (existing) throw new Error('Этот логин уже занят.');

    const passwordHash = await hashPassword(password);
    const userData = {
      login,
      passwordHash,
      createdAt: Date.now(),
      save: null
    };
    await this._writeUser(login, userData);
    this.currentUser = login;
    localStorage.setItem('aerocats_last_login', login);
    return null;
  }

  async login(rawLogin, password) {
    const login = sanitizeLogin(rawLogin);
    const userData = await this._readUser(login);
    if (!userData) throw new Error('Аккаунт не найден.');

    const passwordHash = await hashPassword(password);
    if (userData.passwordHash !== passwordHash) throw new Error('Неверный пароль.');

    this.currentUser = login;
    localStorage.setItem('aerocats_last_login', login);
    return userData.save || null;
  }

  async saveProgress(saveObj) {
    if (!this.currentUser) return;
    if (this.dbUrl) {
      await fetch(`${this.dbUrl}/users/${encodeURIComponent(this.currentUser)}/save.json`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(saveObj)
      });
    } else {
      const userData = await this._readUser(this.currentUser);
      if (userData) {
        userData.save = saveObj;
        await this._writeUser(this.currentUser, userData);
      }
    }
  }

  logout() {
    this.currentUser = null;
  }
}
