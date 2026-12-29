// src/pages/AdminBooksPage/hooks/useAdminBooks.ts
// Состояние админки каталога книг (Фаза 7): фильтры, таблица, топ по
// просмотрам, модалки редактирования/merge/комментариев. Данные — через
// TanStack Query, мутации — useMutation с инвалидацией.
import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { sileo } from "sileo";
import { ApiRequestError } from "@/lib/api-client";
import {
  listAdminBooks,
  setBookEditorMode,
  getAdminBook,
  updateAdminBook,
  replaceAdminBookCharacters,
  publishAdminBook,
  unpublishAdminBook,
  enrichAdminBook,
  mergeAdminBooks,
  listAdminComments,
  updateAdminComment,
  deleteAdminComment,
  createAdminBook,
  type BookCharacterInput,
  type BookUpdateInput,
  type ContextReviewConclusion,
} from "@/lib/adminBooksApi";

import type { SeriesRole } from "@/lib/seriesRoles";

export type StatusFilter = "all" | "published" | "draft";

export type OriginFilter = "all" | "tier-list" | "catalog";
export type SeriesRoleFilter = "all" | SeriesRole;
/** Фильтр по готовности карточки: заключение ревью или «без ревью» */
export type ReviewFilter = "all" | "none" | ContextReviewConclusion;

class CharacterSaveError extends Error {}

export function useAdminBooks(openWorkspace?: (bookId: number) => void, workspaceOpen = false) {
  const queryClient = useQueryClient();

  const [q, setQ] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [origin, setOrigin] = useState<OriginFilter>("all");
  const [seriesRoleFilter, setSeriesRoleFilter] = useState<SeriesRoleFilter>("all");
  const [reviewFilter, setReviewFilter] = useState<ReviewFilter>("all");
  const [genre, setGenre] = useState("");
  const [duplicatesOnly, setDuplicatesOnly] = useState(false);
  const [sort, setSort] = useState("updatedAt");
  const [offset, setOffset] = useState(0);
  const pageSize = 50;

  const [editingId, setEditingId] = useState<number | null>(null);
  // Канон (книга, на которой нажали «Склеить»): она остаётся и поглощает дубль
  const [mergeCanon, setMergeCanon] = useState<{ id: number; title: string } | null>(null);
  const [commentsBook, setCommentsBook] = useState<{ id: number; title: string } | null>(null);

  const listQuery = useQuery({
    enabled: !workspaceOpen,
    staleTime: 0,
    refetchOnWindowFocus: true,
    queryKey: ["admin-books", q, status, origin, seriesRoleFilter, reviewFilter, genre, duplicatesOnly, sort, offset],
    queryFn: () =>
      listAdminBooks({
        q: q || undefined,
        status: status === "all" ? undefined : status,
        origin: origin === "all" ? undefined : origin,
        seriesRole: seriesRoleFilter === "all" ? undefined : seriesRoleFilter,
        review: reviewFilter === "all" ? undefined : reviewFilter,
        genre: genre || undefined,
        duplicatesOnly,
        sort,
        offset,
        // При поиске поднимаем лимит: при 50 строках и сортировке по
        // updatedAt нужная книга может «тонуть» в выдаче за пределами страницы
        limit: q ? 200 : pageSize,
      }),
    placeholderData: (prev) => prev,
  });
  const editorialEnabled = listQuery.data?.editorialEnabled === true;
  const editorModeMutation = useMutation({
    mutationFn: (enabled: boolean) => setBookEditorMode(enabled),
    networkMode: 'always',
    retry: false,
    onSuccess: async (mode) => {
      // Отменяем старые ответы и обновляем режим сразу для всех страниц и фильтров.
      const catalog = { queryKey: ['admin-books'] };
      await queryClient.cancelQueries(catalog);
      queryClient.setQueriesData<Awaited<ReturnType<typeof listAdminBooks>>>(
        catalog, data => data && { ...data, ...mode },
      );
    },
    onError: (error) => {
      sileo.error({
        title: 'Не удалось переключить редактор',
        description: error instanceof ApiRequestError ? error.message : undefined,
      });
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['admin-books'] }),
  });

  function refreshOnConflict(error: unknown) {
    if (error instanceof ApiRequestError && error.status === 409) {
      void queryClient.invalidateQueries({ queryKey: ['admin-books'] });
    }
  }

  const detailQuery = useQuery({
    queryKey: ["admin-book", editingId],
    queryFn: () => (editingId !== null ? getAdminBook(editingId) : Promise.resolve(null)),
    enabled: editingId !== null,
  });

  const invalidateLists = () => {
    queryClient.invalidateQueries({ queryKey: ["admin-books"] });
    queryClient.invalidateQueries({ queryKey: ["admin-book"] });
    queryClient.invalidateQueries({ queryKey: ["book"] });
    queryClient.invalidateQueries({ queryKey: ["trending-books"] });
  };

  const saveMutation = useMutation({
    mutationFn: async ({
      id,
      patch,
      characters,
    }: {
      id: number;
      patch: BookUpdateInput;
      characters?: BookCharacterInput[];
    }) => {
      const updated = await updateAdminBook(id, patch);
      if (characters !== undefined) {
        try {
          await replaceAdminBookCharacters(id, characters);
        } catch (err) {
          const message = err instanceof ApiRequestError && err.status === 409
            ? 'Поля книги сохранены, изменения персонажей не применены'
            : 'Поля книги сохранены. Не удалось подтвердить сохранение персонажей';
          throw new CharacterSaveError(message, { cause: err });
        }
      }
      return updated;
    },
    onSuccess: () => {
      invalidateLists();
      sileo.success({ title: "Изменения сохранены" });
    },
    onError: (err) => {
      if (err instanceof CharacterSaveError) {
        invalidateLists();
        sileo.error({
          title: err.message,
          description: err.cause instanceof ApiRequestError ? err.cause.message : undefined,
        });
        return;
      }
      refreshOnConflict(err);
      sileo.error({
        title: "Не удалось сохранить",
        description: err instanceof ApiRequestError ? err.message : undefined,
      });
    },
  });

  const publishMutation = useMutation({
    mutationFn: (id: number) => publishAdminBook(id),
    onSuccess: (result) => {
      invalidateLists();
      // Инвалидируем кэш тир-листов, затронутых merge при публикации
      for (const tierListId of result.affectedTierListIds) {
        queryClient.invalidateQueries({ queryKey: ["tierList", tierListId] });
      }
      setEditingId(null);
      sileo.success({ title: "Книга опубликована" });
    },
    onError: (err) => {
      refreshOnConflict(err);
      sileo.error({
        title: "Не удалось опубликовать",
        description: err instanceof ApiRequestError ? err.message : undefined,
      });
    },
  });

  const unpublishMutation = useMutation({
    mutationFn: (id: number) => unpublishAdminBook(id),
    onSuccess: () => invalidateLists(),
    onError: (err) => {
      refreshOnConflict(err);
      sileo.error({
        title: 'Не удалось снять книгу с публикации',
        description: err instanceof ApiRequestError ? err.message : undefined,
      });
    },
  });

  const enrichMutation = useMutation({
    mutationFn: (id: number) => enrichAdminBook(id),
    onError: refreshOnConflict,
    onSuccess: () => {
      invalidateLists();
      queryClient.invalidateQueries({ queryKey: ["admin-book", editingId] });
    },
  });

  const mergeMutation = useMutation({
    mutationFn: ({ dupId, targetId }: { dupId: number; targetId: number }) =>
      mergeAdminBooks(dupId, targetId),
    onSuccess: () => {
      invalidateLists();
      setMergeCanon(null);
    },
    onError: (err) => {
      refreshOnConflict(err);
      sileo.error({
        title: "Не удалось склеить",
        description: err instanceof ApiRequestError ? err.message : undefined,
      });
    },
  });

  const createMutation = useMutation({
    mutationFn: (data?: { title?: string; coverImageUrl?: string }) =>
      createAdminBook(data),
    onSuccess: (book) => {
      invalidateLists();
      if ((book.editorialEnabled ?? editorialEnabled) && openWorkspace) openWorkspace(book.id);
      else setEditingId(book.id);
      sileo.success({ title: "Книга создана" });
    },
    onError: (err) => {
      sileo.error({
        title: "Не удалось создать книгу",
        description: err instanceof ApiRequestError ? err.message : undefined,
      });
    },
  });

  const commentsQuery = useQuery({
    queryKey: ["admin-book-comments", commentsBook?.id],
    queryFn: () =>
      commentsBook
        ? listAdminComments({ bookId: commentsBook.id, limit: 100 })
        : Promise.resolve({ items: [], total: 0 }),
    enabled: commentsBook !== null,
  });

  const updateCommentMutation = useMutation({
    mutationFn: ({ id, content }: { id: number; content: string }) =>
      updateAdminComment(id, content),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-book-comments"] }),
  });

  const deleteCommentMutation = useMutation({
    mutationFn: (id: number) => deleteAdminComment(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-book-comments"] }),
  });

  const genres = useMemo(() => {
    const set = new Set<string>();
    for (const item of listQuery.data?.items ?? []) {
      if (item.genre) set.add(item.genre);
    }
    return Array.from(set).sort();
  }, [listQuery.data]);

  return {
    // список
    editorialEnabled,
    editorialLocked: listQuery.isError ? undefined : listQuery.data?.editorialLocked,
    editorModeMutation,
    canCreate: listQuery.isSuccess && !editorModeMutation.isPending,
    editorModeReady: listQuery.isSuccess && !listQuery.isFetching && !editorModeMutation.isPending,
    items: listQuery.data?.items ?? [],
    total: listQuery.data?.total ?? 0,
    loading: listQuery.isLoading,
    catalogError: listQuery.isError,
    retryCatalog: listQuery.refetch,
    q, setQ,
    status, setStatus,
    origin, setOrigin,
    seriesRoleFilter, setSeriesRoleFilter,
    reviewFilter, setReviewFilter,
    genre, setGenre,
    duplicatesOnly, setDuplicatesOnly,
    sort, setSort,
    offset, setOffset,
    pageSize,
    genres,
    // редактирование
    editingId, setEditingId,
    detail: detailQuery.data ?? null,
    detailLoading: detailQuery.isLoading,
    saveMutation,
    publishMutation,
    unpublishMutation,
    enrichMutation,
    // создание
    createMutation,
    // merge: mergeCanon — книга-канон, поглощающая дубль
    mergeCanon, setMergeCanon,
    mergeMutation,
    // комментарии
    commentsBook, setCommentsBook,
    comments: commentsQuery.data?.items ?? [],
    commentsLoading: commentsQuery.isLoading,
    updateCommentMutation,
    deleteCommentMutation,
  };
}
