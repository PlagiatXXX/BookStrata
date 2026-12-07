import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuthContext";
import { useBookshelf } from "@/hooks/useBookshelf";
import {
  apiClearReadingSessions,
  apiCreateReadingSession,
  apiDeleteReadingSession,
  apiSetShelfStatus,
  apiUpdatePlannedStartDate,
  apiUpdateReadingSession,
} from "@/lib/shelfApi";
import type { ShelfReadingSessionUpdate } from "@/lib/shelfApi";

export function useShelfReading() {
  const { isAuthenticated } = useAuth();
  const {
    updateGuestReadingSession,
    createGuestReadingSession,
    deleteGuestReadingSession,
    clearGuestReadingSessions,
    setGuestShelfReason,
    updateGuestPlannedStartDate,
  } = useBookshelf();
  const queryClient = useQueryClient();
  const invalidateShelfBooks = () => {
    queryClient.invalidateQueries({ queryKey: ["shelf", "books"] });
  };
  const mutation = useMutation({
    mutationFn: ({
      bookId,
      sessionId,
      updates,
    }: {
      bookId: string;
      sessionId: number;
      updates: ShelfReadingSessionUpdate;
    }) => apiUpdateReadingSession(bookId, sessionId, updates),
    onSuccess: invalidateShelfBooks,
  });
  const createMutation = useMutation({
    mutationFn: ({
      bookId,
      updates,
    }: {
      bookId: string;
      updates: ShelfReadingSessionUpdate;
    }) => apiCreateReadingSession(bookId, updates),
    onSuccess: invalidateShelfBooks,
  });
  const deleteMutation = useMutation({
    mutationFn: ({
      bookId,
      sessionId,
    }: {
      bookId: string;
      sessionId: number;
    }) => apiDeleteReadingSession(bookId, sessionId),
    onSuccess: invalidateShelfBooks,
  });
  const clearMutation = useMutation({
    mutationFn: (bookId: string) => apiClearReadingSessions(bookId),
    onSuccess: invalidateShelfBooks,
  });
  const plannedDateMutation = useMutation({
    mutationFn: ({
      bookId,
      plannedStartAt,
    }: {
      bookId: string;
      plannedStartAt: string | null;
    }) => apiUpdatePlannedStartDate(bookId, plannedStartAt),
    onSuccess: invalidateShelfBooks,
  });

  const updateSession = async (
    bookId: string,
    sessionId: string | number,
    updates: ShelfReadingSessionUpdate,
  ) => {
    if (isAuthenticated) {
      if (typeof sessionId !== "number") {
        throw new Error("Сессия чтения ещё не синхронизирована");
      }
      await mutation.mutateAsync({ bookId, sessionId, updates });
      return;
    }

    updateGuestReadingSession(bookId, sessionId, updates);
  };

  const createSession = async (
    bookId: string,
    updates: ShelfReadingSessionUpdate,
  ) => {
    if (isAuthenticated) {
      await createMutation.mutateAsync({ bookId, updates });
      return;
    }
    createGuestReadingSession(bookId, updates);
  };

  const deleteSession = async (
    bookId: string,
    sessionId: string | number,
  ) => {
    if (isAuthenticated) {
      if (typeof sessionId !== "number") {
        throw new Error("Сессия чтения ещё не синхронизирована");
      }
      await deleteMutation.mutateAsync({ bookId, sessionId });
      return;
    }
    deleteGuestReadingSession?.(bookId, sessionId);
  };

  const clearSessions = async (bookId: string) => {
    if (isAuthenticated) {
      await clearMutation.mutateAsync(bookId);
      return;
    }
    clearGuestReadingSessions?.(bookId);
  };

  /** Причина книги в «Анхоле» (статус не меняется — тот же anhol с новым текстом) */
  const updateReason = async (bookId: string, reason: string) => {
    if (isAuthenticated) {
      await apiSetShelfStatus(bookId, "anhol", undefined, reason);
      invalidateShelfBooks();
      return;
    }
    setGuestShelfReason?.(bookId, reason.trim() ? reason : null);
  };

  const updatePlannedStartDate = async (
    bookId: string,
    plannedStartAt: string | null,
  ) => {
    if (isAuthenticated) {
      await plannedDateMutation.mutateAsync({ bookId, plannedStartAt });
      return;
    }
    updateGuestPlannedStartDate(bookId, plannedStartAt);
  };

  return {
    updateSession,
    createSession,
    deleteSession,
    clearSessions,
    updateReason,
    updatePlannedStartDate,
    isSaving:
      mutation.isPending ||
      createMutation.isPending ||
      deleteMutation.isPending ||
      clearMutation.isPending ||
      plannedDateMutation.isPending,
  };
}
