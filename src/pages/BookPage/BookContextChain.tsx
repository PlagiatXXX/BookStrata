// src/pages/BookPage/BookContextChain.tsx
// «За страницами книги» (§1.4): узлы в одну строку с бегущей пунктирной линией,
// выбор узла и панель деталей с источниками под ними. Первый факт рубрики
// живёт в hero (§9.2), поэтому сюда приходит уже без него.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import type { BookContextChainItem } from "@/lib/bookApi";
import { ContextSources } from "./ContextSources";
import { FactShareButton } from "./FactShareButton";
import { factAnchor } from "./factLinks";

interface BookContextChainProps {
  items: BookContextChainItem[];
  /** Номер первого факта в этом блоке (первый факт страницы живёт в hero) */
  firstFactNumber?: number;
}

export function BookContextChain({
  items,
  firstFactNumber = 2,
}: BookContextChainProps) {
  const valid = useMemo(
    () =>
      items.filter(
        (i) => i && typeof i.icon === "string" && i.icon && i.title && i.text,
      ),
    [items],
  );
  const [activeIdx, setActiveIdx] = useState(0);
  const [detailOffset, setDetailOffset] = useState(0);
  const detailWrapRef = useRef<HTMLDivElement>(null);
  const detailProbeRef = useRef<HTMLDivElement>(null);
  const nodeRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const safeIdx = activeIdx >= 0 && activeIdx < valid.length ? activeIdx : 0;

  // Длинная заметка не растягивается на всю карточку: на планшете и десктопе
  // она привязывается к иконке выбранного узла (слева или справа, чтобы не выйти
  // за пределы карточки), а на мобильном занимает всю доступную ширину.
  useLayoutEffect(() => {
    if (valid.length === 0) return;

    const update = () => {
      const wrap = detailWrapRef.current;
      const probe = detailProbeRef.current;
      const activeButton = nodeRefs.current[safeIdx];
      if (!wrap || !probe || !activeButton) {
        setDetailOffset(0);
        return;
      }

      const containerWidth = wrap.clientWidth;
      const iconEl =
        activeButton.querySelector<HTMLElement>("[data-context-icon]") ??
        activeButton;
      const iconRect = iconEl.getBoundingClientRect();
      const isCompact =
        typeof window.matchMedia === "function" &&
        window.matchMedia("(max-width: 767px)").matches;

      if (isCompact || containerWidth <= 0 || iconRect.width <= 0) {
        setDetailOffset(0);
        return;
      }

      const wrapRect = wrap.getBoundingClientRect();
      const iconLeft = iconRect.left - wrapRect.left;
      const iconRight = iconRect.right - wrapRect.left;
      const iconCenter = iconLeft + iconRect.width / 2;
      const panelWidth = Math.min(
        containerWidth,
        probe.getBoundingClientRect().width || containerWidth,
      );

      let next: number;
      if (iconLeft + panelWidth <= containerWidth) {
        next = iconLeft;
      } else if (iconRight - panelWidth >= 0) {
        next = iconRight - panelWidth;
      } else {
        next = Math.min(
          Math.max(0, iconCenter - panelWidth / 2),
          containerWidth - panelWidth,
        );
      }
      setDetailOffset(Math.round(next));
    };

    update();
    window.addEventListener("resize", update);
    const observer =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(update) : null;
    if (observer && detailWrapRef.current) observer.observe(detailWrapRef.current);
    return () => {
      window.removeEventListener("resize", update);
      observer?.disconnect();
    };
  }, [safeIdx, valid.length]);

  // Прямая ссылка на факт (#fact-N) открывает нужный узел, а не начало страницы
  useEffect(() => {
    const syncFromHash = () => {
      const hash = window.location.hash.replace(/^#/, "");
      if (!hash) return;
      const index = valid.findIndex(
        (_, i) => factAnchor(firstFactNumber + i) === hash,
      );
      if (index >= 0) setActiveIdx(index);
    };
    syncFromHash();
    window.addEventListener("hashchange", syncFromHash);
    return () => window.removeEventListener("hashchange", syncFromHash);
  }, [valid, firstFactNumber]);

  if (valid.length === 0) return null;

  return (
    <section
      aria-labelledby="book-context-heading"
      className="flex flex-col gap-3.5 rounded-[24px] border border-(--bp-outline-variant)/60 bg-(--bp-surface-container)/60 p-4 backdrop-blur-xl md:gap-5 md:p-6"
    >
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2
            id="book-context-heading"
            className="bp-font-headline text-[28px] font-semibold leading-[34px] text-(--bp-on-surface)"
          >
            За страницами книги
          </h2>
          <p className="hidden bp-font-body text-[14px] leading-[20px] text-(--bp-on-surface-variant) md:block">
            История создания, неожиданные детали и скрытые связи
          </p>
        </div>
        <span className="bp-font-mono text-[12px] font-semibold text-(--bp-primary)">
          {valid.length}{" "}
          {valid.length === 1 ? "факт" : valid.length < 5 ? "факта" : "фактов"}
        </span>
      </div>

      <div className="relative flex flex-nowrap items-start gap-2 overflow-x-auto pb-1 md:gap-4 md:overflow-visible">
        {/* Бегущая пунктирная линия под узлами */}
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute left-0 top-5 z-0 h-1 w-full -translate-y-1/2 md:top-6"
          preserveAspectRatio="none"
        >
          <line
            className="bp-connecting-line"
            x1="12%"
            y1="2"
            x2="88%"
            y2="2"
            stroke="var(--bp-primary)"
            strokeOpacity="0.45"
            strokeWidth="2"
          />
        </svg>

        {valid.map((item, idx) => {
          const isActive = idx === safeIdx;
          return (
            <button
              key={idx}
              ref={(el) => {
                nodeRefs.current[idx] = el;
              }}
              type="button"
              aria-label={item.title}
              aria-pressed={isActive}
              onClick={() => setActiveIdx(idx)}
              className={`relative z-10 flex min-w-[72px] flex-1 flex-col items-center gap-2 rounded-[12px] text-center bp-font-label text-[12px] font-bold leading-4 transition-colors md:text-[13px] ${
                isActive
                  ? "text-(--bp-on-surface)"
                  : "text-(--bp-on-surface-variant) hover:text-(--bp-on-surface)"
              }`}
            >
              <span
                data-context-icon
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-all duration-300 md:h-12 md:w-12 ${
                  isActive
                    ? "bg-(--bp-primary) text-(--bp-on-primary) shadow-[0_0_20px_rgba(244,177,131,0.35)]"
                    : "border border-(--bp-outline-variant) bg-(--bp-surface-container-high) text-(--bp-on-surface) hover:border-(--bp-primary)/60"
                }`}
              >
                <Icon name={item.icon} className="text-[22px]" />
              </span>
              <span className="max-w-[110px] md:max-w-none">{item.title}</span>
            </button>
          );
        })}
      </div>

      <div ref={detailWrapRef} className="relative">
        <div
          ref={detailProbeRef}
          aria-hidden="true"
          className="pointer-events-none invisible absolute inset-x-0 top-0 h-0 max-w-[78ch]"
        />
        {valid.map((item, idx) => (
          <div
            key={`detail-${idx}`}
            hidden={idx !== safeIdx}
            style={{ marginLeft: detailOffset }}
            id={factAnchor(firstFactNumber + idx)}
            className="bp-context-detail flex scroll-mt-24 flex-col gap-1 rounded-[16px] border border-(--bp-primary)/40 bg-(--bp-surface-container-low)/80 p-4 max-w-[78ch]"
          >
            <h3 className="bp-font-title text-[16px] font-bold leading-6 text-(--bp-primary)">
              {item.title}
            </h3>
            <p className="bp-font-body text-[15px] leading-[22px] text-(--bp-on-surface-variant)">
              {item.text}
            </p>
            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
              <ContextSources sources={item.sources} />
              <FactShareButton
                factNumber={firstFactNumber + idx}
                anchorId={factAnchor(firstFactNumber + idx)}
              />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
