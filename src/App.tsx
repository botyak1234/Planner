import { useEffect, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  Archive,
  CalendarClock,
  Cloud,
  Download,
  FolderCog,
  HardDrive,
  Library,
  LogOut,
  Menu,
  Moon,
  PlayCircle,
  Plus,
  Sun,
  User,
  X,
} from 'lucide-react';
import { ActiveView } from './components/ActiveView';
import { AuthScreen } from './components/AuthScreen';
import { CategoryModal } from './components/CategoryModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ItemModal } from './components/ItemModal';
import { LibraryView } from './components/LibraryView';
import { PlannerView } from './components/PlannerView';
import { PortableView } from './components/PortableView';
import { DEFAULT_CATEGORIES, createSeedItems } from './data/defaults';
import { auth, logOutFirebase } from './lib/firebase';
import type {
  AppView,
  LocalUserAccount,
  MediaCategory,
  MediaItem,
  MediaStatus,
} from './types/media';
import { clearActiveSession, getActiveUser } from './utils/auth';
import { cloudApi } from './utils/cloudApi';
import { generatePortableHtml } from './utils/portableHtml';
import {
  generateId,
  getPlannerStorageKey,
  loadInitialTheme,
  loadPlannerState,
  savePlannerState,
  saveTheme,
  todayISO,
} from './utils/storage';

const VIEW_TITLES: Record<AppView, string> = {
  active: 'Сейчас в работе',
  planner: 'Очередь и план по времени',
  library: 'Вся библиотека',
  completed: 'Завершённые',
  portable: 'Флешка и перенос',
};

const MOBILE_SHORT_LABELS: Record<AppView, string> = {
  active: 'В работе',
  planner: 'Время',
  library: 'Список',
  completed: 'Готово',
  portable: 'Флешка',
};

interface ActiveIdentity {
  mode: 'local' | 'cloud';
  id: string;
  displayName: string;
}

function readExistingLocalLibrary(): {
  categories: MediaCategory[];
  items: MediaItem[];
} | null {
  try {
    const raw = localStorage.getItem(getPlannerStorageKey('guest'));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      categories?: MediaCategory[];
      items?: MediaItem[];
    };
    if (!Array.isArray(parsed.items) || parsed.items.length === 0) return null;
    return {
      categories:
        Array.isArray(parsed.categories) && parsed.categories.length > 0
          ? parsed.categories
          : DEFAULT_CATEGORIES,
      items: parsed.items,
    };
  } catch {
    return null;
  }
}

function PlannerShell({
  identity,
  onLogout,
}: {
  identity: ActiveIdentity;
  onLogout: () => void;
}) {
  const isCloud = identity.mode === 'cloud';
  const [theme, setTheme] = useState<'light' | 'dark'>(() => loadInitialTheme());
  const [categories, setCategories] = useState<MediaCategory[]>(() =>
    isCloud ? DEFAULT_CATEGORIES : loadPlannerState(identity.id).categories,
  );
  const [items, setItems] = useState<MediaItem[]>(() =>
    isCloud ? [] : loadPlannerState(identity.id).items,
  );
  const [cloudLoading, setCloudLoading] = useState(isCloud);
  const [activeView, setActiveView] = useState<AppView>('active');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MediaItem | null>(null);
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [actionError, setActionError] = useState('');
  const [localMigrationCount, setLocalMigrationCount] = useState(0);
  const [migrating, setMigrating] = useState(false);
  const [migrationBannerDismissed, setMigrationBannerDismissed] = useState(false);

  const [deletedUndo, setDeletedUndo] = useState<{
    item: MediaItem;
    timer: number;
  } | null>(null);

  const latestItemsRef = useRef<MediaItem[]>(items);
  latestItemsRef.current = items;

  const refreshCloudLibrary = async () => {
    const library = await cloudApi.getLibrary();
    setCategories(library.categories.length > 0 ? library.categories : DEFAULT_CATEGORIES);
    setItems(library.items);
    setTheme(library.theme);
  };

  useEffect(() => {
    let cancelled = false;
    setActionError('');

    if (isCloud) {
      setCloudLoading(true);
      const localBackup = readExistingLocalLibrary();
      setLocalMigrationCount(localBackup ? localBackup.items.length : 0);
      setMigrationBannerDismissed(false);

      cloudApi
        .getLibrary()
        .then((library) => {
          if (cancelled) return;
          setCategories(
            library.categories.length > 0 ? library.categories : DEFAULT_CATEGORIES,
          );
          setItems(library.items);
          setTheme(library.theme);
        })
        .catch((err) => {
          if (cancelled) return;
          setActionError(
            err instanceof Error
              ? err.message
              : 'Не удалось загрузить данные аккаунта. Попробуйте обновить страницу.',
          );
        })
        .finally(() => {
          if (!cancelled) setCloudLoading(false);
        });
    } else {
      const loaded = loadPlannerState(identity.id);
      setCategories(loaded.categories);
      setItems(loaded.items);
      setCloudLoading(false);
      setLocalMigrationCount(0);
    }

    return () => {
      cancelled = true;
    };
  }, [identity.id, isCloud]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    saveTheme(theme);
  }, [theme]);

  useEffect(() => {
    if (isCloud) return;
    const res = savePlannerState(categories, items, theme, identity.id);
    if (!res.ok && res.error) {
      setActionError(res.error);
    }
  }, [categories, items, theme, identity.id, isCloud]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isInput || itemModalOpen || categoryModalOpen) return;
      if (e.key === 'n' || e.key === 'N' || e.key === 'т' || e.key === 'Т') {
        e.preventDefault();
        setEditingItem(null);
        setItemModalOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [itemModalOpen, categoryModalOpen]);

  const reportError = (err: unknown, fallback: string) => {
    setActionError(err instanceof Error && err.message ? err.message : fallback);
  };

  const handleToggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    const prev = theme;
    setTheme(next);
    if (isCloud) {
      cloudApi.updateTheme(next).catch((err) => {
        setTheme(prev);
        reportError(err, 'Не удалось сохранить тему оформления.');
      });
    }
  };

  const handleSaveItem = (
    data: Omit<MediaItem, 'id' | 'createdAt' | 'updatedAt' | 'queueOrder'> & {
      id?: string;
    },
  ) => {
    setActionError('');
    const now = new Date().toISOString();
    const prevItems = latestItemsRef.current;

    if (data.id) {
      const targetId = data.id;
      setItems((prev) =>
        prev.map((it) =>
          it.id === targetId ? { ...it, ...data, id: it.id, updatedAt: now } : it,
        ),
      );

      if (isCloud) {
        const { id: _ignored, ...payload } = data;
        cloudApi
          .updateItem(targetId, payload)
          .then((saved) => {
            setItems((prev) => prev.map((it) => (it.id === targetId ? saved : it)));
          })
          .catch((err) => {
            setItems(prevItems);
            reportError(err, 'Не удалось сохранить изменения в облаке.');
          });
      }
    } else {
      const nextOrder =
        prevItems.reduce((max, it) => Math.max(max, it.queueOrder), 0) + 1;
      const tempId = generateId('media');
      const created: MediaItem = {
        ...data,
        id: tempId,
        queueOrder: nextOrder,
        createdAt: now,
        updatedAt: now,
      };
      setItems((prev) => [created, ...prev]);

      if (isCloud) {
        const { id: _ignored, ...payload } = data;
        cloudApi
          .createItem(payload)
          .then((saved) => {
            setItems((prev) => prev.map((it) => (it.id === tempId ? saved : it)));
          })
          .catch((err) => {
            setItems(prevItems);
            reportError(err, 'Не удалось добавить запись в облако.');
          });
      }
    }
  };

  const handleIncrementProgress = (id: string, delta: number) => {
    const prevItems = latestItemsRef.current;
    const target = prevItems.find((it) => it.id === id);
    if (!target) return;

    const nextRaw = Math.max(0, target.progress + delta);
    const clamped = target.total > 0 ? Math.min(target.total, nextRaw) : nextRaw;
    const reachedEnd = target.total > 0 && clamped >= target.total;
    const nextStatus: MediaStatus = reachedEnd
      ? 'completed'
      : target.status === 'planned'
        ? 'in_progress'
        : target.status;
    const nextCompletedAt = reachedEnd
      ? target.completedAt || todayISO()
      : target.completedAt;
    const now = new Date().toISOString();

    setItems((prev) =>
      prev.map((it) =>
        it.id === id
          ? {
              ...it,
              progress: clamped,
              status: nextStatus,
              completedAt: nextCompletedAt,
              updatedAt: now,
            }
          : it,
      ),
    );

    if (isCloud) {
      cloudApi
        .patchItemProgress(id, {
          progress: clamped,
          status: nextStatus,
          completedAt: nextCompletedAt ?? null,
        })
        .catch((err) => {
          setItems(prevItems);
          reportError(err, 'Не удалось обновить прогресс.');
        });
    }
  };

  const handleStatusChange = (id: string, status: MediaStatus) => {
    const prevItems = latestItemsRef.current;
    const target = prevItems.find((it) => it.id === id);
    if (!target) return;

    const nextProgress =
      status === 'completed' && target.total > 0 ? target.total : target.progress;
    const nextCompletedAt =
      status === 'completed' ? target.completedAt || todayISO() : undefined;
    const now = new Date().toISOString();

    setItems((prev) =>
      prev.map((it) =>
        it.id === id
          ? {
              ...it,
              status,
              progress: nextProgress,
              completedAt: nextCompletedAt,
              updatedAt: now,
            }
          : it,
      ),
    );

    if (isCloud) {
      cloudApi
        .patchItemProgress(id, {
          status,
          progress: nextProgress,
          completedAt: nextCompletedAt ?? null,
        })
        .catch((err) => {
          setItems(prevItems);
          reportError(err, 'Не удалось изменить статус записи.');
        });
    }
  };

  const handleReschedule = (id: string, plannedDate?: string) => {
    const prevItems = latestItemsRef.current;
    const now = new Date().toISOString();
    setItems((prev) =>
      prev.map((it) => (it.id === id ? { ...it, plannedDate, updatedAt: now } : it)),
    );

    if (isCloud) {
      cloudApi
        .patchItemProgress(id, { plannedDate: plannedDate ?? null })
        .catch((err) => {
          setItems(prevItems);
          reportError(err, 'Не удалось изменить дату в плане.');
        });
    }
  };

  const handleBatchUpdateCovers = (updates: Record<string, string>) => {
    const prevItems = latestItemsRef.current;
    const now = new Date().toISOString();
    setItems((prev) =>
      prev.map((it) =>
        updates[it.id] ? { ...it, coverUrl: updates[it.id], updatedAt: now } : it,
      ),
    );

    if (isCloud && Object.keys(updates).length > 0) {
      cloudApi.batchUpdateCovers(updates).catch((err) => {
        setItems(prevItems);
        reportError(err, 'Не удалось сохранить найденные обложки.');
      });
    }
  };

  const handleMoveQueue = (id: string, direction: 'up' | 'down') => {
    const prevItems = latestItemsRef.current;
    const ordered = [...prevItems].sort((a, b) => a.queueOrder - b.queueOrder);
    const idx = ordered.findIndex((i) => i.id === id);
    if (idx === -1) return;
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= ordered.length) return;
    const temp = ordered[idx].queueOrder;
    ordered[idx] = { ...ordered[idx], queueOrder: ordered[swapIdx].queueOrder };
    ordered[swapIdx] = { ...ordered[swapIdx], queueOrder: temp };
    const reSorted = [...ordered].sort((a, b) => a.queueOrder - b.queueOrder);
    setItems(reSorted);

    if (isCloud) {
      cloudApi.reorderQueue(reSorted.map((it) => it.id)).catch((err) => {
        setItems(prevItems);
        reportError(err, 'Не удалось сохранить порядок очереди.');
      });
    }
  };

  const handleDeleteItem = (id: string) => {
    const prevItems = latestItemsRef.current;
    const target = prevItems.find((i) => i.id === id);
    if (!target) return;
    if (deletedUndo) {
      window.clearTimeout(deletedUndo.timer);
    }
    setItems((prev) => prev.filter((i) => i.id !== id));

    if (isCloud) {
      cloudApi.deleteItem(id).catch((err) => {
        setItems(prevItems);
        reportError(err, 'Не удалось удалить запись.');
      });
    }

    const timer = window.setTimeout(() => {
      setDeletedUndo(null);
    }, 6000);
    setDeletedUndo({ item: target, timer });
  };

  const handleUndoDelete = () => {
    if (!deletedUndo) return;
    window.clearTimeout(deletedUndo.timer);
    const restored = deletedUndo.item;
    setItems((prev) => [restored, ...prev]);
    setDeletedUndo(null);

    if (isCloud) {
      const {
        id: _id,
        createdAt: _c,
        updatedAt: _u,
        queueOrder: _q,
        ...payload
      } = restored;
      cloudApi
        .createItem(payload)
        .then((saved) => {
          setItems((prev) => prev.map((it) => (it.id === restored.id ? saved : it)));
        })
        .catch((err) => {
          reportError(err, 'Не удалось восстановить удалённую запись.');
        });
    }
  };

  const handleAddCategory = (cat: MediaCategory) => {
    const prevCats = categories;
    setCategories((prev) => [...prev, cat]);
    if (isCloud) {
      cloudApi.saveCategory(cat).catch((err) => {
        setCategories(prevCats);
        reportError(err, 'Не удалось сохранить категорию.');
      });
    }
  };

  const handleDeleteCategory = (id: string) => {
    const prevCats = categories;
    setCategories((prev) => prev.filter((c) => c.id !== id));
    if (isCloud) {
      cloudApi.deleteCategory(id).catch((err) => {
        setCategories(prevCats);
        reportError(err, 'Не удалось удалить категорию.');
      });
    }
  };

  const handleImportDatabase = (
    data: { categories: MediaCategory[]; items: MediaItem[] },
    mode: 'merge' | 'replace',
  ) => {
    if (isCloud) {
      cloudApi
        .importDatabase(data, mode)
        .then(() => refreshCloudLibrary())
        .catch((err) => {
          reportError(err, 'Не удалось импортировать данные в аккаунт.');
        });
    }

    if (mode === 'replace') {
      setCategories(data.categories);
      setItems(data.items);
      return { added: data.items.length, total: data.items.length };
    }

    const existingCatIds = new Set(categories.map((c) => c.id));
    const newCats = data.categories.filter((c) => !existingCatIds.has(c.id));
    if (newCats.length > 0) {
      setCategories((prev) => [...prev, ...newCats]);
    }

    const existingIds = new Set(items.map((i) => i.id));
    const existingTitles = new Set(
      items.map((i) => `${i.title.toLowerCase()}::${i.categoryId}`),
    );
    const toAdd = data.items.filter(
      (i) =>
        !existingIds.has(i.id) &&
        !existingTitles.has(`${i.title.toLowerCase()}::${i.categoryId}`),
    );
    const nextItems = [...toAdd, ...items];
    setItems(nextItems);
    return { added: toAdd.length, total: nextItems.length };
  };

  const handleMigrateLocalToCloud = async () => {
    const localBackup = readExistingLocalLibrary();
    if (!localBackup) return;
    setMigrating(true);
    setActionError('');
    try {
      await cloudApi.importDatabase(localBackup, 'merge');
      await refreshCloudLibrary();
      setMigrationBannerDismissed(true);
    } catch (err) {
      reportError(err, 'Не удалось перенести локальные записи.');
    } finally {
      setMigrating(false);
    }
  };

  const handleResetToDemo = () => {
    const demoCats = DEFAULT_CATEGORIES;
    const demoItems = createSeedItems();
    setCategories(demoCats);
    setItems(demoItems);
    if (isCloud) {
      cloudApi
        .importDatabase({ categories: demoCats, items: demoItems }, 'replace')
        .then(() => refreshCloudLibrary())
        .catch((err) => reportError(err, 'Не удалось сбросить библиотеку.'));
    }
  };

  const handleClearAll = () => {
    setItems([]);
    if (isCloud) {
      cloudApi
        .importDatabase({ categories, items: [] }, 'replace')
        .catch((err) => reportError(err, 'Не удалось очистить список.'));
    }
  };

  const handleQuickPortableDownload = () => {
    const html = generatePortableHtml(categories, items, theme, identity.displayName);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Хроника_Портативная_${todayISO()}.html`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const activeCount = items.filter((i) => i.status === 'in_progress').length;
  const plannedCount = items.filter(
    (i) => i.status === 'planned' || i.status === 'in_progress',
  ).length;
  const completedCount = items.filter((i) => i.status === 'completed').length;

  const navItems: Array<{
    id: AppView;
    label: string;
    count?: number;
    icon: typeof PlayCircle;
  }> = [
    { id: 'active', label: 'Сейчас в работе', count: activeCount, icon: PlayCircle },
    { id: 'planner', label: 'Очередь и время', count: plannedCount, icon: CalendarClock },
    { id: 'library', label: 'Вся библиотека', count: items.length, icon: Library },
    { id: 'completed', label: 'Завершённые', count: completedCount, icon: Archive },
    { id: 'portable', label: 'Флешка и перенос', icon: HardDrive },
  ];

  const selectView = (view: AppView) => {
    setActiveView(view);
    setMobileNavOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col justify-between border-r border-slate-200 bg-white px-4 py-5 lg:flex dark:border-slate-800 dark:bg-slate-900">
        <div>
          <div className="border-b border-slate-200 px-2 pb-4 dark:border-slate-800">
            <span className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Хроника
            </span>
          </div>

          <nav className="mt-4 space-y-1" aria-label="Основная навигация">
            {navItems.map((nav) => {
              const Icon = nav.icon;
              const isActive = activeView === nav.id;
              return (
                <button
                  key={nav.id}
                  type="button"
                  onClick={() => selectView(nav.id)}
                  className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-fern-600 text-white dark:bg-fern-500'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
                  }`}
                >
                  <span className="flex items-center gap-2.5 whitespace-nowrap">
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {nav.label}
                  </span>
                  {typeof nav.count === 'number' && (
                    <span
                      className={`font-mono-tabular text-xs ${
                        isActive ? 'text-fern-100' : 'text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      {nav.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-2 border-t border-slate-200 pt-4 dark:border-slate-800">
          <div className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-800/60">
            <div className="flex min-w-0 items-center gap-2">
              {isCloud ? (
                <Cloud className="h-4 w-4 shrink-0 text-fern-600 dark:text-fern-400" aria-hidden="true" />
              ) : (
                <User className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
              )}
              <span className="truncate text-xs font-medium text-slate-700 dark:text-slate-200">
                {identity.displayName}
              </span>
            </div>
            <button
              type="button"
              onClick={onLogout}
              title="Сменить профиль / Выйти"
              aria-label="Сменить профиль"
              className="rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-200"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setCategoryModalOpen(true)}
            className="flex w-full items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <FolderCog className="h-4 w-4 shrink-0" aria-hidden="true" />
            Категории
          </button>

          <button
            type="button"
            onClick={handleToggleTheme}
            className="flex w-full items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            {theme === 'dark' ? 'Светлая тема' : 'Тёмная тема'}
          </button>

          <button
            type="button"
            onClick={handleQuickPortableDownload}
            className="mt-1 flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
          >
            <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Файл для флешки (.html)
          </button>
        </div>
      </aside>

      {/* Mobile Settings / Account Drawer */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Меню настроек"
        >
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={() => setMobileNavOpen(false)}
          />
          <div className="relative z-10 flex w-72 max-w-[85vw] flex-col justify-between bg-white px-4 py-5 shadow-xl dark:bg-slate-900">
            <div>
              <div className="flex items-center justify-between border-b border-slate-200 pb-4 dark:border-slate-800">
                <span className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  Хроника
                </span>
                <button
                  type="button"
                  onClick={() => setMobileNavOpen(false)}
                  className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                  aria-label="Закрыть меню"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <nav className="mt-4 space-y-1">
                {navItems.map((nav) => {
                  const Icon = nav.icon;
                  const isActive = activeView === nav.id;
                  return (
                    <button
                      key={nav.id}
                      type="button"
                      onClick={() => selectView(nav.id)}
                      className={`flex min-h-[44px] w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium ${
                        isActive
                          ? 'bg-fern-600 text-white dark:bg-fern-500'
                          : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className="h-4 w-4" aria-hidden="true" />
                        {nav.label}
                      </span>
                      {typeof nav.count === 'number' && (
                        <span className="font-mono-tabular text-xs">{nav.count}</span>
                      )}
                    </button>
                  );
                })}
              </nav>
            </div>
            <div className="space-y-2 border-t border-slate-200 pt-4 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                  setCategoryModalOpen(true);
                }}
                className="flex min-h-[44px] w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <FolderCog className="h-4 w-4" aria-hidden="true" />
                Категории
              </button>
              <button
                type="button"
                onClick={handleToggleTheme}
                className="flex min-h-[44px] w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                {theme === 'dark' ? (
                  <Sun className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Moon className="h-4 w-4" aria-hidden="true" />
                )}
                {theme === 'dark' ? 'Светлая тема' : 'Тёмная тема'}
              </button>
              <button
                type="button"
                onClick={onLogout}
                className="flex min-h-[44px] w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                Сменить профиль ({identity.displayName})
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 py-2.5 sm:px-8 lg:sticky lg:top-0 lg:z-20 lg:py-3 lg:backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/95">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-700 lg:hidden dark:border-slate-700 dark:text-slate-200"
              aria-label="Открыть меню и настройки"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-sm">
                <span className="hidden text-slate-400 sm:inline dark:text-slate-500">
                  Хроника
                </span>
                <span
                  className="hidden text-slate-300 sm:inline dark:text-slate-700"
                  aria-hidden="true"
                >
                  /
                </span>
                <h1 className="truncate text-base font-semibold text-slate-900 sm:text-lg dark:text-slate-100">
                  {VIEW_TITLES[activeView]}
                </h1>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setEditingItem(null);
              setItemModalOpen(true);
            }}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-fern-600 px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-fern-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fern-600 focus-visible:ring-offset-2 sm:min-h-0 sm:px-4 dark:bg-fern-500 dark:hover:bg-fern-600"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Добавить</span>
          </button>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-5 pb-24 sm:px-8 sm:pt-8 lg:pb-8">
          {actionError && (
            <div
              role="alert"
              className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
            >
              <span>{actionError}</span>
              <button
                type="button"
                onClick={() => setActionError('')}
                aria-label="Скрыть сообщение об ошибке"
                className="shrink-0 rounded p-1 hover:bg-rose-100 dark:hover:bg-rose-900/50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {isCloud && localMigrationCount > 0 && !migrationBannerDismissed && !cloudLoading && (
            <div className="mb-5 flex flex-col gap-3 rounded-xl border border-fern-200 bg-fern-50/70 px-4 py-3 text-sm text-slate-800 sm:flex-row sm:items-center sm:justify-between dark:border-fern-900/60 dark:bg-fern-950/30 dark:text-slate-100">
              <span>
                На этом устройстве найдены локальные записи ({localMigrationCount}).
                Можно объединить их с вашим аккаунтом.
              </span>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  disabled={migrating}
                  onClick={handleMigrateLocalToCloud}
                  className="min-h-[38px] rounded-lg bg-fern-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-fern-700 disabled:opacity-60"
                >
                  {migrating ? 'Перенос...' : 'Перенести в аккаунт'}
                </button>
                <button
                  type="button"
                  onClick={() => setMigrationBannerDismissed(true)}
                  className="min-h-[38px] rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Позже
                </button>
              </div>
            </div>
          )}

          {cloudLoading ? (
            <div className="rounded-xl border border-slate-200 bg-white px-6 py-14 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
              Загружаем вашу библиотеку...
            </div>
          ) : (
            <>
              {activeView === 'active' && (
                <ActiveView
                  items={items}
                  categories={categories}
                  onIncrementProgress={handleIncrementProgress}
                  onMarkCompleted={(id) => handleStatusChange(id, 'completed')}
                  onStartItem={(id) => handleStatusChange(id, 'in_progress')}
                  onEditItem={(item) => {
                    setEditingItem(item);
                    setItemModalOpen(true);
                  }}
                  onQuickSaveItem={handleSaveItem}
                  onAddNew={() => {
                    setEditingItem(null);
                    setItemModalOpen(true);
                  }}
                />
              )}

              {activeView === 'planner' && (
                <PlannerView
                  items={items}
                  categories={categories}
                  onReschedule={handleReschedule}
                  onMoveQueue={handleMoveQueue}
                  onStartItem={(id) => handleStatusChange(id, 'in_progress')}
                  onEditItem={(item) => {
                    setEditingItem(item);
                    setItemModalOpen(true);
                  }}
                />
              )}

              {activeView === 'library' && (
                <LibraryView
                  mode="all"
                  items={items}
                  categories={categories}
                  onIncrementProgress={handleIncrementProgress}
                  onStatusChange={handleStatusChange}
                  onBatchUpdateCovers={handleBatchUpdateCovers}
                  onEditItem={(item) => {
                    setEditingItem(item);
                    setItemModalOpen(true);
                  }}
                  onDeleteItem={handleDeleteItem}
                  onAddNew={() => {
                    setEditingItem(null);
                    setItemModalOpen(true);
                  }}
                />
              )}

              {activeView === 'completed' && (
                <LibraryView
                  mode="completed"
                  items={items}
                  categories={categories}
                  onIncrementProgress={handleIncrementProgress}
                  onStatusChange={handleStatusChange}
                  onBatchUpdateCovers={handleBatchUpdateCovers}
                  onEditItem={(item) => {
                    setEditingItem(item);
                    setItemModalOpen(true);
                  }}
                  onDeleteItem={handleDeleteItem}
                  onAddNew={() => {
                    setEditingItem(null);
                    setItemModalOpen(true);
                  }}
                />
              )}

              {activeView === 'portable' && (
                <PortableView
                  categories={categories}
                  items={items}
                  theme={theme}
                  ownerName={identity.displayName}
                  onImportDatabase={handleImportDatabase}
                  onResetToDemo={handleResetToDemo}
                  onClearAll={handleClearAll}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Fixed Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Нижняя навигация"
        className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur-md lg:hidden dark:border-slate-800 dark:bg-slate-900/95"
      >
        <div className="grid h-16 grid-cols-5 items-center">
          {navItems.map((nav) => {
            const Icon = nav.icon;
            const isActive = activeView === nav.id;
            return (
              <button
                key={nav.id}
                type="button"
                onClick={() => selectView(nav.id)}
                className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 px-1 transition-colors ${
                  isActive
                    ? 'text-fern-600 dark:text-fern-400'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span className="max-w-full truncate text-[10px] font-medium tracking-tight">
                  {MOBILE_SHORT_LABELS[nav.id]}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Undo Delete Toast */}
      {deletedUndo && (
        <div className="fixed right-4 bottom-20 left-4 z-50 flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm shadow-lg sm:left-auto sm:right-5 lg:bottom-5 dark:border-slate-700 dark:bg-slate-900">
          <span className="truncate text-slate-700 dark:text-slate-200">
            Удалено: <strong className="font-semibold">{deletedUndo.item.title}</strong>
          </span>
          <button
            type="button"
            onClick={handleUndoDelete}
            className="min-h-[36px] shrink-0 whitespace-nowrap font-semibold text-fern-600 hover:underline dark:text-fern-400"
          >
            Отменить
          </button>
        </div>
      )}

      {/* Modals */}
      <ItemModal
        isOpen={itemModalOpen}
        item={editingItem}
        categories={categories}
        defaultStatus={activeView === 'active' ? 'in_progress' : 'planned'}
        onClose={() => {
          setItemModalOpen(false);
          setEditingItem(null);
        }}
        onSave={handleSaveItem}
        onOpenCategories={() => setCategoryModalOpen(true)}
      />

      <CategoryModal
        isOpen={categoryModalOpen}
        categories={categories}
        items={items}
        onClose={() => setCategoryModalOpen(false)}
        onAddCategory={handleAddCategory}
        onDeleteCategory={handleDeleteCategory}
      />
    </div>
  );
}

export default function App() {
  const [localUser, setLocalUser] = useState<LocalUserAccount | null>(() =>
    getActiveUser(),
  );
  const [cloudIdentity, setCloudIdentity] = useState<ActiveIdentity | null>(null);
  const [authReady, setAuthReady] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (fbUser) => {
      if (fbUser) {
        setCloudIdentity({
          mode: 'cloud',
          id: fbUser.uid,
          displayName:
            fbUser.displayName || fbUser.email?.split('@')[0] || 'Пользователь',
        });
      } else {
        setCloudIdentity(null);
      }
      setAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  const activeIdentity: ActiveIdentity | null =
    cloudIdentity ??
    (localUser
      ? { mode: 'local', id: localUser.id, displayName: localUser.displayName }
      : null);

  if (!authReady && !localUser) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500 dark:bg-slate-950 dark:text-slate-400">
        Загрузка...
      </div>
    );
  }

  return (
    <ErrorBoundary>
      {activeIdentity ? (
        <PlannerShell
          identity={activeIdentity}
          onLogout={() => {
            if (activeIdentity.mode === 'cloud') {
              void logOutFirebase();
              setCloudIdentity(null);
            } else {
              clearActiveSession();
              setLocalUser(null);
            }
          }}
        />
      ) : (
        <AuthScreen onAuthenticated={(u) => setLocalUser(u)} />
      )}
    </ErrorBoundary>
  );
}
