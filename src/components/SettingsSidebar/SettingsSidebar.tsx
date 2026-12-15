import { memo, useCallback, useState, useRef, useEffect } from "react";
import {
  Plus,
  Trash2,
  Minus,
  Globe,
  ImageDown,
  Share2,
  Check,
  Copy,
  Type,
  Search,
  Italic,
  CaseSensitive,
  Palette,
  Monitor,
  Flame,
  ChevronDown,
  Pipette,
} from "lucide-react";
import type { Tier } from "@/types";
import { Switch } from "@/ui/Switch";
import { SaveButton } from "@/pages/TierListEditorPage/components/SaveButton";
import type { SaveStatus } from "@/pages/TierListEditorPage/hooks/useTierEditorSave";
import { useShare } from "@/hooks/useShare";
import { ColorPickerPopover } from "@/ui/ColorPickerPopover";

const LABEL_COLORS = [
  { value: "", label: "Авто", color: "#888" },
  { value: "#ffffff", label: "Белый", color: "#ffffff" },
  { value: "#000000", label: "Чёрный", color: "#000000" },
  { value: "#ff4444", label: "Красный", color: "#ff4444" },
  { value: "#3b82f6", label: "Синий", color: "#3b82f6" },
  { value: "#f59e0b", label: "Золотой", color: "#f59e0b" },
  { value: "#22c55e", label: "Зелёный", color: "#22c55e" },
  { value: "#ec4899", label: "Розовый", color: "#ec4899" },
  { value: "#a855f7", label: "Фиолетовый", color: "#a855f7" },
  { value: "#ff8c00", label: "Оранжевый", color: "#ff8c00" },
  { value: "#00ffff", label: "Голубой", color: "#00ffff" },
] as const;

const actionButtonBase =
  "flex w-full items-center justify-center gap-2";

const primaryActionButtonClass = `nb-btn-primary ${actionButtonBase}`;
const secondaryActionButtonClass = `nb-btn-secondary ${actionButtonBase}`;
const dangerActionButtonClass = `${secondaryActionButtonClass} border-(--theme-accent-secondary) text-(--theme-accent-secondary) hover:bg-(--theme-accent-secondary)/10`;
const actionIconClass = "shrink-0";

interface SettingsSidebarProps {
  activeTier?: Tier;
  onUpdateTier?: (
    tierId: string,
    settings: Partial<Omit<Tier, "id" | "bookIds">>,
  ) => void;
  onAddRow?: () => void;
  onClearRows?: () => void;
  onDownloadImage?: () => void;
  onRoast?: () => void;
  shareUrl?: string;
  onShareDraft?: () => void;
  title?: string;
  isPublic?: boolean;
  onTogglePublic?: (isPublic: boolean) => void;
  isTogglingPublic?: boolean;
  onFindBook?: () => void;
  saveStatus?: SaveStatus;
  lastSaved?: Date | null;
  hasUnsavedChanges?: boolean;
  onSave?: () => void;
  /** Режим стрим */
  isStreamMode?: boolean;
  onToggleStreamMode?: () => void;
}

export const SettingsSidebar = memo(({
  activeTier,
  onUpdateTier,
  onAddRow = () => {},
  onClearRows = () => {},
  onDownloadImage = () => {},
  onRoast,
  shareUrl,
  onShareDraft,
  title,
  isPublic = false,
  onTogglePublic,
  isTogglingPublic = false,
  onFindBook,
  saveStatus,
  lastSaved,
  hasUnsavedChanges,
  onSave,
  isStreamMode = false,
  onToggleStreamMode,
}: SettingsSidebarProps) => {
  const height = activeTier?.height || 130;
  const labelSize = activeTier?.labelSize || "sm";
  const { getShareUrls, copyLink, copied, shareTo } = useShare();
  const [showSharePopover, setShowSharePopover] = useState(false);
  const [showTypography, setShowTypography] = useState(false);
  // Палитра цвета текста относится к конкретной полке: храним её id, а не boolean
  const [labelColorPickerTierId, setLabelColorPickerTierId] = useState<
    string | null
  >(null);
  const showLabelColorPicker =
    activeTier !== undefined && labelColorPickerTierId === activeTier.id;
  const labelColorRef = useRef<HTMLDivElement>(null);
  const shareRef = useRef<HTMLDivElement>(null);

  // Закрывать поповер при клике вне
  useEffect(() => {
    if (!showSharePopover) return;
    const handleClick = (e: MouseEvent) => {
      if (shareRef.current && !shareRef.current.contains(e.target as Node)) {
        setShowSharePopover(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [showSharePopover]);

  const handleHeightChange = (direction: "increase" | "decrease") => {
    if (!activeTier) return;
    const newHeight =
      direction === "increase" ? height + 10 : Math.max(80, height - 10);
    onUpdateTier?.(activeTier.id, { height: newHeight });
  };

  const handleLabelSizeChange = (direction: "increase" | "decrease") => {
    if (!activeTier) return;
    const sizes: ("xs" | "sm" | "md")[] = ["xs", "sm", "md"];
    const currentIndex = sizes.indexOf(labelSize);
    let newIndex =
      direction === "increase" ? currentIndex + 1 : currentIndex - 1;
    if (newIndex < 0) newIndex = 0;
    if (newIndex >= sizes.length) newIndex = sizes.length - 1;
    const newSize = sizes[newIndex];
    onUpdateTier?.(activeTier.id, { labelSize: newSize });
  };

  const handleWeightChange = useCallback((weight: Tier["labelWeight"]) => {
    if (!activeTier) return;
    onUpdateTier?.(activeTier.id, { labelWeight: weight });
  }, [activeTier, onUpdateTier]);

  const handleStyleToggle = useCallback(() => {
    if (!activeTier) return;
    const next = activeTier.labelStyle === "italic" ? "normal" : "italic";
    onUpdateTier?.(activeTier.id, { labelStyle: next });
  }, [activeTier, onUpdateTier]);

  const handleLabelColorChange = useCallback((color: string) => {
    if (!activeTier) return;
    onUpdateTier?.(activeTier.id, { labelColor: color || undefined });
  }, [activeTier, onUpdateTier]);

  return (
    <aside className="nb-sidebar relative flex w-full max-h-[calc(100dvh-8rem)] flex-col text-(--theme-text) lg:w-80">
      <div
        data-testid="settings-sidebar-scroll"
        className="min-h-0 flex-1 overflow-y-auto pr-0.5"
      >
        {onFindBook && (
          <div className="nb-section-header mb-3! pb-3!">
            <h3 className="nb-label-md mb-2.5 text-(--theme-accent-primary)">
              Поиск в библиотеке / LiveLib
            </h3>
            <button
              onClick={onFindBook}
              className={primaryActionButtonClass}
            >
              <Search size={18} className={actionIconClass} />
              Найти книгу
            </button>
          </div>
        )}

        <div className="nb-section-header mb-3! pb-3!">
          <h3 className="nb-label-md mb-2.5 text-(--theme-accent-primary)">
            Управление блоками
          </h3>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onAddRow()}
              className={secondaryActionButtonClass}
              aria-label="Добавить блок"
              title="Добавить блок"
            >
              <Plus size={15} className={actionIconClass} />
              Добавить
            </button>
            <button
              type="button"
              onClick={onClearRows}
              className={dangerActionButtonClass}
              aria-label="Очистить блоки"
              title="Очистить блоки"
            >
              <Trash2 size={15} className={actionIconClass} />
              Очистить
            </button>
          </div>
        </div>

        {activeTier && (
          <div className="nb-section-header nb-sidebar-active-tier mb-3!">
            <h3 className="nb-label-md mb-3 text-(--theme-accent-tertiary)">
              Настройки: {activeTier.title}
            </h3>
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="nb-label-md">Высота строки</span>
                <div className="flex items-center gap-2 nb-heavy-border bg-(--theme-surface-4) p-1">
                  <button
                    type="button"
                    onClick={() => handleHeightChange("decrease")}
                    aria-label="Уменьшить высоту строки"
                    className="flex size-7 items-center justify-center bg-(--theme-surface-4) text-(--theme-text) hover:bg-(--theme-accent-primary) hover:text-(--theme-on-accent) transition-colors focus-visible:ring-2 focus-visible:ring-(--theme-focus) focus:outline-none"
                  >
                    <Minus size={14} />
                  </button>
                  <span className="w-8 text-center nb-label-md">{height}</span>
                  <button
                    type="button"
                    onClick={() => handleHeightChange("increase")}
                    aria-label="Увеличить высоту строки"
                    className="flex size-7 items-center justify-center bg-(--theme-surface-4) text-(--theme-text) hover:bg-(--theme-accent-primary) hover:text-(--theme-on-accent) transition-colors focus-visible:ring-2 focus-visible:ring-(--theme-focus) focus:outline-none"
                  >
                    <Plus size={14} />
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between">
                <span className="nb-label-md">Шрифт</span>
                <div className="flex items-center gap-2 nb-heavy-border bg-(--theme-surface-4) p-1">
                  <button
                    type="button"
                    onClick={() => handleLabelSizeChange("decrease")}
                    aria-label="Уменьшить размер шрифта"
                    className="flex size-7 items-center justify-center bg-(--theme-surface-4) text-(--theme-text) hover:bg-(--theme-accent-primary) hover:text-(--theme-on-accent) transition-colors focus-visible:ring-2 focus-visible:ring-(--theme-focus) focus:outline-none"
                  >
                    <Type size={14} className="rotate-180" />
                  </button>
                  <span className="w-8 text-center nb-label-md uppercase">{labelSize}</span>
                  <button
                    type="button"
                    onClick={() => handleLabelSizeChange("increase")}
                    aria-label="Увеличить размер шрифта"
                    className="flex size-7 items-center justify-center bg-(--theme-surface-4) text-(--theme-text) hover:bg-(--theme-accent-primary) hover:text-(--theme-on-accent) transition-colors focus-visible:ring-2 focus-visible:ring-(--theme-focus) focus:outline-none"
                  >
                    <Type size={14} />
                  </button>
                </div>
              </div>

              {/* Спойлер: редкие настройки стиля заголовка полки */}
              <div className="border-t border-(--theme-border) pt-2">
                <button
                  type="button"
                  onClick={() => setShowTypography((prev) => !prev)}
                  aria-expanded={showTypography}
                  className="flex w-full cursor-pointer items-center justify-between py-1 text-left text-[11px] font-bold uppercase tracking-wider text-(--theme-text-muted) transition-colors hover:text-(--theme-text) focus-visible:ring-2 focus-visible:ring-(--theme-focus) focus:outline-none"
                >
                  <span>Стиль заголовка полки</span>
                  <ChevronDown
                    size={14}
                    className={`transition-transform duration-200 ${
                      showTypography ? "rotate-180" : ""
                    }`}
                  />
                </button>

                {showTypography && (
                  <div className="mt-2.5 flex flex-col gap-3">
                    {/* Начертание */}
                    <div>
                      <span className="nb-label-md mb-1.5 flex items-center gap-1.5 text-[10px] text-(--theme-text-muted) uppercase tracking-widest">
                        <CaseSensitive size={12} />
                        Начертание
                      </span>
                      <div className="flex gap-1">
                        {(["thin", "normal", "bold", "black"] as const).map((w) => {
                          const isActive = (activeTier?.labelWeight ?? "black") === w;
                          return (
                            <button
                              key={w}
                              type="button"
                              onClick={() => handleWeightChange(w)}
                              className={`flex-1 cursor-pointer nb-heavy-border px-1.5 py-1 text-[10px] font-black uppercase tracking-widest transition-all ${
                                isActive
                                  ? "bg-(--theme-accent-primary) text-(--theme-on-accent) shadow-(--theme-shadow-sm)"
                                  : "bg-(--theme-surface-4) text-(--theme-text) hover:bg-(--theme-surface-2)"
                              }`}
                            >
                              {w === "thin" ? "100" : w === "normal" ? "400" : w === "bold" ? "700" : "900"}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Стиль (курсив) */}
                    <div className="flex items-center justify-between">
                      <span className="nb-label-md flex items-center gap-1.5">
                        <Italic size={13} />
                        Курсив
                      </span>
                      <button
                        type="button"
                        onClick={handleStyleToggle}
                        className={`cursor-pointer nb-heavy-border px-3 py-1 text-[11px] font-black uppercase tracking-wider transition-all ${
                          activeTier?.labelStyle === "italic"
                            ? "bg-(--theme-accent-secondary) text-(--theme-on-accent) shadow-(--theme-shadow-sm)"
                            : "bg-(--theme-surface-4) text-(--theme-text) hover:bg-(--theme-surface-2)"
                        }`}
                      >
                        {activeTier?.labelStyle === "italic" ? "Вкл" : "Выкл"}
                      </button>
                    </div>

                    {/* Цвет текста */}
                    <div ref={labelColorRef} className="relative">
                      <span className="nb-label-md mb-1.5 flex items-center gap-1.5 text-[10px] text-(--theme-text-muted) uppercase tracking-widest">
                        <Palette size={12} />
                        Цвет текста
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {LABEL_COLORS.map((c) => {
                          const isActive = (activeTier?.labelColor ?? "") === c.value;
                          return (
                            <button
                              key={c.value || "auto"}
                              type="button"
                              onClick={() => handleLabelColorChange(c.value)}
                              className={`nb-heavy-border size-6 cursor-pointer border transition-all ${
                                isActive
                                  ? "scale-110 ring-2 ring-(--theme-accent-primary) ring-offset-1 ring-offset-(--theme-border)"
                                  : "hover:scale-110"
                              }`}
                              style={{
                                background: c.color === "#888" ? undefined : c.color,
                                backgroundImage:
                                  c.value === ""
                                    ? "linear-gradient(45deg, #000 25%, #fff 25%, #fff 50%, #000 50%, #000 75%, #fff 75%)"
                                    : undefined,
                                backgroundSize:
                                  c.value === "" ? "6px 6px" : undefined,
                              }}
                              title={c.label}
                              aria-label={c.label}
                            />
                          );
                        })}
                        {/* Любой цвет: та же палитра, что и у цвета полки, но без градиента */}
                        <button
                          type="button"
                          onClick={() =>
                            setLabelColorPickerTierId((prev) =>
                              prev === activeTier?.id
                                ? null
                                : (activeTier?.id ?? null),
                            )
                          }
                          aria-expanded={showLabelColorPicker}
                          aria-haspopup="true"
                          className={`nb-heavy-border flex size-6 cursor-pointer items-center justify-center text-white transition-all ${
                            showLabelColorPicker ||
                            (activeTier?.labelColor &&
                              !(LABEL_COLORS.some(
                                (c) => c.value === activeTier.labelColor,
                              )))
                              ? "scale-110 ring-2 ring-(--theme-accent-primary) ring-offset-1 ring-offset-(--theme-border)"
                              : "hover:scale-110"
                          }`}
                          style={{
                            background:
                              "conic-gradient(#f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)",
                          }}
                          title="Любой цвет текста"
                          aria-label="Любой цвет текста"
                        >
                          <Pipette size={12} />
                        </button>
                      </div>
                      {showLabelColorPicker && (
                        <ColorPickerPopover
                          currentColor={activeTier?.labelColor ?? "#ffffff"}
                          allowGradient={false}
                          onChangeColor={(color) =>
                            handleLabelColorChange(color)
                          }
                          onClose={() => setLabelColorPickerTierId(null)}
                          anchorRef={labelColorRef}
                        />
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Режим стрим */}
        {onToggleStreamMode && (
          <div className="border-t border-(--theme-accent-primary)/10 pt-2.5">
            <button
              onClick={onToggleStreamMode}
              className={isStreamMode ? primaryActionButtonClass : secondaryActionButtonClass}
            >
              <Monitor size={16} className={actionIconClass} />
              {isStreamMode ? "Выйти из стрима" : "Режим стрим"}
            </button>
          </div>
        )}

        <div className="mt-2.5 flex flex-col gap-2.5 border-t border-(--theme-accent-primary)/10 pt-2.5">
          {onTogglePublic && (
            <div className="flex items-center justify-between nb-heavy-border bg-(--theme-surface-4) p-3">
              <label
                htmlFor="public-access-switch"
                className="flex cursor-pointer items-center gap-2"
              >
                <Globe size={16} className="text-(--theme-accent-primary)" />
                <span className="nb-label-md">Публичный доступ</span>
              </label>
              <Switch
                id="public-access-switch"
                checked={isPublic}
                onCheckedChange={onTogglePublic}
                disabled={isTogglingPublic}
              />
            </div>
          )}

          {(shareUrl || onShareDraft) && (
            <div className="relative" ref={shareRef}>
              <button
                onClick={onShareDraft ?? (() => setShowSharePopover((v) => !v))}
                className={primaryActionButtonClass}
              >
                {copied ? (
                  <Check size={16} className={actionIconClass} />
                ) : (
                  <Share2 size={16} className={actionIconClass} />
                )}
                {copied ? "Скопировано" : "Поделиться"}
              </button>

              {showSharePopover && shareUrl && (
                <div className="absolute bottom-full left-0 right-0 mb-2 z-50 nb-heavy-border bg-(--theme-bg) p-3 shadow-(--theme-shadow)">
                  <div className="grid grid-cols-2 gap-2">
                    {/* Telegram */}
                    <button
                      type="button"
                      onClick={() => {
                        const t = title || "Тир-лист";
                        shareTo(getShareUrls({ url: shareUrl, title: t }).telegram);
                        setShowSharePopover(false);
                      }}
                      className="flex flex-col items-center gap-1 p-3 rounded hover:bg-white/10 transition-colors"
                      title="Telegram"
                    >
                      <svg viewBox="0 0 24 24" fill="currentColor" className="size-7 text-(--theme-accent-primary)">
                        <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0Zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635Z"/>
                      </svg>
                      <span className="text-xs uppercase font-bold text-(--theme-text-muted)">Telegram</span>
                    </button>

                    {/* VK */}
                    <button
                      type="button"
                      onClick={() => {
                        const t = title || "Тир-лист";
                        shareTo(getShareUrls({ url: shareUrl, title: t }).vk);
                        setShowSharePopover(false);
                      }}
                      className="flex flex-col items-center gap-1 p-3 rounded hover:bg-white/10 transition-colors"
                      title="VK"
                    >
                      <svg viewBox="0 0 24 24" fill="currentColor" className="size-7 text-(--theme-accent-primary)">
                        <path d="M11.7 18h1.4s.4-.05.6-.2c.2-.15.2-.45.2-.45s-.03-1.3.6-1.5c.6-.2 1.4 1.3 2.2 1.8.6.4 1 .3 1 .3l2.2-.03s1.15-.07.6-.95c-.04-.07-.3-.65-1.6-1.85-1.3-1.2-1.1-1 .45-3.15 1-1.3 1.4-2.1 1.2-2.45-.1-.25-.8-.2-.8-.2l-2.3.02s-.17-.02-.3.07c-.13.08-.2.23-.2.23s-.3.8-.7 1.5c-.8 1.4-1.1 1.5-1.25 1.4-.3-.2-.2-.85-.2-1.3 0-1.4.2-2-.4-2.15-.2-.07-.5-.1-.8-.1-1.2 0-2.2.75-2.2.75s-.45.25-.6.35c0 0-.07.03-.1.05h-.02v.02s0-.02-.02-.02c-.07-.07-.1-.1-.1-.1s-.6-.65-1-.9C9.5 6.3 8.9 6 8.9 6s-.75-.2-.4.3c.25.4.8 1.2 1.1 1.6.4.6.5.9.5.9s.2.35.1.65c-.15.4-.8 1.7-1.1 2-.2.2-.5.2-.7.15-.5-.1-1.1-.75-1.6-1.5C6.4 9.5 6 8.8 6 8.8s-.1-.25-.25-.35c-.2-.1-.5-.1-.5-.1l-2.2.02s-.33.01-.45.15c-.1.15 0 .45 0 .45s1.3 3.1 2.9 4.7c1.4 1.4 3 1.3 3 1.3h.7z"/>
                      </svg>
                      <span className="text-xs uppercase font-bold text-(--theme-text-muted)">VK</span>
                    </button>
                  </div>

                  {/* Copy link */}
                  <button
                    type="button"
                    onClick={() => {
                      copyLink(shareUrl);
                      setShowSharePopover(false);
                    }}
                    className="mt-2 flex w-full items-center justify-center gap-2 border-2 border-(--theme-accent-primary)/20 px-3 py-2 text-[11px] font-black uppercase tracking-wider text-(--theme-text-muted) transition-colors hover:bg-white/5"
                  >
                    <Copy size={14} className="text-(--theme-accent-primary)" />
                    {copied ? "Скопировано" : "Копировать ссылку"}
                  </button>
                </div>
              )}
            </div>
          )}

          <button
            onClick={onDownloadImage}
            className={primaryActionButtonClass}
          >
            <ImageDown size={16} className={actionIconClass} />
            Скачать тир-лист
          </button>

          {onRoast && (
            <button
              type="button"
              onClick={onRoast}
              className={`${secondaryActionButtonClass} border-amber-500/30 text-amber-400 hover:bg-amber-500/10 hover:border-amber-500/50 transition-colors`}
            >
              <Flame size={16} className={`${actionIconClass} text-amber-400`} />
              Прожарить тир-лист
            </button>
          )}
        </div>
      </div>

      {onSave && saveStatus && (
        <div
          data-testid="settings-sidebar-footer"
          className="mt-3 shrink-0 border-t-(--theme-border-width) border-(--theme-border) pt-3"
        >
          <SaveButton
            status={saveStatus}
            lastSaved={lastSaved ?? null}
            hasUnsavedChanges={hasUnsavedChanges ?? false}
            onSave={onSave}
          />
        </div>
      )}
    </aside>
  );
});
