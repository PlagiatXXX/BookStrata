import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Icon } from "@/components/Icon";
import { RetryableImage } from "@/ui/RetryableImage";
import { proxyImageUrl } from "@/utils/imageProxy";
import { getTextColorForBackground } from "@/utils/colorUtils";
import { pluralize } from "@/lib/plural";
import type { BookPageTierList } from "@/lib/bookApi";

const INITIAL_VISIBLE = 3;
const STEP = 3;

interface BookTierListsSectionProps {
  tierLists: BookPageTierList[];
  /** Прокрутка к заголовку раздела при сворачивании (§9) */
  onCollapseScroll?: () => void;
}

function Stat({
  icon,
  value,
  label,
}: {
  icon: string;
  value: number;
  label: string;
}) {
  return (
    <span
      className="inline-flex items-center gap-1"
      aria-label={`${label}: ${value}`}
      title={`${label}: ${value}`}
    >
      <Icon name={icon} className="text-[15px]" />
      <span className="bp-font-mono text-[12px] font-semibold tabular-nums">
        {value}
      </span>
    </span>
  );
}

function TierListCard({ tierList }: { tierList: BookPageTierList }) {
  const badge = tierList.bookTier;
  const cover = tierList.coverImageUrl?.trim();

  return (
    <Link
      to={`/tier-lists/${tierList.slug || tierList.id}`}
      className="group flex h-full gap-3 rounded-[20px] border border-(--bp-outline-variant)/60 bg-(--bp-surface-container)/60 p-3 backdrop-blur-xl transition-colors hover:border-(--bp-primary) md:flex-col md:p-4"
    >
      <div
        aria-hidden="true"
        className="aspect-[4/3] w-[152px] shrink-0 self-start overflow-hidden rounded-[14px] border border-(--bp-outline-variant)/50 bg-(--bp-surface-container-low) md:w-full"
      >
        {cover && (
          <RetryableImage
            key={cover}
            src={proxyImageUrl(cover)}
            alt=""
            className="h-full w-full object-cover"
            loading="lazy"
            onError={(event) => { event.currentTarget.hidden = true; }}
          />
        )}
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="min-w-0">
          <div className="bp-font-label line-clamp-2 text-[14px] font-bold leading-5 text-(--bp-on-surface) transition-colors group-hover:text-(--bp-primary)">
            {tierList.title}
          </div>
          <div className="mt-0.5 truncate bp-font-body text-[12px] text-(--bp-on-surface-variant)">
            @{tierList.authorUsername}
          </div>
        </div>

        {/* Ряд, в который поставлена именно эта книга, с цветом из тир-листа */}
        {badge ? (
          <span
            className="inline-flex w-fit max-w-full items-center rounded-full px-2.5 py-0.5 bp-font-label text-[11px] font-bold leading-4"
            style={{
              backgroundColor: badge.color,
              color: getTextColorForBackground(badge.color),
            }}
          >
            <span className="truncate">{badge.title}</span>
          </span>
        ) : (
          <span className="inline-flex w-fit items-center rounded-full border border-(--bp-outline-variant) bg-(--bp-surface-container-low) px-2.5 py-0.5 bp-font-label text-[11px] font-bold leading-4 text-(--bp-on-surface-variant)">
            Без ряда
          </span>
        )}

        <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-1">
          <Stat icon="favorite" value={tierList.likesCount} label="Лайков" />
          {typeof tierList.commentsCount === "number" && (
            <Stat
              icon="chat_bubble"
              value={tierList.commentsCount}
              label="Комментариев"
            />
          )}
          <Stat icon="menu_book" value={tierList.booksCount} label="Книг" />
        </div>
      </div>
    </Link>
  );
}

/**
 * §9: «Встречается в тир-листах» — самостоятельный раздел.
 * Сначала три карточки; кнопка раскрывает по три, «Свернуть» возвращает
 * первые три и прокручивает к заголовку. Пустой раздел не рендерится.
 */
export function BookTierListsSection({
  tierLists,
  onCollapseScroll,
}: BookTierListsSectionProps) {
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE);
  const headingRef = useRef<HTMLHeadingElement>(null);

  const total = tierLists.length;
  const visible = tierLists.slice(0, visibleCount);
  const remaining = Math.max(0, total - visibleCount);
  const nextCount = Math.min(STEP, remaining);
  const expanded = visibleCount > INITIAL_VISIBLE;

  const showMore = () =>
    setVisibleCount((count) => Math.min(total, count + STEP));

  const collapse = () => {
    setVisibleCount(INITIAL_VISIBLE);
    onCollapseScroll?.();
    headingRef.current?.focus({ preventScroll: true });
  };

  return (
    <section
      id="tier-lists"
      aria-labelledby="tier-lists-title"
      className="flex scroll-mt-24 flex-col gap-4"
    >
      <h2
        ref={headingRef}
        id="tier-lists-title"
        tabIndex={-1}
        className="bp-font-headline text-[24px] font-semibold leading-[30px] text-(--bp-on-surface) outline-none md:text-[28px] md:leading-[34px]"
      >
        Встречается в тир-листах{" "}
        <span className="ml-0.5 bp-font-mono text-[13px] font-semibold text-(--bp-primary) tabular-nums">
          {total}
        </span>
      </h2>

      <div
        id="tier-lists-grid"
        className="grid grid-cols-1 gap-3 md:grid-cols-3"
      >
        {visible.map((tierList) => (
          <TierListCard key={tierList.id} tierList={tierList} />
        ))}
      </div>

      {total > INITIAL_VISIBLE && (
        <div className="flex flex-col items-center gap-2">
          <p
            className="bp-font-body text-[12px] text-(--bp-on-surface-variant)"
            aria-live="polite"
          >
            Показано {visibleCount} из {total}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {remaining > 0 && (
              <button
                type="button"
                onClick={showMore}
                aria-controls="tier-lists-grid"
                className="rounded-full border border-(--bp-primary) bg-(--bp-primary) px-4 py-2 bp-font-label text-[12px] font-bold text-(--bp-on-primary) transition-colors hover:bg-(--bp-primary)/90"
              >
                Показать ещё {nextCount}{" "}
                {pluralize(nextCount, [
                  "тир-лист",
                  "тир-листа",
                  "тир-листов",
                ])}
              </button>
            )}
            {expanded && (
              <button
                type="button"
                onClick={collapse}
                aria-controls="tier-lists-grid"
                className="rounded-full border border-(--bp-outline-variant) px-4 py-2 bp-font-label text-[12px] font-bold text-(--bp-on-surface) transition-colors hover:border-(--bp-primary)"
              >
                Свернуть
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
