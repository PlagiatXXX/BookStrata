import { useEffect, useRef } from 'react';
import { useBlocker } from 'react-router-dom';
import { ApiRequestError } from '@/lib/api-client';
import type { SaveStatus } from './useTierEditorSave';

export interface UseTierEditorBlockerResult {
  blocker: ReturnType<typeof useBlocker>;
  handleMyRatingsClick: () => void;
  handleSaveBeforeLeave: () => Promise<void>;
  handleConfirmLeave: () => void;
  handleCancelLeave: () => void;
}

interface UseTierEditorBlockerParams {
  isReadOnly: boolean;
  ignoreUnsavedBlocker: boolean;
  hasUnsavedChanges: boolean;
  saveStatus: SaveStatus;
  isUpdatingBook: boolean;
  setShowUnsavedModal: (value: boolean) => void;
  setIgnoreUnsavedBlocker: (value: boolean) => void;
  setDeletedTierIds: React.Dispatch<React.SetStateAction<number[]>>;
  setIsSavingBeforeLeave: (value: boolean) => void;
  forceSave: () => Promise<unknown>;
  navigate: (path: string) => void;
  logger: {
    error: (error: Error, context: { action: string }) => void;
  };
  sileo: {
    error: (options: {
      title: string;
      description: string;
      duration: number | null;
      button?: { title: string; onClick: () => void };
    }) => void;
  };
}

export function useTierEditorBlocker({
  isReadOnly,
  ignoreUnsavedBlocker,
  hasUnsavedChanges,
  saveStatus,
  isUpdatingBook,
  setShowUnsavedModal,
  setIgnoreUnsavedBlocker,
  setDeletedTierIds,
  setIsSavingBeforeLeave,
  forceSave,
  navigate,
  logger,
  sileo,
}: UseTierEditorBlockerParams): UseTierEditorBlockerResult {
  // Предупреждение при закрытии вкладки
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (hasUnsavedChanges || isUpdatingBook) {
        e.preventDefault();
        e.returnValue = 'У вас есть несохраненные изменения. Вы уверены, что хотите обновить страницу?';
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [hasUnsavedChanges, isUpdatingBook]);

  const pendingNavigationRef = useRef<string | null>(null);

  const blocker = useBlocker(
    !isReadOnly &&
      !ignoreUnsavedBlocker &&
      (hasUnsavedChanges || saveStatus === 'saving' || isUpdatingBook),
  );

  useEffect(() => {
    if (blocker.state === 'blocked') {
      setShowUnsavedModal(true);
    }
  }, [blocker.state, setShowUnsavedModal]);

  // Выполняем отложенную навигацию после того, как React применит ignoreUnsavedBlocker = true
  // и useBlocker выйдет из состояния 'blocked'
  useEffect(() => {
    if (
      ignoreUnsavedBlocker &&
      blocker.state !== 'blocked' &&
      pendingNavigationRef.current
    ) {
      const targetPath = pendingNavigationRef.current;
      pendingNavigationRef.current = null;
      navigate(targetPath);
    }
  }, [ignoreUnsavedBlocker, blocker.state, navigate]);

  const handleMyRatingsClick = () => {
    setDeletedTierIds([]);
    navigate('/');
  };

  const handleSaveBeforeLeave = async () => {
    setIsSavingBeforeLeave(true);
    // Сохраняем target location пока blocker ещё в состоянии 'blocked'
    const targetLocation =
      blocker.state === 'blocked' ? blocker.location : undefined;
    const targetPath = targetLocation
      ? targetLocation.pathname + targetLocation.search + targetLocation.hash
      : null;
    try {
      const saved = await forceSave();
      if (saved === false) {
        return;
      }
      if (targetPath) {
        pendingNavigationRef.current = targetPath;
      }
      // После сохранения отключаем блокер, сбрасываем текущую блокировку и закрываем модалку;
      // сам navigate выполнится в useEffect после обновления ignoreUnsavedBlocker
      setShowUnsavedModal(false);
      setIgnoreUnsavedBlocker(true);
      if (blocker.state === 'blocked') {
        blocker.reset?.();
      }
    } catch (error) {
      pendingNavigationRef.current = null;
      logger.error(error instanceof Error ? error : new Error(String(error)), {
        action: 'saveBeforeLeave',
      });
      sileo.error({
        title: 'Не удалось сохранить',
        description:
          error instanceof ApiRequestError
            ? error.message
            : 'Попробуйте выйти без сохранения',
        duration: 6000,
        button: {
          title: 'Обновить',
          onClick: () => window.location.reload(),
        },
      });
    } finally {
      setIsSavingBeforeLeave(false);
    }
  };

  const handleConfirmLeave = () => {
    setShowUnsavedModal(false);
    setIgnoreUnsavedBlocker(true);
    blocker.proceed?.();
  };

  const handleCancelLeave = () => {
    setShowUnsavedModal(false);
    setDeletedTierIds([]);
    blocker.reset?.();
  };

  return {
    blocker,
    handleMyRatingsClick,
    handleSaveBeforeLeave,
    handleConfirmLeave,
    handleCancelLeave,
  };
}
