import type { ProfileTopPick } from "../hooks/useProfileTopPicks";

interface ProfileRecentPicksProps {
  picks: ProfileTopPick[];
  isLoading?: boolean;
  onOpen: (tierListId: string) => void;
}

/**
 * «Недавние оценки S-ранга»: реальные книги из S-тира публичных тир-листов.
 * Если данных пока нет — показывает пустое состояние.
 */
export function ProfileRecentPicks({
  picks,
  isLoading = false,
  onOpen,
}: ProfileRecentPicksProps) {
  return (
    <section aria-label="Недавние оценки S-ранга" className="card profile-picks-card">
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 14 }}>
        <h2 className="h" style={{ margin: 0 }}>
          Недавние оценки S-ранга
        </h2>
        <span
          style={{
            fontFamily: "'JetBrains Mono', ui-monospace, monospace",
            fontSize: 10,
            color: "#E2B96F",
            letterSpacing: "0.08em",
          }}
        >
          ЛУЧШИЕ ОЦЕНКИ
        </span>
      </div>

      {isLoading ? (
        <div aria-busy="true" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {Array.from({ length: 3 }, (_, i) => (
            <div
              key={i}
              aria-hidden="true"
              style={{ height: 52, borderRadius: 10, background: "#181B26", opacity: 0.7 }}
            />
          ))}
        </div>
      ) : picks.length === 0 ? (
        <p className="m" style={{ margin: 0 }}>
          Пока нет оценок S-ранга — поставьте книгу в S-тир публичного тир-листа.
        </p>
      ) : (
        <ul className="profile-picks-list">
          {picks.map((pick) => (
            <li key={`${pick.tierListId}-${pick.bookTitle}`}>
              <button
                type="button"
                className="profile-pick-row"
                onClick={() => onOpen(pick.tierListId)}
              >
                <span className="profile-pick-row__main">
                  <span className="profile-pick-row__book">
                    {pick.bookTitle}
                    {pick.bookAuthor ? ` · ${pick.bookAuthor}` : ""}
                  </span>
                </span>
                <span className="profile-pick-row__shelf" title={pick.tierListTitle}>
                  {pick.tierListTitle}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
