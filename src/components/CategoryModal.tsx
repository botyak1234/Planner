import React, { useState } from 'react';
import { Trash2, X } from 'lucide-react';
import { ICON_KIND_LABELS } from '../data/defaults';
import type { CategoryIconKind, MediaCategory, MediaItem } from '../types/media';
import { generateId } from '../utils/storage';
import { CategoryIcon } from './CategoryIcon';

interface CategoryModalProps {
  isOpen: boolean;
  categories: MediaCategory[];
  items: MediaItem[];
  onClose: () => void;
  onAddCategory: (category: MediaCategory) => void;
  onDeleteCategory: (id: string) => void;
}

export function CategoryModal({
  isOpen,
  categories,
  items,
  onClose,
  onAddCategory,
  onDeleteCategory,
}: CategoryModalProps) {
  const [name, setName] = useState('');
  const [unit, setUnit] = useState('шт.');
  const [step, setStep] = useState(1);
  const [icon, setIcon] = useState<CategoryIconKind>('other');
  const [hasSeasons, setHasSeasons] = useState(false);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Укажите название категории.');
      return;
    }
    if (categories.some((c) => c.name.toLowerCase() === trimmed.toLowerCase())) {
      setError('Такая категория уже существует.');
      return;
    }
    setError('');
    onAddCategory({
      id: generateId('cat'),
      name: trimmed,
      unit: unit.trim() || 'ед.',
      step: Math.max(1, Number(step) || 1),
      icon,
      hasSeasons,
      isCustom: true,
    });
    setName('');
    setUnit('шт.');
    setStep(1);
    setHasSeasons(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cat-modal-title"
      onClick={onClose}
    >
      <div
        className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-slate-200 bg-white shadow-xl sm:max-h-[85vh] sm:rounded-xl dark:border-slate-800 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-slate-300 sm:hidden dark:bg-slate-700"
          aria-hidden="true"
        />
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3.5 sm:px-6 sm:py-4 dark:border-slate-800">
          <h2 id="cat-modal-title" className="text-base font-semibold text-slate-900 sm:text-lg dark:text-slate-100">
            Категории планировщика
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            aria-label="Закрыть"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-6 p-4 pb-safe sm:p-6">
          <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
            {categories.map((cat) => {
              const count = items.filter((it) => it.categoryId === cat.id).length;
              return (
                <div key={cat.id} className="flex items-center justify-between px-4 py-2.5">
                  <div className="flex items-center gap-3 min-w-0">
                    <CategoryIcon kind={cat.icon} className="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                        {cat.name}
                      </p>
                      <p className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
                        Ед.: {cat.unit} · Шаг +{cat.step} · Записей: {count}
                      </p>
                    </div>
                  </div>
                  {cat.isCustom && count === 0 ? (
                    <button
                      type="button"
                      onClick={() => onDeleteCategory(cat.id)}
                      className="flex h-11 w-11 items-center justify-center rounded-md text-slate-400 hover:bg-rose-50 hover:text-rose-600 sm:h-9 sm:w-9 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                      aria-label={`Удалить категорию ${cat.name}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  ) : (
                    <span className="shrink-0 pl-2 text-xs text-slate-400 dark:text-slate-500">
                      {cat.isCustom ? 'Используется' : 'Базовая'}
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          <form onSubmit={handleAdd} className="space-y-4 border-t border-slate-200 pt-5 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Добавить свою категорию
            </h3>
            {error && (
              <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>
            )}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="cat-name" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Название (например: Подкасты, Комиксы)
                </label>
                <input
                  id="cat-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Подкасты"
                  className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 focus:border-fern-600 focus:outline-none sm:text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <div>
                <label htmlFor="cat-icon" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Иконка типа
                </label>
                <select
                  id="cat-icon"
                  value={icon}
                  onChange={(e) => setIcon(e.target.value as CategoryIconKind)}
                  className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 focus:border-fern-600 focus:outline-none sm:text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  {(Object.keys(ICON_KIND_LABELS) as CategoryIconKind[]).map((k) => (
                    <option key={k} value={k}>
                      {ICON_KIND_LABELS[k]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="cat-unit" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Единица прогресса
                </label>
                <input
                  id="cat-unit"
                  type="text"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  placeholder="вып. / глав / %"
                  className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 focus:border-fern-600 focus:outline-none sm:text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <div>
                <label htmlFor="cat-step" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Быстрый шаг (+N)
                </label>
                <input
                  id="cat-step"
                  type="number"
                  min={1}
                  value={step}
                  onChange={(e) => setStep(Math.max(1, Number(e.target.value)))}
                  className="font-mono-tabular min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 focus:border-fern-600 focus:outline-none sm:text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            </div>

            <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={hasSeasons}
                onChange={(e) => setHasSeasons(e.target.checked)}
                className="h-5 w-5 rounded border-slate-300 text-fern-600 focus:ring-fern-600"
              />
              Учитывать номер сезона
            </label>

            <div className="flex justify-end">
              <button
                type="submit"
                className="min-h-[44px] w-full whitespace-nowrap rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 sm:w-auto dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-200"
              >
                Создать категорию
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
