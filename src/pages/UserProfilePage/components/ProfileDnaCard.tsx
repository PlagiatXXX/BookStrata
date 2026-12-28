import { ExternalLink } from "lucide-react"
import { Link } from "react-router-dom"
import type { PublicUserDna } from "@/lib/userApi"
import type { DnaAxesData, DnaBookItemData } from "@/lib/readingDnaApi"
import { ArchivalTicketCard } from "@/pages/ReadingDnaPage/components/ArchivalTicketCard"

export interface ProfileDnaCardProps {
  dna: PublicUserDna | null
  isOwner: boolean
  axes?: DnaAxesData | null
  favoriteBooks?: (DnaBookItemData | null)[]
  kryptoniteBook?: DnaBookItemData | null
}

/**
 * Читательский билет ДНК (Obsidian Collector).
 * - При наличии билета — заголовок с экспортом и ArchivalTicketCard со всеми эффектами.
 * - При отсутствии — пунктирная карточка с CTA владельцу, посетителю — заглушка.
 */
export function ProfileDnaCard({
  dna,
  isOwner,
  axes,
  favoriteBooks = [],
  kryptoniteBook = null,
}: ProfileDnaCardProps) {
  if (!dna) {
    return (
      <section
        className="card profile-dna-card"
        style={{ borderStyle: "dashed", display: "flex", flexDirection: "column" }}
        aria-label="Читательский ДНК"
      >
        <h2 className="h" style={{ margin: "0 0 4px" }}>
          Читательский ДНК
        </h2>
        <div className="m" style={{ marginBottom: 14 }}>
          Литературный психотип, оси восприятия и совместимость
        </div>

        {isOwner ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 14, flex: 1, justifyContent: "space-between" }}>
            <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6, color: "#CFD2E0" }}>
              Вы ещё не прошли тест на читательский ДНК. Пройдите 6 осей восприятия, найдите свой архетип и откройте литературных близнецов.
            </p>
            <div>
              <Link to="/reading-dna" className="btn pri" style={{ textDecoration: "none", display: "inline-flex" }}>
                Пройти тест
              </Link>
            </div>
          </div>
        ) : (
          <p className="m" style={{ margin: 0, lineHeight: 1.5 }}>
            Пользователь пока не прошёл тест на читательский ДНК.
          </p>
        )}
      </section>
    )
  }

  const hasAxes = !!axes && Object.values(axes).some((v) => (v ?? 0) > 0)
  const ticketHref = `/reading-dna?ticket=${dna.ticketNumber}`

  return (
    <section className="card" aria-label="Читательский ДНК" style={{ padding: 22 }}>
      <div className="profile-dna-card__header">
        <h2 className="h" style={{ margin: 0 }}>
          Читательский ДНК
        </h2>
        <Link to={ticketHref} className="profile-dna-card__export">
          <ExternalLink size={13} aria-hidden="true" />
          Экспорт карты
        </Link>
      </div>
      <Link
        to={ticketHref}
        className="block transition-transform hover:scale-[1.01]"
        style={{ textDecoration: "none" }}
        aria-label={`${dna.archetypeName} #${dna.ticketNumber}`}
      >
        {hasAxes ? (
          <ArchivalTicketCard
            ticketNumber={dna.ticketNumber}
            archetypeName={dna.archetypeName}
            axes={axes!}
            favoriteBooks={favoriteBooks}
            kryptoniteBook={kryptoniteBook}
            theme="dark"
            isSealed={true}
          />
        ) : (
          <div
            style={{
              background:
                "radial-gradient(120% 90% at 85% 15%, rgba(226, 185, 111, 0.12) 0%, rgba(26, 20, 14, 0.95) 52%, #0F1016 100%)",
              border: "1px solid rgba(226, 185, 111, 0.35)",
              borderRadius: 14,
              padding: 18,
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
              <b className="profile-serif" style={{ fontSize: 20, color: "#E2B96F" }}>{dna.archetypeName}</b>
              <span className="m" style={{ fontFamily: "'JetBrains Mono', monospace" }}>#{dna.ticketNumber}</span>
            </div>
            {dna.motto && (
              <p style={{ margin: 0, fontSize: 13, color: "#CFD2E0", fontStyle: "italic" }}>
                «{dna.motto}»
              </p>
            )}
          </div>
        )}
      </Link>
    </section>
  )
}
