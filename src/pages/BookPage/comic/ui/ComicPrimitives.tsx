import { useState, type ButtonHTMLAttributes, type ReactNode } from "react";

export interface ComicPanelProps {
  children: ReactNode;
  /** Якорь карточки на странице (например, fact-3) */
  id?: string;
  num?: number;
  tilt?: "a" | "b" | "nth" | "none";
  accent?: "magenta" | "yellow" | "violet" | "neutral";
  hoverable?: boolean;
  className?: string;
}

export function ComicPanel({
  children,
  id,
  num,
  tilt = "none",
  accent = "magenta",
  hoverable = true,
  className = "",
}: ComicPanelProps) {
  const accentClass =
    accent === "yellow"
      ? "bpc-panel--yellow"
      : accent === "violet"
        ? "bpc-panel--violet"
        : accent === "neutral"
          ? "bpc-panel--neutral"
          : "";

  const tiltClass =
    tilt === "a"
      ? "bpc-tilt-a"
      : tilt === "b"
        ? "bpc-tilt-b"
        : tilt === "nth"
          ? "bpc-tilt-nth"
          : "";

  return (
    <div
      id={id}
      className={`bpc-panel scroll-mt-24 ${accentClass} ${tiltClass} ${hoverable ? "bpc-panel-hover" : ""} p-[18px] ${className}`}
    >
      {num !== undefined && (
        <span className="bpc-panel-num bpc-font-comic" aria-hidden="true">
          {num}
        </span>
      )}
      {children}
    </div>
  );
}

export interface ComicStickerProps {
  children: ReactNode;
  color?: "yellow" | "magenta" | "violet";
  rotate?: number;
  className?: string;
}

export function ComicSticker({
  children,
  color = "yellow",
  rotate = -2,
  className = "",
}: ComicStickerProps) {
  const colorClass =
    color === "magenta"
      ? "bpc-sticker--magenta"
      : color === "violet"
        ? "bpc-sticker--violet"
        : "bpc-sticker--yellow";

  return (
    <span
      className={`bpc-sticker bpc-font-comic ${colorClass} ${className}`}
      style={{ transform: `rotate(${rotate}deg)` }}
    >
      {children}
    </span>
  );
}

export interface ComicButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "ghost" | "mini";
  children: ReactNode;
}

export function ComicButton({
  variant = "primary",
  children,
  className = "",
  type = "button",
  ...rest
}: ComicButtonProps) {
  const variantClass =
    variant === "ghost"
      ? "bpc-btn--ghost"
      : variant === "mini"
        ? "bpc-btn--mini"
        : "bpc-btn--primary";

  return (
    <button
      type={type}
      className={`bpc-btn bpc-font-comic ${variantClass} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

export interface SpeechBubbleProps {
  speaker?: string;
  text: string;
  className?: string;
}

export function SpeechBubble({ speaker, text, className = "" }: SpeechBubbleProps) {
  return (
    <div className={`bpc-bubble ${className}`}>
      {speaker && (
        <span className="italic font-semibold text-(--bpc-magenta) mr-1">
          {speaker}:
        </span>
      )}
      {text}
    </div>
  );
}

export interface StripedMeterProps {
  leftLabel: string;
  rightLabel: string;
  value: number;
  hot?: boolean;
}

export function StripedMeter({
  leftLabel,
  rightLabel,
  value,
  hot = true,
}: StripedMeterProps) {
  const clamped = Math.max(8, Math.min(100, value));
  return (
    <div className="mt-3">
      <div className="flex justify-between text-[10px] tracking-[0.12em] uppercase text-(--bpc-muted) mb-1.5">
        <span>{leftLabel}</span>
        <strong className="text-(--bpc-yellow) font-bold">{rightLabel}</strong>
      </div>
      <div className="bpc-meter-bar" role="presentation">
        <div
          className={hot ? "bpc-meter-fill--hot" : "bpc-meter-fill--cool"}
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
}

export interface ComicSectionTitleProps {
  kicker?: string;
  kickerColor?: "yellow" | "magenta" | "violet";
  title: string;
  sub?: string;
}

export function ComicSectionTitle({
  kicker,
  kickerColor = "yellow",
  title,
  sub,
}: ComicSectionTitleProps) {
  return (
    <div className="flex flex-wrap items-center gap-3 sm:gap-4 mb-4">
      {kicker && (
        <ComicSticker color={kickerColor} rotate={-2}>
          {kicker}
        </ComicSticker>
      )}
      <h2 className="bpc-font-comic bpc-shadow-h2 text-[22px] sm:text-[28px] md:text-[32px] text-white leading-tight">
        {title}
      </h2>
      {sub && (
        <p className="w-full text-[13px] text-(--bpc-muted) leading-relaxed">
          {sub}
        </p>
      )}
    </div>
  );
}

export interface SpoilerBoxProps {
  text: string;
  className?: string;
}

export function SpoilerBox({ text, className = "" }: SpoilerBoxProps) {
  const [open, setOpen] = useState(false);

  const toggle = () => setOpen((prev) => !prev);

  return (
    <div
      role="button"
      tabIndex={0}
      aria-expanded={open}
      aria-label={open ? "Скрыть спойлер" : "Показать спойлер"}
      onClick={toggle}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          toggle();
        }
      }}
      className={`bpc-spoiler ${open ? "open" : ""} ${className}`}
    >
      <span className="bpc-spoiler-tag bpc-font-comic">
        {open ? "Спойлер · открыт" : "Спойлер · жми"}
      </span>
      <div className="bpc-spoiler-txt">{text}</div>
    </div>
  );
}

export interface BurstBadgeProps {
  percent: number | null;
  caption?: string;
  sub?: string;
}

export function BurstBadge({
  percent,
  caption = "совпадение",
  sub,
}: BurstBadgeProps) {
  return (
    <div className="bpc-burst">
      <div className="px-4">
        <div className="bpc-font-comic text-[44px] sm:text-[54px] leading-none">
          {percent !== null ? percent : "?"}
          <small className="text-[20px] sm:text-[24px]">%</small>
        </div>
        <div className="bpc-font-comic text-[11px] sm:text-[12px] tracking-[0.12em] mt-1">
          {caption}
        </div>
        {sub && (
          <div className="text-[10px] font-bold text-[#7a5b12] mt-1 leading-tight">
            {sub}
          </div>
        )}
      </div>
    </div>
  );
}
