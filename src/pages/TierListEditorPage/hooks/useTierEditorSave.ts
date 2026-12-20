import { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { createTierList, saveTierListAtomic, updateTierListTheme } from "@/lib/tierListApi";
import { pushDataLayerEvent } from "@/lib/gtm";
import { YM_GOALS } from "@/lib/ym-goals";
import { reachYmGoal } from "@/lib/ym";
import { apiTrackEvent } from "@/lib/analyticsApi";
import { getAtomicSavePayload, type AtomicSavePayload } from "@/utils/saveDiff";
import { stableStringify } from "@/utils/stableStringify";
import { yieldToBrowser } from "@/utils/yieldToBrowser";
import type { TierListData } from "@/types";
import type { Action } from "@/hooks/useTierList";
import type { SaveChoice, SaveConflict } from '@/lib/tierListApi';

export type SaveStatus = "idle" | "saving" | "saved" | "error";

export interface UseTierEditorSaveResult {
  conflict: SaveConflict | null;
  resolveConflict: (choice: SaveChoice | null) => void;
  autoSavePaused: boolean;
  saveStatus: SaveStatus;
  lastSaved: Date | null;
  handleSave: (titleOverride?: string) => Promise<boolean>;
  getSavePayload: () => AtomicSavePayload;
  hasChangesToSave: () => boolean;
}

interface UseTierEditorSaveParams {
  tierListId: string | undefined;
  listData: TierListData;
  dispatch: React.Dispatch<Action>;
  isLoading: boolean;
  isReadOnly: boolean;
  setHasUnsavedChanges: (value: boolean) => void;
  logger: {
    info: (message: string, context: { tierListId: string }) => void;
    error: (error: Error, context: { tierListId: string; action: string }) => void;
  };
  theme?: string;
  description?: string | null;
  /** Вызывается при создании нового тир-листа на сервере (передаёт реальный ID) */
  onTierListCreated?: (id: string) => void;
  /** Вызывается при первом успешном сохранении нового тир-листа (для модалки шеринга) */
  onFirstSaveSuccess?: (urlPath: string) => void;
  /** Вызывается после любого успешного сохранения на сервер */
  onSaveSuccess?: () => void;
  /** Монотонная ревизия пользовательских правок для сохранения во время in-flight запроса. */
  getChangeRevision?: () => number;
}

/**
 * Преобразует payload в стабильную строку для сравнения.
 * Использует stableStringify — все ключи объектов сортируются,
 * поэтому новое поле в AtomicTierAdd / AtomicTierUpdate / AtomicNewBook
 * автоматически попадёт в сравнение без ручного обновления этой функции.
 */
function serializeSnapshot(payload: AtomicSavePayload): string {
  return stableStringify(payload);
}

export function useTierEditorSave({
  tierListId,
  listData,
  dispatch,
  isLoading,
  isReadOnly,
  setHasUnsavedChanges,
  logger,
  theme = "default",
  description,
  onTierListCreated,
  onFirstSaveSuccess,
  onSaveSuccess,
  getChangeRevision,
}: UseTierEditorSaveParams): UseTierEditorSaveResult {
  const queryClient = useQueryClient();
  const [conflict, setConflict] = useState<SaveConflict | null>(null);
  const [autoSavePaused, setAutoSavePaused] = useState(false);
  const pending = useRef<((choice: SaveChoice | null) => void) | null>(null);
  const saving = useRef(false);
  const resolveConflict = (choice: SaveChoice | null) => {
    pending.current?.(choice);
    pending.current = null;
    setConflict(null);
  };
  useEffect(() => () => { pending.current?.(null); }, []);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const savedSnapshotRef = useRef<string | null>(null);
  const pendingSnapshotRefreshRef = useRef(false);
  // Keep the post-create success action pending when list creation succeeds but
  // the first atomic content save fails; retry may now use the numeric ID.
  const pendingFirstSaveSuccessPathRef = useRef<string | null>(null);
  const prevTierListIdRef = useRef<string | undefined>(undefined);

  const getSavePayload = useCallback((): AtomicSavePayload => {
    return getAtomicSavePayload(listData);
  }, [listData]);

  // Инициализируем snapshot при первой загрузке данных, смене тир-листа и после сохранения
  useEffect(() => {
    if (!isLoading && listData.id) {
      if (prevTierListIdRef.current !== listData.id) {
        prevTierListIdRef.current = listData.id;
        savedSnapshotRef.current = null;
        pendingSnapshotRefreshRef.current = false;
      }

      if (savedSnapshotRef.current === null || pendingSnapshotRefreshRef.current) {
        const payload = getAtomicSavePayload(listData);
        savedSnapshotRef.current = serializeSnapshot(payload);
        pendingSnapshotRefreshRef.current = false;
      }
    }
  }, [isLoading, listData]);

  const hasChangesToSave = useCallback((): boolean => {
    const currentPayload = getAtomicSavePayload(listData);
    const currentSerialized = serializeSnapshot(currentPayload);

    if (savedSnapshotRef.current === null) {
      return currentPayload.placements.length > 0;
    }

    return savedSnapshotRef.current !== currentSerialized;
  }, [listData]);

  const handleSave = useCallback(async (titleOverride?: string): Promise<boolean> => {
    const titleForSave = titleOverride ?? listData.title;
    if (!tierListId || isLoading || isReadOnly || saving.current) return false;
    const revisionAtSaveStart = getChangeRevision?.();
    saving.current = true;

    setSaveStatus("saving");
    // Даём браузеру отрисовать индикатор «сохранение...» до тяжёлой
    // синхронной работы (дифф/сериализация) — снижает INP.
    await yieldToBrowser();
    try {
      // Определяем, нужно ли создать тир-лист (форк или новый)
      const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      const isNumericId = /^\d+$/.test(listData.id);
      const isUuid = UUID_RE.test(listData.id);
      let effectiveId = isNumericId || isUuid ? listData.id : tierListId;

      // При создании нового tier list: backend создаёт дефолтные тиры (rank 0-4),
      // frontend хранит их с временными ID (tier-1...tier-5). Маппим temp → real,
      // чтобы getAtomicSavePayload не отправил дефолтные тиры как "added".
      let tierIdRemap: Record<string, string> | undefined;

      if (!isNumericId && !isUuid) {
        // Создаём новый тир-лист
        const created = await createTierList(
          titleForSave || "Новый тир-лист",
          description ?? undefined,
          theme ?? undefined,
        );
        effectiveId = String(created.id);
        onTierListCreated?.(effectiveId);
        pushDataLayerEvent("create_tier_list", {
          tier_list_id: effectiveId,
          tier_list_title: titleForSave || "Новый тир-лист",
        });

        // Отправка в Яндекс.Метрику: успешное создание нового тир-листа.
        // Цель в Метрике: тип «JavaScript-событие», идентификатор tierlist_create.
        if (!import.meta.env.DEV && !window.__PRERENDER__) {
          reachYmGoal(YM_GOALS.TIERLIST_CREATE);
        }

        // Обновляем URL на slug (человекочитаемый), если он есть
        const urlPath = created.slug
          ? `/tier-lists/${created.slug}`
          : `/tier-lists/${effectiveId}`;
        pendingFirstSaveSuccessPathRef.current = urlPath;
        window.history.replaceState(null, "", urlPath);

        // Обновляем ID в данных редактора
        dispatch({
          type: "SET_STATE",
          payload: { ...listData, id: effectiveId, tierIdToTempIdMap: {} },
        });

        // Маппинг временных ID тиров на реальные
        const createdTiers = created.tiers ?? [];
        if (createdTiers.length > 0) {
          tierIdRemap = {};
          const tierReplacements = listData.tierOrder
            .map((tempId, rank) => {
              const backendTier = createdTiers.find((t) => t.rank === rank);
              if (!backendTier) return null;
              const realId = String(backendTier.id);
              tierIdRemap![tempId] = realId;
              return { tempId, realId };
            })
            .filter((r): r is { tempId: string; realId: string } => r !== null);

          if (tierReplacements.length > 0) {
            dispatch({ type: "REPLACE_TIER_IDS", payload: tierReplacements });
          }
        }

        // Сохраняем тему, если она выбрана нестандартная
        if (theme && theme !== "default") {
          updateTierListTheme(effectiveId, theme).catch(() => {});
        }
      }

      const payload = getAtomicSavePayload(listData, tierIdRemap);
      const decisions: { key: string; choice: SaveChoice }[] = [];
      let result = await saveTierListAtomic(effectiveId, payload);
      while (result?.conflict) {
        const issue = result.conflict;
        if (decisions.some(d => d.key === issue.key)) throw new Error('Не удалось применить выбор книги');
        const choice = await new Promise<SaveChoice | null>(resolve => {
          pending.current = resolve;
          setConflict(issue);
        });
        if (!choice) {
          setSaveStatus('idle');
          setAutoSavePaused(true);
          setHasUnsavedChanges(true);
          return false;
        }
        decisions.push({ key: issue.key, choice });
        const uploads = new Map(result.uploads?.map(b => [b.tempId, b.coverImageUrl]));
        const newBooks = payload.newBooks.map(b => ({ ...b, coverImageUrl: uploads.get(b.tempId) ?? b.coverImageUrl }));
        result = await saveTierListAtomic(effectiveId, { ...payload, newBooks, decisions: [...decisions] });
      }
      setAutoSavePaused(false);

      // Не сбрасываем dirty-флаг, если пользователь успел внести правки
      // после начала запроса: сервер подтвердил только отправленный snapshot.
      const changedDuringSave = getChangeRevision
        ? getChangeRevision() !== revisionAtSaveStart
        : false;
      setHasUnsavedChanges(changedDuringSave);
      setSaveStatus("saved");
      setLastSaved(new Date());

      const firstSaveSuccessPath = pendingFirstSaveSuccessPathRef.current;
      if (firstSaveSuccessPath) {
        onFirstSaveSuccess?.(firstSaveSuccessPath);
        pendingFirstSaveSuccessPathRef.current = null;
      }

      // Заменяем временные ID на реальные (атомарно)
      if (result?.bookReplacements?.length) {
        dispatch({
          type: "REPLACE_BOOK_IDS",
          payload: result.bookReplacements,
        });
      }

      if (result?.tierReplacements?.length) {
        dispatch({
          type: "REPLACE_TIER_IDS",
          payload: result.tierReplacements,
        });
      }

      if (payload.deletedBookIds.length > 0) {
        dispatch({ type: "CLEAR_DELETED_BOOK_IDS" });
      }
      if (payload.tiers.deletedIds.length > 0) {
        dispatch({ type: "CLEAR_DELETED_TIER_IDS", payload: payload.tiers.deletedIds });
      }

      const missingIdsSet = new Set(
        (result?.missingBookIds ?? []).map((id) => String(id)),
      );
      if (result?.missingBookIds?.length) {
        dispatch({
          type: "PRUNE_MISSING_BOOKS",
          payload: result.missingBookIds,
        });
      }

      // Сохраняем snapshot для последующего сравнения;
      // если dispatch выше обновит ID/список книг, useEffect пересчитает снимок по новому listData
      savedSnapshotRef.current = serializeSnapshot(payload);
      pendingSnapshotRefreshRef.current = true;
      onSaveSuccess?.();

      // Обновляем кэш React Query — используем и effectiveId (UUID/числовой ID),
      // и tierListId из URL (может быть slug, под которым страница закэширована в useTierEditorQueries)
      await queryClient.invalidateQueries({
        queryKey: ["tierList", effectiveId],
      });
      if (tierListId && tierListId !== effectiveId) {
        await queryClient.invalidateQueries({
          queryKey: ["tierList", tierListId],
        });
      }
      await queryClient.invalidateQueries({ queryKey: ["userTierLists"] });

      const savedPlacements = payload.placements.filter(
        (p) => !missingIdsSet.has(String(p.bookId)),
      );
      // placementsCount — все книги (включая пул, tierId: null), rankedCount — только на полках
      const savedRankedCount = savedPlacements.filter(
        (p) => p.tierId !== null,
      ).length;

      logger.info("Сохранение успешно", { tierListId });
      apiTrackEvent("tierlist_save", {
        tierListId: effectiveId,
        title: titleForSave,
        placementsCount: result?.savedCounts?.total ?? savedPlacements.length,
        rankedCount: result?.savedCounts?.ranked ?? savedRankedCount,
      });

      // Через 3 секунды возвращаем статус в idle
      setTimeout(() => setSaveStatus(status => status === 'saved' ? 'idle' : status), 3000);

      return true;
    } catch (error) {
      setSaveStatus("error");
      logger.error(error instanceof Error ? error : new Error(String(error)), {
        tierListId,
        action: "manual-save",
      });
      return false;
    } finally {
      saving.current = false;
    }
  }, [tierListId, isLoading, isReadOnly, setHasUnsavedChanges, dispatch, queryClient, logger, theme, description, listData, onTierListCreated, onFirstSaveSuccess, onSaveSuccess, getChangeRevision]);

  return {
    conflict, resolveConflict, autoSavePaused,
    saveStatus,
    lastSaved,
    handleSave,
    getSavePayload,
    hasChangesToSave,
  };
}
