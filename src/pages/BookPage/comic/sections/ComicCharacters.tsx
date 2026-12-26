import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { BookCharacterView, CharacterRole } from "@/lib/bookApi";
import { rememberBookReturnScroll } from "@/utils/bookNavigation";
import {
  ComicButton,
  ComicSectionTitle,
  ComicSticker,
  SpeechBubble,
  SpoilerBox,
} from "../ui/ComicPrimitives";

interface ComicCharactersProps {
  characters: BookCharacterView[];
}

const INITIAL_VISIBLE_COUNT = 6;

const ROLE_ORDER: CharacterRole[] = [
  "protagonist",
  "antagonist",
  "supporting",
  "minor",
];

const ROLE_META: Record<
  CharacterRole,
  {
    label: string;
    stickerColor: "yellow" | "magenta" | "violet";
    bannerGradient: string;
  }
> = {
  protagonist: {
    label: "★ Главный герой",
    stickerColor: "yellow",
    bannerGradient: "from-[#3c1145] via-[#61153f] to-[#e0245e]",
  },
  antagonist: {
    label: "Антагонист",
    stickerColor: "magenta",
    bannerGradient: "from-[#1d0f2e] via-[#61153f] to-[#9b1340]",
  },
  supporting: {
    label: "Ключевой",
    stickerColor: "violet",
    bannerGradient: "from-[#1d0f2e] via-[#3c1145] to-[#5a2bb8]",
  },
  minor: {
    label: "Второстепенный",
    stickerColor: "violet",
    bannerGradient: "from-[#160a20] via-[#2b1544] to-[#442178]",
  },
};

function getInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

/** Делит описание героя на короткую вводку (спичбабл) и детали под спойлер-скотч. */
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

export function ComicCharacters({ characters }: ComicCharactersProps) {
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
      className="scroll-mt-24 py-8 md:py-11"
    >
      <div className="bpc-wrap">
        <ComicSectionTitle
          kicker={`Герои · ${characters.length}`}
          title="Ключевые герои"
          sub="Роли, черты характера и связи в сюжете — нажмите на связь, чтобы перейти к герою"
        />

        {showFilters && (
          <div
            className="flex flex-wrap gap-2 mb-6"
            role="group"
            aria-label="Фильтр по ролям персонажей"
          >
            <button
              type="button"
              aria-pressed={roleFilter === "all"}
              onClick={() => setRoleFilter("all")}
              className={`bpc-font-comic text-[10px] sm:text-[11px] px-3.5 py-2 rounded-full border-2 transition-colors ${
                roleFilter === "all"
                  ? "bg-(--bpc-yellow) text-(--bpc-grape) border-(--bpc-yellow)"
                  : "bg-transparent text-white border-white hover:border-(--bpc-yellow) hover:text-(--bpc-yellow)"
              }`}
            >
              Все · {characters.length}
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
                  className={`bpc-font-comic text-[10px] sm:text-[11px] px-3.5 py-2 rounded-full border-2 transition-colors ${
                    active
                      ? "bg-(--bpc-yellow) text-(--bpc-grape) border-(--bpc-yellow)"
                      : "bg-transparent text-white border-white hover:border-(--bpc-yellow) hover:text-(--bpc-yellow)"
                  }`}
                >
                  {ROLE_META[role].label.replace(/^★\s*/, "")} · {count}
                </button>
              );
            })}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 pt-2">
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

            return (
              <article
                key={char.id}
                id={`character-${char.characterId}`}
                hidden={isHidden}
                data-highlighted={isHighlighted ? "true" : undefined}
                className={
                  isHidden
                    ? "hidden"
                    : `bpc-panel bpc-tilt-nth bpc-panel-hover overflow-hidden flex flex-col justify-between ${
                        isHighlighted
                          ? "!border-(--bpc-yellow) ring-4 ring-(--bpc-yellow)/50"
                          : ""
                      }`
                }
              >
                <div>
                  {/* Комикс-шапка карточки с монограммой (без несуществующих фото) */}
                  <div
                    className={`relative px-4 pt-4 pb-5 bg-linear-to-br ${roleMeta.bannerGradient} border-b-[3px] border-white overflow-hidden`}
                  >
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute -right-2 -bottom-4 bpc-font-comic text-[72px] leading-none text-white/12 select-none"
                    >
                      {getInitials(char.name)}
                    </div>

                    <div className="relative z-10 flex items-start justify-between gap-2 mb-3">
                      <ComicSticker color={roleMeta.stickerColor} rotate={-2}>
                        {roleMeta.label}
                      </ComicSticker>
                      <span
                        aria-hidden="true"
                        className="w-10 h-10 shrink-0 grid place-items-center border-2 border-white bg-(--bpc-ink) text-(--bpc-yellow) bpc-font-comic text-xs shadow-[3px_3px_0_rgba(0,0,0,0.45)]"
                      >
                        {getInitials(char.name)}
                      </span>
                    </div>

                    <h3 className="relative z-10 bpc-font-comic bpc-shadow-sm text-lg sm:text-xl text-white leading-snug wrap-break-word">
                      {char.name}
                    </h3>
                    {char.aliases.length > 0 && (
                      <p className="relative z-10 mt-1 text-[11px] text-[#f3d4eb] wrap-break-word">
                        также: {char.aliases.join(", ")}
                      </p>
                    )}
                  </div>

                  {/* Тело карточки */}
                  <div className="p-4 space-y-3.5">
                    {(() => {
                      const parts = char.summary
                        ? splitSummaryForSpoiler(char.summary)
                        : null;
                      return (
                        <>
                          {parts?.lead && (
                            <SpeechBubble
                              speaker={char.name}
                              text={parts.lead}
                            />
                          )}

                          {visibleTraits.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {visibleTraits.map((trait, idx) => (
                                <span
                                  key={`${trait}-${idx}`}
                                  className="bpc-font-comic text-[9.5px] px-2.5 py-1 border-[1.5px] border-(--bpc-yellow) text-(--bpc-yellow) rounded-full"
                                >
                                  {trait}
                                </span>
                              ))}
                            </div>
                          )}

                          {parts?.spoiler && (
                            <SpoilerBox text={parts.spoiler} />
                          )}
                        </>
                      );
                    })()}
                  </div>
                </div>

                {/* Нижний блок: связи и другие книги */}
                {(char.relations.length > 0 || char.otherBooks.length > 0) && (
                  <div className="px-4 pb-4 pt-3 border-t border-dashed border-white/25 space-y-2.5">
                    {char.relations.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {char.relations.map((rel, relIdx) => (
                          <button
                            key={`${rel.targetCharacterId}-${rel.label}-${relIdx}`}
                            type="button"
                            onClick={() =>
                              jumpToCharacter(rel.targetCharacterId)
                            }
                            className="text-left text-xs px-2.5 py-1 border border-(--bpc-yellow)/50 bg-(--bpc-grape)/70 text-(--bpc-body) hover:border-(--bpc-yellow) hover:bg-(--bpc-magenta)/40 transition-colors"
                          >
                            <span className="text-(--bpc-muted)">
                              {rel.label}:
                            </span>{" "}
                            <strong className="text-white">
                              {rel.targetName}
                            </strong>
                          </button>
                        ))}
                      </div>
                    )}

                    {char.otherBooks.length > 0 && (
                      <div className="text-xs text-(--bpc-faint) leading-relaxed">
                        <span>Также в книгах: </span>
                        {char.otherBooks.map((ob, idx) => (
                          <span key={ob.id}>
                            {idx > 0 && ", "}
                            <Link
                              to={`/books/${ob.slug}`}
                              onClick={rememberBookReturnScroll}
                              className="text-(--bpc-yellow) border-b border-(--bpc-magenta) hover:text-white"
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
          <div className="mt-7 flex justify-center">
            <ComicButton variant="ghost" onClick={() => setExpanded(true)}>
              Показать всех героев ({characters.length})
            </ComicButton>
          </div>
        )}
      </div>
    </section>
  );
}
