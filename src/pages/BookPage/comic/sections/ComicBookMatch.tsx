import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import type {
  MatchAxis,
  ReadingProfile,
  SliderAxis,
  UserMood,
} from "@/features/book-match/domain/types";
import { matchScore } from "@/features/book-match/domain/matchScore";
import { matchLevel } from "@/features/book-match/domain/matchLevel";
import { alternativesMode } from "@/features/book-match/domain/alternatives";
import { explainMatch } from "@/features/book-match/domain/explainMatch";
import { genreSimilarity } from "@/features/book-match/domain/genreSimilarity";
import { detectDnaSignals } from "@/features/book-match/domain/dnaSignals";
import { useStoredMood } from "@/features/book-match/hooks/useStoredMood";
import { BookMatchSlider } from "@/features/book-match/components/BookMatchSlider";
import { DnaSignalsList } from "@/features/book-match/components/DnaSignalsList";
import { ComicBookRecommendations } from "./ComicBookRecommendations";
import { useAuth } from "@/hooks/useAuthContext";
import { useMyReadingDna } from "@/hooks/useMyReadingDna";
import {
  useGenrePreferences,
  useSetGenrePreferences,
} from "@/hooks/useGenrePreferences";
import { GENRE_CATEGORIES, type CategoryId } from "@/data/genre-taxonomy";
import {
  BurstBadge,
  ComicButton,
  ComicPanel,
  ComicSectionTitle,
} from "../ui/ComicPrimitives";

interface ComicBookMatchProps {
  book: ReadingProfile;
  bookTitle: string;
  bookAuthor?: string | null;
  bookId?: number;
  bookSlug?: string;
  bookGenre?: string | null;
  bookTags?: string[];
}

const AXES: SliderAxis[] = [
  "storyFocus",
  "emotionalWeight",
  "pace",
  "darkness",
  "scope",
  "complexity",
];

const SHORT_AXIS_LABELS: Record<SliderAxis, string> = {
  storyFocus: "Сюжет",
  emotionalWeight: "Лёгкость",
  pace: "Темп",
  darkness: "Атмосфера",
  scope: "Камерность",
  complexity: "Доступность",
};

function shortVerdict(
  absDiff: number,
  direction: string,
): { text: string; tone: "good" | "warn" | "bad" } {
  if (absDiff < 20) return { text: "совпадение ✓", tone: "good" };
  if (absDiff < 30) return { text: `книга ${direction}`, tone: "warn" };
  return { text: `книга ${direction}`, tone: "bad" };
}

export function ComicBookMatch({
  book,
  bookTitle,
  bookAuthor,
  bookId,
  bookSlug,
  bookGenre,
  bookTags,
}: ComicBookMatchProps) {
  const { dna } = useMyReadingDna();
  const { isAuthenticated } = useAuth();
  const { data: selectedGenres = [] } = useGenrePreferences();
  const setPreferences = useSetGenrePreferences();
  const { mood: storedMood, updateMood, resetMood } = useStoredMood();

  const [slidersOpen, setSlidersOpen] = useState(false);
  const [isOverridden, setIsOverridden] = useState(false);
  const [overrideMood, setOverrideMood] = useState<UserMood>({});
  const [useGenresInMatch, setUseGenresInMatch] = useState(false);

  const currentMood: UserMood = dna
    ? isOverridden
      ? overrideMood
      : dna.axes
    : storedMood;

  const activeAxesCount = Object.values(currentMood).filter(
    (v): v is number => typeof v === "number",
  ).length;

  const showGenreBlock = isAuthenticated && selectedGenres.length > 0;

  const signals = useMemo(
    () =>
      detectDnaSignals(
        {
          title: bookTitle,
          author: bookAuthor,
          genre: bookGenre,
          tags: bookTags,
          id: bookId,
        },
        dna,
      ),
    [bookTitle, bookAuthor, bookGenre, bookTags, bookId, dna],
  );

  const matchData = useMemo(() => {
    if (activeAxesCount === 0) return null;
    const genreSim =
      showGenreBlock && useGenresInMatch
        ? genreSimilarity(selectedGenres, {
            genre: bookGenre ?? null,
            tags: bookTags ?? [],
            genreConfidence: book.genreConfidence,
          })
        : undefined;
    const score = matchScore(currentMood, book, genreSim);
    const level = matchLevel(score, "bookPage");
    const explanation = explainMatch(currentMood, book, genreSim);
    return { score, level, explanation };
  }, [
    activeAxesCount,
    showGenreBlock,
    useGenresInMatch,
    selectedGenres,
    bookGenre,
    bookTags,
    book,
    currentMood,
  ]);

  const removeGenre = (id: CategoryId) => {
    setPreferences.mutate(selectedGenres.filter((g) => g !== id));
  };

  const handleSliderChange = (axis: MatchAxis, value: number) => {
    if (dna) {
      setIsOverridden(true);
      setOverrideMood((prev) => ({ ...dna.axes, ...prev, [axis]: value }));
    } else {
      updateMood({ ...storedMood, [axis]: value });
    }
  };

  const handleReset = () => {
    if (dna) {
      setIsOverridden(false);
      setOverrideMood({});
    } else {
      resetMood();
    }
  };

  const handleToggleSliders = () => {
    if (!slidersOpen && dna && !isOverridden) {
      setOverrideMood({ ...dna.axes });
    }
    setSlidersOpen((v) => !v);
  };

  const kickerText = dna
    ? `BookMatch · Книжное ДНК «${dna.archetypeName}»`
    : "BookMatch · Книжное ДНК";

  return (
    <section
      id="book-match"
      aria-label="BookMatch — подойдёт ли вам эта книга"
      className="py-8 md:py-11"
    >
      <div className="bpc-wrap">
        <ComicSectionTitle
          kicker={kickerText}
          title="Подойдёт ли вам эта книга?"
          sub={
            dna
              ? "Расчёт по осям вашего архетипа: BookMatch показывает, насколько книга подходит под ваш запрос сейчас, а не её качество"
              : `Задайте оси настроения или узнайте своё Книжное ДНК, чтобы увидеть, подойдёт ли вам «${bookTitle}»`
          }
        />

        {dna && !isOverridden && <DnaSignalsList signals={signals} />}

        <ComicPanel
          accent="magenta"
          hoverable={false}
          className="!bg-[rgba(22,10,32,0.58)] !p-5 sm:!p-8 mt-3"
        >
          <div className="grid grid-cols-1 lg:grid-cols-[auto_1fr] gap-7 lg:gap-10 items-center">
            {/* Слева: жёлтая звезда-взрыв */}
            <div className="flex justify-center">
              <BurstBadge
                percent={matchData ? Math.round(matchData.score) : null}
                caption="совпадение"
                sub={
                  matchData
                    ? matchData.level.label.toLowerCase()
                    : "настрой оси ниже"
                }
              />
            </div>

            {/* Справа: полосатые оси + легенда + кнопки */}
            <div className="min-w-0">
              <div className="flex flex-col gap-3.5">
                {AXES.map((axis) => {
                  const userVal = currentMood[axis];
                  const bookVal = Math.round(book[axis] ?? 50);
                  const diffObj = matchData?.explanation.diffs.find(
                    (d) => d.axis === axis,
                  );
                  const verdict = diffObj
                    ? shortVerdict(diffObj.absDiff, diffObj.direction)
                    : null;

                  const verdictColor =
                    verdict?.tone === "good"
                      ? "text-[#7fe0ac]"
                      : verdict?.tone === "warn"
                        ? "text-(--bpc-yellow)"
                        : "text-[#ff7aa2]";

                  const barWidth =
                    typeof userVal === "number"
                      ? Math.max(6, Math.min(100, Math.round(userVal)))
                      : Math.max(6, Math.min(100, bookVal));

                  return (
                    <div
                      key={axis}
                      className="grid grid-cols-1 sm:grid-cols-[115px_1fr_145px] gap-1.5 sm:gap-3.5 items-center text-[13px] text-(--bpc-body)"
                    >
                      <div className="flex items-center justify-between sm:block">
                        <span>{SHORT_AXIS_LABELS[axis]}</span>
                        {verdict && (
                          <span
                            className={`sm:hidden bpc-font-comic text-[9.5px] ${verdictColor}`}
                          >
                            {verdict.text}
                          </span>
                        )}
                      </div>

                      <div
                        className="bpc-axis-bar"
                        title={
                          typeof userVal === "number"
                            ? `Ты: ${Math.round(userVal)} · Книга: ${bookVal}`
                            : `Книга: ${bookVal}`
                        }
                      >
                        <div
                          className={
                            typeof userVal === "number"
                              ? "bpc-meter-fill--hot"
                              : "bpc-meter-fill--cool"
                          }
                          style={{ width: `${barWidth}%` }}
                        />
                        {typeof userVal === "number" && (
                          <span
                            aria-hidden="true"
                            className="absolute top-0 bottom-0 w-[3px] bg-white shadow-[0_0_6px_#000]"
                            style={{ left: `calc(${bookVal}% - 1.5px)` }}
                          />
                        )}
                      </div>

                      <span
                        className={`hidden sm:block bpc-font-comic text-[10px] leading-snug ${
                          verdict ? verdictColor : "text-(--bpc-faint)"
                        }`}
                      >
                        {verdict ? verdict.text : `книга: ${bookVal}%`}
                      </span>
                    </div>
                  );
                })}
              </div>

              <p className="text-[12px] text-(--bpc-muted) mt-4 leading-relaxed">
                <strong className="text-white">Как читать:</strong> полосатая
                шкала — {activeAxesCount > 0 ? "вы" : "книга"}, белая метка —
                книга. <strong className="text-white">Жёлтая / розовая</strong>{" "}
                — заметное расхождение,{" "}
                <strong className="text-white">зелёная подпись</strong> —
                совпадение.
              </p>

              <div className="mt-4 flex flex-wrap gap-2.5">
                <ComicButton variant="mini" onClick={handleToggleSliders}>
                  ⚙{" "}
                  {slidersOpen
                    ? "Скрыть настройки"
                    : "Подстроить под настроение"}
                </ComicButton>
                <ComicButton
                  variant="mini"
                  onClick={handleReset}
                  disabled={!isOverridden && (Boolean(dna) || activeAxesCount === 0)}
                  className="disabled:opacity-45"
                >
                  ↺ Сбросить
                </ComicButton>
                {!dna && (
                  <Link
                    to="/reading-dna?tab=test"
                    className="bpc-btn bpc-font-comic bpc-btn--mini no-underline !border-(--bpc-yellow) !text-(--bpc-yellow)"
                  >
                    ★ Узнать своё Книжное ДНК
                  </Link>
                )}
              </div>

              {/* Раскрываемые реальные слайдеры настройки */}
              {slidersOpen && (
                <div className="mt-5 pt-5 border-t border-dashed border-white/25 space-y-5">
                  {AXES.map((axis) => (
                    <BookMatchSlider
                      key={axis}
                      axis={axis}
                      value={currentMood[axis]}
                      onChange={handleSliderChange}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        </ComicPanel>

        {/* Жанры профиля: чипы выбранных (клик снимает) + тумблер учёта */}
        {showGenreBlock && (
          <div className="mt-6 border-[3px] border-white/25 bg-black/35 p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <p className="bpc-font-comic text-[11px] text-(--bpc-yellow)">
                Мои жанры
              </p>
              <label className="flex cursor-pointer items-center gap-2 text-xs text-(--bpc-body) select-none">
                <input
                  type="checkbox"
                  checked={useGenresInMatch}
                  onChange={(e) => setUseGenresInMatch(e.target.checked)}
                  className="h-4 w-4 accent-(--bpc-yellow)"
                />
                Учитывать мои жанры
              </label>
            </div>
            <div className="flex flex-wrap gap-2">
              {selectedGenres.map((genre) => (
                <button
                  key={genre}
                  type="button"
                  onClick={() => removeGenre(genre)}
                  className="cursor-pointer border-2 border-(--bpc-yellow) bg-(--bpc-yellow)/15 px-2.5 py-1 bpc-font-comic text-[10px] text-(--bpc-yellow) transition-colors hover:bg-(--bpc-yellow) hover:text-(--bpc-grape)"
                  title="Убрать из предпочтений"
                >
                  {GENRE_CATEGORIES.find((c) => c.id === genre)?.label ?? genre}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Реальные рекомендации под настроение / ДНК в стиле Pulp-Comic */}
        <ComicBookRecommendations
          mood={currentMood}
          excludeSlug={bookSlug}
          genres={
            showGenreBlock && useGenresInMatch ? selectedGenres : undefined
          }
          mode={alternativesMode(matchData?.score)}
        />
      </div>
    </section>
  );
}
