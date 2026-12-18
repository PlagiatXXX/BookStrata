import type { ReactNode } from "react"
import type { CategoryId } from "@/data/genre-taxonomy"
import type { PublicUserDna } from "@/lib/userApi"
import type { DnaAxesData, DnaBookItemData } from "@/lib/readingDnaApi"
import type { TierListShort } from "@/lib/tierListApi"
import { ProfileGenres } from "./ProfileGenres"
import { ProfileDnaCard } from "./ProfileDnaCard"
import { ProfileTierLists } from "./ProfileTierLists"

interface ProfileOverviewProps {
  mode: "owner" | "visitor"
  genres: CategoryId[]
  dna: PublicUserDna | null
  dnaAxes?: DnaAxesData | null
  dnaFavoriteBooks?: (DnaBookItemData | null)[]
  dnaKryptoniteBook?: DnaBookItemData | null
  tierLists: TierListShort[]
  tierListsLoading?: boolean
  achievementsSlot?: ReactNode
  achievementsXp?: number
  recentPicksSlot?: ReactNode
  onEditGenres?: () => void
  onOpenAchievements?: () => void
  onOpenTierList: (id: string) => void
}

/**
 * Вкладка «Обзор» (спека §6.5, макет обзор). Порядок:
 * 2 колонки (жанры + читательский ДНК слева, достижения справа) + публичные тир-листы снизу.
 */
export function ProfileOverview({
  mode,
  genres,
  dna,
  dnaAxes,
  dnaFavoriteBooks,
  dnaKryptoniteBook,
  tierLists,
  tierListsLoading = false,
  achievementsSlot,
  achievementsXp,
  recentPicksSlot,
  onEditGenres,
  onOpenAchievements: _onOpenAchievements,
  onOpenTierList,
}: ProfileOverviewProps) {
  const isOwner = mode === "owner"

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      {/* Верхний ряд: жанры и S-ранги слева, Читательский билет справа */}
      <div className="profile-overview-layout">
        <div className="profile-overview-left">
          <ProfileGenres genres={genres} isOwner={isOwner} onEdit={onEditGenres} />
          {recentPicksSlot}
        </div>
        <ProfileDnaCard
          dna={dna}
          isOwner={isOwner}
          axes={dnaAxes}
          favoriteBooks={dnaFavoriteBooks}
          kryptoniteBook={dnaKryptoniteBook}
        />
      </div>

      {/* Публичные тир-листы выше достижений */}
      <ProfileTierLists
        tierLists={tierLists}
        isLoading={tierListsLoading}
        isOwner={isOwner}
        onOpen={onOpenTierList}
      />

      {/* Секция достижений ниже */}
      {achievementsSlot && (
        <section
          aria-label="Достижения"
          className="card"
          style={{ display: "flex", flexDirection: "column" }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
            <h2 className="h">Достижения</h2>
            {typeof achievementsXp === "number" && achievementsXp > 0 && (
              <span
                style={{
                  fontFamily: "'JetBrains Mono', monospace",
                  fontSize: 12,
                  color: "#E2B96F",
                  marginBottom: 14,
                }}
              >
                +{achievementsXp} XP получено
              </span>
            )}
          </div>
          <div style={{ flex: 1 }}>{achievementsSlot}</div>
        </section>
      )}
    </div>
  )
}
