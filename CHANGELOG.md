# Changelog

## Unreleased

### Ревью 25.12: §7–§8 — кандидаты, резерв карточек, оглавление и косинус

* **№19, №22 — лимит до расчёта релевантности убран.** Оба списка («Другие книги
  автора» и «Похожие книги») читают кандидатов порциями по 200 до потолка 2000
  (`candidateScan`), а не «первые 60». Продолжение цикла и самая близкая по тегам
  книга больше не выпадают из-за физического порядка записей.
* **№19 — сравнение шкал.** Процент BookMatch делится на 100 перед сравнением с
  тематической близостью 0–1, иначе 60 % несравнимы с 0,6.
* **№20 — резерв под альтернативы BookMatch.** Сервер отдаёт 15 похожих книг
  (12 + 3 под альтернативы), сетка по-прежнему раскрывается 4 → 8 → 12, а кнопка
  «Показать ещё» исчезает на 12-й карточке, даже если кандидатов больше.
* **№21 — оглавление и раздел смотрят на одно состояние.** Пункт «Похожие книги»
  строится по уже отфильтрованному списку, состояние сетки поднято в страницу
  варианта B; в обоих вариантах проверяется, что у каждого пункта оглавления
  ровно одна цель в DOM.
* **№23 — косинус по уникальным тегам.** Повтор тега больше не раздувает меру
  выше единицы: `setCosine(["роман","роман"], ["роман"]) === 1`.
* **№24 — восстановлено покрытие.** Вернулся тест публичности
  tierLists/collections/celebrities; проверки, ушедшие в новые модули, перечислены
  в отчёте по замечанию.

### §8: похожие книги — критерии, приоритет непрочитанным и раскрытие 4→12

* **Новый модуль** `backend/src/modules/books/similarBooks.service.ts`: теги и
  жанр сравниваются косинусной мерой, совместимость BookMatch — настоящий
  процент по ДНК. Веса: с ДНК 40/20/40, без ДНК 2/3 и 1/3; недоступный критерий
  перераспределяет вес пропорционально, а не обнуляет балл.
* **Исключения:** текущая книга, книги того же автора и того же цикла. Кандидат
  без тегов и без жанров не участвует; если у самой книги нет ни тегов, ни
  жанра, раздел скрывается целиком (`hidden`).
* **Порядок:** непрочитанные выше прочитанных и брошенных; внутри — сходство,
  затем рейтинг сообщества, число оценок и название. Итоговый балл сортировки
  никогда не показывается как процент BookMatch.
* **Общие теги:** до трёх под карточкой в обоих вариантах — объяснение подборки
  доступно и гостю.
* **Раскрытие:** сначала 4 книги, «Показать ещё 4 книги» до 12, сворачивание до
  первых четырёх. Показанные альтернативы BookMatch выпадают из подборки,
  заменяясь следующими по порядку, а глубина раскрытия при пересчёте
  совместимости сохраняется (стор `alternativesShown`).

### §7: порядок «Других книг автора»

* **Новый модуль** `backend/src/modules/books/authorBooks.service.ts` считает
  порядок карточек и отдаёт `otherBooksByAuthor` вместе с `otherBooksByAuthorTotal`.
* **Продолжение цикла** (точная следующая часть по `seriesId` + `seriesOrder`)
  всегда первое, независимо от полки; карточка получает бейдж «Продолжение».
* **Остальные места по полке:** нет в библиотеке и «Хочу прочитать» → «Читаю» →
  прочитанные и брошенные. Внутри группы с Книжным ДНК выше большая
  совместимость, без ДНК — близость по жанру и тегам. Равенство разрешают
  рейтинг сообщества, число оценок и название по алфавиту.
* **Дубликаты** (одна и та же книга в каталоге) отсеиваются по названию и автору,
  текущая книга исключена. Карточек максимум четыре, при переполнении —
  ссылка «Все книги автора →» на `/authors/:slug`. Бейджи есть в обоих вариантах.
* **Процент BookMatch** на карточках считается на сервере по ДНК читателя:
  гостю и читателю без ДНК он не показывается, а не притворяется нулём.

### §5: альтернативы, индикатор и остатки словаря

* **Альтернативы по таблице §5:** при совпадении 75 %+ список других книг скрыт,
  55–74 % — свёрнут за кнопкой «Посмотреть альтернативы» (`book.match.alternatives`,
  `aria-expanded`), ниже — раскрыт сразу. Пустой ответ не оставляет висячую кнопку.
  Правило вынесено в `alternativesMode(score)` и общее для обоих вариантов.
* **Компактный индикатор** без расчёта больше не показывается: приглашение живёт
  в самом блоке BookMatch, чтобы на первом экране не было двух кнопок об одном.
  Подписи индикатора — «Книжное ДНК «архетип»» / «Настройка вручную», подсказка
  при наведении — «Совместимость с вашим Книжным ДНК».
* **Словарь:** в блоке и в варианте B остатки «совместимости» как названия
  заменены на BookMatch («BookMatch: {книга}», aria-label «BookMatch — подойдёт ли
  вам эта книга»), ссылки на профиль — «Книжное ДНК». Кнопка в варианте B —
  «★ Узнать своё Книжное ДНК», настройка под ДНК — «Настроить под настроение».

### §5: терминология BookMatch и спокойные подписи совместимости

* **Названия:** блок на странице книги представляется как «BookMatch» с
  заголовком «Подойдёт ли вам эта книга?»; читательский профиль называется
  «Книжное ДНК» (не «совместимость», не «билет», не «ДНК» без прилагательного).
* **Подписи уровней** переписаны на «вы» и без оценок читателя: «Идеально вам
  подходит», «Скорее всего, вам понравится», «Может вас заинтересовать»,
  «Возможно, не ваш формат», «Лучше отложить на потом». Громкие капс-подписи
  ДНК-страниц не менялись.
* **Нижний диапазон без красного:** на странице книги уровень ниже 35 % красится
  нейтрально (`neutral`), но бейдж на карточках рекомендаций остаётся красным —
  иначе книга выглядит «запрещённой». `MatchLevel` теперь несёт два цвета:
  `color` (индикатор) и `badgeColor` (бейдж).
* **Вход в блок:** без ДНК баннер предлагает два равноправных пути — основная
  кнопка «Узнать своё Книжное ДНК» (`cta.book.dna_block`) и вторичная
  «Настроить предпочтения вручную» (`cta.book.match_manual`), раскрывающая шкалы
  без регистрации. В варианте B та же вторая кнопка — «★ Узнать своё Книжное ДНК».

### Переработка страницы книги — фаза 1 (вариант A)

* **Рейтинг:** на странице книги выводится только оценка читателей; каталожная
  оценка (`Book.rating`) больше не показывается и не попадает в `aggregateRating`
  JSON-LD и в meta description. При нуле голосов — «Пока нет оценок», своя
  оценка до голосования — прочерк, слайдер стоит на 5,0 и оценкой не считается.
  Гость видит балл и приглашение войти без слайдера.
* **Полка:** разделённая кнопка в hero — «Хочу прочитать» добавляет статус,
  стрелка открывает меню только с «Хочу прочитать / Читаю / Прочёл» и
  «Убрать с полки». Счётчики статусов чтения не дублируют подписи.
* **Тир-листы:** кнопка «В тир-лист» / «В тир-листах: N» с рядами, «Без ряда»,
  созданием списка и переходом в редактор; свои тир-листы приходят вместе со
  страницей книги (`GET /api/books/:slug` → `myTierListMemberships`).
* **Оглавление:** липкая колонка на десктопе со своим скроллом, «Где читать»
  под оглавлением, подсветка активной секции; на мобильном — плавающая кнопка
  и панель снизу (Escape, фон, свайп, ловушка фокуса).
* **Совместимость:** индикатор BookMatch в hero — «Совместимость с ДНК «…» · NN%»
  либо «Совместимость по вашей настройке», без данных — «Узнать совместимость
  с вашим ДНК»; блок совместимости стоит выше глубокого разбора.
* **Выходные данные:** в мета-строке hero показан объём книги, в JSON-LD —
  `numberOfPages`. Подписи страницы обращаются к читателю на «вы».
* **API:** средний балл книги считается только по оценкам читателей
  (`overall: number | null`).

### Переработка страницы книги — фаза 2 (вариант B, Pulp-Comic)

* **Порядок:** гид → совместимость → контекст → смысловые блоки → герои →
  обсуждение → книги автора и похожие → тир-листы и подборки → CTA;
  блок совместимости поднят выше глубокого разбора, как в варианте A.
* **Тексты:** страница комикса обращается к читателю на «вы»; заголовок
  обсуждения — «Отзывы и обсуждение».
* **Hero:** индикатор совместимости вместо бейджа, объём книги в тикере
  рядом с жанром и тегами.
* **Полка и тир-листы:** разделённая кнопка с тремя статусами и «Убрать
  с полки»; меню показывает «В тир-листах: N», ряд книги или «Без ряда»
  и ведёт в редактор.
* **Чистка:** удалён неиспользуемый `BookMatchBadge`, из панели рейтинга
  убран устаревший `defaultRating`.
* **Оглавление:** как в варианте A — липкая колонка справа с активным пунктом
  и «Где читать» под ней, на смартфоне — плавающая кнопка и панель снизу;
  секции получили якоря. Гид переименован в «Стоит ли читать?», связанные
  блоки идут в порядке A: книги автора → похожие → тир-листы → подборки.

### Переработка страницы книги — фаза 3 (редакционные решения 23.12)

* **Рубрика «За страницами книги»:** «Погружение в контекст» переименовано,
  подзаголовок — «История создания, неожиданные детали и скрытые связи»
  (и заголовок, и пункт оглавления используют одно название). В `contextChain`
  появились источники факта и вид цитаты.
* **Первый факт в hero:** показывается полностью, под ним внутренняя ссылка
  «Ещё N фактов о книге ↓» со склонением; внизу первый факт не дублируется.
* **Источники:** под фактом и цитатой — раскрываемая подпись «Источник» /
  «Источники (2)» с названием, страницей и прямой ссылкой (новая вкладка,
  без рекламы). У каждого факта есть постоянная ссылка `#fact-N` и кнопка
  «Поделиться»; нажатие учитывается событием `fact_share_clicked`.
* **Цитата:** отдельный блок под рубрикой, вне последовательности фактов,
  с подписью по виду — из книги / посвящение автора / эпиграф · автор /
  имя автора · из интервью; лимит — шесть фактов плюс одна цитата.
* **Политика источников:** Wikipedia, Goodreads, LiveLib, ЛитРес, Яндекс Книги,
  MyBook, магазины и пиратские библиотеки нельзя публиковать как источник —
  админка предупреждает и не даёт сохранить, API отклоняет такой PATCH.
* **Опрос о цели визита убран** со страниц книг. Вместо него два необязательных
  инлайн-вопроса: после фактов — «Узнали что-то новое о книге?», после гида —
  «Помогли определиться с книгой?» (Да / Нет / Уже читал). Показ засчитывается,
  когда вопрос виден (IntersectionObserver), а не при загрузке.
* **Аналитика:** вкладка «Опрос о цели визита» стала «Полезностью книжных
  страниц» — сводка по двум вопросам, доля «Да» вместе с числами, «Уже читал»
  отдельно, таблица по книгам с фильтрами периода и источника и пометкой
  предварительных данных. Старые ответы опроса сохранены отдельным архивом.
* **Админка:** блок рубрики вынесен в `ContextChainEditor` — источники факта
  (название и ссылка обязательны, страница опционально) и вид цитаты;
  лимиты «6 фактов + 1 цитата» проверяются в редакторе и перед сохранением.

### Промпты рубрики «За страницами книги»: факты → фактчек → ревью

* **Шаг 1 — факты:** в модалке редактирования книги появился блок «Промпты
  рубрики» с кнопкой копирования промпта, который просит у модели до 6 фактов
  и одну цитату с источниками (название + прямая ссылка), перечисляет
  запрещённые площадки §2.3 и требует JSON-массив. Ответ вставляется в поле
  «JSON фактов от модели» и применяется к редактору рубрики.
* **Шаг 2 — фактчек:** промпт независимой проверки собирается из вставленного
  (или уже заполненного) массива и списка источников; редактор вставляет
  JSON-отчёт фактчекера в отдельное поле.
* **Шаг 3 — итоговое ревью:** промпт главреда получает факты и отчёт
  фактчекера, возвращает вердикты, `remainingIssues`, исправленный массив
  `facts` и заключение `ready | attention_needed | fix_required | unverified`;
  итоговые факты применяются к рубрике той же кнопкой.
* **Проверки:** битый JSON, источник без названия или ссылки, ссылка не
  http(s) и запрещённая площадка §2.3 блокируют применение и показывают
  причину; лимиты 6 фактов и 1 цитата проверяются на клиенте.
* **Вне рубрики:** промпты описания книги и лонгрида не менялись — у них свои
  шпаргалки.

### Готовность карточки по ревью фактов

* **Бейдж:** в списке книг появилась колонка «Проверка» — «Готово», «Требует
  внимания», «Требует исправлений», «Не проверено» или «Без ревью»; подсказка
  показывает дату ревью.
* **Фильтр:** селект «Все проверки / Готово / Требует внимания / Требует
  исправлений / Не проверено / Без ревью» — можно выбрать книги, которые ещё
  не проходили итоговое ревью, и дорабатывать их первыми.
* **Заключение в модалке:** после применения итогового JSON этапа 3 заключение
  (`ready | attention_needed | fix_required | unverified`) сохраняется вместе
  с карточкой, дата ревью ставится сервером.
* **API:** `Book.contextReviewConclusion` + `Book.contextReviewedAt`, фильтр
  `GET /api/admin/books?review=…` (`none` — без ревью), `PATCH` принимает
  заключение и `null` для снятия отметки.
* **Hero книги:** обложка прижата к левому краю колонки — название и описание
  идут сразу справа от неё, а не по центру.

### Адаптив первого экрана: fluid-обложка и clamp заголовка

* **Обложка:** не доля сетки, а фиксированная fluid-полоса
  `clamp(200px, 22vw, 288px)` — на 1024 это 225px вместо 300px, ширина текста
  сохраняется; на xl обложка `clamp(220px, 18vw, 288px)`, рейтинг — 280px.
* **Заголовок книги:** `clamp(32px, 4.2vw, 56px)` вместо ступеньки
  32 → 56px на брейкпоинте — на 1024 около 43px, без трёхстрочных переносов.
* **Стек ниже 1024:** обложка, счётчики статусов и текст выровнены по левому
  краю, по центру больше ничего не стоит — и в варианте A, и в B.

### Правки первого экрана по замечаниям 24.12

* **Обложка слева:** hero варианта A переходит в две колонки уже с 1024px
  (было — с 1280px), обложка прижата к левому краю.
* **Гид:** «Ключевые акценты» и «Параметры чтения» — небольшие блоки рядом уже
  с планшета: акценты слева, параметры справа.
* **Микро-вопросы:** ответы окрашены по смыслу — «Да» зелёный, «Нет» красный,
  «Уже читал» нейтральный; в обоих вариантах и для обоих вопросов.
* **Цитата:** крупная типографская кавычка и акцентная линия вместо иконки.
* **Внешний рейтинг:** балл и число оценок больше не слипаются — подпись,
  значение и счётчик разнесены по строкам; площадки раскрываются по клику.
* **Рейтинг сообщества:** «Рейтинг читателей» переименован в «Рейтинг
  BookStrata».
* **Подсказка о гиде:** «Гид по книге без спойлеров…» переехала ниже — после
  кнопки совместимости, а не под описанием.
* **Примечания:** вместо одной универсальной фразы — свой текст по смыслу у
  практикума и у блока доказательности (оба варианта).
* **Иконки:** `open_in_new` добавлена в `ICON_MAP` — внешние источники больше не
  рендерят пустой символ.

### Первый экран книги и внешний рейтинг (§2–§3)

* **Описание:** в hero варианта A текст идёт без стеклянной карточки — без фона
  и рамки; «Читать полностью» по-прежнему раскрывает длинный текст.
* **Польза гида:** под описанием — короткая строка «Гид по книге без спойлеров»:
  зачем он нужен и что полного текста и файла для скачивания на сайте нет.
  Без всплывающих окон. В варианте B — та же мысль в комикс-стилистике.
* **Сложность:** в гиде вместо точек — три контурные раскрытые книги: одна
  зелёная — легко, две оранжевые — средне, три красные — сложно.
* **Теги:** оба варианта показывают не больше пяти плашек.
* **Внешний рейтинг:** над «Рейтингом читателей» — строка с взвешенным баллом
  0–10 и числом учтённых оценок, при раскрытии — площадки. ЛитРес, LiveLib и
  MyBook приоритетнее Goodreads и The StoryGraph, группы не смешиваются,
  округляется только итог. Нет внешних данных — строки нет.
* **API:** `GET /api/books/:slug` отдаёт `externalRating`
  (`value`, `votes`, `platforms`); в `Book` добавлено `externalRatings`
  (площадка, балл, шкала, число оценок) с миграцией.
* **Админка:** список площадок редактируется в карточке книги — с проверкой
  балла в пределах шкалы и положительного числа оценок.

### BookMatch: шкалы свёрнуты по клику

* **Короткий блок:** у гостя шесть ползунков «Тебе зайдёт эта книга?» больше не
  растягивают раздел на два экрана — вместо них компактная карточка с кнопкой
  «Настроить ожидания». По клику шкалы раскрываются, рядом есть «Свернуть
  шкалы».
* **Сохранённое настроение:** если читатель уже задавал ожидания, шкалы
  показываются сразу — возвращаться к кнопке не нужно.
* **С ДНК:** расчёт по Книжному ДНК и режим текущего настроения работают как
  раньше, поведение блока не изменилось.

### Features

* **ui:** заменить FeedbackButton на виджет GhostChat ([cfc85b0](https://github.com/PlagiatXXX/BookStrata/commit/cfc85b0b620489f0f6074ffbd400b891402c5f93))
* **ui:** создавать тир-лист из полки в демо-режиме для гостей ([ab1ddcd](https://github.com/PlagiatXXX/BookStrata/commit/ab1ddcd5fcf815bc7b7e0344f0fe1aad3a2add66))
* **ui:** вести крошки и жанр-чип книги на тематические страницы ([e1e7e5f](https://github.com/PlagiatXXX/BookStrata/commit/e1e7e5f4fc6223eecdb5488eb976f70dbd066422))
* **api:** добавить провайдер abliteration.ai в роутер AI-библиотекаря ([30ff87b](https://github.com/PlagiatXXX/BookStrata/commit/30ff87bfc26ec319c25cf544890d5dde79c26a84))
* **config:** prerender и nginx для маршрутов авторов ([87787fa](https://github.com/PlagiatXXX/BookStrata/commit/87787faaf77825a788c33e2d4a2bc354ea58fb48))
* **ui:** страница автора, админка контента и AI-промпт ручных полей ([b1c9ac8](https://github.com/PlagiatXXX/BookStrata/commit/b1c9ac88b5b765b79c8f1374275d14a8aae0cb8f))
* **api:** контент страницы автора, админ-модуль и расширение API авторов ([6cfc67a](https://github.com/PlagiatXXX/BookStrata/commit/6cfc67ac226011dc2e55e0908c5b5c14ab093f95))
* **api:** скрипты оценки спроса и генерации SEO-описаний авторов ([2d2860f](https://github.com/PlagiatXXX/BookStrata/commit/2d2860f944b1b6df81299919e7fc813072d51ca8))
* **api:** логика отбора авторов и промпт SEO-описаний ([422a8f8](https://github.com/PlagiatXXX/BookStrata/commit/422a8f8774743f07eb510d103ebaa6af0185a4c7))
* **api:** добавить страницы авторов в sitemap ([8eeed38](https://github.com/PlagiatXXX/BookStrata/commit/8eeed3857e5499ddbc35885c96f375fd870b61e6))
* **api:** экспорт маршрутов авторов для prerender ([b4b26c5](https://github.com/PlagiatXXX/BookStrata/commit/b4b26c55d11db41dc19c01af9f2dddd778c96df5))
* **ui:** ссылка на страницу автора со страницы книги ([812a143](https://github.com/PlagiatXXX/BookStrata/commit/812a143fd41c65c2564fa55a6b95e58ee1aaf7ee))
* **ui:** блоки топ/худшие книги и тир-листы на странице автора ([83eb82d](https://github.com/PlagiatXXX/BookStrata/commit/83eb82d13c101fa451168087b78d87f6366feb11))
* **ui:** каталог книг автора с переключателями сортировки ([ac95c9f](https://github.com/PlagiatXXX/BookStrata/commit/ac95c9f900b7ea9544207b25ae8d9f79a1b2640d))
* **ui:** добавить страницу автора /authors/:slug ([08c54de](https://github.com/PlagiatXXX/BookStrata/commit/08c54de8a69c41057e3bf233dea6759c0387c562))
* **ui:** добавить getAuthorAffiliateLink ([e1f8e65](https://github.com/PlagiatXXX/BookStrata/commit/e1f8e651f6b2faa709a78468a8cf89039443f67f))
* **ui:** добавить seo-хелперы страницы автора ([d0157ed](https://github.com/PlagiatXXX/BookStrata/commit/d0157ed47c6a157c574f6360b398e7a702c9947b))
* **ui:** добавить authorsApi.getAuthorBySlug ([5f6d1d7](https://github.com/PlagiatXXX/BookStrata/commit/5f6d1d7793e3db32ede8f0883dd7a4561e4fbd58))
* **api:** отдать роут GET /api/authors/:slug ([81945a9](https://github.com/PlagiatXXX/BookStrata/commit/81945a9749669a337f38f2fb06c4dfa920bb43cf))
* **api:** добавить getBySlug в authors service ([c743927](https://github.com/PlagiatXXX/BookStrata/commit/c743927ab492557fd0acb5380d6c5b1dad86c5e0))
* **api:** добавить поле seoDescription в модель Author ([fabb461](https://github.com/PlagiatXXX/BookStrata/commit/fabb46169261031d21cec4048668e3dadac356e6))
* **api:** добавляю запасной ключ для custom-провайдера ИИ ([da91554](https://github.com/PlagiatXXX/BookStrata/commit/da915544b8b3f4c5a9eb7a06e68bfc2ffe1fb253))
* **ui:** добавляю учёт жанров в главную оценку match ([c12edb4](https://github.com/PlagiatXXX/BookStrata/commit/c12edb4fe06cb4cde03f25d8566735bae7af076e))
* **ui:** добавляю выбор жанров в профиле и учёт в book match ([efc3b84](https://github.com/PlagiatXXX/BookStrata/commit/efc3b8492458f1dec9778b0c7590d0fb3c01a5f0))
* **api:** подключаю жанровые предпочтения к match-запросу ([d05249c](https://github.com/PlagiatXXX/BookStrata/commit/d05249ca6b3e6de04843ade4e2f6bdbabd3a3540))
* **ui:** подпись «Логин или email» в форме входа ([5f92c62](https://github.com/PlagiatXXX/BookStrata/commit/5f92c624ebb65efb6154418b9775e61bbbcf4d71))
* **api:** фоллбэк на вход по email если username не совпал ([bc128d8](https://github.com/PlagiatXXX/BookStrata/commit/bc128d807410f5fce374a922e4485ee0185901ec))
* **ui:** пометка «Приватный» на карточках и странице просмотра ([d705fce](https://github.com/PlagiatXXX/BookStrata/commit/d705fce19dd7ee22263a5b41bf75f246130cc708))
* **api:** доступ admin и moderator к приватным тир-листам ([0adc1c4](https://github.com/PlagiatXXX/BookStrata/commit/0adc1c4acf13de58f7cfaee03ab1de73d0fc47e4))
* **api:** эндпоинты выбора жанров профиля ([807f33e](https://github.com/PlagiatXXX/BookStrata/commit/807f33e7f1ce59e534891ab904ec535918179ae2))
* **api:** хранить жанровые предпочтения пользователя ([b1e017c](https://github.com/PlagiatXXX/BookStrata/commit/b1e017cb5947b336d3f399290603a5af6fb7f7e5))
* **api:** batch-backfill genreConfidence через ИИ ([0179283](https://github.com/PlagiatXXX/BookStrata/commit/01792833c4ec0279951c28bc3b7c18a14112bd02))
* **ui:** поддержать genreConfidence в админке Reading DNA ([a64c635](https://github.com/PlagiatXXX/BookStrata/commit/a64c63554a170bbbcf0e6209045f07a83be495bc))
* **api:** запросить genreConfidence в промпте Reading DNA ([4537b6c](https://github.com/PlagiatXXX/BookStrata/commit/4537b6c015fc0c025efb7a39485e7be8af1cb6f3))
* **ui:** показывать жанровую ось в разборе совместимости ([dc279c8](https://github.com/PlagiatXXX/BookStrata/commit/dc279c84ea8b180e2403889622e730ff38060ea8))
* **api:** добавить параметр genres в GET /api/books/match ([5513d40](https://github.com/PlagiatXXX/BookStrata/commit/5513d40bcc0a19ff3abab3a008dda0e7f5efdcde))
* **api:** подключить жанровую ось к getMatchedBooks и схеме профиля ([04cae8f](https://github.com/PlagiatXXX/BookStrata/commit/04cae8fbb0ec2c2a8bb6aab50d857b753f68ab4d))
* **ui:** добавить жанровую ось в matchScore ([697c563](https://github.com/PlagiatXXX/BookStrata/commit/697c56304d0e1567f81eb8e3ecab8cca6aa26dcd))
* **api:** добавить genreSimilarity для жанровой оси ([305acf5](https://github.com/PlagiatXXX/BookStrata/commit/305acf53b69f91990a72318fc128c6d1a04a4bd5))
* **ui:** добавить доменную функцию genreSimilarity ([1f971be](https://github.com/PlagiatXXX/BookStrata/commit/1f971bee5af1185e872d3cdbd9f6e745a88e8d15))
* **api:** добавить порт словаря жанров для бэкенда ([be975ae](https://github.com/PlagiatXXX/BookStrata/commit/be975ae035ca3cfc1206ded745a3bb3e56f35df5))
* **ui:** добавить словарь жанров для жанровой оси ([7f13e7f](https://github.com/PlagiatXXX/BookStrata/commit/7f13e7f735b031916a7125599352a24a379f00ed))
* **ui:** режим стрима, брендинг bookstrata.ru, ghost books и фикс кроумбов ([37369f4](https://github.com/PlagiatXXX/BookStrata/commit/37369f44358b26732fa4b0c5f5962070e0f9109d))
* **ui:** показывать ник автора тир-листа на странице книги ([3efff3e](https://github.com/PlagiatXXX/BookStrata/commit/3efff3e65235d21200debe3a6f0ae554c4325a60))
* **ui:** добавить кнопку «Добавить книгу» в админку каталога ([312bc1f](https://github.com/PlagiatXXX/BookStrata/commit/312bc1fae63eebe47628092f974dcdc9ad8f539f))
* **ui:** добавить createMutation в хук админки книг ([b211501](https://github.com/PlagiatXXX/BookStrata/commit/b21150138dd42a1bf9c724f28334087eecb759e2))
* **ui:** добавить createAdminBook в API админки ([be168e9](https://github.com/PlagiatXXX/BookStrata/commit/be168e96cad7075c8f238ba87a1e46d2c9884c6e))
* **api:** добавить POST /api/admin/books для создания книг ([521790c](https://github.com/PlagiatXXX/BookStrata/commit/521790c80a92e5e8345a0f35e7e36bafee4e07c0))
* **api:** добавить createBookAdmin для создания книг из админки ([af3c58b](https://github.com/PlagiatXXX/BookStrata/commit/af3c58b5968569f433772a2c21a8ad2f0eb9cd1b))
* **ui:** показывать бейджи пользователя в своем профиле (/profile) ([90d3c44](https://github.com/PlagiatXXX/BookStrata/commit/90d3c446fa4b41702751d1cc9b14b66ec46070a6))
* **ui:** ссылка на Telegram на странице книги, fix скролл-ресторинга, стили модалок templates ([a40909a](https://github.com/PlagiatXXX/BookStrata/commit/a40909a6cccd162695f57b4f71686ed7d667e8e5))
* **ui:** инвалидация кэша тир-листа после публикации книги ([b39a189](https://github.com/PlagiatXXX/BookStrata/commit/b39a1892195d9570739919dee0113e114a53364d))
* **api:** publishBookById возвращает affectedTierListIds ([d427c02](https://github.com/PlagiatXXX/BookStrata/commit/d427c0241cc17da3bfdc875a555274613b41e1e3))
* **api:** mergeGroup возвращает affectedTierListIds ([6f6568e](https://github.com/PlagiatXXX/BookStrata/commit/6f6568ea77639e206855c1b4f9a7b6cec5091991))
* **api,ui:** поиск книг с приоритетом каталога и фиксы модалки ([ffa2f65](https://github.com/PlagiatXXX/BookStrata/commit/ffa2f65484a5c2a422cd5883a91f75cb2bbfaeeb))
* **api:** добавить admin reset-password route с тестами ([70134e5](https://github.com/PlagiatXXX/BookStrata/commit/70134e551688d5a6d09cadca699275e4ebe2aab8))
* **api:** добавить admin reset-password service с тестами ([0010b26](https://github.com/PlagiatXXX/BookStrata/commit/0010b267b71969aca44bff1be15738cda812ac1f))
* **api:** добавить схему для admin reset-password ([0fef089](https://github.com/PlagiatXXX/BookStrata/commit/0fef0892d6f1fdd67c57da48180fd3f517dea796))
* **ui:** обновить промпт AI-паспорта — friction_points отвечает «кому пропустить» ([b3552b8](https://github.com/PlagiatXXX/BookStrata/commit/b3552b85cc7f1c47ca2784fdecc0a61fb5c289c8))
* **api:** сортировка по просмотрам в админке ([5c1056e](https://github.com/PlagiatXXX/BookStrata/commit/5c1056e37c509f4b3d8903535ad91ed62fb1bf11))
* **api:** улучшить AI-промпт Reading DNA — Chain-of-Thought + knowledgeSource ([88c8efc](https://github.com/PlagiatXXX/BookStrata/commit/88c8efca596ab49cda4def598bf642e5995fec7d))
* **api:** расширение Reading DNA с 4 до 6 осей ([524094d](https://github.com/PlagiatXXX/BookStrata/commit/524094de49743cdaac9586629bb7449fe3ce9b44))
* **ui:** шпаргалка-промпт для гид по чтению в админке ([aac2552](https://github.com/PlagiatXXX/BookStrata/commit/aac25523d62c3d88fea5281b4ffee76e20b72913))
* **ui:** персистентные рекомендации и бейдж настроения на страницах книг ([01cd829](https://github.com/PlagiatXXX/BookStrata/commit/01cd829348d05426705d38bea3afa8a2406a3f9c))
* **api:** эндпоинт подбора книг по настроению ([7c6334a](https://github.com/PlagiatXXX/BookStrata/commit/7c6334a0783ff3819bafc9747e146e97edcba7db))
* **ui:** редактирование reading profile в админке книг ([f566108](https://github.com/PlagiatXXX/BookStrata/commit/f566108bd032e797b4834bf66cf810058cabba71))
* **api:** гид по чтению с миграцией и seo-разметкой ([55f532a](https://github.com/PlagiatXXX/BookStrata/commit/55f532a7fbb46339e1ab2aac399894955241e5d7))
* **ui:** коллекция — slug в интерактивной полке, мобильная адаптация, фильтр книг ([61a9366](https://github.com/PlagiatXXX/BookStrata/commit/61a9366e3363f602169c213fc41df64db91058a0))
* **api:** автоматические тренды по уникальным просмотрам ([67a55f8](https://github.com/PlagiatXXX/BookStrata/commit/67a55f81337702194cadb16cefb61cd73f412419))
* **ui:** обновить hero-секцию страницы знаменитости с биографией и фокусом аватара ([8332d69](https://github.com/PlagiatXXX/BookStrata/commit/8332d691a1faa7b995e79a155ac80e381a7472e2))
* **ui:** обновить дизайн страницы знаменитостей с неоновой дугой ([cc1a350](https://github.com/PlagiatXXX/BookStrata/commit/cc1a350ce118d0ea276c32fe122acfa8b5ed692b))
* **ui:** добавить выбор точки фокуса аватара в админке знаменитостей ([51683d7](https://github.com/PlagiatXXX/BookStrata/commit/51683d7df61832468ee92b8c13d3e81033666026))
* **api:** добавить точку фокуса (focalX/focalY) для аватара знаменитости ([3bade2a](https://github.com/PlagiatXXX/BookStrata/commit/3bade2a2607f4b941f16471aff0a81f25fae96cf))
* **api:** добавить партнёрские ссылки Читай-город и обновить документацию ([a3cadc9](https://github.com/PlagiatXXX/BookStrata/commit/a3cadc94c845001fa177ad6f28f1f587b2bfc760))
* **ui:** рестайл страницы тир-листов с золотой темой и адаптивом ([f75c8f8](https://github.com/PlagiatXXX/BookStrata/commit/f75c8f8e31ca0491d33262e242cb01e2a443de5d))
* **ui:** темизация страниц коллекций с осенним дизайном ([55be790](https://github.com/PlagiatXXX/BookStrata/commit/55be7902e65d55c67ababe717646ec8ff4ca9d4a))
* **ui:** добавить оценку книге в модалке админки и подпись меценатов в футере ([cc560f5](https://github.com/PlagiatXXX/BookStrata/commit/cc560f5b252ed8994dc08c2f9401948bd5be7170))
* **api:** генерация OG-изображений 1200×630 для обложек книг ([f66e446](https://github.com/PlagiatXXX/BookStrata/commit/f66e44664e1bfbe1e0fc583c3ffcc70e2bfee945))
* **ui:** обновить hero дашборда ([ed4d0de](https://github.com/PlagiatXXX/BookStrata/commit/ed4d0de23f93706e42b791814ac0329a9db567ea))
* **ui,api:** добавить кастомные бейджи пользователей ([87e4f78](https://github.com/PlagiatXXX/BookStrata/commit/87e4f784487bd5380694b7aad524861bba7f8e92))
* **ui:** редизайн каталога знаменитостей и очистка хедера ([2797737](https://github.com/PlagiatXXX/BookStrata/commit/2797737cd224e0550eda6e295b29c89d277a5c25))
* **api:** добавить поиск книг по каталогу на странице рейтингов ([3aa439c](https://github.com/PlagiatXXX/BookStrata/commit/3aa439cb9836ac5b3faf2effe33cf7aad3993831))
* **ui:** обновить дашборд и статистику ([f6b03d0](https://github.com/PlagiatXXX/BookStrata/commit/f6b03d0a822660743f112adf0d5812a4ac9676b0))
* **ui:** обновить страницу рейтингов — неоновая тема, герой и тренды ([dfd220f](https://github.com/PlagiatXXX/BookStrata/commit/dfd220f2bdf7c408d980fe1b49c0e69c708c29de))
* **api:** добавить флаг isTrending и эндпоинт трендовых книг ([468e345](https://github.com/PlagiatXXX/BookStrata/commit/468e345121335c1453775a1c38a83bfaf77dd67d))
* **ui:** добавить призыв к регистрации в конце страницы книги ([722f8d8](https://github.com/PlagiatXXX/BookStrata/commit/722f8d8df0bda3cd8fd06a77720d56cfc9f59ff2))
* **ui:** единый каталог в админке и на странице книги, владелец и каталоговый режим правок ([00bb977](https://github.com/PlagiatXXX/BookStrata/commit/00bb977187432438bc728f519f0e90015de6a40c))
* **api:** матчинг книг с каталогом при добавлении в тир-листы и батч-сохранении ([e78047f](https://github.com/PlagiatXXX/BookStrata/commit/e78047f9858b9ab2d330b181f99014c1bd37a7cd))
* **ui:** кнопка «Страница книги» в модалке просмотра для опубликованных книг ([1e8568e](https://github.com/PlagiatXXX/BookStrata/commit/1e8568e148ba7482fc27e884f36c9c44f7cea926))
* **ui:** меняет логику склейки книг в админке — канон выбирается первым, дубль ищется вторым ([afc82fc](https://github.com/PlagiatXXX/BookStrata/commit/afc82fc5a7a87aa9a52dab03daa0f01c4e3871a3))
* **ui:** делает карточку «Тир-листов» в профиле кликабельной и ведущей на /templates ([4464c37](https://github.com/PlagiatXXX/BookStrata/commit/4464c3729287315dc17ba00b5282dfb64ef2e32b))
* **ui:** переносит «Тир-листы» в шапке сразу после «Главная» ([31e7012](https://github.com/PlagiatXXX/BookStrata/commit/31e70125de0205c9273a613d485b7706a3c691eb))
* **api:** сжимает загружаемые изображения до 1600px при загрузке ([cdf4ff1](https://github.com/PlagiatXXX/BookStrata/commit/cdf4ff184757843c7ce423eb4adc48ef2435a126))
* **ui:** показывает обложки новостей в карточках и на странице статьи ([fb396cc](https://github.com/PlagiatXXX/BookStrata/commit/fb396cc99ecb664502d341f079644934eaad6b01))
* **ui:** заменяет браузерные алерты в редакторе на попап и загрузку файла ([2cbad98](https://github.com/PlagiatXXX/BookStrata/commit/2cbad98db76ad51406ffe5c0981786117b1732b0))
* **ui:** добавляет загрузку обложки новости из файла ([131ddd9](https://github.com/PlagiatXXX/BookStrata/commit/131ddd9f0ce259cdfa4a671c96eb7d90983f98a0))
* **ui:** добавляет загрузку файла и вставку по URL в редактор ([dd3fd62](https://github.com/PlagiatXXX/BookStrata/commit/dd3fd626d6d64c287f6b5173496308329961a3b3))
* **ui:** добавляет newsApi.uploadNewsImage ([b3336ee](https://github.com/PlagiatXXX/BookStrata/commit/b3336ee31b4759fcef6d5bfc3c89f14d1c10cb42))
* **api:** добавляет загрузку изображений для новостей ([c627482](https://github.com/PlagiatXXX/BookStrata/commit/c627482c9b1d520990de5494fc019a2ba9bf4184))
* **ui:** убирает бренд из title страниц книг и расширяет Book JSON-LD (isbn, inLanguage, url) ([275e258](https://github.com/PlagiatXXX/BookStrata/commit/275e2584b794f4a2f2011003b8090fa644da4de0))
* **api:** релевантный поиск книг в админке по мере ввода ([af25884](https://github.com/PlagiatXXX/BookStrata/commit/af25884808842565d138c45d88f434ed3308cd39))
* **api:** удалять осиротевшие обложки, чинить image-proxy и склейку книг ([f15eb3b](https://github.com/PlagiatXXX/BookStrata/commit/f15eb3b2458c9191936a59c359cefaef2c289079))
* **api:** личные книги пользователей — тир-листы изолированы от каталога, форк без дублей ([cd4823f](https://github.com/PlagiatXXX/BookStrata/commit/cd4823fc97237c23b19cf11dafc56afd6d90f1e4))
* **ui:** автозаполнение карточки книги из каталога в подборке ([29cbd87](https://github.com/PlagiatXXX/BookStrata/commit/29cbd8738f7418bb159b6575e049793bdf826551))
* **ui:** кликабельные обложка и название в каталоге книг ([e28bc31](https://github.com/PlagiatXXX/BookStrata/commit/e28bc319e2ca0f7d38fa3a0fcfab5095a646b1ab))
* **api:** расширен белый список доменов обложек в image-proxy ([7c89929](https://github.com/PlagiatXXX/BookStrata/commit/7c8992977c0569831801b0d03f0c1546c5724d35))
* **api:** проверка разрешения обложек при вводе URL ([eab7c1f](https://github.com/PlagiatXXX/BookStrata/commit/eab7c1fb5468414d9ce6a69c7258c9d0da87367f))
* **ui:** перелинковка коллекций, просмотры книг в админке и кнопка «угостить» ([693ebf5](https://github.com/PlagiatXXX/BookStrata/commit/693ebf53794dfcae6a67b8708716a9ec31abb2d5))
* **ui:** поиск пользователей по нику на странице сообщества вместо поиска вдохновения ([6a85477](https://github.com/PlagiatXXX/BookStrata/commit/6a854774d70ed87827c1c36e031efaafe1f7a7e6))
* **ui:** увеличить обложку на странице книги ([6cd4939](https://github.com/PlagiatXXX/BookStrata/commit/6cd4939335caed6b2f01dbd44ae73790affe62d2))
* **ui:** скрыть нижний контент страницы книги для гостей, добавить редиректы на вход ([980ea75](https://github.com/PlagiatXXX/BookStrata/commit/980ea7587669fc46213f6487534be3ee1af0dba0))
* **api:** админка книг — топ по просмотрам и загрузка обложек ([9a9a70d](https://github.com/PlagiatXXX/BookStrata/commit/9a9a70d28cc8f84e45b5f54adf3683beb9ecfbc1))
* **ui:** страница книги — «Хочу прочитать», SEO, вёрстка и фиксы комментариев ([412cb9c](https://github.com/PlagiatXXX/BookStrata/commit/412cb9c309e2677aa8e9224508ffa2adbdf1cad1))
* **api:** пользовательские оценки книг с усреднением от редакторской ([d69bb97](https://github.com/PlagiatXXX/BookStrata/commit/d69bb977a71bfb5081fa987cf151755901f158ad))
* **api:** рантайм-синхронизация книг из коллекций и знаменитостей в каталог ([2006cb7](https://github.com/PlagiatXXX/BookStrata/commit/2006cb7eb8aa5286156083b1ec2e43a26a01347d))
* **ui:** страница админки каталога книг /admin/books: фильтры, редактирование, merge, комментарии ([a39e3c3](https://github.com/PlagiatXXX/BookStrata/commit/a39e3c3cafc290476f717d43b92ddd79c56e8764))
* **api:** админка каталога книг: CRUD, публикация, merge дублей, обогащение из Google Books ([aff2c2a](https://github.com/PlagiatXXX/BookStrata/commit/aff2c2a3fe49e64140c4de6d51d78c51e1a38792))
* **api:** prerender страниц книг, sitemap /books/ и публичный 301 по истории slug ([bd42445](https://github.com/PlagiatXXX/BookStrata/commit/bd424455082d2c68fb8436aab6829f7114834e47))
* **ui:** ссылки на страницы книг /books/:slug с тир-листов, коллекций и знаменитостей ([e5cb414](https://github.com/PlagiatXXX/BookStrata/commit/e5cb414f297f71377ac64ccda58d83290d229363))
* **ui:** страница книги /books/:slug в стиле Nocturne Editorial ([7319078](https://github.com/PlagiatXXX/BookStrata/commit/73190781a514c2b15307ddfef075d89fa2d3690a))
* **api:** мысли и обложка во вхождении, защита каталога при редактировании книги ([a05c3fa](https://github.com/PlagiatXXX/BookStrata/commit/a05c3fa693a1694e80ff125cf156158a8cd6c4d1))
* **api:** каталог книг — схема, миграции, дедуп и матчинг при добавлении ([b98efc8](https://github.com/PlagiatXXX/BookStrata/commit/b98efc826d1e4adaacbcf48230d2c7040bf72557))
* **ui:** валидирует ссылки на соцсети при сохранении профиля ([27c90a3](https://github.com/PlagiatXXX/BookStrata/commit/27c90a3d01b3d0971c1c0f9378dce28183229435))
* **api:** пагинация и раскрытие сообщений в админке обратной связи ([fa1637e](https://github.com/PlagiatXXX/BookStrata/commit/fa1637e30393c2e1a8920667f9232f41b8927426))
* **ui:** добавляет меховой заголовок секции популярных тир-листов на лендинге ([e5d4514](https://github.com/PlagiatXXX/BookStrata/commit/e5d45145bdeec4ddb3a69e4dce3222bc64ddc0ee))
* **ui:** заголовки h2 с якорями в FAQ для featured snippets ([4e37423](https://github.com/PlagiatXXX/BookStrata/commit/4e374232e54e51f276cc0ed38c7de9628b9db04b))
* **ui:** честные даты публикации и авторство в SEO-разметке ([77cbeb7](https://github.com/PlagiatXXX/BookStrata/commit/77cbeb71b256eabd29ccdf52bddf1a55c53dad19))
* **ui:** обновить лендинг — секция коллекций и SEO-метаданные ([34aaf82](https://github.com/PlagiatXXX/BookStrata/commit/34aaf8224ec014622e338f1a28be0233560f4224))
* **ui:** добавить конверсию после демо и разделители секций на лендинге ([3830c07](https://github.com/PlagiatXXX/BookStrata/commit/3830c07a0ffa9552464cfdaf4867d6f1d41c7675))
* **ui:** добавить в шапку лендинга регистрацию и рейтинг книг ([547d92c](https://github.com/PlagiatXXX/BookStrata/commit/547d92c0a6ec3279e8c6ba750f73a87ee439d119))
* **ui:** добавить «Мою полку» и доработать шапку сайта ([55d3099](https://github.com/PlagiatXXX/BookStrata/commit/55d30993f263f7ec1476418cbbb3054a6937e945))
* **api:** перенести NSFW-проверку на сервер и убрать Cloudinary ([4404b6f](https://github.com/PlagiatXXX/BookStrata/commit/4404b6fcde4d57d5ab82111ef634052938d70b2b))
* **ui:** отдавать описание коллекции из админки в meta description ([a7a26fb](https://github.com/PlagiatXXX/BookStrata/commit/a7a26fb757b608ef85fd20263c67fa6e3d53c0fe))
* внешние обложки на свой CDN, крошки на контактах, одинарный клик по книге ([93404ce](https://github.com/PlagiatXXX/BookStrata/commit/93404cee3c9a9296e0a7685e4dbdb6284e2d9c8c))
* **ui:** добавить страницу FAQ с микроразметкой FAQPage и Person для профилей и знаменитостей ([fa6aaea](https://github.com/PlagiatXXX/BookStrata/commit/fa6aaea6b4d05a2c510bdfc279376857bc9a0059))
* **ui:** создание тир-листа с модалкой названия на дашборде ([9e741f0](https://github.com/PlagiatXXX/BookStrata/commit/9e741f0e5703fd7b8438dbb55c8751be32a3c272))
* **ui:** добавить на страницу условий кнопку назад и контакты ([1dcd316](https://github.com/PlagiatXXX/BookStrata/commit/1dcd3160b5365f993e7bc06a6d6f1ce1de85385e))
* **ui:** добавить микроразметку и prerender для блога и новостей ([1d511ca](https://github.com/PlagiatXXX/BookStrata/commit/1d511ca20578a44c831987d92df47702c00fd530))
* **ui:** отправлять цель Метрики tierlist_create при создании тир-листа ([445844e](https://github.com/PlagiatXXX/BookStrata/commit/445844e425266739354f1e7e59fd0a38ba6ef1c7))
* **api:** исключить действия владельца из аналитики ([db1bc1b](https://github.com/PlagiatXXX/BookStrata/commit/db1bc1bcb06b5776427bae241b9cdd7ab31e45de))
* **ui:** добавить ретраи загрузки картинок с закреплением кэша ([a0ade36](https://github.com/PlagiatXXX/BookStrata/commit/a0ade36fe0418bf9dc3006676ab9952cfdf8dd8b))
* **ui:** в демо-режиме открывать боковую панель по умолчанию ([339178b](https://github.com/PlagiatXXX/BookStrata/commit/339178b602c7f70ecd272d2613d9b7fdb8441afd))
* **ui:** добавить dataLayer-события для конверсий в GTM ([6d9ad45](https://github.com/PlagiatXXX/BookStrata/commit/6d9ad45e0e122cfb408ba8dccc66a29e13ca762e))
* **ui:** установить Google Tag Manager на все страницы ([3384032](https://github.com/PlagiatXXX/BookStrata/commit/338403282fd474e2f42f99d2195d4fc0007e6f32))
* **api:** добавить теги для перелинковки страниц знаменитостей ([1cfa190](https://github.com/PlagiatXXX/BookStrata/commit/1cfa190e4bb260836aaaf5e0b5f391214f546dc7))
* **ui:** стили тем редактора, экспорт по текущей теме и мобильные UX-правки ([b6a2dc7](https://github.com/PlagiatXXX/BookStrata/commit/b6a2dc71d1d5a0062ff538e9e99a20b0b4543130))
* **ui:** WebP-прокси обложек, теги-ссылки с автоскроллом, единый блок заметки ([c4aa8df](https://github.com/PlagiatXXX/BookStrata/commit/c4aa8df7e243660de8f8e721b3ecca8ba794454f))
* **ui:** добавить онбординг и демо-книги для новых пользователей ([5a1f452](https://github.com/PlagiatXXX/BookStrata/commit/5a1f452f0a49ddda2da8f1c54f99477d85cf7301))
* **ui:** мобильная адаптация редактора тир-листа и модалки книги ([d464526](https://github.com/PlagiatXXX/BookStrata/commit/d4645269e20f879bb5a771c146b0ad646a75e12a))
* **ui:** добавить плеер фонового звука с природой и музыкой ([d7ad870](https://github.com/PlagiatXXX/BookStrata/commit/d7ad870cba6d1253f978d6a391b6f82d41ee65c7))
* **ui:** добавить кнопку обновления импорта из LiveLib ([75a498f](https://github.com/PlagiatXXX/BookStrata/commit/75a498fe4ef7bafbfee61b676c8f6658fb6fea61))
* **api:** переключить генерацию аватарок на Klein 4B ([e8210e6](https://github.com/PlagiatXXX/BookStrata/commit/e8210e6f066c27e6e99b7ea6bab045d470de8f87))
* **api:** добавить страницы знаменитостей в sitemap и prerender ([faf34f9](https://github.com/PlagiatXXX/BookStrata/commit/faf34f986f8ca2f947160f45755d648c76ba16ca))
* **ui:** заменить пункт «Рейтинг книг» на «Рейтинги» с дропдауном (книги + знаменитости) ([929e784](https://github.com/PlagiatXXX/BookStrata/commit/929e7848624b19e09e9ed7d3add3ab15c2c2347d))
* **ui:** добавить баннер согласия на куки и исправить дублирование BookStrata в title ([96aea2f](https://github.com/PlagiatXXX/BookStrata/commit/96aea2f27ca00c024b37319e05860c48bc8e86f4))
* **ui,api:** добавить BreadcrumbList JSON-LD, SiteNavigationElement и исправить баги refreshToken ([d57f5b1](https://github.com/PlagiatXXX/BookStrata/commit/d57f5b1a852db472b40b3862a69d54d7a49a1720))
* **ui:** добавить сворачивание верхней секции в редакторе тир-листа ([93030e4](https://github.com/PlagiatXXX/BookStrata/commit/93030e428283d563123917aa71c71a30697010d1))
* **ui:** заменить AiLibrarianCard на плавающий виджет в редакторе, добавить карточку на дашборд ([52edfc9](https://github.com/PlagiatXXX/BookStrata/commit/52edfc954bd3cd821a7c0a85da42a3ecb3f7a792))
* **ui:** добавить демо-режим редактора с автосохранением после регистрации ([0d8e244](https://github.com/PlagiatXXX/BookStrata/commit/0d8e2444e049277e2d7b04c03a2ef2cf5116e5b1))
* **ui:** обновить лендинг, навигацию и AI-библиотекаря ([16a65bc](https://github.com/PlagiatXXX/BookStrata/commit/16a65bc898bf0f9ccd7e22fcd92f16c23bb7b2b3))
* **ui:** заменить палитру цветов полки на ColorPickerPopover с цветовым кругом и HEX-вводом ([fb411c6](https://github.com/PlagiatXXX/BookStrata/commit/fb411c681ba836164c3c7c2599f615998889906b))
* **ui:** добавить cookie consent orestbida, data-analytics слой, PostHog и стилизацию модалки ([9894f6d](https://github.com/PlagiatXXX/BookStrata/commit/9894f6da43cba55ea0adecf95a50f11528310018))
* **ui:** заменить буквенные названия тиров на русские (Шедевр, Отлично, Хорошо, Средне, Плохо) ([51b91a1](https://github.com/PlagiatXXX/BookStrata/commit/51b91a13a48fc5c877f3f529bd44edfdaa5b3d30))
* **ui:** расширить палитру цветов полок до 42 цветов ([f424c36](https://github.com/PlagiatXXX/BookStrata/commit/f424c36d2dc281f00314015ebc8fe639feef2a16))
* добавить модуль «Знаменитости» и исправить контекст AI-библиотекаря ([ce55058](https://github.com/PlagiatXXX/BookStrata/commit/ce550589b53dbacbb3753079d5c91687632206fd))
* **ui:** внедрить бренд-позиционирование и блог ([735c027](https://github.com/PlagiatXXX/BookStrata/commit/735c027b77e981b6fb5440e45f90229e1072a609))
* **ui:** анимация фраз в Hero, изображения для карточек, перестановка секций ([4c13e15](https://github.com/PlagiatXXX/BookStrata/commit/4c13e1536f63a3f048452ccfd3599f227f24f345))
* **ui:** переработать AI-библиотекаря — анимации, сайдбар, быстрые действия, поле ввода ([7429bb6](https://github.com/PlagiatXXX/BookStrata/commit/7429bb60be054cc38c618a7a53c2a4869d197aec))
* **ui:** добавить JSON-LD для тир-листов и подавить тост при пререндере ([6000b9e](https://github.com/PlagiatXXX/BookStrata/commit/6000b9e0268da7176c9c923787928fecdd45f96c))
* **api,ui:** AI-библиотекарь на ranking/collection страницах + кнопка AI описания книги ([74b4da5](https://github.com/PlagiatXXX/BookStrata/commit/74b4da5d54db28d679cef0f696e2c80b26ba88c7))
* **ui:** мобильный аудит, SEO-заголовки и CTA-кнопка дашборда ([b70d812](https://github.com/PlagiatXXX/BookStrata/commit/b70d812ca893bfb349ef4a73e4100394bdc74108))
* **api:** переработать аналитику — дашборд метрик, воронка, retention, очистка 30 дней ([3610ebe](https://github.com/PlagiatXXX/BookStrata/commit/3610ebef20bfb38ea993ffe0f2ed81f9eaa3f78f))
* **ui:** добавить кнопку «Поделиться» с Telegram, VK и копированием ссылки ([739e95c](https://github.com/PlagiatXXX/BookStrata/commit/739e95c95bb0b8d972456ebc3134e2999549c4c4))
* **ui:** добавить уникальные SEO-описания для страниц коллекций ([3d0a66b](https://github.com/PlagiatXXX/BookStrata/commit/3d0a66b4ac14ff8fcc6f8289580d2fd7081d6e14))
* **ui:** добавить SEO-тексты для жанровых страниц и touch-поддержку Easter egg в AI-библиотекаре ([2c6a296](https://github.com/PlagiatXXX/BookStrata/commit/2c6a29682fc514e447203bdd296424b88c144064))
* **api:** добавить страницы /topics/ по категориям и исправить breadcrumbs для SEO ([dbb5f95](https://github.com/PlagiatXXX/BookStrata/commit/dbb5f95321bacaac92ffa261e64121bceb1ce057))
* **ui:** добавить карточку AI-библиотекаря, оптимизация и рефакторинг ([36b0d45](https://github.com/PlagiatXXX/BookStrata/commit/36b0d45572ccf3c9cf706874ba9a5511f44f4ce4))
* **api:** добавить /rankings, /community, /forum, /what-to-read в sitemap ([7e6c74f](https://github.com/PlagiatXXX/BookStrata/commit/7e6c74f22cad4576497eedae59c0d9c669d9cacf))
* **api,ui:** добавить реестр авторов и улучшить обработку ошибок ([61b143d](https://github.com/PlagiatXXX/BookStrata/commit/61b143d9d5ace1eb21eb9912869605a3a01d1b91))
* **api:** перенести аналитику регистраций/логинов на бэкенд, новые тир-листы сразу публичные ([a669e15](https://github.com/PlagiatXXX/BookStrata/commit/a669e15e79dd4d1eff1bdb056b3036a4f34670e5))
* **ui:** hero-стиль карточек для публичных тир-листов и избранного, пагинация 8, cursor-pointer ([6096c62](https://github.com/PlagiatXXX/BookStrata/commit/6096c62facc69a24d1b385efa866f28c324551a4))
* **ui:** аналитика signup/login, query в book_search, slug-навигация, редирект с лендинга ([d9ba72b](https://github.com/PlagiatXXX/BookStrata/commit/d9ba72b776c3253466de48100016e87e13e432b2))
* **ui:** рефакторинг страниц, accentColor коллекций, RSS-фид ([b596e49](https://github.com/PlagiatXXX/BookStrata/commit/b596e49776b6a839e500c2a8c553197ea1ab029b))
* **ui:** улучшить безопасность, UX и производительность ([036d808](https://github.com/PlagiatXXX/BookStrata/commit/036d808d0072225127eb228c14ff28b50a34c05c))
* **ui:** обновить SEO-тайтл главной и убрать затемнение карточек на мобильных ([20e0a0d](https://github.com/PlagiatXXX/BookStrata/commit/20e0a0d8b2d9b35817190d36693ed754507faf4b))
* **ui:** страница рейтинга книг, сетка подборок, навигация ([d0ef767](https://github.com/PlagiatXXX/BookStrata/commit/d0ef767d399fc587279d3f45e40303969f4e1b5d))
* **api:** синхронизировать seed-collections с продакшен-БД (25 коллекций, админ-правки) ([7a4c4bb](https://github.com/PlagiatXXX/BookStrata/commit/7a4c4bb8c244556be5293c9f9228544de0574a39))
* **api:** безопасный seed (create-only) + скрипт экспорта коллекций ([0f0e58e](https://github.com/PlagiatXXX/BookStrata/commit/0f0e58e35245e7392506be18312094d2dfa5b8a3))
* **ui:** обновить SEO-метатеги и исправить сохранение коллекций ([e09b713](https://github.com/PlagiatXXX/BookStrata/commit/e09b71373f91fe0187c0477bcb44d38f197b2480))
* **api,ui:** сравнение вкусов на сервере, rank тиров в ответе, баннер с обложками и ошибками ([bda072d](https://github.com/PlagiatXXX/BookStrata/commit/bda072d9eaec655664fe4ff436d98888ec8e4271))
* **api:** добавить категоризацию коллекций по жанрам ([c725103](https://github.com/PlagiatXXX/BookStrata/commit/c7251035affe36d864b3a86228a4923e247804bf))
* **api:** добавить страницы коллекций в sitemap.xml ([1131626](https://github.com/PlagiatXXX/BookStrata/commit/113162616e7da4937493a8f59e4906103aeb4517))
* **ui:** редизайн страницы коллекции и сетки на сообществе ([5835cd5](https://github.com/PlagiatXXX/BookStrata/commit/5835cd5adea2f89fd5d8d0f13182d5221a1060a4))
* **api:** добавить коллекции classics-ever и young-adult в сид ([45ff274](https://github.com/PlagiatXXX/BookStrata/commit/45ff274bbc51404040dbba427d35c4f3b0cdd47e))
* **ui:** добавить просмотр книг и форк на странице коллекции ([54a7693](https://github.com/PlagiatXXX/BookStrata/commit/54a7693e6e1e14cfa9d311a4cb7f807c56151f43))
* **ui:** добавить отображение тир-листов на странице коллекции ([15e8072](https://github.com/PlagiatXXX/BookStrata/commit/15e80722a1fdcca1d27eaa56915a19e21cb55d93))
* **api:** добавить standalone JS-скрипт seed-collections.mjs для продакшена ([318d508](https://github.com/PlagiatXXX/BookStrata/commit/318d50807f3109bbe94310ee9cd8a5bf521e3a00))
* **ui:** добавить коллекции книг с тирами, админку загрузки обложек и пререндер ([cd4d1a9](https://github.com/PlagiatXXX/BookStrata/commit/cd4d1a9e31d0d4a87b8627e377f91fd5ee4c4035))
* **ui:** добавить вкладку "Загрузить" в модалку поиска и исправить мобильные баги ([027fbdb](https://github.com/PlagiatXXX/BookStrata/commit/027fbdb9735966fea981bad7b15c0332b674be6b))
* **ui:** добавить гостевой доступ и переработать режим просмотра тир-листа ([5cfaa06](https://github.com/PlagiatXXX/BookStrata/commit/5cfaa063faf1b15b0e96a38dff8f41f330b9caea))
* **api:** добавить slug в URL тир-листов для SEO ([8be37fa](https://github.com/PlagiatXXX/BookStrata/commit/8be37fa866516f6cc44454d72dc0f738aa062572))
* **ui:** добавить кнопку "наверх" на лендинг и обновить видео авторизации ([0853c1a](https://github.com/PlagiatXXX/BookStrata/commit/0853c1a17bea8449f3d1502b7a308ab24ba77a2a))
* **ui:** обновить SEO главной под рейтинг книг ([2a0d0fb](https://github.com/PlagiatXXX/BookStrata/commit/2a0d0fbb6c009a9826e1a40ed5e29ea669709395))
* **ui:** добавить заглушку Bookstrata и загрузку обложек в редакторе книг ([73b3a19](https://github.com/PlagiatXXX/BookStrata/commit/73b3a19cd997ab8c0d8540fd40770f1d83f10c47))
* **ui:** добавить in-house аналитику, фикс logout и CORS для S3 ([941b8ab](https://github.com/PlagiatXXX/BookStrata/commit/941b8ab70a84bd16289668bc69d03a8a496495b0))
* **api:** улучшить рекомендации Букстража и поиск пользователей ([1f3c5ff](https://github.com/PlagiatXXX/BookStrata/commit/1f3c5ff225f3163354204f8ecaa290b46c3b0296))
* **config:** добавить SRI и улучшить защиту от битого кеша ([b792fa6](https://github.com/PlagiatXXX/BookStrata/commit/b792fa6265ffa275c3128bf5338d497266598882))
* **config:** добавить SRI и улучшить защиту от битого кеша ([8e67f9a](https://github.com/PlagiatXXX/BookStrata/commit/8e67f9acaa3751a3ceb4a3bb02fd2d6ca02f577b))
* **api:** добавить прокси для Uptime Kuma ([4079d4f](https://github.com/PlagiatXXX/BookStrata/commit/4079d4fc0468fad4a62fa91449aad093c94e6d24))
* **ci:** добавить healthcheck и --rollback в скрипт деплоя ([cc54290](https://github.com/PlagiatXXX/BookStrata/commit/cc5429057d5294215086d8bd08dc49f1eb1e0da4))
* **api,ui:** отслеживание активности пользователей (lastActivityAt + totalActiveMinutes) ([15c3409](https://github.com/PlagiatXXX/BookStrata/commit/15c340910a1b4981a0f1fa8d038485db04f3c435))
* **ui:** кликабельная статистика на дашборде, секции тир-листов и книг ([3c91228](https://github.com/PlagiatXXX/BookStrata/commit/3c91228e9922b92ee905ec7840d960f9926604bc))
* **ui:** добавить поиск пользователей, livelib-пагинацию, новые темы и батч-лимиты ([8228835](https://github.com/PlagiatXXX/BookStrata/commit/822883521e6479d338e6dbb9617bc849c38b0961))
* **ui:** сворачиваемая боковая панель, якорь #news и фикс sticky ([29e94b0](https://github.com/PlagiatXXX/BookStrata/commit/29e94b05b5916b9da0149f5de17d91472fb7c207))
* **ui:** добавить анимированную сетку соцсетей с гамбургер-триггером ([2ba0663](https://github.com/PlagiatXXX/BookStrata/commit/2ba0663b2391e65f61d60265830807147b25c35d))
* **ui:** скрыть мобильную навигацию и кнопку выхода на странице тир листов ([9e22911](https://github.com/PlagiatXXX/BookStrata/commit/9e22911e108ececb3525e6408b92801497d45c95))
* **ui:** добавить мобильный тулбар, градиентный фон и исправить иерархию заголовков ([336c9dd](https://github.com/PlagiatXXX/BookStrata/commit/336c9dd78939ec09a465fabefd4d608f9eb8213b))
* **ui:** добавить картинку 404 на страницы ошибок; fix: --profile full в deploy-server.sh ([51ebd76](https://github.com/PlagiatXXX/BookStrata/commit/51ebd76903f9ca99fe901ab18fe35d3859d8f852))
* **api:** заменить gemini/groq на openrouter в AI librarian; fix: CSP для Sentry de.sentry.io ([c4bbbc2](https://github.com/PlagiatXXX/BookStrata/commit/c4bbbc2ff877d155b046f6113e3af45c6674b4a7))
* **ui:** сменить poster на лендинге и заменить Tailwind-классы ([4ac2a99](https://github.com/PlagiatXXX/BookStrata/commit/4ac2a99a8aaa44fceb3a0d3004f937adb885c35f))
* добавить genre/tags в книги, автосохранение с тостом, dnd-фикс, лайтбокс ([8084c1a](https://github.com/PlagiatXXX/BookStrata/commit/8084c1abf26a6c059514828325d4952c289c5851))

### Bug Fixes

* **api:** удалять конфликтующие строки при merge книг ([8a0f8cd](https://github.com/PlagiatXXX/BookStrata/commit/8a0f8cd3a165a1fe4beeb1461d7b88be2bdaa466))
* **ci:** убрать линт-ошибки в router.spec ([f3c8aac](https://github.com/PlagiatXXX/BookStrata/commit/f3c8aac5ea3e9739c1db27c585c23390eea8e105))
* **ui:** восстанавливать скролл при back на полный контент страницы ([d6b6d18](https://github.com/PlagiatXXX/BookStrata/commit/d6b6d180da9e655a7a81bdc7effed2db72a365a6))
* **api:** сменить дефолт модели ИИ на бесплатную qwen3.6-35b-a3b-noreason ([02b9ace](https://github.com/PlagiatXXX/BookStrata/commit/02b9ace047216bf8f4c9119a37acc14ffff1e138))
* **api:** проверять статус ИИ-провайдеров пробной генерацией с кэшем на 60с ([35c8277](https://github.com/PlagiatXXX/BookStrata/commit/35c82771d6529b9c3663588b7ae8a8b2e35af9ee))
* **api:** запрет повторов в AI-библиотекаре и disclaimer реклами на странице автора ([aece1e1](https://github.com/PlagiatXXX/BookStrata/commit/aece1e1ec7a19a26138a3c17cba75d75062a6d8d))
* **ci:** убрать линт-ошибки в custom.spec ([8612648](https://github.com/PlagiatXXX/BookStrata/commit/8612648e0d576d06b4b97f9e3b015f989d5a4339))
* **ui:** устранить гонку scroll restore с React Router ([293b7a7](https://github.com/PlagiatXXX/BookStrata/commit/293b7a7b61bf724ca795223fae739622296a5497))
* **ui:** scroll restore для рекомендаций книг ([25b5cde](https://github.com/PlagiatXXX/BookStrata/commit/25b5cde78d5c6c4a82da82f83b47144d2ed6424d))
* **ui:** scroll restore для поиска книг в рейтингах ([e5c5713](https://github.com/PlagiatXXX/BookStrata/commit/e5c571353b42d601c1dca799e10b38d4a437c33d))
* **ui:** scroll restore для трендовых книг в рейтингах ([2527c3a](https://github.com/PlagiatXXX/BookStrata/commit/2527c3a30b5e315409ca2852c325597f3fa1f89e))
* **api:** исправить имя таблицы User в SQL-запросе тир-листов ([67f4f15](https://github.com/PlagiatXXX/BookStrata/commit/67f4f15df5ba80cac45360ede8630e68b3bd3f96))
* **ui:** передать undefined в mutate() для совместимости с TypeScript ([a3870a5](https://github.com/PlagiatXXX/BookStrata/commit/a3870a574e1c351d7e68b392fc1adf1915889003))
* **api:** исправить группировку книг автора ([badeeaa](https://github.com/PlagiatXXX/BookStrata/commit/badeeaa82bfd68e5ccb038c7ca720f96b47766ac))
* **ui:** обновить стиль кнопки знаменитости ([c7003e0](https://github.com/PlagiatXXX/BookStrata/commit/c7003e08b6f8ca9f76f3baba0293d6f408648429))
* **ui:** восстанавливать позицию после возврата из книги ([14c631d](https://github.com/PlagiatXXX/BookStrata/commit/14c631db99a879a3d79943cac8da0c851b725c4e))
* **ui:** исправить демо-авторизацию и устаревшие сессии ([da5b2ff](https://github.com/PlagiatXXX/BookStrata/commit/da5b2fff54d087ea8c279d8fd5261abdd3c8f39e))
* **ui:** исправить синхронизацию UI с сервером при ошибках сохранения книг и тир-листа ([7c0e62e](https://github.com/PlagiatXXX/BookStrata/commit/7c0e62e615ec21013fc80483e6852caa75238730))
* **ui,api:** диагностика ошибок API, иконка sidebar, загрузка данных после входа ([7fffc41](https://github.com/PlagiatXXX/BookStrata/commit/7fffc4198219e05a09d638beda5742305ba9e041))
* **api:** добавить Zod валидацию в admin reset-password route ([7716f99](https://github.com/PlagiatXXX/BookStrata/commit/7716f9993082d25cfae05f6eae78e6719301e4f0))
* **ui:** localMode для /new, дублирование тиров, кнопка auth, публичность по дефолту ([cfafecf](https://github.com/PlagiatXXX/BookStrata/commit/cfafecfaf3d897133de63f7611e5f121a1151d98))
* **ui:** добавить credentials include в api-client fetch ([d9e2e9d](https://github.com/PlagiatXXX/BookStrata/commit/d9e2e9d5dd6dbc3e4bd1c980b0b556fac94dfdab))
* **ui:** trim username/email перед отправкой в AuthForm ([5647c23](https://github.com/PlagiatXXX/BookStrata/commit/5647c23aa288d947d8ce7d97541d1b593aeee407))
* **api:** добавить trim/toLowerCase в Zod-схемы auth ([32a0d3e](https://github.com/PlagiatXXX/BookStrata/commit/32a0d3e1c20358089a57e74a4b27d9450a5763dd))
* **api:** нормализация username/email в register и trim в login ([6f654db](https://github.com/PlagiatXXX/BookStrata/commit/6f654db399bdf13e7c5eb7bad359d4f7d5a02339))
* **ui:** исправить обработку истёкших сессий и регистрацию в модалке ([6965378](https://github.com/PlagiatXXX/BookStrata/commit/6965378c0323d2ee48fc97e2cade0ada8e3cb9eb))
* **ui:** исправить поведение поиска на мобилке на странице рейтингов ([d0af8ff](https://github.com/PlagiatXXX/BookStrata/commit/d0af8ff198c933490a2c48b224b528fa261940ce))
* **ui:** санитизация analytics-ключей и явные analyticsKey в навигации ([fa47c12](https://github.com/PlagiatXXX/BookStrata/commit/fa47c12a53fbcccd95593d509575f484cdee81d4))
* **api:** совместимость readingGuide и стабильность авторизации ([46ad455](https://github.com/PlagiatXXX/BookStrata/commit/46ad455b2d1b570037dd7b1abba01c1472ddbc37))
* **config:** guard prerender.mjs от автозапуска при импорте ([d7fd742](https://github.com/PlagiatXXX/BookStrata/commit/d7fd742761a7e879ea6597b93bf0e71ce19ff1c0))
* **api:** ревью безопасности и качества ([fb8e60b](https://github.com/PlagiatXXX/BookStrata/commit/fb8e60bacda9598a3b447ccf2f38312d51ec61ba))
* **ui:** исправление иконок и перенос бейджа совпадения ([0199055](https://github.com/PlagiatXXX/BookStrata/commit/01990554acdaf374a07335396744f33838c4cf3d))
* **api:** добавление scope и complexity в тесты и explainMatch ([5d28818](https://github.com/PlagiatXXX/BookStrata/commit/5d2881843f91523be6e227f684fa413f4733687d))
* **api:** нормализовать значения гида и усилить промпт reading dna ([298f178](https://github.com/PlagiatXXX/BookStrata/commit/298f1786d9c3d6d1399c97bd203ade8161ad64fe))
* **ui:** исправить canonical полки и noindex несохранённых тир-листов ([f565f5f](https://github.com/PlagiatXXX/BookStrata/commit/f565f5fe2df81d37ce8ff6e509815cb16371bffb))
* **config:** починить автопродление SSL через webroot ACME в nginx ([5c13653](https://github.com/PlagiatXXX/BookStrata/commit/5c13653ff6fcdd91410d2724f5eceeea6bc8f806))
* **ui:** исправить вёрстку страницы книги ([99b8bc0](https://github.com/PlagiatXXX/BookStrata/commit/99b8bc08dc98b4a79bf4ba870bfa6bb969124f4b))
* **ui:** скрыть кнопку ЛитРес в рубрике «Где читать» и исправить положение иконки ([a2fe876](https://github.com/PlagiatXXX/BookStrata/commit/a2fe876648daa23464bb93568086c33427877bf9))
* **api,ui:** исправить trending ошибку и удаление книг с полки при добавлении в тир-лист ([66c5906](https://github.com/PlagiatXXX/BookStrata/commit/66c590662bb29e5793da30f82616291cba46f7f9))
* **ui:** заменить кнопку Читай Город на заглушку Bookstrata ([ea457c7](https://github.com/PlagiatXXX/BookStrata/commit/ea457c7e191a3ec5e2282667a63eb68202b5ae06))
* **ui:** заменить Google Fonts CDN на self-hosted шрифты ([b27f291](https://github.com/PlagiatXXX/BookStrata/commit/b27f29104f27029fdf505ebf8342cf5f055d426a))
* **ui:** оптимизация SEO-тегов страниц книг и коллекций ([e52332a](https://github.com/PlagiatXXX/BookStrata/commit/e52332af06cb0c59c82b364329cbe432a92abbb7))
* **config:** поддержка относительных путей в скрипте миграции OG-изображений ([6864d06](https://github.com/PlagiatXXX/BookStrata/commit/6864d06dbf1b84e11efc97b60d6048856f11da61))
* **api:** исправить импорты в скрипте миграции OG-изображений ([bcdd5e5](https://github.com/PlagiatXXX/BookStrata/commit/bcdd5e531d5bf1bb4637cf7abf91f6f0568513c0))
* **ui,api:** исправить SEO-ошибки и улучшить UX авторизации ([0a75305](https://github.com/PlagiatXXX/BookStrata/commit/0a753055d22635112a5a2084ef4b8111fea850fe))
* **api:** вернуть поле badges в публичный профиль пользователя ([2107c1c](https://github.com/PlagiatXXX/BookStrata/commit/2107c1c7ebf28c74ac006e5728de306001577962))
* **ui,api:** исправить useRef для React 19 и обновить тест getUserById ([000ea43](https://github.com/PlagiatXXX/BookStrata/commit/000ea43c99185c9e759c28379e71cec455848408))
* **ui:** исправить позиционирование изображений в карточках знаменитостей ([067f9c4](https://github.com/PlagiatXXX/BookStrata/commit/067f9c4c8c2556aaa1882efe13545ae81fc3c79a))
* **ui:** исправлен синтаксис FILL параметра Material Symbols (0,1 → 0..1) ([a60db52](https://github.com/PlagiatXXX/BookStrata/commit/a60db520fdba8bed2c156216bbae97d519939d2b))
* **api:** oauth state crypto + n+1 dedupe fix + security tests + dead code removal ([8b5eba5](https://github.com/PlagiatXXX/BookStrata/commit/8b5eba5d9fc7cdd32fc148bfe8e6cbce4eb24aea))
* **ui:** горизонтальный скролл страницы из-за скрытых тултипов цепочки контекста ([7475b7e](https://github.com/PlagiatXXX/BookStrata/commit/7475b7e3194a5f2ba9975c14d8c3e8c8a5b38a49))
* **ui:** подтягивание оценки книги при автозаполнении из каталога ([92a4b20](https://github.com/PlagiatXXX/BookStrata/commit/92a4b2058529b559c355e7787cd6954c74f604fc))
* **ui:** ссылка на страницу поддержки в футере ([5055d64](https://github.com/PlagiatXXX/BookStrata/commit/5055d643e2a47a8dce3da2d044c62cdbe98981ea))
* **ui:** карточки коллекций - настоящие ссылки вместо js-навигации ([0fe5094](https://github.com/PlagiatXXX/BookStrata/commit/0fe5094939d926e69076aac843c13a1f737490fb))
* **ui:** чинит мобильную адаптивность страницы книги и тулбара ([6824bc8](https://github.com/PlagiatXXX/BookStrata/commit/6824bc898edf642d8d17a324785deada35ecacfb))
* **ui:** перевести навигацию подборок на раздел рейтингов ([f1c7e55](https://github.com/PlagiatXXX/BookStrata/commit/f1c7e55ef6a2b8039cd834b94f44a982f1bfa7e6))
* **ui:** временно отключить ContentLock на странице книг для开放 доступа ([0d954e2](https://github.com/PlagiatXXX/BookStrata/commit/0d954e27e0cb9ee01c0f38abea033022d27da6bf))
* **api:** исправить Invalid Date в админке книг и ложный fuzzy-матч в каталоге ([0c21b89](https://github.com/PlagiatXXX/BookStrata/commit/0c21b89aa3a78bf1d4b3dea5ab9531ac3c52ca82))
* **api:** сохраняет личную обложку книги при склейке и убирает личные книги из авто-дедупа ([48e2966](https://github.com/PlagiatXXX/BookStrata/commit/48e2966dd2de4968af4549ad7ea35bf5698c4420))
* **api:** поиск книг в админке с нормализацией ё→е ([e7d8917](https://github.com/PlagiatXXX/BookStrata/commit/e7d8917bf976c87fa0258a9adde66f3dfe8eb9fb))
* **ui:** клик по книге в редакторе открывает модалку, а не страницу книги ([4d22393](https://github.com/PlagiatXXX/BookStrata/commit/4d2239329a4b0ddc382b86eeecebfef152a7b989))
* **api:** публикация книги не отбирает её у владельца и не плодит дубли в каталоге ([999b6de](https://github.com/PlagiatXXX/BookStrata/commit/999b6de8b0feff1546c9c59a82c6c10976432f38))
* **ui:** показывает заглушку вместо битой аватарки в профиле ([1c1f550](https://github.com/PlagiatXXX/BookStrata/commit/1c1f550138c1aaf8cd7b679b3f8e2d6b5eb8b4c7))
* **ui:** убирает дубли H1 на публичных тир-листах и в статьях блога ([bbc7e68](https://github.com/PlagiatXXX/BookStrata/commit/bbc7e68d5a195446811d355c2a81ad7e1ea1d97c))
* **ui:** возвращает маркеры списков в tiptap-контенте ([eb8d1c2](https://github.com/PlagiatXXX/BookStrata/commit/eb8d1c2af5bbc70deb03fa4ff58b59b35863bfa9))
* **ui:** делаем тултип погружения в контекст непрозрачным и поверх контента ([035ed68](https://github.com/PlagiatXXX/BookStrata/commit/035ed68ea350762dd3d49dfbfdf20fe1103e820c))
* **config:** убрать конфликтующий CSP бэкенда, расширить CSP nginx для Метрики/GA ([edf9580](https://github.com/PlagiatXXX/BookStrata/commit/edf9580024f927db94c2d4e9ead85c9f6dd25695))
* **config:** 301 без слэша и 404 для несуществующих публичных маршрутов ([3e9a28b](https://github.com/PlagiatXXX/BookStrata/commit/3e9a28b4a6fa41fd10228373dde5b29c29a811bc))
* **api:** проверка занятости slug до создания книги, retry транзакции при гонке ([273877b](https://github.com/PlagiatXXX/BookStrata/commit/273877b1e79860b8967bf9b8b4049c3cf8c28c1c))
* **api:** похожие книги не пересекаются с другими книгами автора ([69e6d80](https://github.com/PlagiatXXX/BookStrata/commit/69e6d8087b00e22537951f6756119e8408673e96))
* **api:** правильные имена колонок в релевантном поиске книг ([f86b68d](https://github.com/PlagiatXXX/BookStrata/commit/f86b68df57c7f346a70bf1ed108b0f6ccd7ca82b))
* **api:** учитывать JSON-снимки при сборе используемых обложек ([85acb48](https://github.com/PlagiatXXX/BookStrata/commit/85acb48d0b3723a33f5b480eddbf3044f90f5cc2))
* **api:** подгружать .env в скрипте зачистки обложек ([2c3a412](https://github.com/PlagiatXXX/BookStrata/commit/2c3a412823aa2bff1076140e508ca9488ea814c3))
* **ui:** display block для обложек книг — ссылки на книги (published) не растягивают полки ([5abe151](https://github.com/PlagiatXXX/BookStrata/commit/5abe151bbe26e0fed8215939dc071f45f448d670))
* **ui:** перезапрос данных через /api при SPA-фолбэке после 301-редиректа тир-листа ([1e56678](https://github.com/PlagiatXXX/BookStrata/commit/1e56678b155a2b6dc9d54fdad63f55e2865e6f53))
* **api:** вернуть независимые книги пользователей — снят матч по названию и unique-индекс identity ([c4e61d5](https://github.com/PlagiatXXX/BookStrata/commit/c4e61d5b7a75a230c8546436d0d66e98d93748e1))
* **api:** likes_count в select-листе DISTINCT-запроса тир-листов ([1346b46](https://github.com/PlagiatXXX/BookStrata/commit/1346b46e3fa3900b2694ad0970d58e84fd5c618b))
* **api:** реальные имена таблиц в SQL матчинга тир-листов ([aa61271](https://github.com/PlagiatXXX/BookStrata/commit/aa612717c698d82d09b3cc365f012214b5314d92))
* **ui:** ссылка на тир-лист со страницы книги использует slug ([194b5bc](https://github.com/PlagiatXXX/BookStrata/commit/194b5bc59bf0351db9350f87cc2d98771c26af3b))
* **api:** тир-листы не склеиваются с каталогом, матч листов на странице книги по названию и автору ([6f56822](https://github.com/PlagiatXXX/BookStrata/commit/6f568221a51718b99169b3e6292650c06acb0a2e))
* **ui:** скрытие самого дубля из кандидатов склейки и тост об ошибке merge ([7027ab3](https://github.com/PlagiatXXX/BookStrata/commit/7027ab346432216eb4ae18bd996d32cc5ce54411))
* **ui:** адаптивная ширина обложки книги по брейкпоинтам ([ef5f6a3](https://github.com/PlagiatXXX/BookStrata/commit/ef5f6a3a19a9b1f1ef41326b397b2fe25587c1e4))
* **ui:** нормализация относительных путей обложек и ограничение похожих книг ([345db0e](https://github.com/PlagiatXXX/BookStrata/commit/345db0ee04f5c1e62b7a4eb2b831d42aac641465))
* **api:** проверка Origin/Referer на /api/auth/refresh от CSRF ([bd24e5a](https://github.com/PlagiatXXX/BookStrata/commit/bd24e5ad62a83e4b2cd2a216112dc02e88e07b03))
* **ui:** типографский перенос длинного текста в тултипах контекста лонгрида ([a55277c](https://github.com/PlagiatXXX/BookStrata/commit/a55277cb6c331ac5c8b61f1adc8b949bcbf64451))
* **ui:** вернуть прежний размер обложки на мобильных ([96999ea](https://github.com/PlagiatXXX/BookStrata/commit/96999eac49c6327c2369a020cb2208dd12f661c6))
* **ui:** починить ввод тегов через запятую в админке ([3af1dfd](https://github.com/PlagiatXXX/BookStrata/commit/3af1dfd8e3386c4c2bb0a9811e9a5d3c442f700f))
* **api:** открыть публичные профили пользователей для неавторизованных ([69013aa](https://github.com/PlagiatXXX/BookStrata/commit/69013aad7cd6beadaaa17e188a721c2bde76e89d))
* **ui:** не закрывать редактор книги при сохранении, закрывать по публикации, тосты ([beb5272](https://github.com/PlagiatXXX/BookStrata/commit/beb5272b113114ab310de1fb37c7cae47909006f))
* **api:** backfill — записывать редакторский rating карточки в Book.rating ([c4db19c](https://github.com/PlagiatXXX/BookStrata/commit/c4db19c074b5315b4cf4e0ae5cde6fdd770b3801))
* **api:** backfill — таймаут транзакции 5 мин и матч по единственному кандидату названия ([9c03d5b](https://github.com/PlagiatXXX/BookStrata/commit/9c03d5b420a28864c9cc590ca5156c242d101ded))
* **api:** починить backfill-скрипт — честный dry-run, резолв автора, P2002-retry ([478f61f](https://github.com/PlagiatXXX/BookStrata/commit/478f61fb77bea44175f62dd66dbb7c0c0270cb4e))
* **config:** разрешить Google Fonts (Material Symbols) в CSP ([bcd183a](https://github.com/PlagiatXXX/BookStrata/commit/bcd183a7b38354cbd3846832b1f6812f74b32fdd))
* **config:** монтировать dist фронта в dist-books, не затирая код бэкенда ([9c967dc](https://github.com/PlagiatXXX/BookStrata/commit/9c967dca1ec760804a3d6a8fe40ec758648a574e))
* **ui:** отключить браузерный кэш для API-запросов ([b27d036](https://github.com/PlagiatXXX/BookStrata/commit/b27d03634abd15702cf3df0a675cd4100dbd71f3))
* **api:** убирает ограничение длины username в 20 символов ([96c4c45](https://github.com/PlagiatXXX/BookStrata/commit/96c4c452e64efd746b153dfb4cbd7b6f31dc0a00))
* **profile:** compact bio block, mobile profile header and save control; fix feedback service typing ([374dde2](https://github.com/PlagiatXXX/BookStrata/commit/374dde2a81308cdfcfbf95a6730cf97d49a947b6))
* **api:** добавляю rate limit на /api/auth/refresh ([718f227](https://github.com/PlagiatXXX/BookStrata/commit/718f22762064aa50e84b7d61d3303fe146dd7e04))
* **ui:** центрировать контент в карточках статистики на всех разрешениях ([ac66610](https://github.com/PlagiatXXX/BookStrata/commit/ac66610de068f79db0d86f3ce127dc690e490153))
* **ui:** убрать touch-none у обложек при drag-n-drop ([a525a10](https://github.com/PlagiatXXX/BookStrata/commit/a525a10fa1c17faef6d2a6d2228255b5b157dc81))
* **ui:** центрировать статистику активности на планшетах ([4750fe8](https://github.com/PlagiatXXX/BookStrata/commit/4750fe85c10203d7f7e27cb8baca53e9a93dddf0))
* **ui:** добавить /shelf в SPA-роуты nginx ([41600f3](https://github.com/PlagiatXXX/BookStrata/commit/41600f3d44310b9c658a90b5d0a42b9163cb6b8e))
* **ui:** вернуть /blog и /faq в nginx, добавить крошки на /templates и /history ([1450cd1](https://github.com/PlagiatXXX/BookStrata/commit/1450cd1739d28a840c78aeb08fe6e03ba79d554e))
* **ui:** автовход после регистрации без гонки с ProtectedRoute ([67b8c5d](https://github.com/PlagiatXXX/BookStrata/commit/67b8c5d8698edde0b5dd84868136f425dacde7df))
* **ui:** показывать онбординг демо-режима один раз на браузер ([c84ff88](https://github.com/PlagiatXXX/BookStrata/commit/c84ff88def798c49626609fb562229a69092e435))
* **config:** проксировать /rss.xml на бэкенд в nginx ([7310f8d](https://github.com/PlagiatXXX/BookStrata/commit/7310f8d9820444212f1801af9d22ea3f0b5eb680))
* **ui:** заменить vh на dvh в модалках и поповерах ([b4a5216](https://github.com/PlagiatXXX/BookStrata/commit/b4a521655721f8ae83346e57039d06a930825dde))
* **ui:** исправить скрытие секций reveal-анимацией при позднем монтировании ([94af196](https://github.com/PlagiatXXX/BookStrata/commit/94af19647f595ce9f6886842c57a49a3201648db))
* **ui:** подключить Яндекс.Метрику через index.html вместо JS-бандла ([f2b1aa2](https://github.com/PlagiatXXX/BookStrata/commit/f2b1aa276f5e4119efd5f550e205310c799d23e0))
* **ui:** отправлять page_view в GTM при SPA-переходах ([b5f292d](https://github.com/PlagiatXXX/BookStrata/commit/b5f292def4296d2c5f3daeb3e144bbea469c8485))
* **config:** разрешить поддомены google-analytics в CSP ([cc20eb7](https://github.com/PlagiatXXX/BookStrata/commit/cc20eb71b4577a172e06f97f0b77ddf6c0f03529))
* **ui:** починить плавный скролл онбординга демо-режима ([9e5c57f](https://github.com/PlagiatXXX/BookStrata/commit/9e5c57f4f227bd199895a97b3a6b271b51459b16))
* **config:** не индексировать профили пользователей ([30113f1](https://github.com/PlagiatXXX/BookStrata/commit/30113f14b26ee3dfd82ce9efb14a64fc26aab7e0))
* **api:** раздавать проксированные обложки через CDN вместо raw-S3 ([01446c4](https://github.com/PlagiatXXX/BookStrata/commit/01446c4f414cfec2f891b817a357e7582ee668fa))
* **ui:** вынести дефолтные токены темы в глобальные стили ([c51bccd](https://github.com/PlagiatXXX/BookStrata/commit/c51bccd5d8e45b5514ce51ba81474b2dafefe1e5))
* **ui:** убрать прокси-ресайз для CDN-изображений (LCP +1.7s) и async-css-plugin (FCP 6.3s) ([f1d680c](https://github.com/PlagiatXXX/BookStrata/commit/f1d680c35bd8d4966500e6b67bbc36aa9cadde25))
* **config:** CSP в одну строку для HTTP/2 ([74036b4](https://github.com/PlagiatXXX/BookStrata/commit/74036b40c596ff69cfecdc0d1c5111fd415f9e97))
* **ui:** убрать auto-rows-[180px] в сетке коллекций, карточки наезжали на нижний блок ([1d07b84](https://github.com/PlagiatXXX/BookStrata/commit/1d07b84229a660d7690872141ffa96c993202191))
* **ui:** убрать шум пререндера из аналитики и исправить метрики в админ-дашборде ([bb552e0](https://github.com/PlagiatXXX/BookStrata/commit/bb552e0d2de86b797b7d52508df2a182661cb1b9))
* **ui:** убрать preload library-bg.webp из index.html (засорял консоль на других страницах) ([fea543c](https://github.com/PlagiatXXX/BookStrata/commit/fea543c19666eea61f6a2eaebe82700cc55a825b))
* **ui:** закрыть <noscript> в async-css-plugin (ломал DOM) ([c439276](https://github.com/PlagiatXXX/BookStrata/commit/c4392768e7670ff6e1d9650e30ac850890dc782a))
* **ui:** устранить preload warning и 401 при загрузке у гостей ([2c72e28](https://github.com/PlagiatXXX/BookStrata/commit/2c72e282293b14d2568690c1e0f343526ba7d4a6))
* **api:** предотвратить цикл refresh токена для гостевых запросов ([c7fe11c](https://github.com/PlagiatXXX/BookStrata/commit/c7fe11c189a88cfb4eb1dd6ae63037a8e33d0c4d))
* **ui:** удалить неиспользуемые импорты ChevronLeft/ChevronRight в Header ([3e7baf2](https://github.com/PlagiatXXX/BookStrata/commit/3e7baf23dd302296cb8dc15a16fa0792274c4cd5))
* **ui:** удалить неиспользуемые импорты и параметры (lint) ([745977b](https://github.com/PlagiatXXX/BookStrata/commit/745977b8a7c3acb0dc23ebdc46d418a1b6ab1724))
* **ui:** предотвратить ретрей-цикл refresh токена при 401 ([25279b3](https://github.com/PlagiatXXX/BookStrata/commit/25279b32e03ce39118d48e12471112fd1d94aca8))
* **ui:** обрезать вопросы AI из описания книги ([e10be5c](https://github.com/PlagiatXXX/BookStrata/commit/e10be5ced9f7e0f5fe04a156cd37f7d1d8c7eb8e))
* **api:** убрать лишние комментарии AI из описания книги ([dcd959f](https://github.com/PlagiatXXX/BookStrata/commit/dcd959f09b3838bd08df228483a5ff13e1d9d1e2))
* **ui:** добавить cdn.jsdelivr.net и transparenttextures в CSP connect-src ([53fd463](https://github.com/PlagiatXXX/BookStrata/commit/53fd463bd12c80eed7561a6981394e4d00fa0646))
* **ui:** не загружать яндекс.метрику в dev-режиме ([6b5838b](https://github.com/PlagiatXXX/BookStrata/commit/6b5838b3bb0cb7af99d1009bc6a1c060aae66b31))
* **api:** добавить pageType 'celebrity' в JSON Schema валидацию AI Librarian ([6f58c9c](https://github.com/PlagiatXXX/BookStrata/commit/6f58c9ce6fef0a388b667853650ac5cfb28f1cc0))
* **api:** исправить получение коллекций в админке — ответ с пагинацией не разворачивался в массив ([7650766](https://github.com/PlagiatXXX/BookStrata/commit/7650766038bd24ac8ea1d6a337e802be7b15cc20))
* **ui:** исправить SEO метаданные на главной, /rankings и /templates ([a631c63](https://github.com/PlagiatXXX/BookStrata/commit/a631c63ec6939c77f8130888e87efacd91e4c07e))
* **api:** добавить tiebreaker id в orderBy findPublic для стабильной пагинации ([48a420f](https://github.com/PlagiatXXX/BookStrata/commit/48a420f6f5c6f1b6038022c68d072f1770e0feba))
* **ui:** публичные тир-листы, z-index AiLibrarian, мобильная вёрстка, публичная аналитика ([1938207](https://github.com/PlagiatXXX/BookStrata/commit/1938207f231704e34b78af45e76a0347cdfcee52))
* **api:** убрать isAuthenticated для page_view, добавить ym hit и breadcrumbs ([64bc698](https://github.com/PlagiatXXX/BookStrata/commit/64bc698d662d8894b44a2fc81a00b8ccf2545d10))
* **ui:** добавить домены PostHog в CSP ([0a31660](https://github.com/PlagiatXXX/BookStrata/commit/0a31660d5d4c94c4a27c9e388baf0290867df3cd))
* **ui:** SEOHead в CollectionPage, pageHasContent ждёт хотя бы один SEO-тег ([cb3b514](https://github.com/PlagiatXXX/BookStrata/commit/cb3b5144fbf34f8cb5a005dd188cb5d14b121bfe))
* **ui:** исправить дублирование description на страницах коллекций ([bf02155](https://github.com/PlagiatXXX/BookStrata/commit/bf021558722f8665995b6c3fbe0534e3fbefb61a))
* **api:** переписать импорт из LiveLib под новую архитектуру Next.js SPA ([ad5dc06](https://github.com/PlagiatXXX/BookStrata/commit/ad5dc06cfbdad2ce56e74ab7e6a3c7e5c8acf559))
* **ui:** исправить пустые обложки при скачивании тир-листа и улучшить dnd ([43ba9b2](https://github.com/PlagiatXXX/BookStrata/commit/43ba9b28423796edc4ad51d332ba2b0d20a66896))
* **config:** оптимизировать конфиг для SEO-пререндера и исправить security-заголовки ([ffda906](https://github.com/PlagiatXXX/BookStrata/commit/ffda9064aa38d27dd59f4950e08323ae5fd02fb1))
* **ui:** исправить порядок перехвата роутов пререндера и дублирование бренда в title ([ae89f41](https://github.com/PlagiatXXX/BookStrata/commit/ae89f4145ebf989aad4352385ef6f787062d4a6c))
* **ui:** исправить формирование OG image URL для относительных путей ([1ab79fe](https://github.com/PlagiatXXX/BookStrata/commit/1ab79fe8941116ef76e6ab09473bb9f7a11e5f7c))
* **ui:** исправить получение коллекций при пагинированном ответе с meta ([625dde4](https://github.com/PlagiatXXX/BookStrata/commit/625dde40ea88a5b9e380e3c6182f3d2aea84d62e))
* **api:** отключить подпись (signed) для куки refreshToken ([6c2c370](https://github.com/PlagiatXXX/BookStrata/commit/6c2c370affd7bfcd7c899bc688de9cfe1fca4a5b))
* **api:** убрать инвалидацию refresh-токена при logout ([7134cda](https://github.com/PlagiatXXX/BookStrata/commit/7134cdad25eb4d7553f9096e2ebb8e522e330e38))
* **api:** убрать обязательную авторизацию с GET /api/ai/librarian/status ([349e1e8](https://github.com/PlagiatXXX/BookStrata/commit/349e1e83bb551c8b9ab1b555ca01db2a221b3d90))
* **api:** добавить кастомный JSON-парсер для пустого тела в auth-роутах ([a553614](https://github.com/PlagiatXXX/BookStrata/commit/a553614727cc99ab09b0e441e9f5a38dc70b7ff0))
* **api:** добавить bodyLimit:0 для refresh-роута, чинит 400 на пустом JSON теле ([46d93cf](https://github.com/PlagiatXXX/BookStrata/commit/46d93cf21652efb52dd67d9bec1bbef21d321379))
* **ci:** отдавать spa-index.html как fallback, дедуплицировать head в пользу последнего тега ([8f1177a](https://github.com/PlagiatXXX/BookStrata/commit/8f1177a742630e89f9405abca024a302c129159f))
* **ci:** детектить animate-pulse по всему root в prerender для корректного определения загрузки ([671b2ea](https://github.com/PlagiatXXX/BookStrata/commit/671b2ea7c80f998417b37bda373d4132eac1d0b1))
* **ci:** добавить await перед req.response() в prerender для обработки ошибок ([0a2ce34](https://github.com/PlagiatXXX/BookStrata/commit/0a2ce34bdf46c8b2f139ab40e6360c79cf33f4b1))
* **config:** подавить неавторизованные API-запросы при пререндере ([6ff4827](https://github.com/PlagiatXXX/BookStrata/commit/6ff4827a7bc11dcbe3248bccd296e278ad09c178))
* **ci:** исправить крэш prerender при закрытии страницы и 415 на auth/refresh ([5b62846](https://github.com/PlagiatXXX/BookStrata/commit/5b6284694b0720c235f751f84186bb1571913b66))
* **ci:** проксировать API через Playwright route handler вместо локального сервера ([6f820fb](https://github.com/PlagiatXXX/BookStrata/commit/6f820fb5808000e9d3f36ccbb47956855c41e4d3))
* **ci:** возвращать Content-Length в прокси + animate-pulse только в <main> ([755eb7b](https://github.com/PlagiatXXX/BookStrata/commit/755eb7b37392f231c44331723e7186ac6cab480e))
* **ci:** resp.status — свойство, а не метод в Playwright ([b465d24](https://github.com/PlagiatXXX/BookStrata/commit/b465d24eab946d72881c14d186589d79c64754a3))
* **ci:** исправить IPv6/IPv4 mismatch в prerender + диагностические логи ([6681752](https://github.com/PlagiatXXX/BookStrata/commit/668175289190b96cf75616f5cb5e48285287c032))
* **ci:** пробросить порт 8080 бэкенда на хост для prerender ([c0fe9eb](https://github.com/PlagiatXXX/BookStrata/commit/c0fe9ebbdf4aa52b68c7f34452522220b80f0d45))
* **config:** починить 404 на SPA-роутах и пустую страницу при загрузке ([bb54668](https://github.com/PlagiatXXX/BookStrata/commit/bb5466861b391ea8ad169c38072e2f9f06b504b3))
* **ci:** передавать DATABASE_URL с localhost для экспорта коллекций ([1eae2f9](https://github.com/PlagiatXXX/BookStrata/commit/1eae2f945c06ad4d403edbc0d6dde7542de0a30a))
* **ci:** prerender коллекций больше не зависит от живого API ([cd4ec6b](https://github.com/PlagiatXXX/BookStrata/commit/cd4ec6b24c207ac134dbdbb629af593918de4517))
* **api:** исправить рассинхрон имён событий и добавить session_heartbeat ([cff39cc](https://github.com/PlagiatXXX/BookStrata/commit/cff39ccad480b787a751a0b1498ee7a418087941))
* **ci:** перенести swap dist до перезапуска nginx в deploy-server.sh ([2a5b472](https://github.com/PlagiatXXX/BookStrata/commit/2a5b47238cfb0cf0d273b6e0dd7294fcc62db26a))
* **ci:** prerender через https://localhost с отключением TLS ([84d9f04](https://github.com/PlagiatXXX/BookStrata/commit/84d9f04d0ae54b4ec4e4410260827f5215b04258))
* **ci:** prerender без лишних mv — dist уже содержит новую сборку ([932675f](https://github.com/PlagiatXXX/BookStrata/commit/932675f6ddc8e98bc5e4c80fa0e6fd0115bfbc79))
* **ci:** перенести prerender после перезапуска бэкенда ([60f9983](https://github.com/PlagiatXXX/BookStrata/commit/60f9983075454cc608df888ea041d41b54700765))
* **ui:** убрать дублирование | BookStrata в title на /topics/ ([c2ce862](https://github.com/PlagiatXXX/BookStrata/commit/c2ce8626d3a5efd4673d3c428bf3ad120b51e9f2))
* **seo:** читать названия категорий из category-ids.json вместо raw id ([798b20b](https://github.com/PlagiatXXX/BookStrata/commit/798b20b93dba5fe4f572f207dc8d90770ac6a9a5))
* **ui:** сохранять spa-index.html для SPA-роутов без prerender ([c769c8a](https://github.com/PlagiatXXX/BookStrata/commit/c769c8acbf912af299c4b9cd38c5ff69afb9e692))
* **config:** не удалять скрипты в fallback — React сможет гидратироваться ([5599deb](https://github.com/PlagiatXXX/BookStrata/commit/5599deb27db4dcc430b6ef3dae0b5e61be65145d))
* **config:** вернуть ожидание title в pageHasContent, убрал преждевременный return ([07d2104](https://github.com/PlagiatXXX/BookStrata/commit/07d21048d6e7945e03e52ebdb37a8f46c968ddc3))
* **config:** смягчить детекцию контента и заменить abort на fulfill в prerender ([9a85c0c](https://github.com/PlagiatXXX/BookStrata/commit/9a85c0cd4fd7ce52a9729bd6c665af579e8afe8c))
* **config:** исправить ожидание контента и SEO-мета-тегов в prerender ([dc11238](https://github.com/PlagiatXXX/BookStrata/commit/dc112385f0a40f55ceac7af112fc7d23f2233748))
* исправить undefined в fallback title и canonical при prerender ([4e0e7f1](https://github.com/PlagiatXXX/BookStrata/commit/4e0e7f1d28c5346f895faa4be42e32579924aa7f))
* **api:** pageHasContent теперь ждёт canonical вместо поторнего title ([2f3f58c](https://github.com/PlagiatXXX/BookStrata/commit/2f3f58c7ed275529a15855a996de22175f971c9c))
* **api:** исправить prerender — title не сохранялся в пререндеренный HTML ([4ecde8c](https://github.com/PlagiatXXX/BookStrata/commit/4ecde8cdf2561672972719c8665f1af3762ae494))
* **config:** улучшить prerender — ждать контента, а не заголовка, добавить fallback ([e6074c5](https://github.com/PlagiatXXX/BookStrata/commit/e6074c5c54bcfee709e3640b41fdb0bd759ba621))
* **ui:** исправить синтаксис @custom-variant hover-only для Tailwind v4 ([6ba653f](https://github.com/PlagiatXXX/BookStrata/commit/6ba653fc09be719f7e420a291d8d02f50777a98e))
* **ui:** починить яндекс метрику, порядок полей в админке, подсказку в коллекции ([10e551a](https://github.com/PlagiatXXX/BookStrata/commit/10e551a186a981c64d8d5e34359b03ff596bd856))
* **ui:** добавить sm: префикс к grid классам для адаптивности карточек ([db5f7df](https://github.com/PlagiatXXX/BookStrata/commit/db5f7df4c60a318101858fa1ad1d4cab86d2694f))
* **ui:** убрать иконку Hash из плашек тегов, чтобы не было лишнего пробела ([24f68a9](https://github.com/PlagiatXXX/BookStrata/commit/24f68a9ca1b9d4ad468ee8eb69e04875652aeb3f))
* **config:** настроить 404 для несуществующих страниц, редирект www, clean-param ([ef4de1b](https://github.com/PlagiatXXX/BookStrata/commit/ef4de1be8062d3ce4301647c3fcbbebfcf03b9c6))
* **api:** добавить таймаут 10с для curl при отправке Telegram-отчёта ([f16af06](https://github.com/PlagiatXXX/BookStrata/commit/f16af068dc76965f891f5541f71173f745f4c6b6))
* **ci:** добавить таймауты в скрипт отчёта чтобы не зависал ([c409030](https://github.com/PlagiatXXX/BookStrata/commit/c4090308fed76acf04916e48526fa57b407b82be))
* **ui:** починить яндекс метрику, линтер, бэкап и prerender-крон ([48643b4](https://github.com/PlagiatXXX/BookStrata/commit/48643b466187efa8edd0c7bede04c9a3579b6def))
* **ui:** исправить тост сессии, breadcrumbList canonical, prerender и мобильную админку коллекций ([24bc351](https://github.com/PlagiatXXX/BookStrata/commit/24bc351473c1514dd155f3cd514dab623f28642f))
* **ui:** исправить пустой тир-лист в коллекциях и выравнивание ([2c9d184](https://github.com/PlagiatXXX/BookStrata/commit/2c9d18468a88f246efe35f6c5b3147cd94d82056))
* **ui:** починить работу Вебвизора Яндекс Метрики ([59e7592](https://github.com/PlagiatXXX/BookStrata/commit/59e7592014d8aa153b033338947c6daee8ce520c))
* **ui:** замедлить анимацию открытия 3D-книги в BookScene ([396817e](https://github.com/PlagiatXXX/BookStrata/commit/396817e9aaac19882bc7775f86e6eb9a6ebe9c38))
* **ui:** починить 404 на /community, сброс кэша accentColor после сохранения ([685ecfe](https://github.com/PlagiatXXX/BookStrata/commit/685ecfe853c0e7dc957630ffa6997c2d121412cc))
* **ui:** исправить barrel-файлы после унификации export default ([af7164c](https://github.com/PlagiatXXX/BookStrata/commit/af7164cf7517331b3b6c0632b3c5a82eac65f4cb))
* **ci:** убрать npm prune — он удаляет нужные пакеты (dotenv) из-за неверной маркировки в lock-файле ([86d4230](https://github.com/PlagiatXXX/BookStrata/commit/86d4230649d6b5731f7ea8afb08a5c587a229c58))
* **ci:** перенести npm prune в builder — убрать дублирующее копирование node_modules ([efcbc85](https://github.com/PlagiatXXX/BookStrata/commit/efcbc8541c51f98cf438ea4e3521057bc91d0b2a))
* **ci:** ускорить Docker-сборку бэкенда в 10 раз ([9229b46](https://github.com/PlagiatXXX/BookStrata/commit/9229b460fc15b4380ddddf49f0490f8ce49b87dc))
* **api:** исправить 504 timeout при поиске обложек и путаницу автора/названия при парсинге с LiveLib ([88a3c0d](https://github.com/PlagiatXXX/BookStrata/commit/88a3c0de8a1ff74c94cf4f7b1dd8b6179a365a69))
* **ci:** исправить prerender коллекций после смены SEO-тайтла ([2a56b1a](https://github.com/PlagiatXXX/BookStrata/commit/2a56b1ad5041ece555f846e1f016e447dbda548b))
* **ui:** убрать дублирование '| BookStrata' в RankingsPage, исправить лог finalTitle в prerender ([ca3a9fb](https://github.com/PlagiatXXX/BookStrata/commit/ca3a9fbac403f25bdf5332b8ce7a56f421ae8ada))
* **api:** исправить сохранение тир-листов с UUID — не создавать новый при каждом save ([46927e0](https://github.com/PlagiatXXX/BookStrata/commit/46927e04585e809d5b48b0a74ff39ffa1551b5b4))
* **ui:** prerender коллекций — fallback title, canonical, '/rankings' ([8acb4b9](https://github.com/PlagiatXXX/BookStrata/commit/8acb4b92aea04a79d1ed2a15e26a55d3a9704e90))
* **api:** перейти на node:20-bullseye-slim — OpenSSL 1.1 из коробки для Prisma ([72fd799](https://github.com/PlagiatXXX/BookStrata/commit/72fd799ef3ab3dfff97fa338b5f3e9e878b9c133))
* **api:** сменить node:20-alpine на node:20-slim для совместимости с Prisma без Alpine-репозиториев ([f266e0a](https://github.com/PlagiatXXX/BookStrata/commit/f266e0a2258b47c4612eb8b6df8802696e3317ac))
* **api:** openssl1.1-compat и PRISMA_ENGINES_MIRROR для сборки Docker на Alpine ([1572b25](https://github.com/PlagiatXXX/BookStrata/commit/1572b259a5f5e56fd77c7e680047dfe594d36eb3))
* **api:** вернуть COPY package.json в production-стадию Dockerfile ([7221ced](https://github.com/PlagiatXXX/BookStrata/commit/7221ced7f403196c7eaf84ad44c94a7de0ddec35))
* **api:** починить Docker сборку — зеркало npm registry и --no-install для prisma generate ([7337194](https://github.com/PlagiatXXX/BookStrata/commit/733719438c3f007128dd96c49430671944026a07))
* **ci:** удалить apk add openssl — node:20-alpine уже содержит libssl/libcrypto ([7dd5b4a](https://github.com/PlagiatXXX/BookStrata/commit/7dd5b4a28f33d4a02bfd5f20e82464dc347c33ed))
* **api:** корректный 404 для несуществующих страниц, noindex для status.bookstrata ([1ec95f7](https://github.com/PlagiatXXX/BookStrata/commit/1ec95f776031ed6e6d3ead4161eca238c0a62d49))
* **api:** убрать editorialNote из seed и export до добавления в схему ([4d4dcac](https://github.com/PlagiatXXX/BookStrata/commit/4d4dcacf10cb2cbdaf3c4867a8d425450afc721d))
* **ui:** убрать autoFocus в модалках поиска и просмотра книг ([9dbd9d3](https://github.com/PlagiatXXX/BookStrata/commit/9dbd9d3927d4a8676da154183827b15153b055a5))
* **ci:** убрать apk add openssl из builder, опционально в production ([fd84622](https://github.com/PlagiatXXX/BookStrata/commit/fd846226c1c731e61867a142364f616bd61114f8))
* **ui:** скролл модалки просмотра книги в начало, отключить клик на оверлей в админке ([edbe706](https://github.com/PlagiatXXX/BookStrata/commit/edbe706cac49a68a89b46ecca8149f74369bc367))
* **api:** добавить явные DNS для app-контейнера ([38119bb](https://github.com/PlagiatXXX/BookStrata/commit/38119bb83c4faf8da6343ea99a83875aa32c64dc))
* **ui:** не закрывать модалку по клику на оверлей, сохранять категорию в URL ([8159b94](https://github.com/PlagiatXXX/BookStrata/commit/8159b9432a75a93aae218d61d7514cabdf416ff0))
* **config:** заменить ts-node на tsx для prisma seed ([78c148e](https://github.com/PlagiatXXX/BookStrata/commit/78c148e2a1f0f3870ff4681ad2fda7ccc6348222))
* **api:** исправить генерацию sitemap.xml — статические страницы не оборачивались в xmlTag ([10b2910](https://github.com/PlagiatXXX/BookStrata/commit/10b2910327de069d4933e26b252276224f81a274))
* **ui:** добавить отступ между тегами и футером на странице коллекции ([7824728](https://github.com/PlagiatXXX/BookStrata/commit/782472863df7eb5877fee25951a478ed23be09da))
* **ui:** заменить mockData на API в сетке коллекций, убрать блок bookCovers ([32a0af0](https://github.com/PlagiatXXX/BookStrata/commit/32a0af05e11223a5529d2c2efe60806f0fbcb2dc))
* **ui:** убрать classics-ever и young-adult из списка коллекций ([df2918a](https://github.com/PlagiatXXX/BookStrata/commit/df2918acef4ce7c914d137908a71f173f87785ac))
* **ui:** добавить CSS для корректного отображения тир-листов в коллекциях ([69b4fee](https://github.com/PlagiatXXX/BookStrata/commit/69b4fee9fd2e78654371e446412c64447c49a8ab))
* **api:** добавить best-mystery, sci-fi, non-fiction-top в сид коллекций ([50846a1](https://github.com/PlagiatXXX/BookStrata/commit/50846a1d388fd1a6e30ed41b4ec705b4de47d062))
* **api:** вернуть оригинальный Dockerfile — дождаться окончания DDoS ([65b6fde](https://github.com/PlagiatXXX/BookStrata/commit/65b6fde920b0c53d89f89af884a3ec0ab56d8c93))
* **api:** apk add openssl — игнорировать ошибку при DDoS на CDN Alpine ([b73a074](https://github.com/PlagiatXXX/BookStrata/commit/b73a074725baefab7e94aaa1eef457d9dda1e4da))
* **api:** prisma upsert не принимает null для JSON-полей tiers/books ([8a798ad](https://github.com/PlagiatXXX/BookStrata/commit/8a798ad288bc8b0e243b8d82b4daed71fb798cfe))
* **api:** прямой node entry point для prisma generate вместо npm run ([cdd3fb3](https://github.com/PlagiatXXX/BookStrata/commit/cdd3fb3373205e6e4644b61acdfe4189644b8d30))
* **api:** сбросить Docker-кэш npm ci, заменить прямой путь prisma на npm run ([6ee1910](https://github.com/PlagiatXXX/BookStrata/commit/6ee1910a7c976558b1d3cddd73de9138b7585070))
* **api:** prisma generate через node_modules/.bin, без npx ([8a6868d](https://github.com/PlagiatXXX/BookStrata/commit/8a6868d0f0f56f40cb3bc826c7a517602c05dae2))
* **api:** отключить npx install при prisma generate (net issues) ([27b16cb](https://github.com/PlagiatXXX/BookStrata/commit/27b16cb0ced72352bd68b11f896d5b5863fb16df))
* **ui:** починить мета-теги тир-листов и fallback в prerender ([e091c2e](https://github.com/PlagiatXXX/BookStrata/commit/e091c2e4071c1e3a9dda263a0632732a03bc6640))
* **api:** переместить prisma в devDependencies, починить сборку Docker ([681a3e5](https://github.com/PlagiatXXX/BookStrata/commit/681a3e5e9d61098a7b8b45a6eaf64f3044ac6082))
* **ui:** убрать дублирование BookStrata в хлебных крошках ([e0bb6db](https://github.com/PlagiatXXX/BookStrata/commit/e0bb6dbad625329980cacb13bc7a11d243a930bd))
* **ui:** убрать console.log, добавить хлебные крошки, комментарий в prerender ([5c9a84e](https://github.com/PlagiatXXX/BookStrata/commit/5c9a84e4d302e856fd3cafafead2eeb025a18864))
* **ui:** починить SEO-заголовки, добавить хлебные крошки на тир-листы, исправить sitemap ([f0db411](https://github.com/PlagiatXXX/BookStrata/commit/f0db411de35d8ed76f8dbf1bc95c441ba650415e))
* **api:** ускорить prerender, добавить fallback title из slug и cron-скрипт ([35c8b11](https://github.com/PlagiatXXX/BookStrata/commit/35c8b111eb7bf60fc7edd2ca81dddf7b7078860d))
* **ui:** направить «Главную» на дашборд, исправить stats мобильную вёрстку и ссылки ([7146f38](https://github.com/PlagiatXXX/BookStrata/commit/7146f38f82eaf7027a61f43e19bc1d61f73a0697))
* **ui:** добавить CDN/S3/fonts в CSP и убрать authMiddleware из прокси ([c3ffdc6](https://github.com/PlagiatXXX/BookStrata/commit/c3ffdc6ab7ca957a7d5f1a976440391984b5b67c))
* **api:** перенести prisma из devDependencies в dependencies ([d63df6d](https://github.com/PlagiatXXX/BookStrata/commit/d63df6ddf5ed9da04fc98c92a9b36825731c6929))
* **api:** использовать локальный prisma вместо npx ([5bd0805](https://github.com/PlagiatXXX/BookStrata/commit/5bd0805cc8b30299a7d7cb9b54cfab31f463d5f2))
* **api:** вернуть npx prisma generate вместо npx --no-install ([cf91a9d](https://github.com/PlagiatXXX/BookStrata/commit/cf91a9d842e3858c7a0f128f9650f7f1829c189e))
* **ui:** починить экспорт PNG — обложки книг отображались пустыми ([1acdaf4](https://github.com/PlagiatXXX/BookStrata/commit/1acdaf4f0a104079ff24c974b183df2c4af10a10))
* **config:** вернуть оригинальную структуру Dockerfile ([cf6a07c](https://github.com/PlagiatXXX/BookStrata/commit/cf6a07ce673f72a7113478dcd802e0deca2de46b))
* **config:** объединить npm ci и prisma generate в один RUN ([bd07093](https://github.com/PlagiatXXX/BookStrata/commit/bd070937a79766ef264b035995622eaf3203459d))
* **config:** откатить Dockerfile на npx prisma generate ([5a2c19b](https://github.com/PlagiatXXX/BookStrata/commit/5a2c19b3926fb14880445f7b7b155bd8af249cbb))
* **config:** использовать npx --prefer-offline для prisma generate в Docker ([1879610](https://github.com/PlagiatXXX/BookStrata/commit/1879610021819110a3b8829d9c90a86934467516))
* **config:** использовать локальный prisma вместо npx для генерации клиента ([99365bd](https://github.com/PlagiatXXX/BookStrata/commit/99365bd936223e0bdc5948795af29b8e4eb638aa))
* **config:** исправить пререндер и раздачу статики для публичных тир-листов ([9935692](https://github.com/PlagiatXXX/BookStrata/commit/99356923739dbd5eaf9cf0e98eb03ad342567d4a))
* **ci:** защитить mv dist dist.old от отсутствующего dist в deploy-server.sh ([518fdca](https://github.com/PlagiatXXX/BookStrata/commit/518fdca8bdd019ce12ffff366d972b507aa8b531))
* **ui:** вырезать content-length из заголовков прокси в prerender'е ([078afc5](https://github.com/PlagiatXXX/BookStrata/commit/078afc5294f3600858624221cf130ee981c856b6))
* **ui:** вернуть useEffect в SEOHead — react-helmet-async v3 + React 19 не hoist'ит теги в head ([cbf2630](https://github.com/PlagiatXXX/BookStrata/commit/cbf2630264ca44f38968fd781430b408522df7b0))
* **ui:** убрать глобальный SEOHead из App.tsx, добавить SEOHead на NotFoundPage ([b43d1ab](https://github.com/PlagiatXXX/BookStrata/commit/b43d1ab759d5b3f8320080823bd88f7960e8653e))
* **ui:** ждать "— книжный тир-лист" для определения loaded-состояния в prerender ([894a28c](https://github.com/PlagiatXXX/BookStrata/commit/894a28c35de0f821bf428010787bf8847b508ad9))
* **ui:** всегда выставлять API_URL для prerender'а, без healthcheck-условия ([50f40b4](https://github.com/PlagiatXXX/BookStrata/commit/50f40b4a7927c00693e42c5942cb442c57121d87))
* **ui:** починить prerender публичных тир-листов ([8d6b21e](https://github.com/PlagiatXXX/BookStrata/commit/8d6b21e8b0f04ede193a259f8e63b45573a0fa60))
* **ui:** добавить логирование всех прокси-запросов в prerender для диагностики ([9a7a07b](https://github.com/PlagiatXXX/BookStrata/commit/9a7a07bdb2b0d47ef9b9a6caaa0053c2849c115a))
* **ui:** добавить диагностику ошибок прокси в prerender и исправить баг с Promise в логе ([608a5c3](https://github.com/PlagiatXXX/BookStrata/commit/608a5c370b8be7306fbcd2d77c7c154b4cd67f20))
* **ui:** защита от двойной отправки заголовков в API-прокси prerender'а ([57e9606](https://github.com/PlagiatXXX/BookStrata/commit/57e9606fa53674752bda9237455d624ab4c0e8a3))
* **ui:** проксировать API при пререндеринге тир-листов для корректного title и SEO ([b0e7edc](https://github.com/PlagiatXXX/BookStrata/commit/b0e7edcf68239cc924b0ddc58553fdeaafbdebe1))
* **ci:** исправить атомарный swap dist в deploy-скрипте ([2f6a26a](https://github.com/PlagiatXXX/BookStrata/commit/2f6a26a478650ff8abe02d9be1c922d867f8e983))
* **api:** не конвертировать coverImageUrl в null — колонка NOT NULL ([d0b2d30](https://github.com/PlagiatXXX/BookStrata/commit/d0b2d300b1e2b6258b8f66fb47bb4b9f13292f5e))
* **ci:** prerender в скрипт деплоя + --force-recreate nginx + npx vite ([de7764f](https://github.com/PlagiatXXX/BookStrata/commit/de7764fcd71a2d3a8cbf3d0bf52e13cf62cbf4f9))
* **ci:** монтировать dist.old в отдельную директорию, избежать overlayfs ошибки ([63294a8](https://github.com/PlagiatXXX/BookStrata/commit/63294a8a2a7391cb0a157dfb5a8b5dd347e941cb))
* **ui:** throw при 401 вместо null — исправляет баг 'n.id is undefined' ([cd7a819](https://github.com/PlagiatXXX/BookStrata/commit/cd7a819b523bcb4783edb60ac27dfd01825963e2))
* **config:** keepalive upstream + resolver для устранения задержек после простоя ([309dd2c](https://github.com/PlagiatXXX/BookStrata/commit/309dd2c081c89d963feae946838f3f3c3d5738ef))
* **ui:** touch targets, deploy atomic swap, hero кнопки, типографика ([ac659ec](https://github.com/PlagiatXXX/BookStrata/commit/ac659ec51697a63c6c22dfa4dbb232bb9c37e10b))
* **api:** обложки LiveLib — data-pagespeed-lazy-src до src (была pagespeed-заглушка) ([20575ec](https://github.com/PlagiatXXX/BookStrata/commit/20575ec535b05d82b0e3873767d915ca4ccb5fe3))
* **api:** парсинг LiveLib — пагинация и обложки (только 12 из 25 книг) ([f6c51cb](https://github.com/PlagiatXXX/BookStrata/commit/f6c51cb9d63707985a127d4c6d0a0f09921b4dd5))
* **api:** raw SQL table name User вместо users — 500 на heartbeat ([f0dc044](https://github.com/PlagiatXXX/BookStrata/commit/f0dc044de752fe53b4ba335acbf5810a775bf712))
* **ui:** heartbeat при закрытии вкладки + автообновление админки каждые 30с ([3025b4d](https://github.com/PlagiatXXX/BookStrata/commit/3025b4de13f3dcb618125cabcfacdb4d7077a633))
* **config:** build:prod без rm/mv — сохранять inode dist для docker bind mount ([c7b9b39](https://github.com/PlagiatXXX/BookStrata/commit/c7b9b399f52a99e9e84224674d01baab5dd11fed))
* **ui:** убрать scrollTo(0,0) при переключении табов форума ([d7a9bed](https://github.com/PlagiatXXX/BookStrata/commit/d7a9bedd9a1679175dbccd8f0190710de0009ca6))
* **config:** чистая замена dist вместо mv внутрь ([105e4ec](https://github.com/PlagiatXXX/BookStrata/commit/105e4eca530328f146913728c751d4a84d44b753))
* **ui:** компенсация адресной строки iOS Safari для bottom-фиксации ([30d24cb](https://github.com/PlagiatXXX/BookStrata/commit/30d24cbf0e4618d547372140d40754b23889ea33))
* **api:** не начислять XP при ретроспективной синхронизации достижений ([dec3c80](https://github.com/PlagiatXXX/BookStrata/commit/dec3c80f25f63f4202f08cbbc1a5f842b7379881))
* **ui:** пересоздавать форму при смене режима для корректного autofill ([da3a463](https://github.com/PlagiatXXX/BookStrata/commit/da3a46389d31106ee43aa6a40669d1e439e39c88))
* **ui:** добавить autocomplete=on на форму авторизации ([58bca40](https://github.com/PlagiatXXX/BookStrata/commit/58bca40cc01dcccab24216ef3fe99334017af997))
* **ui:** добавить autocomplete для всех полей формы входа/регистрации ([c7b26c8](https://github.com/PlagiatXXX/BookStrata/commit/c7b26c89517ffcf383a600f08c24f76d55c13a15))
* **ui:** улучшить адаптацию футера, хедера и страниц на мобильных ([8e5d497](https://github.com/PlagiatXXX/BookStrata/commit/8e5d497642b97b5eb10913601051b8aa20c42d5c))
* **api:** заменить localhost на 127.0.0.1 в healthcheck Dockerfile ([56be6d1](https://github.com/PlagiatXXX/BookStrata/commit/56be6d118d585f87d099fcaf250cac780dabe6d0))
* **ui:** защита от stale-бандла после деплоя и харденинг nginx ([a1f0a3e](https://github.com/PlagiatXXX/BookStrata/commit/a1f0a3e9fa724ead3d8b775cbc9bd5f350de3c8e))
* **config:** отключить кэширование index.html, убрать авто-миграции из деплоя ([4853659](https://github.com/PlagiatXXX/BookStrata/commit/4853659fd767c43956d504aa069a8fc97b79867c))

### Performance Improvements

* **ui:** оптимизация загрузки Material Symbols иконок ([1d73939](https://github.com/PlagiatXXX/BookStrata/commit/1d739398044a7d53558cb6a48e6f3c2ee2308974))
* **api:** снизить качество webp-сжатия изображений с 85 до 80 ([005495e](https://github.com/PlagiatXXX/BookStrata/commit/005495e67042dcd2ea0eced5fa31c817722fdc20))
* **ui:** оптимизация скорости загрузки — self-host шрифты, lazy sentry, responsive изображения ([6d3361f](https://github.com/PlagiatXXX/BookStrata/commit/6d3361fac7e6a0cf2ba1901e0e58f38c8644f0d5))
* **ui:** убрать из бандла лишние NSFW-модели nsfwjs ([b4d29eb](https://github.com/PlagiatXXX/BookStrata/commit/b4d29ebe73c2fd434433c3370a925984ac9dfa1c))
* **ui:** оптимизация производительности лендинга ([2ea3b3a](https://github.com/PlagiatXXX/BookStrata/commit/2ea3b3ab3c972ea936d3e66311c4fb0d37c57fd9))
* **ui:** оптимизация LCP/TBT и перенос security-заголовков в nginx ([81d2811](https://github.com/PlagiatXXX/BookStrata/commit/81d28114ade5a043e6d1872da72206b276bbd31c))
* **ui:** оптимизировать загрузку CSS и PostHog для мобильных ([f754bf9](https://github.com/PlagiatXXX/BookStrata/commit/f754bf9cd8132e40eaed4ab627f3f63a6dcaef18))
* **ui,api:** оптимизация производительности — асинхронные шрифты, CSS-анимации, кеширование API ([396b155](https://github.com/PlagiatXXX/BookStrata/commit/396b1559ad513c9ce79812eb58920ee7cec989db))
* **ci:** ускорить prerender в 3-5 раз за счёт приоритета контента, таймаутов 8s и мока auth ([6f20b06](https://github.com/PlagiatXXX/BookStrata/commit/6f20b06c501f31ef0872a9ae1e5177386fc4e097))
* **ci:** подавить Sentry и 401-шторм при пререндере через window.__PRERENDER__ ([7c84ed1](https://github.com/PlagiatXXX/BookStrata/commit/7c84ed13fd5617f01d13e95e80e1bb619e0cb146))
* сжать видео и изображения, добавить preconnect для CDN ([0bc530d](https://github.com/PlagiatXXX/BookStrata/commit/0bc530da0814208958efae0219a75c6956dce27e))
* **ui:** оптимизация LCP, доступность и llms.txt ([1734a54](https://github.com/PlagiatXXX/BookStrata/commit/1734a54d56edc5ddd7b1e69805b7d2f2b5a1fbad))
* **ui:** ускорить загрузку после холодного старта браузера ([85fc0ec](https://github.com/PlagiatXXX/BookStrata/commit/85fc0ec5ee402f04683920574fdb4404b577876e))
* **ui:** оптимизировать PageSpeed и добавить CDN для обложек ([57cd9fc](https://github.com/PlagiatXXX/BookStrata/commit/57cd9fc061f43371410c377164aecdb50da180d3))

### Code Refactoring

* **api,ui:** not_recommended_for → friction_points ([25e8277](https://github.com/PlagiatXXX/BookStrata/commit/25e827719314ed6b8cd45191eb4ecbfb1c4e31cd))
* **api:** перенести управление целями Яндекс.Метрики в отдельный модуль ym-goals ([e7443c0](https://github.com/PlagiatXXX/BookStrata/commit/e7443c0ee85d7910adf3d1d1db37d5326df58924))
* **ui:** обновить классы превью рейтинга ([e75144e](https://github.com/PlagiatXXX/BookStrata/commit/e75144eb21560cd947b683ecfc39cfda7d99002f))
* **ui:** перевести куки на implied consent как у Ozon ([d2b5ecd](https://github.com/PlagiatXXX/BookStrata/commit/d2b5ecd31c389472b19cec80ca681cd68450b1a0))
* **ui:** переименовать «Библиотека» в «Тир-листы» и обновить хлебные крошки коллекций ([bf29996](https://github.com/PlagiatXXX/BookStrata/commit/bf29996966992bdd7822afb98f124cbb0fab7cee))
* **ui:** вынести данные лендинга, починить типы и обработку ошибок ([09fc963](https://github.com/PlagiatXXX/BookStrata/commit/09fc96361e5e47e9ce7b9c888e7d22791b480d72))
* **shared:** вынести CollectionItem в src/types/collection.ts ([c509bf4](https://github.com/PlagiatXXX/BookStrata/commit/c509bf40240f5785af59faa177a4684ed535c28c))
* **api:** разделить auth.service на модули, сделать username обязательным ([59f2cf0](https://github.com/PlagiatXXX/BookStrata/commit/59f2cf022aacffe7cf14a2a3ef885ca13894e5de))
* **ui:** улучшить качество анимаций по Emil Kowalski / Apple Design ([87404b0](https://github.com/PlagiatXXX/BookStrata/commit/87404b0ce2b053c6287c4bb2348835f954c000be))
* **ui:** перевести коллекции с /images/books/ на curated ([3187b98](https://github.com/PlagiatXXX/BookStrata/commit/3187b982a9a2a2a0310e5ce09ef5ca5ae9aa77c5))
* **ui:** удалить fallback DOM-манипуляции из SEOHead, оставить только Helmet ([ea5a4ed](https://github.com/PlagiatXXX/BookStrata/commit/ea5a4edc8579dbd35e64694507425422a0701bc1))

### Documentation

* актуализировать документацию под текущее состояние проекта ([62afb1b](https://github.com/PlagiatXXX/BookStrata/commit/62afb1bac07bd6dfd509c0509cc3b42a8bd4c7d6))

### Tests

* **api:** добавить тесты для POST /api/admin/books ([09425fb](https://github.com/PlagiatXXX/BookStrata/commit/09425fb430c3731f9e53e7f4533352775c9de0fc))
* **shared:** улучшить e2e тесты auth, исправить AccessTokenExpiry в7 дней ([f17f522](https://github.com/PlagiatXXX/BookStrata/commit/f17f5223d67117e7ee6b4f3a4e5f49b8f69f661a))
* **api:** improve token-validation and registration assertions ([e92c91e](https://github.com/PlagiatXXX/BookStrata/commit/e92c91e866aab5c8a9517f3d16900eee6f07a9cc))
* **api:** add 29 auth e2e tests ([d5d15a5](https://github.com/PlagiatXXX/BookStrata/commit/d5d15a5be762a533fa29d9233a9f851c4b9587dc))
* **ui:** чинит мок uploadNewsImage под развёрнутый формат api-client ([f4b6975](https://github.com/PlagiatXXX/BookStrata/commit/f4b69750af09d8277711631925aa716e13a26356))
* **api:** интеграционный тест релевантного поиска книг в админке ([f4283a7](https://github.com/PlagiatXXX/BookStrata/commit/f4283a7cddbd57b9a25c5d044057d2590c72f4b8))
* **ui:** изолировать api-client.spec от VITE_API_URL окружения ([c4cb479](https://github.com/PlagiatXXX/BookStrata/commit/c4cb4792c1b1441770d0d62ec165755e6257aea8))
* **api:** стабилизация unit-тестов — локальное хранилище и детерминированный env ([8421fd5](https://github.com/PlagiatXXX/BookStrata/commit/8421fd578bb2003d9f827fefc1be3565f1bfea1f))

### Styles

* **ui:** уменьшить размытие и интенсивность свечения обложки на странице книги ([4369db4](https://github.com/PlagiatXXX/BookStrata/commit/4369db4833b8c95e57120d0e7f23802b7079d94c))
* **ui:** уменьшить кнопку обратной связи на мобильных ([cb22220](https://github.com/PlagiatXXX/BookStrata/commit/cb22220544d1e4cb85b6f8026938a2542c6350b1))
* **ui:** переработать футер — фоновое изображение и соцкнопки ([774f0c0](https://github.com/PlagiatXXX/BookStrata/commit/774f0c0f33fdd0be71d06fd648df0af8a8836bd7))
* исправить no-empty в AiRecommendationPrompt ([d770bed](https://github.com/PlagiatXXX/BookStrata/commit/d770bedfa9c919899c32c0166cde66a166a50789))

### Miscellaneous Chores

* **api:** убрать неиспользуемый сид коллекций ([cab8d98](https://github.com/PlagiatXXX/BookStrata/commit/cab8d9828e82c13914bc7274a64b8fd1d6e8e632))
* **ui:** удалить неиспользуемые NEWS_ITEMS из mock-данных ([db9a6da](https://github.com/PlagiatXXX/BookStrata/commit/db9a6da5be04c53aa15c445c2f726f33ac58d567))
* **config:** добавить backend/uploads в gitignore ([392a0f6](https://github.com/PlagiatXXX/BookStrata/commit/392a0f628ca49a7de07bc0028e8a9341a4d8582e))
* **config:** убрать /auth из Disallow в robots.txt ([6912edd](https://github.com/PlagiatXXX/BookStrata/commit/6912edded9dd4f1a2b26debd654947b09effb167))
* **config:** добавить indexnow-пинг в деплой и гейтить аналитику по продовым хостам ([0646e4b](https://github.com/PlagiatXXX/BookStrata/commit/0646e4b394217e099635f2a1755c0569d0834f17))
* **config:** оптимизация пререндера и исправление robots.txt ([35ea4ca](https://github.com/PlagiatXXX/BookStrata/commit/35ea4caab946ef05f278d2f931e6b8af2fd220bd))
* **api:** удалить неиспользуемые скрипты (deploy.sh, dedupe-books и др.) ([beffd4a](https://github.com/PlagiatXXX/BookStrata/commit/beffd4a822e01445bb4a5abcca32208c80f579aa))
* **config:** снизить chunkSizeWarningLimit до 500 ([b152d0e](https://github.com/PlagiatXXX/BookStrata/commit/b152d0edd8ad03a8bb2a48fafac06ebcd45abab1))
* **deps:** обновить dompurify до 3.4.13 ([fe4397c](https://github.com/PlagiatXXX/BookStrata/commit/fe4397c51a9a65a7f5a749490386823a697b14d3))
* **config:** игнорирую OPENCODE-INTEGRATION.md ([42346b6](https://github.com/PlagiatXXX/BookStrata/commit/42346b6f5e8198ed367a102bbba988e6e047a376))
* **shared:** убрать Pro из названия BookStrata ([296cd67](https://github.com/PlagiatXXX/BookStrata/commit/296cd677342ecc2aaf86fee3393e271f040975f6))
* **ci:** добавить диагностические логи proxy и браузера ([3121958](https://github.com/PlagiatXXX/BookStrata/commit/31219581c5aba05461a5a15b65ca039898b6c54f))
* **config:** удалить daily-report.sh (Telegram заблокирован на сервере) ([5b0d3b7](https://github.com/PlagiatXXX/BookStrata/commit/5b0d3b79fa98bdcd5f12995a8fa6cd61e6d30ac9))
* **ci:** добавить скрипт ежедневного отчёта сервера в Telegram ([006fab6](https://github.com/PlagiatXXX/BookStrata/commit/006fab6860f72c8f7213116f6322ed753c6faf5b))
* **ci:** убрать prisma миграции из скрипта деплоя ([efc6ac9](https://github.com/PlagiatXXX/BookStrata/commit/efc6ac979f6d916a97f1406b7db16c4f61bce318))
* **api:** удалить seed-логику коллекций ([c938ce8](https://github.com/PlagiatXXX/BookStrata/commit/c938ce8f00f1457d856f0918176d44d57434b711))
* **ci:** сохранять dist.old при деплое для fallback старых JS-чанков ([30eec37](https://github.com/PlagiatXXX/BookStrata/commit/30eec374c8c5c5b92b83ad0ff36ba9f13d9c747a))
* **config:** Uptime Kuma — nginx status.conf + docker-compose ([fdd63b9](https://github.com/PlagiatXXX/BookStrata/commit/fdd63b909f56ae27bfa8b1139c8a097228dedfdb))
* **config:** атомарный билд — сборка в dist.tmp с mv во избежание 403 ([f3fc07e](https://github.com/PlagiatXXX/BookStrata/commit/f3fc07e573b97b2ce4a89a1265643bd73cba95ac))
* **config:** удалить release-please (работаю один, не нужен) ([d0460ee](https://github.com/PlagiatXXX/BookStrata/commit/d0460ee3eca6522780f57a7e04b7b8d537c253b3))

### Reverts

* Revert "fix(api): убрать обязательную авторизацию с GET /api/ai/librarian/status" ([d0c819f](https://github.com/PlagiatXXX/BookStrata/commit/d0c819f9187ccd813274b1b6102d6f6dc14e983f))
* Revert "fix(ci): убрать apk add openssl из builder, опционально в production" ([3f804be](https://github.com/PlagiatXXX/BookStrata/commit/3f804be370c531b3065aa9fd6eaf278eabeab1d6))
* Revert "chore(api): удалить seed-логику коллекций" ([b6b190f](https://github.com/PlagiatXXX/BookStrata/commit/b6b190f13ce17f2bdeb1fbd475d7d3c332d298f7))
* Revert "feat(api): добавить коллекции classics-ever и young-adult в сид" ([395c312](https://github.com/PlagiatXXX/BookStrata/commit/395c3122ce658d976afd5b643c68f9bdd45f1f44))
* Revert "fix(ui): починить SEO-заголовки, добавить хлебные крошки на тир-листы, исправить sitemap" ([32c9dec](https://github.com/PlagiatXXX/BookStrata/commit/32c9decf8c97d95c19b8410458beabc5e506b2ee))


## 1.0.0 (2026-06-16)


### Features

* add NSFW detection + content flags system ([0b081f1](https://github.com/PlagiatXXX/BookStrata/commit/0b081f18ac6bb2a1ae049cb610a910337a5289eb))
* add pro subscription, custom themes, cover uploads, and fix slug pagination bugs ([fa2ebd4](https://github.com/PlagiatXXX/BookStrata/commit/fa2ebd40d0792e713ba81464cd8f876147e81f3f))
* **auth:** email verification, OAuth VK/Google, защита от фейков ([82401ba](https://github.com/PlagiatXXX/BookStrata/commit/82401bafab130ca47dcf9e8d0c0bb77e7bc41a0f))
* **auth:** implement auto-generated password reset via SMTP ([41be217](https://github.com/PlagiatXXX/BookStrata/commit/41be2174a9c9469b8cd03f551b2924e80ca91965))
* **auth:** transition to secure token-based password recovery ([e6aeb44](https://github.com/PlagiatXXX/BookStrata/commit/e6aeb44a06dd59963439e6a920657560c8bb2af8))
* **community:** enable functional search and improve search UX ([cae4005](https://github.com/PlagiatXXX/BookStrata/commit/cae4005de9c9e3fffdab8280997e36ba73ff057d))
* **export:** implement custom export themes and watermarks ([6127716](https://github.com/PlagiatXXX/BookStrata/commit/612771611b9fbb0b0010278987f15eea39de71ec))
* **fork:** implement tier list forking system and deep audit ([4044d4a](https://github.com/PlagiatXXX/BookStrata/commit/4044d4abc341256e1d4f4ea0fc3e1eb319c5abce))
* **fork:** implement tier list forking system and deep audit ([bc51e19](https://github.com/PlagiatXXX/BookStrata/commit/bc51e19afda1f0b2ca058ea6faf01a6909b1b349))
* **gamification:** implement achievement system and titles ([b970c0a](https://github.com/PlagiatXXX/BookStrata/commit/b970c0afba8fac073a32aa6e6a10c0c7773c4d85))
* implement achievement system and fix auth refresh logic ([612c7e1](https://github.com/PlagiatXXX/BookStrata/commit/612c7e15bbb92638329a558f1fba6393fd6192af))
* implement achievements pagination and sorting in profile ([9702de6](https://github.com/PlagiatXXX/BookStrata/commit/9702de663aa210d44e934bb0e3a2210923f31702))
* implement atomic manual save and draft system ([1847108](https://github.com/PlagiatXXX/BookStrata/commit/1847108fdbeefea9ee5d748f5fc4b9d905115474))
* implement atomic manual save and draft system ([f9e7c9c](https://github.com/PlagiatXXX/BookStrata/commit/f9e7c9c88c9c863df596f8d5a23f6bcaa31a077c))
* implement atomic manual save and draft system without lockfiles ([feda113](https://github.com/PlagiatXXX/BookStrata/commit/feda1132676f29b22083ad33f94ba4a1a023198f))
* implement audit-driven fixes and performance optimizations ([ae6562f](https://github.com/PlagiatXXX/BookStrata/commit/ae6562f0c59ab7e2a3f9d83ae430f77c260e85a1))
* implement battles foundation and community page gating ([5f0c4df](https://github.com/PlagiatXXX/BookStrata/commit/5f0c4df280501da4e9152cf505b780d8d1cdaebb))
* refactor achievements system and add new badges ([ead116b](https://github.com/PlagiatXXX/BookStrata/commit/ead116b92e225c329e28f940a7b073b7cd469d46))
* security-заголовки (X-Frame-Options, HSTS, CSP) + синхронизация CSP во всех источниках ([da7417a](https://github.com/PlagiatXXX/BookStrata/commit/da7417a755f0c416fcae65013543ceaf2b757e17))
* **ui:** 🎨 Palette: Enhance LikeButton Accessibility and UX ([6042751](https://github.com/PlagiatXXX/BookStrata/commit/60427515c4d169705a0e39961f96ec2f880acb1d))
* **ui:** add '/' keyboard shortcut to focus search bar ([7c692f7](https://github.com/PlagiatXXX/BookStrata/commit/7c692f7a9f9c4700e313718fcc696e87dc032577))
* video background, moderation tools, violators tab, admin stats ([ced1191](https://github.com/PlagiatXXX/BookStrata/commit/ced1191646a962afbea7f9c28844864feb92ef69))
* авто-логин после регистрации — register() возвращает токены, пользователь сразу попадает в приложение ([df75c19](https://github.com/PlagiatXXX/BookStrata/commit/df75c196c9aae1e20d4c8e7f9b3f6e4da873bf88))
* адаптивные изображения скриншотов с srcset/sizes (экономия ~400KB) ([9a9f076](https://github.com/PlagiatXXX/BookStrata/commit/9a9f076470794fffa92cad117d0dbf28f61e23eb))
* админ-скрипт сброса пароля (для ручного восстановления доступа) ([61d03c5](https://github.com/PlagiatXXX/BookStrata/commit/61d03c53d0848c2eaf0b157e92b0a4e4f49ce8a1))
* отключена верификация email — регистрация без подтверждения, восстановление пароля по почте без проверки ([7046b9c](https://github.com/PlagiatXXX/BookStrata/commit/7046b9cc755fd226af2ec77d0720fdf26054970f))
* сжатие видео (lending-hero 4.8→1.0MB, library4k 6.9→0.9MB) + ленивый Sentry (-450KB из бандла) ([a74ef67](https://github.com/PlagiatXXX/BookStrata/commit/a74ef6720b826c5f02abe8d681a44432724dca85))
* цели Метрики для ИИ-библиотекаря и аватаров ([346d42d](https://github.com/PlagiatXXX/BookStrata/commit/346d42d26fab1f4fa9972f2e0f861e19d2127844))
* цели Яндекс.Метрики (login, register, like, book_search, export_png) ([1e21431](https://github.com/PlagiatXXX/BookStrata/commit/1e21431bc9e4dc89da813b4c32b78dbd0266a778))
* цель donate_copy для Яндекс.Метрики ([b9d77e6](https://github.com/PlagiatXXX/BookStrata/commit/b9d77e66ea125d320e85672d2d0daeee761b3947))


### Bug Fixes

* avatar not updating in Header after profile change ([93e4703](https://github.com/PlagiatXXX/BookStrata/commit/93e470341477d3788a2591dbe1b51c1318ec30b4))
* **ci:** линтер не блокирует пайплайн (continue-on-error) ([b648bae](https://github.com/PlagiatXXX/BookStrata/commit/b648bae12c652d1f2c4f13229688aa6d230b7fc7))
* CMD path в Dockerfile и nginx без SSL для первого запуска ([3307b61](https://github.com/PlagiatXXX/BookStrata/commit/3307b61eae8c340e795a9bf053e340de3bfba2b7))
* **config:** отключить subject-case в commitlint для русского языка ([858e23f](https://github.com/PlagiatXXX/BookStrata/commit/858e23f0a2818539d988b2fea8a4004eb86ad48e))
* CSP wildcard, кэширование скриншотов/изобр/видео в nginx, сжатие hero-bg 311→17KB ([73b5498](https://github.com/PlagiatXXX/BookStrata/commit/73b54980e7cfc60bf69c36652233aa59f339eee6))
* CSP для Яндекс.Метрики (WebSocket, frame, yastatic) ([26c2c10](https://github.com/PlagiatXXX/BookStrata/commit/26c2c10cab2d87e8fc62ef4b7bab4710236b125a))
* deprecation warning nginx http2 ([6b967d9](https://github.com/PlagiatXXX/BookStrata/commit/6b967d9c1e7c9f4756646050971fb35de725db00))
* fix-s3-urls.ts — защита от null в url ([f15af5f](https://github.com/PlagiatXXX/BookStrata/commit/f15af5fe7624ae4e377ffa03e40eee83cbeac681))
* nginx production config with HTTPS ([7c254e5](https://github.com/PlagiatXXX/BookStrata/commit/7c254e567ba967c1d3fdfdb6af99a7c0315c0994))
* profile -&gt; profiles в docker-compose ([2a6eea0](https://github.com/PlagiatXXX/BookStrata/commit/2a6eea0483b9ae36107c71198e384796cf196692))
* **security:** prevent DOM XSS in tier list export watermark ([4dd3618](https://github.com/PlagiatXXX/BookStrata/commit/4dd361867b6470e8bbb651958f0e6124568f0ea2))
* **ui:** исправить все ошибки и предупреждения линтера (33 проблемы) ([eaf04bf](https://github.com/PlagiatXXX/BookStrata/commit/eaf04bf7742dcf8c0c7915b2a138c3cfd4dc6e47))
* Unisender API — recipients вместо to, убран body_type ([8b22326](https://github.com/PlagiatXXX/BookStrata/commit/8b2232694106217f55f8a6e36dfbf63c085902cc))
* восстановление проекта после потери данных ([b0d1f00](https://github.com/PlagiatXXX/BookStrata/commit/b0d1f0029eb0854ccc6ff098135a757ee7dbf52f))
* закрыл порты Postgres (5432) и Redis (6379) — только localhost ([d5089f4](https://github.com/PlagiatXXX/BookStrata/commit/d5089f4adb293eee2ffe06a608e26d398bed8ef0))
* замена SMTP/nodemailer на Unisender API (HTTPS, не блокируется хостингом) ([917d868](https://github.com/PlagiatXXX/BookStrata/commit/917d8686238d2df3c2cf480ffdd6d7d6f5a66dca))
* обработка ошибки зарезервированного username при регистрации (была 500) ([db106cc](https://github.com/PlagiatXXX/BookStrata/commit/db106cc9782744867be2db028d7b2b30a705f2d6))
* плейсхолдеры на странице авторизации ([f25683f](https://github.com/PlagiatXXX/BookStrata/commit/f25683fff1c7f53c23bc62b2c524ab04581903fe))
* поиск на странице новостей не сбрасывался после очистки ([3820e8e](https://github.com/PlagiatXXX/BookStrata/commit/3820e8e13f430584eb5d8538a3c9ed4af86b7113))
* убраны плейсхолдеры в форме авторизации, исправлена оранжевая линия под паролем ([2650947](https://github.com/PlagiatXXX/BookStrata/commit/265094798bcb8723ce3f591c48e7dcb2cd9c8e2e))


### Performance Improvements

* **backend:** parallelize metadata and count queries in TierListService ([070c943](https://github.com/PlagiatXXX/BookStrata/commit/070c943525756f19334a4a7b0d22c93f55f09883))
* **dashboard:** optimize re-renders with memoization and reducer guards ([68d6074](https://github.com/PlagiatXXX/BookStrata/commit/68d6074606d07ee80410e7e7a6d3cbf81e0bb7e8))
* **frontend:** optimize useTierList reducer for referential integrity ([057a169](https://github.com/PlagiatXXX/BookStrata/commit/057a16919cf3c9ba0e0ea1d92713673dc46add99))


### Reverts

* возврат на SMTP (nodemailer), удалён Unisender API ([bc919fb](https://github.com/PlagiatXXX/BookStrata/commit/bc919fb489a3697558e0061cb260538b5723720f))
