import { useEffect, useRef, useState, type ReactNode } from "react";

function shouldShowImmediately(): boolean {
  if (typeof window === "undefined") return true;
  // В пререндере контент должен попасть в HTML видимым
  if ((window as Window & { __PRERENDER__?: boolean }).__PRERENDER__) return true;
  if (!("IntersectionObserver" in window)) return true;
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

/** Плавное появление при прокрутке (без зависимостей) */
export function Reveal({ children, className = "" }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(shouldShowImmediately);

  useEffect(() => {
    if (visible) return;
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          io.disconnect();
        }
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [visible]);

  return (
    <div ref={ref} className={`lp-rv${visible ? " is-in" : ""}${className ? ` ${className}` : ""}`}>
      {children}
    </div>
  );
}
