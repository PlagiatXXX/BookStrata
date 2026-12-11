// Редакционный контент хабов жанров (/topics/:slug): лид, SEO, тропы,
// текст о жанре, FAQ. Единственное место текстов хаба.
// Необязателен для жанра: если ключа нет, страница работает по-старому
// (лид из CATEGORY_SEO), а блоки на данных (топ, авторы, карта) —
// появляются автоматически по мере накопления данных в БД.
import {
  Brain,
  Coffee,
  Crown,
  Flame,
  Footprints,
  GraduationCap,
  Home,
  Hourglass,
  Lock,
  Mountain,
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
        a: "Рейтинг складывается из оценок читателей и оценки редакции. Не согласны — отметьте прочитанное, составьте свою версию подборки и поделитесь ей.",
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
        a: "Рейтинг складывается из оценок читателей и оценки редакции. Не согласны — отметьте прочитанное, составьте свою версию подборки и поделитесь ей.",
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
        a: "Рейтинг складывается из оценок читателей и оценки редакции. Не согласны — отметьте прочитанное, составьте свою версию подборки и поделитесь ей.",
      },
    ],
  },
};
