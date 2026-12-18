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
} from "@/lib/adminBooksApi";

import type { SeriesRole } from "@/lib/seriesRoles";

export type StatusFilter = "all" | "published" | "draft";

export type OriginFilter = "all" | "tier-list" | "catalog";
export type SeriesRoleFilter = "all" | SeriesRole;

export function useAdminBooks() {
  const queryClient = useQueryClient();

  const [q, setQ] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [origin, setOrigin] = useState<OriginFilter>("all");
  const [seriesRoleFilter, setSeriesRoleFilter] = useState<SeriesRoleFilter>("all");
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
    queryKey: ["admin-books", q, status, origin, seriesRoleFilter, genre, duplicatesOnly, sort, offset],
    queryFn: () =>
      listAdminBooks({
        q: q || undefined,
        status: status === "all" ? undefined : status,
        origin: origin === "all" ? undefined : origin,
        seriesRole: seriesRoleFilter === "all" ? undefined : seriesRoleFilter,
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
          invalidateLists();
          throw err;
        }
      }
      return updated;
    },
    onSuccess: () => {
      invalidateLists();
      sileo.success({ title: "Изменения сохранены" });
    },
    onError: (err) => {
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
      sileo.error({
        title: "Не удалось опубликовать",
        description: err instanceof ApiRequestError ? err.message : undefined,
      });
    },
  });

  const unpublishMutation = useMutation({
    mutationFn: (id: number) => unpublishAdminBook(id),
    onSuccess: () => invalidateLists(),
  });

  const enrichMutation = useMutation({
    mutationFn: (id: number) => enrichAdminBook(id),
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
      setEditingId(book.id);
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
    items: listQuery.data?.items ?? [],
    total: listQuery.data?.total ?? 0,
    loading: listQuery.isLoading,
    q, setQ,
    status, setStatus,
    origin, setOrigin,
    seriesRoleFilter, setSeriesRoleFilter,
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
