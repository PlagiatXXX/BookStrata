import { useMemo, useState } from "react";
import {
  Check,
  Clock,
  Copy,
  Hash,
  MapPin,
  Radar,
  Skull,
  Stamp,
} from "lucide-react";
import type {
  DnaArchetypeCatalogItem,
  DnaAxesData,
  ReadingDnaResponseData,
} from "@/lib/readingDnaApi";
import type { DnaTheme } from "../ReadingDnaPage";
import { findArchetypeByIdOrName, formatQuote, resolveArchetypeByRanges } from "../domain/dnaArchetypeMatch";

export interface AnatomyTabProps {
  ticket: ReadingDnaResponseData;
  rarityPercent?: number | null;
  archetypes: DnaArchetypeCatalogItem[];
  theme: DnaTheme;
  onCopyTicketNumber?: () => void;
}

type AnatomyChip = "id" | "seal" | "kryptonite" | "radar";

const RADAR_AXES: Array<{ key: keyof DnaAxesData; label: string }> = [
  { key: "storyFocus", label: "Рефлексия" },
  { key: "emotionalWeight", label: "Тяжесть" },
  { key: "pace", label: "Погружение" },
  { key: "darkness", label: "Мрачность" },
  { key: "scope", label: "Эпика" },
  { key: "complexity", label: "Глубина" },
];

const PALETTES = {
  dark: {
    surface: "#251E18",
    surfaceLow: "#211A14",
    surfaceHigh: "#302922",
    border: "rgba(201,163,91,0.3)",
    primary: "#F2CA7B",
    secondary: "#C44554",
    text: "#EEE0D6",
    muted: "#D1C5B3",
    activeBg: "rgba(242,202,123,0.14)",
  },
  craft: {
    surface: "#fffdf7",
    surfaceLow: "#fbf8f2",
    surfaceHigh: "#f5efe4",
    border: "rgba(59,110,168,0.28)",
    primary: "#8a5717",
    secondary: "#b3412f",
    text: "#2e2a24",
    muted: "#6f6553",
    activeBg: "rgba(138,87,23,0.1)",
  },
} as const;

function digitSum(value: string): number {
  return value
    .replace(/\D/g, "")
    .split("")
    .reduce((acc, digit) => acc + Number(digit), 0);
}

function formatRarity(value?: number | null): string {
  if (value === null || value === undefined) return "—";
  return `${Number.isInteger(value) ? value : value.toFixed(1)}%`;
}

export function AnatomyTab({
  ticket,
  rarityPercent,
  archetypes,
  theme,
  onCopyTicketNumber,
}: AnatomyTabProps) {
  const isDark = theme === "dark";
  const palette = isDark ? PALETTES.dark : PALETTES.craft;
  const [activeChip, setActiveChip] = useState<AnatomyChip>("id");
  const [copied, setCopied] = useState(false);

  const arch = useMemo(() => {
    const found =
      findArchetypeByIdOrName(archetypes, ticket.archetypeName) ??
      findArchetypeByIdOrName(archetypes, ticket.archetype);
    if (found) return found;
    const hasActiveAxes = Object.values(ticket.axes ?? {}).some((value) => (value ?? 0) > 0);
    return hasActiveAxes ? resolveArchetypeByRanges(archetypes, ticket.axes) : undefined;
  }, [archetypes, ticket.archetype, ticket.archetypeName, ticket.axes]);

  const sum = useMemo(() => digitSum(ticket.ticketNumber), [ticket.ticketNumber]);
  const rarity = rarityPercent ?? arch?.rarity;

  const chips: Array<{ id: AnatomyChip; label: string; icon: React.ReactNode }> = [
    { id: "id", label: `№ ${ticket.ticketNumber}`, icon: <Hash className="h-3.5 w-3.5" aria-hidden="true" /> },
    { id: "seal", label: "Сургучная печать", icon: <Stamp className="h-3.5 w-3.5" aria-hidden="true" /> },
    { id: "kryptonite", label: "Криптонит", icon: <Skull className="h-3.5 w-3.5" aria-hidden="true" /> },
    { id: "radar", label: "6-осевой радар", icon: <Radar className="h-3.5 w-3.5" aria-hidden="true" /> },
  ];

  const handleCopy = () => {
    if (!onCopyTicketNumber) return;
    onCopyTicketNumber();
    setCopied(true);
  };

  const archetypeName = arch
    ? isDark
      ? arch.names.dark
      : arch.names.craft
    : ticket.archetypeName || "—";

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 lg:items-start">
      {/* Эволюция ДНК за месяц — заглушка без выдуманных данных */}
      <section
        className="rounded-2xl border p-5"
        style={{ backgroundColor: palette.surface, borderColor: palette.border }}
      >
        <div className="flex items-center justify-between gap-3">
          <h3 className="font-serif text-lg font-semibold" style={{ color: palette.text }}>
            Эволюция ДНК за месяц
          </h3>
          <span
            className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider"
            style={{
              borderColor: palette.border,
              backgroundColor: palette.surfaceHigh,
              color: palette.primary,
            }}
          >
            <Clock className="h-3 w-3" aria-hidden="true" />
            Скоро
          </span>
        </div>
        <p className="mt-3 text-sm leading-relaxed" style={{ color: palette.muted }}>
          Здесь появится история вашего читательского вкуса: как менялись шесть осей ДНК и архетип
          от месяца к месяцу.
        </p>
        <div
          className="mt-4 h-20 rounded-xl border border-dashed"
          style={{ borderColor: palette.border, backgroundColor: palette.surfaceLow }}
          aria-hidden="true"
        />
      </section>

      {/* Анатомия билета */}
      <section
        className="rounded-2xl border p-5"
        style={{ backgroundColor: palette.surface, borderColor: palette.border }}
      >
        <h3 className="font-serif text-lg font-semibold" style={{ color: palette.text }}>
          Анатомия билета
        </h3>
        <p className="mt-1 text-sm" style={{ color: palette.muted }}>
          Разберите свой билет по деталям — от номера до криптонита.
        </p>

        <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Части билета">
          {chips.map((chip) => {
            const active = activeChip === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setActiveChip(chip.id);
                  setCopied(false);
                }}
                className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors cursor-pointer"
                style={{
                  borderColor: active ? palette.primary : palette.border,
                  backgroundColor: active ? palette.activeBg : palette.surfaceLow,
                  color: active ? palette.primary : palette.text,
                }}
              >
                {chip.icon}
                {chip.label}
              </button>
            );
          })}
        </div>

        <div
          className="mt-4 rounded-xl border p-4"
          style={{ backgroundColor: palette.surfaceLow, borderColor: palette.border }}
        >
          {activeChip === "id" && (
            <div>
              <h4 className="font-serif text-base font-semibold" style={{ color: palette.text }}>
                Номер билета
              </h4>
              <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-3">
                <div>
                  <dt className="text-xs uppercase tracking-wider" style={{ color: palette.muted }}>
                    Номер
                  </dt>
                  <dd className="font-mono font-semibold" style={{ color: palette.text }}>
                    {ticket.ticketNumber}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wider" style={{ color: palette.muted }}>
                    Сумма цифр
                  </dt>
                  <dd className="font-mono font-semibold" style={{ color: palette.primary }}>
                    {sum}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wider" style={{ color: palette.muted }}>
                    Орден
                  </dt>
                  <dd className="font-semibold" style={{ color: palette.text }}>
                    {arch?.caste?.name ?? "—"}
                  </dd>
                </div>
              </dl>
              {onCopyTicketNumber && (
                <button
                  type="button"
                  onClick={handleCopy}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer"
                  style={{
                    borderColor: palette.border,
                    backgroundColor: palette.surfaceHigh,
                    color: palette.primary,
                  }}
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  Скопировать номер
                </button>
              )}
            </div>
          )}

          {activeChip === "seal" && (
            <div>
              <h4 className="font-serif text-base font-semibold" style={{ color: palette.text }}>
                Сургучная печать
              </h4>
              <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-3">
                <div>
                  <dt className="text-xs uppercase tracking-wider" style={{ color: palette.muted }}>
                    Архетип
                  </dt>
                  <dd className="font-semibold" style={{ color: palette.text }}>
                    {archetypeName}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wider" style={{ color: palette.muted }}>
                    Орден
                  </dt>
                  <dd className="font-semibold" style={{ color: palette.text }}>
                    {arch?.caste?.name ?? "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wider" style={{ color: palette.muted }}>
                    Редкость
                  </dt>
                  <dd className="font-mono font-semibold" style={{ color: palette.secondary }}>
                    {formatRarity(rarity)}
                  </dd>
                </div>
              </dl>
              {arch?.quote && (
                <p className="mt-3 font-serif text-sm italic" style={{ color: palette.muted }}>
                  {formatQuote(arch.quote)}
                </p>
              )}
            </div>
          )}

          {activeChip === "kryptonite" && (
            <div>
              <h4 className="font-serif text-base font-semibold" style={{ color: palette.text }}>
                Криптонит
              </h4>
              {ticket.kryptoniteBook?.title ? (
                <p className="mt-2 font-serif text-lg font-semibold" style={{ color: palette.secondary }}>
                  {ticket.kryptoniteBook.title}
                </p>
              ) : (
                <p className="mt-2 font-serif text-lg font-semibold" style={{ color: palette.secondary }}>
                  Криптонит не определён
                </p>
              )}
              <p className="mt-2 text-sm leading-relaxed" style={{ color: palette.muted }}>
                Книга-криптонит — та, что цепляет больнее всего: с ней ваш читательский вкус
                встречается с собственной уязвимостью.
              </p>
            </div>
          )}

          {activeChip === "radar" && (
            <div>
              <h4 className="font-serif text-base font-semibold" style={{ color: palette.text }}>
                6-осевой радар
              </h4>
              <ul className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
                {RADAR_AXES.map(({ key, label }) => (
                  <li key={key} className="flex items-center justify-between gap-3">
                    <span style={{ color: palette.muted }}>{label}</span>
                    <span
                      className="font-mono font-semibold tabular-nums"
                      style={{ color: palette.text }}
                    >
                      {ticket.axes[key] ?? 0}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div
            className="mt-4 flex items-center gap-1.5 border-t pt-3 text-xs"
            style={{ borderColor: palette.border, color: palette.muted }}
          >
            <MapPin className="h-3.5 w-3.5 shrink-0" style={{ color: palette.primary }} aria-hidden="true" />
            <span className="font-semibold" style={{ color: palette.primary }}>
              Где на билете
            </span>
            <span>
              {activeChip === "id" && "— сверху по центру · номер с золотым тиснением"}
              {activeChip === "seal" && "— правый верхний угол, печать ордена"}
              {activeChip === "kryptonite" && "— нижний ряд книг, четвёртый томик с меткой «Криптонит»"}
              {activeChip === "radar" && "— правая часть билета, шестиугольный радар под бейджами"}
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}
