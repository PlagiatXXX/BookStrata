import { BookMarked, BookOpen, Layers, Heart, Sparkles, MessageSquare, BarChart3, Dna } from "lucide-react";

/* ---------- Scenario card ---------- */
export interface ScenarioItem {
  icon: React.ComponentType<{ size?: number }>;
  title: string;
  points: string[];
  gradient: string;
  featured?: boolean;
}

export const scenarios: ScenarioItem[] = [
  {
    icon: BookOpen,
    title: "Ведите свою библиотеку",
    points: [
      "Ставьте книги на полку одной кнопкой — со страницы книги и из редактора",
      "Статусы «Хочу прочитать», «Читаю», «Прочитано» и «Анхол» — с причиной",
      "Страницы, даты и оценки: полка покажет, сколько осталось до финала",
    ],
    gradient: "from-emerald-500 to-teal-600",
  },
  {
    icon: Layers,
    title: "Создавайте личные рейтинги",
    points: [
      "Распределяйте книги по уровням S, A, B, C, D перетаскиванием",
      "Кастомизируйте темы, обложки и блоки",
      "Скачивайте тир-лист картинкой и делитесь подборками с друзьями",
    ],
    gradient: "from-violet-600 to-purple-600",
    featured: true,
  },
  {
    icon: Heart,
    title: "Находите единомышленников",
    points: [
      "Сравнивайте свои рейтинги и полки с другими читателями",
      "Проверяйте совпадение вкусов с друзьями",
      "Обсуждайте книги в комментариях",
    ],
    gradient: "from-rose-500 to-pink-600",
  },
  {
    icon: Sparkles,
    title: "Открывайте новые книги",
    points: [
      "ИИ-подборки под ваш вкус и настроение",
      "Редакционные коллекции: от детективов до нон-фикшна",
      "Попадайте в книги, которые точно зайдут",
    ],
    gradient: "from-sky-500 to-indigo-600",
  },
  {
    icon: Dna,
    title: "Узнайте свой Книжный ДНК",
    points: [
      "Пройдите 6 вопросов с дилеммами и откройте свой читательский архетип",
      "Получите винтажный билет с личным кодом и шестью осями вкуса",
      "Сравните совпадение вкусов с друзьями в дуэли",
    ],
    gradient: "from-amber-500 to-orange-600",
  },
];

/* ---------- Pricing ---------- */
export const allFeatures = [
  "Безлимитные тир-листы",
  "Безлимит книг в тир-листе",
  "Все темы оформления",
  "Кастомные обложки",
  "Экспорт PNG",
  "Букстраж (AI-рекомендации)",
  "Добавление книг через Google Books и LiveLib",
  "AI-генерация аватарок",
  "Книжный ДНК и дуэли вкусов",
  "Коллекции и знаменитости",
  "Страницы книг и авторов",
  "Достижения и бейджи",
  "Приватные тир-листы",
  "И многое другое",
];

export interface Plan {
  name: string;
  price?: string;
  period?: string;
  desc?: string;
  features: string[];
  cta: string;
  donate: boolean;
}

export const plans: Plan[] = [
  {
    name: "Всё бесплатно",
    features: allFeatures,
    cta: "Начать бесплатно",
    donate: false,
  },
  {
    name: "Угощение",
    price: "Любая",
    period: "сумма",
    desc: "Угостите автора кофе",
    features: [
      "+100 к карме",
      "Бейдж мецената",
      "Имя в списке спонсоров",
      "Ранний доступ к фичам",
    ],
    cta: "Угостить",
    donate: true,
  },
];

/* ---------- Hero rotating phrases ---------- */
export const heroPhrases = [
  "Создавай.",
  "Делись.",
  "Сравнивай.",
];

/* ---------- Target audience ---------- */
export interface AudienceItem {
  icon: React.ComponentType<{ size?: number }>;
  title: string;
  desc: string;
}

export const audienceItems: AudienceItem[] = [
  {
    icon: BookOpen,
    title: "Читаете от 5 книг в год",
    desc: "Чтобы не забывать прочитанное, вести список «что дальше» и находить новые книги по своим интересам.",
  },
  {
    icon: Heart,
    title: "Любите делиться и сравнивать",
    desc: "Чтобы показывать друзьям свой топ книг, участвовать в обсуждениях и находить людей со схожим вкусом.",
  },
  {
    icon: Sparkles,
    title: "Устали от случайных рекомендаций",
    desc: "Чтобы получать подборки книг, которые действительно подходят под ваш вкус, а не общие списки бестселлеров.",
  },
];

/* ---------- Screenshots data ---------- */
export interface ScreenshotItem {
  title: string;
  description: string;
  gradient: string;
  icon: React.ReactNode;
  src?: string;
  videoSrc?: string;
  badgeText?: string;
  to?: string;
  /** Клик ведёт на страницу (to), а не открывает картинку в лайтбоксе */
  navigateOnOpen?: boolean;
}

export const screenshots: ScreenshotItem[] = [
  {
    title: "Главная",
    description: "Лента тир-листов и подборок",
    gradient: "bg-linear-to-br from-violet-900/80 to-purple-900/80",
    icon: <BookOpen size={28} />,
    src: "/screenshots/dashboard.webp?v=20261207",
  },
  {
    title: "Редактор",
    description: "Drag-and-drop тир-листа",
    gradient: "bg-linear-to-br from-slate-800 to-slate-900/90",
    icon: <Layers size={28} />,
    videoSrc: "/screenshots/editor-compressed.mp4?v=20261207",
  },
  {
    title: "Моя полка",
    description: "Книжный шкаф: статусы, прогресс и история чтения",
    gradient: "bg-linear-to-br from-amber-900/80 to-rose-900/80",
    icon: <BookMarked size={28} />,
    videoSrc: "/screenshots/shelf-mobile-compressed.mp4",
  },
  {
    title: "Моя полка на компьютере",
    description: "Шкаф, карточки книг и история чтения",
    gradient: "bg-linear-to-br from-amber-900/80 to-rose-900/80",
    icon: <BookMarked size={28} />,
    videoSrc: "/screenshots/shelf-desktop-compressed.mp4",
  },
  {
    title: "Профиль",
    description: "Статистика и достижения",
    gradient: "bg-linear-to-br from-amber-900/80 to-orange-900/80",
    icon: <BarChart3 size={28} />,
    src: "/screenshots/profile.webp?v=20261207",
  },
  {
    title: "Личная библиотека",
    description: "Поиск и подборки",
    gradient: "bg-linear-to-br from-emerald-900/80 to-teal-900/80",
    icon: <MessageSquare size={28} />,
    src: "/screenshots/library.webp?v=20261207",
  },
  {
    title: "ИИ-рекомендации",
    description: "Умный подбор книг",
    gradient: "bg-linear-to-br from-sky-900/80 to-indigo-900/80",
    icon: <Sparkles size={28} />,
    src: "/screenshots/AI.webp",
  },
  {
    title: "Книжный ДНК",
    description: "Читательский архетип и билет",
    gradient: "bg-linear-to-br from-amber-900/80 to-orange-900/80",
    icon: <Dna size={28} />,
    src: "/screenshots/dna.webp?v=20261207",
    to: "/reading-dna",
    navigateOnOpen: true,
  },
];
