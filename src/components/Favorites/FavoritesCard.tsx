import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { collectFavorites, getFavoritesPreview } from "@/lib/tierListApi";
import type { FavoritesPreview } from "@/lib/tierListApi";
import { apiTrackEvent } from "@/lib/analyticsApi";

interface FavoritesCardProps {
  isGuest: boolean;
  onCreateClick: () => void;
  variant?: "card" | "tile";
}

/** Формы русского существительного: [1, 2–4, 5+] — напр. книга/книги/книг. */
type PluralForms = readonly [one: string, few: string, many: string];

/** Единичная форма (1, 21, 31…; но не 11–14): «1 книга», «из 1 вашего тир-листа». */
function isOneForm(count: number): boolean {
  return count % 10 === 1 && count % 100 !== 11;
}

/** Русская форма существительного по числу с учётом исключений 11–14. */
function pluralForm(count: number, forms: PluralForms): string {
  if (isOneForm(count)) return forms[0];
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return forms[1];
  return forms[2];
}

function pluralBooks(count: number): string {
  return pluralForm(count, ["книга", "книги", "книг"]);
}

/** «из 1–4 тир-листа», «из 5+ тир-листов» (11–14 — «тир-листов»). */
function pluralLists(count: number): string {
  return pluralForm(count, ["тир-листа", "тир-листа", "тир-листов"]);
}

function errorCode(error: unknown): string | undefined {
  if (typeof error === "object" && error !== null && "code" in error) {
    const code = (error as { code?: unknown }).code;
    return typeof code === "string" ? code : undefined;
  }
  return undefined;
}

/**
 * Карточка «Мои любимые книги» для дашборда: превью системной подборки
 * (книги из верхних тиров своих листов) с опциональным фильтром по году.
 * Variant "tile" — компактная плитка для сетки своих тир-листов: мозаика
 * обложек на всю ячейку, всегда все годы и без чипсов.
 */
export function FavoritesCard({ isGuest, onCreateClick, variant = "card" }: FavoritesCardProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [selectedYear, setSelectedYear] = useState<number | undefined>(undefined);
  const [isConfirmingUpdate, setIsConfirmingUpdate] = useState(false);

  const isTile = variant === "tile";
  // Плитка всегда без фильтра по году — общий кэш ["favoritesPreview", undefined] с карточкой.
  const effectiveYear = isTile ? undefined : selectedYear;

  const previewQuery = useQuery({
    queryKey: ["favoritesPreview", effectiveYear],
    queryFn: () => getFavoritesPreview(effectiveYear),
    enabled: !isGuest,
  });

  const collectMutation = useMutation({
    mutationFn: (year?: number) => collectFavorites(year),
    onSuccess: (result, year) => {
      apiTrackEvent("favorites_collected", { year: year ?? "all", updated: !result.created });
      void queryClient.invalidateQueries({ queryKey: ["favoritesPreview"] });
      const path = `/tier-lists/${result.id}`;
      if (result.created) navigate(path, { state: { justCreated: true } });
      else navigate(path);
    },
  });

  if (isGuest) return null;

  const cardClassName = "rounded-2xl bg-[#12151c] p-5";
  // Геометрия плитки повторяет ячейку сетки тир-листов (.dashboard-card).
  const tileClassName =
    "relative flex h-full min-h-64 flex-col justify-end overflow-hidden rounded-[14px] border border-white/10 bg-[#12151c] shadow-[0_8px_20px_rgba(0,0,0,0.3)]";
  const cardTitle =
    isTile || !selectedYear
      ? "Мои любимые книги из всех тир-листов"
      : `Мои любимые книги за ${selectedYear}`;
  const isCollecting = collectMutation.isPending;

  const handleYearSelect = (year: number | undefined) => {
    setSelectedYear(year);
    setIsConfirmingUpdate(false);
    collectMutation.reset();
  };

  const chipClassName = (isActive: boolean) =>
    `rounded-full px-3 py-1 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${
      isActive
        ? "bg-emerald-500 text-white"
        : "bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-slate-100"
    }`;

  const renderYearChips = (list: number[]) => {
    if (list.length === 0) return null;
    return (
      <div className="mt-3 flex flex-wrap gap-1.5">
        <button
          type="button"
          disabled={isCollecting}
          aria-pressed={selectedYear === undefined}
          onClick={() => handleYearSelect(undefined)}
          className={chipClassName(selectedYear === undefined)}
        >
          Все годы
        </button>
        {list.map((year) => (
          <button
            key={year}
            type="button"
            disabled={isCollecting}
            aria-pressed={selectedYear === year}
            onClick={() => handleYearSelect(year)}
            className={chipClassName(selectedYear === year)}
          >
            {year}
          </button>
        ))}
      </div>
    );
  };

  if (previewQuery.isPending) {
    if (isTile) {
      return (
        <div className={tileClassName} data-testid="favorites-tile-skeleton" aria-busy="true">
          <div className="relative z-10 animate-pulse p-4">
            <div className="h-5 w-44 rounded bg-slate-800" />
            <div className="mt-3 h-3 w-40 rounded bg-slate-800" />
            <div className="mt-4 h-9 w-full rounded-full bg-slate-800" />
          </div>
        </div>
      );
    }
    return (
      <div className={cardClassName} data-testid="favorites-card-skeleton" aria-busy="true">
        <div className="animate-pulse">
          <div className="h-5 w-44 rounded bg-slate-800" />
          <div className="mt-4 grid grid-cols-4 gap-1.5">
            {Array.from({ length: 8 }).map((_, index) => (
              <div key={index} className="aspect-[3/4] rounded-md bg-slate-800" />
            ))}
          </div>
          <div className="mt-4 h-3 w-40 rounded bg-slate-800" />
          <div className="mt-4 h-9 w-full rounded-full bg-slate-800" />
        </div>
      </div>
    );
  }

  if (previewQuery.isError) {
    // Годы для чипсов берём из кэша любого успешного превью (сервер отдаёт
    // полный список вне зависимости от фильтра), иначе откатиться на «Все годы» нельзя.
    const cachedPreview = queryClient
      .getQueriesData<FavoritesPreview>({ queryKey: ["favoritesPreview"] })
      .map(([, data]) => data)
      .find((data): data is FavoritesPreview => Boolean(data));
    const errorYears = cachedPreview
      ? [...new Set(cachedPreview.years)].sort((a, b) => b - a)
      : [];
    if (isTile) {
      return (
        <div className={tileClassName}>
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-black/10" aria-hidden="true" />
          <div className="relative z-10 p-4">
            <h3 className="text-base font-semibold text-slate-100">{cardTitle}</h3>
            <p className="mt-2 text-xs text-slate-300">Не удалось загрузить подборку любимых книг.</p>
            <button
              type="button"
              onClick={() => void previewQuery.refetch()}
              className="mt-4 rounded-full bg-slate-800 px-4 py-2 text-sm font-medium text-slate-200 transition hover:bg-slate-700"
            >
              Повторить
            </button>
          </div>
        </div>
      );
    }
    return (
      <div className={cardClassName}>
        <h3 className="text-base font-semibold text-slate-100">{cardTitle}</h3>
        {renderYearChips(errorYears)}
        <p className="mt-2 text-xs text-slate-400">Не удалось загрузить подборку любимых книг.</p>
        <button
          type="button"
          onClick={() => void previewQuery.refetch()}
          className="mt-4 rounded-full bg-slate-800 px-4 py-2 text-sm font-medium text-slate-200 transition hover:bg-slate-700"
        >
          Повторить
        </button>
      </div>
    );
  }

  const preview = previewQuery.data;
  const years = [...new Set(preview.years)].sort((a, b) => b - a);
  const isEmpty = preview.totalBooks === 0;
  const collectErrorMessage = collectMutation.isError
    ? errorCode(collectMutation.error) === "favorites_empty"
      ? "Нечего собирать: за выбранный период любимых книг нет. Положите книгу в верхний тир любого листа."
      : "Не удалось собрать подборку. Попробуйте ещё раз."
    : null;

  const handleCreateClick = () => {
    if (preview.existingListId) {
      setIsConfirmingUpdate(true);
      return;
    }
    collectMutation.mutate(effectiveYear);
  };

  const handleConfirmUpdate = () => {
    setIsConfirmingUpdate(false);
    collectMutation.mutate(effectiveYear);
  };

  const renderEmptyActions = () => (
    <div className="mt-4 flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={onCreateClick}
        className="rounded-full bg-emerald-500 px-4 py-2 text-sm font-medium text-white transition hover:bg-emerald-400"
      >
        Создать тир-лист
      </button>
      {preview.existingListId && (
        <button
          type="button"
          disabled={isCollecting}
          onClick={() => navigate(`/tier-lists/${preview.existingListId}`)}
          className="rounded-full bg-slate-800 px-4 py-2 text-sm font-medium text-slate-200 transition hover:bg-slate-700 disabled:opacity-50"
        >
          Открыть подборку
        </button>
      )}
    </div>
  );

  const renderCollectButtons = () => (
    <div className="mt-4 flex flex-wrap items-center gap-2">
      {!(preview.existingListId && isConfirmingUpdate) && (
        <button
          type="button"
          disabled={isCollecting}
          onClick={handleCreateClick}
          className="rounded-full bg-emerald-500 px-4 py-2 text-sm font-medium text-white transition hover:bg-emerald-400 disabled:opacity-50"
        >
          Создать подборку
        </button>
      )}
      {preview.existingListId && (
        <button
          type="button"
          disabled={isCollecting}
          onClick={() => navigate(`/tier-lists/${preview.existingListId}`)}
          className="rounded-full bg-slate-800 px-4 py-2 text-sm font-medium text-slate-200 transition hover:bg-slate-700 disabled:opacity-50"
        >
          Открыть подборку
        </button>
      )}
      {preview.existingListId && isConfirmingUpdate && (
        <>
          <span className="text-xs text-slate-400">
            Заменит текущую раскладку. Продолжить?
          </span>
          <button
            type="button"
            disabled={isCollecting}
            onClick={handleConfirmUpdate}
            className="rounded-full bg-emerald-500 px-4 py-2 text-sm font-medium text-white transition hover:bg-emerald-400 disabled:opacity-50"
          >
            Да
          </button>
          <button
            type="button"
            disabled={isCollecting}
            onClick={() => setIsConfirmingUpdate(false)}
            className="rounded-full bg-slate-800 px-4 py-2 text-sm font-medium text-slate-200 transition hover:bg-slate-700 disabled:opacity-50"
          >
            Отмена
          </button>
        </>
      )}
    </div>
  );

  if (isTile) {
    const tileCovers = preview.covers.slice(0, 8);
    const tileCols = Math.max(1, Math.min(4, tileCovers.length));
    const tileRows = Math.max(1, Math.ceil(tileCovers.length / tileCols));
    return (
      <article className={tileClassName}>
        {tileCovers.length > 0 && (
          <div
            className="absolute inset-0 grid"
            style={{
              gridTemplateColumns: `repeat(${tileCols}, minmax(0, 1fr))`,
              gridTemplateRows: `repeat(${tileRows}, minmax(0, 1fr))`,
            }}
            aria-hidden="true"
          >
            {tileCovers.map((cover, index) => (
              <img
                key={`${cover}-${index}`}
                src={cover}
                alt=""
                loading="lazy"
                className="h-full w-full object-cover"
              />
            ))}
          </div>
        )}
        <div
          className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-black/10"
          aria-hidden="true"
        />
        <div className="relative z-10 p-4">
          <h3 className="text-base font-semibold text-slate-100">{cardTitle}</h3>
          {isEmpty ? (
            <>
              <p className="mt-2 text-sm text-slate-300">
                Положите книгу в верхний тир любого листа — она появится здесь
              </p>
              {renderEmptyActions()}
            </>
          ) : (
            <>
              <p className="mt-1.5 text-xs text-slate-300">
                {preview.totalBooks} {pluralBooks(preview.totalBooks)} из {preview.totalLists}{" "}
                {isOneForm(preview.totalLists) ? "вашего" : "ваших"}{" "}
                {pluralLists(preview.totalLists)}
              </p>
              {collectErrorMessage && (
                <p role="alert" className="mt-3 text-xs text-red-300">
                  {collectErrorMessage}
                </p>
              )}
              {renderCollectButtons()}
            </>
          )}
        </div>
      </article>
    );
  }

  return (
    <div className={cardClassName}>
      <h3 className="text-base font-semibold text-slate-100">{cardTitle}</h3>

      {renderYearChips(years)}

      {isEmpty ? (
        <>
          <p className="mt-3 text-sm text-slate-400">
            Положите книгу в верхний тир любого листа — она появится здесь
          </p>
          {renderEmptyActions()}
        </>
      ) : (
        <>
          {preview.covers.length > 0 && (
            <div className="mt-4 grid grid-cols-4 gap-1.5">
              {preview.covers.slice(0, 8).map((cover, index) => (
                <img
                  key={`${cover}-${index}`}
                  src={cover}
                  alt=""
                  loading="lazy"
                  className="aspect-[3/4] w-full rounded-md object-cover"
                />
              ))}
            </div>
          )}

          <p className="mt-3 text-xs text-slate-400">
            {preview.totalBooks} {pluralBooks(preview.totalBooks)} из {preview.totalLists}{" "}
            {isOneForm(preview.totalLists) ? "вашего" : "ваших"} {pluralLists(preview.totalLists)}
          </p>

          {collectErrorMessage && (
            <p role="alert" className="mt-3 text-xs text-red-300">
              {collectErrorMessage}
            </p>
          )}

          {renderCollectButtons()}
        </>
      )}
    </div>
  );
}
