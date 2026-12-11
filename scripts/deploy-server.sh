#!/usr/bin/env bash
set -euo pipefail

# ============================================================
# BookStrata — деплой на сервере (запускать в /root/bookstrata)
# ============================================================
# Использование:
#   bash scripts/deploy-server.sh
#   bash scripts/deploy-server.sh --skip-build
#   bash scripts/deploy-server.sh --help
# ============================================================

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
NC='\033[0m'

info()  { echo -e "${CYAN}[deploy]${NC} $1"; }
ok()    { echo -e "${GREEN}[ ✓ ]${NC} $1"; }
warn()  { echo -e "${YELLOW}[ ! ]${NC} $1"; }
err()   { echo -e "${RED}[ ✗ ]${NC} $1"; }

# Healthcheck бэкенда через nginx (proxy /health → app).
# -k игнорирует сертификат: localhost, а не bookstrata.ru.
check_health() {
  info "Healthcheck: ждём поднятия бэкенда..."
  local url="https://localhost/health"
  local retries=15
  local sleep_sec=2
  for i in $(seq 1 "$retries"); do
    if curl -sfk --max-time 3 "$url" >/dev/null 2>&1; then
      ok "Бэкенд отвечает ($url)"
      return 0
    fi
    sleep "$sleep_sec"
  done
  err "Бэкенд не ответил за $((retries * sleep_sec)) сек"
  err "Логи: docker logs bookstrata-api --tail 50"
  return 1
}

SKIP_BUILD=false
ROLLBACK=false
SKIP_PRERENDER=false
FULL_PRERENDER=false

while [[ $# -gt 0 ]]; do
  case "$1" in
    --skip-build)     SKIP_BUILD=true; shift ;;
    --skip-prerender) SKIP_PRERENDER=true; shift ;;
    --full-prerender) FULL_PRERENDER=true; shift ;;
    --rollback)       ROLLBACK=true; shift ;;
    --help)
      echo "Использование: $0 [--skip-build] [--skip-prerender] [--full-prerender] [--rollback]"
      echo ""
      echo "  --skip-build        не собирать фронт (если не менялся)"
      echo "  --skip-prerender    не запускать prerender (быстрый деплой за 20 сек)"
      echo "  --full-prerender    полный пререндер всех 2600+ страниц (по умолчанию только core)"
      echo "  --rollback          откатить фронт на предыдущую версию (dist.old)"
      exit 0
      ;;
    *)
      err "Неизвестный флаг: $1"
      exit 1
      ;;
  esac
done

# ——— Откат на предыдущую версию фронта ———
if [ "$ROLLBACK" = true ]; then
  info "ROLLBACK: возврат к предыдущей версии фронта..."
  cd "$PROJECT_DIR"

  if [ ! -d "$PROJECT_DIR/dist.old" ]; then
    err "dist.old не найден — откатываться не на что"
    err "Возможно, первый деплой или dist.old удалён вручную"
    exit 1
  fi

  # Треугольный swap — обратимый. Повторный --rollback вернёт обратно:
  #   было:  dist=v2, dist.old=v1
  #   стало: dist=v1, dist.old=v2
  mv "$PROJECT_DIR/dist"     "$PROJECT_DIR/dist.tmp"
  mv "$PROJECT_DIR/dist.old" "$PROJECT_DIR/dist"
  mv "$PROJECT_DIR/dist.tmp" "$PROJECT_DIR/dist.old"
  ok "Фронт откачен к предыдущей версии"

  info "Перезапуск nginx..."
  cd "$PROJECT_DIR/backend"
  docker compose --profile full restart nginx
  ok "Nginx перезапущен"

  check_health || { err "Откат применён, но бэкенд не отвечает"; exit 1; }

  echo ""
  ok "Откат завершён"
  exit 0
fi

# ——— 1. Стянуть код ———
info "Стягиваем последний код из git..."
cd "$PROJECT_DIR"
# Сгенерированные маршруты (src/data/*-routes.json) перезаписываются на каждом
# деплое экспортом из БД — локальные изменения в них блокируют git pull.
# Сбрасываем их перед pull: они регенерируются на шаге 11.
git checkout -- src/data/collection-routes.json src/data/book-routes.json src/data/author-routes.json src/data/series-routes.json 2>/dev/null || true
git pull
ok "Код обновлён"

# ——— 2. Собрать фронтенд во временную директорию ———
if [ "$SKIP_BUILD" = false ]; then
  info "Сборка фронтенда..."
  # Собираем в dist.tmp, чтобы не сломать работающую версию во время билда
  NODE_OPTIONS="--max-old-space-size=2048" npx vite build --outDir dist.tmp
  ok "Фронтенд собран"
else
  warn "Сборка пропущена (--skip-build)"
fi

# ——— 3. Перенос существующего SEO-пререндера и кэша ассетов ———
if [ "$SKIP_BUILD" = false ] && [ -d "$PROJECT_DIR/dist" ]; then
  info "Перенос существующего SEO-пререндера в новую сборку..."
  # Копируем ассеты предыдущего деплоя, чтобы уже сгенерированные HTML-страницы книг/авторов
  # не падали с 404 по старым JS/CSS чанкам до следующего полного пререндера
  if [ -d "$PROJECT_DIR/dist/assets" ]; then
    cp -rn "$PROJECT_DIR/dist/assets/." "$PROJECT_DIR/dist.tmp/assets/" 2>/dev/null || true
  fi
  # Переносим сгенерированные каталоги HTML.
  # topics НЕ переносим: хабы жанров дёшевы в пререндере и перегенерируются
  # на шаге 12 каждый деплой, а перенос старых файлов оставлял после себя
  # снимки пустых жанров с noindex (пререндер такие больше не создаёт).
  for dir in books authors series collections tier-lists celebrities blog news; do
    if [ -d "$PROJECT_DIR/dist/$dir" ]; then
      cp -r "$PROJECT_DIR/dist/$dir" "$PROJECT_DIR/dist.tmp/"
    fi
  done
  ok "SEO-пререндер и ассеты перенесены"
fi

# ——— 4. Пересобрать бэкенд ———
info "Сборка Docker-образа бэкенда..."
cd "$PROJECT_DIR/backend"
docker compose --profile full build app
ok "Бэкенд собран"

# ——— 5. Чистим build cache ———
info "Чистка Docker build cache..."
# Удаляем только висячие (dangling) слои сборки без флага -a,
# чтобы сохранять кэш неизменных слоёв (например, npm ci и генерация Prisma)
docker builder prune -f
ok "Build cache очищен"

# ——— 6. Перезапускаем бэкенд (postgres/redis не трогаем) ———
info "Перезапуск бэкенда..."
docker compose --profile full up -d app
ok "Бэкенд запущен"

# ——— 7. Атомарный swap dist ———
# mv на одной файловой системе — атомарная операция.
# ВАЖНО: swap ДО перезапуска nginx, чтобы nginx увидел новые файлы.
# Docker bind mount захватывает inode директории, и если nginx стартует
# до swap'а, он остаётся со старыми файлами (см. баг #...).
if [ "$SKIP_BUILD" = false ]; then
  info "Атомарный swap dist..."
  # Трёхходовой атомарный swap для сохранения fallback-версии:
  #   1. dist.old  → удаляем (там сборка с N-2 деплоя, устарела)
  #   2. dist      → dist.old (предыдущая сборка → fallback для старых чанков)
  #   3. dist.tmp  → dist    (новая сборка → в продакшен)
  rm -rf "$PROJECT_DIR/dist.old"
  # Если dist отсутствует — не падаем, просто пропускаем сохранение fallback-версии.
  if [ -d "$PROJECT_DIR/dist" ]; then
    mv "$PROJECT_DIR/dist" "$PROJECT_DIR/dist.old"
  fi
  mv "$PROJECT_DIR/dist.tmp" "$PROJECT_DIR/dist"
  ok "dist обновлён (старая версия сохранена в dist.old)"
fi

# ——— 8. Создаём SPA-fallback (до prerender) ———
# spa-index.html — оригинальный index.html (чистый SPA).
# Нужен nginx для роутов без prerender: try_files $uri ... /spa-index.html.
# Создаём ДО prerender, чтобы даже если prerender упадёт — SPA-роуты работали.
cp "$PROJECT_DIR/dist/index.html" "$PROJECT_DIR/dist/spa-index.html"
ok "SPA-fallback сохранён (spa-index.html)"

# ——— 9. Перезапускаем nginx с новыми файлами ———
info "Перезапуск nginx..."
# nginx пересоздаём принудительно: compose кэширует конфиг контейнера, и при
# изменении volumes старый Created-контейнер может застрять с битыми mount'ами.
# --force-recreate гарантирует актуальный конфиг и свежие bind mount'ы.
docker compose --profile full up -d --force-recreate nginx
ok "Nginx перезапущен"

# ——— 10. Healthcheck ———
if ! check_health; then
  err "Деплой завершился, но бэкенд не здоров!"
  err "Откат: bash scripts/deploy-server.sh --rollback"
  exit 1
fi

# ——— 11. Экспорт маршрутов коллекций для prerender'а ———
# Вычитывает slug + title всех опубликованных коллекций из БД
# и сохраняет в src/data/collection-routes.json.
# Это нужно, чтобы prerender не зависел от доступности API (см. #prerender-fix).
# Postgres опубликован на 127.0.0.1:5432, передаём DATABASE_URL явно,
# т.к. в .env сервера хост может быть docker hostname (postgres).
# Креды берём из backend/.env сервера (POSTGRES_USER/POSTGRES_PASSWORD) —
# в репозитории пароля больше нет.
if [ "$SKIP_BUILD" = false ] && [ "$SKIP_PRERENDER" = false ]; then
  info "Экспорт маршрутов коллекций из БД..."
  cd "$PROJECT_DIR/backend"

  # Экспортные скрипты бегут на Хосте через tsx и используют хостовый
  # Prisma Client. Если клиент не перегенерировали после изменения схемы,
  # валидация падает на новых полях (Unknown arg `shelfIsPublic` ...).
  # Регенерируем перед экспортами; ошибка — предупреждение, не стопор деплоя.
  if ! npx prisma generate >/dev/null 2>&1; then
    warn "prisma generate не удался — экспорт маршрутов может упасть на полях, добавленных в схему после генерации клиента"
  fi

  DB_USER="${POSTGRES_USER:-bookstrata}"
  DB_PASS="${POSTGRES_PASSWORD:-}"
  if [ -z "$DB_PASS" ] && [ -f .env ]; then
    DB_PASS="$(grep -E '^POSTGRES_PASSWORD=' .env | head -1 | cut -d= -f2- | tr -d '"' || true)"
  fi
  if [ -z "$DB_PASS" ]; then
    warn "POSTGRES_PASSWORD не задан (backend/.env) — экспорт маршрутов пропущен"
  else
    if DATABASE_URL="postgresql://$DB_USER:$DB_PASS@127.0.0.1:5432/bookstrata" \
      npx tsx scripts/export-collection-routes.ts; then
      ok "Маршруты коллекций экспортированы"
    else
      warn "Не удалось экспортировать коллекции — prerender использует JSON из репы"
    fi
    # Маршруты книг (Фаза 6): published книги со slug → book-routes.json для prerender'а
    if DATABASE_URL="postgresql://$DB_USER:$DB_PASS@127.0.0.1:5432/bookstrata" \
      npx tsx scripts/export-book-routes.ts; then
      ok "Маршруты книг экспортированы"
    else
      warn "Не удалось экспортировать книги — prerender использует JSON из репы"
    fi
    # Маршруты авторов: авторы с seoDescription → author-routes.json для prerender'а
    if DATABASE_URL="postgresql://$DB_USER:$DB_PASS@127.0.0.1:5432/bookstrata" \
      npx tsx scripts/export-author-routes.ts; then
      ok "Маршруты авторов экспортированы"
    else
      warn "Не удалось экспортировать авторов — prerender использует JSON из репы"
    fi
    # Маршруты циклов: циклы с ≥2 published-книгами → series-routes.json для prerender'а
    if DATABASE_URL="postgresql://$DB_USER:$DB_PASS@127.0.0.1:5432/bookstrata" \
      npx tsx scripts/export-series-routes.ts; then
      ok "Маршруты циклов экспортированы"
    else
      warn "Не удалось экспортировать циклы — prerender использует JSON из репы"
    fi
    # Маршруты публичных полок: открытые полки пользователей → user-shelf-routes.json
    if DATABASE_URL="postgresql://$DB_USER:$DB_PASS@127.0.0.1:5432/bookstrata" \
      npx tsx scripts/export-user-shelf-routes.ts; then
      ok "Маршруты публичных полок экспортированы"
    else
      warn "Не удалось экспортировать публичные полки — prerender использует JSON из репы"
    fi
  fi
  cd "$PROJECT_DIR"
fi

# ——— 12. Prerender для SEO ———
# Запускается ПОСЛЕ обновления бэкенда, чтобы API возвращал актуальные данные.
# dist уже содержит новую сборку (после атомарного swap'а на шаге 7).
# Prerender пишет HTML прямо в dist/ — дополнительных mv не нужно.
if [ "$SKIP_BUILD" = false ] && [ "$SKIP_PRERENDER" = false ]; then
  info "Prerender публичных маршрутов..."

  # API_URL напрямую к бэкенду (http://localhost:8080).
  # Порт опубликован docker-compose: app → ports: "127.0.0.1:8080:8080".
  export API_URL="http://localhost:8080"
  ok "API_URL=http://localhost:8080 (prerender напрямую к бэкенду)"

  if [ -z "${PRERENDER_SECRET:-}" ] && [ -f "$PROJECT_DIR/backend/.env" ]; then
    PRERENDER_SECRET="$(grep -E '^PRERENDER_SECRET=' "$PROJECT_DIR/backend/.env" | head -1 | cut -d= -f2- | tr -d '"' || true)"
    if [ -n "$PRERENDER_SECRET" ]; then
      export PRERENDER_SECRET
    fi
  fi

  # Prerender опциональный — если нет chromium, graceful fallback
  PRERENDER_ARGS=()
  if [ "$FULL_PRERENDER" = false ]; then
    PRERENDER_ARGS+=("--core-only")
    info "Prerender ключевых маршрутов (--core-only, быстрый деплой)..."
  else
    info "Полный prerender всех маршрутов (--full-prerender)..."
  fi

  # --strict: exit 1 при noindex/skeleton-guard или fallback на динамических
  # маршрутах. Baseline на проде чист (проверено 2026-12-11), поэтому хиты
  # трактуем как реальную деградацию пререндера и останавливаем деплой.
  PRERENDER_ARGS+=("--strict")

  set +e
  node "$PROJECT_DIR/scripts/prerender.mjs" "${PRERENDER_ARGS[@]}" 2>&1 | tee /tmp/prerender-deploy.log
  PRERENDER_EXIT=${PIPESTATUS[0]}
  set -e
  if [ "$PRERENDER_EXIT" -eq 0 ]; then
    ok "Prerender завершён"
  elif grep -q "❌ --strict" /tmp/prerender-deploy.log; then
    err "Строгий пререндер: есть noindex/skeleton-guard или fallback-хиты (см. лог выше)."
    err "Сайт уже работает на новой сборке; пререндер частичный (guard пропускает битые маршруты, их отдаёт SPA). Разберись с причинами и перегенерируй: bash scripts/reprerender.sh"
    exit 1
  else
    warn "Prerender пропущен (опционально) — сайт работает как SPA"
  fi
fi

# ——— 13. IndexNow ping — уведомляем Яндекс о новых/обновлённых страницах ———
# Sitemap отдаёт бэкенд (динамический), поэтому берём его по публичному URL.
# Опциональный шаг: сбой пинга не должен ронять деплой.
if [ "$SKIP_PRERENDER" = false ]; then
  info "IndexNow: пинг поисковиков о новых/обновлённых URL..."
  if node "$PROJECT_DIR/scripts/indexnow-ping.mjs" \
       --sitemap "https://bookstrata.ru/sitemap.xml" \
       --state "$PROJECT_DIR/.indexnow-state.json"; then
    ok "IndexNow: пинг выполнен"
  else
    warn "IndexNow: пинг не удался (опционально) — поисковики найдут изменения сами"
  fi
fi

echo ""
ok "Деплой завершён"
