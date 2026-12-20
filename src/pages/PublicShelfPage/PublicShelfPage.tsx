import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ApiRequestError } from "@/lib/api-client";
import { BookMarked, Check, ChevronUp, Eye, Flame, Heart, Library, Lock } from "lucide-react";
import { DashboardLayout } from "@/layouts/DashboardLayout/DashboardLayout";
import { SEOHead } from "@/components/SEO/SEOHead";
import { Breadcrumbs } from "@/components/SEO/Breadcrumbs";
import { fetchPublicShelf, type ShelfBookEntry, type ShelfStatus } from "@/lib/shelfApi";
import { trackShelfEvent } from "@/lib/shelfAnalytics";
import type { Book } from "@/types";
import { proxyImageUrl } from "@/utils/imageProxy";
import { BookcasePreview } from "@/pages/ShelfPage/components/BookcasePreview";
import { ShelfBookDetails } from "@/pages/ShelfPage/components/ShelfBookDetails";
import "@/pages/ShelfPage/ShelfPage.css";

type ShelfTab = ShelfStatus | "all";

const TABS: Array<{
  status: ShelfTab;
  label: string;
  icon: typeof BookMarked;
}> = [
  { status: "all", label: "Все книги", icon: Library },
  { status: "reading", label: "Читаю", icon: BookMarked },
  { status: "read", label: "Прочитано", icon: Check },
  { status: "want_to_read", label: "Хочу прочитать", icon: Heart },
  { status: "anhol", label: "Анхол", icon: Flame },
];

function toBook(entry: ShelfBookEntry): Book {
  return {
    id: String(entry.bookId),
    title: entry.book.title,
    author: entry.book.author ?? "",
    coverImageUrl: entry.book.coverImageUrl,
    genre: entry.book.genre ?? "",
    description: entry.book.description ?? "",
    slug: entry.book.slug,
    pageCount: entry.book.pageCount,
  };
}

const noopAsync = async () => undefined;
const noop = () => undefined;

export default function PublicShelfPage() {
  const { username = "" } = useParams<{ username: string }>();
  const [activeTab, setActiveTab] = useState<ShelfTab>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [sheetExpanded, setSheetExpanded] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["public-shelf", username],
    queryFn: () => fetchPublicShelf(username),
    enabled: Boolean(username),
  });

  const entries = useMemo(() => data?.entries ?? [], [data]);
  const hasEntries = Boolean(data && "entries" in data && data.entries);
  const counts = useMemo(() => {
    const result: Record<ShelfTab, number> = {
      all: entries.length,
      reading: 0,
      read: 0,
      want_to_read: 0,
      anhol: 0,
    };
    for (const entry of entries) result[entry.status] += 1;
    return result;
  }, [entries]);

  const activeEntries =
    activeTab === "all"
      ? entries
      : entries.filter((entry) => entry.status === activeTab);
  // Одна-единственная книга стоит закрытым корешком и открывается по клику;
  // обратный клик по открытой книге снова складывает её (dismissed)
  const selectedEntry =
    activeEntries.find((entry) => String(entry.bookId) === selectedId) ??
    (dismissed || activeEntries.length === 1
      ? undefined
      : activeEntries[activeEntries.length - 1]);

  const booksByStatus = useMemo(
    () => ({
      reading: entries.filter((e) => e.status === "reading").map(toBook),
      read: entries.filter((e) => e.status === "read").map(toBook),
      want_to_read: entries
        .filter((e) => e.status === "want_to_read")
        .map(toBook),
      anhol: entries.filter((e) => e.status === "anhol").map(toBook),
    }),
    [entries],
  );

  const owner = data?.owner;
  const isStaffPreview = Boolean(
    data && !data.isPublic && "isStaffPreview" in data && data.isStaffPreview,
  );
  const isPublic = data?.isPublic ?? false;
  const ogDescription = isPublic
    ? `Полка пользователя ${username} на BookStrata: ${counts.all} книг — ${counts.read} прочитано, ${counts.reading} читаю, ${counts.want_to_read} в планах. Загляни в гости!`
    : `Полка пользователя ${username} закрыта для просмотра`;

  return (
    <DashboardLayout bgVariant="clay" showSearch={false}>
      <SEOHead
        title={`Полка ${username} — BookStrata`}
        description={ogDescription}
        image={`/api/shelf/public/${encodeURIComponent(username)}/og-image.png`}
        url={`/users/${encodeURIComponent(username)}/shelf`}
        noindex={!isPublic}
      />
      <div className="clay-shelf max-w-6xl mx-auto px-4 sm:px-6 pb-24 w-full">
        <Breadcrumbs
          theme="light"
          className="mb-4"
          items={[
            { label: "Главная", href: "/" },
            ...(owner
              ? [{ label: owner.username, href: `/users/${owner.id}` }]
              : []),
            { label: "Полка" },
          ]}
        />

        {isLoading ? (
          <div className="flex justify-center py-16" role="status">
            Загружаем полку…
          </div>
        ) : isError || !data ? (
          <div className="clay-card p-8 text-center max-w-xl mx-auto mt-10">
            <h1 className="text-xl font-black mb-2">
              {error instanceof ApiRequestError && error.status === 404
                ? "Пользователь не найден"
                : "Не удалось загрузить полку"}
            </h1>
            <p className="text-sm text-(--theme-text-muted) mb-5">
              {error instanceof ApiRequestError && error.status === 404
                ? "Возможно, ссылка устарела или имя пользователя указано неверно."
                : "Проверьте подключение и попробуйте загрузить полку ещё раз."}
            </p>
            {!(error instanceof ApiRequestError && error.status === 404) && (
              <button onClick={() => void refetch()} className="clay-btn clay-btn-primary clay-btn-sm mr-2">
                Попробовать снова
              </button>
            )}
            <Link to="/" className="clay-btn clay-btn-soft clay-btn-sm">
              На главную
            </Link>
          </div>
        ) : !hasEntries ? (
          <div className="clay-card p-8 text-center max-w-xl mx-auto mt-10">
            <Lock size={40} className="mx-auto mb-4 text-(--theme-text-muted)" aria-hidden="true" />
            <h1 className="text-xl font-black mb-2">
              Полка пользователя {owner?.username} закрыта
            </h1>
            <p className="text-sm text-(--theme-text-muted) mb-5">
              Владелец закрыл доступ к своей полке. Попросите его открыть
              полку — и вы сможете заглянуть в гости.
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              <Link to="/shelf" className="clay-btn clay-btn-primary clay-btn-sm">
                Создать свою полку
              </Link>
              <Link to="/" className="clay-btn clay-btn-soft clay-btn-sm">
                На главную
              </Link>
            </div>
          </div>
        ) : (
          <>
            <header className="flex items-center gap-4 mb-6">
              {owner?.avatarUrl && (
                <img
                  src={proxyImageUrl(owner.avatarUrl, 96)}
                  alt=""
                  className="size-16 rounded-full object-cover border-2 border-(--theme-border)"
                />
              )}
              <div className="min-w-0">
                <h1 className="text-2xl font-black leading-tight">
                  Полка {owner?.username}
                </h1>
                <p className="text-sm text-(--theme-text-muted) mt-1">
                  {counts.all} книг · {counts.read} прочитано · {counts.reading}{" "}
                  читаю · {counts.want_to_read} в планах
                  {counts.anhol > 0 && <> · {counts.anhol} в анхоле</>}
                </p>
                {owner?.bio && (
                  <p className="text-sm text-(--theme-text-muted) mt-1">{owner.bio}</p>
                )}
              </div>
            </header>

            {isStaffPreview && (
              <div className="mb-4 flex items-center gap-2 rounded-xl border border-amber-300/60 bg-amber-100/70 px-4 py-2.5 text-sm font-bold text-amber-900">
                <Eye size={16} aria-hidden="true" />
                Приватная полка — вы видите её как администратор
              </div>
            )}
            <div className="shelf-tabs" role="tablist" aria-label="Статусы книг">
              {TABS.map(({ status, label, icon: Icon }) => (
                <button
                  key={status}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === status}
                  className={`shelf-tabs__tab${activeTab === status ? " is-active" : ""}`}
                  onClick={() => {
                    if (activeTab === status) return;
                    setActiveTab(status);
                    if (!isStaffPreview) {
                      trackShelfEvent("shelf_tab_changed", {
                        source: "public_shelf", fromStatus: activeTab, toStatus: status,
                      });
                    }
                  }}
                >
                  <Icon size={16} aria-hidden="true" />
                  <span>{label}</span>
                  <span className="shelf-tabs__count">{counts[status]}</span>
                </button>
              ))}
            </div>

            {entries.length === 0 ? (
              <div className="clay-card p-8 text-center">
                <p className="text-(--theme-text-muted)">
                  На этой полке пока пусто.
                </p>
              </div>
            ) : (
              <div className="shelf-layout">
                <div className="shelf-layout__main">
                  <BookcasePreview
                    readBooks={booksByStatus.read}
                    readingBooks={booksByStatus.reading}
                    wantToReadBooks={booksByStatus.want_to_read}
                    activeStatus={activeTab}
                    showHeader={false}
                    showFilters={false}
                    isLoading={false}
                    onAddBook={noop}
                    soundEnabled={false}
                    selectedBookId={
                      selectedEntry ? String(selectedEntry.bookId) : ""
                    }
                    onBookSelect={(book, isAlreadyOpen) => {
                      if (isAlreadyOpen) {
                        setSelectedId(null);
                        setDismissed(true);
                      } else {
                        if (!isStaffPreview) {
                          trackShelfEvent("shelf_book_opened", {
                            source: "public_shelf",
                            bookId: book.id,
                            status: activeEntries.find((entry) => String(entry.bookId) === book.id)?.status,
                          });
                        }
                        setSelectedId(book.id);
                        setDismissed(false);
                      }
                      setSheetExpanded(false);
                    }}
                  />
                </div>

                {sheetExpanded && selectedEntry && (
                  <div
                    className="shelf-panel-backdrop"
                    aria-hidden="true"
                    onClick={() => setSheetExpanded(false)}
                  />
                )}

                <aside
                  className={`shelf-panel${sheetExpanded ? " is-open" : ""}`}
                  aria-label="Карточка книги"
                >
                  {selectedEntry && (
                    <ShelfBookDetails
                      key={`${selectedEntry.bookId}-${selectedEntry.status}`}
                      entry={selectedEntry}
                      readOnly
                      onSetStatus={noop}
                      onCreateSession={noopAsync}
                      onUpdateSession={noopAsync}
                      onDeleteSession={noopAsync}
                      onUpdatePlannedStartDate={noopAsync}
                      onRequestClearHistory={noop}
                      onRequestRemoveFromShelf={noop}
                      isSaving={false}
                    />
                  )}
                </aside>

                {selectedEntry && !sheetExpanded && (
                  <button
                    type="button"
                    className="shelf-peek"
                    aria-label={`Подробнее о книге «${selectedEntry.book.title}»`}
                    onClick={() => setSheetExpanded(true)}
                  >
                    {selectedEntry.book.coverImageUrl ? (
                      <img
                        className="shelf-peek__cover"
                        src={proxyImageUrl(selectedEntry.book.coverImageUrl)}
                        alt=""
                      />
                    ) : (
                      <span className="shelf-peek__cover shelf-peek__cover--empty" aria-hidden="true" />
                    )}
                    <span className="shelf-peek__text">
                      <span className="shelf-peek__title">
                        {selectedEntry.book.title}
                      </span>
                      {selectedEntry.book.author && (
                        <span className="shelf-peek__author">
                          {selectedEntry.book.author}
                        </span>
                      )}
                    </span>
                    <span className="shelf-peek__more">
                      Подробнее
                      <ChevronUp size={16} aria-hidden="true" />
                    </span>
                  </button>
                )}
              </div>
            )}

            <div className="clay-card p-5 mt-8 text-center">
              <p className="text-sm text-(--theme-text-muted) mb-3">
                Захотелось так же? Создайте свою полку и соберите книги, которые
                читали, читаете и хотите прочитать.
              </p>
              <Link to="/shelf" className="clay-btn clay-btn-primary clay-btn-sm">
                Создать свою полку
              </Link>
            </div>
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
