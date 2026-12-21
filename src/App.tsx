import { useEffect, useState } from 'react';
import {
  Archive,
  CalendarClock,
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
import type {
  AppView,
  LocalUserAccount,
  MediaCategory,
  MediaItem,
  MediaStatus,
} from './types/media';
import { clearActiveSession, getActiveUser } from './utils/auth';
import { generatePortableHtml } from './utils/portableHtml';
import {
  generateId,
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

function PlannerShell({
  user,
  onLogout,
}: {
  user: LocalUserAccount;
  onLogout: () => void;
}) {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => loadInitialTheme());
  const [categories, setCategories] = useState<MediaCategory[]>(
    () => loadPlannerState(user.id).categories,
  );
  const [items, setItems] = useState<MediaItem[]>(
    () => loadPlannerState(user.id).items,
  );
  const [activeView, setActiveView] = useState<AppView>('active');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MediaItem | null>(null);
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [storageError, setStorageError] = useState('');

  const [deletedUndo, setDeletedUndo] = useState<{
    item: MediaItem;
    timer: number;
  } | null>(null);

  useEffect(() => {
    const loaded = loadPlannerState(user.id);
    setCategories(loaded.categories);
    setItems(loaded.items);
  }, [user.id]);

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
    const res = savePlannerState(categories, items, theme, user.id);
    if (!res.ok && res.error) {
      setStorageError(res.error);
    } else if (storageError) {
      setStorageError('');
    }
  }, [categories, items, theme, user.id, storageError]);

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

  const handleSaveItem = (
    data: Omit<MediaItem, 'id' | 'createdAt' | 'updatedAt' | 'queueOrder'> & {
      id?: string;
    },
  ) => {
    const now = new Date().toISOString();
    if (data.id) {
      setItems((prev) =>
        prev.map((it) =>
          it.id === data.id
            ? {
                ...it,
                ...data,
                id: it.id,
                updatedAt: now,
              }
            : it,
        ),
      );
    } else {
      const nextOrder =
        items.reduce((max, it) => Math.max(max, it.queueOrder), 0) + 1;
      const created: MediaItem = {
        ...data,
        id: generateId('media'),
        queueOrder: nextOrder,
        createdAt: now,
        updatedAt: now,
      };
      setItems((prev) => [created, ...prev]);
    }
  };

  const handleIncrementProgress = (id: string, delta: number) => {
    const now = new Date().toISOString();
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== id) return it;
        const nextRaw = Math.max(0, it.progress + delta);
        const clamped = it.total > 0 ? Math.min(it.total, nextRaw) : nextRaw;
        const reachedEnd = it.total > 0 && clamped >= it.total;
        return {
          ...it,
          progress: clamped,
          status: reachedEnd
            ? 'completed'
            : it.status === 'planned'
              ? 'in_progress'
              : it.status,
          completedAt: reachedEnd ? it.completedAt || todayISO() : it.completedAt,
          updatedAt: now,
        };
      }),
    );
  };

  const handleStatusChange = (id: string, status: MediaStatus) => {
    const now = new Date().toISOString();
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== id) return it;
        return {
          ...it,
          status,
          progress:
            status === 'completed' && it.total > 0 ? it.total : it.progress,
          completedAt:
            status === 'completed' ? it.completedAt || todayISO() : undefined,
          updatedAt: now,
        };
      }),
    );
  };

  const handleReschedule = (id: string, plannedDate?: string) => {
    const now = new Date().toISOString();
    setItems((prev) =>
      prev.map((it) =>
        it.id === id ? { ...it, plannedDate, updatedAt: now } : it,
      ),
    );
  };

  const handleBatchUpdateCovers = (updates: Record<string, string>) => {
    const now = new Date().toISOString();
    setItems((prev) =>
      prev.map((it) =>
        updates[it.id] ? { ...it, coverUrl: updates[it.id], updatedAt: now } : it,
      ),
    );
  };

  const handleMoveQueue = (id: string, direction: 'up' | 'down') => {
    setItems((prev) => {
      const ordered = [...prev].sort((a, b) => a.queueOrder - b.queueOrder);
      const idx = ordered.findIndex((i) => i.id === id);
      if (idx === -1) return prev;
      const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (swapIdx < 0 || swapIdx >= ordered.length) return prev;
      const temp = ordered[idx].queueOrder;
      ordered[idx] = { ...ordered[idx], queueOrder: ordered[swapIdx].queueOrder };
      ordered[swapIdx] = { ...ordered[swapIdx], queueOrder: temp };
      return ordered;
    });
  };

  const handleDeleteItem = (id: string) => {
    const target = items.find((i) => i.id === id);
    if (!target) return;
    if (deletedUndo) {
      window.clearTimeout(deletedUndo.timer);
    }
    setItems((prev) => prev.filter((i) => i.id !== id));
    const timer = window.setTimeout(() => {
      setDeletedUndo(null);
    }, 6000);
    setDeletedUndo({ item: target, timer });
  };

  const handleUndoDelete = () => {
    if (!deletedUndo) return;
    window.clearTimeout(deletedUndo.timer);
    setItems((prev) => [deletedUndo.item, ...prev]);
    setDeletedUndo(null);
  };

  const handleAddCategory = (cat: MediaCategory) => {
    setCategories((prev) => [...prev, cat]);
  };

  const handleDeleteCategory = (id: string) => {
    setCategories((prev) => prev.filter((c) => c.id !== id));
  };

  const handleImportDatabase = (
    data: { categories: MediaCategory[]; items: MediaItem[] },
    mode: 'merge' | 'replace',
  ) => {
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

  const handleQuickPortableDownload = () => {
    const html = generatePortableHtml(categories, items, theme, user.displayName);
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
              <User className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
              <span className="truncate text-xs font-medium text-slate-700 dark:text-slate-200">
                {user.displayName}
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
            onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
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
                onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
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
                Сменить профиль ({user.displayName})
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Non-sticky on mobile to satisfy <=15% sticky viewport budget alongside bottom nav bar; sticky on desktop */}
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
          {storageError && (
            <div
              role="alert"
              className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
            >
              {storageError}
            </div>
          )}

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
              ownerName={user.displayName}
              onImportDatabase={handleImportDatabase}
              onResetToDemo={() => {
                setCategories(DEFAULT_CATEGORIES);
                setItems(createSeedItems());
              }}
              onClearAll={() => setItems([])}
            />
          )}
        </main>
      </div>

      {/* Fixed Mobile Bottom Navigation Bar (Natural Thumb Zone) */}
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
  const [user, setUser] = useState<LocalUserAccount | null>(() => getActiveUser());

  return (
    <ErrorBoundary>
      {user ? (
        <PlannerShell
          user={user}
          onLogout={() => {
            clearActiveSession();
            setUser(null);
          }}
        />
      ) : (
        <AuthScreen onAuthenticated={(u) => setUser(u)} />
      )}
    </ErrorBoundary>
  );
}
