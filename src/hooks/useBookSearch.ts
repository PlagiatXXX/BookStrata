import { useState, useCallback, useEffect, useRef } from "react";
import { searchGoogleBooks, searchSiteBooks, type OpenLibraryBook } from "@/lib/bookSearchApi";
import { createLogger } from "@/lib/logger";
import { StorageService } from "@/lib/storage";

// Логгер для хука поиска книг
const logger = createLogger("BookSearch", { color: "yellow" });

// Ключ для localStorage
const SEARCH_CACHE_KEY = "book_search_cache";
const CACHE_DURATION = 1000 * 60 * 60; // 1 час

interface CachedResult {
  query: string;
  results: OpenLibraryBook[];
  timestamp: number;
}

function getCache(): Record<string, CachedResult> {
  return (
    StorageService.getJson<Record<string, CachedResult>>(SEARCH_CACHE_KEY) ?? {}
  );
}

function setCache(query: string, results: OpenLibraryBook[]) {
  try {
    const cache = getCache();
    cache[query.toLowerCase()] = {
      query,
      results,
      timestamp: Date.now(),
    };
    StorageService.setJson(SEARCH_CACHE_KEY, cache);
  } catch {
    // localStorage может быть недоступен
  }
}

function getCachedResult(query: string): OpenLibraryBook[] | null {
  const cache = getCache();
  const key = query.toLowerCase();
  const cached = cache[key];

  if (cached && Date.now() - cached.timestamp < CACHE_DURATION) {
    return cached.results;
  }
  return null;
}

interface UseBookSearchOptions {
  siteOnly?: boolean;
  cacheEnabled?: boolean;
  requireCover?: boolean;
}

interface UseBookSearchReturn {
  /** null — отмена или сбой обоих источников, 0 — успешная пустая выдача. */
  search: (query: string) => Promise<number | null>;
  searchFailed: boolean;
  loadMore: () => Promise<void>;
  results: OpenLibraryBook[];
  isLoading: boolean;
  isLoadingMore: boolean;
  hasMore: boolean;
  totalResults: number;
  clearResults: () => void;
}

export function useBookSearch(
  options: UseBookSearchOptions = {},
): UseBookSearchReturn {
  const { siteOnly = false, requireCover = true } = options;
  // Общий кэш может содержать результаты Google Books из предыдущей сессии.
  const cacheEnabled = !siteOnly && (options.cacheEnabled ?? true);

  const [results, setResults] = useState<OpenLibraryBook[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [searchFailed, setSearchFailed] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [totalResults, setTotalResults] = useState(0);
  const [currentQuery, setCurrentQuery] = useState("");
  const [startIndex, setStartIndex] = useState(0);
  const abortControllerRef = useRef<AbortController | null>(null);

  const clearResults = useCallback(() => {
    abortControllerRef.current?.abort();
    setIsLoading(false);
    setIsLoadingMore(false);
    setSearchFailed(false);
    setResults([]);
    setCurrentQuery("");
    setStartIndex(0);
    setHasMore(true);
    setTotalResults(0);
  }, []);

  const search = useCallback(
    async (query: string): Promise<number | null> => {
      if (query.trim().length < 2) {
        clearResults();
        return null;
      }

      // Отменяем предыдущий запрос
      abortControllerRef.current?.abort();
      abortControllerRef.current = new AbortController();
      const { signal } = abortControllerRef.current;
      setIsLoadingMore(false);
      setSearchFailed(false);

      // Проверяем кэш
      if (cacheEnabled) {
        const cached = getCachedResult(query);
        if (cached && cached.length > 0) {
          logger.info("Using cached search results", { query });
          // В кэше уже только книги с обложками (фильтруются при сохранении)
          setResults(cached);
          setIsLoading(false);
          setTotalResults(cached.length);
          setHasMore(false);
          setCurrentQuery(query);
          setStartIndex(cached.length);
          return cached.length;
        }
      }

      setIsLoading(true);
      setHasMore(false);
      setCurrentQuery(query);
      setStartIndex(0);

      try {
        // Параллельный поиск: site (приоритет) + Google Books
        const [site, google] = await Promise.allSettled([
          searchSiteBooks(query.trim(), siteOnly ? 20 : 10),
          siteOnly ? [] : searchGoogleBooks(query.trim(), 0),
        ]);
        if (signal.aborted) return null;
        if (site.status === "rejected" && (siteOnly || google.status === "rejected")) {
          setResults([]);
          setTotalResults(0);
          setSearchFailed(true);
          return null;
        }
        const siteBooks = site.status === "fulfilled" ? site.value : [];
        const googleBooks = google.status === "fulfilled" ? google.value : [];

        // Фильтруем книги (при requireCover=true оставляем только с обложками)
        const filteredSite = requireCover
          ? siteBooks.filter((book) => book.coverUrl || book.coverUrlLarge)
          : siteBooks;
        const filteredGoogle = requireCover
          ? googleBooks.filter((book) => book.coverUrl || book.coverUrlLarge)
          : googleBooks;

        // Дедупликация: site-books первые, потом Google (без дублей по openLibraryKey)
        const seen = new Set<string>();
        const uniqueBooks: OpenLibraryBook[] = [];
        for (const book of [...filteredSite, ...filteredGoogle]) {
          if (!seen.has(book.openLibraryKey)) {
            seen.add(book.openLibraryKey);
            uniqueBooks.push(book);
          }
        }

        setResults(uniqueBooks);
        setTotalResults(uniqueBooks.length);
        setHasMore(googleBooks.length >= 20);

        // Кэшируем результат
        if (cacheEnabled && uniqueBooks.length > 0 && site.status === "fulfilled" && google.status === "fulfilled") {
          setCache(query, uniqueBooks);
        }
        return uniqueBooks.length;
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") {
          return null;
        }
        logger.error(err instanceof Error ? err : new Error(String(err)), {
          action: "bookSearch",
        });
        throw err;
      } finally {
        if (!signal.aborted) setIsLoading(false);
      }
    },
    [cacheEnabled, requireCover, clearResults, siteOnly],
  );

  const loadMore = useCallback(async () => {
    const signal = abortControllerRef.current?.signal;
    if (siteOnly || !signal || signal.aborted || !currentQuery || isLoadingMore || !hasMore) return;

    setIsLoadingMore(true);
    const nextStartIndex = startIndex + 20;

    try {
      const newBooks = await searchGoogleBooks(currentQuery, nextStartIndex);
      if (signal.aborted) return;
      // Фильтруем книги (при requireCover=true оставляем только с обложками)
      const filteredBooks = requireCover
        ? newBooks.filter((book) => book.coverUrl || book.coverUrlLarge)
        : newBooks;

      // Дедупликация по openLibraryKey (защита от дубликатов API)
      const uniqueBooks = Array.from(
        new Map(
          filteredBooks.map((book) => [book.openLibraryKey, book]),
        ).values(),
      );

      if (uniqueBooks.length === 0) {
        setHasMore(false);
      } else {
        // Добавляем только уникальные книги
        setResults((prev) => {
          const existingKeys = new Set(prev.map((b) => b.openLibraryKey));
          const newUniqueBooks = uniqueBooks.filter(
            (b) => !existingKeys.has(b.openLibraryKey),
          );

          // Guard: Return current state if no new unique books found
          if (newUniqueBooks.length === 0) return prev;

          return [...prev, ...newUniqueBooks];
        });
        setStartIndex(nextStartIndex + uniqueBooks.length);
        setHasMore(uniqueBooks.length >= 20);
      }
    } catch (err) {
      if (signal.aborted || (err instanceof Error && err.name === "AbortError")) {
        return;
      }
      logger.error(err instanceof Error ? err : new Error(String(err)), {
        action: "bookSearchLoadMore",
      });
      // Останавливаем autoload при ошибке (например 429 rate limit)
      setHasMore(false);
    } finally {
      if (!signal.aborted) setIsLoadingMore(false);
    }
  }, [currentQuery, isLoadingMore, hasMore, startIndex, requireCover, siteOnly]);

  // Intersection Observer для автоматической загрузки при скролле
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (
          entries[0].isIntersecting &&
          hasMore &&
          !isLoading &&
          !isLoadingMore
        ) {
          loadMore();
        }
      },
      { threshold: 0.5 },
    );

    const sentinel = document.getElementById("book-search-sentinel");
    if (sentinel) {
      observer.observe(sentinel);
    }

    return () => {
      observer.disconnect();
    };
  }, [hasMore, isLoading, isLoadingMore, loadMore]);

  // Cleanup
  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  return {
    search,
    searchFailed,
    loadMore,
    results,
    isLoading,
    isLoadingMore,
    hasMore,
    totalResults,
    clearResults,
  };
}
