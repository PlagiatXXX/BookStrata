import type { ReadingGuide } from "@/lib/bookApi";
import {
  ComicPanel,
  ComicSectionTitle,
  StripedMeter,
} from "../ui/ComicPrimitives";

interface ComicReadingGuideProps {
  guide: ReadingGuide;
}

const PACE_MAP: Record<string, { label: string; pct: number }> = {
  быстрый: { label: "Быстрый", pct: 88 },
  динамичный: { label: "Быстрый", pct: 88 },
  быстрая: { label: "Быстрый", pct: 88 },
  размеренный: { label: "Размеренный", pct: 58 },
  средняя: { label: "Размеренный", pct: 58 },
  умеренный: { label: "Размеренный", pct: 58 },
  спокойный: { label: "Размеренный", pct: 58 },
  медленный: { label: "Медленный", pct: 28 },
  медитативный: { label: "Медленный", pct: 28 },
  медленная: { label: "Медленный", pct: 28 },
  тягучий: { label: "Медленный", pct: 28 },
};

const DIFFICULTY_MAP: Record<string, { label: string; pct: number }> = {
  легко: { label: "Лёгкая", pct: 28 },
  "легкое чтение": { label: "Лёгкая", pct: 28 },
  "лёгкая сложность": { label: "Лёгкая", pct: 28 },
  "легкая сложность": { label: "Лёгкая", pct: 28 },
  легкий: { label: "Лёгкая", pct: 28 },
  лёгкий: { label: "Лёгкая", pct: 28 },
  средне: { label: "Средняя", pct: 58 },
  "средняя сложность": { label: "Средняя", pct: 58 },
  средний: { label: "Средняя", pct: 58 },
  сложно: { label: "Сложная", pct: 90 },
  "высокий порог входа": { label: "Сложная", pct: 90 },
  "высокая сложность": { label: "Сложная", pct: 90 },
  тяжело: { label: "Сложная", pct: 90 },
};

function resolvePace(raw: string): { label: string; pct: number } {
  const key = raw.trim().toLowerCase();
  return PACE_MAP[key] ?? { label: raw, pct: 60 };
}

function resolveDifficulty(raw: string): { label: string; pct: number } {
  const key = raw.trim().toLowerCase();
  return DIFFICULTY_MAP[key] ?? { label: raw, pct: 50 };
}

export function ComicReadingGuide({ guide }: ComicReadingGuideProps) {
  const vibes = guide.vibe
    ? guide.vibe
        .split(",")
        .map((v) => v.trim())
        .filter(Boolean)
    : [];
  const takeaways = (guide.key_takeaways ?? []).filter(Boolean);
  const antiAudience = guide.friction_points || guide.not_recommended_for;
  const pace = resolvePace(guide.reading_pace);
  const difficulty = resolveDifficulty(guide.difficulty);

  return (
    <section
      id="guide"
      aria-label="Стоит ли читать?"
      className="scroll-mt-24 py-8 md:py-11"
    >
      <div className="bpc-wrap space-y-10">
        {/* 1. Комикс-стрип из 3 панелей */}
        <div>
          <ComicSectionTitle
            kicker="Гид"
            title="Стоит ли читать?"
            sub="Всё, что нужно знать перед первой главой — в трёх комикс-панелях"
          />

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-3">
            <ComicPanel num={1} tilt="a">
              <h3 className="bpc-font-comic text-sm text-(--bpc-yellow) mt-1 mb-2.5">
                Вайб
              </h3>
              {vibes.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {vibes.map((v) => (
                    <span
                      key={v}
                      className="bpc-font-comic text-[10px] px-2.5 py-1 border-2 border-(--bpc-yellow) text-(--bpc-yellow) rounded-full"
                    >
                      {v}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-[13.5px] leading-relaxed text-(--bpc-body)">
                  {guide.vibe}
                </p>
              )}
            </ComicPanel>

            <ComicPanel num={2} tilt="b">
              <h3 className="bpc-font-comic text-sm text-(--bpc-yellow) mt-1 mb-2.5">
                О чём тут вообще
              </h3>
              <p className="text-[13.5px] leading-relaxed text-(--bpc-body)">
                {guide.short_hook}
              </p>
            </ComicPanel>

            <ComicPanel num={3} tilt="a">
              <h3 className="bpc-font-comic text-sm text-(--bpc-yellow) mt-1 mb-2">
                Темп и сложность
              </h3>
              <StripedMeter
                leftLabel="Неспешный"
                rightLabel={pace.label}
                value={pace.pct}
                hot
              />
              <StripedMeter
                leftLabel="Лёгкое"
                rightLabel={difficulty.label}
                value={difficulty.pct}
                hot={false}
              />
            </ComicPanel>
          </div>
        </div>

        {/* 2. Ключевые акценты (01 / 02 / 03) */}
        {takeaways.length > 0 && (
          <div>
            <ComicSectionTitle
              title="Ключевые акценты"
              sub="Главные темы и мотивы, на которых держится книга"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 pt-2">
              {takeaways.map((point, idx) => (
                <ComicPanel
                  key={`${idx}-${point.slice(0, 16)}`}
                  accent="yellow"
                  tilt="nth"
                  className="!bg-white/[0.06]"
                >
                  <div className="bpc-font-comic bpc-shadow-sm text-[28px] text-(--bpc-yellow) leading-none mb-2">
                    {String(idx + 1).padStart(2, "0")}
                  </div>
                  <p className="text-[13.5px] leading-relaxed text-(--bpc-body)">
                    {point}
                  </p>
                </ComicPanel>
              ))}
            </div>
          </div>
        )}

        {/* 3. VS-блок: Зайдёт / Пропусти */}
        {guide.target_audience && (
          <div
            className={`grid ${
              antiAudience
                ? "grid-cols-1 lg:grid-cols-[1fr_auto_1fr]"
                : "grid-cols-1"
            } gap-5 items-stretch`}
          >
            <div className="border-[3px] border-(--bpc-green) bg-[rgba(63,163,114,0.18)] shadow-[6px_6px_0_rgba(0,0,0,0.45)] p-5">
              <h3 className="bpc-font-comic text-sm text-[#7fe0ac] mb-2.5">
                ✓ Зайдёт, если…
              </h3>
              <p className="text-[13.5px] leading-relaxed text-(--bpc-body)">
                {guide.target_audience}
              </p>
            </div>

            {antiAudience && (
              <>
                <div
                  aria-hidden="true"
                  className="bpc-font-comic bpc-shadow-h2 text-[32px] text-(--bpc-yellow) self-center text-center select-none"
                >
                  VS
                </div>
                <div className="border-[3px] border-(--bpc-magenta) bg-[rgba(224,36,94,0.16)] shadow-[6px_6px_0_rgba(0,0,0,0.45)] p-5">
                  <h3 className="bpc-font-comic text-sm text-[#ff7aa2] mb-2.5">
                    ✗ Пропусти, если…
                  </h3>
                  <p className="text-[13.5px] leading-relaxed text-(--bpc-body)">
                    {antiAudience}
                  </p>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
