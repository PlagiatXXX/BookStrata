import { apiTrackEvent } from "@/lib/analyticsApi";

export type ShelfAnalyticsSource =
  | "book_page"
  | "book_modal"
  | "collection"
  | "rankings"
  | "reading_dna"
  | "reading_intent"
  | "shelf_page"
  | "shelf_search"
  | "public_shelf"
  | "unknown";

export type ShelfAnalyticsEvent =
  | "shelf_tab_changed"
  | "shelf_book_opened"
  | "shelf_search_opened"
  | "shelf_book_added"
  | "shelf_status_changed"
  | "shelf_book_removed"
  | "shelf_books_cleared"
  | "shelf_reading_session_created"
  | "shelf_reading_session_updated"
  | "shelf_reading_session_deleted"
  | "shelf_reading_history_cleared"
  | "shelf_planned_start_updated"
  | "shelf_anhol_reason_updated"
  | "shelf_visibility_changed"
  | "shelf_share_copied"
  | "shelf_open_tierlist";

export function trackShelfEvent(
  event: ShelfAnalyticsEvent,
  meta: { source: ShelfAnalyticsSource } & Record<string, unknown>,
): void {
  const { source } = meta;
  if (source === "public_shelf") {
    void apiTrackEvent(event, { ...meta, pageType: "public" });
  } else if (source === "shelf_page" || source === "shelf_search") {
    void apiTrackEvent(event, { ...meta, pageType: "own" });
  } else {
    void apiTrackEvent(event, meta);
  }
}
