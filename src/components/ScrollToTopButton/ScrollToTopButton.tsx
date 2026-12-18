import { useEffect, useState } from "react";
import { ArrowUp } from "lucide-react";
import "./ScrollToTopButton.css";

interface ScrollToTopButtonProps {
  /** Оформление под тему страницы: книга (Bento-токены) или лендинг (темы lp-*) */
  variant: "book" | "landing";
  /** Показывать после прокрутки на эту высоту (px) */
  threshold?: number;
}

/** Полупрозрачная плавающая кнопка «Наверх» слева снизу. */
export function ScrollToTopButton({
  variant,
  threshold = 360,
}: ScrollToTopButtonProps) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const onScroll = () => setVisible(window.scrollY > threshold);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [threshold]);

  const handleClick = () => {
    const reduceMotion =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
  };

  return (
    <button
      type="button"
      aria-label="Наверх"
      title="Наверх"
      onClick={handleClick}
      className={`stt-btn stt-btn--${variant} ${visible ? "is-visible" : ""}`}
    >
      <ArrowUp size={18} strokeWidth={2.2} aria-hidden="true" />
    </button>
  );
}
