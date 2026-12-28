// src/pages/AdminBooksPage/components/BookEditModal.tsx
// Редактор книги (Фаза 7): поля SEO-карточки, slug с историей, статус
// по решению редактора, обогащение из Google Books, merge,
// редактор contextChain ({ icon, title, text, sources }) — см. ContextChainEditor.
import { useEffect, useRef, useState } from "react";
import {
  Plus,
  X,
  Upload,
  Film,
  Sparkles,
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import {
  CONTEXT_FACTS_MAX,
  QUOTE_ICON,
  countContextFacts,
} from "../../BookPage/contextChain";
import { characterContext, characterMatch } from '../../../../backend/src/shared/editorial/characterMatch';
import type {
  AdminBookDetail,
  AdminCharacterSearchItem,
  BookCharacterInput,
  BookUpdateInput,
  ContextChainItem,
  ContextReviewConclusion,
  ExternalRatingSourceInput,
  ReadingGuide,
  ReadingProfile,
} from "@/lib/adminBooksApi";
import {
  searchAdminCharacters,
  listAdminUniverseSlugs,
  uploadBookCover,
  uploadBookAnimatedCover,
} from "@/lib/adminBooksApi";
import {
  listAdminSeries,
  createAdminSeries,
  type SeriesSummary,
} from "@/lib/seriesApi";
import { SERIES_ROLE_OPTIONS, type SeriesRole } from "@/lib/seriesRoles";
import { parseAnimatedCoverUrl, formatAnimatedCoverUrl } from "@/utils/animatedCover";
import { buildBookAnimationPrompt, buildBookAnimationSpecs } from "./coverPromptHelper";
import { ReadingProfilePrompt } from "./ReadingProfilePrompt";
import { ReadingGuidePrompt } from "./ReadingGuidePrompt";
import { BookUsage } from "./BookUsage";
import { BookCharactersEditor } from "./BookCharactersEditor";
import { BookInsightsPrompt } from "./BookInsightsPrompt";
import { BookInsightsEditor } from "./BookInsightsEditor";
import { ContextChainEditor } from "./ContextChainEditor";
import { ContextChainPrompts } from "./ContextChainPrompts";
import {
  contextReviewBadgeClass,
  contextReviewLabel,
} from "./contextReviewBadge";
import { PasteFromClipboardButton } from "./PasteFromClipboardButton";
import { validateBookInsights } from "./bookInsightsUtils";
import { hasBookInsights, type BookInsights } from "@/lib/bookApi";
import {
  characterLink,
  characterSourceLabel,
  filterExactCharacterMatches,
  normalizeCharactersForSave,
  resolveExpectedUniverseSlug,
  toCharacterInputs,
  validateBookCharacters,
} from "./charactersEditorUtils";
import { parseAiJson } from "@/utils/aiJson";

/** Обязательные ключи AI-паспорта (для клиентской проверки поля в модалке).
 *  Полную zod-валидацию делает бэкенд при PATCH. */
const GUIDE_REQUIRED_KEYS = [
  "short_hook",
  "target_audience",
  "friction_points",
  "reading_pace",
  "difficulty",
  "vibe",
  "key_takeaways",
] as const;

/** Минимум готовых блоков contextChain в редакторе (чаще всего админ заполняет 5). */
const MIN_CHAIN_ITEMS = 5;

/** Добивает список блоков пустыми до минимума; больше минимума не трогает. */
function padChain(items: ContextChainItem[]): ContextChainItem[] {
  if (items.length >= MIN_CHAIN_ITEMS) return items;
  return [
    ...items,
    ...Array.from({ length: MIN_CHAIN_ITEMS - items.length }, () => ({
      icon: "menu_book",
      title: "",
      text: "",
    })),
  ];
}

/** Площадки внешнего рейтинга в порядке приоритета групп (§3.3) */
const EXTERNAL_RATING_PLATFORMS = [
  "ЛитРес",
  "LiveLib",
  "MyBook",
  "Читай-город",
  "Goodreads",
  "The StoryGraph",
] as const;

/** Строка редактора внешних оценок: числа держим строками, чтобы поле можно было очистить */
interface ExternalRatingRow {
  platform: string;
  score: string;
  scale: string;
  votes: string;
}

function toExternalRatingRows(
  sources: ExternalRatingSourceInput[] | null | undefined,
): ExternalRatingRow[] {
  return (sources ?? []).map((source) => ({
    platform: source.platform,
    score: String(source.score),
    scale: String(source.scale),
    votes: String(source.votes),
  }));
}

/**
 * Проверяет строки редактора и собирает payload (§3.3): балл в пределах шкалы,
 * число оценок — положительное целое. Пустой список означает «внешних оценок нет».
 */
function buildExternalRatings(
  rows: ExternalRatingRow[],
): { items: ExternalRatingSourceInput[] | null } | { error: string } {
  const items: ExternalRatingSourceInput[] = [];
  for (const row of rows) {
    if (!row.platform) {
      return { error: "Выберите площадку внешнего рейтинга" };
    }
    const score = Number(row.score.replace(",", "."));
    const scale = Number(row.scale.replace(",", "."));
    const votes = Number(row.votes);
    if (!Number.isFinite(score) || score <= 0) {
      return { error: `${row.platform}: укажите балл больше нуля` };
    }
    if (!Number.isFinite(scale) || scale <= 0) {
      return { error: `${row.platform}: укажите шкалу больше нуля` };
    }
    if (score > scale) {
      return { error: `${row.platform}: балл не может превышать шкалу` };
    }
    if (!Number.isSafeInteger(votes) || votes <= 0) {
      return { error: `${row.platform}: число оценок — положительное целое` };
    }
    items.push({ platform: row.platform, score, scale, votes });
  }
  return { items: items.length > 0 ? items : null };
}

/** Собирает блоки рубрики к отправке: пустые источники отбрасываются. */
function normalizeChainForSave(
  items: ContextChainItem[],
): { items: ContextChainItem[] } | { error: string } {
  const result: ContextChainItem[] = [];

  for (const item of items) {
    if (!item.title.trim() && !item.text.trim()) continue;

    const sources = (item.sources ?? [])
      .map((source) => ({
        title: source.title.trim(),
        url: (source.url ?? "").trim(),
        place: ((source.place ?? "") as string).trim() || undefined,
      }))
      .filter((source) => source.title || source.url);

    for (const source of sources) {
      if (!source.title || !source.url) {
        return { error: "У источника нужны и название, и ссылка (§2.2)" };
      }
      if (!/^https?:\/\//i.test(source.url)) {
        return { error: "Ссылка источника должна начинаться с http(s)://" };
      }
    }

    result.push({
      icon: item.icon,
      title: item.title.trim(),
      text: item.text.trim(),
      ...(sources.length > 0 ? { sources } : {}),
      ...(item.icon === QUOTE_ICON
        ? { quoteKind: item.quoteKind ?? "work" }
        : {}),
    });
  }

  if (countContextFacts(result) > CONTEXT_FACTS_MAX) {
    return { error: `Не больше ${CONTEXT_FACTS_MAX} фактов и одной цитаты` };
  }
  if (result.filter((i) => i.icon === QUOTE_ICON).length > 1) {
    return { error: "Цитата может быть только одна" };
  }

  return { items: result };
}

/** Парсит JSON из чата ИИ → объект паспорта | null (битый JSON) */
function parseGuideJson(raw: string): ReadingGuide | null {
  try {
    const parsed: unknown = parseAiJson(raw);
    if (typeof parsed !== "object" || parsed === null) return null;
    const obj = parsed as Record<string, unknown>;
    for (const key of GUIDE_REQUIRED_KEYS) {
      if (!(key in obj)) return null;
    }
    return parsed as ReadingGuide;
  } catch {
    return null;
  }
}

interface Props {
  book: AdminBookDetail;
  saving: boolean;
  publishing: boolean;
  unpublishing: boolean;
  enriching: boolean;
  enrichResult: string[] | null;
  onSave: (
    patch: BookUpdateInput,
    characters?: BookCharacterInput[],
  ) => void | Promise<unknown>;
  onPublish: () => void;
  onUnpublish: () => void;
  onEnrich: () => void;
  onMerge: () => void;
  onClose: () => void;
}

export function BookEditModal({
  book,
  saving,
  publishing,
  unpublishing,
  enriching,
  enrichResult,
  onSave,
  onPublish,
  onUnpublish,
  onEnrich,
  onMerge,
  onClose,
}: Props) {
  const [form, setForm] = useState<BookUpdateInput>({});
  // Внешние оценки площадок (§3.3): правится списком, уходит в патч только при изменении
  const [externalRatings, setExternalRatings] = useState<ExternalRatingRow[]>(
    () => toExternalRatingRows(book.externalRatings),
  );
  const [externalRatingsDirty, setExternalRatingsDirty] = useState(false);
  const [externalRatingsError, setExternalRatingsError] = useState<
    string | null
  >(null);
  // Всегда минимум 5 готовых блоков: чаще всего админ заполняет именно 5.
  // Пустые блоки не сохраняются в книгу (см. patch при сохранении).
  const [chain, setChain] = useState<ContextChainItem[]>(() =>
    padChain(book.contextChain ?? []),
  );
  const [chainError, setChainError] = useState<string | null>(null);
  // Заключение итогового ревью фактов: сохраняется вместе с карточкой
  const [reviewConclusion, setReviewConclusion] = useState<
    ContextReviewConclusion | null
  >(book.contextReviewConclusion ?? null);
  const [characters, setCharacters] = useState<BookCharacterInput[]>(() =>
    toCharacterInputs(book.characters),
  );
  const [charactersDirty, setCharactersDirty] = useState(false);
  const [charactersError, setCharactersError] = useState<string | null>(null);
  const [bookInsights, setBookInsights] = useState<BookInsights>(() =>
    book.bookInsights ?? {},
  );
  const [bookInsightsDirty, setBookInsightsDirty] = useState(false);
  const [bookInsightsError, setBookInsightsError] = useState<string | null>(
    null,
  );

  useEffect(() => {
    if (!bookInsightsDirty) {
      setBookInsights(book.bookInsights ?? {});
    }
  }, [book.bookInsights, bookInsightsDirty]);
  // Группы совпадений по имени, требующие решения админа перед сохранением
  const [characterMatches, setCharacterMatches] = useState<
    Array<{ index: number; name: string; items: AdminCharacterSearchItem[] }>
  >([]);

  useEffect(() => {
    if (!charactersDirty) {
      setCharacters(toCharacterInputs(book.characters));
    }
  }, [book.characters, charactersDirty]);
  // AI-паспорт: сырой текст (может быть с ```json-обёрткой от ИИ) и ошибка
  // валидации. Парсинг — на blur; PATCH отправляет объект или null.
  const [guideInput, setGuideInput] = useState<string>(
    book.readingGuide ? JSON.stringify(book.readingGuide, null, 2) : "",
  );
  const [guideError, setGuideError] = useState<string | null>(null);
  // Reading DNA: сырой JSON readingProfile
  const [profileInput, setProfileInput] = useState<string>(
    book.readingProfile ? JSON.stringify(book.readingProfile, null, 2) : "",
  );
  const [profileError, setProfileError] = useState<string | null>(null);
  // Сырая строка тегов: парсится в массив только при сохранении, иначе
  // запятая мгновенно отфильтровывается как пустой тег и не вводится
  const [tagsInput, setTagsInput] = useState((book.tags ?? []).join(", "));
  // Цикл книг: autocomplete + inline-создание + номер в цикле
  const [seriesQuery, setSeriesQuery] = useState(book.series?.name ?? "");
  const [selectedSeries, setSelectedSeries] = useState<{
    id: number;
    name: string;
    slug: string;
  } | null>(book.series ?? null);
  const [seriesDirty, setSeriesDirty] = useState(false);
  const [seriesSuggestions, setSeriesSuggestions] = useState<SeriesSummary[]>([]);
  // Существующие slug вселенных из БД — автоподбор для персонажей (не выдумывать каждый раз)
  const [universeSlugSuggestions, setUniverseSlugSuggestions] = useState<string[]>([]);
  useEffect(() => {
    let cancelled = false;
    listAdminUniverseSlugs()
      .then((res) => {
        if (!cancelled) setUniverseSlugSuggestions(res.items ?? []);
      })
      .catch(() => {
        if (!cancelled) setUniverseSlugSuggestions([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);
  const [seriesDropdownOpen, setSeriesDropdownOpen] = useState(false);
  const [seriesCreating, setSeriesCreating] = useState(false);
  const [seriesOrderInput, setSeriesOrderInput] = useState<string>(
    book.seriesOrder != null ? String(book.seriesOrder) : "",
  );
  const [seriesRoleInput, setSeriesRoleInput] = useState<SeriesRole>(
    book.seriesRole ?? "main",
  );

  useEffect(() => {
    if (!seriesDropdownOpen) return;
    const timer = window.setTimeout(() => {
      listAdminSeries({ q: seriesQuery.trim() || undefined, limit: 10 })
        .then((res) => setSeriesSuggestions(res.items))
        .catch(() => setSeriesSuggestions([]));
    }, 200);
    return () => window.clearTimeout(timer);
  }, [seriesQuery, seriesDropdownOpen]);

  const handleCreateInlineSeries = async (name: string) => {
    const trimmed = name.trim();
    if (!trimmed || seriesCreating) return;
    setSeriesCreating(true);
    try {
      const created = await createAdminSeries({
        name: trimmed,
        authorId: book.authorId ?? null,
        findOrCreate: true,
      });
      setSelectedSeries({ id: created.id, name: created.name, slug: created.slug });
      setSeriesQuery(created.name);
      setSeriesDirty(true);
      setSeriesDropdownOpen(false);
    } finally {
      setSeriesCreating(false);
    }
  };
  const [coverUploading, setCoverUploading] = useState(false);
  const [coverError, setCoverError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleCoverUpload = async (file: File | undefined) => {
    if (!file) return;
    setCoverUploading(true);
    setCoverError(null);
    try {
      const { coverImageUrl, ogImageUrl } = await uploadBookCover(file);
      set("coverImageUrl", coverImageUrl);
      if (ogImageUrl) {
        set("ogImageUrl", ogImageUrl);
      }
    } catch {
      setCoverError("Не удалось загрузить обложку");
    } finally {
      setCoverUploading(false);
    }
  };

  const [videoUploading, setVideoUploading] = useState(false);
  const [videoError, setVideoError] = useState<string | null>(null);
  const [syncCoverPoster, setSyncCoverPoster] = useState<boolean>(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [copiedSpecs, setCopiedSpecs] = useState(false);
  const [copiedTitleAuthor, setCopiedTitleAuthor] = useState(false);
  const [showPromptDetails, setShowPromptDetails] = useState(false);
  const [videoSectionOpen, setVideoSectionOpen] = useState(false);
  const videoInputRef = useRef<HTMLInputElement>(null);

  const handleVideoUpload = async (file: File | undefined) => {
    if (!file) return;
    setVideoUploading(true);
    setVideoError(null);
    try {
      const res = await uploadBookAnimatedCover(file, {
        mode: "original",
        aspectRatio: "original",
      });
      set("animatedCoverUrl", res.animatedCoverUrl);
      setVideoSectionOpen(true);
      if (syncCoverPoster && res.coverImageUrl) {
        set("coverImageUrl", res.coverImageUrl);
        if (res.ogImageUrl) {
          set("ogImageUrl", res.ogImageUrl);
        }
      }
    } catch {
      setVideoError("Не удалось обработать видео. Проверьте формат (MP4/WebM) и размер (до 35 МБ)");
    } finally {
      setVideoUploading(false);
    }
  };

  const currentBookTitle = (form.title !== undefined ? form.title : book.title) || "Без названия";
  const currentBookAuthor = form.author !== undefined ? form.author : book.author;

  const handleCopyPrompt = () => {
    const text = buildBookAnimationPrompt(currentBookTitle, currentBookAuthor);
    navigator.clipboard.writeText(text);
    setCopiedPrompt(true);
    setTimeout(() => setCopiedPrompt(false), 2500);
  };

  const handleCopySpecs = () => {
    const text = buildBookAnimationSpecs();
    navigator.clipboard.writeText(text);
    setCopiedSpecs(true);
    setTimeout(() => setCopiedSpecs(false), 2500);
  };

  const handleCopyTitleAuthor = () => {
    const title = (form.title !== undefined ? form.title : book.title)?.trim() ?? "";
    const author = (form.author !== undefined ? form.author : book.author)?.trim() ?? "";
    const text = [title, author].filter(Boolean).join(" ");
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedTitleAuthor(true);
    setTimeout(() => setCopiedTitleAuthor(false), 1500);
  };

  const set = <K extends keyof BookUpdateInput>(
    key: K,
    value: BookUpdateInput[K],
  ) => setForm((f) => ({ ...f, [key]: value }));

  // Валидация AI-паспорта при уходе из поля: чистый JSON → pretty-print в
  // поле + объект в форму; пусто → null (паспорт снимается); битый → ошибка
  // и поле НЕ попадает в патч (чтобы не отправить мусор на сервер).
  const handleGuideBlur = () => {
    const raw = guideInput.trim();
    if (!raw) {
      setGuideError(null);
      set("readingGuide", null);
      return;
    }
    const parsed = parseGuideJson(raw);
    if (parsed) {
      setGuideInput(JSON.stringify(parsed, null, 2));
      setGuideError(null);
      set("readingGuide", parsed);
    } else {
      setGuideError(
        "Невалидный JSON паспорта: проверьте кавычки, скобки и наличие всех 7 полей",
      );
    }
  };

  // Reading DNA: валидация readingProfile при уходе из поля
  const PROFILE_REQUIRED_KEYS = [
    "storyFocus", "emotionalWeight", "pace", "darkness", "scope", "complexity", "confidence", "source",
  ] as const;

  const handleProfileBlur = () => {
    const raw = profileInput.trim();
    if (!raw) {
      setProfileError(null);
      set("readingProfile", null);
      return;
    }
    try {
      const parsed: unknown = parseAiJson(raw);
      if (typeof parsed !== "object" || parsed === null) {
        setProfileError("Невалидный JSON");
        return;
      }
      const obj = parsed as Record<string, unknown>;
      for (const key of PROFILE_REQUIRED_KEYS) {
        if (!(key in obj)) {
          setProfileError(`Отсутствует поле: ${key}`);
          return;
        }
      }
      setProfileInput(JSON.stringify(parsed, null, 2));
      setProfileError(null);
      set("readingProfile", parsed as ReadingProfile);
    } catch {
      setProfileError("Невалидный JSON: проверьте синтаксис");
    }
  };

  // Решение админа по конкретному совпадению: связать с каноническим героем
  // (число) или создать нового (null).
  const resolveCharacterMatch = (index: number, candidate: AdminCharacterSearchItem | null) => {
    setCharacters((prev) =>
      prev.map((item, i) => {
        if (i !== index) return item;
        const link = candidate ? characterLink(item, candidate) : { characterId: null };
        return { ...item, ...link };
      }),
    );
    setCharacterMatches((prev) => {
      const next = prev.filter((group) => group.index !== index);
      if (next.length === 0) {
        setCharactersError(null);
      }
      return next;
    });
  };

  const isPublished = book.status === "published";
  const missing = [!book.title?.trim() && 'название', !book.author?.trim() && 'автор', !book.genre?.trim() && 'жанр',
    !book.tags?.length && 'теги', !book.description?.trim() && 'описание', !book.coverImageUrl && 'обложка',
    !book.publishedYear && 'год'].filter(Boolean);

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl rounded-2xl border border-(--ink-3) bg-(--bg-1) p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-(--ink-0)">{book.title}</h2>
            <p className="mt-0.5 text-sm text-(--ink-1)">
              #{book.id}
              {book.slug ? ` · /books/${book.slug}` : ""} ·{" "}
              <span
                className={isPublished ? "text-emerald-400" : "text-amber-400"}
              >
                {isPublished ? "опубликована" : "черновик"}
              </span>
            </p>
            {!isPublished && missing.length > 0 && <p className="mt-1 text-sm text-(--ink-1)">
              В сохранённой карточке не заполнены: {missing.join(', ')}. Можно опубликовать и без этих данных.
            </p>}
            {book.slugHistory.length > 0 && (
              <p className="mt-1 text-xs text-(--ink-2)">
                История slug (301):{" "}
                {book.slugHistory.map((h) => h.oldSlug).join(", ")}
              </p>
            )}
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-(--ink-1) hover:bg-(--ink-3) hover:text-white cursor-pointer"
            aria-label="Закрыть"
          >
            <X size={18} />
          </button>
        </div>

        {book.usage && <BookUsage usage={book.usage} />}

        <div className="mb-4 flex items-end gap-2">
          <label className="block min-w-0 flex-1">
            <span className="mb-1 block text-sm text-(--ink-1)">
              Название *
            </span>
            <input
              value={form.title ?? book.title}
              onChange={(e) => set("title", e.target.value)}
              className="w-full rounded-lg border border-(--ink-3) bg-(--bg-0) px-3 py-2 text-sm text-(--ink-0) outline-none focus:border-(--accent-main)"
            />
          </label>
          <button
            type="button"
            onClick={handleCopyTitleAuthor}
            title="Скопировать название и автора"
            aria-label="Скопировать название и автора"
            className="flex h-9.5 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-(--ink-3) bg-(--bg-0) text-(--ink-1) transition-colors hover:text-white"
          >
            {copiedTitleAuthor ? (
              <Check size={15} className="text-emerald-400" />
            ) : (
              <Copy size={15} />
            )}
          </button>
          <label className="block min-w-0 flex-1">
            <span className="mb-1 block text-sm text-(--ink-1)">Автор *</span>
            <input
              value={form.author ?? book.author ?? ""}
              onChange={(e) => set("author", e.target.value)}
              className="w-full rounded-lg border border-(--ink-3) bg-(--bg-0) px-3 py-2 text-sm text-(--ink-0) outline-none focus:border-(--accent-main)"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-sm text-(--ink-1)">Slug</span>
            <input
              value={form.slug ?? book.slug ?? ""}
              onChange={(e) => set("slug", e.target.value)}
              placeholder="латиница, цифры, дефисы"
              className="w-full rounded-lg border border-(--ink-3) bg-(--bg-0) px-3 py-2 text-sm text-(--ink-0) outline-none focus:border-(--accent-main)"
            />
          </label>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="block">
              <span className="mb-1 block text-sm text-(--ink-1)">
                Год издания *
              </span>
              <input
                type="number"
                value={form.publishedYear ?? book.publishedYear ?? ""}
                onChange={(e) =>
                  set(
                    "publishedYear",
                    e.target.value ? Number(e.target.value) : null,
                  )
                }
                className="w-full rounded-lg border border-(--ink-3) bg-(--bg-0) px-3 py-2 text-sm text-(--ink-0) outline-none focus:border-(--accent-main)"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm text-(--ink-1)">
                Страниц
              </span>
              <input
                type="number"
                min={1}
                step={1}
                value={
                  form.pageCount !== undefined
                    ? (form.pageCount ?? "")
                    : (book.pageCount ?? "")
                }
                onChange={(e) =>
                  set(
                    "pageCount",
                    e.target.value ? Number(e.target.value) : null,
                  )
                }
                className="w-full rounded-lg border border-(--ink-3) bg-(--bg-0) px-3 py-2 text-sm text-(--ink-0) outline-none focus:border-(--accent-main)"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm text-(--ink-1)">
                Возраст
              </span>
              <select
                aria-label="Возраст"
                value={form.ageRating ?? book.ageRating ?? ""}
                onChange={(e) => set("ageRating", e.target.value || null)}
                className="w-full rounded-lg border border-(--ink-3) bg-(--bg-0) px-3 py-2 text-sm text-(--ink-0) outline-none focus:border-(--accent-main)"
              >
                <option value="">Не указан</option>
                <option value="0+">0+</option>
                <option value="6+">6+</option>
                <option value="12+">12+</option>
                <option value="16+">16+</option>
                <option value="18+">18+</option>
              </select>
            </label>
          </div>
          <label className="block">
            <span className="mb-1 block text-sm text-(--ink-1)">Жанр *</span>
            <input
              value={form.genre ?? book.genre ?? ""}
              onChange={(e) => set("genre", e.target.value)}
              className="w-full rounded-lg border border-(--ink-3) bg-(--bg-0) px-3 py-2 text-sm text-(--ink-0) outline-none focus:border-(--accent-main)"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm text-(--ink-1)">
              Рейтинг каталога (0–10)
            </span>
            <input
              type="number"
              min={0}
              max={10}
              step={0.1}
              value={form.rating ?? book.rating ?? ""}
              onChange={(e) =>
                set(
                  "rating",
                  e.target.value ? parseFloat(e.target.value) : null,
                )
              }
              placeholder="8.5"
              className="w-full rounded-lg border border-(--ink-3) bg-(--bg-0) px-3 py-2 text-sm text-(--ink-0) outline-none focus:border-(--accent-main)"
            />
          </label>
          <div className="rounded-lg border border-(--ink-3)/70 bg-(--bg-0)/40 p-3 md:col-span-2">
            <div className="mb-2 flex items-start justify-between gap-3">
              <div>
                <span className="block text-sm text-(--ink-1)">
                  Внешний рейтинг (§3.3)
                </span>
                <span className="block text-xs text-(--ink-2)">
                  ЛитРес / LiveLib / MyBook / Читай-город приоритетнее Goodreads и The
                  StoryGraph; группы не смешиваются. Балл приводится к шкале
                  0–10 и взвешивается по числу оценок — на странице книги
                  показывается итог и число учтённых оценок.
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setExternalRatings((rows) => [
                    ...rows,
                    { platform: "", score: "", scale: "5", votes: "" },
                  ]);
                  setExternalRatingsDirty(true);
                }}
                className="shrink-0 cursor-pointer rounded-lg border border-(--ink-3) px-2.5 py-1 text-xs text-(--ink-1) hover:text-white"
              >
                <Plus size={12} className="mr-1 inline" />
                Площадка
              </button>
            </div>

            {externalRatings.length === 0 && (
              <p className="text-xs text-(--ink-2)">
                Внешних оценок нет — строка «Внешний рейтинг» на странице книги
                скрыта.
              </p>
            )}

            {externalRatings.map((row, idx) => (
              <div
                key={idx}
                className="mb-2 grid grid-cols-[1.4fr_0.7fr_0.7fr_0.9fr_auto] items-end gap-2"
              >
                <label className="block">
                  <span className="mb-0.5 block text-[11px] text-(--ink-2)">
                    Площадка
                  </span>
                  <select
                    aria-label={`Площадка ${idx + 1}`}
                    value={row.platform}
                    onChange={(e) => {
                      const platform = e.target.value;
                      setExternalRatings((rows) =>
                        rows.map((r, i) =>
                          i === idx ? { ...r, platform } : r,
                        ),
                      );
                      setExternalRatingsDirty(true);
                    }}
                    className="w-full rounded-lg border border-(--ink-3) bg-(--bg-0) px-2 py-1.5 text-sm text-(--ink-0) outline-none focus:border-(--accent-main)"
                  >
                    <option value="">—</option>
                    {EXTERNAL_RATING_PLATFORMS.map((platform) => (
                      <option key={platform} value={platform}>
                        {platform}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="mb-0.5 block text-[11px] text-(--ink-2)">
                    Балл
                  </span>
                  <input
                    type="number"
                    step="0.1"
                    min={0}
                    aria-label={`Балл ${idx + 1}`}
                    value={row.score}
                    onChange={(e) => {
                      const score = e.target.value;
                      setExternalRatings((rows) =>
                        rows.map((r, i) => (i === idx ? { ...r, score } : r)),
                      );
                      setExternalRatingsDirty(true);
                    }}
                    className="w-full rounded-lg border border-(--ink-3) bg-(--bg-0) px-2 py-1.5 text-sm text-(--ink-0) outline-none focus:border-(--accent-main)"
                  />
                </label>
                <label className="block">
                  <span className="mb-0.5 block text-[11px] text-(--ink-2)">
                    Шкала
                  </span>
                  <input
                    type="number"
                    step="1"
                    min={1}
                    aria-label={`Шкала ${idx + 1}`}
                    value={row.scale}
                    onChange={(e) => {
                      const scale = e.target.value;
                      setExternalRatings((rows) =>
                        rows.map((r, i) => (i === idx ? { ...r, scale } : r)),
                      );
                      setExternalRatingsDirty(true);
                    }}
                    className="w-full rounded-lg border border-(--ink-3) bg-(--bg-0) px-2 py-1.5 text-sm text-(--ink-0) outline-none focus:border-(--accent-main)"
                  />
                </label>
                <label className="block">
                  <span className="mb-0.5 block text-[11px] text-(--ink-2)">
                    Оценок
                  </span>
                  <input
                    type="number"
                    step="1"
                    min={1}
                    aria-label={`Оценок ${idx + 1}`}
                    value={row.votes}
                    onChange={(e) => {
                      const votes = e.target.value;
                      setExternalRatings((rows) =>
                        rows.map((r, i) => (i === idx ? { ...r, votes } : r)),
                      );
                      setExternalRatingsDirty(true);
                    }}
                    className="w-full rounded-lg border border-(--ink-3) bg-(--bg-0) px-2 py-1.5 text-sm text-(--ink-0) outline-none focus:border-(--accent-main)"
                  />
                </label>
                <button
                  type="button"
                  aria-label={`Удалить площадку ${idx + 1}`}
                  onClick={() => {
                    setExternalRatings((rows) =>
                      rows.filter((_, i) => i !== idx),
                    );
                    setExternalRatingsDirty(true);
                  }}
                  className="mb-0.5 cursor-pointer rounded-lg p-1.5 text-(--ink-1) hover:bg-(--ink-3) hover:text-white"
                >
                  <X size={14} />
                </button>
              </div>
            ))}

            {externalRatingsError && (
              <p className="mt-1 text-xs text-rose-400">
                {externalRatingsError}
              </p>
            )}
          </div>

          <label className="block">
            <span className="mb-1 block text-sm text-(--ink-1)">
              Теги (через запятую)
            </span>
            <input
              value={tagsInput}
              onChange={(e) => setTagsInput(e.target.value)}
              className="w-full rounded-lg border border-(--ink-3) bg-(--bg-0) px-3 py-2 text-sm text-(--ink-0) outline-none focus:border-(--accent-main)"
            />
          </label>
          <div className="relative">
            <span className="mb-1 block text-sm text-(--ink-1)">Цикл</span>
            <div className="flex gap-1.5">
              <input
                aria-label="Цикл"
                value={seriesQuery}
                onFocus={() => setSeriesDropdownOpen(true)}
                onBlur={() => {
                  window.setTimeout(() => setSeriesDropdownOpen(false), 150);
                }}
                onChange={(e) => {
                  const nextVal = e.target.value;
                  setSeriesQuery(nextVal);
                  setSeriesDirty(true);
                  if (!nextVal.trim()) {
                    setSelectedSeries(null);
                  } else if (selectedSeries && selectedSeries.name !== nextVal) {
                    setSelectedSeries(null);
                  }
                  setSeriesDropdownOpen(true);
                }}
                placeholder="Начните вводить название цикла…"
                className="w-full rounded-lg border border-(--ink-3) bg-(--bg-0) px-3 py-2 text-sm text-(--ink-0) outline-none focus:border-(--accent-main)"
              />
              {(selectedSeries || seriesQuery) && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedSeries(null);
                    setSeriesQuery("");
                    setSeriesOrderInput("");
                    setSeriesRoleInput("main");
                    setSeriesDirty(true);
                  }}
                  className="rounded-lg border border-(--ink-3) px-2.5 text-(--ink-1) hover:bg-(--ink-3) hover:text-white cursor-pointer"
                  aria-label="Отвязать цикл"
                >
                  <X size={14} />
                </button>
              )}
            </div>
            {seriesDropdownOpen && (
              <div className="absolute left-0 right-0 top-full z-40 mt-1 max-h-52 overflow-y-auto rounded-lg border border-(--ink-3) bg-(--bg-1) shadow-xl">
                {seriesSuggestions.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      setSelectedSeries({ id: s.id, name: s.name, slug: s.slug });
                      setSeriesQuery(s.name);
                      setSeriesDirty(true);
                      setSeriesDropdownOpen(false);
                    }}
                    className="w-full px-3 py-2 text-left text-sm text-(--ink-0) hover:bg-(--ink-3)/40 flex items-center justify-between cursor-pointer"
                  >
                    <span>{s.name}</span>
                    {s.author && (
                      <span className="text-xs text-(--ink-2)">{s.author.name}</span>
                    )}
                  </button>
                ))}
                {seriesQuery.trim() &&
                  !seriesSuggestions.some(
                    (s) => s.name.toLowerCase() === seriesQuery.trim().toLowerCase(),
                  ) && (
                    <button
                      type="button"
                      disabled={seriesCreating}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        void handleCreateInlineSeries(seriesQuery);
                      }}
                      className="w-full border-t border-(--ink-3) px-3 py-2 text-left text-sm text-(--accent-main) hover:bg-(--ink-3)/30 flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus size={14} />
                      {seriesCreating
                        ? "Создание…"
                        : `Создать цикл «${seriesQuery.trim()}»`}
                    </button>
                  )}
              </div>
            )}
          </div>
          <label className="block">
            <span className="mb-1 block text-sm text-(--ink-1)">
              Номер в цикле
            </span>
            <input
              type="number"
              step="0.5"
              min={0}
              max={1000}
              aria-label="Номер в цикле"
              value={seriesOrderInput}
              onChange={(e) => {
                setSeriesOrderInput(e.target.value);
                setSeriesDirty(true);
              }}
              placeholder="1, 2 или 1.5"
              className="w-full rounded-lg border border-(--ink-3) bg-(--bg-0) px-3 py-2 text-sm text-(--ink-0) outline-none focus:border-(--accent-main)"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm text-(--ink-1)">
              Тип в цикле
            </span>
            <select
              aria-label="Тип в цикле"
              value={seriesRoleInput}
              onChange={(e) => {
                setSeriesRoleInput(e.target.value as SeriesRole);
                setSeriesDirty(true);
              }}
              disabled={!selectedSeries && !seriesQuery.trim()}
              className="w-full rounded-lg border border-(--ink-3) bg-(--bg-0) px-3 py-2 text-sm text-(--ink-0) outline-none focus:border-(--accent-main)"
            >
              {SERIES_ROLE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-sm text-(--ink-1)">
              Обложка (URL)
            </span>
            <div className="flex gap-2">
              <input
                value={form.coverImageUrl ?? book.coverImageUrl}
                onChange={(e) => {
                  set("coverImageUrl", e.target.value);
                  // Если до ручной правки успели загрузить файл, не тянем старый ogImageUrl —
                  // бэкенд сгенерирует его заново для нового URL.
                  set("ogImageUrl", undefined);
                }}
                placeholder="/images/books/... или http(s)://"
                className="w-full rounded-lg border border-(--ink-3) bg-(--bg-0) px-3 py-2 text-sm text-(--ink-0) outline-none focus:border-(--accent-main)"
              />
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  handleCoverUpload(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={coverUploading}
                className="flex shrink-0 items-center gap-1.5 rounded-lg border border-(--ink-3) px-3 py-2 text-sm text-(--ink-0) hover:bg-(--ink-3) disabled:opacity-50 cursor-pointer"
              >
                <Upload size={14} />
                {coverUploading ? "Загрузка…" : "Загрузить"}
              </button>
            </div>
            {coverError && (
              <p className="mt-1 text-xs text-red-400">{coverError}</p>
            )}
          </label>
          <label className="block md:col-span-2">
            <span className="mb-1 block text-sm text-(--ink-1)">
              Описание *
            </span>
            <textarea
              rows={3}
              value={form.description ?? book.description ?? ""}
              onChange={(e) => set("description", e.target.value)}
              className="w-full resize-y rounded-lg border border-(--ink-3) bg-(--bg-0) px-3 py-2 text-sm text-(--ink-0) outline-none focus:border-(--accent-main)"
            />
          </label>
          {(() => {
            const hasAnimatedCover = Boolean(
              (form.animatedCoverUrl !== undefined ? form.animatedCoverUrl : book.animatedCoverUrl)
            );

            return (
              <div className="md:col-span-2 rounded-xl border border-(--ink-3) bg-(--bg-0)/60 p-4 transition-colors">
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => setVideoSectionOpen((prev) => !prev)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setVideoSectionOpen((prev) => !prev);
                    }
                  }}
                  className="flex items-center justify-between cursor-pointer select-none"
                  aria-expanded={videoSectionOpen}
                >
                  <div className="flex items-center gap-2">
                    <Film size={16} className="text-(--accent-main)" />
                    <span className="text-sm font-semibold text-(--ink-0)">
                      Живая анимированная обложка (видео)
                    </span>
                    {hasAnimatedCover && (
                      <span className="rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[11px] font-medium text-emerald-300">
                        ✓ Прикреплено
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    {hasAnimatedCover && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          set("animatedCoverUrl", null);
                        }}
                        className="text-xs text-red-400 hover:text-red-300 transition-colors cursor-pointer"
                      >
                        Удалить видео
                      </button>
                    )}
                    <span className="flex items-center gap-1 text-xs text-(--ink-1) hover:text-(--ink-0)">
                      {videoSectionOpen ? "Свернуть" : "Развернуть"}
                      {videoSectionOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                    </span>
                  </div>
                </div>

                {videoSectionOpen && (
                  <div className="mt-3.5 flex flex-col gap-2.5 border-t border-(--ink-3)/50 pt-3">
                    <p className="text-xs text-(--ink-1)">
                      Загрузите исходное видео (MP4/WebM). Сервер сожмет его через ffmpeg (H.264, ~400 КБ, no-audio, faststart) и создаст четкий постер первого кадра в качестве обложки.
                    </p>
                    {/* Блок помощи и генерации в AI */}
                    <div className="rounded-lg border border-amber-400/30 bg-amber-400/5 p-3 flex flex-col gap-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                          <Sparkles size={14} className="text-amber-400" />
                          Как сгенерировать видео без банов и в точном размере 2:3
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowPromptDetails(!showPromptDetails)}
                          className="flex items-center gap-1 text-[11px] text-amber-400/80 hover:text-amber-300 cursor-pointer"
                        >
                          {showPromptDetails ? "Скрыть промпт" : "Показать промпт"}
                          {showPromptDetails ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                        </button>
                      </div>
                      <p className="text-[11px] text-(--ink-1) leading-relaxed">
                        Используйте наш готовый режиссёрский промпт: он заставляет модель сохранять пропорции 2:3, не ломать лица и текст обложки, а также содержит формулировки добросовестного использования (Fair Use), снимающие ложные отказы из-за авторских прав в Kling, Luma и Runway.
                      </p>
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={handleCopyPrompt}
                          className="flex items-center gap-1.5 rounded-md bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/40 px-2.5 py-1 text-xs font-medium text-amber-200 transition-colors cursor-pointer"
                        >
                          {copiedPrompt ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
                          {copiedPrompt ? "Скопировано в буфер!" : "Скопировать режиссёрский промпт"}
                        </button>
                        <button
                          type="button"
                          onClick={handleCopySpecs}
                          className="flex items-center gap-1.5 rounded-md bg-(--bg-1) hover:bg-(--bg-0) border border-(--ink-3) px-2.5 py-1 text-xs text-(--ink-1) hover:text-(--ink-0) transition-colors cursor-pointer"
                        >
                          {copiedSpecs ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
                          {copiedSpecs ? "Скопировано!" : "Краткие техпараметры"}
                        </button>
                      </div>
                      {showPromptDetails && (
                        <div className="mt-2 rounded border border-(--ink-3) bg-black/50 p-2.5">
                          <pre className="text-[11px] text-(--ink-1) font-mono whitespace-pre-wrap select-all max-h-48 overflow-y-auto">
                            {buildBookAnimationPrompt(currentBookTitle, currentBookAuthor)}
                          </pre>
                        </div>
                      )}
                    </div>

                    <label className="flex items-center gap-2 cursor-pointer select-none text-xs text-(--ink-1)">
                      <input
                        type="checkbox"
                        checked={syncCoverPoster}
                        onChange={(e) => setSyncCoverPoster(e.target.checked)}
                        className="rounded border-(--ink-3) text-(--accent-main) focus:ring-(--accent-main)"
                      />
                      Обновить статичную обложку книги из 1-го кадра видео (четкий WebP-постер)
                    </label>
                    <div className="flex gap-2">
                      <input
                        value={(form.animatedCoverUrl !== undefined ? form.animatedCoverUrl : book.animatedCoverUrl) ?? ""}
                        onChange={(e) => set("animatedCoverUrl", e.target.value.trim() || null)}
                        placeholder="/images/books/... или https://cdn.bookstrata.ru/.../video.mp4"
                        className="w-full rounded-lg border border-(--ink-3) bg-(--bg-1) px-3 py-2 text-sm text-(--ink-0) outline-none focus:border-(--accent-main)"
                      />
                      <input
                        ref={videoInputRef}
                        type="file"
                        accept="video/*,.mp4,.webm,.mov,.m4v"
                        className="hidden"
                        onChange={(e) => {
                          handleVideoUpload(e.target.files?.[0]);
                          e.target.value = "";
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => videoInputRef.current?.click()}
                        disabled={videoUploading}
                        className="flex shrink-0 items-center gap-1.5 rounded-lg border border-(--accent-main)/40 bg-(--accent-main)/10 px-3.5 py-2 text-sm font-medium text-(--accent-main) hover:bg-(--accent-main)/20 disabled:opacity-50 cursor-pointer transition-colors"
                      >
                        <Film size={14} />
                        {videoUploading ? "Сжатие ffmpeg…" : "Загрузить видео"}
                      </button>
                    </div>
                    {videoError && (
                      <p className="text-xs text-red-400">{videoError}</p>
                    )}
                    {(() => {
                      const currentVideoUrl = (form.animatedCoverUrl !== undefined ? form.animatedCoverUrl : book.animatedCoverUrl) ?? "";
                      if (!currentVideoUrl) return null;
                      const { cleanUrl, positionY, objectPosition } = parseAnimatedCoverUrl(currentVideoUrl);

                      return (
                        <div className="mt-2 rounded-lg border border-(--ink-3) bg-(--bg-1) p-3 space-y-3">
                          <div className="flex items-start gap-4">
                            <div className="relative w-24 aspect-2/3 overflow-hidden rounded-md border border-(--ink-3) bg-black shrink-0 shadow-sm">
                              <video
                                key={cleanUrl}
                                src={cleanUrl}
                                autoPlay
                                loop
                                muted
                                playsInline
                                style={{ objectPosition }}
                                className="h-full w-full object-cover transition-[object-position] duration-75"
                              />
                            </div>
                            <div className="flex-1 min-w-0 space-y-2 text-xs">
                              <div className="flex items-center justify-between">
                                <p className="font-medium text-(--ink-0) flex items-center gap-1.5">
                                  <Sparkles size={13} className="text-amber-400 shrink-0" />
                                  <span>Живая обложка включена</span>
                                </p>
                                <span className="font-mono text-[11px] text-(--accent-main) bg-(--accent-main)/10 px-1.5 py-0.5 rounded font-medium">
                                  {positionY}%
                                </span>
                              </div>

                              <div>
                                <div className="flex items-center justify-between text-[11px] text-(--ink-1) mb-1">
                                  <span>Смещение кадра по вертикали:</span>
                                  <span className="text-(--ink-2)">
                                    {positionY === 0 ? "0% (Верх)" : positionY === 50 ? "50% (Центр)" : positionY === 100 ? "100% (Низ)" : `${positionY}%`}
                                  </span>
                                </div>
                                <input
                                  type="range"
                                  min={0}
                                  max={100}
                                  step={1}
                                  value={positionY}
                                  onChange={(e) => {
                                    const newPos = Math.round(Number(e.target.value));
                                    set("animatedCoverUrl", formatAnimatedCoverUrl(cleanUrl, newPos));
                                  }}
                                  aria-label="Смещение кадра по вертикали"
                                  className="w-full accent-(--accent-main) cursor-pointer"
                                />
                                <div className="flex items-center gap-1.5 mt-1.5">
                                  <button
                                    type="button"
                                    onClick={() => set("animatedCoverUrl", formatAnimatedCoverUrl(cleanUrl, 0))}
                                    className={`px-2 py-0.5 rounded text-[11px] transition-colors cursor-pointer ${
                                      positionY === 0
                                        ? "bg-(--accent-main) text-white font-medium"
                                        : "bg-(--bg-0) text-(--ink-1) hover:bg-(--ink-3)/40 border border-(--ink-3)"
                                    }`}
                                  >
                                    0% Верх
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => set("animatedCoverUrl", formatAnimatedCoverUrl(cleanUrl, 50))}
                                    className={`px-2 py-0.5 rounded text-[11px] transition-colors cursor-pointer ${
                                      positionY === 50
                                        ? "bg-(--accent-main) text-white font-medium"
                                        : "bg-(--bg-0) text-(--ink-1) hover:bg-(--ink-3)/40 border border-(--ink-3)"
                                    }`}
                                  >
                                    50% Центр
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => set("animatedCoverUrl", formatAnimatedCoverUrl(cleanUrl, 100))}
                                    className={`px-2 py-0.5 rounded text-[11px] transition-colors cursor-pointer ${
                                      positionY === 100
                                        ? "bg-(--accent-main) text-white font-medium"
                                        : "bg-(--bg-0) text-(--ink-1) hover:bg-(--ink-3)/40 border border-(--ink-3)"
                                    }`}
                                  >
                                    100% Низ
                                  </button>
                                </div>
                              </div>

                              <p className="text-[11px] text-(--ink-2) leading-relaxed">
                                Для видео 9:16 (Gemini / Veo): двигайте ползунок, чтобы в рамку 2:3 попали название и имя автора.
                              </p>
                            </div>
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                )}
              </div>
            );
          })()}
        </div>

        {/* AI-паспорт «Гид по чтению» */}
        <div className="mt-5">
          <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="reading-guide-input"
              className="text-sm font-semibold text-(--ink-0)"
            >
              AI-паспорт «Гид по чтению» (JSON)
            </label>
            <div className="flex items-center gap-2">
              {(form.readingGuide ?? book.readingGuide) && !guideError && (
                <span className="text-xs text-emerald-400">✓ Заполнен</span>
              )}
              <PasteFromClipboardButton
                fieldName="Гид по чтению"
                onText={(text) => {
                  setGuideInput(text);
                  setGuideError(null);
                }}
              />
            </div>
          </div>
          <textarea
            id="reading-guide-input"
            rows={7}
            value={guideInput}
            onChange={(e) => setGuideInput(e.target.value)}
            onBlur={handleGuideBlur}
            placeholder={`{\n  "short_hook": "Суть книги одним предложением",\n  "target_audience": "Кому понравится",\n  "friction_points": "Что может оттолкнуть (конкретика)",\n  "reading_pace": "Динамичный | Размеренный | Медитативный",\n  "difficulty": "Легкое чтение | Средняя сложность | Высокий порог входа",\n  "vibe": "Настроение",\n  "key_takeaways": ["Тезис 1", "Тезис 2", "Тезис 3"]\n}`}
            className={`w-full resize-y rounded-lg border bg-(--bg-0) px-3 py-2 font-mono text-xs text-(--ink-0) outline-none ${
              guideError
                ? "border-red-500 text-red-200"
                : "border-(--ink-3) focus:border-(--accent-main)"
            }`}
          />
          {guideError && (
            <p className="mt-1 text-xs text-red-400">{guideError}</p>
          )}
          <p className="mt-1 text-xs text-(--ink-2)">
            Вставьте ответ ИИ целиком — обёртки ```json удаляются автоматически,
            при сохранении JSON форматируется. Пустое поле снимает паспорт.
          </p>

          {/* Шпаргалка-промпт для AI-генерации паспорта */}
          <ReadingGuidePrompt
            bookTitle={book.title}
            bookAuthor={book.author}
            genre={book.genre}
            tags={book.tags}
            description={book.description}
          />
        </div>

        {/* Reading DNA — readingProfile */}
        <div className="mt-5">
          {/* Шпаргалка-промпт для AI-генерации */}
          <ReadingProfilePrompt
            bookTitle={book.title}
            bookAuthor={book.author}
            genre={book.genre}
            tags={book.tags}
            description={book.description}
          />

          <div className="mb-1 mt-3 flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="reading-profile-input"
              className="text-sm font-semibold text-(--ink-0)"
            >
              Reading DNA (JSON)
            </label>
            <div className="flex items-center gap-2">
              {(form.readingProfile ?? book.readingProfile) && !profileError && (
                <span className="text-xs text-emerald-400">✓ Заполнен</span>
              )}
              <PasteFromClipboardButton
                fieldName="Reading DNA"
                onText={(text) => {
                  setProfileInput(text);
                  setProfileError(null);
                }}
              />
            </div>
          </div>
          <textarea
            id="reading-profile-input"
            rows={8}
            value={profileInput}
            onChange={(e) => setProfileInput(e.target.value)}
            onBlur={handleProfileBlur}
            placeholder={`{\n  "storyFocus": 25,      // 0=сюжет, 100=рефлексия\n  "emotionalWeight": 20, // 0=легко, 100=тяжело\n  "pace": 30,            // 0=быстро, 100=погружение\n  "darkness": 15,        // 0=светло, 100=мрачно\n  "scope": 40,           // 0=камерное, 100=эпическое\n  "complexity": 35,      // 0=доступное, 100=многослойное\n  "genreConfidence": 0.9,   // 0–1 точность жанра\n  "confidence": {\n    "storyFocus": 0.95,\n    "emotionalWeight": 0.95,\n    "pace": 0.9,\n    "darkness": 0.95,\n    "scope": 0.85,\n    "complexity": 0.8\n  },\n  "source": "ai" | "manual" | "calibrated"\n}`}
            className={`w-full resize-y rounded-lg border bg-(--bg-0) px-3 py-2 font-mono text-xs text-(--ink-0) outline-none ${
              profileError
                ? "border-red-500 text-red-200"
                : "border-(--ink-3) focus:border-(--accent-main)"
            }`}
          />
          {profileError && (
            <p className="mt-1 text-xs text-red-400">{profileError}</p>
          )}
          <p className="mt-1 text-xs text-(--ink-2)">
            Reading DNA книги: 6 осей (0–100) + genreConfidence (0–1) + confidence (0–1) + source +
            analysis. Используйте AI-промпт или заполните вручную. Пустое поле снимает профиль.
          </p>
        </div>

        {/* Смысловые блоки книги (bookInsights) */}
        <section aria-label="Смысловые блоки книги" className="mt-5">
          <div className="mb-1 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-(--ink-0)">
              Смысловые блоки книги (bookInsights)
            </h3>
            {bookInsightsDirty && !bookInsightsError && (
              <span className="text-xs text-amber-400">Изменено</span>
            )}
          </div>
          <BookInsightsPrompt
            bookTitle={currentBookTitle}
            bookAuthor={currentBookAuthor}
            genre={form.genre !== undefined ? form.genre : book.genre}
            tags={
              form.tags !== undefined
                ? form.tags
                : tagsInput
                    .split(",")
                    .map((t) => t.trim())
                    .filter(Boolean)
            }
            description={
              form.description !== undefined
                ? form.description
                : book.description
            }
          />
          <BookInsightsEditor
            value={bookInsights}
            onChange={(next) => {
              setBookInsights(next);
              setBookInsightsDirty(true);
              setBookInsightsError(null);
            }}
            error={bookInsightsError}
            onErrorChange={(err) => setBookInsightsError(err)}
          />
        </section>

        {/* Готовность карточки по ревью фактов (этап 3) */}
        <div className="mt-5 flex items-center gap-2">
          <span className="text-sm font-semibold text-(--ink-0)">
            Готовность рубрики
          </span>
          <span
            className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${contextReviewBadgeClass(reviewConclusion)}`}
          >
            {contextReviewLabel(reviewConclusion)}
          </span>
          <span className="text-[11px] text-(--ink-2)">
            заключение сохраняется вместе с карточкой
          </span>
        </div>

        {/* «За страницами книги»: три шага — факты → фактчек → ревью */}
        <ContextChainPrompts
          bookTitle={currentBookTitle}
          bookAuthor={currentBookAuthor}
          genre={form.genre !== undefined ? form.genre : book.genre}
          tags={
            form.tags !== undefined
              ? form.tags
              : tagsInput
                  .split(",")
                  .map((t) => t.trim())
                  .filter(Boolean)
          }
          description={
            form.description !== undefined ? form.description : book.description
          }
          items={chain}
          onApply={(items) => setChain(items)}
          onError={setChainError}
          onConclusion={setReviewConclusion}
        />

        {/* «За страницами книги»: факты с источниками и цитата */}
        <ContextChainEditor
          items={chain}
          onChange={setChain}
          error={chainError}
          onErrorChange={setChainError}
        />

        {/* Персонажи книги */}
        <BookCharactersEditor
          bookTitle={currentBookTitle}
          bookAuthor={currentBookAuthor}
          seriesName={(selectedSeries?.name ?? seriesQuery.trim()) || null}
          seriesId={selectedSeries?.id ?? null}
          expectedUniverseSlug={resolveExpectedUniverseSlug({
            selectedSeriesSlug: selectedSeries?.slug ?? null,
            seriesQuery,
            existingUniverseSlugs: characters.map((c) => c.universeSlug),
          })}
          universeSlugSuggestions={universeSlugSuggestions}
          genre={form.genre !== undefined ? form.genre : book.genre}
          description={
            form.description !== undefined ? form.description : book.description
          }
          value={characters}
          onChange={(next) => {
            setCharacters(next);
            setCharactersDirty(true);
            setCharactersError(null);
            setCharacterMatches([]);
          }}
        />

        {enrichResult && (
          <p className="mt-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300">
            Обогащено из Google Books:{" "}
            {enrichResult.length > 0
              ? enrichResult.join(", ")
              : "изменений нет"}
          </p>
        )}

        <label className="mt-5 flex items-center gap-3 cursor-pointer">
          <input
            type="checkbox"
            checked={form.isTrending ?? book.isTrending ?? false}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, isTrending: e.target.checked }))
            }
            className="h-4 w-4 rounded accent-(--accent-main)"
          />
          <span className="text-sm text-(--ink-1)">
            В тренде недели (блок «Тренды» на /rankings)
          </span>
        </label>

        {characterMatches.length > 0 && (
          <div className="mt-4 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3">
            <p className="text-xs font-medium text-amber-200">
              Сверьте персонажей с каталогом: выберите запись или создайте нового героя.
            </p>
            <div className="mt-2 space-y-3">
              {characterMatches.map((group) => (
                <div key={group.index}>
                  <p className="text-xs font-semibold text-(--ink-0)">
                    {group.name}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    {group.items.filter(item => !characters.some(c => c.characterId === item.id)).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => resolveCharacterMatch(group.index, item)}
                        className="rounded border border-emerald-500/40 px-2 py-0.5 text-[11px] text-emerald-300 hover:bg-emerald-500/10 cursor-pointer"
                      >
                        <span className="sr-only">Связать с </span>#{item.id} · {item.name}
                        {characterMatch(group.name, item) === 'alias' && ' · Совпал псевдоним'}
                        {item.universeSlug ? ` · ${item.universeSlug}` : ""} ·
                        книг: {item.bookCount}
                        <span className="block [overflow-wrap:anywhere]">{characterSourceLabel(item, selectedSeries?.id ?? null)}</span>
                      </button>
                    ))}
                    <button
                      type="button"
                      aria-label={`Создать нового героя: ${group.name}`}
                      onClick={() => resolveCharacterMatch(group.index, null)}
                      className="rounded border border-(--ink-3) px-2 py-0.5 text-[11px] text-(--ink-1) hover:bg-(--ink-3) cursor-pointer"
                    >
                      Это новый герой
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {charactersError && (
          <p className="mt-4 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
            {charactersError}
          </p>
        )}

        <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-(--ink-3) pt-4">
          <button
            onClick={async () => {
              if (bookInsightsDirty) {
                const insightsError = validateBookInsights(bookInsights);
                if (insightsError) {
                  setBookInsightsError(insightsError);
                  return;
                }
              }
              setBookInsightsError(null);

              if (charactersDirty) {
                const validationError = validateBookCharacters(characters);
                if (validationError) {
                  setCharactersError(validationError);
                  return;
                }
              }
              setCharactersError(null);

              // Автопривязка — только для единственного совпадения основного
              // имени в известной вселенной. Тёзки и псевдонимы требуют выбора.
              // Автоматический выбор действует только для этой попытки сохранения:
              // пока решаются другие совпадения, автор или цикл могут измениться.
              const charactersToSave = [...characters];

              if (charactersDirty) {
                const unresolved = characters
                  .map((character, index) => ({ character, index }))
                  .filter(
                    ({ character }) =>
                      character.characterId === undefined &&
                      character.name.trim().length > 0,
                  );

                if (unresolved.length > 0) {
                  try {
                    const taken = new Set(characters.map(c => c.characterId));
                    const groups = await Promise.all(
                      unresolved.map(async ({ character, index }) => ({
                        index,
                        name: character.name.trim(),
                        universeSlug:
                          character.universeSlug?.trim().toLowerCase() ?? "",
                        items: filterExactCharacterMatches(
                          character.name,
                          (await searchAdminCharacters(character.name.trim()))
                            .items,
                        ).filter(item => !taken.has(item.id)),
                      })),
                    );

                    const pending: typeof groups = [];

                    for (const group of groups) {
                      if (group.items.length === 0) continue;

                      const [only] = group.items;
                      const context = characterContext({ author: currentBookAuthor ?? null,
                        authorId: currentBookAuthor === book.author ? book.authorId ?? null : null,
                        seriesId: selectedSeries?.id ?? null }, only.contexts ?? [], group.universeSlug, only.universeSlug);
                      const shared = groups.some(other => other !== group && other.items.some(item => item.id === only.id));
                      if (shared || group.items.length !== 1 || !context.compatible || (seriesQuery.trim() && !selectedSeries) ||
                          characterMatch(group.name, only) !== 'name') {
                        pending.push(group);
                        continue;
                      }
                      const character = characters[group.index];
                      charactersToSave[group.index] = { ...character, ...characterLink(character, only) };
                    }

                    if (pending.length > 0) {
                      setCharacterMatches(pending);
                      return;
                    }
                  } catch {
                    setCharactersError(
                      "Не удалось проверить совпадения персонажей. Повторите сохранение.",
                    );
                    return;
                  }
                }
              }
              setCharacterMatches([]);

              // Синхронный парсинг полей AI-паспорта/профиля: даже если
              // пользователь вставил текст и сразу нажал «Сохранить» (без blur),
              // очищаем артефакты копипаста и форматируем JSON.
              const nextForm: BookUpdateInput = { ...form };

              const guideRaw = guideInput.trim();
              if (guideRaw) {
                const parsedGuide = parseGuideJson(guideRaw);
                if (parsedGuide) {
                  nextForm.readingGuide = parsedGuide;
                  setGuideInput(JSON.stringify(parsedGuide, null, 2));
                  setGuideError(null);
                } else {
                  delete nextForm.readingGuide;
                  setGuideError(
                    "Невалидный JSON паспорта: проверьте кавычки, скобки и наличие всех 7 полей",
                  );
                }
              } else {
                nextForm.readingGuide = null;
                setGuideError(null);
              }

              const profileRaw = profileInput.trim();
              if (profileRaw) {
                try {
                  const parsed: unknown = parseAiJson(profileRaw);
                  if (typeof parsed !== "object" || parsed === null) {
                    throw new Error("invalid");
                  }
                  const obj = parsed as Record<string, unknown>;
                  for (const key of PROFILE_REQUIRED_KEYS) {
                    if (!(key in obj)) throw new Error("missing");
                  }
                  nextForm.readingProfile = parsed as ReadingProfile;
                  setProfileInput(JSON.stringify(parsed, null, 2));
                  setProfileError(null);
                } catch {
                  delete nextForm.readingProfile;
                  setProfileError("Невалидный JSON: проверьте синтаксис");
                }
              } else {
                nextForm.readingProfile = null;
                setProfileError(null);
              }

              let resolvedSeriesId = selectedSeries?.id ?? null;
              if (seriesDirty && !resolvedSeriesId && seriesQuery.trim()) {
                const created = await createAdminSeries({
                  name: seriesQuery.trim(),
                  authorId: book.authorId ?? null,
                  findOrCreate: true,
                });
                resolvedSeriesId = created.id;
                setSelectedSeries({
                  id: created.id,
                  name: created.name,
                  slug: created.slug,
                });
              }

              const parsedOrder = seriesOrderInput.trim()
                ? Number(seriesOrderInput.trim())
                : null;

              let externalRatingsPatch: ExternalRatingSourceInput[] | null =
                null;
              if (externalRatingsDirty) {
                const ratingsResult = buildExternalRatings(externalRatings);
                if ("error" in ratingsResult) {
                  setExternalRatingsError(ratingsResult.error);
                  return;
                }
                externalRatingsPatch = ratingsResult.items;
                setExternalRatingsError(null);
              }

              const chainResult = normalizeChainForSave(chain);
              if ("error" in chainResult) {
                setChainError(chainResult.error);
                return;
              }

              const patch: BookUpdateInput = {
                ...nextForm,
                ...(seriesDirty
                  ? {
                      seriesId: resolvedSeriesId,
                      seriesOrder:
                        resolvedSeriesId !== null && parsedOrder !== null && Number.isFinite(parsedOrder)
                          ? parsedOrder
                          : null,
                      seriesRole:
                        resolvedSeriesId !== null ? seriesRoleInput : null,
                    }
                  : {}),
                tags: tagsInput
                  .split(",")
                  .map((t) => t.trim())
                  .filter(Boolean),
                contextChain: chainResult.items,
                ...(reviewConclusion !== (book.contextReviewConclusion ?? null)
                  ? { contextReviewConclusion: reviewConclusion }
                  : {}),
                ...(bookInsightsDirty
                  ? { bookInsights: hasBookInsights(bookInsights) ? bookInsights : null }
                  : {}),
                ...(externalRatingsDirty
                  ? { externalRatings: externalRatingsPatch }
                  : {}),
              };
              try {
                if (charactersDirty) {
                  await Promise.resolve(
                    onSave(patch, normalizeCharactersForSave(charactersToSave)),
                  );
                  setCharactersDirty(false);
                } else {
                  await Promise.resolve(onSave(patch));
                }
                setBookInsightsDirty(false);
                setExternalRatingsDirty(false);
              } catch {
                // Ошибка сохранения отображается вызывающей стороной; dirty сохраняется
              }
            }}
            disabled={saving}
            className="rounded-lg bg-(--accent-main) px-4 py-2 text-sm font-semibold text-(--bg-0) hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            {saving ? "Сохранение…" : "Сохранить"}
          </button>
          {isPublished ? (
            <button
              onClick={onUnpublish}
              disabled={unpublishing}
              className="rounded-lg border border-amber-500/40 px-4 py-2 text-sm text-amber-300 hover:bg-amber-500/10 disabled:opacity-50 cursor-pointer"
            >
              {unpublishing ? "…" : "Вернуть в черновик"}
            </button>
          ) : (
            <button
              onClick={onPublish}
              disabled={publishing || saving || charactersDirty || characterMatches.length > 0}
              title={charactersDirty ? 'Сначала сохраните изменения персонажей' : undefined}
              className="rounded-lg border border-emerald-500/40 px-4 py-2 text-sm text-emerald-300 hover:bg-emerald-500/10 disabled:opacity-50 cursor-pointer"
            >
              {publishing ? "…" : "Опубликовать"}
            </button>
          )}
          <button
            onClick={onEnrich}
            disabled={enriching}
            className="rounded-lg border border-(--ink-3) px-4 py-2 text-sm text-(--ink-0) hover:bg-(--ink-3) disabled:opacity-50 cursor-pointer"
          >
            {enriching ? "Обогащение…" : "Обогатить из Google Books"}
          </button>
          <button
            onClick={onMerge}
            className="ml-auto rounded-lg border border-red-500/40 px-4 py-2 text-sm text-red-300 hover:bg-red-500/10 cursor-pointer"
          >
            Склеить с дублем…
          </button>
        </div>
      </div>
    </div>
  );
}
