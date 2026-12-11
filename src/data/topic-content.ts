// Редакционный контент хабов жанров (/topics/:slug): лид, SEO, тропы,
// текст о жанре, FAQ. Единственное место текстов хаба.
// Необязателен для жанра: если ключа нет, страница работает по-старому
// (лид из CATEGORY_SEO), а блоки на данных (топ, авторы, карта) —
// появляются автоматически по мере накопления данных в БД.
import {
  Crown,
  Flame,
  Hourglass,
  Lock,
  RotateCcw,
  Sparkles,
  Swords,
  VenetianMask,
  type LucideIcon,
} from "lucide-react";

export interface TopicTrope {
  /** kebab-case id; в будущем — slug отдельной страницы тропа */
  id: string;
  title: string;
  /** подпись на лицевой стороне карточки (≤ 32 символов) */
  hint: string;
  /** описание на обороте карточки (≤ 110 символов) */
  description: string;
  icon: LucideIcon;
  /** slug'и книг каталога в этом жанре — сопоставление с API по slug */
  bookSlugs: string[];
}

export interface TopicStartRoute {
  id: string;
  title: string;
  hint?: string;
  /** slug'и книг маршрута (обычно 3) — отбирает редактор */
  bookSlugs: string[];
}

export interface TopicContent {
  /** одна строка под H1 (≤ 140 символов) */
  lead: string;
  seoTitle?: string;
  /** 140–160 символов */
  seoDescription: string;
  tropes?: TopicTrope[];
  /** «С чего начать»: именованные маршруты чтения для новичков в жанре */
  startRoutes?: TopicStartRoute[];
  editorial?: { title: string; paragraphs: string[] };
  faq?: { q: string; a: string }[];
}

export const TOPIC_CONTENT: Record<string, TopicContent> = {
  romance: {
    lead: "Ромкомы, ромфант, исторические саги и дарк-романы — выбирайте по тропу или по рейтингу читателей.",
    seoTitle: "Любовные романы — лучшие книги, тропы и рейтинг читателей",
    seoDescription:
      "Лучшие любовные романы по рейтингу читателей BookStrata: фиктивные отношения, от врагов к возлюбленным, ромфант, исторические саги и дарк-романы.",
    tropes: [
      {
        id: "enemies-to-lovers",
        title: "От врагов к возлюбленным",
        hint: "Искры с первой ссоры",
        description:
          "Герои начинают как соперники или противники, и каждая стычка приближает их друг к другу.",
        icon: Swords,
        bookSlugs: [
          "na-krylyah-krovi-brayar-boleyn",
          "nepreodolimoe-zhelanie-vlyubitsya-v-svoego-vraga-bridzhitt-naytli",
          "grozovoy-pereval-emily-bronte",
        ],
      },
      {
        id: "fake-dating",
        title: "Фиктивные отношения",
        hint: "Притворились — и попались",
        description:
          "Договорной роман ради выгоды, который незаметно становится настоящим.",
        icon: VenetianMask,
        bookSlugs: [
          "gipoteza-lyubvi-eli-kheizelvud",
          "zabavnaya-istoriya-emili-genri",
          "lyubov-po-dogovorennosti-loren-asher",
        ],
      },
      {
        id: "second-chance",
        title: "Второй шанс",
        hint: "Прошлое не отпускает",
        description:
          "Истории о прощении, ошибках прошлого и попытке начать заново.",
        icon: RotateCcw,
        bookSlugs: ["napominaniya-o-nem-kollin-guver"],
      },
      {
        id: "slow-burn",
        title: "Медленное разгорание",
        hint: "Долго, но того стоит",
        description:
          "Чувства зреют сотни страниц, и первый поцелуй становится событием.",
        icon: Flame,
        bookSlugs: [
          "unesennye-vetrom-margaret-mitchell",
          "chuzhestranka-diana-gabaldon",
        ],
      },
      {
        id: "forbidden-love",
        title: "Запретная любовь",
        hint: "Нельзя, но очень хочется",
        description:
          "Сословия, долг, магические законы или чужие обещания стоят между героями.",
        icon: Lock,
        bookSlugs: [
          "grozovoy-pereval-emily-bronte",
          "roza-v-tsepyah-dzhuli-soto",
        ],
      },
      {
        id: "romantasy",
        title: "Ромфант",
        hint: "Любовь, драконы и магия",
        description:
          "Фэнтези, где любовная линия — главный сюжет, а не фон.",
        icon: Sparkles,
        bookSlugs: [
          "na-krylyah-krovi-brayar-boleyn",
          "oniksovyy-shtorm-rebekka-yarros",
          "pevchaya-ptitsa-i-kamennoe-serdtse-karissa-brodben",
          "rytsar-i-motylek-reychel-gillig",
          "shit-vorobyev-devni-perri",
          "alhimizirovannye-senlinyu",
        ],
      },
      {
        id: "through-ages",
        title: "Любовь сквозь эпохи",
        hint: "Большие саги о времени",
        description:
          "Истории, где на любовь влияют война, эпоха и десятилетия жизни.",
        icon: Hourglass,
        bookSlugs: [
          "unesennye-vetrom-margaret-mitchell",
          "chuzhestranka-diana-gabaldon",
          "sem-muzhej-evelin-hyugo-taylor-jenkins-reid",
        ],
      },
      {
        id: "regency",
        title: "Исторические и регентские",
        hint: "Герцоги, балы и интриги",
        description:
          "Любовные романы эпох: регентская Англия, дворы и браки по расчёту, которые заканчиваются любовью.",
        icon: Crown,
        bookSlugs: [
          "gercog-i-ya-julia-quinn",
          "vikont-kotoryj-menya-lyubil-julia-quinn",
          "dyavol-zimoy-lisa-kleypas",
          "povelitel-negodyaev-loretta-chase",
        ],
      },
    ],
    startRoutes: [
      {
        id: "first-romance",
        title: "Впервые читаете романтику?",
        hint: "Лёгкий вход: короткие и понятные книги",
        bookSlugs: [
          "gipoteza-lyubvi-eli-kheizelvud",
          "zabavnaya-istoriya-emili-genri",
          "napominaniya-o-nem-kollin-guver",
        ],
      },
      {
        id: "classics-and-sagas",
        title: "Классика и большие саги",
        hint: "Книги, с которых начиналась любовь в литературе",
        bookSlugs: [
          "unesennye-vetrom-margaret-mitchell",
          "chuzhestranka-diana-gabaldon",
          "grozovoy-pereval-emily-bronte",
        ],
      },
      {
        id: "romantasy-start",
        title: "Ромфант: с чего начать",
        hint: "Магия, драконы и сильные героини",
        bookSlugs: [
          "na-krylyah-krovi-brayar-boleyn",
          "pevchaya-ptitsa-i-kamennoe-serdtse-karissa-brodben",
          "rytsar-i-motylek-reychel-gillig",
        ],
      },
    ],
    editorial: {
      title: "Каким бывает любовный роман",
      paragraphs: [
        "Любовный роман — жанр, где в центре сюжета отношения героев, а финал обычно дарит надежду. Внутри жанра уживаются очень разные книги: лёгкие ромкомы с юмором, исторические саги на сотни страниц, ромфант с магией и драконами и дарк-романы с морально неоднозначными героями.",
        "Читатели всё чаще выбирают книги не по автору, а по тропу — повторяющемуся сюжетному ходу: фиктивные отношения, второй шанс, от врагов к возлюбленным. Поэтому на этой странице книги собраны и по тропам, и по рейтингу читателей BookStrata.",
      ],
    },
    faq: [
      {
        q: "Что такое дарк-роман?",
        a: "Любовный роман, где отношения строятся на опасности, конфликте или морально неоднозначных героях. В таких книгах часто есть тяжёлые темы, поэтому перед чтением стоит проверить предупреждения о содержании.",
      },
      {
        q: "Чем ромфант отличается от фэнтези с любовной линией?",
        a: "В ромфанте любовная история — главный сюжет: без неё книга не работает. В классическом фэнтези роман — одна из линий, а в центре мир, война или квест.",
      },
      {
        q: "С чего начать, если раньше не читал любовные романы?",
        a: "С ромкома — например, «Гипотезы любви» Али Хейзелвуд или «Забавной истории» Эмили Генри: они лёгкие, смешные и короткие. Если ближе классика — «Унесённые ветром».",
      },
      {
        q: "Как формируется рейтинг книг на BookStrata?",
        a: "Рейтинг складывается из оценок читателей и оценки редакции. Не согласны — отметьте прочитанное, составьте свою версию подборки и поделитесь ей.",
      },
    ],
  },
};
