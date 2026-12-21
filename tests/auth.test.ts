import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearActiveSession,
  getActiveUser,
  loadLocalUsers,
  loginAsGuest,
  loginLocalUser,
  registerLocalUser,
} from '../src/utils/auth';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

describe('local auth', () => {
  beforeEach(() => {
    Object.defineProperty(globalThis, 'localStorage', {
      value: createMemoryStorage(),
      configurable: true,
      writable: true,
    });
  });

  it('registers a local user with salted hash and activates session', async () => {
    const user = await registerLocalUser({
      username: 'Danil',
      displayName: 'Данил',
      password: 'secret123',
    });

    expect(user.username).toBe('danil');
    expect(user.displayName).toBe('Данил');
    expect(user.passwordHash).toHaveLength(64);
    expect(user.passwordHash).not.toContain('secret123');
    expect(getActiveUser()?.id).toBe(user.id);
    expect(loadLocalUsers()).toHaveLength(1);
  });

  it('rejects duplicate usernames and short passwords with Russian errors', async () => {
    await registerLocalUser({ username: 'ivan', password: 'pass1234' });

    await expect(
      registerLocalUser({ username: 'IVAN', password: 'pass1234' }),
    ).rejects.toThrow(/уже зарегистрирован/);

    await expect(
      registerLocalUser({ username: 'oleg', password: '123' }),
    ).rejects.toThrow(/не короче 4 символов/);
  });

  it('authenticates valid credentials and rejects wrong passwords', async () => {
    await registerLocalUser({ username: 'anna', password: 'mypassword' });
    clearActiveSession();
    expect(getActiveUser()).toBeNull();

    await expect(
      loginLocalUser({ username: 'anna', password: 'wrong' }),
    ).rejects.toThrow(/Неверный пароль/);

    const logged = await loginLocalUser({ username: 'anna', password: 'mypassword' });
    expect(logged.username).toBe('anna');
    expect(getActiveUser()?.username).toBe('anna');
  });

  it('supports guest mode without password', () => {
    const guest = loginAsGuest();
    expect(guest.isGuest).toBe(true);
    expect(getActiveUser()?.id).toBe('guest');
  });
});
