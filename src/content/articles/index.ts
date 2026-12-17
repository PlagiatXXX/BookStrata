export interface ArticleMeta {
  slug: string
  title: string
  description: string
  date: string
  readingTime: string
  /** Имя автора статьи (показывается в byline и уходит в Article JSON-LD) */
  author: string
  /** Ссылка на страницу/блок автора (для byline и Person JSON-LD) */
  authorUrl?: string
  /** Роль/специализация автора для byline, если есть */
  authorRole?: string
  /** Дата последнего содержательного обновления (YYYY-MM-DD), если была */
  updated?: string
  image?: string
}

export const articlesMeta: ArticleMeta[] = [
  {
    slug: "why-not-goodreads",
    title: "Почему мы не стали копировать Goodreads",
    description: "Пятибалльная шкала не говорит о вкусе. Тир-листы — говорят. Разбираем, чем BookStrata отличается от крупнейшего книжного каталога.",
    date: "2026-07-17",
    readingTime: "4 мин",
    author: "Фёдор",
    authorUrl: "/about#author",
    authorRole: "создатель BookStrata",
  },
  {
    slug: "ssr-without-nextjs",
    title: "Как мы сделали SSR для React SPA без Next.js",
    description: "Prerender через headless Chrome, nginx-прокси для ботов и никакой миграции на Next.js. Практический опыт индексации SPA-сайта в поисковых системах.",
    date: "2026-07-17",
    readingTime: "5 мин",
    author: "Фёдор",
    authorUrl: "/about#author",
    authorRole: "создатель BookStrata",
  },
  {
    slug: "kakoy-ya-chitatel",
    title: "Какой я читатель: тест на читательский ДНК",
    description: "Узнайте, какой вы читатель. Пройдите тест «Какой я читатель», расшифруйте книжный ДНК по 6 осям, получите читательский билет и сравните вкусы с друзьями.",
    date: "2026-11-23",
    readingTime: "6 мин",
    author: "Фёдор",
    authorUrl: "/about#author",
    authorRole: "создатель BookStrata",
    image: "/og-reading-dna.webp",
  },
  {
    slug: "matematika-chitatelskogo-dnk",
    title: "Математика читательского ДНК: как считается совместимость",
    description: "Разбор алгоритма Книжного ДНК: 6 осей, 16 архетипов, совместимость двух читателей, Жаккар, sigmoid-калибровка. Формулы и константы из открытого кода.",
    date: "2026-11-23",
    readingTime: "8 мин",
    author: "Фёдор",
    authorUrl: "/about#author",
    authorRole: "создатель BookStrata",
    image: "/og-reading-dna.webp",
  },
  {
    slug: "kak-sozdat-idealnyy-tir-list",
    title: "Как создать идеальный тир-лист",
    description: "Руководство для начинающих: критерии оценки, выбор категории, шаблоны и эксперименты с уровнями — как собрать тир-лист, который говорит о вашем вкусе.",
    date: "2026-06-09",
    readingTime: "1 мин",
    author: "Фёдор",
    authorUrl: "/about#author",
    authorRole: "создатель BookStrata",
  },
]
