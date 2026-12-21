import type { MediaCategory, MediaItem } from '../types/media';
import { buildExportPayload } from './storage';

function escapeJsonForHtml(json: string): string {
  return json.replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
}

export function generatePortableHtml(
  categories: MediaCategory[],
  items: MediaItem[],
  theme: 'light' | 'dark',
  ownerUsername?: string,
  serverOrigin?: string,
): string {
  const resolvedOrigin =
    serverOrigin ??
    (typeof window !== 'undefined' && /^https?:$/.test(window.location.protocol)
      ? window.location.origin
      : undefined);
  const payload = {
    ...buildExportPayload(categories, items, theme, ownerUsername),
    ...(resolvedOrigin ? { serverOrigin: resolvedOrigin } : {}),
  };
  const safeSeed = escapeJsonForHtml(JSON.stringify(payload));

  const cssContent = `
:root {
  --bg: #f4f6f2;
  --surface: #ffffff;
  --surface-alt: #ebf0e8;
  --border: #d8e1d3;
  --text: #141d13;
  --muted: #586955;
  --accent: #426b3a;
  --accent-hover: #35572f;
  --ok: #2e6b34;
  --warn: #b45309;
  --danger: #be123c;
}
html.dark {
  --bg: #0b110a;
  --surface: #141d13;
  --surface-alt: #1f2c1d;
  --border: #2e3c2c;
  --text: #eef3ec;
  --muted: #93a68f;
  --accent: #528249;
  --accent-hover: #426b3a;
  --ok: #79b870;
  --warn: #fbbf24;
  --danger: #fb7185;
}
* { box-sizing: border-box; }
body {
  margin: 0;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
  background: var(--bg);
  color: var(--text);
  line-height: 1.5;
}
.mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-variant-numeric: tabular-nums; }
.layout { display: flex; min-height: 100vh; }
.sidebar {
  width: 256px; flex-shrink: 0; background: var(--surface); border-right: 1px solid var(--border);
  display: flex; flex-direction: column; justify-content: space-between; padding: 20px 14px;
}
.brand { font-size: 18px; font-weight: 700; letter-spacing: -0.02em; padding: 0 10px 16px; border-bottom: 1px solid var(--border); margin-bottom: 14px; }
.nav-btn {
  width: 100%; text-align: left; background: transparent; border: 0; color: var(--muted);
  padding: 10px 12px; border-radius: 8px; cursor: pointer; font-size: 14px; font-weight: 500;
  display: flex; align-items: center; justify-content: space-between; margin-bottom: 4px;
}
.nav-btn:hover { background: var(--surface-alt); color: var(--text); }
.nav-btn.active { background: var(--accent); color: #fff; }
.sidebar-foot { border-top: 1px solid var(--border); padding-top: 14px; display: flex; flex-direction: column; gap: 8px; }
.main { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.topbar {
  background: var(--surface); border-bottom: 1px solid var(--border); padding: 14px 28px;
  display: flex; align-items: center; justify-content: space-between; gap: 16px; position: sticky; top: 0; z-index: 10;
}
.topbar h1 { margin: 0; font-size: 18px; font-weight: 600; }
.content { padding: 24px 28px; max-width: 1180px; width: 100%; margin: 0 auto; }
.btn {
  border: 1px solid var(--border); background: var(--surface); color: var(--text);
  padding: 8px 14px; border-radius: 8px; font-size: 13px; font-weight: 500; cursor: pointer; white-space: nowrap;
}
.btn:hover { background: var(--surface-alt); }
.btn-primary { background: var(--accent); color: #fff; border-color: var(--accent); }
.btn-primary:hover { background: var(--accent-hover); }
.btn-danger { color: var(--danger); }
.btn-sm { padding: 5px 10px; font-size: 12px; }
.kpi-strip {
  display: grid; grid-template-columns: repeat(4, 1fr); background: var(--surface);
  border: 1px solid var(--border); border-radius: 12px; margin-bottom: 22px; overflow: hidden;
}
.kpi-cell { padding: 16px 20px; border-right: 1px solid var(--border); }
.kpi-cell:last-child { border-right: 0; }
.kpi-label { font-size: 12px; color: var(--muted); }
.kpi-val { font-size: 24px; font-weight: 700; margin-top: 4px; }
.panel { background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 18px 20px; margin-bottom: 18px; }
.alert-err { border-color: #fecdd3; background: #fff1f2; color: #be123c; padding: 10px 14px; border-radius: 8px; margin-bottom: 14px; font-size: 13px; border: 1px solid #fecdd3; }
html.dark .alert-err { border-color: #881337; background: #4c0519; color: #fda4af; }
.grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
.card { background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 18px; display: flex; flex-direction: column; justify-content: space-between; }
.meta { font-size: 12px; color: var(--muted); display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.title { font-size: 15px; font-weight: 600; margin: 6px 0 4px; }
.notes { font-size: 13px; color: var(--muted); margin: 6px 0 0; }
.bar-bg { height: 6px; background: var(--surface-alt); border-radius: 99px; overflow: hidden; margin-top: 8px; }
.bar-fill { height: 100%; background: var(--accent); border-radius: 99px; }
.toolbar { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; margin-bottom: 14px; }
.input, .select, .textarea {
  background: var(--bg); color: var(--text); border: 1px solid var(--border);
  border-radius: 8px; padding: 8px 12px; font-size: 13px; font-family: inherit;
}
.input:focus, .select:focus, .textarea:focus { outline: 2px solid var(--accent); outline-offset: -1px; }
.tabs { display: flex; flex-wrap: wrap; gap: 6px; }
.tab-btn {
  border: 0; background: var(--surface-alt); color: var(--muted); padding: 6px 12px;
  border-radius: 6px; font-size: 12px; font-weight: 500; cursor: pointer;
}
.tab-btn.active { background: var(--accent); color: #fff; }
table { width: 100%; border-collapse: collapse; font-size: 13px; }
th { text-align: left; font-size: 12px; font-weight: 600; color: var(--muted); padding: 10px 14px; border-bottom: 1px solid var(--border); }
td { padding: 12px 14px; border-bottom: 1px solid var(--border); vertical-align: middle; }
tr:last-child td { border-bottom: 0; }
.modal-backdrop {
  position: fixed; inset: 0; background: rgba(2, 6, 23, 0.55); display: none;
  align-items: center; justify-content: center; padding: 16px; z-index: 50;
}
.modal-backdrop.open { display: flex; }
.modal {
  background: var(--surface); border: 1px solid var(--border); border-radius: 12px;
  width: 100%; max-width: 620px; max-height: 90vh; overflow-y: auto; padding: 22px;
}
.form-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin-top: 12px; }
.field label { display: block; font-size: 12px; font-weight: 500; color: var(--muted); margin-bottom: 4px; }
.field input, .field select, .field textarea { width: 100%; }
.status-in_progress { color: var(--ok); font-weight: 600; }
.status-planned { color: #5c7a36; font-weight: 600; }
html.dark .status-planned { color: #a3c875; }
.status-on_hold { color: var(--warn); font-weight: 600; }
.status-completed { color: var(--muted); font-weight: 600; }
.status-dropped { color: var(--danger); font-weight: 600; }
.mood-row { display: flex; gap: 8px; margin-top: 12px; }
.mood-row .input { flex: 1; min-width: 0; }
.mood-examples { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; align-items: center; }
.mood-chip {
  border: 1px solid var(--border); background: var(--surface-alt); color: var(--muted);
  padding: 6px 10px; border-radius: 8px; font-size: 12px; cursor: pointer; white-space: nowrap;
}
.mood-chip:hover { color: var(--text); border-color: var(--accent); }
.rec-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin-top: 12px; }
.rec-card {
  border: 1px solid var(--border); background: var(--bg); border-radius: 10px;
  padding: 14px; display: flex; flex-direction: column; justify-content: space-between;
}
.cover {
  flex-shrink: 0; overflow: hidden; border: 1px solid var(--border);
  background: var(--surface-alt); display: flex; align-items: center; justify-content: center;
  color: var(--muted); font-weight: 700; letter-spacing: 0.04em;
}
.cover img { width: 100%; height: 100%; object-fit: cover; display: block; }
.cover-xs { width: 32px; height: 48px; border-radius: 5px; font-size: 10px; }
.cover-sm { width: 56px; height: 84px; border-radius: 7px; font-size: 12px; }
.cover-md { width: 72px; height: 108px; border-radius: 8px; font-size: 14px; }
.cover-row { display: flex; align-items: flex-start; gap: 12px; }
.cover-row-center { display: flex; align-items: center; gap: 10px; min-width: 0; }
.cover-body { flex: 1; min-width: 0; }
.cover-editor {
  display: flex; gap: 12px; align-items: flex-start; margin-top: 12px; padding: 12px;
  border: 1px solid var(--border); border-radius: 10px; background: var(--bg);
}
.mobile-nav { display: none; }
.mobile-only { display: none; }
.modal-handle { display: none; }
@media (max-width: 860px) {
  .layout { flex-direction: column; }
  .sidebar { display: none; }
  .mobile-only { display: inline-flex; }
  .topbar {
    position: static;
    padding: 12px 16px;
    gap: 8px;
  }
  .topbar h1 { font-size: 16px; }
  .content { padding: 14px 16px calc(82px + env(safe-area-inset-bottom, 0px)); }
  .kpi-strip { grid-template-columns: repeat(2, 1fr); }
  .kpi-cell { padding: 12px 14px; border-bottom: 1px solid var(--border); }
  .kpi-cell:nth-child(2n) { border-right: 0; }
  .kpi-cell:nth-last-child(-n+2) { border-bottom: 0; }
  .kpi-val { font-size: 20px; }
  .grid-2, .form-grid, .rec-grid { grid-template-columns: 1fr; }
  .mood-row { flex-direction: column; }
  .mood-examples { flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; padding-bottom: 2px; }
  .mood-examples::-webkit-scrollbar { display: none; }
  .mood-chip { flex-shrink: 0; min-height: 38px; }
  .panel { padding: 14px; }
  .btn { min-height: 44px; display: inline-flex; align-items: center; justify-content: center; }
  .btn-sm { min-height: 40px; padding: 6px 12px; }
  .input, .select, .textarea { min-height: 44px; font-size: 16px; }
  .tabs { flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; padding-bottom: 2px; }
  .tabs::-webkit-scrollbar { display: none; }
  .tab-btn { flex-shrink: 0; min-height: 40px; white-space: nowrap; }
  .toolbar { flex-direction: column; align-items: stretch; }
  .toolbar .input, .toolbar .select { width: 100%; min-width: 0 !important; }
  .mobile-nav {
    display: grid;
    grid-template-columns: repeat(5, 1fr);
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 40;
    background: var(--surface);
    border-top: 1px solid var(--border);
    padding: 4px 4px calc(4px + env(safe-area-inset-bottom, 0px));
    min-height: 60px;
  }
  .mobile-nav-btn {
    border: 0;
    background: transparent;
    color: var(--muted);
    font-size: 11px;
    font-weight: 500;
    padding: 6px 2px;
    border-radius: 8px;
    cursor: pointer;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
    min-height: 48px;
  }
  .mobile-nav-btn.active { color: var(--accent); font-weight: 700; }
  .modal-backdrop { align-items: flex-end; padding: 0; }
  .modal {
    border-radius: 16px 16px 0 0;
    max-height: 92vh;
    padding: 12px 16px calc(18px + env(safe-area-inset-bottom, 0px));
  }
  .modal-handle {
    display: block;
    width: 40px;
    height: 5px;
    border-radius: 99px;
    background: var(--border);
    margin: 0 auto 12px;
  }
  .responsive-table, .responsive-table tbody, .responsive-table tr, .responsive-table td {
    display: block;
    width: 100%;
  }
  .responsive-table thead { display: none; }
  .responsive-table tr {
    padding: 12px 14px;
    border-bottom: 1px solid var(--border);
  }
  .responsive-table tr:last-child { border-bottom: 0; }
  .responsive-table td {
    border-bottom: 0;
    padding: 4px 0;
    text-align: left !important;
    white-space: normal !important;
  }
  .responsive-table td[data-label] {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  .responsive-table td[data-label]::before {
    content: attr(data-label);
    font-size: 12px;
    color: var(--muted);
  }
  .responsive-table td.actions-cell {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 6px;
  }
  .responsive-table td.actions-cell .btn { flex: 1 1 auto; }
}
`;

  const scriptContent = `
(function () {
  var STORAGE_KEY = 'khronika_portable_db_v1';
  var STATUS_LABELS = {
    in_progress: 'В процессе',
    planned: 'В планах',
    on_hold: 'На паузе',
    completed: 'Завершено',
    dropped: 'Брошено'
  };
  var PRIORITY_LABELS = { high: 'Высокий', normal: 'Обычный', low: 'Фоновый' };
  var PRIORITY_WEIGHT = { high: 3, normal: 2, low: 1 };

  function loadSeed() {
    var el = document.getElementById('khronika-seed');
    return JSON.parse(el ? el.textContent : '{}');
  }

  var seed = loadSeed();
  var state = {
    view: 'active',
    search: '',
    categoryFilter: 'all',
    statusFilter: 'all',
    sortBy: 'priority',
    freeMinutes: 120,
    editingId: null,
    pickedId: null,
    moodQuery: '',
    moodLoading: false,
    moodError: '',
    moodSummary: '',
    moodResults: [],
    errorMsg: '',
    db: null
  };

  var QUICK_MOOD_EXAMPLES = [
    'хочу фильм новогодний какой-нибудь старый и семейный',
    'уютный детектив на один вечер с неожиданной развязкой',
    'короткий мини-сериал на выходные, чтобы не оторваться',
    'доброе аниме или мультфильм с тёплой атмосферой'
  ];

  var OFFLINE_CATALOG = [
    { title: 'Эта замечательная жизнь', originalTitle: "It's a Wonderful Life", categoryId: 'movies', year: '1946', creator: 'Фрэнк Капра', durationMinutes: 130, whyFits: 'Тёплая рождественская классика о семье, надежде и чуде в самый нужный момент.', tags: ['новогодний', 'рождественский', 'старый', 'классика', 'семейный', 'добрый', 'драма'] },
    { title: 'Ирония судьбы, или С лёгким паром!', categoryId: 'movies', year: '1975', creator: 'Эльдар Рязанов', durationMinutes: 184, whyFits: 'Культовый советский новогодний фильм с музыкой, юмором и уютным праздником.', tags: ['новогодний', 'советский', 'старый', 'классика', 'комедия', 'семейный', 'романтика'] },
    { title: 'Карнавальная ночь', categoryId: 'movies', year: '1956', creator: 'Эльдар Рязанов', durationMinutes: 78, whyFits: 'Лёгкий музыкальный советский фильм о встрече Нового года — короткий и жизнерадостный.', tags: ['новогодний', 'советский', 'старый', 'классика', 'комедия', 'семейный', 'музыкальный', 'короткий'] },
    { title: 'Один дома', originalTitle: 'Home Alone', categoryId: 'movies', year: '1990', creator: 'Крис Коламбус', durationMinutes: 103, whyFits: 'Любимая семейная новогодняя комедия 90-х, которую приятно пересматривать всей семьёй.', tags: ['новогодний', 'рождественский', 'старый', 'семейный', 'комедия', 'детям', 'уютный'] },
    { title: 'Чародеи', categoryId: 'movies', year: '1982', creator: 'Константин Бромберг', durationMinutes: 147, whyFits: 'Добрая советская новогодняя сказка с песнями, волшебством и праздничным настроением.', tags: ['новогодний', 'советский', 'старый', 'семейный', 'сказка', 'комедия', 'фэнтези'] },
    { title: 'Чудо на 34-й улице', originalTitle: 'Miracle on 34th Street', categoryId: 'movies', year: '1947', creator: 'Джордж Ситон', durationMinutes: 96, whyFits: 'Светлая старая голливудская история о вере в чудо и новогоднем тепле.', tags: ['новогодний', 'рождественский', 'старый', 'классика', 'семейный', 'добрый', 'короткий'] },
    { title: 'Морозко', categoryId: 'movies', year: '1964', creator: 'Александр Роу', durationMinutes: 84, whyFits: 'Классическая зимняя сказка для всей семьи с уютной атмосферой детства.', tags: ['новогодний', 'зимний', 'старый', 'советский', 'семейный', 'сказка', 'детям', 'короткий'] },
    { title: 'Гринч — похититель Рождества', originalTitle: 'How the Grinch Stole Christmas', categoryId: 'movies', year: '2000', creator: 'Рон Ховард', durationMinutes: 104, whyFits: 'Яркая праздничная комедия про то, как тепло близких растопит любое сердце.', tags: ['новогодний', 'рождественский', 'семейный', 'комедия', 'сказка', 'фэнтези'] },
    { title: 'Джентльмены удачи', categoryId: 'movies', year: '1971', creator: 'Александр Серый', durationMinutes: 88, whyFits: 'Классическая зимняя советская комедия на вечер — смешная, добрая и динамичная.', tags: ['советский', 'старый', 'классика', 'комедия', 'зимний', 'новогодний', 'семейный', 'короткий'] },
    { title: 'Девчата', categoryId: 'movies', year: '1961', creator: 'Юрий Чулюкин', durationMinutes: 92, whyFits: 'Душевная старая советская комедия среди заснеженной тайги, тёплая и весёлая.', tags: ['советский', 'старый', 'классика', 'комедия', 'романтика', 'уютный', 'зимний', 'короткий'] },
    { title: 'Достать ножи', originalTitle: 'Knives Out', categoryId: 'movies', year: '2019', creator: 'Райан Джонсон', durationMinutes: 130, whyFits: 'Уютный особняковый детектив с живыми диалогами, юмором и хитрой развязкой.', tags: ['детектив', 'уютный', 'комедия', 'интрига', 'тайна', 'на вечер'] },
    { title: 'Убийство в Восточном экспрессе', originalTitle: 'Murder on the Orient Express', categoryId: 'movies', year: '1974', creator: 'Сидни Люмет', durationMinutes: 128, whyFits: 'Классический старый детектив по Агате Кристи в заснеженном поезде.', tags: ['детектив', 'старый', 'классика', 'тайна', 'уютный', 'зимний'] },
    { title: 'Приключения Шерлока Холмса и доктора Ватсона', categoryId: 'series', year: '1979', creator: 'Игорь Масленников', episodesCount: 11, avgEpisodeMinutes: 68, whyFits: 'Уютнейший классический детективный сериал у камина с блестящим дуэтом.', tags: ['детектив', 'старый', 'советский', 'классика', 'уютный', 'тайна'] },
    { title: 'День сурка', originalTitle: 'Groundhog Day', categoryId: 'movies', year: '1993', creator: 'Харольд Рэмис', durationMinutes: 101, whyFits: 'Остроумная зимняя комедия-притча 90-х, которая дарит отличное настроение.', tags: ['комедия', 'старый', 'зимний', 'фэнтези', 'романтика', 'добрый', 'короткий'] },
    { title: 'Назад в будущее', originalTitle: 'Back to the Future', categoryId: 'movies', year: '1985', creator: 'Роберт Земекис', durationMinutes: 116, whyFits: 'Драйвовая семейная фантастика 80-х про путешествия во времени.', tags: ['фантастика', 'приключения', 'комедия', 'семейный', 'старый', 'классика'] },
    { title: '1+1', originalTitle: 'Intouchables', categoryId: 'movies', year: '2011', creator: 'Оливье Накаш', durationMinutes: 112, whyFits: 'Жизнеутверждающая и очень смешная история настоящей дружбы.', tags: ['комедия', 'драма', 'добрый', 'вдохновляющий', 'дружба'] },
    { title: 'Шоу Трумана', originalTitle: 'The Truman Show', categoryId: 'movies', year: '1998', creator: 'Питер Уир', durationMinutes: 103, whyFits: 'Умная и трогательная фантастическая притча, оторваться невозможно.', tags: ['драма', 'комедия', 'фантастика', 'старый', 'короткий', 'глубокий'] },
    { title: 'Интерстеллар', originalTitle: 'Interstellar', categoryId: 'movies', year: '2014', creator: 'Кристофер Нолан', durationMinutes: 169, whyFits: 'Масштабная научная фантастика о космосе, времени и связи между отцом и дочерью.', tags: ['фантастика', 'космос', 'драма', 'эпичный'] },
    { title: 'Начало', originalTitle: 'Inception', categoryId: 'movies', year: '2010', creator: 'Кристофер Нолан', durationMinutes: 148, whyFits: 'Умный фантастический триллер о путешествиях внутри снов.', tags: ['фантастика', 'триллер', 'боевик', 'загадка'] },
    { title: 'Матрица', originalTitle: 'The Matrix', categoryId: 'movies', year: '1999', creator: 'Вачовски', durationMinutes: 136, whyFits: 'Культовый киберпанк-боевик о природе реальности.', tags: ['фантастика', 'киберпанк', 'боевик', 'классика', '90е'] },
    { title: 'Бегущий по лезвию', originalTitle: 'Blade Runner', categoryId: 'movies', year: '1982', creator: 'Ридли Скотт', durationMinutes: 117, whyFits: 'Атмосферный старый неонуарный киберпанк под дождём.', tags: ['фантастика', 'киберпанк', 'старый', 'нуар', 'детектив', 'классика'] },
    { title: 'Зелёная миля', originalTitle: 'The Green Mile', categoryId: 'movies', year: '1999', creator: 'Фрэнк Дарабонт', durationMinutes: 189, whyFits: 'Глубокая, пронзительная драма с элементами мистики и человеческого тепла.', tags: ['драма', 'мистика', 'классика', 'трогательный'] },
    { title: 'Отель «Гранд Будапешт»', originalTitle: 'The Grand Budapest Hotel', categoryId: 'movies', year: '2014', creator: 'Уэс Андерсон', durationMinutes: 99, whyFits: 'Изящная, красочная и быстрая комедийно-детективная сказка.', tags: ['комедия', 'детектив', 'уютный', 'приключения', 'короткий'] },
    { title: 'Амели', originalTitle: "Le Fabuleux Destin d'Amélie Poulain", categoryId: 'movies', year: '2001', creator: 'Жан-Пьер Жёне', durationMinutes: 122, whyFits: 'Нежная, сказочная и очень тёплая романтическая комедия о маленьких чудесах.', tags: ['романтика', 'комедия', 'добрый', 'уютный', 'франция'] },
    { title: 'Ход королевы', originalTitle: "The Queen's Gambit", categoryId: 'series', year: '2020', creator: 'Скотт Фрэнк', episodesCount: 7, avgEpisodeMinutes: 55, whyFits: 'Стильный и напряжённый мини-сериал на 7 серий, идеально на выходные.', tags: ['мини-сериал', 'драма', 'на выходные', 'короткий', 'шахматы'] },
    { title: 'Чернобыль', originalTitle: 'Chernobyl', categoryId: 'series', year: '2019', creator: 'Крейг Мейзин', episodesCount: 5, avgEpisodeMinutes: 65, whyFits: 'Мощнейший 5-серийный мини-сериал с высокой плотностью событий.', tags: ['мини-сериал', 'драма', 'история', 'напряженный', 'короткий'] },
    { title: 'Настоящий детектив (1 сезон)', originalTitle: 'True Detective', categoryId: 'series', year: '2014', creator: 'Ник Пиццолатто', episodesCount: 8, avgEpisodeMinutes: 58, whyFits: 'Мрачный атмосферный детектив на 8 серий, от которого невозможно оторваться.', tags: ['детектив', 'триллер', 'мини-сериал', 'мрачный', 'на выходные'] },
    { title: 'Шерлок', originalTitle: 'Sherlock', categoryId: 'series', year: '2010', creator: 'Стивен Моффат', episodesCount: 13, avgEpisodeMinutes: 88, whyFits: 'Стремительный современный детектив с харизматичным сыщиком и загадками.', tags: ['детектив', 'интрига', 'триллер', 'умный'] },
    { title: 'Тед Лассо', originalTitle: 'Ted Lasso', categoryId: 'series', year: '2020', creator: 'Билл Лоуренс', episodesCount: 34, avgEpisodeMinutes: 35, whyFits: 'Максимально добрый, смешной и согревающий сериал для поднятия настроения.', tags: ['комедия', 'добрый', 'уютный', 'спорт', 'вдохновляющий'] },
    { title: 'Разделение', originalTitle: 'Severance', categoryId: 'series', year: '2022', creator: 'Дэн Эриксон', episodesCount: 9, avgEpisodeMinutes: 50, whyFits: 'Интеллектуальный фантастический триллер с мощной загадкой и клиффхэнгерами.', tags: ['фантастика', 'триллер', 'антиутопия', 'тайна', 'мини-сериал'] },
    { title: 'Очень странные дела', originalTitle: 'Stranger Things', categoryId: 'series', year: '2016', creator: 'Братья Даффер', episodesCount: 34, avgEpisodeMinutes: 55, whyFits: 'Приключенческая мистика с духом кино 80-х, дружбой и тайнами.', tags: ['фантастика', 'мистика', 'приключения', '80е', 'подростки'] },
    { title: 'Унесённые призраками', originalTitle: 'Spirited Away', categoryId: 'anime', year: '2001', creator: 'Хаяо Миядзаки', episodesCount: 1, avgEpisodeMinutes: 125, whyFits: 'Волшебная анимационная сказка, одинаково завораживающая детей и взрослых.', tags: ['аниме', 'мультфильм', 'миядзаки', 'сказка', 'фэнтези', 'семейный', 'добрый'] },
    { title: 'Мой сосед Тоторо', originalTitle: 'My Neighbor Totoro', categoryId: 'anime', year: '1988', creator: 'Хаяо Миядзаки', episodesCount: 1, avgEpisodeMinutes: 86, whyFits: 'Самый уютный и добрый старый мультфильм про детство, лес и чудеса.', tags: ['аниме', 'мультфильм', 'миядзаки', 'старый', 'семейный', 'добрый', 'уютный', 'короткий'] },
    { title: 'Ходячий замок', originalTitle: "Howl's Moving Castle", categoryId: 'anime', year: '2004', creator: 'Хаяо Миядзаки', episodesCount: 1, avgEpisodeMinutes: 119, whyFits: 'Романтичная и тёплая фэнтези-история с потрясающей музыкой.', tags: ['аниме', 'мультфильм', 'миядзаки', 'фэнтези', 'романтика', 'семейный', 'добрый'] },
    { title: 'Провожающая в последний путь Фрирен', originalTitle: 'Frieren', categoryId: 'anime', year: '2023', creator: 'Кэйитиро Сайто', episodesCount: 28, avgEpisodeMinutes: 24, whyFits: 'Спокойное, философское и удивительно тёплое фэнтези-приключение.', tags: ['аниме', 'фэнтези', 'уютный', 'добрый', 'философия'] },
    { title: 'Семья шпиона', originalTitle: 'Spy x Family', categoryId: 'anime', year: '2022', creator: 'Кадзухиро Фурухаси', episodesCount: 37, avgEpisodeMinutes: 24, whyFits: 'Лёгкая, смешная и очень семейная комедия о необычной семье.', tags: ['аниме', 'комедия', 'семейный', 'добрый', 'легкий'] },
    { title: 'Твоё имя', originalTitle: 'Your Name', categoryId: 'anime', year: '2016', creator: 'Макото Синкай', episodesCount: 1, avgEpisodeMinutes: 106, whyFits: 'Красивая романтическая история с фантастическим сюжетом и сильными эмоциями.', tags: ['аниме', 'романтика', 'фантастика', 'драма', 'мультфильм'] },
    { title: 'Клаус', originalTitle: 'Klaus', categoryId: 'movies', year: '2019', creator: 'Серхио Паблос', durationMinutes: 96, whyFits: 'Безумно красивый и добрый новогодний мультфильм для всей семьи.', tags: ['новогодний', 'рождественский', 'мультфильм', 'семейный', 'добрый', 'короткий', 'сказка'] },
    { title: 'Рождественская история', originalTitle: 'A Christmas Carol', categoryId: 'books', year: '1843', creator: 'Чарльз Диккенс', durationMinutes: 180, whyFits: 'Классическая короткая зимняя повесть о перерождении и празднике.', tags: ['книга', 'новогодний', 'рождественский', 'старый', 'классика', 'добрый', 'семейный'] },
    { title: 'Задача трёх тел', originalTitle: 'The Three-Body Problem', categoryId: 'books', year: '2006', creator: 'Лю Цысинь', durationMinutes: 600, whyFits: 'Масштабная научная фантастика про первый контакт и загадки физики.', tags: ['книга', 'фантастика', 'космос', 'интрига'] },
    { title: 'Десять негритят', originalTitle: 'And Then There Were None', categoryId: 'books', year: '1939', creator: 'Агата Кристи', durationMinutes: 360, whyFits: 'Эталонный классический детектив на один-два вечера.', tags: ['книга', 'детектив', 'старый', 'классика', 'тайна'] }
  ];

  function stemRu(word) {
    var w = word.toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9-]/g, '');
    if (w.length > 5) w = w.replace(/(ого|его|ому|ему|ими|ыми|ами|ями|ный|ная|ное|ные|ний|няя|нее|ние|ать|ять|ить|еть|ость|ство|иям|иях|ах|ях|ов|ев|ом|ем|ам|ям|ой|ей|ий|ый|ая|яя|ое|ее|ые|ие|у|ю|а|я|о|е|и|ы)$/, '');
    else if (w.length > 3) w = w.replace(/(ый|ая|ое|ые|ий|ой|ей|а|я|о|е|и|ы|у|ю)$/, '');
    return w;
  }

  function localRecommend(query, excludeTitles) {
    var qLower = query.toLowerCase().replace(/ё/g, 'е');
    var excludeMap = {};
    (excludeTitles || []).forEach(function (t) { excludeMap[String(t).toLowerCase()] = true; });
    var rawWords = qLower.split(/[\\s,.;:!?()"«»]+/).filter(function (w) { return w.length >= 2; });
    var stems = rawWords.map(stemRu).filter(Boolean);

    var wantsMovie = /фильм|кино|полнометраж/.test(qLower);
    var wantsSeries = /сериал|мини-сериал|шоу/.test(qLower);
    var wantsAnime = /аниме|миядзаки|мульт/.test(qLower);
    var wantsBook = /книг|роман|почит/.test(qLower);
    var wantsOld = /стар|ретро|классик|советск|ссср|прошл|давн/.test(qLower);
    var wantsNew = /новеньк|свеж|современн|недавн|202/.test(qLower);
    var wantsShort = /коротк|быстр|недлинн|час|вечер/.test(qLower);
    var wantsNewYear = /новогод|рождеств|зим|праздн|елк|мороз|санта/.test(qLower);
    var wantsFamily = /семейн|дет|семь|добр|тепл|уютн/.test(qLower);

    // Combine user's own items + offline curated catalog
    var pool = [];
    state.db.items.forEach(function (it) {
      pool.push({
        id: 'lib-' + it.id,
        title: it.title,
        categoryId: it.categoryId,
        year: it.year,
        creator: it.creator,
        durationMinutes: it.durationMinutes,
        episodesCount: it.total > 0 && it.categoryId !== 'movies' ? it.total : 1,
        avgEpisodeMinutes: it.avgEpisodeMinutes,
        whyFits: it.notes || 'Совпадение из вашей личной библиотеки.',
        tags: (it.tags || []).concat(['в вашей библиотеке']),
        fromUserLib: true
      });
    });
    OFFLINE_CATALOG.forEach(function (c, idx) {
      pool.push(Object.assign({ id: 'cat-' + idx, fromUserLib: false }, c));
    });

    var seenTitles = {};
    var scored = [];
    pool.forEach(function (entry) {
      var tKey = entry.title.toLowerCase();
      if (seenTitles[tKey]) return;
      seenTitles[tKey] = true;
      if (excludeMap[tKey] && !entry.fromUserLib) return;

      var score = 0;
      var yr = parseInt(entry.year || '2010', 10) || 2010;
      if (wantsMovie && entry.categoryId === 'movies') score += 5;
      else if (wantsMovie && entry.categoryId !== 'movies') score -= 4;
      if (wantsSeries && entry.categoryId === 'series') score += 5;
      if (wantsAnime && entry.categoryId === 'anime') score += 5;
      if (wantsBook && entry.categoryId === 'books') score += 5;

      if (wantsOld) {
        if (yr <= 1995) score += 5;
        if (yr <= 1985) score += 2;
        if (yr >= 2010) score -= 3;
      }
      if (wantsNew && yr >= 2016) score += 4;
      if (wantsShort && ((entry.durationMinutes && entry.durationMinutes <= 105) || (entry.episodesCount && entry.episodesCount <= 9))) {
        score += 3;
      }

      var haystack = (entry.title + ' ' + (entry.originalTitle || '') + ' ' + (entry.creator || '') + ' ' + (entry.whyFits || '') + ' ' + (entry.tags || []).join(' ')).toLowerCase().replace(/ё/g, 'е');
      if (wantsNewYear && /новогод|рождеств|зим|праздн|мороз/.test(haystack)) score += 6;
      if (wantsFamily && /семейн|добр|тепл|уютн|дет/.test(haystack)) score += 5;

      stems.forEach(function (st) {
        if (st.length >= 3 && haystack.indexOf(st) !== -1) score += 3;
      });

      if (score > 0) {
        scored.push({ entry: entry, score: score });
      }
    });

    scored.sort(function (a, b) { return b.score - a.score; });
    var top = scored.slice(0, 6).map(function (s) { return s.entry; });
    return {
      summary: top.length
        ? 'Автономная подборка по вашему описанию (из встроенного каталога и вашей базы):'
        : 'По точному описанию ничего не нашлось в автономном каталоге — попробуйте другие ключевые слова.',
      items: top
    };
  }

  function initDb() {
    var saved = null;
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) saved = JSON.parse(raw);
    } catch (e) {}

    var seedTime = seed.exportedAt || '';
    if (saved && Array.isArray(saved.items) && (!seedTime || (saved.seedExportedAt && saved.seedExportedAt >= seedTime))) {
      state.db = saved;
    } else {
      state.db = {
        version: 1,
        appName: 'Khronika',
        ownerUsername: seed.ownerUsername || 'Портативный профиль',
        seedExportedAt: seedTime,
        updatedAt: new Date().toISOString(),
        theme: seed.theme || 'light',
        categories: Array.isArray(seed.categories) ? seed.categories : [],
        items: Array.isArray(seed.items) ? seed.items : []
      };
      persist();
    }
    applyTheme();
  }

  function persist() {
    state.db.updatedAt = new Date().toISOString();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.db));
    } catch (e) {
      state.errorMsg = 'Не удалось записать данные в память браузера. Сохраните резервную копию в HTML или JSON.';
    }
  }

  function applyTheme() {
    if (state.db.theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }

  function todayISO() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function offsetISO(days) {
    var d = new Date();
    d.setDate(d.getDate() + days);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function fmtDate(iso) {
    if (!iso) return 'Без даты';
    if (iso === todayISO()) return 'Сегодня';
    if (iso === offsetISO(1)) return 'Завтра';
    return iso;
  }

  function fmtDur(mins) {
    var m = Math.max(0, Math.round(mins || 0));
    if (m < 60) return m + ' мин';
    var h = Math.floor(m / 60);
    var r = m % 60;
    return r === 0 ? (h + ' ч') : (h + ' ч ' + r + ' мин');
  }

  function getUnitMin(item, cat) {
    if (item.avgEpisodeMinutes && item.avgEpisodeMinutes > 0) return item.avgEpisodeMinutes;
    if (cat && cat.defaultUnitMinutes) return cat.defaultUnitMinutes;
    if (item.categoryId === 'movies') return 120;
    if (item.categoryId === 'anime') return 24;
    if (item.categoryId === 'books') return 2;
    return 45;
  }

  function getRemMin(item, cat) {
    if (item.status === 'completed' || item.status === 'dropped') return 0;
    if (item.categoryId === 'movies') {
      var tot = item.durationMinutes || item.total || 120;
      return Math.max(0, tot - (item.progress || 0));
    }
    var u = getUnitMin(item, cat);
    if (item.total > 0) return Math.max(0, item.total - (item.progress || 0)) * u;
    return item.durationMinutes || u;
  }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function safeCover(raw) {
    var s = String(raw == null ? '' : raw).trim();
    if (!s) return '';
    if (new RegExp('^https?://', 'i').test(s)) return s;
    if (new RegExp('^data:image/(jpeg|jpg|png|webp|gif);base64,', 'i').test(s)) return s;
    return '';
  }

  function coverInitials(title) {
    return String(title || '?').trim().split(new RegExp('\\\\s+')).slice(0, 2)
      .map(function (w) { return w.charAt(0).toUpperCase(); }).join('').slice(0, 2) || '?';
  }

  function renderCover(url, title, size) {
    var s = safeCover(url);
    var cls = 'cover cover-' + (size || 'sm');
    var ini = esc(coverInitials(title));
    if (!s) {
      return '<div class="' + cls + '" aria-hidden="true">' + ini + '</div>';
    }
    return '<div class="' + cls + '">' +
      '<img src="' + esc(s) + '" alt="Обложка: ' + esc(title) + '" loading="lazy" referrerpolicy="no-referrer" data-cover-img="1" data-initials="' + ini + '" />' +
      '</div>';
  }

  function getCat(id) {
    for (var i = 0; i < state.db.categories.length; i++) {
      if (state.db.categories[i].id === id) return state.db.categories[i];
    }
    return { id: 'other', name: 'Разное', unit: 'ед.', step: 1 };
  }

  function fmtProgress(item, cat) {
    var s = cat.hasSeasons && item.season ? 'С' + item.season + ' · ' : '';
    return item.total > 0
      ? s + item.progress + ' / ' + item.total + ' ' + cat.unit
      : s + item.progress + ' ' + cat.unit;
  }

  function downloadFile(filename, content, mime) {
    var blob = new Blob([content], { type: mime });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function exportSelfHtml() {
    var now = new Date().toISOString();
    var outPayload = {
      version: 1,
      appName: 'Khronika',
      ownerUsername: state.db.ownerUsername || 'Портативный профиль',
      exportedAt: now,
      updatedAt: now,
      theme: state.db.theme,
      categories: state.db.categories,
      items: state.db.items
    };
    if (seed.serverOrigin) outPayload.serverOrigin = seed.serverOrigin;
    var safeJson = JSON.stringify(outPayload).replace(/</g, '\\\\u003c').replace(/>/g, '\\\\u003e').replace(/&/g, '\\\\u0026');
    var styleText = document.getElementById('khronika-app-style').textContent;
    var scriptText = document.getElementById('khronika-app-script').textContent;
    var html = '<!doctype html>\\n<html lang="ru"' + (state.db.theme === 'dark' ? ' class="dark"' : '') + '>\\n<head>\\n<meta charset="UTF-8" />\\n<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />\\n<title>Хроника — Портативный планировщик</title>\\n<style id="khronika-app-style">' + styleText + '</style>\\n</head>\\n<body>\\n<div id="app"></div>\\n<script id="khronika-seed" type="application/json">' + safeJson + '<\\/script>\\n<script id="khronika-app-script">' + scriptText + '<\\/script>\\n</body>\\n</html>';
    downloadFile('Хроника_Портативная_' + todayISO() + '.html', html, 'text/html;charset=utf-8');
  }

  function exportJson() {
    var outPayload = {
      version: 1,
      appName: 'Khronika',
      ownerUsername: state.db.ownerUsername,
      exportedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      theme: state.db.theme,
      categories: state.db.categories,
      items: state.db.items
    };
    downloadFile('khronika_backup_' + todayISO() + '.json', JSON.stringify(outPayload, null, 2), 'application/json;charset=utf-8');
  }

  function renderMobileNav() {
    var items = state.db.items;
    var activeCount = items.filter(function (i) { return i.status === 'in_progress'; }).length;
    var planCount = items.filter(function (i) { return i.status === 'planned' || i.status === 'in_progress'; }).length;
    var doneCount = items.filter(function (i) { return i.status === 'completed'; }).length;
    var tabs = [
      { id: 'active', label: 'В работе', count: activeCount },
      { id: 'planner', label: 'Время', count: planCount },
      { id: 'library', label: 'Список', count: items.length },
      { id: 'completed', label: 'Готово', count: doneCount },
      { id: 'portable', label: 'Флешка', count: '' }
    ];
    return '<nav class="mobile-nav" aria-label="Нижняя навигация">' +
      tabs.map(function (t) {
        return '<button class="mobile-nav-btn ' + (state.view === t.id ? 'active' : '') + '" data-nav="' + t.id + '">' +
          (t.count !== '' ? '<span class="mono" style="font-size:12px;">' + t.count + '</span>' : '<span style="font-size:12px;">USB</span>') +
          '<span>' + t.label + '</span></button>';
      }).join('') +
      '</nav>';
  }

  function renderNav() {
    var items = state.db.items;
    var activeCount = items.filter(function (i) { return i.status === 'in_progress'; }).length;
    var planCount = items.filter(function (i) { return i.status === 'planned' || i.status === 'in_progress'; }).length;
    var doneCount = items.filter(function (i) { return i.status === 'completed'; }).length;

    var links = [
      { id: 'active', label: 'Сейчас в работе', count: activeCount },
      { id: 'planner', label: 'Очередь и время', count: planCount },
      { id: 'library', label: 'Вся библиотека', count: items.length },
      { id: 'completed', label: 'Завершённые', count: doneCount },
      { id: 'portable', label: 'Флешка и бэкап', count: '' }
    ];

    return '<aside class="sidebar"><div>' +
      '<div class="brand">Хроника</div>' +
      links.map(function (l) {
        return '<button class="nav-btn ' + (state.view === l.id ? 'active' : '') + '" data-nav="' + l.id + '">' +
          '<span>' + l.label + '</span>' +
          (l.count !== '' ? '<span class="mono">' + l.count + '</span>' : '') +
          '</button>';
      }).join('') +
      '</div><div class="sidebar-foot">' +
      '<div class="meta" style="padding:4px 8px;">Профиль: ' + esc(state.db.ownerUsername || 'Гость') + '</div>' +
      '<button class="btn" id="btn-theme">' + (state.db.theme === 'dark' ? 'Светлая тема' : 'Тёмная тема') + '</button>' +
      '<button class="btn btn-primary" id="btn-save-html">Сохранить на флешку (.html)</button>' +
      '</div></aside>';
  }

  function renderActiveView() {
    var items = state.db.items;
    var active = items.filter(function (i) { return i.status === 'in_progress'; });
    var queueMinutes = items.filter(function (i) { return i.status === 'planned' || i.status === 'in_progress'; })
      .reduce(function (s, it) { return s + getRemMin(it, getCat(it.categoryId)); }, 0);
    var doneCount = items.filter(function (i) { return i.status === 'completed'; }).length;

    var picked = state.pickedId ? items.find(function (i) { return i.id === state.pickedId; }) : null;

    var html = '<div class="kpi-strip">' +
      '<div class="kpi-cell"><div class="kpi-label">В процессе</div><div class="kpi-val mono">' + active.length + '</div></div>' +
      '<div class="kpi-cell"><div class="kpi-label">Очередь займёт</div><div class="kpi-val mono">' + fmtDur(queueMinutes) + '</div></div>' +
      '<div class="kpi-cell"><div class="kpi-label">Завершено</div><div class="kpi-val mono">' + doneCount + '</div></div>' +
      '<div class="kpi-cell"><div class="kpi-label">Всего записей</div><div class="kpi-val mono">' + items.length + '</div></div>' +
      '</div>';

    html += '<div class="panel">' +
      '<div><strong>Подборка по вашему описанию</strong>' +
      '<div class="meta">Опишите словами, чего хочется сейчас (работает как с сервером, так и автономно с флешки)</div></div>' +
      '<form id="mood-form" class="mood-row">' +
      '<input class="input" id="mood-query-input" type="text" placeholder="Например: хочу фильм новогодний какой-нибудь старый и семейный" value="' + esc(state.moodQuery) + '" />' +
      '<button type="submit" class="btn btn-primary" id="btn-mood-search"' + (state.moodLoading ? ' disabled' : '') + '>' + (state.moodLoading ? 'Подбираем...' : 'Подобрать') + '</button>' +
      '</form>' +
      '<div class="mood-examples"><span class="meta">Примеры:</span>' +
      QUICK_MOOD_EXAMPLES.map(function (ex) {
        return '<button type="button" class="mood-chip" data-mood-ex="' + esc(ex) + '">' + esc(ex) + '</button>';
      }).join('') +
      '</div>';

    if (state.moodError) {
      html += '<div class="alert-err" style="margin-top:12px;margin-bottom:0;">' + esc(state.moodError) + '</div>';
    }

    if (state.moodResults && state.moodResults.length > 0) {
      html += '<div style="margin-top:14px;padding-top:14px;border-top:1px solid var(--border);">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">' +
        '<strong style="font-size:14px;">' + esc(state.moodSummary || 'Подборка по вашему описанию:') + '</strong>' +
        '<div style="display:flex;gap:6px;">' +
        '<button type="button" class="btn btn-sm" id="btn-mood-more">Другие варианты</button>' +
        '<button type="button" class="btn btn-sm" id="btn-mood-hide">Скрыть</button>' +
        '</div></div>' +
        '<div class="rec-grid">' +
        state.moodResults.map(function (rec, idx) {
          var rCat = getCat(rec.categoryId);
          var already = items.some(function (it) { return it.title.trim().toLowerCase() === rec.title.trim().toLowerCase(); });
          var tInfo = rec.categoryId === 'movies'
            ? (rec.durationMinutes ? '~' + fmtDur(rec.durationMinutes) : '')
            : (rec.episodesCount ? rec.episodesCount + ' ' + rCat.unit + (rec.avgEpisodeMinutes ? ' · ~' + rec.avgEpisodeMinutes + ' мин' : '') : '');
          return '<div class="rec-card"><div class="cover-row">' +
            renderCover(rec.coverUrl, rec.title, 'sm') +
            '<div class="cover-body">' +
            '<div class="meta"><span>' + esc(rCat.name) + '</span>' +
            (rec.year ? '<span class="mono">· ' + esc(rec.year) + '</span>' : '') +
            (tInfo ? '<span class="mono">· ' + esc(tInfo) + '</span>' : '') +
            (rec.creator ? '<span>· ' + esc(rec.creator) + '</span>' : '') +
            '</div>' +
            '<div class="title" style="font-size:14px;">' + esc(rec.title) + (rec.originalTitle && rec.originalTitle.toLowerCase() !== rec.title.toLowerCase() ? ' <span style="font-weight:400;color:var(--muted);">(' + esc(rec.originalTitle) + ')</span>' : '') + '</div>' +
            '<div class="notes">' + esc(rec.whyFits) + '</div>' +
            (rec.tags && rec.tags.length ? '<div class="meta" style="margin-top:6px;font-size:11px;">' + esc(rec.tags.join(' · ')) + '</div>' : '') +
            '</div></div><div style="display:flex;gap:8px;margin-top:10px;padding-top:8px;border-top:1px solid var(--border);">' +
            (already
              ? '<span style="font-size:12px;color:var(--ok);font-weight:600;padding:6px 0;">Уже в библиотеке</span>'
              : '<button type="button" class="btn btn-primary btn-sm" style="flex:1;" data-rec-add="' + idx + '" data-rec-status="planned">+ В очередь</button>' +
                '<button type="button" class="btn btn-sm" style="flex:1;" data-rec-add="' + idx + '" data-rec-status="in_progress">Начать</button>') +
            '</div></div>';
        }).join('') +
        '</div></div>';
    }

    html += '<div style="margin-top:14px;padding-top:14px;border-top:1px solid var(--border);display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between;">' +
      '<div class="meta">Или выберите случайный вариант из вашей сохранённой очереди:</div>' +
      '<button class="btn" id="btn-pick-random">Случайный из очереди</button></div>';
    if (picked) {
      var pCat = getCat(picked.categoryId);
      html += '<div style="margin-top:12px;padding-top:12px;border-top:1px solid var(--border);display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">' +
        '<div class="cover-row-center">' + renderCover(picked.coverUrl, picked.title, 'xs') +
        '<div><div class="meta">' + esc(pCat.name) + ' · ' + esc(STATUS_LABELS[picked.status]) + ' · ~' + fmtDur(getRemMin(picked, pCat)) + '</div><div class="title">' + esc(picked.title) + '</div></div></div>' +
        '<div style="display:flex;gap:8px;">' +
        (picked.status !== 'in_progress' ? '<button class="btn btn-primary btn-sm" data-start="' + esc(picked.id) + '">Начать</button>' : '') +
        '<button class="btn btn-sm" data-edit="' + esc(picked.id) + '">Открыть</button></div></div>';
    }
    html += '</div>';

    if (active.length === 0) {
      html += '<div class="panel" style="text-align:center;padding:36px;">Пока ничего не отмечено как «В процессе». Нажмите «+ Добавить запись» сверху.</div>';
    } else {
      html += '<div class="grid-2">' + active.map(function (item) {
        var cat = getCat(item.categoryId);
        var pct = item.total > 0 ? Math.min(100, Math.round((item.progress / item.total) * 100)) : 35;
        return '<div class="card"><div class="cover-row">' +
          renderCover(item.coverUrl, item.title, 'md') +
          '<div class="cover-body">' +
          '<div class="meta"><span>' + esc(cat.name) + '</span>' +
          '<span>· Осталось ~' + fmtDur(getRemMin(item, cat)) + '</span>' +
          (item.plannedDate ? '<span>· План: ' + esc(fmtDate(item.plannedDate)) + '</span>' : '') +
          '</div><div class="title">' + esc(item.title) + '</div>' +
          (item.notes ? '<div class="notes">' + esc(item.notes) + '</div>' : '') +
          '</div></div><div style="margin-top:14px;">' +
          '<div class="meta" style="justify-content:space-between;"><span class="mono">' + esc(fmtProgress(item, cat)) + '</span>' +
          (item.total > 0 ? '<span class="mono">' + pct + '%</span>' : '') + '</div>' +
          '<div class="bar-bg"><div class="bar-fill" style="width:' + pct + '%"></div></div>' +
          '<div style="display:flex;justify-content:space-between;align-items:center;margin-top:12px;gap:8px;flex-wrap:wrap;">' +
          '<button class="btn btn-sm" data-edit="' + esc(item.id) + '">Изменить</button>' +
          '<div style="display:flex;gap:6px;">' +
          '<button class="btn btn-sm mono" data-inc="' + esc(item.id) + '" data-step="' + (cat.step || 1) + '">+' + (cat.step || 1) + ' ' + esc(cat.unit) + '</button>' +
          '<button class="btn btn-primary btn-sm" data-done="' + esc(item.id) + '">Завершить</button>' +
          '</div></div></div></div>';
      }).join('') + '</div>';
    }
    return html;
  }

  function renderPlannerView() {
    var today = todayISO();
    var weekEnd = offsetISO(7);
    var open = state.db.items.filter(function (i) {
      return (i.status === 'planned' || i.status === 'in_progress' || i.status === 'on_hold') &&
        (state.categoryFilter === 'all' || i.categoryId === state.categoryFilter);
    }).sort(function (a, b) {
      if (a.status === 'in_progress' && b.status !== 'in_progress') return -1;
      if (b.status === 'in_progress' && a.status !== 'in_progress') return 1;
      var p = PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
      return p !== 0 ? p : (a.queueOrder || 0) - (b.queueOrder || 0);
    });

    // Free-time calculation
    var budget = Math.max(5, Number(state.freeMinutes) || 120);
    var remBudget = budget;
    var planRows = [];
    var totalQ = 0;
    open.forEach(function (it) {
      if (it.status === 'on_hold') return;
      var cat = getCat(it.categoryId);
      totalQ += getRemMin(it, cat);
      if (remBudget <= 0) return;
      var rem = getRemMin(it, cat);
      if (it.categoryId === 'movies') {
        if (rem <= remBudget && rem > 0) {
          planRows.push({ title: it.title, label: 'целиком', mins: rem });
          remBudget -= rem;
        }
      } else {
        var uMin = getUnitMin(it, cat);
        var maxU = Math.floor(remBudget / uMin);
        if (maxU > 0) {
          var remU = it.total > 0 ? Math.max(1, it.total - (it.progress || 0)) : 1;
          var take = Math.min(remU, maxU);
          planRows.push({ title: it.title, label: take + ' ' + cat.unit, mins: take * uMin });
          remBudget -= take * uMin;
        }
      }
    });

    var html = '<div class="panel"><div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:12px;align-items:center;">' +
      '<div><strong>План по свободному времени</strong><div class="meta">Вся активная очередь займёт: <span class="mono">' + fmtDur(totalQ) + '</span></div></div>' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">' +
      [30, 60, 120, 180, 360].map(function (m) {
        return '<button class="tab-btn ' + (budget === m ? 'active' : '') + '" data-free="' + m + '">' + fmtDur(m) + '</button>';
      }).join('') +
      '<input class="input mono" id="free-min-input" type="number" min="5" style="width:90px;" value="' + budget + '" />' +
      '</div></div>' +
      '<div style="margin-top:12px;padding-top:12px;border-top:1px solid var(--border);">' +
      (planRows.length === 0 ? '<div class="meta">Ничего не помещается в выбранный интервал. Увеличьте время.</div>' :
        planRows.map(function (r) {
          return '<div style="display:flex;justify-content:space-between;padding:4px 0;font-size:13px;"><span>' + esc(r.title) + ' <span class="meta" style="display:inline;">(' + esc(r.label) + ')</span></span><span class="mono">' + fmtDur(r.mins) + '</span></div>';
        }).join('') +
        '<div class="meta" style="margin-top:8px;">Занято: ' + fmtDur(budget - remBudget) + ' · Остаток окна: ' + fmtDur(remBudget) + '</div>') +
      '</div></div>';

    var groups = [
      { title: 'На сегодня и просрочено', list: open.filter(function (i) { return i.plannedDate && i.plannedDate <= today; }) },
      { title: 'Ближайшие 7 дней', list: open.filter(function (i) { return i.plannedDate && i.plannedDate > today && i.plannedDate <= weekEnd; }) },
      { title: 'Позже по календарю', list: open.filter(function (i) { return i.plannedDate && i.plannedDate > weekEnd; }) },
      { title: 'Очередь без даты', list: open.filter(function (i) { return !i.plannedDate; }) }
    ];

    html += '<div class="panel"><div class="tabs">' +
      '<button class="tab-btn ' + (state.categoryFilter === 'all' ? 'active' : '') + '" data-cat="all">Все категории</button>' +
      state.db.categories.map(function (c) {
        return '<button class="tab-btn ' + (state.categoryFilter === c.id ? 'active' : '') + '" data-cat="' + esc(c.id) + '">' + esc(c.name) + '</button>';
      }).join('') + '</div></div>';

    groups.forEach(function (g) {
      if (!g.list.length) return;
      html += '<div class="panel" style="padding:0;"><div style="display:flex;justify-content:space-between;padding:14px 16px;border-bottom:1px solid var(--border);"><strong>' + g.title + '</strong><span class="mono meta">' + g.list.length + '</span></div>' +
        '<table class="responsive-table"><tbody>' + g.list.map(function (item) {
          var cat = getCat(item.categoryId);
          return '<tr><td><div class="cover-row-center">' + renderCover(item.coverUrl, item.title, 'xs') +
            '<div style="min-width:0;"><div class="meta">' + esc(cat.name) + ' · <span class="status-' + item.status + '">' + STATUS_LABELS[item.status] + '</span> · ' + PRIORITY_LABELS[item.priority] + ' · <span class="mono">~' + fmtDur(getRemMin(item, cat)) + '</span> · <span class="mono">' + fmtDate(item.plannedDate) + '</span></div>' +
            '<div style="font-weight:600;margin-top:2px;">' + esc(item.title) + '</div></div></div></td>' +
            '<td class="actions-cell" style="text-align:right;white-space:nowrap;">' +
            '<button class="btn btn-sm" data-date="' + esc(item.id) + '" data-val="' + today + '">Сегодня</button> ' +
            '<button class="btn btn-sm" data-date="' + esc(item.id) + '" data-val="' + offsetISO(1) + '">Завтра</button> ' +
            (item.status !== 'in_progress' ? '<button class="btn btn-primary btn-sm" data-start="' + esc(item.id) + '">Начать</button> ' : '') +
            '<button class="btn btn-sm" data-edit="' + esc(item.id) + '">Изм.</button>' +
            '</td></tr>';
        }).join('') + '</tbody></table></div>';
    });
    return html;
  }

  function renderLibraryView(onlyCompleted) {
    var q = state.search.trim().toLowerCase();
    var list = state.db.items.filter(function (i) {
      if (onlyCompleted && i.status !== 'completed') return false;
      if (state.categoryFilter !== 'all' && i.categoryId !== state.categoryFilter) return false;
      if (!onlyCompleted && state.statusFilter !== 'all' && i.status !== state.statusFilter) return false;
      if (!q) return true;
      return (i.title + ' ' + (i.creator || '') + ' ' + (i.notes || '') + ' ' + (i.tags || []).join(' ')).toLowerCase().indexOf(q) !== -1;
    }).sort(function (a, b) {
      if (state.sortBy === 'title') return a.title.localeCompare(b.title, 'ru');
      if (state.sortBy === 'rating') return (b.rating || 0) - (a.rating || 0);
      if (state.sortBy === 'plannedDate') return (a.plannedDate || '9999').localeCompare(b.plannedDate || '9999');
      return PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
    });

    var html = '<div class="panel"><div class="toolbar">' +
      '<input class="input" style="flex:1;min-width:220px;" id="lib-search" placeholder="Поиск по названию, автору, тегу..." value="' + esc(state.search) + '" />';
    if (!onlyCompleted) {
      html += '<select class="select" id="lib-status"><option value="all">Все статусы</option>' +
        Object.keys(STATUS_LABELS).map(function (k) {
          return '<option value="' + k + '" ' + (state.statusFilter === k ? 'selected' : '') + '>' + STATUS_LABELS[k] + '</option>';
        }).join('') + '</select>';
    }
    html += '<select class="select" id="lib-sort">' +
      '<option value="priority" ' + (state.sortBy === 'priority' ? 'selected' : '') + '>По приоритету</option>' +
      '<option value="plannedDate" ' + (state.sortBy === 'plannedDate' ? 'selected' : '') + '>По дате плана</option>' +
      '<option value="rating" ' + (state.sortBy === 'rating' ? 'selected' : '') + '>По оценке</option>' +
      '<option value="title" ' + (state.sortBy === 'title' ? 'selected' : '') + '>По алфавиту</option></select></div>';

    html += '<div class="tabs"><button class="tab-btn ' + (state.categoryFilter === 'all' ? 'active' : '') + '" data-cat="all">Все</button>' +
      state.db.categories.map(function (c) {
        return '<button class="tab-btn ' + (state.categoryFilter === c.id ? 'active' : '') + '" data-cat="' + esc(c.id) + '">' + esc(c.name) + '</button>';
      }).join('') + '</div></div>';

    if (!list.length) {
      html += '<div class="panel" style="text-align:center;padding:36px;">Записи не найдены.</div>';
      return html;
    }

    html += '<div class="panel" style="padding:0;overflow-x:auto;"><table class="responsive-table"><thead><tr>' +
      '<th>Название</th><th>Статус</th><th style="text-align:right;">Прогресс</th><th style="text-align:right;">' + (onlyCompleted ? 'Оценка' : 'План') + '</th><th style="text-align:right;">Действия</th>' +
      '</tr></thead><tbody>' + list.map(function (item) {
        var cat = getCat(item.categoryId);
        return '<tr><td><div class="cover-row-center">' + renderCover(item.coverUrl, item.title, 'xs') +
          '<div style="min-width:0;"><div style="font-weight:600;">' + esc(item.title) + '</div>' +
          '<div class="meta">' + esc(cat.name) + (item.year ? ' · ' + esc(item.year) : '') + (item.creator ? ' · ' + esc(item.creator) : '') + '</div></div></div></td>' +
          '<td data-label="Статус"><span class="status-' + item.status + '">' + STATUS_LABELS[item.status] + '</span></td>' +
          '<td data-label="Прогресс" style="text-align:right;" class="mono"><span>' + esc(fmtProgress(item, cat)) +
          (item.status !== 'completed' ? ' <button class="btn btn-sm mono" data-inc="' + esc(item.id) + '" data-step="' + (cat.step || 1) + '">+' + (cat.step || 1) + '</button>' : '') + '</span></td>' +
          '<td data-label="' + (onlyCompleted ? 'Оценка' : 'План') + '" style="text-align:right;" class="mono">' + (onlyCompleted ? (item.rating ? item.rating + '/10' : '—') : fmtDate(item.plannedDate)) + '</td>' +
          '<td class="actions-cell" style="text-align:right;white-space:nowrap;">' +
          '<button class="btn btn-sm" data-edit="' + esc(item.id) + '">Изм.</button> ' +
          '<button class="btn btn-sm btn-danger" data-del="' + esc(item.id) + '">Удалить</button></td></tr>';
      }).join('') + '</tbody></table></div>';
    return html;
  }

  function renderPortableView() {
    return '<div class="panel">' +
      '<h2 style="margin:0 0 6px;font-size:17px;">Портативная версия для флешки</h2>' +
      '<p class="notes" style="margin-bottom:14px;">Вы используете автономный файл, который работает прямо с диска или USB-флешки без интернета и спец ПО. Сохраните обновлённый HTML-файл после редактирования, чтобы перенести свежую очередь на другой ПК.</p>' +
      '<div style="display:flex;flex-wrap:wrap;gap:10px;">' +
      '<button class="btn btn-primary" id="btn-export-html">Сохранить обновлённый файл (.html)</button>' +
      '<button class="btn" id="btn-export-json">Экспорт базы (.json)</button>' +
      '<label class="btn" style="display:inline-block;">Импорт базы (.json)<input type="file" id="input-import-json" accept=".json" style="display:none;" /></label>' +
      '</div></div>';
  }

  function openModal(item) {
    state.editingId = item ? item.id : null;
    var catOpts = state.db.categories.map(function (c) {
      return '<option value="' + esc(c.id) + '" ' + ((item && item.categoryId === c.id) ? 'selected' : '') + '>' + esc(c.name) + ' (' + esc(c.unit) + ')</option>';
    }).join('');
    var statusOpts = Object.keys(STATUS_LABELS).map(function (k) {
      return '<option value="' + k + '" ' + ((item && item.status === k) || (!item && k === 'planned') ? 'selected' : '') + '>' + STATUS_LABELS[k] + '</option>';
    }).join('');
    var modal = document.getElementById('kh-modal');
      var curCover = item ? safeCover(item.coverUrl) : '';
      modal.innerHTML = '<div class="modal" id="kh-modal-card"><div class="modal-handle"></div><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">' +
      '<strong style="font-size:16px;">' + (item ? 'Редактировать запись' : 'Новая запись') + '</strong>' +
      '<button class="btn btn-sm" id="m-close">Закрыть</button></div>' +
      '<form id="m-form"><div class="field"><label>Название</label><input class="input" name="title" required value="' + esc(item ? item.title : '') + '" /></div>' +
      '<div class="form-grid">' +
      '<div class="field"><label>Категория</label><select class="select" name="categoryId">' + catOpts + '</select></div>' +
      '<div class="field"><label>Статус</label><select class="select" name="status">' + statusOpts + '</select></div>' +
      '<div class="field"><label>Пройдено</label><input class="input mono" type="number" min="0" name="progress" value="' + (item ? item.progress : 0) + '" /></div>' +
      '<div class="field"><label>Всего</label><input class="input mono" type="number" min="0" name="total" value="' + (item ? item.total : 0) + '" /></div>' +
      '<div class="field"><label>Ср. длительность единицы / фильма (мин)</label><input class="input mono" type="number" min="1" name="avgEpisodeMinutes" value="' + (item && (item.avgEpisodeMinutes || item.durationMinutes) ? (item.avgEpisodeMinutes || item.durationMinutes) : '') + '" /></div>' +
      '<div class="field"><label>Сезон</label><input class="input mono" type="number" min="1" name="season" value="' + (item && item.season ? item.season : 1) + '" /></div>' +
      '<div class="field"><label>Приоритет</label><select class="select" name="priority">' +
      '<option value="high" ' + (item && item.priority === 'high' ? 'selected' : '') + '>Высокий</option>' +
      '<option value="normal" ' + (!item || item.priority === 'normal' ? 'selected' : '') + '>Обычный</option>' +
      '<option value="low" ' + (item && item.priority === 'low' ? 'selected' : '') + '>Фоновый</option></select></div>' +
      '<div class="field"><label>Плановая дата</label><input class="input mono" type="date" name="plannedDate" value="' + esc(item && item.plannedDate ? item.plannedDate : '') + '" /></div>' +
      '<div class="field"><label>Год выпуска</label><input class="input mono" name="year" value="' + esc(item && item.year ? item.year : '') + '" /></div>' +
      '<div class="field"><label>Оценка (1–10)</label><input class="input mono" type="number" min="1" max="10" name="rating" value="' + (item && item.rating ? item.rating : '') + '" /></div>' +
      '</div>' +
      '<div class="cover-editor">' +
      '<div id="m-cover-prev">' + renderCover(curCover, item ? item.title : '?', 'sm') + '</div>' +
      '<div class="cover-body field">' +
      '<label>Обложка (ссылка или файл с устройства)</label>' +
      '<input class="input" id="m-cover-url" name="coverUrl" placeholder="https://..." value="' + esc(curCover.indexOf('data:') === 0 ? '' : curCover) + '" />' +
      '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;">' +
      '<label class="btn btn-sm" style="display:inline-flex;align-items:center;">Загрузить файл<input type="file" id="m-cover-file" accept="image/*" style="display:none;" /></label>' +
      '<button type="button" class="btn btn-sm btn-danger" id="m-cover-clear">Убрать</button>' +
      '</div>' +
      '<input type="hidden" id="m-cover-data" value="' + esc(curCover) + '" />' +
      '</div></div>' +
      '<div class="field" style="margin-top:12px;"><label>Заметки</label><textarea class="textarea" rows="3" name="notes">' + esc(item && item.notes ? item.notes : '') + '</textarea></div>' +
      '<div style="display:flex;justify-content:flex-end;gap:8px;margin-top:16px;">' +
      '<button type="button" class="btn" style="flex:1;" id="m-cancel">Отмена</button>' +
      '<button type="submit" class="btn btn-primary" style="flex:1;">Сохранить</button></div></form></div>';
    modal.classList.add('open');
    modal.onclick = function (ev) { if (ev.target === modal) closeModal(); };
    document.getElementById('m-close').onclick = closeModal;
    document.getElementById('m-cancel').onclick = closeModal;
    var covUrlEl = document.getElementById('m-cover-url');
    var covDataEl = document.getElementById('m-cover-data');
    var covPrevEl = document.getElementById('m-cover-prev');
    var covClearBtn = document.getElementById('m-cover-clear');
    var covFileEl = document.getElementById('m-cover-file');
    function updateModalCoverPrev(val) {
      var safe = safeCover(val);
      if (covDataEl) covDataEl.value = safe;
      if (covPrevEl) covPrevEl.innerHTML = renderCover(safe, item ? item.title : '?', 'sm');
      bindCoverFallbacks();
    }
    if (covUrlEl) covUrlEl.oninput = function (ev) { updateModalCoverPrev(ev.target.value); };
    if (covClearBtn) covClearBtn.onclick = function () {
      if (covUrlEl) covUrlEl.value = '';
      updateModalCoverPrev('');
    };
    if (covFileEl) covFileEl.onchange = function (ev) {
      var file = ev.target.files[0];
      if (!file || !file.type || file.type.indexOf('image/') !== 0) return;
      var reader = new FileReader();
      reader.onload = function () {
        var img = new Image();
        img.onload = function () {
          var maxW = 280;
          var r = img.width > 0 ? Math.min(1, maxW / img.width) : 1;
          var cv = document.createElement('canvas');
          cv.width = Math.max(1, Math.round(img.width * r));
          cv.height = Math.max(1, Math.round(img.height * r));
          var ctx = cv.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, cv.width, cv.height);
            var out = cv.toDataURL('image/jpeg', 0.8);
            if (covUrlEl) covUrlEl.value = '';
            updateModalCoverPrev(out);
          }
        };
        img.src = String(reader.result);
      };
      reader.readAsDataURL(file);
    };
    document.getElementById('m-form').onsubmit = function (e) {
      e.preventDefault();
      var fd = new FormData(e.target);
      var catId = String(fd.get('categoryId'));
      var cat = getCat(catId);
      var st = fd.get('status');
      var prog = Math.max(0, Number(fd.get('progress')) || 0);
      var tot = Math.max(0, Number(fd.get('total')) || 0);
      var avgMin = Number(fd.get('avgEpisodeMinutes')) > 0 ? Math.round(Number(fd.get('avgEpisodeMinutes'))) : undefined;
      if (st === 'completed' && tot > 0 && prog < tot) prog = tot;
      var now = new Date().toISOString();
      var finalCover = safeCover(covDataEl ? covDataEl.value : fd.get('coverUrl'));
      var payload = {
        id: state.editingId || ('item-' + Date.now().toString(36)),
        title: String(fd.get('title') || '').trim(),
        categoryId: catId,
        status: st,
        priority: String(fd.get('priority')),
        progress: prog,
        total: tot,
        avgEpisodeMinutes: catId === 'movies' ? undefined : avgMin,
        durationMinutes: catId === 'movies' ? (avgMin || tot || 120) : (tot && avgMin ? tot * avgMin : undefined),
        season: cat.hasSeasons ? Math.max(1, Number(fd.get('season')) || 1) : undefined,
        year: String(fd.get('year') || '').trim() || undefined,
        plannedDate: String(fd.get('plannedDate') || '') || undefined,
        rating: fd.get('rating') ? Math.min(10, Math.max(1, Number(fd.get('rating')))) : undefined,
        notes: String(fd.get('notes') || '').trim() || undefined,
        coverUrl: finalCover || undefined,
        tags: [],
        queueOrder: state.db.items.length + 1,
        completedAt: st === 'completed' ? todayISO() : undefined,
        createdAt: now,
        updatedAt: now
      };
      if (state.editingId) {
        state.db.items = state.db.items.map(function (it) {
          if (it.id !== state.editingId) return it;
          payload.tags = it.tags || [];
          payload.createdAt = it.createdAt || now;
          return payload;
        });
      } else {
        state.db.items.unshift(payload);
      }
      persist();
      closeModal();
      render();
    };
  }

  function closeModal() {
    document.getElementById('kh-modal').classList.remove('open');
  }

  function render() {
    var titles = {
      active: 'Сейчас в работе',
      planner: 'Очередь и план по времени',
      library: 'Вся библиотека',
      completed: 'Завершённые',
      portable: 'Флешка и бэкап'
    };
    var bodyHtml = '';
    if (state.errorMsg) bodyHtml += '<div class="alert-err">' + esc(state.errorMsg) + '</div>';
    if (state.view === 'active') bodyHtml += renderActiveView();
    else if (state.view === 'planner') bodyHtml += renderPlannerView();
    else if (state.view === 'library') bodyHtml += renderLibraryView(false);
    else if (state.view === 'completed') bodyHtml += renderLibraryView(true);
    else bodyHtml += renderPortableView();

    document.getElementById('app').innerHTML =
      '<div class="layout">' + renderNav() +
      '<div class="main"><header class="topbar"><h1>' + titles[state.view] + '</h1>' +
      '<div style="display:flex;gap:8px;align-items:center;">' +
      '<button class="btn mobile-only" id="btn-theme-mob">' + (state.db.theme === 'dark' ? 'Светлая' : 'Тёмная') + '</button>' +
      '<button class="btn btn-primary" id="btn-add-new">+ Добавить</button></div></header>' +
      '<main class="content">' + bodyHtml + '</main></div></div>' +
      renderMobileNav() +
      '<div id="kh-modal" class="modal-backdrop"></div>';

    bindEvents();
  }

  function bindCoverFallbacks() {
    document.querySelectorAll('img[data-cover-img]').forEach(function (img) {
      img.onerror = function () {
        var box = img.parentNode;
        if (box) {
          box.textContent = img.getAttribute('data-initials') || '?';
          box.setAttribute('aria-hidden', 'true');
        }
      };
    });
  }

  function bindEvents() {
    bindCoverFallbacks();
    document.querySelectorAll('[data-nav]').forEach(function (btn) {
      btn.onclick = function () { state.errorMsg = ''; state.view = btn.getAttribute('data-nav'); render(); };
    });
    var addBtn = document.getElementById('btn-add-new');
    if (addBtn) addBtn.onclick = function () { openModal(null); };
    var toggleTheme = function () {
      state.db.theme = state.db.theme === 'dark' ? 'light' : 'dark';
      applyTheme(); persist(); render();
    };
    var themeBtn = document.getElementById('btn-theme');
    if (themeBtn) themeBtn.onclick = toggleTheme;
    var themeMobBtn = document.getElementById('btn-theme-mob');
    if (themeMobBtn) themeMobBtn.onclick = toggleTheme;
    var saveHtmlBtn = document.getElementById('btn-save-html');
    if (saveHtmlBtn) saveHtmlBtn.onclick = exportSelfHtml;
    var expHtmlBtn = document.getElementById('btn-export-html');
    if (expHtmlBtn) expHtmlBtn.onclick = exportSelfHtml;
    var expJsonBtn = document.getElementById('btn-export-json');
    if (expJsonBtn) expJsonBtn.onclick = exportJson;
    var impInput = document.getElementById('input-import-json');
    if (impInput) impInput.onchange = function (e) {
      var file = e.target.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var parsed = JSON.parse(String(reader.result));
          if (!Array.isArray(parsed.items)) throw new Error('В файле нет списка записей.');
          state.db.items = parsed.items;
          if (Array.isArray(parsed.categories) && parsed.categories.length) state.db.categories = parsed.categories;
          state.errorMsg = '';
          persist();
          render();
        } catch (err) {
          state.errorMsg = 'Ошибка импорта JSON: файл повреждён или имеет неверный формат.';
          render();
        }
      };
      reader.readAsText(file);
    };

    var pickBtn = document.getElementById('btn-pick-random');
    if (pickBtn) pickBtn.onclick = function () {
      var pool = state.db.items.filter(function (i) { return i.status === 'planned' || i.status === 'on_hold' || i.status === 'in_progress'; });
      if (pool.length) state.pickedId = pool[Math.floor(Math.random() * pool.length)].id;
      render();
    };

    function runPortableMoodSearch(queryText, excludePrev) {
      var q = String(queryText || '').trim();
      state.moodQuery = q;
      state.moodError = '';
      if (q.length < 3) {
        state.moodError = 'Опишите желаемый фильм, сериал или книгу хотя бы в паре слов.';
        render();
        return;
      }
      var exclude = state.db.items.map(function (it) { return it.title; });
      if (excludePrev && state.moodResults.length) {
        state.moodResults.forEach(function (r) { exclude.push(r.title); });
      }
      var endpoint = seed.serverOrigin
        ? String(seed.serverOrigin).replace(new RegExp('/+$'), '') + '/api/media/recommend'
        : (/^https?:$/.test(window.location.protocol) ? '/api/media/recommend' : '');

      if (endpoint && typeof fetch === 'function') {
        state.moodLoading = true;
        render();
        fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ query: q, excludeTitles: exclude.slice(0, 40) })
        }).then(function (r) {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return r.json();
        }).then(function (data) {
          state.moodLoading = false;
          if (data && Array.isArray(data.items) && data.items.length > 0) {
            state.moodSummary = data.summary || 'Подборка по вашему описанию:';
            state.moodResults = data.items;
          } else {
            var fbEmpty = localRecommend(q, excludePrev ? exclude : []);
            state.moodSummary = fbEmpty.summary;
            state.moodResults = fbEmpty.items;
          }
          render();
        }).catch(function () {
          state.moodLoading = false;
          var fb = localRecommend(q, excludePrev ? exclude : []);
          state.moodSummary = fb.summary;
          state.moodResults = fb.items;
          if (!fb.items.length) state.moodError = fb.summary;
          render();
        });
      } else {
        var off = localRecommend(q, excludePrev ? exclude : []);
        state.moodSummary = off.summary;
        state.moodResults = off.items;
        if (!off.items.length) state.moodError = off.summary;
        render();
      }
    }

    var moodInput = document.getElementById('mood-query-input');
    if (moodInput) moodInput.oninput = function (e) { state.moodQuery = e.target.value; };
    var moodForm = document.getElementById('mood-form');
    if (moodForm) moodForm.onsubmit = function (e) {
      e.preventDefault();
      var val = moodInput ? moodInput.value : state.moodQuery;
      runPortableMoodSearch(val, false);
    };
    document.querySelectorAll('[data-mood-ex]').forEach(function (b) {
      b.onclick = function () { runPortableMoodSearch(b.getAttribute('data-mood-ex'), false); };
    });
    var moodMore = document.getElementById('btn-mood-more');
    if (moodMore) moodMore.onclick = function () { runPortableMoodSearch(state.moodQuery, true); };
    var moodHide = document.getElementById('btn-mood-hide');
    if (moodHide) moodHide.onclick = function () {
      state.moodResults = [];
      state.moodSummary = '';
      state.moodError = '';
      render();
    };
    document.querySelectorAll('[data-rec-add]').forEach(function (b) {
      b.onclick = function () {
        var idx = Number(b.getAttribute('data-rec-add'));
        var targetStatus = b.getAttribute('data-rec-status') || 'planned';
        var rec = state.moodResults[idx];
        if (!rec) return;
        var now = new Date().toISOString();
        var cat = getCat(rec.categoryId);
        var isMovie = rec.categoryId === 'movies';
        var isBook = rec.categoryId === 'books';
        var dur = rec.durationMinutes && rec.durationMinutes > 0 ? rec.durationMinutes : 110;
        var eps = rec.episodesCount && rec.episodesCount > 0 ? rec.episodesCount : (isMovie ? dur : (isBook ? 300 : 10));
        var avgEp = isMovie ? undefined : (rec.avgEpisodeMinutes || (rec.categoryId === 'anime' ? 24 : (isBook ? 2 : 45)));
        state.db.items.unshift({
          id: 'item-' + Date.now().toString(36) + '-' + idx,
          title: rec.title,
          categoryId: cat.id === 'other' && rec.categoryId !== 'other' ? state.db.categories[0].id : rec.categoryId,
          status: targetStatus,
          priority: 'normal',
          progress: 0,
          total: isMovie ? dur : eps,
          season: !isMovie && !isBook ? 1 : undefined,
          avgEpisodeMinutes: avgEp,
          durationMinutes: isMovie ? dur : (eps * (avgEp || 45)),
          creator: rec.creator || undefined,
          year: rec.year || undefined,
          tags: Array.isArray(rec.tags) ? rec.tags.slice(0, 4) : [],
          coverUrl: safeCover(rec.coverUrl) || undefined,
          notes: rec.whyFits + (rec.originalTitle && rec.originalTitle.toLowerCase() !== rec.title.toLowerCase() ? ' · Оригинал: ' + rec.originalTitle : ''),
          queueOrder: state.db.items.length + 1,
          createdAt: now,
          updatedAt: now
        });
        persist();
        render();
      };
    });

    document.querySelectorAll('[data-free]').forEach(function (b) {
      b.onclick = function () { state.freeMinutes = Number(b.getAttribute('data-free')) || 120; render(); };
    });
    var freeInput = document.getElementById('free-min-input');
    if (freeInput) freeInput.onchange = function (e) { state.freeMinutes = Math.max(5, Number(e.target.value) || 60); render(); };

    var searchEl = document.getElementById('lib-search');
    if (searchEl) searchEl.oninput = function (e) {
      state.search = e.target.value;
      var pos = e.target.selectionStart;
      render();
      var next = document.getElementById('lib-search');
      if (next) { next.focus(); next.setSelectionRange(pos, pos); }
    };
    var stSel = document.getElementById('lib-status');
    if (stSel) stSel.onchange = function (e) { state.statusFilter = e.target.value; render(); };
    var sortSel = document.getElementById('lib-sort');
    if (sortSel) sortSel.onchange = function (e) { state.sortBy = e.target.value; render(); };

    document.querySelectorAll('[data-cat]').forEach(function (b) {
      b.onclick = function () { state.categoryFilter = b.getAttribute('data-cat'); render(); };
    });
    document.querySelectorAll('[data-edit]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-edit');
        var found = state.db.items.find(function (i) { return i.id === id; });
        if (found) openModal(found);
      };
    });
    document.querySelectorAll('[data-del]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-del');
        state.db.items = state.db.items.filter(function (i) { return i.id !== id; });
        persist(); render();
      };
    });
    document.querySelectorAll('[data-inc]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-inc');
        var step = Number(b.getAttribute('data-step')) || 1;
        state.db.items = state.db.items.map(function (i) {
          if (i.id !== id) return i;
          var nextProg = i.progress + step;
          var done = i.total > 0 && nextProg >= i.total;
          return Object.assign({}, i, {
            progress: i.total > 0 ? Math.min(i.total, nextProg) : nextProg,
            status: done ? 'completed' : i.status,
            completedAt: done ? todayISO() : i.completedAt,
            updatedAt: new Date().toISOString()
          });
        });
        persist(); render();
      };
    });
    document.querySelectorAll('[data-done]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-done');
        state.db.items = state.db.items.map(function (i) {
          if (i.id !== id) return i;
          return Object.assign({}, i, {
            status: 'completed',
            progress: i.total > 0 ? i.total : i.progress,
            completedAt: todayISO(),
            updatedAt: new Date().toISOString()
          });
        });
        persist(); render();
      };
    });
    document.querySelectorAll('[data-start]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-start');
        state.db.items = state.db.items.map(function (i) {
          if (i.id !== id) return i;
          return Object.assign({}, i, { status: 'in_progress', updatedAt: new Date().toISOString() });
        });
        persist(); render();
      };
    });
    document.querySelectorAll('[data-date]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-date');
        var val = b.getAttribute('data-val');
        state.db.items = state.db.items.map(function (i) {
          if (i.id !== id) return i;
          return Object.assign({}, i, { plannedDate: val, updatedAt: new Date().toISOString() });
        });
        persist(); render();
      };
    });
  }

  initDb();
  render();
})();
`;

  return `<!doctype html>
<html lang="ru"${theme === 'dark' ? ' class="dark"' : ''}>
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <title>Хроника — Портативный планировщик</title>
  <style id="khronika-app-style">${cssContent}</style>
</head>
<body>
  <div id="app"></div>
  <script id="khronika-seed" type="application/json">${safeSeed}</script>
  <script id="khronika-app-script">${scriptContent}</script>
</body>
</html>`;
}
