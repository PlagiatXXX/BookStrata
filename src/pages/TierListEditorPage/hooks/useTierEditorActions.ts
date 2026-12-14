/* eslint-disable @typescript-eslint/no-explicit-any */
import { useCallback, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { sileo } from 'sileo';
import type { NavigateFunction } from 'react-router-dom';
import type { Action } from '@/hooks/useTierList';
import type { Book } from '@/types';
import {
  deleteTierList,
  removeBookFromTierList,
  toggleTierListPublic,
  updateBookInTierList,
} from '@/lib/tierListApi';
import { apiTrackEvent } from '@/lib/analyticsApi';
import { createLogger } from '@/lib/logger';

// Логгер для хука действий редактора
const logger = createLogger('TierEditorActions', { color: 'purple' });

function isPersistedBookId(bookId: string): boolean {
  return /^\d+$/.test(bookId);
}

interface UseTierEditorActionsParams {
  tierListId: string | undefined;
  dispatch: React.Dispatch<Action>;
  updateBook: (bookId: string, updates: Partial<Book>) => void;
  deletedTierIds: number[];
  setHasUnsavedChanges: (value: boolean) => void;
  setDeletedTierIds: React.Dispatch<React.SetStateAction<number[]>>;
  navigate: NavigateFunction;
  /** В демо-режиме открывает модалку регистрации вместо навигации на /auth */
  onRequireAuth?: () => void;
  /** Вызывается при изменениях, не входящих в AtomicSavePayload (например, локальное редактирование книги) */
  onNonLayoutChange?: () => void;
}

interface AddedBookPayload {
  catalogId?: number;
  source?: import('@/types').Book['source'];
  externalId?: string;
  year?: number;
  id: number | string;
  title: string;
  author: string | null;
  coverImageUrl: string;
}

export function useTierEditorActions({
  tierListId,
  dispatch,
  updateBook,
  setHasUnsavedChanges,
  setDeletedTierIds,
  navigate,
  onRequireAuth,
  onNonLayoutChange,
}: UseTierEditorActionsParams) {
  const queryClient = useQueryClient();
  const [isTogglingPublic, setIsTogglingPublic] = useState(false);
  const [isUpdatingBook, setIsUpdatingBook] = useState(false);

  const togglePublic = useCallback(
    async (isPublic: boolean) => {
      if (!tierListId) return;

      // В демо-режиме открываем модалку регистрации (как при сохранении)
      if (tierListId === "new") {
        if (onRequireAuth) {
          onRequireAuth();
        }
        return;
      }

      // Optimistic update
      const queryKey = ['tierList', tierListId];
      const previousData = queryClient.getQueryData(queryKey);
      
      // Обновляем локальный кэш сразу (оптимистично)
      queryClient.setQueryData(queryKey, (old: any) => {
        if (!old) return old;
        return { ...old, isPublic };
      });
      setIsTogglingPublic(true);
      try {
        await toggleTierListPublic(tierListId, isPublic);
        // Инвалидируем кэш для синхронизации (Stats важны, так как там счетчик публичных)
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['userTierLists'] }),
          queryClient.invalidateQueries({ queryKey: ['user', 'stats'] }),
          queryClient.invalidateQueries({ queryKey: ['publicTierListsSorted'] }),
          queryClient.invalidateQueries({ queryKey: ['publicTierLists'] }),
        ]);
        apiTrackEvent(isPublic ? 'tierlist_publish' : 'tierlist_unpublish', { tierListId });
        sileo.success({
          title: isPublic ? 'Тир-лист опубликован' : 'Тир-лист скрыт',
          duration: 3000,
        });
      } catch (error) {
        // Откат при ошибке
        if (previousData) {
          queryClient.setQueryData(queryKey, previousData);
        }
        logger.error(error instanceof Error ? error : new Error(String(error)), {
          action: 'toggleTierListPublic',
          tierListId,
        });
        sileo.error({
          title: 'Не удалось изменить видимость',
          description: 'Попробуйте снова позже',
          duration: 3000
        });
      } finally {
        setIsTogglingPublic(false);
      }
    },
    [tierListId, queryClient, onRequireAuth]
  );

  const handleSaveBook = useCallback(
    (bookId: string, data: { title?: string; author?: string; description?: string; thoughts?: string; coverImageUrl?: string; genre?: string; tags?: string[] }) => {
      updateBook(bookId, data);
      onNonLayoutChange?.();
      setHasUnsavedChanges(true);

      if (!tierListId || !isPersistedBookId(bookId)) {
        sileo.success({ title: 'Сохранено', duration: 1500 });
        return;
      }

      void (async () => {
        setIsUpdatingBook(true);
        try {
          await updateBookInTierList(tierListId, bookId, data);
          sileo.success({ title: 'Сохранено', duration: 1500 });
        } catch (error) {
          const message = error instanceof Error ? error.message : '';
          // Книга не принадлежит тир-листу на сервере — синхронизируем UI с сервером
          if (message.includes('не принадлежит') || message.includes('not belong')) {
            logger.warn(message, { action: 'updateBook', tierListId, bookId });
            sileo.warning({
              title: 'Книга не найдена в тир-листе',
              description: 'Обновляем данные...',
              duration: 3000,
            });
            await queryClient.invalidateQueries({ queryKey: ['tierList', tierListId] });
          } else {
            logger.error(error instanceof Error ? error : new Error(String(error)), {
              action: 'updateBook',
              tierListId,
              bookId,
            });
            sileo.error({
              title: 'Не удалось сохранить',
              description: 'Попробуйте снова позже',
              duration: 3000,
            });
          }
        } finally {
          setIsUpdatingBook(false);
        }
      })();
    },
    [setHasUnsavedChanges, onNonLayoutChange, tierListId, updateBook, queryClient]
  );

  const handleDeleteBook = useCallback(
    (
      bookId: string,
      options?: {
        showSuccessToast?: boolean;
        onError?: () => void;
      },
    ) => {
      const shouldShowSuccessToast = options?.showSuccessToast ?? true;
      if (!isPersistedBookId(bookId)) {
        if (shouldShowSuccessToast) {
          sileo.success({
            title: 'Книга удалена',
            duration: 2500,
          });
        }
        return;
      }

      if (!tierListId) return;

      void (async () => {
        try {
          await removeBookFromTierList(tierListId, bookId);
          if (shouldShowSuccessToast) {
            sileo.success({
              title: 'Книга удалена',
              duration: 2500,
            });
          }
        } catch (error) {
          options?.onError?.();
          logger.error(error instanceof Error ? error : new Error(String(error)), {
            action: 'removeBookFromTierList',
            tierListId,
            bookId,
          });
          sileo.error({ 
            title: 'Не удалось удалить книгу', 
            description: 'Попробуйте снова позже',
            duration: 3000 
          });
        }
      })();
    },
    [tierListId]
  );

  const handleBookAdded = useCallback((books: AddedBookPayload[] | null) => {
    if (!books || books.length === 0) return;

    dispatch({
      type: 'ADD_BOOKS',
      payload: {
        newBooks: books.map((book) => ({
          ...book,
          id: String(book.id),
          title: book.title,
          author: book.author || 'Неизвестен',
          coverImageUrl: book.coverImageUrl,
        })),
      },
    });
    setHasUnsavedChanges(true);
  }, [dispatch, setHasUnsavedChanges]);

  const deleteRatingFromServer = useCallback(async () => {
    if (!tierListId) return;

    try {
      await deleteTierList(tierListId);
      setDeletedTierIds([]);
      await Promise.all([queryClient.invalidateQueries({ queryKey: ["userTierLists"] }), queryClient.invalidateQueries({ queryKey: ["user", "stats"] })]);
      navigate('/');
    } catch (error) {
      logger.error(error instanceof Error ? error : new Error(String(error)), {
        action: 'deleteTierList',
        tierListId,
      });
      sileo.error({ 
        title: 'Не удалось удалить тир-лист', 
        description: 'Попробуйте снова позже',
        duration: 3000 
      });
    }
  }, [navigate, queryClient, setDeletedTierIds, tierListId]);

  return {
    togglePublic,
    isTogglingPublic,
    isUpdatingBook,
    handleSaveBook,
    handleDeleteBook,
    handleBookAdded,
    deleteRatingFromServer,
  };
}
