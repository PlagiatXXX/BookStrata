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
import { trackShelfEvent } from "@/lib/shelfAnalytics";

export function useShelfReading() {
  const { isAuthenticated } = useAuth();
  const {
    guestReadingSessions,
    guestShelfReasons,
    guestPlannedStartDates,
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
      trackShelfEvent("shelf_reading_session_updated", {
        bookId,
        source: "shelf_page",
      });
      return;
    }

    const session = guestReadingSessions?.[bookId]?.find(
      (item) => item.id === sessionId || item.clientId === sessionId,
    );
    if (!session || !updateGuestReadingSession) return;
    const fields = Object.keys(updates) as (keyof ShelfReadingSessionUpdate)[];
    if (!fields.some((field) => updates[field] !== session[field])) return;
    updateGuestReadingSession(bookId, sessionId, updates);
    trackShelfEvent("shelf_reading_session_updated", {
      bookId,
      source: "shelf_page",
    });
  };

  const createSession = async (
    bookId: string,
    updates: ShelfReadingSessionUpdate,
  ) => {
    if (isAuthenticated) {
      await createMutation.mutateAsync({ bookId, updates });
      trackShelfEvent("shelf_reading_session_created", {
        bookId,
        source: "shelf_page",
      });
      return;
    }
    if (!createGuestReadingSession) return;
    createGuestReadingSession(bookId, updates);
    trackShelfEvent("shelf_reading_session_created", {
      bookId,
      source: "shelf_page",
    });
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
      trackShelfEvent("shelf_reading_session_deleted", {
        bookId,
        source: "shelf_page",
      });
      return;
    }
    if (!deleteGuestReadingSession || !guestReadingSessions?.[bookId]?.some(
      (item) => item.id === sessionId || item.clientId === sessionId,
    )) return;
    deleteGuestReadingSession(bookId, sessionId);
    trackShelfEvent("shelf_reading_session_deleted", {
      bookId,
      source: "shelf_page",
    });
  };

  const clearSessions = async (bookId: string) => {
    if (isAuthenticated) {
      await clearMutation.mutateAsync(bookId);
      trackShelfEvent("shelf_reading_history_cleared", {
        bookId,
        source: "shelf_page",
      });
      return;
    }
    if (!clearGuestReadingSessions || !guestReadingSessions?.[bookId]?.length) return;
    clearGuestReadingSessions(bookId);
    trackShelfEvent("shelf_reading_history_cleared", {
      bookId,
      source: "shelf_page",
    });
  };

  /** Причина книги в «Анхоле» (статус не меняется — тот же anhol с новым текстом) */
  const updateReason = async (bookId: string, reason: string) => {
    if (isAuthenticated) {
      await apiSetShelfStatus(bookId, "anhol", undefined, reason);
      invalidateShelfBooks();
      trackShelfEvent("shelf_anhol_reason_updated", {
        bookId,
        source: "shelf_page",
      });
      return;
    }
    const trimmed = reason.trim() || null;
    if (!setGuestShelfReason || (guestShelfReasons?.[bookId] ?? null) === trimmed) return;
    setGuestShelfReason(bookId, trimmed);
    trackShelfEvent("shelf_anhol_reason_updated", {
      bookId,
      source: "shelf_page",
    });
  };

  const updatePlannedStartDate = async (
    bookId: string,
    plannedStartAt: string | null,
  ) => {
    if (isAuthenticated) {
      await plannedDateMutation.mutateAsync({ bookId, plannedStartAt });
      trackShelfEvent("shelf_planned_start_updated", {
        bookId,
        source: "shelf_page",
      });
      return;
    }
    if (!updateGuestPlannedStartDate) return;
    updateGuestPlannedStartDate(bookId, plannedStartAt);
    if ((guestPlannedStartDates?.[bookId] ?? null) === plannedStartAt) return;
    trackShelfEvent("shelf_planned_start_updated", {
      bookId,
      source: "shelf_page",
    });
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
