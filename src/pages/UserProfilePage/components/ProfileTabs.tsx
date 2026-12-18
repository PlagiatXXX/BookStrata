import { Sparkles } from "lucide-react"

export type ProfileTab =
  | "overview"
  | "tier-lists"
  | "achievements"
  | "settings"

interface ProfileTabsProps {
  active: ProfileTab
  isOwner: boolean
  onChange: (tab: ProfileTab) => void
  tierListsCount?: number
  achievementsCount?: number
  lastUpdated?: string | null
}

const TABS: Array<{ id: ProfileTab; label: string }> = [
  { id: "overview", label: "Обзор" },
  { id: "tier-lists", label: "Тир-листы" },
  { id: "achievements", label: "Достижения" },
  { id: "settings", label: "Настройки" },
]

const dateFormatter = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "short",
  year: "numeric",
})

function formatUpdated(value: string): string | null {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return dateFormatter.format(date).replace(".", "")
}

/** Табы профиля (Obsidian Collector). «Настройки» видны только владельцу. */
export function ProfileTabs({
  active,
  isOwner,
  onChange,
  tierListsCount,
  achievementsCount,
  lastUpdated,
}: ProfileTabsProps) {
  const updatedLabel = lastUpdated ? formatUpdated(lastUpdated) : null
  const counts: Partial<Record<ProfileTab, number | undefined>> = {
    "tier-lists": tierListsCount,
    achievements: achievementsCount,
  }

  return (
    <div className="profile-tabs-row">
      <nav
        className="profile-tabs-nav"
        style={{
          borderBottom: "1px solid rgba(255, 255, 255, 0.08)",
          display: "flex",
          overflowX: "auto",
          gap: 0,
        }}
        role="tablist"
        aria-label="Разделы профиля"
      >
        {TABS.filter((tab) => isOwner || tab.id !== "settings").map((tab) => {
          const isActive = active === tab.id
          const count = counts[tab.id]
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onChange(tab.id)}
              className={`tab${isActive ? " on" : ""}`}
            >
              {tab.label}
              {typeof count === "number" && count > 0 && (
                <span className="profile-tabs-count" aria-hidden="true">
                  {count}
                </span>
              )}
            </button>
          )
        })}
      </nav>
      {updatedLabel && (
        <span className="profile-tabs-meta">
          <Sparkles size={14} color="#E2B96F" aria-hidden="true" />
          Последнее обновление: {updatedLabel}
        </span>
      )}
    </div>
  )
}
