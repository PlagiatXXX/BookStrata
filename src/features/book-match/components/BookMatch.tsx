// src/features/book-match/components/BookMatch.tsx
// BookMatch — контейнер: заголовок + слайдеры + результат.
// Поддерживает режимы ДНК пользователя, оверрайд под текущее настроение и песочницу гостя с CTA.

import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getDnaDraftStorageKey } from "@/pages/ReadingDnaPage/utils/dnaStorage";
import { BookMatchSlider } from "./BookMatchSlider";
import { BookMatchResult } from "./BookMatchResult";
import { BookRecommendations } from "./BookRecommendations";
import { DnaSignalsList } from "./DnaSignalsList";
import { DnaRaysChart } from "./DnaRaysChart";
import { Icon } from "@/components/Icon";
import type { MatchAxis, SliderAxis, ReadingProfile, UserMood } from "../domain/types";
import { matchScore } from "../domain/matchScore";
import { genreSimilarity } from "../domain/genreSimilarity";
import { matchLevel } from "../domain/matchLevel";
import { alternativesMode } from "../domain/alternatives";
import { explainMatch } from "../domain/explainMatch";
import { detectDnaSignals } from "../domain/dnaSignals";
import { useStoredMood } from "../hooks/useStoredMood";
import { useAuth } from "@/hooks/useAuthContext";
import { useMyReadingDna } from "@/hooks/useMyReadingDna";
import type { DnaAxesData } from "@/lib/readingDnaApi";
import {
  useGenrePreferences,
  useSetGenrePreferences,
} from "@/hooks/useGenrePreferences";
import { GENRE_CATEGORIES, type CategoryId } from "@/data/genre-taxonomy";

interface BookMatchProps {
  book: ReadingProfile;
  bookTitle: string;
  bookAuthor?: string | null;
  bookId?: number;
  /** Slug текущей книги — исключить её из рекомендаций. */
  bookSlug?: string;
  /** Жанр и теги книги — вход для 7-й оси (genreSimilarity). */
  bookGenre?: string | null;
  bookTags?: string[];
  bookCoverUrl?: string | null;
}

/** Цвет уровня → Tailwind класс. */
function levelColor(color: ReturnType<typeof matchLevel>["color"]): string {
  if (color === "emerald") return "text-emerald-400";
  if (color === "amber") return "text-amber-400";
  if (color === "neutral") return "text-(--bp-on-surface-variant)";
  return "text-rose-400";
}

const AXES: SliderAxis[] = ["storyFocus", "emotionalWeight", "pace", "darkness", "scope", "complexity"];

export function BookMatch({
  book,
  bookTitle,
  bookAuthor,
  bookId,
  bookSlug,
  bookGenre,
  bookTags,
  bookCoverUrl,
}: BookMatchProps) {
  const navigate = useNavigate();

  // Персональный ДНК пользователя (если есть сохранённый билет)
  const { dna, isLoading } = useMyReadingDna();

  // Режим оверрайда (отклонение от ДНК под текущее настроение)
  const [isOverridden, setIsOverridden] = useState(false);
  const [overrideMood, setOverrideMood] = useState<UserMood>({});

  // Mood гостя персистентен: init из localStorage, изменения перезаписывают,
  // сброс удаляет (см. useStoredMood)
  const { mood: userMood, updateMood, resetMood } = useStoredMood();

  // Шкалы гостя свёрнуты по умолчанию: шесть ползунков растягивали блок на
  // весь экран. Если настроение уже сохранено — показываем их сразу.
  const [moodOpen, setMoodOpen] = useState(
    () => Object.keys(userMood).length > 0,
  );

  // 7-я ось: жанры профиля. Блок виден только залогиненным с выбранными
  // жанрами; тумблер исключает их из расчёта на этот раз (не сохраняется).
  const { isAuthenticated, user } = useAuth();
  const { data: selectedGenres = [] } = useGenrePreferences();
  const setPreferences = useSetGenrePreferences();
  const [useGenresInMatch, setUseGenresInMatch] = useState(false);

  // Вычисляем сигналы соответствия книги с Книжным ДНК читателя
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

  // Определение эффективного настроения
  const currentMood: UserMood = dna
    ? isOverridden
      ? overrideMood
      : dna.axes
    : userMood;

  const showGenreBlock = isAuthenticated && selectedGenres.length > 0;
  const genresForMatch =
    showGenreBlock && useGenresInMatch ? selectedGenres : undefined;

  const removeGenre = (id: CategoryId) => {
    setPreferences.mutate(selectedGenres.filter((g) => g !== id));
  };

  const handleSliderChange = (axis: MatchAxis, value: number) => {
    if (dna) {
      setOverrideMood((prev) => ({ ...prev, [axis]: value }));
    } else {
      updateMood({ ...userMood, [axis]: value });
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

  const handleCreateDnaCta = () => {
    try {
      const draftAxes: DnaAxesData = {
        storyFocus: userMood.storyFocus ?? 50,
        emotionalWeight: userMood.emotionalWeight ?? 50,
        pace: userMood.pace ?? 50,
        darkness: userMood.darkness ?? 50,
        scope: userMood.scope ?? 50,
        complexity: userMood.complexity ?? 50,
      };
      const touchedAxes: Record<string, boolean> = {};
      for (const axis of AXES) {
        if (typeof userMood[axis] === "number") {
          touchedAxes[axis] = true;
        }
      }
      const firstUntouchedIndex = AXES.findIndex((axis) => !touchedAxes[axis]);
      const nextStep = firstUntouchedIndex === -1 ? 6 : firstUntouchedIndex;
      const draftKey = getDnaDraftStorageKey(user?.userId);

      localStorage.setItem(
        draftKey,
        JSON.stringify({
          step: nextStep,
          axes: draftAxes,
          favoriteBooks: [null, null, null],
          kryptonite: null,
          touchedAxes,
        }),
      );
    } catch {
      // Игнорируем недоступность localStorage в приватном режиме
    }
    navigate("/reading-dna?tab=test");
  };

  // Вычисляем результат
  const activeAxesCount = Object.values(currentMood).filter(
    (v): v is number => typeof v === "number",
  ).length;

  const result = useMemo(() => {
    if (activeAxesCount === 0) return null;
    // 7-я ось: жанровая схожесть — только когда тумблер включён (и блок виден)
    const genreSim =
      showGenreBlock && useGenresInMatch
        ? genreSimilarity(selectedGenres, {
            genre: bookGenre ?? null,
            tags: bookTags ?? [],
            genreConfidence: book.genreConfidence,
          })
        : undefined;
    const score = matchScore(currentMood, book, genreSim);
    // Страница книги: спокойные подписи на «вы» и нейтральный низ (§5)
    const level = matchLevel(score, "bookPage");
    const explanation = explainMatch(currentMood, book, genreSim);
    return { score, level, activeAxesCount, ...explanation };
  }, [
    currentMood,
    book,
    activeAxesCount,
    showGenreBlock,
    useGenresInMatch,
    selectedGenres,
    bookGenre,
    bookTags,
  ]);

  return (
    <section
      id="book-match"
      className="rounded-[24px] border border-(--bp-outline-variant)/60 bg-(--bp-surface-container)/60 p-4 backdrop-blur-xl md:p-6"
      aria-label="BookMatch — подойдёт ли вам эта книга"
    >
      <div className="flex flex-col gap-5">
        {/* Заголовок */}
        <div className="flex flex-col gap-1">
          <span className="bp-font-label text-[11px] font-bold uppercase tracking-[0.08em] text-(--bp-primary)">
            BookMatch
          </span>
          <h2 className="bp-font-headline text-[28px] font-bold leading-[34px] text-(--bp-on-surface) md:text-[36px] md:leading-[42px]">
            Подойдёт ли вам эта книга?
          </h2>
          <p className="bp-font-body text-[13px] leading-[18px] text-(--bp-on-surface-variant)">
            {dna
              ? `Расчёт по вашему Книжному ДНК (${dna.archetypeName})`
              : "BookMatch посчитается по вашему Книжному ДНК или по шкалам, которые вы зададите ниже"}
          </p>
        </div>

        {!dna && !isLoading && (
          <div
            data-testid="dna-cta-banner"
            className="mb-8 rounded-2xl border border-(--bp-primary)/30 bg-white/5 p-5 flex flex-col md:flex-row items-center justify-between gap-4"
          >
            <div className="space-y-1 text-center md:text-left">
              <h3 className="text-base font-semibold text-white">
                Узнайте своё Книжное ДНК за 2 минуты
              </h3>
              <p className="text-sm text-white/70">
                BookMatch будет считаться сам на каждой книге. Можно и без регистрации — настроить шкалы вручную.
              </p>
            </div>
            <div className="flex shrink-0 flex-col items-stretch gap-2 sm:flex-row sm:items-center">
              <button
                type="button"
                data-analytics="cta.book.dna_block"
                onClick={handleCreateDnaCta}
                className="px-5 py-2.5 rounded-xl bg-(--bp-primary) text-white font-medium text-sm hover:opacity-90 transition-opacity cursor-pointer"
              >
                Узнать своё Книжное ДНК
              </button>
              <button
                type="button"
                data-analytics="cta.book.match_manual"
                aria-expanded={moodOpen}
                onClick={() => setMoodOpen(true)}
                className="px-5 py-2.5 rounded-xl border border-white/20 bg-white/5 text-white font-medium text-sm hover:bg-white/10 transition-colors cursor-pointer"
              >
                Настроить предпочтения вручную
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-start">
          {/* Диаграмма + счёт */}
          <div>
            <DnaRaysChart userAxes={currentMood} book={book} bookTitle={bookTitle} coverUrl={bookCoverUrl} />
            <div className="mt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] text-white/50">
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                Вы — ваши значения по осям
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden className="h-3.5 w-2.5 rounded-[2px] border border-white/60 bg-[#3b2d22]" />
                Книга — обложки на лучах
              </span>
              <span>Луч — ось вкуса: центр 0, край 100</span>
            </div>
            {result && (
              <div className="text-center mt-2">
                <span className={`text-5xl md:text-6xl font-bold tabular-nums transition-colors duration-300 ${levelColor(result.level.color)}`}>
                  {result.score}%
                </span>
                <span className={`mt-2 block text-sm font-semibold tracking-wider transition-colors duration-300 ${levelColor(result.level.color)}`}>
                  {result.level.label}
                </span>
                {result.activeAxesCount < 6 && (
                  <p className="mt-1 text-xs text-white/60">
                    {result.activeAxesCount} из 6 параметров настроены
                  </p>
                )}
                <p className="mt-2 text-[11px] text-white/25 leading-relaxed">
                  Совпадение не оценивает качество книги — только соответствие вашему вкусу.
                </p>
              </div>
            )}
          </div>

          {/* Управление и объяснения */}
          <div>
          {/* Слайдеры или свернутая карточка ДНК */}
          {isLoading ? null : dna && !isOverridden ? (
            <div className="rounded-2xl border border-white/10 bg-white/5 p-6 flex flex-col items-center justify-center text-center min-h-55 space-y-4">
              <div className="space-y-1">
                <p className="text-sm font-medium text-white">
                  Расчёт выполнен по вашему Книжному ДНК
                </p>
                <p className="text-xs text-white/60 max-w-sm">
                  Используются постоянные оси вашего архетипа ({dna.archetypeName}). Их можно временно скорректировать для разового подбора книги.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsOverridden(true);
                  setOverrideMood({ ...dna.axes });
                }}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-white/10 hover:bg-white/15 text-white border border-white/20 transition-all cursor-pointer shadow-sm hover:scale-[1.02] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
              >
                <Icon name="tune" className="text-sm" />
                <span>Настроить под настроение</span>
              </button>
            </div>
          ) : !dna && !moodOpen ? (
            <div className="rounded-2xl border border-white/10 bg-white/5 p-6 flex flex-col items-center justify-center text-center min-h-55 space-y-4">
              <div className="space-y-1">
                <p className="text-sm font-medium text-white">
                  Хотите проверить по своим ожиданиям?
                </p>
                <p className="text-xs text-white/60 max-w-sm">
                  Шесть шкал настроения скрыты, чтобы блок не занимал весь
                  экран. Откройте их и задайте ожидания — BookMatch
                  пересчитается.
                </p>
              </div>
              <button
                type="button"
                aria-expanded={moodOpen}
                onClick={() => setMoodOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-white/10 hover:bg-white/15 text-white border border-white/20 transition-all cursor-pointer shadow-sm hover:scale-[1.02] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
              >
                <Icon name="tune" className="text-sm" />
                <span>Настроить ожидания</span>
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              {dna && isOverridden && (
                <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-200">
                  <span>Режим текущего настроения (отклонение от вашего ДНК)</span>
                  <button
                    type="button"
                    onClick={() => {
                      setIsOverridden(false);
                      setOverrideMood({});
                    }}
                    className="font-semibold text-white hover:text-amber-300 transition-colors cursor-pointer underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/60 rounded"
                  >
                    Вернуть мой ДНК
                  </button>
                </div>
              )}
              <p className="text-xs font-semibold uppercase tracking-wider text-white/70">
                {dna && isOverridden ? "Текущие ожидания" : "Ваши ожидания"}
              </p>
              {AXES.map((axis) => (
                <BookMatchSlider
                  key={axis}
                  axis={axis}
                  value={currentMood[axis]}
                  onChange={handleSliderChange}
                />
              ))}

              {!dna && (
                <button
                  type="button"
                  aria-expanded={moodOpen}
                  onClick={() => setMoodOpen(false)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-white/70 hover:text-white transition-colors cursor-pointer"
                >
                  <Icon name="expand_less" className="text-sm" />
                  Свернуть шкалы
                </button>
              )}

            </div>
          )}

          {/* Результат */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-white/70">
                BookMatch: {bookTitle}
              </p>
              {dna && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-(--bp-primary)/20 text-white border border-(--bp-primary)/40">
                  {dna.archetypeName}
                </span>
              )}
            </div>

            {dna && !isOverridden && <DnaSignalsList signals={signals} />}

            <div className="mt-4">
              {result ? (
                <BookMatchResult
                  result={result}
                  onReset={handleReset}
                  canReset={dna ? isOverridden : true}
                />
              ) : (
                <div className="flex flex-col items-center justify-center h-full min-h-50 text-center">
                  <div className="text-4xl font-bold text-white/20 mb-2">—</div>
                  <p className="text-xs text-white/60">
                    Настройте хотя бы одну шкалу, чтобы увидеть совпадение
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Жанры профиля: чипы выбранных (клик снимает) + тумблер учёта */}
          {showGenreBlock && (
          <div className="mt-8 rounded-2xl border border-white/10 bg-white/5 p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-white/70">
                Мои жанры
              </p>
              <label className="flex cursor-pointer items-center gap-2 text-xs text-white/80 select-none">
                <input
                  type="checkbox"
                  checked={useGenresInMatch}
                  onChange={(e) => setUseGenresInMatch(e.target.checked)}
                  className="h-4 w-4 accent-(--bp-primary)"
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
                  className="cursor-pointer rounded-full border border-amber-400/50 bg-amber-400/20 px-3 py-1 text-xs font-semibold text-amber-200 transition-all hover:border-amber-300 hover:bg-amber-400/30 hover:shadow-[0_0_10px_rgba(251,191,36,0.3)]"
                  title="Убрать из предпочтений"
                >
                  {GENRE_CATEGORIES.find((c) => c.id === genre)?.label ?? genre}
                </button>
              ))}
            </div>
          </div>
          )}
          </div>
        </div>

        {/* Альтернативы (§5): 75 %+ — скрыты, 55–74 % — за кнопкой, ниже — раскрыты.
            Блок сам исчезает, если настроения нет или книг не нашлось. */}
        <BookRecommendations
          mood={currentMood}
          excludeSlug={bookSlug}
          genres={genresForMatch}
          mode={alternativesMode(result?.score)}
        />
      </div>
    </section>
  );
}
