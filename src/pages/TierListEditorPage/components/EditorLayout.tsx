import { useState, useEffect } from "react";
import { Palette, ChevronDown } from "lucide-react";
import { useSensors, useSensor } from "@dnd-kit/core";
import { MouseSensor, TouchSensor, KeyboardSensor } from "@dnd-kit/core";
import {
  DndContext,
  DragOverlay,
  pointerWithin,
  rectIntersection,
  type CollisionDetection,
} from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import type {
  DragStartEvent,
  DragEndEvent,
  DragOverEvent,
} from "@dnd-kit/core";

import { DashboardLayout } from "@/layouts/DashboardLayout/DashboardLayout";
import { BookCover } from "@/ui/BookCover";
import { TierLabel } from "@/ui/TierLabel";
import { Breadcrumbs } from "@/components/SEO/Breadcrumbs";
import type { Book, Tier } from "@/types";
import type { EditorHeaderProps } from "./EditorHeader";
import { EditorHeader } from "./EditorHeader";
import { TierListCoverEditor } from "./TierListCoverEditor";
import { ThemePicker } from "./ThemePicker";
import { updateTierListDescription, isSeasonalTheme } from "@/lib/tierListApi";
import { sileo } from "sileo";
import { SeasonalAtmosphere } from "@/themes/decor/seasonal/SeasonalAtmosphere";

// Кастомный алгоритм коллизий:
// 1. pointerWithin — точное попадание курсора в карточку/контейнер
// 2. rectIntersection — fallback для пустых тиров и стыков между карточками
const customCollisionDetection: CollisionDetection = (args) => {
  const pointerCollisions = pointerWithin(args);
  if (pointerCollisions.length > 0) return pointerCollisions;

  const rectCollisions = rectIntersection(args);
  if (rectCollisions.length > 0) return rectCollisions;

  return [];
};

interface EditorLayoutProps {
  children: React.ReactNode;
  activeItem: Book | Tier | null;
  onDragStart: (event: DragStartEvent) => void;
  onDragOver: (event: DragOverEvent) => void;
  onDragEnd: (event: DragEndEvent) => void;
  onDragCancel: () => void;
  headerProps: EditorHeaderProps;
  onMyRatingsClick: () => void;
  isReadOnly: boolean;
  isStreamMode?: boolean;
  tierListId?: string;
  justCreated?: boolean;
  coverImageUrl?: string | null;
  hideCover?: boolean;
  theme?: string;
  description?: string;
  onDescriptionChange?: (value: string) => void;
  booksCount: number;
  /** Демо-режим гостя: на мобильном панель оформления свёрнута, даже если есть демо-книги */
  isDemo?: boolean;
  onCoverUpdated?: (url: string) => void;
  onThemeChanged?: (theme: string) => void;
  ownerUserId?: number;
  currentUserId?: number | null;
  isAdmin?: boolean;
  breadcrumbItems?: { label: string; href?: string }[];
  /** Модалки, которым нужны токены темы (рендерятся внутри main[data-theme]) */
  modals?: React.ReactNode;
}

export const EditorLayout = ({
  children,
  activeItem,
  onDragStart,
  onDragOver,
  onDragEnd,
  onDragCancel,
  headerProps,
  onMyRatingsClick,
  isReadOnly,
  isStreamMode = false,
  tierListId,
  justCreated = false,
  coverImageUrl,
  hideCover = false,
  theme = "default",
  description = "",
  onDescriptionChange,
  booksCount = 0,
  isDemo = false,
  onCoverUpdated,
  onThemeChanged,
  ownerUserId,
  currentUserId,
  isAdmin,
  breadcrumbItems,
  modals,
}: EditorLayoutProps) => {
  const isNewList = tierListId === 'new' || justCreated;
  const [isTopCollapsed, setIsTopCollapsed] = useState(() => {
    if (isNewList) return true;
    // Сохранённое пользователем состояние переживает перезагрузку
    // и имеет приоритет над мобильным дефолтом ниже
    try {
      const saved = localStorage.getItem("tier-editor-top-collapsed");
      if (saved !== null) return saved === "true";
    } catch {
      // localStorage недоступен — падаем на дефолтное поведение
    }
    if (
      !isReadOnly &&
      (booksCount === 0 || isDemo) &&
      typeof window !== "undefined" &&
      window.innerWidth < 1024
    ) {
      return true;
    }
    return false;
  });

  useEffect(() => {
    if (isNewList) return;
    try {
      localStorage.setItem(
        "tier-editor-top-collapsed",
        String(isTopCollapsed),
      );
    } catch {
      // localStorage недоступен — состояние просто не сохранится
    }
  }, [isTopCollapsed, isNewList]);
  const [effectsEnabled, setEffectsEnabled] = useState(() => {
    try {
      return (
        typeof window !== "undefined" &&
        localStorage.getItem("bookstrata_seasonal_effects") !== "false"
      );
    } catch {
      return true;
    }
  });

  useEffect(() => {
    const handleToggle = (e: Event) => {
      const customEvent = e as CustomEvent<{ enabled: boolean }>;
      if (customEvent.detail && typeof customEvent.detail.enabled === "boolean") {
        setEffectsEnabled(customEvent.detail.enabled);
      }
    };
    window.addEventListener("seasonal-effects-toggle", handleToggle);
    return () => {
      window.removeEventListener("seasonal-effects-toggle", handleToggle);
    };
  }, []);

  const activeBook: Book | null =
    activeItem && "coverImageUrl" in activeItem ? (activeItem as Book) : null;
  const activeTier: Tier | null =
    activeItem &&
    "color" in activeItem &&
    "title" in activeItem &&
    !("coverImageUrl" in activeItem)
      ? (activeItem as Tier)
      : null;

  const sensors = useSensors(
    useSensor(MouseSensor, {
      activationConstraint: { distance: 8 },
    }),
    useSensor(TouchSensor, {
      activationConstraint: {
        delay: 120,
        tolerance: 12,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const headerActiveItem = isReadOnly ? undefined : "Мои Рейтинги";

  const content = (
    <DashboardLayout
      onMyRatingsClick={onMyRatingsClick}
      onSearch={() => {}}
      searchValue=""
      showSearch={false}
      activeItem={headerActiveItem}
      fullWidth={!isReadOnly}
      hideMobileNav={!isReadOnly}
      hideLogout={true}
      hideFooter={isStreamMode}
      hideHeader={isStreamMode}
      bgVariant={theme === "autumn-rain" ? "dark" : undefined}
      contentTopPadding="pt-0"
    >
      <main
        className={`neo-brutalist-editor flex-1 overflow-x-clip ${activeItem ? "is-dragging" : ""} ${
          isReadOnly
            ? `px-4 lg:px-8 pb-4 lg:pb-8 ${isStreamMode ? "pt-1" : "pt-24"}`
            : isStreamMode
              ? "p-4 lg:p-8 pb-24 lg:pb-8"
              : "px-4 lg:px-8 pb-24 lg:pb-8 pt-28"
        }`}
        data-theme={theme}
        data-dnd-dragging={activeItem ? "true" : undefined}
      >
        {isSeasonalTheme(theme) && (
          <SeasonalAtmosphere theme={theme} effectsEnabled={effectsEnabled} />
        )}
        {/* Хлебные крошки — скрыты в стрим-режиме */}
        {!isStreamMode && breadcrumbItems && (
          <div className="mb-4 relative z-10">
            <Breadcrumbs items={breadcrumbItems} theme={["clay", "soft", "vintage", "y2k"].includes(theme) ? "light" : "dark"} />
          </div>
        )}
        {/* Заголовок — скрыт в стрим-режиме */}
        {!isStreamMode && (
          <div className="min-h-0 min-w-0 relative z-10">
            <EditorHeader {...headerProps} />
          </div>
        )}

        {/* Панель обложки и темы — скрыта в стрим-режиме */}
        {!isReadOnly && !isStreamMode && (
          <div className="space-y-3 relative z-10">
            <div
              className={`overflow-hidden transition-[grid-template-rows] duration-300 ease-in-out ${
                isTopCollapsed ? "grid-rows-[0fr]" : "grid-rows-[1fr]"
              } min-w-0`}
              style={{ display: "grid" }}
            >
              <div className="min-h-0 min-w-0">
                <div className="flex flex-wrap gap-3 items-start mb-2">
                  {tierListId && !hideCover && (
                    <TierListCoverEditor
                      tierListId={tierListId}
                      coverImageUrl={coverImageUrl}
                      title={headerProps.title}
                      booksCount={booksCount}
                      isReadOnly={isReadOnly}
                      onCoverUpdated={(url) => onCoverUpdated?.(url)}
                      ownerUserId={ownerUserId}
                      currentUserId={currentUserId}
                    />
                  )}
                  {tierListId && (
                    <div className="pl-4 flex-1 min-w-0 mt-0.5 max-md:basis-full max-md:pl-0">
                      <ThemePicker
                        tierListId={tierListId}
                        currentTheme={theme}
                        onThemeChanged={(t) => onThemeChanged?.(t)}
                        effectsEnabled={effectsEnabled}
                        onToggleEffects={setEffectsEnabled}
                        isAdmin={isAdmin}
                      />
                    </div>
                  )}
                </div>

              {/* Описание — внутри сворачиваемого блока, прячется вместе с панелью */}
              {tierListId && onDescriptionChange && (
                <div className="mt-3 px-1">
                  <label className="nb-label-xs mb-1 block text-(--theme-text-muted) uppercase tracking-wider">
                    Описание списка
                  </label>
                  <textarea
                    value={description}
                    onPointerDown={(e) => e.stopPropagation()}
                    onMouseDown={(e) => e.stopPropagation()}
                    onChange={(e) => onDescriptionChange(e.target.value)}
                    onBlur={(e) => {
                      const trimmed = e.target.value.trim();
                      // New/demo lists are not persisted yet. Their description is
                      // included in the create request from the editor state.
                      if (!tierListId || tierListId === "new") return;
                      updateTierListDescription(tierListId, trimmed === "" ? null : trimmed).catch(() => {
                        sileo.error({
                          title: "Описание не сохранено",
                          description: "Проверьте соединение и повторите попытку",
                          duration: 3000,
                        });
                      });
                    }}
                    placeholder="О чём этот тир-лист…"
                    rows={3}
                    maxLength={200}
                    className="w-full rounded border border-(--theme-border) bg-(--theme-bg) px-3 py-2 text-sm text-(--theme-text) placeholder:text-(--theme-text-muted) placeholder:opacity-60 focus:outline-none focus:ring-2 focus:ring-(--theme-accent-primary)"
                  />
                  <p className="mt-1 text-xs text-(--theme-text-muted)">
                    {description.length}/200
                  </p>
                </div>
              )}
            </div>
          </div>

            <div className="flex justify-center -mt-1 mb-5">
              <button
                onClick={() => setIsTopCollapsed((v) => !v)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-(--theme-border) bg-(--theme-surface) px-3.5 py-1 text-xs font-semibold text-(--theme-text-muted) shadow-sm transition-colors hover:border-(--theme-accent-primary) hover:text-(--theme-accent-primary) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--theme-focus)"
                type="button"
                aria-label={
                  isTopCollapsed
                    ? "Развернуть панель обложки и темы"
                    : "Свернуть панель обложки и темы"
                }
                aria-expanded={!isTopCollapsed}
                title={
                  isTopCollapsed
                    ? "Развернуть панель обложки и темы"
                    : "Скрыть панель обложки и темы"
                }
              >
                <Palette size={13} className="shrink-0 text-(--theme-accent-primary)" />
                <span>
                  {isTopCollapsed ? "Оформление и описание" : "Свернуть оформление"}
                </span>
                <ChevronDown
                  size={14}
                  className={`shrink-0 transition-transform duration-200 ${
                    isTopCollapsed ? "" : "rotate-180"
                  }`}
                />
              </button>
            </div>
          </div>
        )}

        <div className="relative z-10 w-full">
          {children}
        </div>

        {/* Модалки внутри main[data-theme] — наследуют токены темы */}
        {modals}
      </main>
    </DashboardLayout>
  );

  if (isReadOnly) {
    return content;
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={customCollisionDetection}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={onDragCancel}
    >
      {content}
      <DragOverlay zIndex={10001}>
        {activeBook ? (
          <div
            className="shadow-2xl rounded-md overflow-hidden cursor-grabbing select-none"
            style={{
              transform: "rotate(3deg) scale(1.05)",
              willChange: "transform",
            }}
          >
            <BookCover book={activeBook} isDraggable={false} />
          </div>
        ) : activeTier ? (
          <div
            className="flex items-center gap-2 rounded-lg px-4 py-2 shadow-2xl min-w-50 cursor-grabbing select-none"
            style={{
              background: activeTier.color || "#808080",
              transform: "rotate(1.5deg) scale(1.02)",
              willChange: "transform",
            }}
          >
            <TierLabel
              tierId={activeTier.id}
              title={activeTier.title}
              color={activeTier.color}
              labelSize={activeTier.labelSize}
            />
            <span className="text-white font-medium truncate">
              {activeTier.title}
            </span>
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
};
