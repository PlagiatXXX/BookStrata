import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Send, ShieldAlert, Swords, Users } from "lucide-react";
import {
  getTicketDuels,
  getReadingTwins,
  type ReadingDnaDuelEntryData,
  type ReadingDnaTwinData,
} from "@/lib/readingDnaApi";
import type { DnaTheme } from "../ReadingDnaPage";

export interface DuelsTwinsTabProps {
  ticketNumber: string;
  theme: DnaTheme;
  onCopyChallengeLink: () => Promise<boolean> | void;
}

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

function directionLabel(direction?: "incoming" | "outgoing"): string | null {
  if (direction === "incoming") return "Входящая";
  if (direction === "outgoing") return "Исходящая";
  return null;
}

export function DuelsTwinsTab({
  ticketNumber,
  theme,
  onCopyChallengeLink,
}: DuelsTwinsTabProps) {
  const isDark = theme === "dark";
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [sent, setSent] = useState(false);
  const [stateTicketNumber, setStateTicketNumber] = useState(ticketNumber);

  if (stateTicketNumber !== ticketNumber) {
    setStateTicketNumber(ticketNumber);
    setSelectedId(null);
    setSent(false);
  }

  const { data: duelsData, isLoading: duelsLoading } = useQuery({
    queryKey: ["readingDna", "ticketDuels", ticketNumber],
    queryFn: () => getTicketDuels(ticketNumber, 10),
    enabled: Boolean(ticketNumber),
    staleTime: 2 * 60_000,
  });

  const { data: twinsData, isLoading: twinsLoading } = useQuery({
    queryKey: ["readingDna", "twins", ticketNumber],
    queryFn: () => getReadingTwins(ticketNumber, 4),
    enabled: Boolean(ticketNumber),
    staleTime: 5 * 60_000,
  });

  const recentDuels: ReadingDnaDuelEntryData[] =
    duelsData?.recentDuels ?? [];
  const selectedDuel =
    recentDuels.find((duel) => duel.id === selectedId) ??
    recentDuels[0] ??
    null;
  const twins: ReadingDnaTwinData[] = twinsData?.twins ?? [];

  const palette = isDark
    ? {
        surface: "#251E18",
        surfaceLow: "#211A14",
        surfaceHigh: "#302922",
        border: "rgba(201,163,91,0.3)",
        primary: "#F2CA7B",
        secondary: "#C44554",
        match: "#3E8E63",
        matchText: "#A7E8C3",
        text: "#EEE0D6",
        muted: "#D1C5B3",
      }
    : {
        surface: "#fffdf7",
        surfaceLow: "#fbf8f2",
        surfaceHigh: "#f5efe4",
        border: "rgba(59,110,168,0.28)",
        primary: "#8a5717",
        secondary: "#b3412f",
        match: "#2f7a52",
        matchText: "#1e5c3a",
        text: "#2e2a24",
        muted: "#6f6553",
      };

  const selectDuel = (id: number) => {
    setSelectedId(id);
    setSent(false);
  };

  const handleRematch = async () => {
    try {
      const ok = await onCopyChallengeLink();
      if (ok === false) {
        setSent(false);
        return;
      }
      setSent(true);
    } catch {
      setSent(false);
    }
  };

  return (
    <div
      className="grid grid-cols-1 lg:grid-cols-2 gap-4"
      style={{ color: palette.text }}
    >
      {/* Левая карточка: история дуэлей */}
      <section
        aria-label="Дуэли"
        className="rounded-2xl border p-4 flex flex-col gap-3"
        style={{ background: palette.surface, borderColor: palette.border }}
      >
        <header className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Swords size={16} style={{ color: palette.primary }} />
            <h3 className="text-sm font-bold">Дуэли</h3>
          </div>
          {duelsData && (
            <span
              className="text-[11px] font-mono"
              style={{ color: palette.muted }}
            >
              {duelsData.totalDuels} всего
            </span>
          )}
        </header>

        {duelsLoading ? (
          <div data-loading className="space-y-2">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="h-12 rounded-xl animate-pulse"
                style={{ background: palette.surfaceHigh }}
              />
            ))}
          </div>
        ) : recentDuels.length === 0 ? (
          <p
            className="text-xs leading-relaxed py-2"
            style={{ color: palette.muted }}
          >
            Дуэлей пока нет — скопируйте ссылку-вызов и узнайте, чей вкус
            опаснее.
          </p>
        ) : (
          <>
            <div className="space-y-1.5" aria-label="Список дуэлей">
              {recentDuels.map((duel) => {
                const active = selectedDuel?.id === duel.id;
                const dir = directionLabel(duel.direction);
                return (
                  <button
                    key={duel.id}
                    type="button"
                    onClick={() => selectDuel(duel.id)}
                    aria-pressed={active}
                    className="w-full text-left rounded-xl border px-3 py-2 flex items-center gap-2.5 transition-colors"
                    style={{
                      background: active
                        ? palette.surfaceHigh
                        : palette.surfaceLow,
                      borderColor: active ? palette.primary : palette.border,
                    }}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5">
                        <span className="text-xs font-semibold truncate">
                          {duel.opponentName}
                        </span>
                        {duel.kryptoniteConflict && (
                          <ShieldAlert
                            size={12}
                            style={{ color: palette.secondary }}
                            aria-label="Конфликт криптонитов"
                          />
                        )}
                      </span>
                      <span
                        className="block text-[11px] truncate"
                        style={{ color: palette.muted }}
                      >
                        {dir ? `${dir} · ` : ""}
                        {formatDate(duel.createdAt)}
                      </span>
                    </span>
                    <span
                      className="text-xs font-mono font-bold px-2 py-0.5 rounded-md shrink-0"
                      style={{
                        background: palette.match,
                        color: palette.matchText,
                      }}
                    >
                      {duel.compatibility}%
                    </span>
                  </button>
                );
              })}
            </div>

            {selectedDuel && (
              <div
                role="region"
                aria-label="Детали дуэли"
                className="rounded-xl border p-3 space-y-2"
                style={{
                  background: palette.surfaceLow,
                  borderColor: palette.border,
                }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-bold truncate">
                      {selectedDuel.opponentName}
                    </div>
                    <div
                      className="text-[11px]"
                      style={{ color: palette.muted }}
                    >
                      {selectedDuel.opponentTicketNumber
                        ? `#${selectedDuel.opponentTicketNumber}`
                        : "Билет скрыт"}
                      {selectedDuel.opponentArchetypeName
                        ? ` · ${selectedDuel.opponentArchetypeName}`
                        : ""}
                    </div>
                  </div>
                  <div
                    className="text-right shrink-0"
                    style={{ color: palette.muted }}
                  >
                    <div className="text-[10px] uppercase tracking-wider">
                      Совместимость
                    </div>
                    <div
                      className="text-sm font-mono font-bold"
                      style={{ color: palette.matchText }}
                    >
                      {selectedDuel.compatibility}%
                    </div>
                  </div>
                </div>

                {selectedDuel.verdict && (
                  <p
                    className="text-xs leading-relaxed"
                    style={{ color: palette.text }}
                  >
                    {selectedDuel.verdict}
                  </p>
                )}

                <div
                  className="flex flex-wrap items-center gap-2 text-[11px]"
                  style={{ color: palette.muted }}
                >
                  <span>{formatDate(selectedDuel.createdAt)}</span>
                  {directionLabel(selectedDuel.direction) && (
                    <span>· {directionLabel(selectedDuel.direction)}</span>
                  )}
                  {selectedDuel.kryptoniteConflict && (
                    <span
                      className="inline-flex items-center gap-1"
                      style={{ color: palette.secondary }}
                    >
                      <ShieldAlert size={11} />
                      Конфликт криптонитов
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleRematch}
                  disabled={sent}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-opacity disabled:opacity-80"
                  style={{
                    background: sent ? palette.match : palette.primary,
                    color: sent ? palette.matchText : palette.surfaceLow,
                  }}
                >
                  {sent ? (
                    <>✓ Вызов отправлен</>
                  ) : (
                    <>
                      <Send size={14} />
                      Вызвать на реванш
                    </>
                  )}
                </button>
              </div>
            )}
          </>
        )}
      </section>

      {/* Правая карточка: книжные близнецы */}
      <section
        aria-label="Книжные близнецы"
        className="rounded-2xl border p-4 flex flex-col gap-3"
        style={{ background: palette.surface, borderColor: palette.border }}
      >
        <header className="flex items-center gap-2">
          <Users size={16} style={{ color: palette.primary }} />
          <h3 className="text-sm font-bold">Книжные близнецы</h3>
        </header>

        {twinsLoading ? (
          <div data-loading className="space-y-2">
            {[0, 1].map((i) => (
              <div
                key={i}
                className="h-24 rounded-xl animate-pulse"
                style={{ background: palette.surfaceHigh }}
              />
            ))}
          </div>
        ) : twins.length === 0 ? (
          <p
            className="text-xs leading-relaxed py-2"
            style={{ color: palette.muted }}
          >
            Пока рядом по 6 осям никого не нашлось — вы среди первых читателей
            со своим профилем вкуса.
          </p>
        ) : (
          <div className="space-y-2">
            {twins.map((twin) => {
              const displayName =
                twin.customName?.trim() || twin.user?.username || "Читатель";
              const initial = displayName.slice(0, 1).toUpperCase();
              return (
                <div
                  key={twin.id}
                  className="rounded-xl border p-3 space-y-2.5"
                  style={{
                    background: palette.surfaceLow,
                    borderColor: palette.border,
                  }}
                >
                  <div className="flex items-center gap-2.5">
                    {twin.user?.avatarUrl ? (
                      <img
                        src={twin.user.avatarUrl}
                        alt={displayName}
                        loading="lazy"
                        className="w-9 h-9 rounded-full object-cover border shrink-0"
                        style={{ borderColor: palette.border }}
                      />
                    ) : (
                      <div
                        className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold shrink-0 border"
                        style={{
                          background: palette.surfaceHigh,
                          borderColor: palette.border,
                          color: palette.primary,
                        }}
                      >
                        {initial}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-bold truncate">
                        {displayName}
                      </div>
                      <div
                        className="text-[11px] truncate"
                        style={{ color: palette.muted }}
                      >
                        {twin.user?.username ? `@${twin.user.username} · ` : ""}
                        {twin.archetypeName} · #{twin.ticketNumber}
                      </div>
                    </div>
                    <span
                      className="text-xs font-mono font-bold px-2 py-0.5 rounded-md shrink-0"
                      style={{
                        background: palette.match,
                        color: palette.matchText,
                      }}
                    >
                      {twin.similarity}%
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled
                        className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold opacity-60 cursor-not-allowed"
                        style={{
                          background: palette.surfaceHigh,
                          borderColor: palette.border,
                          color: palette.muted,
                        }}
                      >
                        + В круг чтения
                      </button>
                      <span
                        className="text-[10px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded"
                        style={{
                          background: palette.surfaceHigh,
                          color: palette.primary,
                        }}
                      >
                        Скоро
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled
                        className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold opacity-60 cursor-not-allowed"
                        style={{
                          background: palette.surfaceHigh,
                          borderColor: palette.border,
                          color: palette.muted,
                        }}
                      >
                        Сравнить полки
                      </button>
                      <span
                        className="text-[10px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded"
                        style={{
                          background: palette.surfaceHigh,
                          color: palette.primary,
                        }}
                      >
                        Скоро
                      </span>
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
