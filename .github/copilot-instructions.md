# BookStrata — Инструкции для AI-агентов

> **Источник истины — `AGENTS.md` в корне репозитория.** Здесь — расширенный контекст по архитектуре и паттернам. Если файлы расходятся, прав `AGENTS.md`.

## 🎯 Обзор проекта

**BookStrata** — full-stack веб-приложение (React 19 + Fastify 5.7 + PostgreSQL) для создания и управления книжными рейтингами (tier lists). Поддерживает drag-and-drop редактор, шаблоны, сообщество, лайки, AI-рекомендации и AI-генерацию аватаров.

- **Frontend:** React 19, TypeScript 5.9, Vite 7, TailwindCSS 4, TanStack Query 5, React Router 7, dnd-kit, Motion (`motion`), TipTap, react-compiler
- **Backend:** Fastify 5.7, **Prisma 4.16.2 (запинен, не обновлять без нужды)**, PostgreSQL, Redis, Zod 4, JWT, Sharp, S3
- **Тесты:** Vitest 4 (unit), Playwright (e2e), Supertest (только интеграционные тесты бэкенда)

---

## 🏗️ Архитектура

### Frontend (`src/`)
- **Vite** с HMR, **TailwindCSS 4** (тема в `@theme` внутри `globals.css`; `tailwind.config.ts` оставлен для IDE-плагинов), **TanStack Query 5** для серверных данных
- **Vite proxy**: `/api` → `http://localhost:8080` (backend)
- **UI-примитивы**: `src/ui/`; бизнес-компоненты — `src/components/` и `src/pages/`
- **Состояние редактора тир-листа**: `useReducer` в `src/hooks/useTierList.ts` (32 типа действий) + `useTierEditorSave` для сохранения
- **Auth**: React Context (`src/contexts/AuthContext.tsx`)
- **API-клиенты**: модульные (`src/lib/*Api.ts`), базовый HTTP — `src/lib/api-client.ts`

### Backend (`backend/src/`)
- **Модульная архитектура**: `modules/{feature}/*.{route,service,schema}.ts`
- **Routes** — тонкие контроллеры: валидация входа, вызов сервиса, JSON-ответ
- **Services** — бизнес-логика и Prisma-запросы
- **Schemas** — Zod-схемы для runtime-валидации
- **Plugins**: `plugins/auth.ts`, `plugins/requestContext.ts`, `plugins/logFromFrontend.ts`
- **Ошибки**: `lib/errorNotifier.ts` + `lib/telegramNotifier.ts`

### Общие типы (`shared/types.ts`)
Типы, используемые и фронтендом, и бэкендом.

---

## 📋 Команды

### Запуск разработки
```bash
# Терминал 1 — frontend :5173
npm install
npm run dev

# Терминал 2 — backend :8080
cd backend
npm install
npm run dev
```

### БД
```bash
cd backend
npm run migrate              # prisma migrate dev
npm run seed                 # prisma db seed
npm run prisma:migrate:deploy  # для прода
```

### Тесты и проверки
```bash
npm run test                 # frontend Vitest (happy-dom)
npm run test:ui              # интерактивный UI
npm run test:coverage        # coverage
cd backend && npm run test   # backend unit (node, без integration)
cd backend && npm run test:integration  # требует реальную БД
npm run test:e2e             # Playwright (нужны оба сервера)
npm run lint && npm run test && npm run build  # полная локальная проверка
```

### Сборка
```bash
npm run build                # frontend: tsc -b + vite build
npm run build:prod           # сборка + prerender
cd backend && npm run build  # prisma generate + tsc
```

---

## 🔑 Ключевые узлы и паттерны

### 1. Редактор тир-листа (`src/hooks/useTierList.ts`)
- **Reducer** с 32 типами действий для структуры `TierListData`
- **Ключевые действия**:
  - `REORDER_ITEMS` / `REORDER_TIERS` — drag-and-drop
  - `ADD_ROW` / `REMOVE_ROW` / `CLEAR_ROWS` — управление тирами
  - `ADD_BOOKS` / `DELETE_BOOK` / `RESTORE_BOOK` — книги
  - `REPLACE_BOOK_IDS` / `REPLACE_TIER_IDS` — маппинг временных ID на реальные после сохранения
- **Сохранение — ручное**, не автосохранение: `src/pages/TierListEditorPage/hooks/useTierEditorSave.ts` (`handleSave`, Ctrl/Cmd+S). Diff считается в `src/utils/saveDiff.ts`, отправляется через `saveTierListAtomic`.

### 2. Аутентификация (`src/contexts/AuthContext.tsx`, `src/lib/authApi.ts`)
- **Access-токен хранится in-memory** (НЕ в localStorage — защита от XSS-кражи)
- **Refresh-токен — HttpOnly cookie**, отправляется автоматически; при 401 `api-client` делает refresh и повторяет запрос
- В localStorage лежит только флаг `bookstrata_session_active` — чтобы не дёргать `/auth/refresh` у новых посетителей
- **Role-based access**: поле `role` в `User` (`AdminGuard`, `ProtectedRoute`)

### 3. API-клиенты (`src/lib/`)
- **Модульный паттерн**: свой клиент на домен (`tierListApi.ts`, `authApi.ts`, `avatarApi.ts`, …)
- **Базовый URL**: `API_BASE_URL` из `src/lib/config.ts` → `${VITE_API_URL}/api`
- **HTTP**: `api-client.ts` — fetch, retry, refresh при 401, парсинг ошибок
- **Типы**: `src/types/*` (`api.ts`, `auth.ts`, `index.ts`, …)
- **Правило**: `apiClient` не вызывается напрямую из компонентов — только через `*Api.ts` + TanStack Query

### 4. Модульная архитектура Backend
```
backend/src/modules/
├── auth/
│   ├── auth.route.ts      # POST /api/auth/register, /login, /logout
│   ├── auth.service.ts    # JWT, bcrypt
│   └── auth.schema.ts     # Zod-схемы
├── tier-lists/
│   ├── tierList.route.ts
│   ├── tierList.service.ts
│   └── tierList.schema.ts
└── ...
```
Новый модуль: создать папку, экспортировать `featureRoutes` из `*.route.ts`, зарегистрировать в `backend/src/server.ts`.

### 5. Модель данных (Prisma)
```
User → TierList → Tier → BookPlacement ← Book
```
- **BookPlacement** — связующая таблица: PK `@@id([tierListId, bookId])`, индексы `@@index([tierId, rank])` и `@@index([bookId])`
- **Tier**: `@@index([tierListId, rank])`
- **Каскады**: удаление `TierList` удаляет `Tier` и `BookPlacement` (`onDelete: Cascade`); удаление `Tier` обнуляет `BookPlacement.tierId` (`SetNull`)
- Перед удалением проверяйте `userId` владельца

---

## ⚠️ Критические подводные камни

### 1. Синхронизация Drag-and-Drop
- Не отправляйте запрос на каждый `onDragEnd` — состояние живёт в reducer, сохранение идёт через `useTierEditorSave`
- Diff считается по стабильному снапшоту (`utils/stableStringify`), поэтому новые поля автоматически попадают в сравнение
- При конфликте сервер побеждает (перезагрузка данных)

### 2. Google Books API
- Бесплатный лимит ~1000 запросов/день
- Запросы только через бэкенд (не из браузера), с кэшированием и rate-limiting
- Внешний поиск идёт по всем полям без `intitle:` — иначе запрос вида «уоллес белая полоса» не находит книгу по автору

### 3. Временные ID (Frontend → Backend)
- При добавлении книг фронт использует временные UUID, бэк возвращает integer
- После ответа — `REPLACE_BOOK_IDS` / `REPLACE_TIER_IDS`
- Не используйте временные ID в последующих запросах

### 4. Cascade Delete
- `onDelete: Cascade` удаляет связанные `Tier` и `BookPlacement`
- Всегда проверяйте владельца перед удалением

### 5. Секреты на Frontend
- `VITE_*` встраиваются в бандл и видны в DevTools — это ок для URL, но НИКОГДА для ключей
- Секреты — только в backend `.env`; защита: CORS, rate-limit, HTTPS

---

## 🧪 Тестирование

### Frontend
- **Vitest** + **React Testing Library**, окружение happy-dom
- Include: `src/**/*.{test,spec}.{ts,tsx}` и `scripts/**/*.test.mjs`
- Примеры: `src/hooks/useTierList.test.ts`, `*.spec.tsx` рядом с компонентами

### Backend
- **Vitest** (node) для unit; `src/tests/integration/**/*.integration.spec.ts` — отдельный конфиг и **реальная БД**
- **Supertest** используется только в интеграционных тестах
- Запуск unit: `cd backend && npm run test`; integration — `npm run test:integration`

### Валидация API
- **Zod-схемы** в `*.schema.ts` определяют входящие данные
- **Fastify** автоматически возвращает 400 на невалидный запрос
- Всегда валидируйте на бэкенде, даже если фронтенд уже проверил

---

## 📊 Логирование

### Frontend (`src/lib/logger.ts`)
```typescript
const logger = createLogger("ModuleName", { color: "cyan" });
logger.info("Message", { data: "context" });
logger.error("Error", { error: err.message });
```
- Цвета для консоли; опциональная отправка на сервер (`sendToServer`)

### Backend (Fastify + Pino)
```typescript
fastify.log.info({ msg: "Message", data: "context" });
```
- Структурированный JSON в проде
- Критические ошибки — через `errorNotifier` / Telegram

---

## 🚀 Типичные задачи

### Новый модуль API (backend)
1. Создать `backend/src/modules/feature/`
2. Добавить `feature.route.ts`, `feature.service.ts`, `feature.schema.ts`
3. Экспортировать `featureRoutes`
4. Зарегистрировать в `backend/src/server.ts`
5. Добавить Prisma-модель и миграцию

### Новый API-клиент (frontend)
1. Создать `src/lib/featureApi.ts` с типами и функциями
2. Использовать `apiClient.get/post/put/delete`
3. Типы — в `src/types/`
4. Вызывать из компонента только через TanStack Query-хук

### Новый UI-компонент
1. Папка `src/components/ComponentName/` (или одиночный файл, если компонент маленький)
2. `index.ts` — реэкспорт; `ComponentName.tsx` — реализация
3. `ComponentName.spec.tsx` — тесты
4. Стили — Tailwind + обычный CSS (CSS modules не используются)

### Изменение Prisma-схемы
1. Отредактировать `backend/prisma/schema.prisma`
2. `cd backend && npx prisma migrate dev --name descriptive_name`
3. Проверить миграцию в `backend/prisma/migrations/`
4. Prisma Client обновится автоматически

---

## 📚 Ключевые файлы

| Файл | Назначение |
|------|-----------|
| `src/hooks/useTierList.ts` | Reducer состояния редактора тир-листа |
| `src/pages/TierListEditorPage/hooks/useTierEditorSave.ts` | Сохранение тир-листа (diff + atomic save) |
| `src/contexts/AuthContext.tsx` | Auth-сессия и пользователь |
| `src/lib/api-client.ts` | HTTP-клиент: retry, refresh, ошибки |
| `src/lib/config.ts` | `API_BASE_URL` |
| `backend/src/server.ts` | Инициализация Fastify, плагины и роуты |
| `backend/prisma/schema.prisma` | Схема БД |
| `tailwind.config.ts` | Оставлен для IDE; тема — в `globals.css` (`@theme`) |
| `vite.config.ts` | Vite + proxy `/api` → :8080 |
| `.env.example` / `backend/.env.example` | Переменные окружения |

---

## 🎨 Соглашения

- **Типизация**: strict mode, без `any` где возможно
- **Компоненты**: разделение на presentational (UI) и container (state-aware)
- **Файлы**: компоненты — `PascalCase.tsx`, хуки/модули/утилиты — `camelCase.ts`; страницы — папка `PageName/` с `index.ts` или одиночный `PageName.tsx`
- **Импорты**: alias `@/` = `src/`
- **Логи**: логгер создаётся один раз на модуль
- **Git**: Conventional Commits, типы `feat fix chore docs refactor test style perf`, скоупы `ui api shared deps config ci`; атомарные коммиты, ветки от `main`, без `--force` и `rebase` опубликованных веток

---

## 🔍 Быстрая диагностика

| Проблема | Решение |
|----------|---------|
| Vite не находит `/api` | Проверить proxy в `vite.config.ts`: `target: "http://localhost:8080"` |
| 401 Unauthorized | Access-токен in-memory; проверить refresh-cookie и `/auth/refresh` |
| CORS-ошибка | Проверить `CLIENT_URL` в `backend/.env` и `@fastify/cors` |
| Prisma: "UNIQUE constraint failed" | Добавить `@unique`, создать миграцию |
| Книги не сохраняются | Проверить `useTierEditorSave` и diff (`saveDiff.ts`), сетевые запросы |
| Лишние перерисовки | Не добавлять ручные `useMemo`/`useCallback` без нужды — react-compiler включён |

---

## 📞 Документация

- **Архитектура**: `docs/ARCHITECTURE.md`
- **API Reference**: `docs/API_REFERENCE.md`, `backend/SWAGGER_DOCS.md`
- **Backend / Frontend**: `docs/BACKEND.md`, `docs/FRONTEND.md`
- **Безопасность**: `docs/SECURITY_GUIDE.md`
- **Логгер**: `docs/LOGGER.md`
- **File Manifest**: `docs/FILE_MANIFEST.md`
- **E2E**: `e2e/README.md`
- **Общий README**: `README.md`

---

**Последнее обновление**: 4 декабря 2026
**Версия**: BookStrata 1.0.0
