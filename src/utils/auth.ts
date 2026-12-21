import type { LocalUserAccount } from '../types/media';
import { generateId } from './storage';

const USERS_KEY = 'khronika_users_v1';
const SESSION_KEY = 'khronika_session_v1';

// Pure JS SHA-256 fallback so local password hashing works even on file:// origins where crypto.subtle may be unavailable.
function sha256Fallback(ascii: string): string {
  const utf8 = unescape(encodeURIComponent(ascii));
  const rightRotate = (value: number, amount: number) =>
    (value >>> amount) | (value << (32 - amount));

  const mathPow = Math.pow;
  const maxWord = mathPow(2, 32);
  let result = '';

  const words: number[] = [];
  const asciiBitLength = utf8.length * 8;

  const hash: number[] = [];
  const k: number[] = [];
  let primeCounter = 0;

  const isComposite: Record<number, boolean> = {};
  for (let candidate = 2; primeCounter < 64; candidate += 1) {
    if (!isComposite[candidate]) {
      for (let i = 0; i < 313; i += candidate) {
        isComposite[i] = true;
      }
      hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
      k[primeCounter] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
      primeCounter += 1;
    }
  }

  let padded = utf8 + '\x80';
  while ((padded.length % 64) - 56) padded += '\x00';
  for (let i = 0; i < padded.length; i += 1) {
    const j = padded.charCodeAt(i);
    if (j >> 8) return '';
    words[i >> 2] |= j << (((3 - i) % 4) * 8);
  }
  words[words.length] = (asciiBitLength / maxWord) | 0;
  words[words.length] = asciiBitLength;

  for (let j = 0; j < words.length; ) {
    const w = words.slice(j, (j += 16));
    const oldHash = hash.slice(0);

    for (let i = 0; i < 64; i += 1) {
      const w15 = w[i - 15];
      const w2 = w[i - 2];

      const a = hash[0];
      const e = hash[4];
      const temp1 =
        hash[7] +
        (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
        ((e & hash[5]) ^ (~e & hash[6])) +
        k[i] +
        (w[i] =
          i < 16
            ? w[i]
            : (w[i - 16] +
                (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
                w[i - 7] +
                (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) |
              0);

      const temp2 =
        (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
        ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));

      hash.unshift((temp1 + temp2) | 0);
      hash.pop();
      hash[4] = (hash[4] + temp1) | 0;
    }

    for (let i = 0; i < 8; i += 1) {
      hash[i] = (hash[i] + oldHash[i]) | 0;
    }
  }

  for (let i = 0; i < 8; i += 1) {
    for (let j = 3; j + 1; j -= 1) {
      const b = (hash[i] >> (j * 8)) & 255;
      result += (b < 16 ? '0' : '') + b.toString(16);
    }
  }
  return result;
}

export async function hashPassword(password: string, salt: string): Promise<string> {
  const input = `${salt}:${password}`;
  if (
    typeof crypto !== 'undefined' &&
    crypto.subtle &&
    typeof TextEncoder !== 'undefined'
  ) {
    try {
      const encoded = new TextEncoder().encode(input);
      const digest = await crypto.subtle.digest('SHA-256', encoded);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    } catch {
      // fallback below
    }
  }
  return sha256Fallback(input);
}

export function createSalt(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function loadLocalUsers(): LocalUserAccount[] {
  try {
    const raw = localStorage.getItem(USERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as LocalUserAccount[]) : [];
  } catch {
    return [];
  }
}

function saveLocalUsers(users: LocalUserAccount[]): void {
  try {
    localStorage.setItem(USERS_KEY, JSON.stringify(users));
  } catch {
    throw new Error(
      'Не удалось сохранить профиль в память браузера. Проверьте свободное место или режим приватности.',
    );
  }
}

export function getActiveUser(): LocalUserAccount | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const session = JSON.parse(raw) as { userId?: string; isGuest?: boolean };
    if (session.isGuest || session.userId === 'guest') {
      return {
        id: 'guest',
        username: 'guest',
        displayName: 'Локальный гость',
        passwordHash: '',
        salt: '',
        isGuest: true,
        createdAt: '',
      };
    }
    if (!session.userId) return null;
    const users = loadLocalUsers();
    return users.find((u) => u.id === session.userId) ?? null;
  } catch {
    return null;
  }
}

export function setActiveSession(user: LocalUserAccount): void {
  try {
    localStorage.setItem(
      SESSION_KEY,
      JSON.stringify({ userId: user.id, isGuest: Boolean(user.isGuest) }),
    );
  } catch {
    // ignore
  }
}

export function clearActiveSession(): void {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {
    // ignore
  }
}

export async function registerLocalUser(params: {
  username: string;
  displayName?: string;
  password: string;
}): Promise<LocalUserAccount> {
  const cleanUsername = params.username.trim().toLowerCase();
  const displayName = (params.displayName ?? params.username).trim();

  if (cleanUsername.length < 2 || cleanUsername.length > 32) {
    throw new Error('Логин должен содержать от 2 до 32 символов.');
  }
  if (!/^[a-zа-яё0-9_.-]+$/i.test(cleanUsername)) {
    throw new Error('Логин может содержать только буквы, цифры, точку, дефис и подчёркивание.');
  }
  if (params.password.length < 4) {
    throw new Error('Пароль должен быть не короче 4 символов.');
  }

  const users = loadLocalUsers();
  if (users.some((u) => u.username === cleanUsername)) {
    throw new Error(
      'Пользователь с таким логином уже зарегистрирован на этом устройстве. Выберите другой логин или войдите.',
    );
  }

  const salt = createSalt();
  const passwordHash = await hashPassword(params.password, salt);

  const account: LocalUserAccount = {
    id: generateId('usr'),
    username: cleanUsername,
    displayName: displayName || cleanUsername,
    passwordHash,
    salt,
    createdAt: new Date().toISOString(),
  };

  saveLocalUsers([...users, account]);
  setActiveSession(account);
  return account;
}

export async function loginLocalUser(params: {
  username: string;
  password: string;
}): Promise<LocalUserAccount> {
  const cleanUsername = params.username.trim().toLowerCase();
  if (!cleanUsername) {
    throw new Error('Введите логин.');
  }
  if (!params.password) {
    throw new Error('Введите пароль.');
  }

  const users = loadLocalUsers();
  const found = users.find((u) => u.username === cleanUsername);
  if (!found) {
    throw new Error('Профиль с таким логином не найден. Проверьте ввод или зарегистрируйтесь.');
  }

  const candidateHash = await hashPassword(params.password, found.salt);
  if (!constantTimeEqual(candidateHash, found.passwordHash)) {
    throw new Error('Неверный пароль. Попробуйте ещё раз.');
  }

  setActiveSession(found);
  return found;
}

export function loginAsGuest(): LocalUserAccount {
  const guest: LocalUserAccount = {
    id: 'guest',
    username: 'guest',
    displayName: 'Локальный гость',
    passwordHash: '',
    salt: '',
    isGuest: true,
    createdAt: new Date().toISOString(),
  };
  setActiveSession(guest);
  return guest;
}
