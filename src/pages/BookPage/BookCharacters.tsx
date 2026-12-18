// src/pages/BookPage/BookCharacters.tsx
// Секция «Ключевые герои» на странице книги (Nocturne Editorial Bento).
// Все карточки остаются в DOM (скрываются через hidden) для корректного SEO-пререндера.
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { BookCharacterView, CharacterRole } from "@/lib/bookApi";
import { rememberBookReturnScroll } from "@/utils/bookNavigation";
import { CharacterSpoiler } from "./CharacterSpoiler";

export interface BookCharactersProps {
  characters: BookCharacterView[];
}

const INITIAL_VISIBLE_COUNT = 6;

const ROLE_META: Record<
  CharacterRole,
  { label: string; badgeClass: string; avatarClass: string }
> = {
  protagonist: {
    label: "Главный герой",
    badgeClass: "text-(--bp-primary)",
    avatarClass:
      "bg-(--bp-primary-container) text-(--bp-on-primary-container)",
  },
  antagonist: {
    label: "Антагонист",
    badgeClass: "text-(--bp-error)",
    avatarClass:
      "bg-(--bp-surface-container-high) text-(--bp-error)",
  },
  supporting: {
    label: "Ключевой",
    badgeClass: "text-(--bp-tertiary)",
    avatarClass:
      "bg-(--bp-tertiary-container) text-(--bp-on-tertiary-container)",
  },
  minor: {
    label: "Второстепенный",
    badgeClass: "text-(--bp-on-surface-variant)",
    avatarClass:
      "bg-(--bp-surface-container-high) text-(--bp-on-surface-variant)",
  },
};

const ROLE_ORDER: CharacterRole[] = [
  "protagonist",
  "antagonist",
  "supporting",
  "minor",
];

/** Цветовые схемы тегов-характеристик (по кругу, до 4 видимых тегов) */
const TRAIT_STYLES = [
  "border-(--bp-primary)/35 bg-(--bp-primary)/12 text-(--bp-primary)",
  "border-(--bp-tertiary)/35 bg-(--bp-tertiary)/12 text-(--bp-tertiary)",
  "border-(--bp-success)/35 bg-(--bp-success)/12 text-(--bp-success)",
  "border-(--bp-warning)/35 bg-(--bp-warning)/12 text-(--bp-warning)",
  "border-(--bp-error)/35 bg-(--bp-error)/12 text-(--bp-error)",
  "border-(--bp-secondary)/35 bg-(--bp-secondary)/12 text-(--bp-secondary)",
];

function getInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length === 1) return words[0].slice(0, 1).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

/** Делит описание героя на короткую вводку (спичбабл) и детали под спойлер-шторкой. */
function splitSummaryForSpoiler(summary: string): {
  lead: string | null;
  spoiler: string;
} {
  const trimmed = summary.trim();
  const match = trimmed.match(/^(.+?[.!?…])\s+(.+)$/s);
  if (match && match[1].length <= 150 && match[2].length >= 20) {
    return { lead: match[1], spoiler: match[2] };
  }
  return { lead: null, spoiler: trimmed };
}

export function BookCharacters({ characters }: BookCharactersProps) {
  const [roleFilter, setRoleFilter] = useState<CharacterRole | "all">("all");
  const [expanded, setExpanded] = useState(false);
  const [highlightTarget, setHighlightTarget] = useState<{
    id: number;
    seq: number;
  } | null>(null);

  useEffect(() => {
    if (!highlightTarget) return;
    const el = document.getElementById(`character-${highlightTarget.id}`);
    el?.scrollIntoView({ behavior: "smooth", block: "center" });

    const timer = window.setTimeout(() => {
      setHighlightTarget((prev) =>
        prev?.seq === highlightTarget.seq ? null : prev,
      );
    }, 2200);

    return () => window.clearTimeout(timer);
  }, [highlightTarget]);

  if (characters.length === 0) {
    return null;
  }

  const showFilters = characters.length >= INITIAL_VISIBLE_COUNT;
  const hasCollapsedExtra =
    characters.length > INITIAL_VISIBLE_COUNT &&
    !expanded &&
    roleFilter === "all";

  const roleCounts = ROLE_ORDER.reduce<Partial<Record<CharacterRole, number>>>(
    (acc, role) => {
      const count = characters.filter((c) => c.role === role).length;
      if (count > 0) acc[role] = count;
      return acc;
    },
    {},
  );

  const jumpToCharacter = (targetCharacterId: number) => {
    setRoleFilter("all");
    setExpanded(true);
    setHighlightTarget((prev) => ({
      id: targetCharacterId,
      seq: (prev?.seq ?? 0) + 1,
    }));
  };

  return (
    <section
      id="characters"
      aria-label="Ключевые герои"
      className="flex flex-col gap-4 md:gap-5"
    >
      <div className="flex flex-col gap-4 border-b border-(--bp-outline-variant)/60 pb-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="bp-font-headline text-[28px] font-bold leading-[34px] text-(--bp-on-surface)">
            Ключевые герои
          </h2>
          <p className="bp-font-body text-[14px] leading-[20px] text-(--bp-on-surface-variant)">
            Фильтруйте по ролям и переходите по связям между персонажами
          </p>
        </div>

        {showFilters && (
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Фильтр по ролям персонажей"
          >
            <button
              type="button"
              aria-pressed={roleFilter === "all"}
              onClick={() => setRoleFilter("all")}
              className={`whitespace-nowrap rounded-full px-3 py-1.5 bp-font-label text-[12px] font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--bp-primary) ${
                roleFilter === "all"
                  ? "bg-(--bp-primary) text-(--bp-on-primary)"
                  : "border border-(--bp-outline-variant) bg-(--bp-surface-container) text-(--bp-on-surface-variant) hover:text-(--bp-on-surface)"
              }`}
            >
              Все ({characters.length})
            </button>

            {ROLE_ORDER.map((role) => {
              const count = roleCounts[role];
              if (!count) return null;
              const active = roleFilter === role;
              return (
                <button
                  key={role}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setRoleFilter(role)}
                  className={`whitespace-nowrap rounded-full px-3 py-1.5 bp-font-label text-[12px] font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--bp-primary) ${
                    active
                      ? "bg-(--bp-primary) text-(--bp-on-primary)"
                      : "border border-(--bp-outline-variant) bg-(--bp-surface-container) text-(--bp-on-surface-variant) hover:text-(--bp-on-surface)"
                  }`}
                >
                  {ROLE_META[role].label} ({count})
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 md:gap-5 lg:grid-cols-3">
        {characters.map((char, index) => {
          const roleMeta = ROLE_META[char.role] ?? ROLE_META.minor;
          const matchesRole =
            roleFilter === "all" || char.role === roleFilter;
          const hiddenByCollapse =
            roleFilter === "all" &&
            !expanded &&
            index >= INITIAL_VISIBLE_COUNT;
          const isHidden = !matchesRole || hiddenByCollapse;
          const isHighlighted = highlightTarget?.id === char.characterId;
          const visibleTraits = char.traits.slice(0, 4);
          const summaryParts = char.summary
            ? splitSummaryForSpoiler(char.summary)
            : null;
          const quoteText = char.quote?.trim() || summaryParts?.lead || null;
          const spoilerText = char.quote?.trim()
            ? char.summary
            : (summaryParts?.spoiler ?? char.summary);

          return (
            <article
              key={char.id}
              id={`character-${char.characterId}`}
              hidden={isHidden}
              data-highlighted={isHighlighted ? "true" : undefined}
              className={
                isHidden
                  ? "hidden"
                  : `bp-hero-highlight-target min-w-0 rounded-[24px] border bg-(--bp-surface-container)/60 p-5 backdrop-blur-xl transition-colors ${
                      isHighlighted
                        ? "bp-hero-highlight border-(--bp-primary)"
                        : "border-(--bp-outline-variant)/60 hover:border-(--bp-primary)/40"
                    }`
              }
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <span
                    className={`bp-font-label text-[12px] font-bold uppercase tracking-[0.04em] ${roleMeta.badgeClass}`}
                  >
                    {roleMeta.label}
                  </span>
                  <h3 className="mt-0.5 bp-font-title text-[20px] font-bold leading-7 text-(--bp-on-surface) wrap-break-word">
                    {char.name}
                  </h3>
                  {char.aliases.length > 0 && (
                    <span className="bp-font-body text-[13px] leading-[18px] text-(--bp-on-surface-variant) wrap-break-word">
                      Также: {char.aliases.join(", ")}
                    </span>
                  )}
                </div>
                <span
                  aria-hidden="true"
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] bp-font-label text-[12px] font-bold ${roleMeta.avatarClass}`}
                >
                  {getInitials(char.name)}
                </span>
              </div>

              <div className="mt-3 flex flex-col gap-3">
                {quoteText && (
                  <blockquote className="bp-speech-bubble rounded-[16px] border-l-2 border-(--bp-primary) bg-(--bp-surface-container-low)/80 px-3 py-2 bp-font-body text-[15px] italic leading-[23px] text-(--bp-on-surface)">
                    {quoteText.startsWith("«") ? quoteText : `«${quoteText}»`}
                  </blockquote>
                )}

                {visibleTraits.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {visibleTraits.map((trait, idx) => (
                      <span
                        key={`${trait}-${idx}`}
                        className={`rounded-full border px-2.5 py-0.5 bp-font-label text-[12px] font-bold wrap-break-word ${TRAIT_STYLES[idx % TRAIT_STYLES.length]}`}
                      >
                        {trait}
                      </span>
                    ))}
                  </div>
                )}

                {spoilerText && <CharacterSpoiler text={spoilerText} />}
              </div>

              {(char.relations.length > 0 || char.otherBooks.length > 0) && (
                <div className="mt-auto flex flex-col gap-1 border-t border-(--bp-outline-variant)/60 pt-2.5 text-[13px] leading-[18px] text-(--bp-on-surface-variant)">
                  {char.relations.length > 0 && (
                    <div className="flex flex-col gap-1">
                      <span>Связи:</span>
                      <div className="flex flex-col gap-1">
                        {char.relations.map((rel, relIdx) => (
                          <span
                            key={`${rel.targetCharacterId}-${rel.label}-${relIdx}`}
                            className="inline-flex flex-wrap items-center gap-1 wrap-break-word"
                          >
                            <span>{rel.label}:</span>
                            <button
                              type="button"
                              onClick={() =>
                                jumpToCharacter(rel.targetCharacterId)
                              }
                              className="text-left text-(--bp-primary) hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--bp-primary)"
                            >
                              {rel.targetName}
                            </button>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {char.otherBooks.length > 0 && (
                    <div className="wrap-break-word">
                      <span>Также в книгах: </span>
                      {char.otherBooks.map((ob, idx) => (
                        <span key={ob.id}>
                          {idx > 0 && ", "}
                          <Link
                            to={`/books/${ob.slug}`}
                            onClick={rememberBookReturnScroll}
                            className="text-(--bp-on-surface) hover:text-(--bp-primary) hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--bp-primary) rounded-xs"
                          >
                            {ob.title}
                          </Link>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </div>

      {hasCollapsedExtra && (
        <div className="mt-2 flex justify-center">
          <button
            type="button"
            onClick={() => setExpanded(true)}
            className="whitespace-nowrap rounded-[12px] border border-(--bp-primary)/40 bg-(--bp-primary)/10 px-5 py-2.5 bp-font-label text-[12px] font-bold text-(--bp-primary) transition-colors hover:bg-(--bp-primary)/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--bp-primary)"
          >
            Показать всех героев ({characters.length})
          </button>
        </div>
      )}
    </section>
  );
}
