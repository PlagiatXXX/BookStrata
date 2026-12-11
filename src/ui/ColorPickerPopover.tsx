import { useState, useRef, useEffect, useLayoutEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import { HexColorPicker } from "react-colorful";
import {
  buildLinearGradient,
  getPrimaryTierColor,
  parseGradientStops,
} from "@/utils/colorUtils";

interface ColorPickerPopoverProps {
  currentColor: string;
  onChangeColor: (color: string) => void;
  onClose: () => void;
  anchorRef?: React.RefObject<HTMLElement | null>;
  /** Показывать ли режим градиента (для цвета текста градиент не нужен) */
  allowGradient?: boolean;
}

/** Базовые цвета для быстрого выбора */
const PRESET_COLORS = [
  "#FF0000", // Красный
  "#FF69B4", // Розовый
  "#FFA500", // Оранжевый
  "#FFD700", // Жёлтый
  "#32CD32", // Зелёный
  "#00CED1", // Голубой
  "#1E90FF", // Синий
  "#9370DB", // Фиолетовый
  "#FFFFFF", // Белый
  "#808080", // Серый
  "#000000", // Чёрный
];

const MAX_STOPS = 3;
const MIN_STOPS = 2;
/** Цвет, добавляемый третьим стопом по умолчанию (как в TierColorControls) */
const DEFAULT_THIRD_STOP = "#22c55e";
/** Второй стоп, когда градиент собирают из обычного hex (как в TierColorControls) */
const DEFAULT_SECOND_STOP = "#f59e0b";

const POPOVER_WIDTH = 224;
const POPOVER_HEIGHT = 296;
const VIEWPORT_PADDING = 12;

/** Проверяет, является ли строка валидным hex-цветом (3 или 6 символов, без #) */
function isValidHex(str: string): boolean {
  return /^[0-9a-fA-F]{3}$|^[0-9a-fA-F]{6}$/.test(str);
}

/** Нормализует hex: расширяет 3 символа до 6, добавляет # */
function normalizeHex(hex: string): string {
  const cleaned = hex.replace(/[^0-9a-fA-F]/g, "");
  if (cleaned.length === 3) {
    return `#${cleaned
      .split("")
      .map((c) => c + c)
      .join("")
      .toUpperCase()}`;
  }
  return `#${cleaned.toUpperCase()}`;
}

export function ColorPickerPopover({
  currentColor,
  onChangeColor,
  onClose,
  anchorRef,
  allowGradient = true,
}: ColorPickerPopoverProps) {
  // Градиент в currentColor: колесо и HEX работают с основным (первым) стопом
  const initialStops = parseGradientStops(currentColor).slice(0, MAX_STOPS);
  const [stops, setStops] = useState<string[]>(initialStops);
  const [isGradient, setIsGradient] = useState(
    allowGradient && initialStops.length >= MIN_STOPS,
  );
  const [activeStopIndex, setActiveStopIndex] = useState(0);
  const [color, setColor] = useState(() =>
    getPrimaryTierColor(currentColor, currentColor),
  );
  const [hexInput, setHexInput] = useState(() =>
    getPrimaryTierColor(currentColor, currentColor)
      .replace("#", "")
      .toUpperCase(),
  );
  const popoverRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const updatePosition = () => {
      if (!popoverRef.current || !anchorRef?.current) return;
      const rect = anchorRef.current.getBoundingClientRect();

      let top = rect.top;
      if (top + POPOVER_HEIGHT > window.innerHeight - VIEWPORT_PADDING) {
        top = Math.max(
          VIEWPORT_PADDING,
          window.innerHeight - POPOVER_HEIGHT - VIEWPORT_PADDING,
        );
      }
      if (top < VIEWPORT_PADDING) {
        top = VIEWPORT_PADDING;
      }

      let left = rect.right + 8;
      if (left + POPOVER_WIDTH > window.innerWidth - VIEWPORT_PADDING) {
        const leftOption = rect.left - POPOVER_WIDTH - 8;
        if (leftOption >= VIEWPORT_PADDING) {
          left = leftOption;
        } else {
          left = Math.max(
            VIEWPORT_PADDING,
            window.innerWidth - POPOVER_WIDTH - VIEWPORT_PADDING,
          );
        }
      }

      popoverRef.current.style.top = `${top}px`;
      popoverRef.current.style.left = `${left}px`;
    };

    updatePosition();
    window.addEventListener("scroll", updatePosition, {
      capture: true,
      passive: true,
    });
    window.addEventListener("resize", updatePosition, { passive: true });
    return () => {
      window.removeEventListener("scroll", updatePosition, true);
      window.removeEventListener("resize", updatePosition);
    };
  }, [anchorRef]);

  // Закрытие по Escape и клику вне поповера и anchor
  useEffect(() => {
    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (popoverRef.current?.contains(target)) return;
      if (anchorRef?.current?.contains(target)) return;
      onClose();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose, anchorRef]);

  const applyStops = useCallback(
    (next: string[]) => {
      setStops(next);
      onChangeColor(buildLinearGradient(next));
    },
    [onChangeColor],
  );

  const applyToActive = useCallback(
    (newColor: string) => {
      if (isGradient) {
        applyStops(stops.map((s, i) => (i === activeStopIndex ? newColor : s)));
      } else {
        onChangeColor(newColor);
      }
    },
    [isGradient, stops, activeStopIndex, applyStops, onChangeColor],
  );

  // Применяем цвет сразу при выборе из круга
  const handlePickerChange = useCallback(
    (newColor: string) => {
      setColor(newColor);
      setHexInput(newColor.replace("#", "").toUpperCase());
      applyToActive(newColor);
    },
    [applyToActive],
  );

  // Применяем цвет из HEX-инпута
  const applyHex = useCallback(
    (raw: string) => {
      if (!isValidHex(raw)) return;
      const newColor = normalizeHex(raw);
      setColor(newColor);
      setHexInput(newColor.replace("#", ""));
      applyToActive(newColor);
    },
    [applyToActive],
  );

  const handleSelectStop = (index: number) => {
    setActiveStopIndex(index);
    const stop = stops[index];
    if (stop) {
      setColor(stop);
      setHexInput(stop.replace("#", "").toUpperCase());
    }
  };

  const handleToggleGradient = () => {
    if (!isGradient) {
      const next =
        stops.length >= MIN_STOPS
          ? stops
          : [getPrimaryTierColor(color, color).toLowerCase(), DEFAULT_SECOND_STOP];
      setStops(next);
      setActiveStopIndex(0);
      setIsGradient(true);
      onChangeColor(buildLinearGradient(next));
    } else {
      setIsGradient(false);
      const primary = (stops[0] ?? color).toLowerCase();
      setColor(primary);
      setHexInput(primary.replace("#", "").toUpperCase());
      onChangeColor(primary);
    }
  };

  const handleAddStop = () => {
    if (stops.length >= MAX_STOPS) return;
    const next = [...stops, DEFAULT_THIRD_STOP];
    applyStops(next);
    handleSelectStop(next.length - 1);
  };

  const handleRemoveStop = (index: number) => {
    if (stops.length <= MIN_STOPS) return;
    const next = stops.filter((_, i) => i !== index);
    applyStops(next);
    const nextActive =
      activeStopIndex >= next.length
        ? next.length - 1
        : activeStopIndex > index
          ? activeStopIndex - 1
          : activeStopIndex;
    setActiveStopIndex(nextActive);
    const stop = next[nextActive];
    if (stop) {
      setColor(stop);
      setHexInput(stop.replace("#", "").toUpperCase());
    }
  };

  // Debounce для автоматического применения HEX при вводе
  const hexTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleHexChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/[^0-9a-fA-F]/g, "").toUpperCase();
    setHexInput(raw);

    // Сбрасываем предыдущий таймер
    if (hexTimerRef.current) {
      clearTimeout(hexTimerRef.current);
    }

    // Если введён полный 6-символьный код — ставим debounce 300ms
    if (raw.length === 6) {
      hexTimerRef.current = setTimeout(() => {
        applyHex(raw);
      }, 300);
    }
  };

  // Очищаем таймер при размонтировании
  useEffect(() => {
    return () => {
      if (hexTimerRef.current) {
        clearTimeout(hexTimerRef.current);
      }
    };
  }, []);

  const handleHexSubmit = () => {
    if (hexTimerRef.current) {
      clearTimeout(hexTimerRef.current);
    }
    if (isValidHex(hexInput)) {
      applyHex(hexInput);
    } else {
      // Сброс на текущий цвет, если введён невалидный код
      setHexInput(color.replace("#", "").toUpperCase());
    }
  };

  const handleHexKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      handleHexSubmit();
    }
  };

  const handleSwatchPick = useCallback(
    (swatch: string) => {
      setColor(swatch);
      setHexInput(swatch.replace("#", "").toUpperCase());
      if (isGradient) {
        // В градиент-режиме пресет красит активный стоп и не закрывает поповер
        applyStops(stops.map((s, i) => (i === activeStopIndex ? swatch : s)));
        return;
      }
      onChangeColor(swatch);
      onClose();
    },
    [isGradient, stops, activeStopIndex, applyStops, onChangeColor, onClose],
  );

  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      ref={popoverRef}
      data-testid="color-picker-popover"
      className="nb-heavy-border fixed z-100 bg-white p-3 shadow-[4px_4px_0_0_#000000] text-gray-900 rounded-sm"
      style={{
        width: "220px",
      }}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Цветовой круг */}
      <div className="mb-3">
        <HexColorPicker
          color={color}
          onChange={handlePickerChange}
          style={{ width: "100%", height: "160px" }}
        />
      </div>

      {/* Текущий цвет + HEX-ввод */}
      <div className="mb-2 flex items-center gap-2">
        <div
          className="size-8 shrink-0 rounded border border-black"
          style={{
            background: isGradient ? buildLinearGradient(stops) : color,
          }}
        />
        <div className="flex flex-1 items-center gap-1">
          <span className="text-sm font-bold text-gray-500">#</span>
          <input
            value={hexInput}
            onChange={handleHexChange}
            onBlur={handleHexSubmit}
            onKeyDown={handleHexKeyDown}
            className="w-full border border-gray-300 bg-gray-50 px-1.5 py-1 text-xs font-mono uppercase text-gray-900 outline-none focus:border-black"
            placeholder="FF6B6B"
            maxLength={6}
            aria-label="HEX код цвета"
          />
        </div>
      </div>

      {/* Режим градиента: 2–3 стопа, колесо и HEX правят выбранный стоп */}
      {allowGradient && (
      <div className="mb-2">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            handleToggleGradient();
          }}
          aria-label="Режим градиента"
          aria-pressed={isGradient}
          className={`w-full cursor-pointer border px-2 py-1 text-xs font-bold uppercase tracking-wide outline-none focus-visible:ring-2 focus-visible:ring-black ${
            isGradient
              ? "border-black bg-black text-white"
              : "border-gray-300 bg-gray-50 text-gray-700 hover:border-black"
          }`}
        >
          Градиент
        </button>
        {isGradient && (
          <div className="mt-2 flex items-center gap-1">
            {stops.map((stop, i) => (
              <span key={i} className="relative inline-flex">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleSelectStop(i);
                  }}
                  aria-label={`Стоп ${i + 1} градиента`}
                  aria-pressed={i === activeStopIndex}
                  title={stop}
                  style={{ background: stop }}
                  className={`size-6 cursor-pointer border border-black outline-none focus-visible:ring-2 focus-visible:ring-black focus-visible:ring-offset-1 ${
                    i === activeStopIndex ? "ring-2 ring-cyan-400 ring-offset-1" : ""
                  }`}
                />
                {stops.length > MIN_STOPS && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleRemoveStop(i);
                    }}
                    aria-label={`Убрать стоп ${i + 1} градиента`}
                    className="absolute -top-1.5 -right-1.5 flex size-3.5 cursor-pointer items-center justify-center rounded-full border border-black bg-white text-[9px] leading-none text-gray-900 outline-none focus-visible:ring-2 focus-visible:ring-black"
                  >
                    ×
                  </button>
                )}
              </span>
            ))}
            {stops.length < MAX_STOPS && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleAddStop();
                }}
                aria-label="Добавить стоп градиента"
                className="flex size-6 cursor-pointer items-center justify-center border border-dashed border-gray-400 bg-gray-50 text-sm leading-none text-gray-700 outline-none hover:border-black focus-visible:ring-2 focus-visible:ring-black"
              >
                +
              </button>
            )}
          </div>
        )}
      </div>
      )}

      {/* Разделитель */}
      <div className="mb-2 border-t border-gray-200" />

      {/* Предустановленные цвета */}
      <div
        className="flex flex-wrap gap-1"
        role="group"
        aria-label="Основные цвета"
      >
        {PRESET_COLORS.map((swatch) => (
          <button
            key={swatch}
            onClick={(e) => {
              e.stopPropagation();
              handleSwatchPick(swatch);
            }}
            style={{ backgroundColor: swatch }}
            className={`size-5 cursor-pointer border border-black hover:scale-110 transition-transform focus-visible:ring-2 focus-visible:ring-black focus-visible:ring-offset-1 outline-none ${
              color.toLowerCase() === swatch.toLowerCase()
                ? "ring-2 ring-cyan-400 ring-offset-2"
                : ""
            }`}
            aria-label={`Выбрать цвет: ${swatch}`}
            title={swatch}
          />
        ))}
      </div>
    </div>,
    document.body,
  );
}
