import { memo, useCallback, useMemo, useState, useEffect } from "react";
import { TierGrid } from "@/components/TierGrid/TierGrid";
import { UnrankedItems } from "@/components/UnrankedItems/UnrankedItems";
import { SettingsSidebar } from "@/components/SettingsSidebar/SettingsSidebar";
import { PanelRightOpen, PanelRightClose } from "lucide-react";
import { MobileToolbar } from "./MobileToolbar";
import { EditorConfirmModal } from "@/components/EditorModals/EditorConfirmModal";
import type { Book, TierListData } from "@/types";
import type { SaveStatus } from "../hooks/useTierEditorSave";

interface EditorMainContentProps {
  listData: TierListData;
  isReadOnly: boolean;
  /** Демо-режим: гость без авторизации создаёт тир-лист — показываем панель настроек сразу */
  isDemo?: boolean;
  /** Режим стрим: скрываем сайдбар, тулбар, кнопки добавления, заголовки */
  isStreamMode?: boolean;
  hideUnranked?: boolean;
  tierGridRef: React.RefObject<HTMLDivElement | null>;
  onboardingStep?: 0 | 1 | null;
  // Обработчики для TierGrid
  onDeleteBook?: (bookId: string) => void;
  onEditBook?: (book: Book) => void;
  onViewBook: (book: Book) => void;
  onQuickMoveBook?: (book: Book) => void;
  activeTierId: string | null;
  onAddRow?: (title?: string) => void;
  onChangeTierColor?: (tierId: string, color: string) => void;
  onRenameTier?: (tierId: string, newTitle: string) => void;
  onDeleteTier?: (tierId: string) => void;
  onSetActiveTier: (id: string | null) => void;
  // Обработчики для SettingsSidebar
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  onUpdateTier?: (tierId: string, settings: any) => void;
  onClearRows?: () => void;
  onDownloadImage: () => void;
  onRoast?: () => void;
  shareUrl?: string;
  onShareDraft?: () => void;
  title?: string;
  isPublic: boolean;
  onTogglePublic?: (value: boolean) => void;
  isTogglingPublic: boolean;
  onFindBook?: () => void;
  onImportFromLiveLib?: () => void;
  shelfBooksCount?: number;
  onImportFromShelf?: () => void;
  isImportingFromShelf?: boolean;
  saveStatus?: SaveStatus;
  lastSaved?: Date | null;
  hasUnsavedChanges?: boolean;
  onSave?: () => void;
  onToggleStreamMode?: () => void;
}

export const EditorMainContent = memo(
  ({
    listData,
    isReadOnly,
    isDemo = false,
    isStreamMode = false,
    hideUnranked = false,
    tierGridRef,
    onboardingStep,
    onDeleteBook,
    onEditBook,
    onViewBook,
    onQuickMoveBook,
    activeTierId,
    onAddRow,
    onChangeTierColor,
    onRenameTier,
    onDeleteTier,
    onSetActiveTier,
    onUpdateTier,
    onClearRows,
    onDownloadImage,
    onRoast,
    shareUrl,
    onShareDraft,
    title,
    isPublic,
    onTogglePublic,
    isTogglingPublic,
    onFindBook,
    onImportFromLiveLib,
    shelfBooksCount,
    onImportFromShelf,
    isImportingFromShelf,
    saveStatus,
    lastSaved,
    hasUnsavedChanges,
    onSave,
    onToggleStreamMode,
  }: EditorMainContentProps) => {
    // Классы для подсветки областей во время онбординга
    const tierGridHighlight =
      onboardingStep === 1
        ? "ring-2 ring-(--theme-accent-primary) ring-offset-2 ring-offset-(--theme-border)/80 rounded-none transition-all duration-300"
        : "";
    const unrankedHighlight =
      onboardingStep === 0
        ? "ring-2 ring-(--theme-accent-primary) ring-offset-2 ring-offset-(--theme-border)/80 rounded-none transition-all duration-300"
        : "";
    const booksPulse =
      onboardingStep === 0
        ? "animate-[onboarding-book-pulse_1.5s_ease-in-out_infinite]"
        : "";
    // Memoize derived data to prevent unnecessary re-renders
    const unrankedBooks = useMemo(
      () =>
        listData.unrankedBookIds
          .map((id) => listData.books[id])
          .filter(Boolean),
      [listData.unrankedBookIds, listData.books],
    );

    const totalBooksCount = useMemo(
      () => Object.keys(listData.books).length,
      [listData.books],
    );

    const activeTierData = useMemo(
      () => (activeTierId ? listData.tiers[activeTierId] : null),
      [activeTierId, listData.tiers],
    );

    const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
      // В демо-режиме панель настроек всегда открыта по умолчанию,
      // даже если в localStorage сохранено свёрнутое состояние
      if (isDemo) return false;
      try {
        return localStorage.getItem("tier-editor-sidebar-collapsed") === "true";
      } catch {
        return false;
      }
    });

    // Скрытие списка — необратимо заметное действие: просим подтверждение,
    // возврат в публичный доступ — без лишних шагов.
    const [isPrivateConfirmOpen, setIsPrivateConfirmOpen] = useState(false);
    const handleTogglePublicRequest = useCallback(
      (next: boolean) => {
        if (!onTogglePublic) return;
        if (next) {
          onTogglePublic(true);
          return;
        }
        setIsPrivateConfirmOpen(true);
      },
      [onTogglePublic],
    );
    const confirmMakePrivate = useCallback(() => {
      setIsPrivateConfirmOpen(false);
      onTogglePublic?.(false);
    }, [onTogglePublic]);

    useEffect(() => {
      localStorage.setItem(
        "tier-editor-sidebar-collapsed",
        String(sidebarCollapsed),
      );
    }, [sidebarCollapsed]);

    // Стабилизируем обработчики для TierGrid
    const handleChangeTierColor = useCallback(
      (tierId: string, color: string) => {
        onChangeTierColor?.(tierId, color);
      },
      [onChangeTierColor],
    );

    const handleRenameTier = useCallback(
      (tierId: string, newTitle: string) => {
        onRenameTier?.(tierId, newTitle);
      },
      [onRenameTier],
    );

    const handleDeleteTier = useCallback(
      (tierId: string) => {
        onDeleteTier?.(tierId);
      },
      [onDeleteTier],
    );

    const handleAddRow = useCallback(
      (title?: string) => {
        onAddRow?.(title);
      },
      [onAddRow],
    );

    // Обёртка для onSetActiveTier: при свёрнутом сайдбаре сначала разворачиваем
    const handleSetActiveTier = useCallback(
      (id: string) => {
        if (sidebarCollapsed) setSidebarCollapsed(false);
        onSetActiveTier(id);
      },
      [sidebarCollapsed, onSetActiveTier],
    );

    return (
      <>
        <div className="flex flex-col gap-6 lg:flex-row lg:justify-center max-w-450 w-full mx-auto">
          <div className="flex max-w-full flex-1 flex-col gap-4">
            <div className={tierGridHighlight} data-onboarding-target="tiers">
              <TierGrid
                ref={tierGridRef}
                listData={listData}
                onDeleteBook={isReadOnly || isStreamMode ? undefined : onDeleteBook}
                onEditBook={isReadOnly || isStreamMode ? undefined : onEditBook}
                onViewBook={isStreamMode ? undefined : onViewBook}
                onQuickMoveBook={isReadOnly || isStreamMode ? undefined : onQuickMoveBook}
                linkToBook={isReadOnly}
                activeTierId={activeTierId}
                onAddRow={isReadOnly || isStreamMode ? undefined : handleAddRow}
                onChangeTierColor={isReadOnly ? undefined : handleChangeTierColor}
                onRenameTier={isReadOnly ? undefined : handleRenameTier}
                onDeleteTier={isReadOnly ? undefined : handleDeleteTier}
                onSetActiveTier={handleSetActiveTier}
              />
            </div>

            {!hideUnranked && (
              <div className={`${unrankedHighlight} ${booksPulse}`} data-onboarding-target="unranked">
                <UnrankedItems
                  books={unrankedBooks}
                  booksCount={totalBooksCount}
                  onDeleteBook={isReadOnly || isStreamMode ? undefined : onDeleteBook}
                  onEditBook={isReadOnly || isStreamMode ? undefined : onEditBook}
                  onViewBook={isStreamMode ? undefined : onViewBook}
                  onQuickMoveBook={isReadOnly || isStreamMode ? undefined : onQuickMoveBook}
                  onFindBook={isReadOnly || isStreamMode ? undefined : onFindBook}
                  onImportFromLiveLib={onImportFromLiveLib}
                  shelfBooksCount={isReadOnly || isStreamMode ? 0 : shelfBooksCount}
                  onImportFromShelf={isReadOnly || isStreamMode ? undefined : onImportFromShelf}
                  isImportingFromShelf={isImportingFromShelf}
                  linkToBook={isReadOnly}
                  hideHeader={isStreamMode}
                />
              </div>
            )}
          </div>

          {/* Боковая панель настроек — скрыта в стрим-режиме */}
          {!isReadOnly && !isStreamMode && (
            <div className="hidden lg:flex sticky top-24 self-start shrink-0">
              <div
                data-testid="sidebar-transition-wrapper"
                className={`overflow-hidden transition-[width] duration-300 ease-in-out ${
                  sidebarCollapsed ? "w-0" : "w-80"
                }`}
              >
                <div className="max-h-[calc(100dvh-8rem)] flex flex-col">
                  <SettingsSidebar
                    key={activeTierData?.id}
                    activeTier={activeTierData || undefined}
                    onUpdateTier={isReadOnly ? undefined : onUpdateTier}
                    onAddRow={isReadOnly ? undefined : onAddRow}
                    onClearRows={isReadOnly ? undefined : () => onClearRows?.()}
                    onDownloadImage={onDownloadImage}
                    onRoast={isReadOnly ? undefined : onRoast}
                    shareUrl={shareUrl}
                    onShareDraft={onShareDraft}
                    title={title}
                    isPublic={isPublic}
                    onTogglePublic={isReadOnly ? undefined : handleTogglePublicRequest}
                    isTogglingPublic={isTogglingPublic}
                    onFindBook={isReadOnly ? undefined : () => onFindBook?.()}
                    saveStatus={saveStatus}
                    lastSaved={lastSaved}
                    hasUnsavedChanges={hasUnsavedChanges}
                    onSave={onSave}
                    isStreamMode={isStreamMode}
                    onToggleStreamMode={onToggleStreamMode}
                  />
                </div>
              </div>

              <button
                onClick={() => setSidebarCollapsed((prev) => !prev)}
                className="flex shrink-0 self-start items-center cursor-pointer group"
                title={
                  sidebarCollapsed
                    ? "Показать боковую панель"
                    : "Скрыть боковую панель"
                }
                aria-label={
                  sidebarCollapsed
                    ? "Показать боковую панель"
                    : "Скрыть боковую панель"
                }
              >
                <div className="nb-editor-toggle-line w-4 min-h-80 bg-(--theme-bg) group-hover:shadow-[inset_0_0_18px_0_color-mix(in_srgb,var(--theme-accent-primary)_25%,transparent),0_0_25px_6px_color-mix(in_srgb,var(--theme-accent-primary)_20%,transparent)] transition-all duration-500" />
                {sidebarCollapsed ? (
                  <PanelRightOpen
                    size={20}
                    className="text-(--theme-accent-primary) ml-1.5 group-hover:brightness-150 transition-all duration-300"
                  />
                ) : (
                  <PanelRightClose
                    size={20}
                    className="text-(--theme-accent-primary) ml-1.5 group-hover:brightness-150 transition-all duration-300"
                  />
                )}
              </button>
            </div>
          )}
        </div>

        {/* Мобильный тулбар — скрыт в стрим-режиме */}
        {!isReadOnly && !isStreamMode && (
          <MobileToolbar
            onSave={() => onSave?.()}
            saveStatus={saveStatus ?? "idle"}
            lastSaved={lastSaved ?? null}
            hasUnsavedChanges={hasUnsavedChanges ?? false}
            booksCount={totalBooksCount}
            onFindBook={onFindBook}
            onAddRow={onAddRow}
            onDownloadImage={onDownloadImage}
            onRoast={isReadOnly ? undefined : onRoast}
            shareUrl={shareUrl}
            onShareDraft={onShareDraft}
            title={title}
            onClearRows={() => onClearRows?.()}
            isPublic={isPublic}
            onTogglePublic={handleTogglePublicRequest}
            isTogglingPublic={isTogglingPublic}
            activeTier={activeTierData || undefined}
            onUpdateTier={isReadOnly ? undefined : onUpdateTier}
            onDeactivateTier={
              isReadOnly ? undefined : () => onSetActiveTier(null)
            }
          />
        )}

        {onTogglePublic && (
          <EditorConfirmModal
            isOpen={isPrivateConfirmOpen}
            onClose={() => setIsPrivateConfirmOpen(false)}
            onConfirm={confirmMakePrivate}
            title="Сделать тир-лист приватным?"
            description="Тир-лист будет виден только вам — другие пользователи и поисковые системы его не увидят. Вернуть публичный доступ можно в любой момент."
            confirmLabel="Сделать приватным"
            titleId="private-confirm-modal-title"
            confirmVariant="primary"
            isProcessing={isTogglingPublic}
          />
        )}
      </>
    );
  },
);
