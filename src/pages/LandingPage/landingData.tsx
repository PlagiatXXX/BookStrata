import { BookMarked, BookOpen, Layers, Sparkles, MessageSquare, BarChart3, Dna } from "lucide-react";

/* ---------- Screenshots data ---------- */
export interface ScreenshotItem {
  title: string;
  description: string;
  icon: React.ReactNode;
  src?: string;
  videoSrc?: string;
  to?: string;
  /** Клик ведёт на страницу (to), а не открывает картинку в лайтбоксе */
  navigateOnOpen?: boolean;
}

export const screenshots: ScreenshotItem[] = [
  {
    title: "Главная",
    description: "Лента тир-листов и подборок",
    icon: <BookOpen size={28} />,
    src: "/screenshots/dashboard.webp?v=20261207",
    to: "/templates?section=public",
    navigateOnOpen: true,
  },
  {
    title: "Редактор",
    description: "Drag-and-drop тир-листа",
    icon: <Layers size={28} />,
    videoSrc: "/screenshots/editor-compressed.mp4?v=20261207",
    to: "/tier-lists/new",
    navigateOnOpen: true,
  },
  {
    title: "Моя полка",
    description: "Книжный шкаф: статусы, прогресс и история чтения",
    icon: <BookMarked size={28} />,
    videoSrc: "/screenshots/shelf-mobile-compressed.mp4",
    to: "/shelf",
    navigateOnOpen: true,
  },
  {
    title: "Моя полка на компьютере",
    description: "Шкаф, карточки книг и история чтения",
    icon: <BookMarked size={28} />,
    videoSrc: "/screenshots/shelf-desktop-compressed.mp4",
    to: "/shelf",
    navigateOnOpen: true,
  },
  {
    title: "Профиль",
    description: "Статистика и достижения",
    icon: <BarChart3 size={28} />,
    src: "/screenshots/profile.webp?v=20261207",
    to: "/profile",
    navigateOnOpen: true,
  },
  {
    title: "Личная библиотека",
    description: "Поиск и подборки",
    icon: <MessageSquare size={28} />,
    src: "/screenshots/library.webp?v=20261207",
    to: "/search",
    navigateOnOpen: true,
  },
  {
    title: "ИИ-рекомендации",
    description: "Умный подбор книг",
    icon: <Sparkles size={28} />,
    src: "/screenshots/AI.webp",
    to: "/what-to-read",
    navigateOnOpen: true,
  },
  {
    title: "Книжный ДНК",
    description: "Читательский архетип и билет",
    icon: <Dna size={28} />,
    src: "/screenshots/dna.webp?v=20261207",
    to: "/reading-dna",
    navigateOnOpen: true,
  },
];
