import { useRef, useState } from "react";
import type {
  DnaArchetypeCatalogItem,
  DnaAxesData,
  DailyStateData,
  ReadingDnaResponseData,
} from "@/lib/readingDnaApi";
import type { DnaTheme } from "../ReadingDnaPage";
import { MOOD_PRESETS, type MoodPresetId } from "../domain/moodPresets";
import { DailyDnaCard } from "./DailyDnaCard";
import { BukstrazhPreviewCard } from "./BukstrazhPreviewCard";
import { MoodBookMatch } from "./MoodBookMatch";
import { DuelsTwinsTab } from "./DuelsTwinsTab";
import { AnatomyTab } from "./AnatomyTab";

export interface TicketLabSectionProps {
  ticket: ReadingDnaResponseData;
  axes: DnaAxesData;
  adjustmentNote?: string;
  excludeBookIds?: number[];
  rarityPercent?: number | null;
  archetypes: DnaArchetypeCatalogItem[];
  theme: DnaTheme;
  dailyState?: DailyStateData;
  onDailyAnswer: (templateId: string, optionIndex: number) => void;
  onDailyReplace: () => void;
  isDailyAnswering?: boolean;
  isDailyReplacing?: boolean;
  isOwnerSealedTicketView: boolean;
  onOpenBukstrazh: () => void;
  onCopyChallengeLink: () => Promise<boolean> | void;
  onCopyTicketNumber?: () => void;
}

type LabMode = "pulse" | "social" | "anatomy";

const TABS: Array<{
  id: LabMode;
  label: string;
}> = [
  { id: "pulse", label: "Пульс и подбор" },
  { id: "social", label: "Дуэли и близнецы" },
  { id: "anatomy", label: "Эволюция и анатомия" },
];

const PALETTE = {
  dark: {
    surface: "#251E18",
    surfaceLow: "#211A14",
    surfaceHigh: "#302922",
    border: "rgba(201,163,91,0.3)",
    primary: "#F2CA7B",
    onPrimary: "#402D00",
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
    onPrimary: "#ffffff",
    secondary: "#b3412f",
    text: "#2e2a24",
    muted: "#6f6553",
    activeBg: "rgba(138,87,23,0.1)",
  },
} as const;

export function TicketLabSection({
  ticket,
  axes,
  adjustmentNote,
  excludeBookIds,
  rarityPercent,
  archetypes,
  theme,
  dailyState,
  onDailyAnswer,
  onDailyReplace,
  isDailyAnswering,
  isDailyReplacing,
  isOwnerSealedTicketView,
  onOpenBukstrazh,
  onCopyChallengeLink,
  onCopyTicketNumber,
}: TicketLabSectionProps) {
  const isDark = theme === "dark";
  const palette = isDark ? PALETTE.dark : PALETTE.craft;
  const [labMode, setLabMode] = useState<LabMode>("pulse");
  const [moodPreset, setMoodPreset] = useState<MoodPresetId>("epic");
  const tabRefs = useRef<Record<LabMode, HTMLButtonElement | null>>({
    pulse: null,
    social: null,
    anatomy: null,
  });

  const handleTabKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    index: number
  ) => {
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") {
      nextIndex = (index + 1) % TABS.length;
    } else if (event.key === "ArrowLeft") {
      nextIndex = (index - 1 + TABS.length) % TABS.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = TABS.length - 1;
    }
    if (nextIndex === null) return;
    event.preventDefault();
    const nextTab = TABS[nextIndex];
    if (!nextTab) return;
    setLabMode(nextTab.id);
    tabRefs.current[nextTab.id]?.focus();
  };

  return (
    <section
      className="flex flex-col gap-4"
      style={{ color: palette.text }}
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div
          role="tablist"
          aria-label="Разделы читательского билета"
          className="inline-flex items-center gap-1 rounded-full border p-1"
          style={{
            background: palette.surfaceLow,
            borderColor: palette.border,
          }}
        >
          {TABS.map((tab, index) => {
            const active = labMode === tab.id;
            return (
              <button
                key={tab.id}
                ref={(node) => {
                  tabRefs.current[tab.id] = node;
                }}
                id={`ticket-lab-tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={active}
                aria-controls={`ticket-lab-panel-${tab.id}`}
                tabIndex={active ? 0 : -1}
                onClick={() => setLabMode(tab.id)}
                onKeyDown={(event) => handleTabKeyDown(event, index)}
                className="inline-flex items-center justify-center rounded-full px-4 py-2 text-sm leading-5 font-semibold transition-colors cursor-pointer whitespace-nowrap"
                style={{
                  background: active ? palette.primary : "transparent",
                  color: active ? palette.onPrimary : palette.muted,
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div
          role="group"
          aria-label="Настроение подборки"
          className="flex items-center gap-1"
        >
          <span
            className="mr-1 text-xs leading-4 font-semibold uppercase tracking-[0.6px]"
            style={{ color: palette.muted }}
          >
            Настроение:
          </span>
          {MOOD_PRESETS.map((preset) => {
            const active = moodPreset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={active}
                onClick={() => setMoodPreset(preset.id)}
                className="rounded-full border px-2 py-1 text-xs leading-4 font-semibold transition-colors cursor-pointer whitespace-nowrap"
                style={{
                  borderColor: active ? palette.primary : palette.border,
                  background: active ? palette.surfaceHigh : palette.surface,
                  color: active ? palette.primary : palette.muted,
                }}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>

      {labMode === "pulse" && (
        <div
          id="ticket-lab-panel-pulse"
          role="tabpanel"
          aria-labelledby="ticket-lab-tab-pulse"
          className="grid grid-cols-1 gap-4 lg:grid-cols-2"
        >
          <div className="flex flex-col gap-4">
            {isOwnerSealedTicketView && dailyState && (
              <DailyDnaCard
                state={dailyState}
                onAnswer={onDailyAnswer}
                onReplace={onDailyReplace}
                isAnswering={isDailyAnswering}
                isReplacing={isDailyReplacing}
                theme={theme}
              />
            )}
            <BukstrazhPreviewCard theme={theme} onOpen={onOpenBukstrazh} />
          </div>
          <MoodBookMatch
            axes={axes}
            preset={moodPreset}
            excludeBookIds={excludeBookIds}
            theme={theme}
            adjustmentNote={adjustmentNote}
          />
        </div>
      )}

      {labMode === "social" && (
        <div
          id="ticket-lab-panel-social"
          role="tabpanel"
          aria-labelledby="ticket-lab-tab-social"
        >
          <DuelsTwinsTab
            ticketNumber={ticket.ticketNumber}
            theme={theme}
            onCopyChallengeLink={onCopyChallengeLink}
          />
        </div>
      )}

      {labMode === "anatomy" && (
        <div
          id="ticket-lab-panel-anatomy"
          role="tabpanel"
          aria-labelledby="ticket-lab-tab-anatomy"
        >
          <AnatomyTab
            ticket={ticket}
            rarityPercent={rarityPercent}
            archetypes={archetypes}
            theme={theme}
            onCopyTicketNumber={onCopyTicketNumber}
          />
        </div>
      )}
    </section>
  );
}
