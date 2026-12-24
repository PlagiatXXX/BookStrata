// src/pages/AdminBooksPage/components/ContextChainEditor.tsx
// Редактор рубрики «За страницами книги» (Book.contextChain): факты
// с источниками и одна необязательная цитата (решения §1.1–1.3, §2.2).
// Лимиты те же, что в zod-схеме на бэке: 6 фактов + 1 цитата, 6 источников.
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import type { ContextChainItem } from "@/lib/adminBooksApi";
import { sourcePolicyIssue } from "@/lib/sourcePolicy";
import {
  CONTEXT_FACTS_MAX,
  CONTEXT_SOURCES_MAX,
  QUOTE_ICON,
  countContextFacts,
} from "../../BookPage/contextChain";

/** Русские названия иконок для выбора в админке */
const MATERIAL_SYMBOLS = [
  "menu_book",
  "lightbulb",
  "history_edu",
  "movie",
  "flag",
  "groups",
  "format_quote",
  "fact_check",
  "person",
  "palette",
  "music_note",
  "theater_comedy",
  "public",
  "psychology",
  "forum",
  "newspaper",
  "code",
  "translate",
  "emoji_objects",
];

const ICON_LABELS: Record<string, string> = {
  menu_book: "Книга",
  lightbulb: "Идея",
  history_edu: "История",
  movie: "Фильм",
  flag: "Достижение",
  groups: "Сообщество",
  format_quote: "Цитата",
  fact_check: "Факт",
  person: "Автор",
  palette: "Художники",
  music_note: "Музыка",
  theater_comedy: "Театр",
  public: "Мир",
  psychology: "Психология",
  forum: "Обсуждение",
  newspaper: "Пресса",
  code: "Технологии",
  translate: "Перевод",
  emoji_objects: "Смысл",
};

/** Виды цитат по §1.3 */
const QUOTE_KIND_OPTIONS: Array<{
  value: NonNullable<ContextChainItem["quoteKind"]>;
  label: string;
}> = [
  { value: "work", label: "Текст произведения" },
  { value: "dedication", label: "Посвящение" },
  { value: "epigraph", label: "Эпиграф" },
  { value: "author_words", label: "Слова автора о книге" },
];

const EMPTY_ITEM: ContextChainItem = { icon: "menu_book", title: "", text: "" };
const EMPTY_SOURCE = { title: "", url: "", place: "" };

export interface ContextChainEditorProps {
  items: ContextChainItem[];
  onChange: (updater: (prev: ContextChainItem[]) => ContextChainItem[]) => void;
  /** Ошибка клиентской проверки (источник без названия/ссылки, лимит блоков) */
  error?: string | null;
  onErrorChange?: (error: string | null) => void;
}

export function ContextChainEditor({
  items,
  onChange,
  error,
  onErrorChange,
}: ContextChainEditorProps) {
  const factsCount = countContextFacts(items);
  const hasQuote = items.some((item) => item.icon === QUOTE_ICON);

  const update = (index: number, patch: Partial<ContextChainItem>) => {
    onErrorChange?.(null);
    onChange((prev) =>
      prev.map((item, i) => (i === index ? { ...item, ...patch } : item)),
    );
  };

  const move = (index: number, dir: -1 | 1) => {
    onChange((prev) => {
      const j = index + dir;
      if (j < 0 || j >= prev.length) return prev;
      const next = [...prev];
      [next[index], next[j]] = [next[j], next[index]];
      return next;
    });
  };

  const addItem = () => {
    if (factsCount >= CONTEXT_FACTS_MAX) {
      onErrorChange?.(
        `Не больше ${CONTEXT_FACTS_MAX} фактов и одной цитаты — удалите лишний блок`,
      );
      return;
    }
    onErrorChange?.(null);
    onChange((prev) => [...prev, { ...EMPTY_ITEM }]);
  };

  const addQuote = () => {
    if (hasQuote) {
      onErrorChange?.("Цитата может быть только одна");
      return;
    }
    onErrorChange?.(null);
    onChange((prev) => [
      ...prev,
      { icon: QUOTE_ICON, title: "", text: "", quoteKind: "work" },
    ]);
  };

  return (
    <div className="mt-5">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-(--ink-0)">
            «За страницами книги» (contextChain)
          </h3>
          <p className="mt-0.5 text-[11px] text-(--ink-2)">
            До {CONTEXT_FACTS_MAX} фактов и одна цитата. Первый факт
            показывается в шапке страницы, цитата — отдельным блоком под
            рубрикой. Wikipedia, LiveLib, ЛитРес и магазины — только для
            поиска, в источник их не ставим (§2.3).
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            onClick={addQuote}
            disabled={hasQuote}
            className="flex items-center gap-1 rounded-lg border border-(--ink-3) px-2.5 py-1.5 text-xs font-medium text-(--ink-0) hover:bg-(--ink-3) disabled:opacity-40 cursor-pointer"
          >
            <Plus size={14} /> Цитата
          </button>
          <button
            onClick={addItem}
            className="flex items-center gap-1 rounded-lg bg-(--accent-main) px-2.5 py-1.5 text-xs font-medium text-(--bg-0) hover:opacity-90 cursor-pointer"
          >
            <Plus size={14} /> Добавить факт
          </button>
        </div>
      </div>

      {items.length === 0 && (
        <p className="text-xs text-(--ink-2)">
          Пусто — блок не отображается на странице книги.
        </p>
      )}

      {error && (
        <p role="alert" className="mb-2 text-xs text-red-400">
          {error}
        </p>
      )}

      <div className="space-y-2">
        {items.map((item, i) => {
          const isQuote = item.icon === QUOTE_ICON;
          const sources = item.sources ?? [];
          return (
            <div
              key={i}
              className="rounded-lg border border-(--ink-3) bg-(--bg-0) p-2.5"
            >
              <div className="flex items-start gap-2">
                <select
                  value={item.icon}
                  aria-label={`Тип блока ${i + 1}`}
                  onChange={(e) => {
                    const icon = e.target.value;
                    update(i, {
                      icon,
                      ...(icon === QUOTE_ICON && !item.quoteKind
                        ? { quoteKind: "work" as const }
                        : {}),
                    });
                  }}
                  className="rounded-lg border border-(--ink-3) bg-(--bg-0) px-2 py-1.5 text-sm text-(--ink-0) outline-none"
                >
                  {[
                    ...new Set([
                      ...MATERIAL_SYMBOLS,
                      ...items.map((c) => c.icon),
                    ]),
                  ].map((icon) => (
                    <option key={icon} value={icon}>
                      {ICON_LABELS[icon] ?? icon} ({icon})
                    </option>
                  ))}
                </select>

                {isQuote && (
                  <select
                    value={item.quoteKind ?? "work"}
                    aria-label={`Вид цитаты ${i + 1}`}
                    onChange={(e) =>
                      update(i, {
                        quoteKind: e.target
                          .value as ContextChainItem["quoteKind"],
                      })
                    }
                    className="rounded-lg border border-(--ink-3) bg-(--bg-0) px-2 py-1.5 text-sm text-(--ink-0) outline-none"
                  >
                    {QUOTE_KIND_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                )}

                <input
                  value={item.title}
                  onChange={(e) => update(i, { title: e.target.value })}
                  placeholder={
                    isQuote ? "Подпись цитаты (автор, интервьюер)" : "Заголовок"
                  }
                  aria-label={`Заголовок блока ${i + 1}`}
                  className="w-1/3 rounded-lg border border-(--ink-3) bg-(--bg-0) px-2 py-1.5 text-sm text-(--ink-0) outline-none focus:border-(--accent-main)"
                />
                <input
                  value={item.text}
                  onChange={(e) => update(i, { text: e.target.value })}
                  placeholder="Текст"
                  aria-label={`Текст блока ${i + 1}`}
                  className="flex-1 rounded-lg border border-(--ink-3) bg-(--bg-0) px-2 py-1.5 text-sm text-(--ink-0) outline-none focus:border-(--accent-main)"
                />
                <div className="flex flex-col gap-1">
                  <button
                    onClick={() => move(i, -1)}
                    disabled={i === 0}
                    className="rounded p-1 text-(--ink-1) hover:bg-(--ink-3) hover:text-white disabled:opacity-30 cursor-pointer"
                    aria-label="Вверх"
                  >
                    <ArrowUp size={14} />
                  </button>
                  <button
                    onClick={() => move(i, 1)}
                    disabled={i === items.length - 1}
                    className="rounded p-1 text-(--ink-1) hover:bg-(--ink-3) hover:text-white disabled:opacity-30 cursor-pointer"
                    aria-label="Вниз"
                  >
                    <ArrowDown size={14} />
                  </button>
                </div>
                <button
                  onClick={() => {
                    onErrorChange?.(null);
                    onChange((prev) => prev.filter((_, idx) => idx !== i));
                  }}
                  className="rounded p-1 text-red-400 hover:bg-red-500/10 cursor-pointer"
                  aria-label="Удалить"
                >
                  <Trash2 size={14} />
                </button>
              </div>

              {/* Источники блока (§2.2): название и ссылка обязательны */}
              <div className="mt-2 space-y-1.5 border-t border-(--ink-3) pt-2">
                {sources.map((source, si) => {
                  const policyIssue = sourcePolicyIssue(source.url ?? "");
                  return (
                  <div key={si} className="flex flex-wrap items-start gap-2">
                    <input
                      value={source.title}
                      onChange={(e) =>
                        update(i, {
                          sources: sources.map((s, idx) =>
                            idx === si ? { ...s, title: e.target.value } : s,
                          ),
                        })
                      }
                      placeholder="Название источника"
                      aria-label={`Источник ${si + 1}: название`}
                      className="w-1/3 rounded-lg border border-(--ink-3) bg-(--bg-0) px-2 py-1.5 text-xs text-(--ink-0) outline-none focus:border-(--accent-main)"
                    />
                    <input
                      value={source.url ?? ""}
                      onChange={(e) =>
                        update(i, {
                          sources: sources.map((s, idx) =>
                            idx === si ? { ...s, url: e.target.value } : s,
                          ),
                        })
                      }
                      placeholder="https://…"
                      aria-label={`Источник ${si + 1}: ссылка`}
                      className="flex-1 rounded-lg border border-(--ink-3) bg-(--bg-0) px-2 py-1.5 text-xs text-(--ink-0) outline-none focus:border-(--accent-main)"
                    />
                    <input
                      value={source.place ?? ""}
                      onChange={(e) =>
                        update(i, {
                          sources: sources.map((s, idx) =>
                            idx === si ? { ...s, place: e.target.value } : s,
                          ),
                        })
                      }
                      placeholder="с. 7"
                      aria-label={`Источник ${si + 1}: страница`}
                      className="w-20 rounded-lg border border-(--ink-3) bg-(--bg-0) px-2 py-1.5 text-xs text-(--ink-0) outline-none focus:border-(--accent-main)"
                    />
                    <button
                      onClick={() =>
                        update(i, {
                          sources: sources.filter((_, idx) => idx !== si),
                        })
                      }
                      className="rounded p-1 text-red-400 hover:bg-red-500/10 cursor-pointer"
                      aria-label={`Удалить источник ${si + 1}`}
                    >
                      <Trash2 size={12} />
                    </button>
                    {policyIssue && (
                      <p className="mt-0.5 flex-1 text-[11px] text-amber-400">
                        {policyIssue}
                      </p>
                    )}
                  </div>
                  );
                })}
                {sources.length < CONTEXT_SOURCES_MAX && (
                  <button
                    onClick={() =>
                      update(i, { sources: [...sources, { ...EMPTY_SOURCE }] })
                    }
                    className="flex items-center gap-1 text-[11px] font-medium text-(--accent-main) hover:opacity-80 cursor-pointer"
                  >
                    <Plus size={12} /> Источник
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
