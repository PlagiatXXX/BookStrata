// src/pages/AdminBooksPage/AdminBooksPage.tsx
// Админка каталога книг (Фаза 7, seobook.md): таблица с поиском и
// фильтрами (status/genre/дубли) и аналитикой (просмотры из AnalyticsEvent),
// редактор книги (поля, slug с историей, contextChain, ручная публикация,
// обогащение Google Books), ручной merge дублей,
// модерация комментариев.
import { lazy, Suspense, useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, EyeOff, Search, MessageSquare, Pencil, Plus } from "lucide-react";
import { DashboardLayout } from "@/layouts/DashboardLayout/DashboardLayout";
import { listAdminBooks } from "@/lib/adminBooksApi";
import { useAuth } from '@/hooks/useAuthContext';
import { useRegistrySummary } from '@/pages/AdminRegistryPage/hooks/useRegistry';
import { SERIES_ROLE_FILTER_OPTIONS } from "@/lib/seriesRoles";
import { useAdminBooks } from "./hooks/useAdminBooks";
import { BookEditModal } from "./components/BookEditModal";
import { MergeModal } from "./components/MergeModal";
import {
  contextReviewBadgeClass,
  contextReviewLabel,
} from "./components/contextReviewBadge";
import { CommentsModal } from "./components/CommentsModal";

const EditorialWorkspace = lazy(() => import("./components/EditorialWorkspace"));

export default function AdminBooksPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const bookId = Number(params.get("editorial"));
  const workspaceOpen = Number.isSafeInteger(bookId) && bookId > 0;
  function openWorkspace(id: number) {
    const next = new URLSearchParams(params);
    next.set("editorial", String(id));
    setParams(next);
  }
  const h = useAdminBooks(openWorkspace, workspaceOpen);
  const editBook = h.editorialEnabled ? openWorkspace : h.setEditingId;
  const isAdmin = useAuth().user?.role === 'admin';
  const registry = useRegistrySummary(isAdmin && !workspaceOpen);
  const flagged = new Set(isAdmin ? registry.data?.flaggedBookIds : []);

  // Прямую ссылку обрабатываем один раз, после получения актуального режима редактора.
  const { editorModeReady, editorialEnabled, setEditingId } = h;
  useEffect(() => {
    const id = Number(params.get('bookId'));
    if (!editorModeReady || workspaceOpen || !Number.isSafeInteger(id) || id < 1 || id > 2147483647) return;
    const next = new URLSearchParams(params);
    next.delete('bookId');
    if (editorialEnabled) next.set('editorial', String(id));
    else setEditingId(id);
    setParams(next, { replace: true });
  }, [params, setParams, editorModeReady, editorialEnabled, setEditingId, workspaceOpen]);

  const [mergeQuery, setMergeQuery] = useState("");

  const mergeCandidatesQuery = useQuery({
    queryKey: ["admin-books-merge", mergeQuery],
    queryFn: () => listAdminBooks({ q: mergeQuery || undefined, limit: 20 }),
    enabled: h.mergeCanon !== null && mergeQuery.trim().length >= 2,
    placeholderData: (prev) => prev,
  });

  const handlePublish = () => {
    if (h.editingId === null) return;
    h.publishMutation.mutate(h.editingId);
  };

  const readOnlyDetail = h.detail?.editorialProtected || h.detail?.mergedIntoId != null;
  const editingBook = readOnlyDetail ? null : h.detail;
  const totalPages = Math.max(1, Math.ceil(h.total / h.pageSize));

  if (workspaceOpen) {
    return (
      <Suspense fallback={<p className="p-8">Открываем редактор…</p>}>
        <EditorialWorkspace bookId={bookId} onClose={() => {
          const next = new URLSearchParams(params);
          next.delete("editorial");
          setParams(next, { replace: true });
        }} />
      </Suspense>
    );
  }

  return (
    <DashboardLayout showTemplatesNav={false} showSearch={false} activeItem="Книги">
      <div className="min-h-screen p-6 md:p-8">
        <button
          onClick={() => navigate("/admin")}
          className="mb-4 flex cursor-pointer items-center gap-2 text-[var(--ink-1)] transition-colors hover:text-white"
        >
          <ArrowLeft size={18} />
          <span className="text-sm">Назад в админку</span>
        </button>

        {h.editingId !== null && !h.detailLoading && !editingBook && (
          <p role="alert" className="mb-4 text-sm text-[var(--ink-1)]">
            {readOnlyDetail ? 'Только чтение: для этой книги нужен новый редактор.' : 'Не удалось открыть книгу.'}{' '}
            <button type="button" className="underline" onClick={() => h.setEditingId(null)}>Закрыть</button>
          </p>
        )}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold text-[var(--ink-0)]">Каталог книг</h1>
            <p className="mt-1 text-sm text-[var(--ink-1)]">
              {h.total} книг · решение о публикации принимает редактор
            </p>
          </div>
          {h.editorialLocked !== undefined && (
            <div className="text-sm text-[var(--ink-0)]">
              <label className="flex cursor-pointer items-center gap-2 py-1 font-medium has-disabled:cursor-default">
                <input
                  type="checkbox"
                  className="size-4 accent-[var(--accent-main)]"
                  aria-describedby="editor-mode-hint"
                  checked={h.editorialEnabled}
                  disabled={h.editorialLocked || h.editorModeMutation.isPending || h.createMutation.isPending || h.unpublishMutation.isPending}
                  onChange={event => {
                    const enabled = event.target.checked;
                    if (!enabled && !window.confirm(
                      'Отключить новый редактор для всех администраторов? Книги с черновиками и редакциями будут доступны только для чтения. В прежнем редакторе проверка №7 недоступна.',
                    )) return;
                    h.editorModeMutation.mutate(enabled);
                  }}
                />
                Новый редактор книг
              </label>
              <p id="editor-mode-hint" aria-live="polite" className="pl-6 text-xs text-[var(--ink-1)]">
                {h.editorialLocked ? 'Режим задан на сервере' : h.editorModeMutation.isPending ? 'Сохраняем…' : 'Для всех администраторов'}
              </p>
            </div>
          )}
        </div>

        {/* Фильтры */}
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <div className="flex min-w-52 flex-1 items-center gap-2 rounded-lg border border-[var(--ink-3)] bg-[var(--bg-1)] px-3 py-2">
            <Search size={15} className="shrink-0 text-[var(--ink-2)]" />
            <input
              value={h.q}
              onChange={(e) => { h.setQ(e.target.value); h.setOffset(0); }}
              placeholder="Поиск по названию или автору…"
              className="w-full bg-transparent text-sm text-[var(--ink-0)] outline-none placeholder:text-[var(--ink-2)]"
            />
          </div>
          <select
            value={h.status}
            onChange={(e) => { h.setStatus(e.target.value as typeof h.status); h.setOffset(0); }}
            aria-label="Фильтр по статусу"
            className="rounded-lg border border-[var(--ink-3)] bg-[var(--bg-1)] px-3 py-2 text-sm text-[var(--ink-0)] outline-none"
          >
            <option value="all">Все статусы</option>
            <option value="published">Опубликованные</option>
            <option value="draft">Черновики</option>
          </select>
          <select
            value={h.origin}
            onChange={(e) => { h.setOrigin(e.target.value as typeof h.origin); h.setOffset(0); }}
            aria-label="Фильтр по происхождению"
            className="rounded-lg border border-[var(--ink-3)] bg-[var(--bg-1)] px-3 py-2 text-sm text-[var(--ink-0)] outline-none"
          >
            <option value="all">Все книги</option>
            <option value="catalog">Каталог</option>
            <option value="tier-list">Из тир-листов</option>
          </select>
          <select
            value={h.seriesRoleFilter}
            onChange={(e) => { h.setSeriesRoleFilter(e.target.value as typeof h.seriesRoleFilter); h.setOffset(0); }}
            aria-label="Фильтр по роли в цикле"
            className="rounded-lg border border-[var(--ink-3)] bg-[var(--bg-1)] px-3 py-2 text-sm text-[var(--ink-0)] outline-none"
          >
            <option value="all">Все роли</option>
            {SERIES_ROLE_FILTER_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <select
            value={h.reviewFilter}
            onChange={(e) => { h.setReviewFilter(e.target.value as typeof h.reviewFilter); h.setOffset(0); }}
            aria-label="Фильтр по готовности карточки"
            className="rounded-lg border border-[var(--ink-3)] bg-[var(--bg-1)] px-3 py-2 text-sm text-[var(--ink-0)] outline-none"
          >
            <option value="all">Все проверки</option>
            <option value="ready">Готово</option>
            <option value="attention_needed">Требует внимания</option>
            <option value="fix_required">Требует исправлений</option>
            <option value="unverified">Не проверено</option>
            <option value="none">Без ревью</option>
          </select>
          <select
            value={h.genre}
            onChange={(e) => { h.setGenre(e.target.value); h.setOffset(0); }}
            aria-label="Фильтр по жанру"
            className="max-w-44 rounded-lg border border-[var(--ink-3)] bg-[var(--bg-1)] px-3 py-2 text-sm text-[var(--ink-0)] outline-none"
          >
            <option value="">Все жанры</option>
            {h.genres.map((g) => (
              <option key={g} value={g}>{g}</option>
            ))}
          </select>
          <select
            value={h.sort}
            onChange={(e) => { h.setSort(e.target.value); h.setOffset(0); }}
            aria-label="Сортировка"
            className="rounded-lg border border-[var(--ink-3)] bg-[var(--bg-1)] px-3 py-2 text-sm text-[var(--ink-0)] outline-none"
          >
            <option value="updatedAt">По обновлению</option>
            <option value="rating">По рейтингу</option>
            <option value="views">По просмотрам</option>
            <option value="title">По названию</option>
          </select>
          <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-[var(--ink-3)] bg-[var(--bg-1)] px-3 py-2 text-sm text-[var(--ink-0)]">
            <input
              type="checkbox"
              checked={h.duplicatesOnly}
              onChange={(e) => { h.setDuplicatesOnly(e.target.checked); h.setOffset(0); }}
              className="accent-[var(--accent-main)]"
            />
            Дубли (merged)
          </label>
        </div>

        {/* Кнопка создания */}
        <div className="mb-4 flex justify-end">
          <button
            onClick={() => h.createMutation.mutate(undefined)}
            disabled={!h.canCreate || h.createMutation.isPending}
            className="flex items-center gap-1.5 rounded-lg bg-[var(--accent-main)] px-3 py-2 text-sm font-medium text-[var(--bg-0)] hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            <Plus size={14} />
            {h.createMutation.isPending ? "Создание…" : "Добавить книгу"}
          </button>
        </div>

        {/* Таблица */}
        <div className="overflow-x-auto rounded-xl border border-[var(--ink-3)] bg-[var(--bg-1)]">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--ink-3)] text-xs uppercase tracking-wide text-[var(--ink-2)]">
                <th className="whitespace-nowrap px-1.5 py-1.5 font-medium">Книга</th>
                <th className="whitespace-nowrap px-1.5 py-1.5 font-medium">Статус</th>
                <th className="whitespace-nowrap px-1.5 py-1.5 font-medium">Проверка</th>
                <th className="whitespace-nowrap px-1.5 py-1.5 font-medium">Рейт.</th>
                <th className="whitespace-nowrap px-1.5 py-1.5 font-medium">Комм.</th>
                <th className="whitespace-nowrap px-1.5 py-1.5 font-medium">Обновл.</th>
                <th className="whitespace-nowrap px-1.5 py-1.5 text-right font-medium">Просм.</th>
                <th className="whitespace-nowrap px-1.5 py-1.5 text-right font-medium">Действ.</th>
              </tr>
            </thead>
            <tbody>
              {h.loading ? (
                <tr><td colSpan={8} className="px-3 py-10 text-center text-[var(--ink-2)]">Загрузка…</td></tr>
              ) : h.catalogError ? (
                <tr><td colSpan={8} className="px-3 py-10 text-center text-sm text-[var(--ink-1)]">
                  <span role="alert">Не удалось загрузить каталог книг.</span>{' '}
                  <button type="button" onClick={() => void h.retryCatalog()} className="cursor-pointer text-[var(--accent-main)] underline">
                    Повторить
                  </button>
                </td></tr>
              ) : h.items.length === 0 ? (
                <tr><td colSpan={8} className="px-3 py-10 text-center text-[var(--ink-2)]">Ничего не найдено</td></tr>
              ) : (
                h.items.map((b) => {
                  const readOnly = !h.editorialEnabled && (b.editorialProtected || b.mergedIntoId != null);
                  const editDisabled = readOnly || h.editorModeMutation.isPending;
                  const open = () => editBook(b.mergedIntoId ?? b.id);
                  const destination = b.mergedIntoId ? `Открыть основную книгу №${b.mergedIntoId}` : null;
                  return (
                  <tr key={b.id} className="border-b border-[var(--ink-3)]/50 last:border-0 hover:bg-[var(--ink-3)]/30">
                    <td className="px-1.5 py-1.5">
                      <div className="flex items-center gap-3">
                        <div className="relative shrink-0">
                          <button
                            type="button"
                            disabled={editDisabled}
                            onClick={open}
                            title={destination ?? 'Редактировать книгу'}
                            aria-label={destination ? `${destination} по обложке` : `Редактировать обложку: ${b.title}`}
                            className="block shrink-0 cursor-pointer overflow-hidden rounded transition-opacity hover:opacity-75"
                          >
                            <img
                              src={b.coverImageUrl || undefined}
                              alt=""
                              className="h-14 w-10 rounded object-cover"
                              onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
                            />
                          </button>
                          {b.animatedCoverUrl && (
                            <span
                              title="Живая анимированная обложка"
                              className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-violet-600 text-[9px] text-white shadow-sm ring-1 ring-black"
                            >
                              ▶
                            </span>
                          )}
                        </div>
                        <div className="min-w-0">
                          <button
                            type="button"
                            disabled={editDisabled}
                            onClick={open}
                            title={destination ?? 'Редактировать книгу'}
                            aria-label={destination ? `${destination} по названию` : `Редактировать название: ${b.title}`}
                            className="block w-full cursor-pointer truncate text-left font-medium text-[var(--ink-0)] transition-colors hover:text-white"
                          >
                            {b.mergedIntoId ? <span className="mr-1 text-xs text-red-400">[дубль]</span> : null}
                            {b.title}
                          </button>
                          {flagged.has(b.id) && <span className="mr-1 inline-block rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-300 light:text-amber-900">Реестр Минюста</span>}
                          {readOnly && <p className="text-xs text-[var(--ink-1)]">Только чтение: редактор временно отключён</p>}
                          {b.draftTitle && <p className="truncate text-xs text-[var(--ink-1)]">Черновик: {b.draftTitle}</p>}
                          {b._count.placements > 0 && (
                            <span
                              title="Книга добавлена в тир-листы пользователей"
                              className="inline-block whitespace-nowrap rounded-full bg-sky-500/15 px-1.5 py-0.5 text-[11px] font-medium text-sky-300"
                            >
                              в тир-листах: {b._count.placements}
                            </span>
                          )}
                          {b._count.statuses > 0 && (
                            <span
                              title="Книга добавлена на полки пользователей"
                              className="inline-block whitespace-nowrap rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[11px] font-medium text-emerald-300"
                            >
                              на полках: {b._count.statuses}
                            </span>
                          )}
                          {b.animatedCoverUrl && (
                            <span
                              title="Живая анимированная обложка книги"
                              className="inline-block whitespace-nowrap rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[11px] font-medium text-amber-300"
                            >
                              живая обложка
                            </span>
                          )}
                          {b.status === "draft" && b.ownerUsername && (
                            <span className="inline-block whitespace-nowrap rounded-full bg-violet-500/15 px-1.5 py-0.5 text-[11px] font-medium text-violet-300">
                              {b.ownerUsername}
                            </span>
                          )}
                          {b.status === "draft" && b.tierListNames.length > 0 && (
                            <span
                              title={b.tierListNames.join(", ")}
                              className="inline-block max-w-[300px] truncate whitespace-nowrap text-[11px] text-[var(--ink-2)]"
                            >
                              в: {b.tierListNames.join(", ")}
                            </span>
                          )}
                          <p className="truncate text-xs text-[var(--ink-2)]">
                            {b.author ?? "—"}
                            {b.genre ? ` · ${b.genre}` : ""}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-1.5 py-1.5">
                      <span
                        className={`whitespace-nowrap rounded-full px-1.5 py-0.5 text-[11px] font-medium ${
                          b.status === "published"
                            ? "bg-emerald-500/15 text-emerald-300"
                            : "bg-amber-500/15 text-amber-300"
                        }`}
                      >
                        {b.status === "published" ? "Опубл." : "Черн."}
                      </span>
                    </td>
                    <td className="px-1.5 py-1.5">
                      <span
                        title={
                          b.contextReviewedAt
                            ? `Ревью: ${new Date(b.contextReviewedAt).toLocaleDateString("ru-RU", { day: "2-digit", month: "2-digit", year: "2-digit" })}`
                            : "Ревью фактов не проводилось"
                        }
                        className={`whitespace-nowrap rounded-full px-1.5 py-0.5 text-[11px] font-medium ${contextReviewBadgeClass(b.contextReviewConclusion)}`}
                      >
                        {contextReviewLabel(b.contextReviewConclusion)}
                      </span>
                    </td>
                    <td className="px-1.5 py-1.5 text-[var(--ink-0)]">{b.rating ?? "—"}</td>
                    <td className="px-1.5 py-1.5 text-[var(--ink-0)]">{b._count.comments}</td>
                    <td className="px-1.5 py-1.5 text-xs text-[var(--ink-2)]">
                      {new Date(b.updatedAt).toLocaleDateString("ru-RU", { day: "2-digit", month: "2-digit", year: "2-digit" })}
                    </td>
                    <td className="px-1.5 py-1.5 text-right font-medium text-[var(--accent-main)]">{b.views}</td>
                    <td className="px-1.5 py-1.5 text-right">
                      <div className="flex justify-end gap-1">
                        <button
                          disabled={editDisabled}
                          onClick={open}
                          title={destination ?? 'Редактировать'}
                          aria-label={destination ?? 'Редактировать'}
                          className="rounded-lg border border-[var(--ink-3)] px-1.5 py-1 text-[var(--ink-0)] hover:bg-[var(--ink-3)] cursor-pointer disabled:cursor-default disabled:opacity-50"
                        >
                          <Pencil size={12} />
                        </button>
                        {h.editorialEnabled && !b.mergedIntoId && b.status === 'published' && (
                          <button
                            type="button"
                            aria-label={`Снять с публикации: ${b.title}`}
                            title="Снять с публикации"
                            disabled={h.unpublishMutation.isPending || h.editorModeMutation.isPending}
                            onClick={() => {
                              if (window.confirm(`Снять «${b.title}» с публикации? Страница станет недоступна читателям.`)) {
                                h.unpublishMutation.mutate(b.id);
                              }
                            }}
                            className="cursor-pointer rounded-lg border border-[var(--ink-3)] px-1.5 py-1 text-[var(--ink-0)] hover:bg-[var(--ink-3)] disabled:opacity-50"
                          >
                            <EyeOff size={12} />
                          </button>
                        )}
                        <button
                          onClick={() => h.setCommentsBook({ id: b.id, title: b.title })}
                          className="flex items-center gap-1 rounded-lg border border-[var(--ink-3)] px-1.5 py-1 text-[var(--ink-0)] hover:bg-[var(--ink-3)] cursor-pointer"
                        >
                          <MessageSquare size={12} /> {b._count.comments}
                        </button>
                      </div>
                    </td>
                  </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Пагинация */}
        <div className="mt-4 flex items-center justify-between text-sm text-[var(--ink-1)]">
          <span>
            {h.total > 0 ? `${h.offset + 1}–${Math.min(h.offset + h.pageSize, h.total)} из ${h.total}` : "0 книг"}
          </span>
          <div className="flex gap-2">
            <button
              onClick={() => h.setOffset((o) => Math.max(0, o - h.pageSize))}
              disabled={h.offset === 0}
              className="rounded-lg border border-[var(--ink-3)] px-3 py-1.5 text-xs hover:bg-[var(--ink-3)] disabled:opacity-40 cursor-pointer"
            >
              ← Назад
            </button>
            <span className="px-2 py-1.5 text-xs">{h.offset / h.pageSize + 1} / {totalPages}</span>
            <button
              onClick={() => h.setOffset((o) => o + h.pageSize)}
              disabled={h.offset + h.pageSize >= h.total}
              className="rounded-lg border border-[var(--ink-3)] px-3 py-1.5 text-xs hover:bg-[var(--ink-3)] disabled:opacity-40 cursor-pointer"
            >
              Вперёд →
            </button>
          </div>
        </div>

        {/* Модалка редактирования */}
        {h.editingId !== null && editingBook && (
          <BookEditModal
            key={editingBook.id}
            book={editingBook}
            saving={h.saveMutation.isPending}
            publishing={h.publishMutation.isPending}
            unpublishing={h.unpublishMutation.isPending}
            enriching={h.enrichMutation.isPending}
            enrichResult={h.enrichMutation.data?.updated ?? null}
            onSave={(patch, characters) =>
              h.saveMutation.mutateAsync({
                id: editingBook.id,
                patch,
                characters,
              })
            }
            onPublish={handlePublish}
            onUnpublish={() => h.unpublishMutation.mutate(editingBook.id)}
            onEnrich={() => h.enrichMutation.mutate(editingBook.id)}
            onMerge={() => {
              setMergeQuery("");
              h.setMergeCanon({ id: editingBook.id, title: editingBook.title });
            }}
            onClose={() => h.setEditingId(null)}
          />
        )}

        {/* Модалка merge: канон выбран, ищем дубль */}
        {h.mergeCanon && (
          <MergeModal
            book={h.mergeCanon}
            searching={mergeCandidatesQuery.isFetching}
            candidates={mergeCandidatesQuery.data?.items ?? []}
            merging={h.mergeMutation.isPending}
            onSearch={setMergeQuery}
            onMerge={(dupId) => h.mergeMutation.mutate({ dupId, targetId: h.mergeCanon!.id })}
            onClose={() => h.setMergeCanon(null)}
          />
        )}

        {/* Модалка комментариев */}
        {h.commentsBook && (
          <CommentsModal
            book={h.commentsBook}
            comments={h.comments}
            loading={h.commentsLoading}
            onUpdate={(id, content) => h.updateCommentMutation.mutate({ id, content })}
            onDelete={(id) => h.deleteCommentMutation.mutate(id)}
            onClose={() => h.commentsBook && h.setCommentsBook(null)}
          />
        )}
      </div>
    </DashboardLayout>
  );
}
