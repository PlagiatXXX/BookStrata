// src/data/mockData.ts
// Mock-данные для шаблонов и коллекций
import {
  BookOpen,
  Book as BookIcon,
  Heart,
  History,
  Landmark,
  Rocket,
  SearchCheck,
  TrendingUp,
} from "lucide-react";
import type { CollectionItem } from "@/types/collection";
import { CATEGORIES as BASE_CATEGORIES } from "./categories";


export type { TemplateItem } from "./templates";
export { TEMPLATES } from "./templates";

/** Палитра акцентных цветов для карточек коллекций */export const COLLECTION_ACCENTS = [
  '#f97316', // оранжевый (текущий accent-main)
  '#ef4444', // красный
  '#ec4899', // розовый
  '#a855f7', // фиолетовый
  '#6366f1', // индиго
  '#3b82f6', // синий
  '#06b6d4', // циан
  '#14b8a6', // бирюзовый
  '#22c55e', // зелёный
  '#eab308', // жёлтый
] as const;

const CATEGORY_ICONS: Record<string, typeof TrendingUp> = {
  fantasy: BookOpen,
  "sci-fi": Rocket,
  classics: Landmark,
  "non-fiction": History,
  fiction: BookIcon,
  "young-adult": BookIcon,
  historical: Landmark,
  horror: BookOpen,
  cyberpunk: Rocket,
  romance: Heart,
  "slavic-fantasy": BookOpen,
  adventure: BookIcon,
  thriller: SearchCheck,
  dystopia: Rocket,
  japanese: BookIcon,
  "russian-classics": Landmark,
  "foreign-prose": BookIcon,
  military: BookIcon,
  myths: Landmark,
};

export const CATEGORIES = BASE_CATEGORIES.map((cat) => ({
  ...cat,
  icon: cat.id === "all" ? TrendingUp : (CATEGORY_ICONS[cat.id] || BookOpen),
}));


export const COLLECTIONS: CollectionItem[] = [
  {
    id: 1,
    slug: "nobel-laureates",
    title: "Лауреаты Нобелевской премии",
    type: "literary",
    content: `<h2>Нобелевская премия по литературе</h2>
<p>Нобелевская премия по литературе — одна из самых престижных наград в мире, вручающаяся ежегодно с <strong>1901 года</strong> за выдающиеся достижения в области литературы.</p>

<h3>Русские лауреаты</h3>
<ul>
  <li><strong>Иван Бунин (1933)</strong> — первый русский писатель, получивший Нобелевскую премию «за строгое мастерство, с которым он развивает традиции русской классической прозы».</li>
  <li><strong>Борис Пастернак (1958)</strong> — награждён «за значительные достижения в современной лирической поэзии, а также за продолжение традиций великого русского эпического романа» (роман «Доктор Живаго»). От премии отказался под давлением властей.</li>
  <li><strong>Михаил Шолохов (1965)</strong> — получил премию «за художественную силу и цельность эпоса о донском казачестве в переломное для России время» (роман «Тихий Дон»).</li>
  <li><strong>Александр Солженицын (1970)</strong> — награждён «за нравственную силу, с которой он следовал непреложным традициям русской литературы» («Архипелаг ГУЛАГ», «В круге первом»).</li>
  <li><strong>Иосиф Бродский (1987)</strong> — получил премию «за всеобъемлющее творчество, пронизанное ясностью мысли и страстностью поэтического воображения».</li>
</ul>

<h3>Известные лауреаты разных лет</h3>
<ul>
  <li><strong>Эрнест Хемингуэй (1954)</strong> — «за мастерство в искусстве повествования».</li>
  <li><strong>Габриэль Гарсиа Маркес (1982)</strong> — «за романы и рассказы, в которых фантазия и реальность сочетаются в мире воображения».</li>
  <li><strong>Тони Моррисон (1993)</strong> — первая афроамериканская писательница, получившая премию.</li>
  <li><strong>Кадзуо Исигуро (2017)</strong> — «за романы огромной эмоциональной силы».</li>
</ul>`,
    excerpt:
      "Полная история русских и зарубежных лауреатов Нобелевской премии по литературе с 1901 года.",
    coverImageUrl: "/images/collections/literary/nobel-prize.webp",
    bookCovers: [
      "/images/books/bunin-medium.webp",
      "/images/books/pasternak-medium.webp",
      "/images/books/sholohov-medium.webp",
    ],
    tags: ["Нобелевская премия", "Классика", "Лауреаты"],
    isFeatured: false,

    isPublished: true,
    order: 1,
    createdAt: "2026-01-15T10:00:00Z",
    updatedAt: "2026-03-20T14:30:00Z",
  },
  {
    id: 2,
    slug: "favorites-bookstrata",
    title: "Фавориты BookStrata",
    type: "literary",
    content: `<h2>Выбор сообщества BookStrata</h2>
<p>Эта подборка создана на основе голосов и рекомендаций нашего сообщества. Здесь собраны книги, которые получили наибольшее количество положительных отзывов и высоких оценок.</p>

<h3>Как формируется рейтинг</h3>
<p>Каждую неделю пользователи BookStrata оценивают прочитанные книги, создают свои тир-листы и делятся рекомендациями. Книги с наивысшим средним рейтингом и наибольшим количеством оценок попадают в эту подборку.</p>

<h3>Топ-5 книг месяца</h3>
<ol>
  <li><strong>«Шантарам» Грегори Дэвид Робертс</strong> — приключенческий роман о беглом преступнике в Бомбее.</li>
  <li><strong>«Тень ветра» Карлос Руис Сафон</strong> — мистический триллер в послевоенной Барселоне.</li>
  <li><strong>«Ночной цирк» Эрин Моргенштерн</strong> — волшебная история о соперничестве двух иллюзионистов.</li>
  <li><strong>«Щегол» Донна Тартт</strong> — роман о взрослении и искусстве.</li>
  <li><strong>«Бегущий за ветром» Халед Хоссейни</strong> — трогательная история дружбы в Афганистане.</li>
</ol>`,
    excerpt:
      "Книги, которые получили highest оценки от сообщества BookStrata в этом месяце.",
    coverImageUrl: "/images/collections/literary/2026-hero.webp",
    bookCovers: [
      "/images/books/shantaram.webp",
      "/images/books/shadow-wind.webp",
      "/images/books/circus.webp",
    ],
    tags: ["Популярное", "Выбор читателей", "Топ"],
    isFeatured: false,

    isPublished: true,
    order: 2,
    createdAt: "2026-02-01T09:00:00Z",
    updatedAt: "2026-03-22T11:15:00Z",
  },
  {
    id: 3,
    slug: "historical-prose",
    title: "Историческая проза",
    type: "literary",
    content: `<h2>Лучшие произведения в жанре исторической прозы</h2>
<p>Историческая проза — это литературные произведения, в которых действие происходит в прошлом. Авторы тщательно воссоздают атмосферу эпохи, быт, нравы и исторические события.</p>

<h3>Классика жанра</h3>
<ul>
  <li><strong>«Война и мир» Лев Толстой</strong> — эпическое полотно о России в эпоху наполеоновских войн.</li>
  <li><strong>«Анна Каренина» Лев Толстой</strong> — история любви на фоне социальных перемен XIX века.</li>
  <li><strong>«Имя розы» Умберто Эко</strong> — философский детектив в средневековом монастыре.</li>
</ul>

<h3>Современная историческая проза</h3>
<ul>
  <li><strong>«Книжный вор» Маркус Зусак</strong> — история девочки в нацистской Германии, рассказанная Смертью.</li>
  <li><strong>«Всеобщая история бандитов» Леонардо Падура</strong> — криминальные истории из Гаваны.</li>
  <li><strong>«Переводчик с французского» Андрей Битов</strong> — размышления о культуре и истории России.</li>
</ul>

<h3>Почему стоит читать историческую прозу</h3>
<p>Исторические романы позволяют погрузиться в другую эпоху, понять мышление людей прошлого и увидеть параллели с современностью. Это не только развлечение, но и способ лучше понять историю через судьбы конкретных людей.</p>`,
    excerpt:
      "Погрузитесь в разные эпохи через лучшие произведения исторической прозы — от классики до современности.",
    coverImageUrl: "/images/collections/literary/prosa-hero.webp",
    bookCovers: [
      "/images/books/prosa-medium.webp",
      "/images/books/prosa1-medium.webp",
      "/images/books/prosa3-medium.webp",
    ],
    tags: ["Историческая проза", "Классика", "Современная литература"],
    isFeatured: false,

    isPublished: true,
    order: 3,
    createdAt: "2026-02-10T12:00:00Z",
    updatedAt: "2026-03-23T16:45:00Z",
  },
  // ===== Curated коллекции (тир-листы) =====
  {
    id: 4,
    slug: "top-fantasy",
    title: "Топ фэнтези",
    type: "curated",
    excerpt: "Лучшие книги в жанре фэнтези: от классики Толкина до современных бестселлеров.",
    coverImageUrl: "/images/collections/curated/top-fantasy/mistborn.jpeg",
    bookCovers: ["/images/collections/curated/top-fantasy/mistborn.jpeg", "/images/collections/curated/top-fantasy/astral-library.jpeg", "/images/collections/curated/top-fantasy/house-lasyr.jpeg"],
    tags: ["Фэнтези", "Эпическое фэнтези", "Магия", "Приключения"],
    isFeatured: false,

    isPublished: true,
    order: 10,
    createdAt: "2026-04-01T10:00:00Z",
    updatedAt: "2026-04-01T10:00:00Z",
    tiers: {
      s: { id: "s", title: "Шедевр", color: "#ef4444", bookIds: ["b1", "b2", "b3"] },
      a: { id: "a", title: "Отлично", color: "#f97316", bookIds: ["b4", "b5", "b6"] },
      b: { id: "b", title: "Хорошо", color: "#eab308", bookIds: ["b7", "b8", "b9"] },
      c: { id: "c", title: "Средне", color: "#84cc16", bookIds: ["b10", "b11"] },
    },
    tierOrder: ["s", "a", "b", "c"],
    books: {
      b1: { id: "b1", title: "Властелин Колец", author: "Дж. Р. Р. Толкин", coverImageUrl: "/images/collections/curated/top-fantasy/mistborn.jpeg", description: "Эпическое фэнтези о хоббите Фродо, несущем Кольцо Всевластия в Роковую гору." },
      b2: { id: "b2", title: "Гарри Поттер и философский камень", author: "Дж. К. Роулинг", coverImageUrl: "/images/collections/curated/top-fantasy/astral-library.jpeg", description: "Первая книга о мальчике-волшебнике и его приключениях в Хогвартсе." },
      b3: { id: "b3", title: "Игра престолов", author: "Джордж Р. Р. Мартин", coverImageUrl: "/images/collections/curated/top-fantasy/house-lasyr.jpeg", description: "Политические интриги и войны в вымышленном мире Вестероса." },
      b4: { id: "b4", title: "Хроники Нарнии", author: "К. С. Льюис", coverImageUrl: "/images/collections/curated/top-fantasy/onvisible-life.jpeg", description: "Дети попадают в волшебную страну через платяной шкаф." },
      b5: { id: "b5", title: "Имя ветра", author: "Патрик Ротфусс", coverImageUrl: "/images/collections/curated/top-fantasy/piranesi.jpeg", description: "История Квоута — мага, вора и музыканта." },
      b6: { id: "b6", title: "Ведьмак", author: "Анджей Сапковский", coverImageUrl: "/images/collections/curated/top-fantasy/circeya.jpeg", description: "Охотник на чудовищ в мире славянских легенд." },
      b7: { id: "b7", title: "Песнь Ахилла", author: "Мадлен Миллер", coverImageUrl: "/images/collections/curated/top-fantasy/song-achilles.jpg", description: "Переосмысление мифа об Ахилле и Патрокле." },
      b8: { id: "b8", title: "Сила немногих", author: "", coverImageUrl: "/images/collections/curated/top-fantasy/strength-few.jpeg", description: "" },
      b9: { id: "b9", title: "Катабасис", author: "", coverImageUrl: "/images/collections/curated/top-fantasy/katabasis.jpeg", description: "" },
      b10: { id: "b10", title: "Погребение", author: "", coverImageUrl: "/images/collections/curated/top-fantasy/bury.jpeg", description: "" },
      b11: { id: "b11", title: "COFE", author: "", coverImageUrl: "/images/collections/curated/top-fantasy/cofe.jpeg", description: "" },
    },
    unrankedBookIds: [],
  },
  {
    id: 5,
    slug: "top-detective",
    title: "Топ детективов и триллеров — рейтинг книг",
    type: "curated",
    excerpt: "Захватывающие детективы и триллеры, которые держат в напряжении до последней страницы.",
    coverImageUrl: "/images/collections/curated/top-detective/intruder.jpg",
    bookCovers: ["/images/collections/curated/top-detective/intruder.jpg", "/images/collections/curated/top-detective/alibi.jpeg", "/images/collections/curated/top-detective/his-her.jpeg"],
    tags: ["Детективы", "Триллеры", "Мистика", "Криминал", "Психология"],
    isFeatured: false,

    isPublished: true,
    order: 11,
    createdAt: "2026-04-02T10:00:00Z",
    updatedAt: "2026-04-02T10:00:00Z",
    tiers: {
      s: { id: "s", title: "Шедевр", color: "#ef4444", bookIds: ["d1", "d2", "d3"] },
      a: { id: "a", title: "Отлично", color: "#f97316", bookIds: ["d4", "d5", "d6"] },
      b: { id: "b", title: "Хорошо", color: "#eab308", bookIds: ["d7", "d8"] },
      c: { id: "c", title: "Средне", color: "#84cc16", bookIds: ["d9", "d10"] },
    },
    tierOrder: ["s", "a", "b", "c"],
    books: {
      d1: { id: "d1", title: "Вторженец", author: "", coverImageUrl: "/images/collections/curated/top-detective/intruder.jpg", description: "" },
      d2: { id: "d2", title: "Алиби", author: "", coverImageUrl: "/images/collections/curated/top-detective/alibi.jpeg", description: "" },
      d3: { id: "d3", title: "Его/Её", author: "", coverImageUrl: "/images/collections/curated/top-detective/his-her.jpeg", description: "" },
      d4: { id: "d4", title: "Тайна особняка", author: "", coverImageUrl: "/images/collections/curated/top-detective/secret-housemade.jpeg", description: "" },
      d5: { id: "d5", title: "Пациент", author: "", coverImageUrl: "/images/collections/curated/top-detective/pacient.jpeg", description: "" },
      d6: { id: "d6", title: "Не она", author: "", coverImageUrl: "/images/collections/curated/top-detective/not-her.jpeg", description: "" },
      d7: { id: "d7", title: "Бог лесов", author: "", coverImageUrl: "/images/collections/curated/top-detective/god-woods.jpg", description: "" },
      d8: { id: "d8", title: "Особняк", author: "", coverImageUrl: "/images/collections/curated/top-detective/hoysemade.jpeg", description: "" },
      d9: { id: "d9", title: "Дом №3", author: "", coverImageUrl: "/images/collections/curated/top-detective/housemade3.jpeg", description: "" },
      d10: { id: "d10", title: "Падшая", author: "", coverImageUrl: "/images/collections/curated/top-detective/woman-down.jpg", description: "" },
    },
    unrankedBookIds: [],
  },
  {
    id: 6,
    slug: "top-fantastic",
    title: "Топ книг фантастика — рейтинг",
    type: "curated",
    excerpt: "Классика и современность: лучшие научно-фантастические романы, расширяющие границы воображения.",
    coverImageUrl: "/images/collections/curated/top-fantastic/carl.jpeg",
    bookCovers: ["/images/collections/curated/top-fantastic/carl.jpeg", "/images/collections/curated/top-fantastic/dark-matter.jpeg", "/images/collections/curated/top-fantastic/gold-son.jpeg"],
    tags: ["Фантастика", "Sci-Fi", "Классика", "Киберпанк"],
    isFeatured: false,

    isPublished: true,
    order: 12,
    createdAt: "2026-04-03T10:00:00Z",
    updatedAt: "2026-04-03T10:00:00Z",
    tiers: {
      s: { id: "s", title: "Шедевр", color: "#ef4444", bookIds: ["sf1", "sf2", "sf3"] },
      a: { id: "a", title: "Отлично", color: "#f97316", bookIds: ["sf4", "sf5", "sf6"] },
      b: { id: "b", title: "Хорошо", color: "#eab308", bookIds: ["sf7", "sf8"] },
      c: { id: "c", title: "Средне", color: "#84cc16", bookIds: ["sf9", "sf10"] },
    },
    tierOrder: ["s", "a", "b", "c"],
    books: {
      sf1: { id: "sf1", title: "Карл", author: "", coverImageUrl: "/images/collections/curated/top-fantastic/carl.jpeg", description: "" },
      sf2: { id: "sf2", title: "Тёмная материя", author: "", coverImageUrl: "/images/collections/curated/top-fantastic/dark-matter.jpeg", description: "" },
      sf3: { id: "sf3", title: "Золотой сын", author: "", coverImageUrl: "/images/collections/curated/top-fantastic/gold-son.jpeg", description: "" },
      sf4: { id: "sf4", title: "Я, кто", author: "", coverImageUrl: "/images/collections/curated/top-fantastic/i-who.jpeg", description: "" },
      sf5: { id: "sf5", title: "Марсианин", author: "", coverImageUrl: "/images/collections/curated/top-fantastic/marsianin.jpeg", description: "" },
      sf6: { id: "sf6", title: "Министерство времени", author: "", coverImageUrl: "/images/collections/curated/top-fantastic/ministery-time.jpeg", description: "" },
      sf7: { id: "sf7", title: "Никогда", author: "", coverImageUrl: "/images/collections/curated/top-fantastic/never.jpg", description: "" },
      sf8: { id: "sf8", title: "Операция", author: "", coverImageUrl: "/images/collections/curated/top-fantastic/operation.jpeg", description: "" },
      sf9: { id: "sf9", title: "Красный", author: "", coverImageUrl: "/images/collections/curated/top-fantastic/red-pising.jpeg", description: "" },
      sf10: { id: "sf10", title: "Карл 2", author: "", coverImageUrl: "/images/collections/curated/top-fantastic/carl2.jpeg", description: "" },
    },
    unrankedBookIds: [],
  },
  {
    id: 7,
    slug: "non-fiction-top",
    title: "Лучший нон-фикшн",
    type: "curated",
    excerpt: "Книги, которые меняют жизнь: от привычек до истории человечества.",
    coverImageUrl: "/images/collections/curated/popular-science/atomic.jpeg",
    bookCovers: ["/images/collections/curated/popular-science/atomic.jpeg", "/images/collections/curated/popular-science/anthropocene.jpeg", "/images/collections/curated/popular-science/anxious.jpeg"],
    tags: ["Нон-фикшн", "Саморазвитие", "Наука", "История"],
    isFeatured: false,

    isPublished: true,
    order: 15,
    createdAt: "2026-04-06T10:00:00Z",
    updatedAt: "2026-04-06T10:00:00Z",
    tiers: {
      s: { id: "s", title: "Обязательно", color: "#ef4444", bookIds: ["n1", "n2", "n3"] },
      a: { id: "a", title: "Рекомендую", color: "#f97316", bookIds: ["n4", "n5", "n6"] },
      b: { id: "b", title: "Полезно", color: "#eab308", bookIds: ["n7", "n8"] },
      c: { id: "c", title: "Средне", color: "#84cc16", bookIds: ["n9", "n10", "n11", "n12"] },
    },
    tierOrder: ["s", "a", "b", "c"],
    books: {
      n1: { id: "n1", title: "Атомные привычки", author: "Джеймс Клир", coverImageUrl: "/images/collections/curated/popular-science/atomic.jpeg", description: "Практическое руководство по формированию полезных привычек." },
      n2: { id: "n2", title: "Антропоцен", author: "", coverImageUrl: "/images/collections/curated/popular-science/anthropocene.jpeg", description: "" },
      n3: { id: "n3", title: "Тревожные люди", author: "", coverImageUrl: "/images/collections/curated/popular-science/anxious.jpeg", description: "" },
      n4: { id: "n4", title: "Пусть они говорят", author: "", coverImageUrl: "/images/collections/curated/popular-science/let-them.jpeg", description: "" },
      n5: { id: "n5", title: "Лондонское падение", author: "", coverImageUrl: "/images/collections/curated/popular-science/london-falling.jpeg", description: "" },
      n6: { id: "n6", title: "Люди", author: "", coverImageUrl: "/images/collections/curated/popular-science/mans.jpeg", description: "" },
      n7: { id: "n7", title: "Музей воровства", author: "", coverImageUrl: "/images/collections/curated/popular-science/museum-vor.jpeg", description: "" },
      n8: { id: "n8", title: "Однажды", author: "", coverImageUrl: "/images/collections/curated/popular-science/one-day.jpg", description: "" },
      n9: { id: "n9", title: "Пофигизм", author: "", coverImageUrl: "/images/collections/curated/popular-science/pofigism.png", description: "" },
      n10: { id: "n10", title: "Психи и деньги", author: "", coverImageUrl: "/images/collections/curated/popular-science/psi-money.jpeg", description: "" },
      n11: { id: "n11", title: "Сервисия", author: "", coverImageUrl: "/images/collections/curated/popular-science/serviceberry.jpg", description: "" },
      n12: { id: "n12", title: "Туберкулёз", author: "", coverImageUrl: "/images/collections/curated/popular-science/tuberculosis.jpeg", description: "" },
    },
    unrankedBookIds: [],
  },
];
