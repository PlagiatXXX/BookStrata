// Редакционный контент хабов жанров (/topics/:slug): лид, SEO, тропы,
// текст о жанре, FAQ. Единственное место текстов хаба.
// Необязателен для жанра: если ключа нет, страница работает по-старому
// (лид из CATEGORY_SEO), а блоки на данных (топ, авторы, карта) —
// появляются автоматически по мере накопления данных в БД.
import {
  Backpack,
  BookOpen,
  Bot,
  Brain,
  Building2,
  Castle,
  Coffee,
  Compass,
  Cpu,
  Crown,
  Eye,
  Feather,
  Flame,
  FlaskConical,
  Flower2,
  Footprints,
  Gamepad2,
  Ghost,
  Globe,
  GraduationCap,
  Heart,
  HeartPulse,
  Home,
  Hourglass,
  Landmark,
  Laugh,
  Lock,
  Map,
  Moon,
  Mountain,
  PiggyBank,
  Rabbit,
  Rocket,
  RotateCcw,
  SearchCheck,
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
        a: "Рейтинг складывается только из оценок читателей — оценка редакции в него не входит. Не согласны — отметьте прочитанное, составьте свою версию подборки и поделитесь ей.",
      },
    ],
  },

  fantasy: {
    lead: "Драконы, большие циклы, ромфант и тёмные академии — выбирайте по тропу или по рейтингу читателей.",
    seoTitle: "Фэнтези — лучшие книги, драконы, магия и рейтинг читателей",
    seoDescription:
      "Лучшие книги в жанре фэнтези по рейтингу читателей BookStrata: драконы, эпические циклы, ромфант, тёмные академии и путешествия во времени.",
    tropes: [
      {
        id: "dragons",
        title: "Драконы",
        hint: "Огонь, полёты и связь с драконом",
        description:
          "Книги, где драконы — не декорация, а часть мира: всадники, академии и войны за власть.",
        icon: Flame,
        bookSlugs: [
          "chetvertoe-krylo-rebekka-yarros",
          "zheleznoe-plamya-rebekka-yarros",
          "oniksovyy-shtorm-rebekka-yarros",
          "ballada-o-padayushchih-drakonah-sara-parker",
          "avantyuristka-v-akademii-drakonov-aleks-najt",
          "shit-vorobyev-devni-perri",
        ],
      },
      {
        id: "romantasy",
        title: "Ромфант",
        hint: "Любовь в магическом мире",
        description:
          "Фэнтези, где любовная линия — главный сюжет: магия, дворцы и опасные герои.",
        icon: Sparkles,
        bookSlugs: [
          "korolevstvo-shipov-i-roz-sara-maas",
          "korolevstvo-gneva-i-tumana-sara-maas",
          "korolevstvo-krylev-i-ruin-sara-maas",
          "alhimizirovannye-senlinyu",
          "sera-kelli-hart",
          "rtut-kalli-hart",
        ],
      },
      {
        id: "time-travel",
        title: "Путешествия во времени",
        hint: "Встречи сквозь годы",
        description:
          "Герои перемещаются между эпохами — и каждая встреча меняет их настоящее.",
        icon: Hourglass,
        bookSlugs: [
          "zhena-puteshestvennika-vo-vremeni-odri-niffenegger",
          "vremya-i-snova-vremya-ben-elton",
          "patrul-vremeni-pol-anderson",
          "rubinovaya-kniga-kerstin-gir",
          "poka-ne-ostyl-kofe-tosikadzu-kavaguti",
          "chuzhestranka-diana-gabaldon",
        ],
      },
      {
        id: "epic-cycles",
        title: "Большие циклы и саги",
        hint: "Тысячи страниц приключений",
        description:
          "Эпические серии с продуманными мирами, где история разворачивается годами.",
        icon: Mountain,
        bookSlugs: [
          "rozhdennyj-tumanom-poslednyaya-imperiya-brendon-sanderson",
          "volya-mnogih-dzheyms-aylington",
          "sudba-gneva-i-plameni-k-a-taker",
          "chuzhestranka-diana-gabaldon",
        ],
      },
      {
        id: "cozy",
        title: "Тёплое фэнтези",
        hint: "Уют, книги и спокойная магия",
        description:
          "Светлые истории без жести: уютные миры, добрые герои и тёплый финал.",
        icon: Coffee,
        bookSlugs: [
          "dom-v-lazurnom-more-ti-dzhey-klun",
          "poka-ne-ostyl-kofe-tosikadzu-kavaguti",
          "czirczya-madlen-miller",
          "piranezi-syuzanna-klark",
        ],
      },
      {
        id: "dark-academia",
        title: "Тёмные академии",
        hint: "Школы магии с тёмной стороной",
        description:
          "Учёба, от которой не сбежать: академии, испытания и скрытая цена знаний.",
        icon: GraduationCap,
        bookSlugs: [
          "katabasis-rebekka-kuang",
          "alhimizirovannye-senlinyu",
          "avantyuristka-v-akademii-drakonov-aleks-najt",
          "chetvertoe-krylo-rebekka-yarros",
        ],
      },
    ],
    startRoutes: [
      {
        id: "dragons-trilogy",
        title: "Драконы: трилогия с нуля",
        hint: "От первой книги цикла к третьей",
        bookSlugs: [
          "chetvertoe-krylo-rebekka-yarros",
          "zheleznoe-plamya-rebekka-yarros",
          "oniksovyy-shtorm-rebekka-yarros",
        ],
      },
      {
        id: "first-of-series",
        title: "Первые книги больших серий",
        hint: "С них удобно заходить в жанр надолго",
        bookSlugs: [
          "rozhdennyj-tumanom-poslednyaya-imperiya-brendon-sanderson",
          "korolevstvo-shipov-i-roz-sara-maas",
          "volya-mnogih-dzheyms-aylington",
        ],
      },
      {
        id: "cozy-start",
        title: "Тёплый старт",
        hint: "Спокойные книги без жести",
        bookSlugs: [
          "dom-v-lazurnom-more-ti-dzhey-klun",
          "poka-ne-ostyl-kofe-tosikadzu-kavaguti",
          "piranezi-syuzanna-klark",
        ],
      },
    ],
    editorial: {
      title: "Каким бывает фэнтези",
      paragraphs: [
        "Фэнтези — жанр о мирах, где магия работает по своим правилам: драконы и академии, древние боги и космические империи, путешествия во времени и любовь, которой приходится выживать в магическом мире. Внутри жанра уживаются эпические циклы на тысячи страниц, лёгкие уютные истории и тёмные книги о цене власти и знаний.",
        "Читатели всё чаще выбирают книги не только по автору, но и по настроению: хочется драконов, тёплой истории перед сном или тёмной академии с испытаниями. Поэтому на этой странице книги собраны и по тропам, и по рейтингу читателей BookStrata.",
      ],
    },
    faq: [
      {
        q: "Чем эпическое фэнтези отличается от ромфанта?",
        a: "В эпическом фэнтези центром истории обычно становится мир, война или путь героя, а романтические линии — часть сюжета. В ромфанте главный сюжет — отношения героев: без любовной истории книга не работает, даже если вокруг магия и драконы.",
      },
      {
        q: "Что читать после «Четвёртого крыла»?",
        a: "Логичное продолжение — вторая и третья книги цикла Ребекки Яррос: «Железное пламя» и «Ониксовый шторм». Если хочется похожего настроения, но другой истории — обратите внимание на книги о драконах и академиях в тропе «Драконы» на этой странице.",
      },
      {
        q: "С чего начать новичку в фэнтези?",
        a: "С standalone-книги или первой книги цикла — её легко бросить, если не зайдёт. Например, «Дом в лазурном море» для тёплой истории или «Рождённый туманом» для большого мира с продуманной магией. Маршруты в блоке «С чего начать» выше собраны именно для первого знакомства с жанром.",
      },
      {
        q: "Как формируется рейтинг книг на BookStrata?",
        a: "Рейтинг складывается только из оценок читателей — оценка редакции в него не входит. Не согласны — отметьте прочитанное, составьте свою версию подборки и поделитесь ей.",
      },
    ],
  },

  thriller: {
    lead: "Детективы, психологические триллеры и классика жанра — выбирайте по тропу или по рейтингу читателей.",
    seoTitle: "Триллеры и детективы — лучшие книги и рейтинг читателей",
    seoDescription:
      "Лучшие триллеры и детективы по рейтингу читателей BookStrata: классика Агаты Кристи, психологические триллеры, детективные серии и закрученные загадки.",
    tropes: [
      {
        id: "classic-detective",
        title: "Классика детектива",
        hint: "Пуаро, Холмс и нуар",
        description:
          "Книги, с которых начался жанр: загадки, сыщики и развязки, изменившие детектив навсегда.",
        icon: SearchCheck,
        bookSlugs: [
          "desyat-negrityat-agata-kristi",
          "smert-na-nile-agata-kristi",
          "ubiystvo-rodzhera-ekroyda-agata-kristi",
          "ubiystvo-v-vostochnom-ekspresse-agata-kristi",
          "etyud-v-bagrovyh-tonah-artur-konan-doyl",
          "sobaka-baskerviley-artur-konan-doyl",
          "vechnyy-son-reymond-chandler",
        ],
      },
      {
        id: "psychological",
        title: "Психологические триллеры",
        hint: "Ненадёжный рассказчик и твисты",
        description:
          "Напряжение внутри героев: секреты, манипуляции и повороты, которые меняют всё прочитанное.",
        icon: Brain,
        bookSlugs: [
          "bezmolvnyj-pacient-aleks-mihaelides",
          "gornichnaya-frida-makfadden",
          "sekret-gornichnoy-frida-makfadden",
          "nezvanaya-gostya-frida-makfadden",
          "eto-ne-ona-mari-kubika",
          "ego-eyo-alis-finn",
        ],
      },
      {
        id: "series-detectives",
        title: "Детективы серий",
        hint: "Один сыщик — много дел",
        description:
          "Процедурные серии, где детектив растёт от книги к книге, а дела становятся всё запутаннее.",
        icon: Footprints,
        bookSlugs: [
          "zov-kukushki-robert-gelbreyt",
          "shelkopryad-robert-gelbreyt",
          "na-sluzhbe-zla-robert-gelbreyt",
          "ayronvud-maykl-konnelli",
          "kross-i-sempson-dzheyms-patterson-brian-sitts",
          "mest-zhertvy-dzhon-sendford",
        ],
      },
      {
        id: "locked-room",
        title: "Закрытое пространство",
        hint: "Убийца среди своих",
        description:
          "Преступление в замкнутом круге: поезд, остров, особняк — выйти некуда, вычислить можно любого.",
        icon: Lock,
        bookSlugs: [
          "desyat-negrityat-agata-kristi",
          "ubiystvo-v-vostochnom-ekspresse-agata-kristi",
          "smert-na-nile-agata-kristi",
          "zagadochnoe-proisshestvie-v-staylze-agata-kristi",
          "gornichnaya-frida-makfadden",
        ],
      },
      {
        id: "domestic-secrets",
        title: "Домашние тайны",
        hint: "Секреты за закрытой дверью",
        description:
          "Триллеры о семьях и домах, где страшнее всего то, что скрыто от чужих глаз.",
        icon: Home,
        bookSlugs: [
          "gornichnaya-frida-makfadden",
          "ego-eyo-alis-finn",
          "eto-ne-ona-mari-kubika",
          "nezvanaya-gostya-frida-makfadden",
          "slomlennaya-zhenshhina-kollin-guver",
        ],
      },
    ],
    startRoutes: [
      {
        id: "classics-start",
        title: "Классика с нуля",
        hint: "Три книги, с которых начался детектив",
        bookSlugs: [
          "desyat-negrityat-agata-kristi",
          "ubiystvo-v-vostochnom-ekspresse-agata-kristi",
          "etyud-v-bagrovyh-tonah-artur-konan-doyl",
        ],
      },
      {
        id: "psychological-start",
        title: "Психологические на одном дыхании",
        hint: "Коротко, напряжённо, с твистами",
        bookSlugs: [
          "bezmolvnyj-pacient-aleks-mihaelides",
          "gornichnaya-frida-makfadden",
          "eto-ne-ona-mari-kubika",
        ],
      },
      {
        id: "strike-series",
        title: "Серия Страйка по порядку",
        hint: "Первые три книги цикла Роберта Гэлбрейта",
        bookSlugs: [
          "zov-kukushki-robert-gelbreyt",
          "shelkopryad-robert-gelbreyt",
          "na-sluzhbe-zla-robert-gelbreyt",
        ],
      },
    ],
    editorial: {
      title: "Каким бывает триллер",
      paragraphs: [
        "Триллер — жанр напряжения: преступление, тайна или угроза, от которой герои не могут просто уйти. Внутри жанра уживаются классический детектив с Шерлоком Холмсом и Эркюлем Пуаро, процедурные серии про полицейских и частных сыщиков, психологические истории о ненадёжных рассказчиках и домашние тайны, где опасность живёт за соседней дверью.",
        "Читатели выбирают триллер по настроению: загадку, которую можно разгадывать вместе с героем, серию, в которой сыщик становится своим человеком, или короткий психологический роман на один вечер. Поэтому на этой странице книги собраны и по тропам, и по рейтингу читателей BookStrata.",
      ],
    },
    faq: [
      {
        q: "Чем психологический триллер отличается от детектива?",
        a: "В классическом детективе читатель разгадывает загадку вместе с сыщиком: улики честны, нужно только их заметить. В психологическом триллере центр тяжести — в головах героев: рассказчику нельзя верить до конца, а правда переворачивается в финале.",
      },
      {
        q: "Что почитать после «Десяти негритят»?",
        a: "Если понравилась схема «замкнутый круг подозреваемых» — «Убийство в „Восточном экспрессе“» и «Смерть на Ниле» Агаты Кристи. Они собраны в тропе «Закрытое пространство» на этой странице.",
      },
      {
        q: "С чего начать знакомство с жанром?",
        a: "Если ближе классика — с «Десяти негритят» или «Этюда в багровых тонах». Если хочется современного напряжения на вечер — с «Безмолвного пациента» или «Горничной». В блоке «С чего начать» выше — три готовых маршрута на разные вкусы.",
      },
      {
        q: "Как формируется рейтинг книг на BookStrata?",
        a: "Рейтинг складывается только из оценок читателей — оценка редакции в него не входит. Не согласны — отметьте прочитанное, составьте свою версию подборки и поделитесь ей.",
      },
    ],
  },
  horror: {
    lead: "Готика, призраки, ведьмы и психологический хоррор — выбирайте по тропу или по рейтингу читателей.",
    seoTitle: "Хоррор — лучшие книги ужасов, готика и рейтинг читателей",
    seoDescription: "Лучшие книги ужасов по рейтингу читателей BookStrata: готическая классика, дома с привидениями, ведьмы, хэллоуинские истории и психологический хоррор.",
    tropes: [
      {
        id: "gothic-classics",
        title: "Готическая классика",
        hint: "Замки, письма и древнее зло",
        description: "Книги, с которых начался хоррор: готические романы с замками, тайнами и нечистью.",
        icon: Castle,
        bookSlugs: [
          "drakula-brem-stoker",
          "frankenshtein-meri-shelli",
          "prizrak-opery-gaston-leru",
          "legenda-o-sonnoy-loschine-vashington-irving",
          "kentervilskoe-prividenie-oskar-uayld",
          "prizrak-doma-na-holme-shirli-dzhekson",
        ],
      },
      {
        id: "haunted-house",
        title: "Дома с привидениями",
        hint: "Что-то не так с этим домом",
        description: "Истории о домах, где прошлое не отпускает новых жильцов.",
        icon: Ghost,
        bookSlugs: [
          "prizrak-doma-na-holme-shirli-dzhekson",
          "kladbishche-domashnih-zhivotnyh-stiven-king",
          "my-ranshe-zhili-zdes-markus-kliver",
          "zapertaya-dver-frida-makfadden",
          "skrytye-kartiny-dzheison-rekulik",
          "yashchik-polnyi-tmy-simona-sent-dzheims",
        ],
      },
      {
        id: "halloween",
        title: "Хэллоуин",
        hint: "Тыквы, вечеринки и канун святых",
        description: "Хэллоуинские истории: от детектива на вечеринке до города, где праздник длится вечно.",
        icon: Moon,
        bookSlugs: [
          "vecherinka-v-hellouin-agata-kristi",
          "vecherinka-nakanune-hellouina-r-l-stayn",
          "kak-ne-umeret-v-hellouin-heyzel-bek",
          "kanun-dnya-vseh-svyatyh-rey-bredberi",
          "magiya-tykvennyh-ogney-nika-veymar",
          "mister-vechnyy-kanun-vladimir-torin-oleg-yakovlev",
        ],
      },
      {
        id: "witches",
        title: "Ведьмы",
        hint: "Колдовство и лёгкий ужас",
        description: "Ведьмы как героини: от мрачных романов до уютных ведьмовских историй и ромкомов.",
        icon: Sparkles,
        bookSlugs: [
          "istvikskie-vedmy-dzhon-apdayk",
          "koldovstvo-dlya-trudnykh-devochek-greidi-khendriks",
          "knizhnyy-magazinchik-vedmy-ubiystva-i-chaepitiya-gretkhen-ryu",
          "proklyatyy-byvshiy-erin-sterling",
        ],
      },
      {
        id: "psychological-horror",
        title: "Психологический хоррор",
        hint: "Самое страшное — внутри",
        description: "Хоррор о памяти, вине и срывающейся реальности.",
        icon: Brain,
        bookSlugs: [
          "zaichik-mona-avad",
          "psyho-robert-bloh",
          "ubik-filip-dik",
          "nezhnaya-plot-agustina-basterrika",
          "skrytye-kartiny-dzheison-rekulik",
        ],
      },
    ],
    startRoutes: [
      {
        id: "gothic-start",
        title: "Готика с нуля",
        hint: "Классика, с которой всё началось",
        bookSlugs: [
          "drakula-brem-stoker",
          "frankenshtein-meri-shelli",
          "prizrak-doma-na-holme-shirli-dzhekson",
        ],
      },
      {
        id: "halloween-night",
        title: "Хэллоуин на вечер",
        hint: "Короткие атмосферные истории",
        bookSlugs: [
          "vecherinka-v-hellouin-agata-kristi",
          "kanun-dnya-vseh-svyatyh-rey-bredberi",
          "mister-vechnyy-kanun-vladimir-torin-oleg-yakovlev",
        ],
      },
      {
        id: "king-horror",
        title: "Главный хоррор Стивена Кинга",
        hint: "Три самые известные книги",
        bookSlugs: [
          "kladbishche-domashnih-zhivotnyh-stiven-king",
          "pod-kupolom-stiven-king",
          "dolgaya-progulka-stiven-king",
        ],
      },
    ],
    editorial: {
      title: "Каким бывает хоррор",
      paragraphs: [
        "Хоррор — жанр о том, чего мы боимся в темноте: призраков, монстров, собственных мыслей и домов, в которых что-то не так. Внутри жанра уживаются готическая классика XIX века, жуткие истории про дома с привидениями, ведьмовские сюжеты, хэллоуинские страшилки для одного вечера и психологический хоррор, где самое страшное — внутри героев.",
        "Читатели выбирают хоррор по настроению: классику с привидениями, историю к Хэллоуину, ведьмовской ромком или книгу, от которой долго не заснуть. Поэтому на этой странице книги собраны и по тропам, и по рейтингу читателей BookStrata.",
      ],
    },
    faq: [
      {
        q: "С чего начать знакомство с хоррором?",
        a: "С классики мягче: «Дракула» или «Призрак дома на холме» дают атмосферу без шокирующих сцен. Если хочется пострашнее — «Кладбище домашних животных» Стивена Кинга. В блоке «С чего начать» выше — три коротких маршрута на разные вкусы.",
      },
      {
        q: "Чем психологический хоррор отличается от классического?",
        a: "В классическом хорроре угроза внешняя: призрак, монстр, проклятый дом. В психологическом страшное — внутри: память, вина и сомнения героев размывают границу между реальностью и безумием, как в «Зайке» Моны Авад.",
      },
      {
        q: "Какие книги почитать на Хэллоуин?",
        a: "Атмосферные и не слишком длинные: «Вечеринка в Хэллоуин» Агаты Кристи, «Канун дня всех святых» Рэя Брэдбери и «Мистер Вечный Канун». Все они собраны в тропе «Хэллоуин» на этой странице.",
      },
      {
        q: "Как формируется рейтинг книг на BookStrata?",
        a: "Рейтинг складывается только из оценок читателей — оценка редакции в него не входит. Не согласны — отметьте прочитанное, составьте свою версию подборки и поделитесь ей.",
      },
    ],
  },
  classics: {
    lead: "От Шекспира и Толстого до Оруэлла и Гарсиа Маркеса — вечные книги, которые стоит прочитать хотя бы раз.",
    seoTitle: "Мировая классика — лучшие книги всех времён и рейтинг читателей",
    seoDescription: "Лучшие книги мировой классики по рейтингу читателей BookStrata: русская и зарубежная классика, любовь, антиутопии, тёмные романы и большие эпопеи.",
    tropes: [
      {
        id: "love-classics",
        title: "Любовь в классике",
        hint: "Чувства, долг и общество",
        description: "Вечные истории любви: от Остина и Бронте до Толстого и Диккенса.",
        icon: Heart,
        bookSlugs: [
          "gordost-i-predubezhdenie-dzheyn-ostin",
          "dzhejn-ejr-sharlotta-bronte",
          "anna-karenina-lev-tolstoy",
          "rebekka-dafna-dyumore",
          "gospozha-bovari-gyustav-fluber",
          "romeo-i-dzhuletta-uilyam-shekspir",
        ],
      },
      {
        id: "russian-classics",
        title: "Русская классика",
        hint: "Толстой, Достоевский, Пушкин",
        description: "Главные имена русской литературы: романы, которые изучают и перечитывают до сих пор.",
        icon: BookOpen,
        bookSlugs: [
          "anna-karenina-lev-tolstoy",
          "vojna-i-mir-lev-tolstoj",
          "bratya-karamazovy-fedor-dostoevskiy",
          "prestuplenie-i-nakazanie-fedor-dostoevskiy",
          "evgeniy-onegin-roman-v-stikhakh-aleksandr-pushkin",
          "otcy-i-deti-ivan-turgenev",
          "mertvye-dushi-nikolaj-gogol",
          "master-i-margarita-mikhail-bulgakov",
        ],
      },
      {
        id: "dystopias",
        title: "Антиутопии",
        hint: "Мир под наблюдением",
        description: "Книги-предупреждения о власти, несвободе и технологиях, изменивших XX век.",
        icon: Eye,
        bookSlugs: [
          "1984-dzhordzh-oruell",
          "my-evgenij-zamyatin",
          "skotnyj-dvor-dzhordzh-oruell",
          "rasskaz-sluzhanki-margaret-etvud",
          "451-po-farengeytu-rey-bredberi",
        ],
      },
      {
        id: "dark-classics",
        title: "Тёмная классика",
        hint: "Монстры, безумие и проклятия",
        description: "Мрачные романы классики: готика, космический ужас и психологические кошмары.",
        icon: Moon,
        bookSlugs: [
          "drakula-brem-stoker",
          "frankenshtejn-ili-sovremennyj-prometej-meri-shelli",
          "zov-ktulhu-govard-lavkraft",
          "povelitel-muh-uilyam-golding",
          "kollekcioner-dzhon-faulz",
          "siyanie-stiven-king",
        ],
      },
      {
        id: "adventure-classics",
        title: "Приключения и эпопеи",
        hint: "Дороги, миры и герои",
        description: "Большие путешествия в классике: от Дон Кихота до Властелина колец и Дюны.",
        icon: Compass,
        bookSlugs: [
          "graf-monte-kristo-aleksandr-dyuma",
          "don-kihot-migel-de-servantes",
          "vlastelin-kolets-dzhon-tolkin",
          "dyuna-frenk-gerbert",
          "garri-potter-i-dary-smerti-dzhoan-rouling",
        ],
      },
      {
        id: "war-classics",
        title: "Война в классике",
        hint: "Фронт и люди на войне",
        description: "Романы о войне — от толстовской эпопеи до Воннегута и Ремарка.",
        icon: Swords,
        bookSlugs: [
          "vojna-i-mir-lev-tolstoj",
          "na-zapadnom-fronte-bez-peremen-erih-mariya-remark",
          "po-kom-zvonit-kolokol-ernest-heminguej",
          "boynya-nomer-pyat-ili-krestovyy-pohod-detey-kurt-vonnegut",
        ],
      },
    ],
    startRoutes: [
      {
        id: "russian-start",
        title: "Русская классика с нуля",
        hint: "Три книги — и вы внутри традиции",
        bookSlugs: [
          "prestuplenie-i-nakazanie-fedor-dostoevskiy",
          "anna-karenina-lev-tolstoy",
          "evgeniy-onegin-roman-v-stikhakh-aleksandr-pushkin",
        ],
      },
      {
        id: "love-start",
        title: "Любовь в классике",
        hint: "Романы о чувствах и долге",
        bookSlugs: [
          "gordost-i-predubezhdenie-dzheyn-ostin",
          "dzhejn-ejr-sharlotta-bronte",
          "anna-karenina-lev-tolstoy",
        ],
      },
      {
        id: "dystopia-start",
        title: "Антиутопии-предупреждения",
        hint: "Коротко и очень современно",
        bookSlugs: [
          "1984-dzhordzh-oruell",
          "my-evgenij-zamyatin",
          "451-po-farengeytu-rey-bredberi",
        ],
      },
    ],
    editorial: {
      title: "Что мы называем классикой",
      paragraphs: [
        "Классика — это книги, которые пережили своё время и продолжают спорить с читателями сегодня: «Преступление и наказание» о вине и искуплении, «Гордость и предубеждение» о любви и гордости, «1984» о власти и слежке. Через века они остаются способом говорить о вечном — любви, свободе, войне и смысле жизни.",
        "Читатели возвращаются к классике волнами: за школьной программой, за большими романами-эпопеями, за антиутопиями, которые пугающе современны. Поэтому на этой странице книги собраны по темам — от любви до тёмных романов, — а рейтинг подскажет, с какой начать.",
      ],
    },
    faq: [
      {
        q: "С какой классики начать, если страшно браться за толстые тома?",
        a: "С короткой и цепляющей: «Преступление и наказание» держит как триллер, «Маленький принц» читается за вечер, а «1984» — короткий и очень актуальный роман. В блоке «С чего начать» выше — маршруты под разные цели.",
      },
      {
        q: "Чем русская классика отличается от зарубежной?",
        a: "Русская классика XIX века (Толстой, Достоевский, Тургенев, Чехов) глубже уходит в психологию и философию: герои ищут смысл жизни и спорят о вере и обществе. Зарубежные авторы того же времени чаще строят сюжеты вокруг общества, денег и статуса — как Остин, Флобер или Диккенс, которого здесь тоже много.",
      },
      {
        q: "Что читать после «Войны и мира»?",
        a: "Если понравилась эпопея — «Братья Карамазовы» Достоевского или «Граф Монте-Кристо» Дюма. Если хочется короче — «Анну Каренину» Толстого или «Отцов и детей» Тургенева.",
      },
      {
        q: "Как формируется рейтинг книг на BookStrata?",
        a: "Рейтинг складывается только из оценок читателей — оценка редакции в него не входит. Не согласны — отметьте прочитанное, составьте свою версию подборки и поделитесь ей.",
      },
    ],
  },
  "non-fiction": {
    lead: "Наука о мозге, история человечества, привычки и деньги — нон-фикшн, который читается как художественный.",
    seoTitle: "Нон-фикшн — лучшие книги по науке, истории и психологии",
    seoDescription: "Лучшие книги нон-фикшн по рейтингу читателей BookStrata: психология и мозг, история человечества, наука, медицина, привычки и финансы.",
    tropes: [
      {
        id: "brain-psychology",
        title: "Мозг и психология",
        hint: "Почему мы думаем именно так",
        description: "Книги о мозге, мышлении и поведении: от Канемана до Сапольски.",
        icon: Brain,
        bookSlugs: [
          "neosoznannoe-kak-bessoznatelnyy-um-upravlyaet-nashim-povedeniem-leonard-mlodinov",
          "dumay-medlenno-reshay-bystro-daniel-kaneman",
          "my-eto-nash-mozg-dik-svaab",
          "volya-i-samokontrol-irina-yakutenko",
          "gormony-schastya-loretta-graziano-broyning",
          "zapiski-primata-robert-sapolski",
        ],
      },
      {
        id: "history",
        title: "История человечества",
        hint: "От Рима до современности",
        description: "Большие исторические полотна: цивилизации, империи и будущее, которое уже наступило.",
        icon: Landmark,
        bookSlugs: [
          "spqr-istoriya-drevnego-rima-meri-bird",
          "sapiens-kratkaya-istoriya-chelovechestva-yuval-noah-harari",
          "homo-deus-kratkaya-istoriya-budushchego-yuval-noy-harari",
          "21-urok-dlya-xxi-veka-yuval-noy-harari",
          "novye-shelkovye-puti-piter-frankopan",
          "imperiya-dolzhna-umeret-mihail-zygar",
        ],
      },
      {
        id: "science-body",
        title: "Наука и тело",
        hint: "От микробов до клетки",
        description: "Биология и эволюция простым языком: как устроены мы и мир вокруг.",
        icon: FlaskConical,
        bookSlugs: [
          "kak-mikroby-upravlyayut-nami-ed-yong",
          "parazit-tsar-prirody-karl-tsimmer",
          "proishozhdenie-zhizni-ot-tumannosti-do-kletki-mihail-nikitin",
          "sotvorenie-zemli-andrey-zhuravlev",
          "istoriya-chelovecheskogo-tela-deyeni-lieberman",
          "rozhdenie-slozhnosti-aleksandr-markov",
        ],
      },
      {
        id: "habits-money",
        title: "Привычки и деньги",
        hint: "Практика на каждый день",
        description: "Книги-инструменты: привычки, продуктивность и спокойное отношение к деньгам.",
        icon: PiggyBank,
        bookSlugs: [
          "atomnye-privychki-dzheims-klir",
          "psikhologiya-deneg-morgan-khauzel",
          "tonkoe-iskusstvo-pofigizma-mark-menson",
          "teoriya-pust-oni-mel-robbins",
        ],
      },
      {
        id: "medicine",
        title: "Медицина и тело",
        hint: "История болезней и врачебных ошибок",
        description: "Медицина без мифов: доказательный подход, история болезней и врачебные детективы.",
        icon: HeartPulse,
        bookSlugs: [
          "dokazatelnaya-meditsina-ot-magii-do-poiskov-bessmertiya-petr-talantov",
          "100-rasskazov-iz-istorii-meditsiny-mihail-shifrin",
          "bessmertnaya-zhizn-genrietty-laks-rebekka-sklut",
          "vse-tuberkulez-dzhon-grin",
          "istoriya-bolezni-nedugi-mirovyh-liderov-poslednego-stoletiya-devid-ouen",
        ],
      },
      {
        id: "society",
        title: "Общество и культура",
        hint: "Мы и мир вокруг",
        description: "Книги о том, как устроено общество: неравенство, тревога поколения, культура и смысл жизни.",
        icon: Globe,
        bookSlugs: [
          "nevidimye-zhenshchiny-kerolayn-kriado-perez",
          "trevozhnoe-pokolenie-dzhonatan-khaidt",
          "faktologichnost-anna-rosling-ryonnlund-ula-rosling-hans-rosling",
          "chelovek-v-poiskakh-smysla-viktor-frankl",
          "energiya-i-tsivilizatsiya-vatslav-smil",
        ],
      },
    ],
    startRoutes: [
      {
        id: "thinking-start",
        title: "Думать яснее",
        hint: "Три книги о мышлении и фактах",
        bookSlugs: [
          "dumay-medlenno-reshay-bystro-daniel-kaneman",
          "faktologichnost-anna-rosling-ryonnlund-ula-rosling-hans-rosling",
          "atomnye-privychki-dzheims-klir",
        ],
      },
      {
        id: "big-history",
        title: "Большая картина человечества",
        hint: "От древности к будущему",
        bookSlugs: [
          "sapiens-kratkaya-istoriya-chelovechestva-yuval-noah-harari",
          "spqr-istoriya-drevnego-rima-meri-bird",
          "homo-deus-kratkaya-istoriya-budushchego-yuval-noy-harari",
        ],
      },
      {
        id: "mind-body-start",
        title: "Разум и тело",
        hint: "Как мы устроены изнутри",
        bookSlugs: [
          "my-eto-nash-mozg-dik-svaab",
          "kak-mikroby-upravlyayut-nami-ed-yong",
          "chelovek-v-poiskakh-smysla-viktor-frankl",
        ],
      },
    ],
    editorial: {
      title: "Зачем читать нон-фикшн",
      paragraphs: [
        "Нон-фикшн отвечает на вопросы, которые художественная литература ставит, но не решает: как устроен мозг, откуда взялись деньги и государства, почему мы верим в ерунду и как перестать откладывать жизнь на потом. Лучшие книги жанра читаются как романы — с героями, интригами и финалом, после которого мир выглядит иначе.",
        "Читатели приходят в нон-фикшн за разным: понять себя и других, разобраться в истории и науке, навести порядок в привычках и деньгах. Поэтому на этой странице книги собраны по темам, а рейтинг подскажет, какой заголовок выбрать первым.",
      ],
    },
    faq: [
      {
        q: "С какого нон-фикшна начать?",
        a: "С самого цепляющего вопроса: «Sapiens» Харари — огромная картина человечества, «Думай медленно… решай быстро» Канемана — о ловушках мышления, «Атомные привычки» Клира — практика на каждый день. В блоке «С чего начать» выше — три маршрута под разные цели.",
      },
      {
        q: "Чем нон-фикшн отличается от научной литературы?",
        a: "Научные статьи пишут для коллег и доказывают строго. Нон-фикшн переводит науку на язык историй и примеров — его может читать любой. При этом хорошие книги жанра опираются на исследования и не жертвуют точностью ради красоты.",
      },
      {
        q: "Правда ли, что нон-фикшн помогает в жизни?",
        a: "Не автоматически, но даёт инструменты: Канеман учит замечать когнитивные искажения, Клир — строить привычки, Хауэл о психологии денег — спокойнее относиться к финансам. Дальше работает практика.",
      },
      {
        q: "Как формируется рейтинг книг на BookStrata?",
        a: "Рейтинг складывается только из оценок читателей — оценка редакции в него не входит. Не согласны — отметьте прочитанное, составьте свою версию подборки и поделитесь ей.",
      },
    ],
  },
  "sci-fi": {
    lead: "Космические оперы, путешествия во времени и игры в подземельях — фантастика о будущем и не только.",
    seoTitle: "Научная фантастика — лучшие книги жанра и рейтинг читателей",
    seoDescription: "Лучшие книги научной фантастики по рейтингу читателей BookStrata: космические оперы, путешествия во времени, антиутопии и приключения в виртуальных мирах.",
    tropes: [
      {
        id: "space-opera",
        title: "Космос и звёзды",
        hint: "Войны, планеты и выживание",
        description: "Космические оперы и истории о людях среди звёзд — от восстания на Марсе до одиночного подвига.",
        icon: Rocket,
        bookSlugs: [
          "aloe-vosstanie-pirs-braun",
          "zolotoy-syn-pirs-braun",
          "marsianin-endi-veyer",
        ],
      },
      {
        id: "time",
        title: "Время и параллельные миры",
        hint: "Что, если всё могло быть иначе",
        description: "Путешествия во времени и альтернативные реальности, где один выбор меняет всё.",
        icon: Hourglass,
        bookSlugs: [
          "ministerstvo-vremeni-kaliane-bredli",
          "temnaya-materiya-bleyk-krauch",
          "ne-otpuskay-menya-kadzuo-isiguro",
        ],
      },
      {
        id: "litrpg",
        title: "Игры и подземелья",
        hint: "Уровни, квесты, прокачка",
        description: "ЛитRPG: герой в игровой реальности, где каждое подземелье — всерьёз.",
        icon: Gamepad2,
        bookSlugs: [
          "karl-obhodchik-podzemeliy-mett-dinniman",
          "karl-scenariy-sudnogo-dnya-mett-dinniman",
          "operatsiya-batutnyy-dom-mett-dinniman",
        ],
      },
      {
        id: "dystopia",
        title: "Антиутопии",
        hint: "Будущее, в котором неуютно",
        description: "Истории о мирах, где система сломала человека, — Исигуро и Арпман.",
        icon: Eye,
        bookSlugs: [
          "ya-nikogda-ne-znavshaya-muzhchin-zhaklin-arpman",
          "ne-otpuskay-menya-kadzuo-isiguro",
        ],
      },
    ],
    startRoutes: [
      {
        id: "space-start",
        title: "Большой космос",
        hint: "Эпические циклы и выживание",
        bookSlugs: [
          "aloe-vosstanie-pirs-braun",
          "zolotoy-syn-pirs-braun",
          "marsianin-endi-veyer",
        ],
      },
      {
        id: "time-start",
        title: "Время и альтернативы",
        hint: "Камерные истории о выборе",
        bookSlugs: [
          "temnaya-materiya-bleyk-krauch",
          "ministerstvo-vremeni-kaliane-bredli",
          "ne-otpuskay-menya-kadzuo-isiguro",
        ],
      },
    ],
    editorial: {
      title: "Каким бывает научная фантастика",
      paragraphs: [
        "Научная фантастика — книги о том, что будет с людьми, когда технологии изменят мир: космические империи и выживание на других планетах, путешествия во времени и параллельные миры, игры, в которых герои застревают всерьёз, и антиутопии, где будущее уже наступило и в нём неуютно.",
        "Читатели приходят в жанр за идеями и темпом: за большой космической оперой на выходные, за камерной историей о времени и памяти или за литRPG-приключением, где герой качается от уровня к уровню. Поэтому на этой странице книги собраны по тропам, а рейтинг подскажет, с чего начать.",
      ],
    },
    faq: [
      {
        q: "С какой книги начать научную фантастику?",
        a: "С «Марсианина» Энди Вейера — это жёсткий научный триллер про выживание на Марсе, который читается как приключение. Если хочется размаха — с «Восстания» Пирса Брауна, первой книги цикла «Красное восстание».",
      },
      {
        q: "Что такое литRPG?",
        a: "Жанр, где герой живёт в игровой реальности с уровнями, характеристиками и квестами. В подборке это серия Мэтта Диннимана про Карла: попавший в подземелье игрок качается от тома к тому.",
      },
      {
        q: "Чем научная фантастика отличается от фэнтези?",
        a: "Фэнтези работает с магией и мифом, научная фантастика — с технологиями и наукой, даже если они вымышлены. Граница условная: «Министерство времени» и «Тёмная материя» скорее про физику и последствия выбора, чем про заклинания.",
      },
      {
        q: "Как формируется рейтинг книг на BookStrata?",
        a: "Рейтинг складывается только из оценок читателей — оценка редакции в него не входит. Не согласны — отметьте прочитанное, составьте свою версию подборки и поделитесь ей.",
      },
    ],
  },
  "young-adult": {
    lead: "Ведьмы, призраки, академии и тёмные тайны — книги для тех, кто вырос, но вкус к волшебству не потерял.",
    seoTitle: "Young Adult — лучшие книги для подростков и рейтинг читателей",
    seoDescription: "Лучшие книги Young Adult по рейтингу читателей BookStrata: ведьмы и магия, призраки и тайны, тёмные академии и истории взросления.",
    tropes: [
      {
        id: "witches-ya",
        title: "Ведьмы",
        hint: "Магия и первые испытания",
        description: "Юные ведьмы и магические школы: сила, за которую приходится отвечать.",
        icon: Sparkles,
        bookSlugs: [
          "takaya-vedma-sara-henning",
          "svyazannye-kornyami-margaret-ouen",
          "utopit-vedmu-lindsi-olsson",
          "ugli-magii-ketrin-beykvell",
        ],
      },
      {
        id: "ghosts-mysteries",
        title: "Призраки и тайны",
        hint: "Не всё можно объяснить",
        description: "Призраки, пропавшие люди и дома с секретами — мистика рядом с обычной жизнью.",
        icon: Ghost,
        bookSlugs: [
          "vse-ee-prizraki-sintiya-prit",
          "kak-ne-otremontirovat-dom-s-privideniyami-dzhenni-hou",
          "evi-i-ee-nochnye-koshmary-francheska-zappia",
          "kuda-uhodyat-propavshie-devushki-kodi-keplinger",
        ],
      },
      {
        id: "dark-ya",
        title: "Тёмный YA",
        hint: "Месть, яд и цена силы",
        description: "Мрачные истории взросления: опасные сделки, яды и выбор без безопасного выхода.",
        icon: Moon,
        bookSlugs: [
          "plata-za-ad-lora-bet-dzhonson",
          "yad-i-mest-mikayla-bridzh",
          "bessmertnyj-dzhuliya-kagava",
          "bronya-dlya-lzhetsov-grouv",
        ],
      },
    ],
    startRoutes: [
      {
        id: "witches-start",
        title: "Ведьмы и магия",
        hint: "Три книги о юных ведьмах",
        bookSlugs: [
          "takaya-vedma-sara-henning",
          "svyazannye-kornyami-margaret-ouen",
          "utopit-vedmu-lindsi-olsson",
        ],
      },
      {
        id: "ghosts-start",
        title: "Тайны и призраки",
        hint: "Мистика ближе, чем кажется",
        bookSlugs: [
          "vse-ee-prizraki-sintiya-prit",
          "evi-i-ee-nochnye-koshmary-francheska-zappia",
          "kuda-uhodyat-propavshie-devushki-kodi-keplinger",
        ],
      },
    ],
    editorial: {
      title: "Что такое Young Adult",
      paragraphs: [
        "Young Adult — литература о взрослении: первые решения, первая любовь, собственный голос против правил взрослых. Магия, призраки и академии в этих книгах — не декорации, а язык, на котором подростки говорят о страхах, дружбе и о том, кто они есть на самом деле.",
        "Читатели приходят за историями, где герои примерно их ровесники и проблемы настоящие, даже если вокруг летают метлы и живут призраки. Поэтому на этой странице книги собраны по тропам, а рейтинг подскажет, с какой начать.",
      ],
    },
    faq: [
      {
        q: "Young Adult — это только для подростков?",
        a: "Нет. Жанр назван по героям, а не по читателям: взрослым тоже заходят истории взросления, магии и тайн. Сильные YA-книги читаются в любом возрасте — там честные эмоции и плотные сюжеты.",
      },
      {
        q: "С чего начать знакомство с жанром?",
        a: "С троп «Ведьмы» или «Призраки и тайны» на этой странице: там книги с самой понятной завязкой. В блоке «С чего начать» — короткие маршруты на вечер-два.",
      },
      {
        q: "Чем YA отличается от детского фэнтези?",
        a: "Темы взрослее: вместо борьбы добра и зла — поиск себя, одиночество, ответственность и последствия выбора. Магии и волшебства хватает, но герои расплачиваются за поступки по-взрослому.",
      },
      {
        q: "Как формируется рейтинг книг на BookStrata?",
        a: "Рейтинг складывается только из оценок читателей — оценка редакции в него не входит. Не согласны — отметьте прочитанное, составьте свою версию подборки и поделитесь ей.",
      },
    ],
  },
  "russian-classics": {
    lead: "От Пушкина и Гоголя до Булгакова и Шаламова — русская классика, с которой стоит познакомиться каждому.",
    seoTitle: "Русская классика — лучшие книги и рейтинг читателей",
    seoDescription: "Лучшие книги русской классики по рейтингу читателей BookStrata: Пушкин, Толстой и Достоевский, Булгаков, Чехов, сатира и проза о войне.",
    tropes: [
      {
        id: "pushkin",
        title: "Пушкин",
        hint: "Сказки, повести и Онегин",
        description: "Александр Сергеевич: от «Евгения Онегина» до сказок, которые читают с детства.",
        icon: Feather,
        bookSlugs: [
          "baryshnya-krestyanka-aleksandr-pushkin",
          "evgeniy-onegin-roman-v-stikhakh-aleksandr-pushkin",
          "povesti-belkina-aleksandr-pushkin",
          "skazka-o-rybake-i-rybke-aleksandr-pushkin",
        ],
      },
      {
        id: "dostoevsky",
        title: "Достоевский",
        hint: "Виновны все — или никто",
        description: "Главный спор русской мысли: вина, вера и свобода человека.",
        icon: Brain,
        bookSlugs: [
          "besy-fyodor-dostoevskiy",
          "bratya-karamazovy-fedor-dostoevskiy",
          "igrok-fyodor-dostoevskiy",
          "idiot-fedor-dostoevskiy",
          "prestuplenie-i-nakazanie-fedor-dostoevskiy",
          "unizhennye-i-oskorblennye-fyodor-dostoevskiy",
        ],
      },
      {
        id: "tolstoy",
        title: "Толстой",
        hint: "Любовь, война и поиск истины",
        description: "Эпопеи и поздняя проза Льва Толстого — от «Войны и мира» до «Смерти Ивана Ильича».",
        icon: BookOpen,
        bookSlugs: [
          "anna-karenina-lev-tolstoy",
          "voskresenie-lev-tolstoy",
          "smert-ivana-ilyicha-lev-tolstoy",
        ],
      },
      {
        id: "bulgakov",
        title: "Булгаков",
        hint: "Москва, мистика и совесть",
        description: "Мастер и Маргарита, Собачье сердце и записки юного врача — Булгаков во всех ипостасях.",
        icon: Moon,
        bookSlugs: [
          "master-i-margarita-mikhail-bulgakov",
          "sobache-serdtse-mikhail-bulgakov",
          "morfij-mikhail-bulgakov",
          "zapiski-yunogo-vracha-sbornik-mikhail-bulgakov",
        ],
      },
      {
        id: "war-prose",
        title: "Война в русской прозе",
        hint: "Фронт, тыл и память",
        description: "Книги о войне, которые невозможно забыть: от Васильева до Шаламова.",
        icon: Swords,
        bookSlugs: [
          "a-zori-zdes-tikhie-boris-vasilev",
          "zhivye-i-mertvye-konstantin-simonov",
          "sudba-cheloveka-mikhail-sholokhov",
          "povest-o-nastoyashchem-cheloveke-boris-polevoy",
          "babiy-yar-anatoliy-kuznetsov",
        ],
      },
      {
        id: "satire",
        title: "Сатира и юмор",
        hint: "Смех сквозь слёзы",
        description: "Ильф и Петров, Салтыков-Щедрин и другие: русская сатира, которая бьёт точно до сих пор.",
        icon: Laugh,
        bookSlugs: [
          "dvenadtsat-stulev-ilya-ilf-evgeniy-petrov",
          "zolotoy-telyonok-ilya-ilf-evgeniy-petrov",
          "odnoetazhnaya-amerika-ilya-ilf-evgeniy-petrov",
          "gospoda-golovlevy-mikhail-saltykov-shchedrin",
        ],
      },
    ],
    startRoutes: [
      {
        id: "russian-start",
        title: "Русская классика с нуля",
        hint: "Три книги — и вы внутри разговора",
        bookSlugs: [
          "prestuplenie-i-nakazanie-fedor-dostoevskiy",
          "evgeniy-onegin-roman-v-stikhakh-aleksandr-pushkin",
          "master-i-margarita-mikhail-bulgakov",
        ],
      },
      {
        id: "war-start",
        title: "Война и люди",
        hint: "Проза, которую нельзя забыть",
        bookSlugs: [
          "a-zori-zdes-tikhie-boris-vasilev",
          "sudba-cheloveka-mikhail-sholokhov",
          "zhivye-i-mertvye-konstantin-simonov",
        ],
      },
      {
        id: "bulgakov-start",
        title: "Весь Булгаков за три книги",
        hint: "Романы и повести мастера",
        bookSlugs: [
          "master-i-margarita-mikhail-bulgakov",
          "sobache-serdtse-mikhail-bulgakov",
          "morfij-mikhail-bulgakov",
        ],
      },
    ],
    editorial: {
      title: "Почему русская классика жива спустя сто лет",
      paragraphs: [
        "Русская классика XIX века задала вопросы, на которые до сих пор нет ответов: что делать с совестью, верой, властью и любовью. Толстой и Достоевский спорят до сих пор — и каждый читатель оказывается судьёй в этом споре. А проза XX века добавила свой голос: Булгаков о Москве и совести, Шаламов о лагере, рассказы о войне, которые нельзя забыть.",
        "Читатели возвращаются к русской классике из школы, из интереса к истории страны и просто потому, что эти книги не отпускают. Поэтому на этой странице они собраны по авторам и темам, а рейтинг подскажет, с какой начать именно вам.",
      ],
    },
    faq: [
      {
        q: "С какой книги начать русскую классику?",
        a: "С короткой и сильной: «Преступление и наказание» читается как детектив о совести, «Евгений Онегин» — лёгкий вход в стихах, «Собачье сердце» Булгакова — короткий и смешной текст. В блоке «С чего начать» — маршруты под разные цели.",
      },
      {
        q: "Что читать после школьной программы?",
        a: "То, что в школе проходили мимо: «Мастера и Маргариту» Булгакова целиком (в школе часто сокращают), «Идиота» Достоевского и рассказы Чехова. Они рядом в тропах этой страницы.",
      },
      {
        q: "Чем русская классика отличается от мировой?",
        a: "Глубиной психологического и философского спора: герои русской классики постоянно ищут смысл жизни, Бога и справедливость — и не находят простых ответов. Поэтому эти книги перечитывают в разные годы жизни и понимают по-разному.",
      },
      {
        q: "Как формируется рейтинг книг на BookStrata?",
        a: "Рейтинг складывается только из оценок читателей — оценка редакции в него не входит. Не согласны — отметьте прочитанное, составьте свою версию подборки и поделитесь ей.",
      },
    ],
  },
  myths: {
    lead: "Сказки, волшебные миры и истории про друзей — книги, с которых начинается читательская жизнь.",
    seoTitle: "Сказки и мифы — лучшие детские книги и рейтинг читателей",
    seoDescription: "Лучшие сказки и волшебные истории по рейтингу читателей BookStrata: классические сказки, волшебные миры, истории про зверей и друзей для детей и взрослых.",
    tropes: [
      {
        id: "fairy-tales",
        title: "Сказки",
        hint: "Добро, чудеса и волшебные предметы",
        description: "Классические сказки: Буратино, Изумрудный город и другие истории, знакомые с детства.",
        icon: Sparkles,
        bookSlugs: [
          "zolotoj-klyuchik-ili-priklyucheniya-buratino-aleksej-tolstoj",
          "volshebnik-izumrudnogo-goroda-aleksandr-volkov",
          "starik-khottabych-lazar-lagin",
          "korolevstvo-krivyh-zerkal-vitalij-gubarev",
        ],
      },
      {
        id: "magical-worlds",
        title: "Волшебные миры",
        hint: "Дороги в Страну чудес",
        description: "Большие волшебные миры, в которые проваливаются через шкафы, норы кроликов и карты сокровищ.",
        icon: Map,
        bookSlugs: [
          "alisa-v-strane-chudes-lyuis-kerroll",
          "hobbit-ili-tuda-i-obratno-dzhon-r-r-tolkin",
          "hroniki-narnii-klajv-stejplz-lyuis",
          "chasodei-natalya-shcherba",
          "severnoe-siyanie-filip-pulman",
        ],
      },
      {
        id: "animal-friends",
        title: "Звери и друзья",
        hint: "Дружба и тёплые истории",
        description: "Истории про зверей, друзей и тех, кто умеет ждать и помогать.",
        icon: Rabbit,
        bookSlugs: [
          "vinni-puh-alan-miln",
          "pautinka-sharlotty-elvin-bruks-uajt",
          "dikij-robot-piter-braun",
          "udivitelnoe-puteshestvie-krolika-edvarda-kejt-dikamillo",
          "mumi-seriya-tuve-yansson",
        ],
      },
      {
        id: "school-kids",
        title: "Школьники и будни",
        hint: "Обычная жизнь, которая не бывает скучной",
        description: "Рассказы про детей и их будни: школа, друзья и маленькие подвиги каждый день.",
        icon: Backpack,
        bookSlugs: [
          "deniskiny-rasskazy-viktor-dragunskij",
          "manyunya-narine-abgaryan",
          "vse-vse-vse-o-vite-asya-petrova",
          "vremya-vsegda-horoshee-andrej-zhvalevskij-evgeniya-pasternak",
          "priklyucheniya-neznajki-i-ego-druzej-nikolaj-nosov",
        ],
      },
    ],
    startRoutes: [
      {
        id: "tales-start",
        title: "Сказки на все времена",
        hint: "Три книги для первого чтения",
        bookSlugs: [
          "zolotoj-klyuchik-ili-priklyucheniya-buratino-aleksej-tolstoj",
          "volshebnik-izumrudnogo-goroda-aleksandr-volkov",
          "malenkij-princ-antuan-de-sent-ekzyuperi",
        ],
      },
      {
        id: "worlds-start",
        title: "Волшебные миры",
        hint: "Приключения, в которые проваливаешься",
        bookSlugs: [
          "alisa-v-strane-chudes-lyuis-kerroll",
          "hobbit-ili-tuda-i-obratno-dzhon-r-r-tolkin",
          "hroniki-narnii-klajv-stejplz-lyuis",
        ],
      },
      {
        id: "friends-start",
        title: "Тёплые истории про друзей",
        hint: "Для чтения на ночь и не только",
        bookSlugs: [
          "vinni-puh-alan-miln",
          "malysh-i-karlson-kotoryj-zhivyot-na-kryshe-astrid-lindgren",
          "mumi-seriya-tuve-yansson",
        ],
      },
    ],
    editorial: {
      title: "Зачем взрослым и детям сказки",
      paragraphs: [
        "Сказки — первый жанр в жизни каждого читателя: здесь добро побеждает почти всегда, чудеса случаются по правилам, а герои находят друзей и дорогу домой. «Алиса в Стране чудес», «Хоббит», «Хроники Нарнии» и «Маленький принц» читают в детстве, а потом перечитывают взрослыми — и находят новые смыслы.",
        "Читатели ищут здесь разное: короткие сказки на вечер, большие волшебные миры для чтения вслух по главам и тёплые истории про зверей и друзей. Поэтому на этой странице книги собраны по тропам, а рейтинг подскажет, с какой начать.",
      ],
    },
    faq: [
      {
        q: "С какой сказки начать читать ребёнку?",
        a: "С короткой и доброй: «Винни-Пух», «Муми-серия» или «Маленький принц» для вечернего чтения. В блоке «С чего начать» ниже — маршруты под возраст и настроение.",
      },
      {
        q: "«Хроники Нарнии» и «Властелин колец» — это детский жанр?",
        a: "Обе серии Толкина и Льюиса читают и дети, и взрослые: за приключениями там спрятаны философия, мифология и поколенческий разговор. «Хоббит» — вход для младших, «Властелин колец» — уже серьёзное чтение.",
      },
      {
        q: "Что почитать, если ребёнок любит животных?",
        a: "Истории про зверей и дружбу: «Паутинка Шарлотты», «Дикий робот», «Винни-Пух». Они собраны в тропе «Звери и друзья» на этой странице.",
      },
      {
        q: "Как формируется рейтинг книг на BookStrata?",
        a: "Рейтинг складывается только из оценок читателей — оценка редакции в него не входит. Не согласны — отметьте прочитанное, составьте свою версию подборки и поделитесь ей.",
      },
    ],
  },
  japanese: {
    lead: "От «Повести о Гэндзи» до Мураками и современной прозы — японская литература во всём её многообразии.",
    seoTitle: "Японская литература — лучшие книги и рейтинг читателей",
    seoDescription: "Лучшие книги японской литературы по рейтингу читателей BookStrata: классика Японии, современная проза, женщины в японской прозе, тёмные истории и фантастика.",
    tropes: [
      {
        id: "women-prose",
        title: "Женщины в японской прозе",
        hint: "Взгляд изнутри",
        description: "Женские голоса японской литературы: от классиков до современниц.",
        icon: Flower2,
        bookSlugs: [
          "maski-fumiko-enti",
          "melkiy-sneg-dzyunitiro-tanidzaki",
          "krugi-na-vode-antologiya-sovremennoj-zhenskoj-prozy-yaponii-kollektiv-avtorov",
          "sverstniki-povesti-higuti-itiyo",
          "portret-damy-s-zhemchugami-kan-kikuti",
          "shest-rasskazov-fumiko-hayasi",
        ],
      },
      {
        id: "classic-japan",
        title: "Классика Японии",
        hint: "От Гэндзи до Кавабаты",
        description: "Книги, с которых началась и которыми продолжается японская классическая проза.",
        icon: BookOpen,
        bookSlugs: [
          "povest-o-gendzi-murasaki-sikibu",
          "kokoro-natsume-soseki",
          "sansiro-zatem-vrata-natsume-soseki",
          "novelly-ixara-sajkaku",
          "rasskazy-na-ladoni-yasunari-kavabata",
          "tysyachekrylyy-zhuravl-snezhnaya-strana-yasunari-kavabata",
        ],
      },
      {
        id: "modern-japan",
        title: "Современная Япония",
        hint: "Города, одиночество, тишина",
        description: "Современная японская проза: мегаполисы, память и люди, которые ищут своё место.",
        icon: Building2,
        bookSlugs: [
          "norvezhskiy-les-haruki-murakami",
          "politsiya-pamyati-yoko-ogava",
          "chelovek-kombini-sayaka-murata",
          "parazity-ryu-murakami",
        ],
      },
      {
        id: "dark-japan",
        title: "Тёмная Япония",
        hint: "Преступления и тьма",
        description: "Мрачная сторона японской прозы: триллеры, исповеди и книги о вере в огне.",
        icon: Moon,
        bookSlugs: [
          "aut-natsuo-kirino",
          "ispoved-nepolnotsennogo-cheloveka-osamu-dadzai",
          "molchanie-syusaku-endo",
          "dogra-magra-kyusaku-yumeno",
        ],
      },
      {
        id: "scifi-japan",
        title: "Фантастика и антиутопии",
        hint: "Гибель драконов и пустые зоны",
        description: "Японская фантастика: катастрофы, антиутопии и миры на грани.",
        icon: Rocket,
        bookSlugs: [
          "gibel-drakona-sakyo-komatsu",
          "gordiev-uzel-takayuki-tatsumi",
          "politsiya-pamyati-yoko-ogava",
          "zona-pustoty-hirosi-noma",
        ],
      },
    ],
    startRoutes: [
      {
        id: "classic-start",
        title: "Японская классика",
        hint: "Три книги для первого знакомства",
        bookSlugs: [
          "povest-o-gendzi-murasaki-sikibu",
          "kokoro-natsume-soseki",
          "melkiy-sneg-dzyunitiro-tanidzaki",
        ],
      },
      {
        id: "modern-start",
        title: "Современная Япония",
        hint: "Книги, которые сейчас читает мир",
        bookSlugs: [
          "norvezhskiy-les-haruki-murakami",
          "politsiya-pamyati-yoko-ogava",
          "chelovek-kombini-sayaka-murata",
        ],
      },
      {
        id: "dark-start",
        title: "Тёмная сторона",
        hint: "Сильные и мрачные истории",
        bookSlugs: [
          "aut-natsuo-kirino",
          "ispoved-nepolnotsennogo-cheloveka-osamu-dadzai",
          "molchanie-syusaku-endo",
        ],
      },
    ],
    editorial: {
      title: "Какая она — японская проза",
      paragraphs: [
        "Японская литература — от первого в мире романа «Повесть о Гэндзи» до современных авторов, которых читает весь мир. В ней уживаются сдержанная классика Нацумэ Сосэки и Кавабаты, острая современная проза, тёмные триллеры Кирино и Мураками, фантастика и антиутопии — и особый взгляд на одиночество, память и тишину.",
        "Читатели приходят за разным: за классикой, которую изучают в университетах, за современной прозой, за мрачными историями или за тихими книгами о повседневности. Поэтому на этой странице книги собраны по темам, а рейтинг подскажет, с какой начать.",
      ],
    },
    faq: [
      {
        q: "С какой японской книги начать?",
        a: "С «Норвежского леса» Мураками, если хочется современной прозы, или с «Кокоро» Нацумэ Сосэки для классики. В блоке «С чего начать» выше — три маршрута под разные вкусы.",
      },
      {
        q: "«Повесть о Гэндзи» правда первый роман в истории?",
        a: "Её автор Мурасаки Сикибу написала произведение около XI века при дворе японских императоров — за столетия до европейского романа. Текст плотный и неспешный, но именно с него принято отсчитывать историю прозы.",
      },
      {
        q: "Чем современная японская проза отличается от классики?",
        a: "Классика Сосэки и Кавабаты ценит недосказанность и внимание к деталям. Современные авторы — Мураками, Огава, Мурата — добавляют урбанистику, сюрреализм и острые социальные темы, но сохраняют фирменную сдержанность тона.",
      },
      {
        q: "Как формируется рейтинг книг на BookStrata?",
        a: "Рейтинг складывается только из оценок читателей — оценка редакции в него не входит. Не согласны — отметьте прочитанное, составьте свою версию подборки и поделитесь ей.",
      },
    ],
  },
  fiction: {
    lead: "Зимние и рождественские истории: уют, праздники и немного волшебства — выбирайте по тропу или по рейтингу читателей.",
    seoTitle: "Художественная проза — уютные зимние и рождественские книги",
    seoDescription: "Уютная художественная проза по рейтингу читателей BookStrata: рождественские романы, зимние сказки, тёплые истории у ёлки и классика Диккенса.",
    tropes: [
      {
        id: "christmas-romance",
        title: "Рождественские романы",
        hint: "Любовь под снегопадом",
        description: "Современные рождественские ромкомы: книжные магазины, снежные города и случайные встречи.",
        icon: Sparkles,
        bookSlugs: [
          "duh-rozhdestva-bk-borison",
          "motiv-omely-hloya-lieze",
          "rozhdestvenskiy-knizhnyy-magazin-dzhenni-kolgan",
          "rozhdestvenskiy-obmen-meggi-noks",
          "polnoch-v-rozhdestvenskom-knizhnom-magazine-dzhenni-kolgan",
          "novyy-god-s-asey-lavrinovich",
        ],
      },
      {
        id: "winter-classics",
        title: "Зима и Рождество",
        hint: "Классика зимних вечеров",
        description: "Диккенс и истории о зиме: от «Рождественской песни» до снежных сказок.",
        icon: BookOpen,
        bookSlugs: [
          "rozhdestvenskaya-pesn-v-proze-charlz-dikkens",
          "zagrobnaya-zhizn-holli-cheyz-sintiya-hend",
          "pust-idet-sneg-dzhon-grin-morin-dzhonson-loren-mirakl",
          "snezhnaya-devochka-eovin-ayvi",
        ],
      },
      {
        id: "cozy-winter",
        title: "Уют у ёлки",
        hint: "Тёплые истории на вечер",
        description: "Спокойные зимние романы для чтения под пледом и с какао.",
        icon: Coffee,
        bookSlugs: [
          "ferma-lavlayt-b-k-borison",
          "odin-den-v-dekabre-dzhozi-silver",
          "v-prazdnichnom-vostorge-kristina-loren",
          "spasti-rozhdestvo-lyusi-skour",
        ],
      },
    ],
    startRoutes: [
      {
        id: "christmas-marathon",
        title: "Рождественский марафон",
        hint: "Классика и современность за три вечера",
        bookSlugs: [
          "rozhdestvenskaya-pesn-v-proze-charlz-dikkens",
          "duh-rozhdestva-bk-borison",
          "odin-den-v-dekabre-dzhozi-silver",
        ],
      },
      {
        id: "cozy-start",
        title: "Уютная зима",
        hint: "Спокойное чтение без суеты",
        bookSlugs: [
          "ferma-lavlayt-b-k-borison",
          "medved-i-solovey-ketrin-arden",
          "snezhnaya-devochka-eovin-ayvi",
        ],
      },
    ],
    editorial: {
      title: "Какая проза собрана в этой подборке",
      paragraphs: [
        "В этой подборке — художественная проза для тёмных вечеров: рождественские романы, зимние сказки и уютные истории о любви, чудесах и втором шансе под бой курантов. Диккенс с «Рождественской песнью», современные ромкомы про книжные магазины и снежные города — все они про одно: праздник как повод начать сначала.",
        "Читатели возвращаются к этим книгам каждый декабрь — и именно поэтому рейтинг здесь особенно честный: книги, которые перечитывают каждое Рождество, поднимаются выше случайных. Выбирайте по тропу или по списку «С чего начать» ниже.",
      ],
    },
    faq: [
      {
        q: "Почему в «Художественной прозе» зимние книги?",
        a: "Подборка собрана вокруг зимних и рождественских историй — самого читаемого сезона художественной прозы. Здесь и классика Диккенса, и современные уютные романы: если хочется именно зимнего настроения, это сюда.",
      },
      {
        q: "С какой книги начать рождественское чтение?",
        a: "С «Рождественской песни в прозе» Диккенса — короткой классики жанра. Или с современного ромкома из тропы «Рождественские романы» — там книги полегче и послаще.",
      },
      {
        q: "Эти книги только про Рождество?",
        a: "Не только: здесь есть и зимняя сказка «Снежная девочка», и фэнтези Арден про снежный лес, и истории про Новый год. Общее у них — зима, уют и надежда на чудо.",
      },
      {
        q: "Как формируется рейтинг книг на BookStrata?",
        a: "Рейтинг складывается только из оценок читателей — оценка редакции в него не входит. Не согласны — отметьте прочитанное, составьте свою версию подборки и поделитесь ей.",
      },
    ],
  },
  cyberpunk: {
    lead: "Нейромант, виртуальные миры и города будущего — классика киберпанка и истории о разуме и машинах.",
    seoTitle: "Киберпанк — лучшие книги жанра и рейтинг читателей",
    seoDescription: "Лучшие книги киберпанка по рейтингу читателей BookStrata: классика жанра, виртуальные миры, города будущего, хакеры и постчеловечество.",
    tropes: [
      {
        id: "classics-cyberpunk",
        title: "Классика киберпанка",
        hint: "С чего всё началось",
        description: "Основатели жанра: Гибсон, Стивенсон, Стерлинг и Варли — книги, задавшие канон.",
        icon: Cpu,
        bookSlugs: [
          "nejromant-uilyam-gibson",
          "lavina-nil-stivenson",
          "almaznyy-vek-nil-stivenson",
          "kriptonomikon-nil-stivenson",
          "raspad-bryus-sterling",
          "blyuz-ayrontauna-dzhon-varli",
        ],
      },
      {
        id: "virtual-worlds",
        title: "Виртуальные миры",
        hint: "Игры, симуляции, другая жизнь",
        description: "Истории о виртуальных реальностях, где граница с настоящей жизнью стирается.",
        icon: Bot,
        bookSlugs: [
          "virus-reamde-nil-stivenson",
          "padenie-ili-dodzh-v-adu-nil-stivenson",
          "schaste-tm-zhan-bare",
          "vzlomannye-nebesa-el-robertson",
        ],
      },
      {
        id: "future-cities",
        title: "Города будущего",
        hint: "Мегаполисы и корпорации",
        description: "Города грядущего: перенаселение, корпорации и технологии, меняющие человека.",
        icon: Building2,
        bookSlugs: [
          "lavina-nil-stivenson",
          "almaznyy-vek-nil-stivenson",
          "chernaya-tetralogiya-vsem-stoyat-na-zanzibar-dzhon-branner",
          "kogda-gravitatsiya-slabeet-dzhordzh-alek-effindzher",
        ],
      },
    ],
    startRoutes: [
      {
        id: "classics-start",
        title: "Классика с нуля",
        hint: "Три романа, с которых начался жанр",
        bookSlugs: [
          "nejromant-uilyam-gibson",
          "lavina-nil-stivenson",
          "almaznyy-vek-nil-stivenson",
        ],
      },
      {
        id: "virtual-start",
        title: "Виртуальные миры",
        hint: "Игры и симуляции, в которых живут по-настоящему",
        bookSlugs: [
          "virus-reamde-nil-stivenson",
          "padenie-ili-dodzh-v-adu-nil-stivenson",
          "schaste-tm-zhan-bare",
        ],
      },
    ],
    editorial: {
      title: "Чем живёт киберпанк",
      paragraphs: [
        "Киберпанк родился из страха и очарования технологиями: нейроинтерфейсы, виртуальные реальности, мегаполисы корпораций и люди, которые торгуют памятью и телом. «Нейромант» Гибсона придумал матрицу раньше фильмов, «Лавина» Стивенсона — метавселенную, а «Алмазный век» — нанотех будущего, которое уже почти наступило.",
        "Читатели приходят в жанр за атмосферой: неоновые улицы, хакеры против корпораций, вопросы о том, где заканчивается человек и начинается машина. Поэтому на этой странице книги собраны по тропам, а рейтинг подскажет, с какой начать.",
      ],
    },
    faq: [
      {
        q: "С какой книги начать киберпанк?",
        a: "С «Нейроманта» Уильяма Гибсона — книги, с которой жанр начался. Она плотная и непростая; если хочется полегче — с «Лавины» Нила Стивенсона. В блоке «С чего начать» ниже — оба маршрута.",
      },
      {
        q: "Чем киберпанк отличается от обычной научной фантастики?",
        a: "Фокусом: киберпанк смотрит в будущее через технологии и корпорации — хакеры, виртуальные миры, импланты и неравенство. Космические оперы больше про звёзды и цивилизации, киберпанк — про улицы, сети и цену прогресса для человека.",
      },
      {
        q: "Нужно ли читать книги по порядку?",
        a: "У Гибсона и Стивенсона романы в основном самостоятельные, кроме циклов внутри. «Нейромант», «Лавина» и «Алмазный век» можно читать в любом порядке — миры разные, темы общие.",
      },
      {
        q: "Как формируется рейтинг книг на BookStrata?",
        a: "Рейтинг складывается только из оценок читателей — оценка редакции в него не входит. Не согласны — отметьте прочитанное, составьте свою версию подборки и поделитесь ей.",
      },
    ],
  },
};
