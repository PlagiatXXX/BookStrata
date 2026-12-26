import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import type { BookPageData } from "@/lib/bookApi";
import { pluralize } from "@/lib/plural";
import { RetryableImage } from "@/ui/RetryableImage";
import { proxyImageUrl } from "@/utils/imageProxy";

const INITIAL_COUNT = 3;
const occupations: Record<string, string> = {
  singer: "Певец", actor: "Актёр", financier: "Финансист",
  sportsman: "Спортсмен", writer: "Писатель", "tv-host": "Телеведущий",
  scientist: "Учёный", philosopher: "Философ", director: "Режиссёр",
  musician: "Музыкант", blogger: "Блогер",
};

type Recommendations = Pick<BookPageData, "collections" | "celebrities">;

function Card({ href, title, subtitle, image, focus }: {
  href: string;
  title: string;
  subtitle: string;
  image: string;
  focus?: string;
}) {
  return (
    <Link
      to={href}
      className="flex min-w-0 items-center gap-3 rounded-[16px] border border-(--bp-outline-variant)/60 bg-(--bp-surface-container)/60 p-3 transition-colors hover:border-(--bp-primary) focus-visible:outline-(--bp-primary)"
    >
      {image && (
        <RetryableImage
          key={image}
          src={proxyImageUrl(image)}
          alt=""
          loading="lazy"
          className={`size-14 shrink-0 object-cover ${focus ? "rounded-full" : "rounded-lg"}`}
          style={{ objectPosition: focus }}
          onError={(event) => { event.currentTarget.hidden = true; }}
        />
      )}
      <span className="flex min-w-0 flex-col gap-1 [overflow-wrap:anywhere]">
        <span className="bp-font-label text-sm font-bold leading-5 text-(--bp-on-surface)">{title}</span>
        {subtitle && (
          <span className="bp-font-body text-xs leading-4 text-(--bp-on-surface-variant)">{subtitle}</span>
        )}
      </span>
    </Link>
  );
}

function CardList<T>({ id, title, items, wide, renderCard }: {
  id: keyof Recommendations;
  title: string;
  items: T[];
  wide: boolean;
  renderCard: (item: T) => ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  if (!items.length) return null;
  const remaining = items.length - INITIAL_COUNT;
  const more = id === "collections"
    ? `Показать ещё ${remaining} ${pluralize(remaining, ["подборку", "подборки", "подборок"])}`
    : `Показать ещё ${remaining}`;

  return (
    <section id={id} aria-labelledby={`${id}-title`} className="flex min-w-0 scroll-mt-24 flex-col gap-3">
      <h2 id={`${id}-title`} className="bp-font-headline text-[22px] font-semibold leading-7 text-(--bp-on-surface)">
        {title}{" "}
        <span className="bp-font-mono text-[13px] font-semibold text-(--bp-primary) tabular-nums">
          {items.length}
        </span>
      </h2>
      <div id={`${id}-cards`} className={`grid grid-cols-1 gap-3 ${wide ? "md:grid-cols-3" : ""}`}>
        {(expanded ? items : items.slice(0, INITIAL_COUNT)).map(renderCard)}
      </div>
      {remaining > 0 && (
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={`${id}-cards`}
          className="self-center rounded-full border border-(--bp-outline-variant) px-4 py-2 bp-font-label text-xs font-bold text-(--bp-on-surface) transition-colors hover:border-(--bp-primary)"
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? "Свернуть" : more}
        </button>
      )}
    </section>
  );
}

export function BookRecommendations({ collections, celebrities }: Recommendations) {
  if (!collections.length && !celebrities.length) return null;
  const wide = !collections.length || !celebrities.length;
  return (
    <div className={`grid grid-cols-1 gap-5 pb-6 ${wide ? "" : "md:grid-cols-2"}`}>
      <CardList
        id="collections"
        title="В подборках"
        items={collections}
        wide={wide}
        renderCard={(item) => (
          <Card
            key={item.id}
            href={`/collections/${item.slug}`}
            title={item.title}
            image={item.coverImageUrl}
            subtitle={`${item.type === "literary" ? "Литературная подборка" : "Подборка редакции"} · ${item.booksCount} ${pluralize(item.booksCount, ["книга", "книги", "книг"])}`}
          />
        )}
      />
      <CardList
        id="celebrities"
        title="Кто рекомендует"
        items={celebrities}
        wide={wide}
        renderCard={(person) => (
          <Card
            key={person.id}
            href={`/celebrities/${person.slug}`}
            title={person.name}
            image={person.photoUrl}
            focus={`${person.focalX ?? 50}% ${person.focalY ?? 50}%`}
            subtitle={occupations[person.category] ?? (person.category === "other" ? "" : person.category)}
          />
        )}
      />
    </div>
  );
}
