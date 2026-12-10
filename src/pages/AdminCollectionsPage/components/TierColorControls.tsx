import { useState } from "react";
import { HexColorPicker } from "react-colorful";
import { Plus, Trash2 } from "lucide-react";
import {
  buildLinearGradient,
  getPrimaryTierColor,
  getTextColorForBackground,
  parseGradientStops,
} from "@/utils/colorUtils";

interface TierColorControlsProps {
  /** Текущий цвет уровня: hex или linear-gradient(...) */
  value: string;
  /** Название уровня — для живого превью плашки */
  label: string;
  onChange: (color: string) => void;
}

const MAX_STOPS = 3;
const MIN_STOPS = 2;
/** Цвет, добавляемый третьим стопом по умолчанию */
const DEFAULT_THIRD_STOP = "#22c55e";
/** Простой запасной второй цвет, когда градиент собирают из обычного hex */
const DEFAULT_SECOND_STOP = "#f59e0b";

function initialStops(value: string): string[] {
  const parsed = parseGradientStops(value);
  if (parsed.length >= MIN_STOPS) return parsed.slice(0, MAX_STOPS);
  return [getPrimaryTierColor(value), DEFAULT_SECOND_STOP];
}

function isValidHex(raw: string): boolean {
  return /^[0-9a-fA-F]{6}$/.test(raw);
}

/**
 * Контролы цвета уровня коллекции в админке: колесо палитры на виду (как в
 * пикере редактора тир-листов), любой цвет крутится вручную.
 * Колесо редактирует либо обычный цвет, либо выбранный стоп градиента (2–3 стопа).
 */
export function TierColorControls({ value, label, onChange }: TierColorControlsProps) {
  const [isGradientOpen, setIsGradientOpen] = useState(false);
  const [stops, setStops] = useState<string[]>(() => initialStops(value));
  /** Какой стоп сейчас крутит колесо; null — обычный цвет уровня */
  const [activeStopIndex, setActiveStopIndex] = useState<number | null>(null);

  const applyStops = (next: string[]) => {
    setStops(next);
    onChange(buildLinearGradient(next));
  };

  const handleToggleGradient = () => {
    if (!isGradientOpen) {
      const next = initialStops(value);
      setStops(next);
      setActiveStopIndex(0);
      onChange(buildLinearGradient(next));
    } else {
      setActiveStopIndex(null);
    }
    setIsGradientOpen((open) => !open);
  };

  const handleAddStop = () => {
    if (stops.length >= MAX_STOPS) return;
    applyStops([...stops, DEFAULT_THIRD_STOP]);
  };

  const handleRemoveStop = (index: number) => {
    if (stops.length <= MIN_STOPS) return;
    const next = stops.filter((_, i) => i !== index);
    applyStops(next);
    if (activeStopIndex !== null && activeStopIndex >= next.length) {
      setActiveStopIndex(next.length - 1);
    } else if (activeStopIndex !== null && index < activeStopIndex) {
      setActiveStopIndex(activeStopIndex - 1);
    }
  };

  const activeColor =
    activeStopIndex !== null
      ? (stops[activeStopIndex] ?? getPrimaryTierColor(value))
      : // В обычном режиме колесо показывает основной цвет (для градиента — первый стоп)
        getPrimaryTierColor(value);

  const handleWheelChange = (color: string) => {
    if (activeStopIndex !== null) {
      applyStops(stops.map((s, i) => (i === activeStopIndex ? color : s)));
    } else {
      onChange(color);
    }
  };

  const handleHexChange = (raw: string) => {
    const cleaned = raw.replace(/^#/, "");
    if (!isValidHex(cleaned)) return;
    handleWheelChange(`#${cleaned.toLowerCase()}`);
  };

  return (
    <div className="tier-color-controls">
      {/* Живое превью плашки уровня */}
      <div
        className="tier-color-controls-preview"
        style={{
          background: value || undefined,
          color: getTextColorForBackground(value || "#f59e0b") === "black" ? "#000" : "#fff",
        }}
        title={value}
      >
        {label || "Уровень"}
      </div>

      {/* Колесо палитры — всегда на виду, крутится вручную */}
      <div className="tier-color-controls-wheel">
        <HexColorPicker
          color={activeColor}
          onChange={handleWheelChange}
          style={{ width: "100%", height: "110px" }}
        />
        <div className="tier-color-controls-hex-row">
          <span>#</span>
          <input
            value={activeColor.replace("#", "").toUpperCase()}
            onChange={(e) => handleHexChange(e.target.value)}
            maxLength={7}
            aria-label="HEX код цвета"
            className="tier-color-controls-main-hex"
          />
          <span className="tier-color-controls-target">
            {activeStopIndex !== null
              ? `стоп ${activeStopIndex + 1} градиента`
              : "цвет уровня"}
          </span>
        </div>
      </div>

      <div className="tier-color-controls-actions">
        <button
          type="button"
          className="tier-color-controls-action-btn"
          onClick={handleToggleGradient}
          aria-expanded={isGradientOpen}
        >
          Градиент
        </button>
      </div>

      {isGradientOpen && (
        <div className="tier-color-controls-stops">
          {stops.map((stop, index) => (
            <div key={index} className="tier-color-controls-stop">
              <button
                type="button"
                className={`tier-color-controls-stop-swatch ${activeStopIndex === index ? "active" : ""}`}
                style={{ background: stop }}
                onClick={() => setActiveStopIndex(index)}
                aria-label={`Цвет градиента ${index + 1}`}
                title="Крутить этот цвет колесом выше"
              />
              <input
                type="text"
                value={stop.toUpperCase()}
                onChange={(e) => {
                  const hex = e.target.value.trim();
                  if (/^#[0-9a-fA-F]{6}$/.test(hex)) {
                    applyStops(stops.map((s, i) => (i === index ? hex : s)));
                  }
                }}
                aria-label={`HEX градиента ${index + 1}`}
                className="tier-color-controls-stop-hex"
              />
              {stops.length > MIN_STOPS && (
                <button
                  type="button"
                  className="tier-color-controls-stop-remove"
                  onClick={() => handleRemoveStop(index)}
                  title="Убрать цвет"
                  aria-label="Убрать цвет"
                >
                  <Trash2 size={12} />
                </button>
              )}
            </div>
          ))}
          {stops.length < MAX_STOPS && (
            <button
              type="button"
              className="tier-color-controls-add-stop"
              onClick={handleAddStop}
            >
              <Plus size={12} />
              Добавить цвет
            </button>
          )}
        </div>
      )}
    </div>
  );
}
