# BookStrata 🎯

**BookStrata** — социальная платформа для поиска книг через пользовательские рейтинги, тир-листы и ИИ-рекомендации. Создавайте визуальные подборки (S–D), ведите личную библиотеку, сравнивайте вкусы с читателями и находите свои следующие книги.

[![Built with pollinations.ai](https://img.shields.io/badge/Built%20with-Pollinations-8a2be2?style=for-the-badge&logo=data:image/png;base64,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&logoColor=white&labelColor=6a0dad)](https://pollinations.ai)
[![React](https://img.shields.io/badge/React-19.2.0-61dafb?logo=react)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178c6?logo=typescript)](https://www.typescriptlang.org)
[![Fastify](https://img.shields.io/badge/Fastify-5.7-000000?logo=fastify)](https://www.fastify.io)
[![Prisma](https://img.shields.io/badge/Prisma-4.16-2d3748?logo=prisma)](https://www.prisma.io)
[![TailwindCSS](https://img.shields.io/badge/TailwindCSS-4.1-38b2ac?logo=tailwindcss)](https://tailwindcss.com)
[![Tests](https://img.shields.io/badge/Tests-3450%2B_passed-brightgreen)](./README.md)

---

## 📋 Содержание

- [✨ Возможности](#-возможности)
- [🛠️ Технологии](#-технологии)
- [🚀 Быстрый старт](#-быстрый-старт)
- [🏗️ Архитектура](#-архитектура)
- [🔁 Пререндер без деплоя](#-пререндер-без-деплоя)
- [🚢 Деплой](#-деплой)
- [✅ CI и проверки качества](#-ci-и-проверки-качества)
- [🧪 Тестирование](#-тестирование)
- [📚 Документация](#-документация)
- [💛 Поддержка проекта](#-поддержка-проекта)
- [🤝 Вклад](#-вклад)
- [📞 Контакты](#-контакты)

---

## ✨ Возможности

### 🎨 Редактор и UX
- **Drag-and-Drop** — Интуитивная сортировка книг через современную библиотеку `@dnd-kit`.
- **Автосохранение** — Оптимизированная система диффов для сохранения изменений в фоновом режиме.
- **Поиск книг** — Мгновенная интеграция с Google Books API для добавления обложек и описаний.
- **Загрузка файлов** — Возможность загружать свои изображения (аватары, обложки).
- **Экспорт в PNG** — Делитесь своими результатами как готовыми изображениями.

### 🔞 NSFW Detection
- **Серверная проверка** — Автоматическое определение NSFW-контента (`nsfwjs` + TensorFlow.js на бэкенде) при загрузке аватаров и обложек. Клиент ничего не скачивает.
- **Content Flags** — Панель модерации: флаги с NSFW-скором, админ-интерфейс для подтверждения/отклонения жалоб.
- **Safe-open** — При сбое классификатора загрузка не блокируется, сбой логируется.

### 📊 Dashboard и Сообщество
- **Умная фильтрация** — Сортировка по дате, популярности и алфавиту.
- **Публичные рейтинги** — Система лайков и возможность просмотра чужих списков.
- **Совпадение вкусов** — При просмотре чужого тир-листа показывает процент пересечения книг с вашими списками.
- **Библиотека** — Разделы «Личные», «Популярные» и «Избранное» с реальными данными и сохранением фокуса через URL.
- **Баттлы** — Центр активностей с реальной статистикой участников и активных битв.
- **Обсуждения и Форум** — Общий чат, топики форума с закреплением/удалением (модерация), комментарии под битвами.
- **Шаблоны** — Быстрый старт с предустановленными наборами (Fiction, Sci-Fi и др.).
- **Коллекции и знаменитости** — Редакционные подборки книг по жанрам и темам, а также страницы «что читает знаменитость» с тир-листами.
- **Темы оформления коллекций** — выбор темы страницы в админке коллекций: «Осенний дизайн», «Теплица (Glasshouse)» с canvas-эффектом запотевшего стекла и «Хэллоуин» (`src/themes`, реестр тем + секции).
- **Блог** — Статьи о книгах и проекте (`/blog`), RSS-лента новостей (`/rss.xml`).
- **FAQ** — Страница «Вопросы и ответы» (`/faq`) с микроразметкой FAQPage для Яндекса и LLM.
- **Поиск пользователей** — Поиск по нику на странице актива, просмотр публичных профилей с тир-листами, статистикой и совпадением вкусов.
- **LiveLib импорт** — Загрузка книг из списков «прочитанное» и «хочу прочитать» с LiveLib (пагинация до 50 страниц каждого списка, примерно 1000 книг).
- **Прогресс-бар заполнения тир-листа** — счётчик добавленных книг в редакторе.
- **Страницы книг** — Детальные страницы (`/books/:slug`) с 3D-обложкой, рейтингом, комментариями и похожими книгами.
- **Смысловые блоки книги (`bookInsights`)** — Опциональные смысловые блоки на страницах книг: термины (глоссарий), модели и схемы, практики, доказательность и вопросы. Заполняются в админке книг (с импортом JSON от ИИ); пустые блоки не рендерятся. Для художественной литературы обычно доступны `terms` (термины/мир-building) и `questions`, а `frameworks`/`practices`/`evidence` остаются пустыми.
- **Серии книг** — Страницы циклов (`/series/:slug`) с порядком томов, связкой «из книги → в серию» и крошками.
- **Рейтинги** — Топ книг на странице `/rankings` для поиска «что почитать».
- **Что почитать** — Подборки книг по настроению (`/what-to-read`).
- **Полка** — Личная полка книг для авторизованных пользователей (`/shelf`).
- **Достижения** — Ачивки пользователей с сеткой на профиле (модуль `achievements`).
- **Вход через соцсети** — OAuth-авторизация через VK и Google (`/oauth/callback`).
- **Вход по email** — фоллбэк на email, если username не совпал (`Логин или email` в форме входа).
- **Приватные тир-листы** — пометка «Приватный» на карточках и странице просмотра.
- **Демо-режим для гостей** — создание тир-листа из полки без регистрации, merge гостевой полки в аккаунт после входа.
- **Страницы авторов** — SEO-лендинги `/authors/:slug` (топ/худшие книги, тир-листы, каталог с сортировкой) и общий каталог `/authors`; ссылки со страниц книги, крошки и жанр-чип на тематических страницах.
- **Страница автора: аффилиат-ссылки** — партнёрские ссылки (Читай-город, ЛитРес) и disclaimer на странице автора.
- **Бейджи пользователя** — отображение бейджей в своём профиле (`/profile`).
- **Scroll restore** — восстановление позиции прокрутки при возвратах back из книги, поиска, рекомендаций и трендов.
- **Внутренний чат поддержки и личные сообщения** — Виджет поддержки (`SupportWidget`) для пользователей и гостей с цитированием сообщений, адаптивным polling и Telegram-уведомлениями. Полноценная панель управления `/admin/support` с возможностью инициации диалога с любым читателем (поиск по нику/email, быстрые кнопки в панели пользователей `/admin/users` и в профиле `/users/:id`).
- **Обратная связь и опросы** — Интерактивный опрос читателей с админ-панелью аналитики ответов (`/admin/feedback`).

### 🤖 AI-библиотекарь
- **AI-рекомендации** — Персональные подборки книг на основе ваших тир-листов.
- **AI-прожарка тир-листа (Roast)** — Ироничный и беспощадный литературный разбор вкусов читателя на странице тир-листа (`/tier-lists/:id`) с настраиваемым градусом снобизма, генерацией визуальной карточки в PNG и экспортом в Telegram.
- **Failover** — Автоматическое переключение между провайдерами (кастомный OpenAI-совместимый с запасным ключом → DeepSeek 100milionseek → OpenRouter → streaming) при недоступности.
- **Проверка статуса провайдеров** — пробной генерацией с кэшем на 60 секунд, дефолтная модель — бесплатная `qwen3.6-35b-a3b-noreason`.
- **Защита от повторов** — запрет повторных обращений в библиотекаре на один запрос.
- **Кэширование** — In-memory кэш для быстрых повторных запросов.
- **Профиль вкусов** — Анализ лайков и популярных тир-листов для точных рекомендаций.

### 🧬 Reading DNA и Book Match
- **Reading DNA** — Читательский геном пользователя (`/reading-dna`) с анализом вкусовых осей, визуализацией архетипов, архивацией персональных срезов и калибровкой совместимости.
- **Читательский билет и дуэли** — Уникальный архивный читательский билет, дуэли вкусов читателей (`tab=duels`), история противостояний и бесшовный переход из профиля пользователя (`/users/:id`).
- **Архивная перекалибровка Reading DNA** — До 3 попыток повторного тестирования на аккаунт при сохранении номера билета, автоматическое предзаполнение осей и книг текущими данными, шлюз статуса калибровки с защитой от случайных сбросов и требованием авторизации для гостей.
- **Жанровая ось** — словарь жанров и функция `genreSimilarity` в оценке совместимости (7-я ось matchScore).
- **Жанровые предпочтения** — выбор жанров в профиле (`GET/PUT /api/users/me/genre-preferences`), учёт в `GET /api/books/match?genres=`.
- **AI-разбор совместимости** — калибровка `genreConfidence`, batch-backfill и автоматический анализ пересечения вкусов.

---

## 🛠️ Технологии

### Frontend
- **React 19.2** + **React Compiler** (babel-плагин, автоматическая мемоизация).
- **TypeScript 5.9** (strict mode, полная типизация бизнес-логики).
- **Vite 7.3** (сборка, HMR, code-splitting; SRI-плагин для целостности ассетов).
- **React Router 7** (ленивые маршруты через `src/lib/lazy.ts`).
- **TanStack Query 5** (управление серверным состоянием и кэшированием).
- **TailwindCSS 4** (современная стилизация с JIT).
- **dnd-kit** (drag-and-drop), **Framer Motion / motion** (анимации), **TipTap** (WYSIWYG).
- **web-vitals** (RUM: LCP/INP/CLS в аналитику).

### Backend
- **Fastify 5.7** (высокопроизводительный Node.js фреймворк, модульные роутеры).
- **Prisma ORM 4.16** (запинен на 4.x — типобезопасная работа с PostgreSQL).
- **Zod 4** (валидация схем на уровне API).
- **JWT + bcryptjs** (безопасная аутентификация и хранение паролей).
- **Sharp** (обработка изображений), **nsfwjs + TensorFlow.js** (NSFW-классификатор).
- **Redis + ioredis** (кэш, rate limiting).
- **AI-провайдеры** (кастомный OpenAI-совместимый с запасным ключом → DeepSeek → OpenRouter, failover + стриминг).
- **LiveLib Parser** (cheerio: парсинг книг из списков пользователей LiveLib с пагинацией).

### Инфраструктура
- **Docker** (`postgres:16-alpine`, `redis:7`, API-контейнер, `nginx:alpine`) — см. `backend/docker-compose.yml`.
- **PostgreSQL 16** (основная база данных через Prisma ORM).
- **Хранилище изображений** — S3-совместимое хранилище (Timeweb Cloud S3 + CDN, по умолчанию) или локальная ФС (переключается через `STORAGE_PROVIDER`).
- **GitHub Actions** — CI (lint/test/build), E2E (Playwright + Postgres), Lighthouse CI.
- **Яндекс.Метрика + Sentry + SmartCaptcha** — аналитика, мониторинг ошибок и антибот-защита.

---

## 🚀 Быстрый старт

### Требования
- Node.js 20+ (CI использует 22)
- PostgreSQL 16 (проще всего — контейнер из `backend/docker-compose.yml`)
- npm 10+

### Установка и запуск

```bash
# 1. Клонирование репозитория
git clone https://github.com/PlagiatXXX/BookStrata.git
cd BookStrata

# 2. Установка зависимостей (frontend и backend)
npm ci
cd backend && npm ci && cd ..

# 3. Настройка переменных окружения
cp .env.example .env.local
cp backend/.env.example backend/.env
# Локально без S3: в backend/.env поставьте STORAGE_PROVIDER=local
# (файлы будут отдаваться через /uploads/). AI-фичи без ключей просто не работают.

# 4. База данных и Redis
docker compose -f backend/docker-compose.yml up -d postgres redis
cd backend
npx prisma migrate dev
npx prisma db seed
cd ..

# 5. Запуск разработки (два терминала)
npm run dev                 # Frontend на http://localhost:5173 (проксирует /api и /uploads на :8080)
cd backend && npm run dev   # Backend на http://localhost:8080

# 6. Сборка
npm run build          # tsc -b + vite build → dist/
npm run build:prod     # build + spa-index.html + prerender (для деплоя)
cd backend && npm run build  # prisma generate + tsc
```

> ⚠️ **Если `NODE_ENV=production` задан в окружении** (например, на сервере сборки), `npm ci` поставит только `dependencies`, а `prepare: husky` упадёт. Ставьте зависимости так:
> ```bash
> HUSKY=0 npm ci --include=dev
> ```
> Фронту для сборки нужны `devDependencies` (`vite`, `typescript`, `babel-plugin-react-compiler`), поэтому «прод-режим установки» на build-хосте всегда ошибка.

---

## 🏗️ Архитектура

Проект следует принципам **чистой архитектуры** и модульности:

```
src/                    # Frontend (React SPA)
  app/                  # main.tsx, router.tsx, провайдеры
  pages/                # Страницы: папка на страницу (index.ts + hooks/ + спеки)
  components/           # Общие UI-компоненты
  features/             # Доменные фичи (book-match)
  themes/               # Темы коллекций: registry + themes/ + sections/
  lib/                  # *Api.ts сервисы, api-client, analytics, logger
  hooks/ contexts/ ui/ utils/ layouts/ content/
backend/src/
  modules/              # Фича-модули: *.route.ts + *.service.ts + *.schema.ts
  plugins/              # auth, requestContext и др.
  repositories/ lib/ middleware/ utils/
  tests/integration/    # *.integration.spec.ts (отдельный vitest-конфиг, реальная БД)
shared/types.ts         # Общие типы фронта и бэка
e2e/                    # Playwright (specs/, fixtures/, mocks/, global-setup.ts)
scripts/                # prerender.mjs, deploy-server.sh, reprerender.sh и др.
```

- **Frontend:** разделение на `pages/`, `components/`, `hooks/`, `contexts/`. Логика редактора вынесена в специализированные хуки (`useTierEditorState`, `useTierEditorSave`, `useTierEditorDrag`, `useTierEditorQueries`, `useTierEditorActions`).
- **Backend:** модульный подход (`modules/`). **39 модулей**: `achievements`, `admin`, `admin-authors`, `admin-books`, `admin-stats`, `ai-librarian`, `analytics`, `auth`, `authors`, `avatars`, `battles`, `bookPages`, `books`, `celebrities`, `characters`, `collections`, `discussions`, `donors`, `external-news`, `feedback`, `forum`, `image-proxy`, `livelib`, `moderation`, `news`, `presence`, `proxy`, `ratings`, `reading-dna`, `roles`, `rss`, `series`, `shelf`, `sitemap`, `subscriptions`, `support`, `templates`, `tier-lists`, `users`.
- **Темы:** реестр `src/themes/registry.ts` (`autumn`, `glasshouse`, `halloween`), выбор темы — в админке коллекций.
- **SEO:** prerender публичных маршрутов (книги, авторы, серии, коллекции, знаменитости), sitemap, RSS, экспорт маршрутов из БД скриптами `backend/scripts/export-*-routes.ts`.
- **API:** RESTful API с автоматической Swagger-документацией на `/documentation`.
- **Discussions:** общий чат, топики форума, комментарии к битвам. CRUD сообщений, закрепление/удаление топиков (admin/mod).

---

## 🔁 Пререндер без деплоя

Контент страниц (авторы, книги, серии, коллекции, знаменитости) меняется в админке без деплоя. Чтобы боты не читали устаревший статичный HTML, есть `scripts/reprerender.sh`:

```bash
# полный прогон всех публичных маршрутов
bash scripts/reprerender.sh

# только конкретные страницы (флаг --only повторяемый)
bash scripts/reprerender.sh --only /authors/agata-kristi --only /books/some-book
```

Что делает: `flock` (защита от параллельных запусков) → health-check бэкенда (без ответа выходит с ошибкой и **не трогает** существующий HTML) → экспорт списков роутов из БД → `prerender.mjs` → IndexNow-пинг (Яндекс/Bing).

На сервере дополнительно запускается cron-ом раз в сутки (04:00) — строка в crontab (путь подставить под свой `$PROJECT_DIR`):

```
PATH=/usr/local/bin:/usr/bin:/bin
0 4 * * * mkdir -p /root/bookstrata/logs && bash /root/bookstrata/scripts/reprerender.sh >> /root/bookstrata/logs/reprerender.log 2>&1
```

> ⚠️ При обновлении с прежней версии проверьте `crontab -l`: уберите строку устаревшего `scripts/prerender-cron.sh` (`0 6 * * *`), иначе будут два полных пререндера в сутки с разными lock-файлами.

Когда ждать результат: сразу после ручного запуска; при cron — до суток. Ограничения: IndexNow уведомляет Яндекс/Bing (Google перечитывает sitemap по своему графику), `lastmod` в sitemap — точность до дня.

---

## 🚢 Деплой

Продакшен — Docker Compose (профиль `full`): `postgres`, `redis`, `app` (Fastify, `127.0.0.1:8080`), `nginx` (80/443, раздаёт `dist/` и проксирует `/api`, `/uploads`, `/health`, `/documentation`).

```bash
cd "$PROJECT_DIR"
bash scripts/deploy-server.sh                 # полный деплой
bash scripts/deploy-server.sh --skip-build    # без сборки фронта
bash scripts/deploy-server.sh --skip-prerender  # быстрый деплой без пререндера
bash scripts/deploy-server.sh --full-prerender  # полный пререндер всех страниц
bash scripts/deploy-server.sh --rollback      # откат фронта на dist.old
```

Скрипт: `git pull` → сборка фронта в `dist.tmp` → `docker compose build app` → перезапуск API → атомарный swap `dist.tmp → dist` (старая версия в `dist.old`) → `dist/spa-index.html` (SPA-fallback) → перезапуск nginx → healthcheck → экспорт маршрутов → prerender → IndexNow.

> ⚠️ Скрипт **не устанавливает** npm-зависимости. После `git pull` с новыми пакетами выполните `HUSKY=0 npm ci --include=dev` (см. примечание в «Быстром старте»), иначе `vite build` упадёт на неразрешённом импорте.

### Редактор книг: включение и откат

**Первый запуск.** В `backend/.env` на сервере задайте `NODE_ENV=production` и оставьте `BOOK_EDITORIAL_ENABLED` незаданной (удалите строку или закомментируйте её). Перед запуском обновлённого API сделайте резервную копию БД и примените миграции по `20261226200000_book_editor_setting` включительно. Используйте `npm run prisma:migrate:deploy` из `backend` в окружении с доступом к нужной БД и актуальными миграциями. Скрипт `deploy-server.sh` сам миграции не запускает. Обновите обе части приложения.

**Переключение.** В «Админка → Книги» (`/admin/books`) установите или снимите галочку «Новый редактор книг». Выбор общий для всех администраторов, сохраняется в PostgreSQL и действует для следующих запросов без перезапуска API. До первого выбора в production доступна старая форма, в development и test — новый редактор. Сохраните текущие правки перед сменой режима. В другой вкладке обновите каталог, чтобы увидеть новый выбор.

- В новом редакторе публикация требует независимой проверки №7. Прямые правки из старой формы, старое обогащение Google Books и слияние вне редактора заблокированы. Снять книгу с публикации можно из списка с подтверждением.
- После подтверждения отключения прежняя форма доступна только для книг без редакций и редакторских черновиков. Защищённые карточки доступны только для чтения. Открытая вкладка нового редактора получит `503` при попытке записи. Черновики сохранятся до повторного включения, опубликованные страницы останутся доступны.

**Аварийное управление.** Если админка недоступна, задайте `BOOK_EDITORIAL_ENABLED=false` для старой формы или `true` для новой и пересоздайте API из `backend`: `docker compose --profile full up -d --no-deps --force-recreate app`. Галочка заблокируется, выбор в БД сохранится. Чтобы вернуть управление администраторам, удалите переменную и повторите команду.

При откате сохраните миграции и серверные проверки версий. Откат одного фронтенда через `--rollback` не переключает режим API. Для локальной проверки публикации на отдельной PostgreSQL с суффиксом `_test` и пулом от трёх соединений: `npm run test:integration -- --run src/tests/integration/editorial-publication.integration.spec.ts` из `backend`.

---

## ✅ CI и проверки качества

- **`.github/workflows/ci.yml`** (PR и push в `main`): `npm ci` для корня и `backend` → ESLint (не блокирует, `continue-on-error`) → commitlint (PR) → unit-тесты фронта и бэка → сборка фронта и бэка.
- **`.github/workflows/e2e.yml`** (PR): Playwright на Chromium с сервисным Postgres 16.
- **`.github/workflows/lighthouse.yml`** (PR, push, ручной запуск): Lighthouse по списку `lighthouse-urls.txt`, пороги — LCP ≤ 2.5 с, CLS ≤ 0.1, performance ≥ 85 (`scripts/check-lighthouse.mjs`).
- **Локально:** Husky pre-commit запускает полный `npm test`, commit-msg — commitlint. Полная проверка: `npm run lint && npm test && npm run build` (и `cd backend && npm test`).

---

## 🧪 Тестирование

Проект покрыт **3450+ unit-тестами** (1841 фронтенд + 1611 бэкенд unit) и e2e-набором (24 файла, 117 тестов) — Vitest + React Testing Library + Playwright.

```bash
# Запуск всех unit-тестов
npm test && cd backend && npm test

# Отдельно
npm test              # Фронтенд (happy-dom)
cd backend && npm test  # Бэкенд unit (node)
cd backend && npm run test:integration  # Интеграционные (нужна тестовая БД)
npm run test:e2e      # Playwright e2e (нужны запущенные фронт + бэк + БД)

# Подготовка окружения для e2e/интеграционных:
# поднимает postgres:5433 + redis, применяет миграции, копирует backend/.env.test → backend/.env
bash scripts/setup-test-env.sh
```

*Статус: **3450+/3450+** unit-тестов проходят успешно ✅ (интеграционные и e2e запускаются отдельно, с поднятой БД)*

---

## 📚 Документация

- [`docs/INDEX.md`](./docs/INDEX.md) — навигация по технической документации (архитектура, фронтенд, бэкенд, API).
- [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md), [`docs/FRONTEND.md`](./docs/FRONTEND.md), [`docs/BACKEND.md`](./docs/BACKEND.md) — устройство приложения.
- [`docs/API_REFERENCE.md`](./docs/API_REFERENCE.md) и [`backend/SWAGGER_DOCS.md`](./backend/SWAGGER_DOCS.md) — API.
- [`docs/SECURITY_GUIDE.md`](./docs/SECURITY_GUIDE.md), [`docs/PERFORMANCE_OPTIMIZATION.md`](./docs/PERFORMANCE_OPTIMIZATION.md), [`docs/CDN_SETUP.md`](./docs/CDN_SETUP.md).
- [`e2e/README.md`](./e2e/README.md) — как устроены e2e-тесты.
- [`AGENTS.md`](./AGENTS.md) — соглашения проекта для разработчиков и AI-агентов.
- [`CHANGELOG.md`](./CHANGELOG.md) — история изменений.

---

## 💛 Поддержка проекта

BookStrata **полностью бесплатен** — все функции доступны без ограничений, лимитов на книги и приватные тир-листы нет.
Если проект полезен, можно поддержать развитие любым донатом — подробности на странице [`/pricing`](https://bookstrata.ru/pricing):

---

## 📄 Лицензия

MIT License — подробности в файле [LICENSE](./LICENSE).

---

## 🤝 Вклад

Мы приветствуем Pull Requests! Пожалуйста, следуйте стандартам ESLint и используйте Conventional Commits.

---

## 📞 Контакты

- **GitHub**: [@PlagiatXXX](https://github.com/PlagiatXXX)
- **Проект**: [BookStrata](https://github.com/PlagiatXXX/BookStrata)

---

**Последнее обновление:** 1 декабря 2026 г.
**Статус:** Страницы книг, авторов и серий, рейтинги, «Что почитать», полка, OAuth (VK/Google), коллекции с темами оформления (autumn/glasshouse/halloween), знаменитости, блог, FAQ-страница, AI-библиотекарь и AI-прожарка тир-листов, Reading DNA с читательскими билетами, дуэлями и архивом перекалибровки, Book Match с жанровой осью, LiveLib импорт, NSFW Detection, приватные тир-листы, внутренний чат поддержки и ЛС от администрации, опросы обратной связи, аффилиат-ссылки (Читай-город, ЛитРес), Core Web Vitals RUM и Lighthouse CI (3450+ тестов)
**Автор:** [@PlagiatXXX](https://github.com/PlagiatXXX)
