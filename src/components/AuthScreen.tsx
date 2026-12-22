import React, { useState } from 'react';
import { Cloud, Lock, LogIn, UserCheck, UserPlus } from 'lucide-react';
import { signInWithGoogle } from '../lib/firebase';
import type { LocalUserAccount } from '../types/media';
import {
  loadLocalUsers,
  loginAsGuest,
  loginLocalUser,
  registerLocalUser,
} from '../utils/auth';

interface AuthScreenProps {
  onAuthenticated: (user: LocalUserAccount) => void;
  onCloudAuthenticated?: () => void;
}

export function AuthScreen({ onAuthenticated, onCloudAuthenticated }: AuthScreenProps) {
  const existingUsers = loadLocalUsers();
  const [mode, setMode] = useState<'login' | 'register'>(
    existingUsers.length > 0 ? 'login' : 'register',
  );
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [cloudLoading, setCloudLoading] = useState(false);

  const handleGoogleLogin = async () => {
    setError('');
    setCloudLoading(true);
    try {
      await signInWithGoogle();
      onCloudAuthenticated?.();
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/popup-closed-by-user') {
        setError('Окно входа было закрыто. Попробуйте снова, чтобы включить облачную синхронизацию.');
      } else if (code === 'auth/popup-blocked') {
        setError('Браузер заблокировал всплывающее окно входа. Разрешите всплывающие окна или используйте локальный профиль.');
      } else {
        setError(
          'Не удалось войти через Google. Вы можете повторить попытку или продолжить локально.',
        );
      }
    } finally {
      setCloudLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const user =
        mode === 'register'
          ? await registerLocalUser({ username, displayName, password })
          : await loginLocalUser({ username, password });
      onAuthenticated(user);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Не удалось выполнить вход. Проверьте введённые данные.',
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-8 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <div className="w-full max-w-md space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:rounded-xl sm:p-7 dark:border-slate-800 dark:bg-slate-900">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Хроника
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Планировщик очереди просмотров и расчёта времени — с синхронизацией через
            аккаунт или полностью локально для флешки.
          </p>
        </div>

        <button
          type="button"
          onClick={handleGoogleLogin}
          disabled={cloudLoading || loading}
          className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg bg-fern-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-fern-700 disabled:opacity-60 dark:bg-fern-500 dark:hover:bg-fern-600"
        >
          <Cloud className="h-4 w-4 shrink-0" aria-hidden="true" />
          {cloudLoading ? 'Выполняется вход...' : 'Войти через Google (синхронизация)'}
        </button>

        <div className="relative flex items-center py-0.5">
          <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
          <span className="mx-3 shrink-0 text-xs font-medium text-slate-400 dark:text-slate-500">
            или локальный профиль
          </span>
          <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
        </div>

        <div className="flex gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError('');
            }}
            className={`flex min-h-[40px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-3 py-2 text-xs font-medium transition-colors ${
              mode === 'register'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-slate-100'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
            Регистрация
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError('');
            }}
            className={`flex min-h-[40px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-3 py-2 text-xs font-medium transition-colors ${
              mode === 'login'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-slate-100'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
            Вход ({existingUsers.length})
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="auth-username"
              className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Логин
            </label>
            <input
              id="auth-username"
              type="text"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="alexey"
              className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 placeholder-slate-400 focus:border-fern-600 focus:outline-none focus:ring-2 focus:ring-fern-600/20 sm:text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          {mode === 'register' && (
            <div>
              <label
                htmlFor="auth-display"
                className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Имя (необязательно)
              </label>
              <input
                id="auth-display"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Алексей"
                className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 placeholder-slate-400 focus:border-fern-600 focus:outline-none focus:ring-2 focus:ring-fern-600/20 sm:text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="auth-password"
              className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Пароль
            </label>
            <input
              id="auth-password"
              type="password"
              autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Минимум 4 символа"
              className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 placeholder-slate-400 focus:border-fern-600 focus:outline-none focus:ring-2 focus:ring-fern-600/20 sm:text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <button
            type="submit"
            disabled={loading || cloudLoading}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-fern-600 bg-white px-4 py-2.5 text-sm font-medium text-fern-700 transition-colors hover:bg-fern-50 disabled:opacity-60 dark:border-fern-500 dark:bg-slate-900 dark:text-fern-300 dark:hover:bg-slate-800"
          >
            <Lock className="h-4 w-4" aria-hidden="true" />
            {loading
              ? 'Проверка...'
              : mode === 'register'
                ? 'Создать локальный профиль'
                : 'Войти локально'}
          </button>
        </form>

        {existingUsers.length > 0 && mode === 'login' && (
          <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
            <p className="mb-2 text-xs font-medium text-slate-500 dark:text-slate-400">
              Зарегистрированные локально профили:
            </p>
            <div className="flex flex-wrap gap-2">
              {existingUsers.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => setUsername(u.username)}
                  className="min-h-[40px] rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  {u.displayName} (@{u.username})
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
          <button
            type="button"
            onClick={() => onAuthenticated(loginAsGuest())}
            disabled={loading || cloudLoading}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-slate-200 px-4 py-2.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <UserCheck className="h-4 w-4" aria-hidden="true" />
            Продолжить как гость (без пароля)
          </button>
        </div>
      </div>
    </div>
  );
}
