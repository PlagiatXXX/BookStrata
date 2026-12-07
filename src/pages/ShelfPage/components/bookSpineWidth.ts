const MIN_PAGE_COUNT = 100;
const MAX_PAGE_COUNT = 1000;
const MIN_WIDTH = 16;
const MAX_WIDTH = 44;
const UNKNOWN_PAGE_COUNT_WIDTH = 28;

export function getBookSpineWidth(pageCount: number | null | undefined): number {
  if (
    pageCount == null ||
    !Number.isSafeInteger(pageCount) ||
    pageCount <= 0
  ) {
    return UNKNOWN_PAGE_COUNT_WIDTH;
  }

  const boundedPageCount = Math.min(
    MAX_PAGE_COUNT,
    Math.max(MIN_PAGE_COUNT, pageCount),
  );
  const pageRatio =
    (boundedPageCount - MIN_PAGE_COUNT) / (MAX_PAGE_COUNT - MIN_PAGE_COUNT);

  return Math.round(MIN_WIDTH + pageRatio * (MAX_WIDTH - MIN_WIDTH));
}
