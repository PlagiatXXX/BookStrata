import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiRequestError } from "@/lib/api-client";
import {
  getEditorialDraft, saveEditorialDraft, publishEditorialBook, type PublicationConfirmation, type EditorialChanges, type EditorialPayload,
} from "@/lib/adminBooksApi";

export function useEditorialDraft(adminId: number, bookId: number) {
  const client = useQueryClient();
  const queryKey = ["editorial-draft", adminId, bookId] as const;
  const scope = `${adminId}:${bookId}`;
  const [form, setForm] = useState<{ scope: string; changes: EditorialChanges } | null>(null);
  const changes = form?.scope === scope ? form.changes : null;
  const saving = useRef(false);
  const revision = useRef(0);

  const query = useQuery({
    queryKey, queryFn: () => getEditorialDraft(bookId),
    gcTime: 0, retry: false, networkMode: "always", refetchOnWindowFocus: false, refetchOnReconnect: false,
  });
  const server = query.data;
  const publication = useMutation({
    mutationKey: [...queryKey, 'publish'], networkMode: 'always', retry: false, gcTime: 0,
    mutationFn: (input: Parameters<typeof publishEditorialBook>[1]) => publishEditorialBook(bookId, input),
    onMutate: () => client.cancelQueries({ queryKey }),
    onSuccess: (result, input) => {
      if (result.status !== 'published') return;
      setForm(current => {
        if (!current || current.scope !== scope) return current;
        if (current.changes.payload === input.payload) return null;
        return result.bookId === bookId ? { scope, changes: { ...current.changes, expectedVersion: result.version } } : current;
      });
      if (result.bookId === bookId) client.setQueryData(queryKey, { ...server, version: result.version, payload: input.payload,
        source: 'publication', basePublicationVersion: result.version });
      for (const key of ['admin-books', 'admin-book', 'book', 'trending-books', 'author', 'series', 'bookshelf']) {
        void client.invalidateQueries({ queryKey: [key] });
      }
      for (const id of result.affectedTierListIds) void client.invalidateQueries({ queryKey: ['tierList', id] });
      for (const id of new Set([bookId, result.bookId])) {
        void client.invalidateQueries({ queryKey: ['editorial-draft', adminId, id], refetchType: 'none' });
      }
    },
  });
  const mutation = useMutation({
    mutationKey: queryKey, mutationFn: (input: EditorialChanges) => saveEditorialDraft(bookId, input),
    // Офлайн команда должна завершиться ошибкой, без отложенного PUT после выхода.
    networkMode: "always", retry: false, gcTime: 0,
    onMutate: () => client.cancelQueries({ queryKey }),
    onSuccess: (saved, input) => {
      client.setQueryData(queryKey, saved);
      void client.invalidateQueries({ queryKey: ['admin-books'] });
      setForm(current => {
        if (current?.scope !== scope) return current;
        // Ввод после нажатия «Сохранить» относится уже к следующей версии.
        return current.changes === input ? null : {
          scope, changes: { ...current.changes, expectedVersion: saved.version },
        };
      });
    },
  });

  function edit(payload: EditorialPayload, expectedVersion = changes?.expectedVersion ?? server?.version) {
    revision.current++;
    publication.reset();
    if (expectedVersion !== undefined) setForm({ scope, changes: { payload, expectedVersion } });
  }

  async function save() {
    if (saving.current || !changes) return false;
    publication.reset();
    saving.current = true;
    try {
      await mutation.mutateAsync(changes);
      return true;
    } catch {
      return false;
    } finally {
      saving.current = false;
    }
  }

  async function publish(confirmation?: PublicationConfirmation, revised?: EditorialPayload) {
    if (saving.current || !server || publication.data?.status === 'published') return false;
    saving.current = true;
    try {
      const expectedVersion = changes?.expectedVersion ?? server.version;
      // Решение в финальном экране меняет снимок. Не использовать токен от предыдущей формы.
      if (revised) edit(revised, expectedVersion);
      const sent = revision.current;
      const result = await publication.mutateAsync({ expectedVersion, payload: revised ?? changes?.payload ?? server.payload,
        ...(confirmation && !revised ? { confirmation } : { preview: true }) });
      return result.status === 'published' && sent === revision.current;
    } catch {
      return false;
    } finally {
      saving.current = false;
    }
  }

  return {
    server, changes, payload: changes?.payload ?? server?.payload, dirty: !!changes,
    edit, save, saving: mutation.isPending, saveError: mutation.error,
    publish, publication,
    conflict: [mutation.error, publication.error].some(error => error instanceof ApiRequestError && error.status === 409),
    loadError: query.error, reload: query.refetch, reloading: query.isFetching,
    discard() { setForm(null); mutation.reset(); publication.reset(); },
    keepLocal() {
      if (server && changes) edit(changes.payload, server.version);
      mutation.reset();
      publication.reset();
    },
  };
}
