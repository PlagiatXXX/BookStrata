// src/pages/AdminBooksPage/components/BookCharactersEditor.tsx
// Редактор персонажей книги для админки: ручное добавление, импорт JSON из ИИ,
// стабильные ключи карточек и каскадное обновление связей при переименовании/удалении.

import { useState } from "react";
import { ChevronDown, ChevronUp, Sparkles } from "lucide-react";
import type { BookCharacterInput } from "@/lib/adminBooksApi";
import { CharactersPrompt } from "./CharactersPrompt";
import { CharacterCard } from "./CharacterCard";
import {
  createEmptyCharacter,
  parseAiCharactersJson,
} from "./charactersEditorUtils";
import { PasteFromClipboardButton } from "./PasteFromClipboardButton";
import {
  BOOK_CHARACTERS_COLLAPSED_KEY,
  usePersistedCollapse,
} from "./usePersistedCollapse";

let nextRowKeySeq = 0;
function createRowKey(): string {
  nextRowKeySeq += 1;
  return `char-row-${nextRowKeySeq}`;
}

export interface BookCharactersEditorProps {
  bookTitle: string;
  bookAuthor: string | null;
  genre: string | null;
  description: string | null;
  value: BookCharacterInput[];
  onChange: (next: BookCharacterInput[]) => void;
  /** Ожидаемый universeSlug (null = книга без цикла). Если не передан — импорт без проверки slug. */
  expectedUniverseSlug?: string | null;
  /** Название цикла для промпта */
  seriesName?: string | null;
  seriesId?: number | null;
  /** Существующие в БД slug вселенных для автоподбора в диалоге расхождения */
  universeSlugSuggestions?: string[];
}

/** Направление связи всегда читается от владельца карточки к цели. */
export function CharacterRelations({ name, relations }: Pick<BookCharacterInput, "name" | "relations">) {
  if (!relations.length) return null;
  return <ul className="space-y-1 text-sm text-[var(--ink-1)]">
    {relations.map((link, index) => <li key={index}>{name} → {link.label} → {link.targetName}</li>)}
  </ul>;
}

export function BookCharactersEditor({
  bookTitle,
  bookAuthor,
  genre,
  description,
  value,
  onChange,
  expectedUniverseSlug,
  seriesName,
  seriesId = null,
  universeSlugSuggestions = [],
}: BookCharactersEditorProps) {
  const [jsonOpen, setJsonOpen] = useState(false);
  const [jsonInput, setJsonInput] = useState("");
  const [jsonError, setJsonError] = useState<string | null>(null);
  const [pendingImport, setPendingImport] = useState<BookCharacterInput[] | null>(null);
  const [pickedUniverseSlug, setPickedUniverseSlug] = useState("");
  const [collapsed, setCollapsed] = usePersistedCollapse(
    BOOK_CHARACTERS_COLLAPSED_KEY,
    false,
  );
  const [rowKeys, setRowKeys] = useState<string[]>(() =>
    value.map(() => createRowKey()),
  );

  // Синхронизируем длину ключей, если value изменён снаружи
  if (rowKeys.length < value.length) {
    setRowKeys([
      ...rowKeys,
      ...Array.from({ length: value.length - rowKeys.length }, () =>
        createRowKey(),
      ),
    ]);
  } else if (rowKeys.length > value.length) {
    setRowKeys(rowKeys.slice(0, value.length));
  }

  const handleAdd = () => {
    setRowKeys((keys) => [...keys, createRowKey()]);
    onChange([...value, createEmptyCharacter()]);
  };

  const handleUpdate = (index: number, patch: Partial<BookCharacterInput>) => {
    const prevName = value[index]?.name.trim() ?? "";
    const hasNameChange = patch.name !== undefined;
    const nextName = hasNameChange ? patch.name!.trim() : prevName;
    const renamed =
      hasNameChange &&
      prevName !== "" &&
      nextName !== "" &&
      prevName !== nextName;

    onChange(
      value.map((item, idx) => {
        if (idx === index) {
          return { ...item, ...patch };
        }
        if (renamed) {
          return {
            ...item,
            relations: item.relations.map((rel) =>
              rel.targetName.trim() === prevName
                ? { ...rel, targetName: nextName }
                : rel,
            ),
          };
        }
        return item;
      }),
    );
  };

  const handleMove = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= value.length) return;

    setRowKeys((keys) => {
      const nextKeys = [...keys];
      [nextKeys[index], nextKeys[target]] = [nextKeys[target], nextKeys[index]];
      return nextKeys;
    });

    const next = [...value];
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  };

  const handleRemove = (index: number) => {
    const removedName = value[index]?.name.trim() ?? "";
    setRowKeys((keys) => keys.filter((_, idx) => idx !== index));
    onChange(
      value
        .filter((_, idx) => idx !== index)
        .map((item) =>
          removedName
            ? {
                ...item,
                relations: item.relations.filter(
                  (rel) => rel.targetName.trim() !== removedName,
                ),
              }
            : item,
        ),
    );
  };

  const applyImportedItems = (items: BookCharacterInput[]) => {
    setJsonError(null);
    setJsonInput("");
    setJsonOpen(false);
    setPendingImport(null);
    setPickedUniverseSlug("");
    setRowKeys(items.map(() => createRowKey()));
    onChange(items);
  };

  const handleApplyJson = () => {
    const result = parseAiCharactersJson(jsonInput);
    if (result.error || !result.items) {
      setJsonError(result.error ?? "Не удалось разобрать JSON");
      return;
    }
    // Расхождение slug с ожидаемым не импортируем молча: спрашиваем админа.
    if (
      expectedUniverseSlug !== undefined &&
      result.items.some((item) => (item.universeSlug ?? null) !== expectedUniverseSlug)
    ) {
      setPendingImport(result.items);
      setPickedUniverseSlug(universeSlugSuggestions[0] ?? "");
      return;
    }
    applyImportedItems(result.items);
  };

  const pendingSlugs = pendingImport
    ? [...new Set(pendingImport.map((item) => item.universeSlug ?? "null"))]
    : [];

  return (
    <div className="mt-5">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            aria-expanded={!collapsed}
            aria-controls="book-characters-panel"
            aria-label={collapsed ? "Развернуть персонажей" : "Свернуть персонажей"}
            className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-(--ink-3) text-(--ink-1) transition-colors hover:bg-(--ink-3) hover:text-(--ink-0)"
          >
            {collapsed ? <ChevronDown size={15} /> : <ChevronUp size={15} />}
          </button>
          <h3 className="text-sm font-semibold text-(--ink-0)">
            Персонажи книги ({value.length})
          </h3>
          <span className="text-xs text-(--ink-2)">
            {collapsed ? "развернуть" : "свернуть"}
          </span>
        </div>
        {!collapsed && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setJsonOpen((prev) => !prev);
                setJsonError(null);
              }}
              className="flex whitespace-nowrap items-center gap-1 rounded-lg border border-(--ink-3) px-2.5 py-1.5 text-xs text-(--ink-0) hover:bg-(--ink-3) cursor-pointer"
            >
              <Sparkles size={13} className="text-amber-400" />
              Вставить JSON из ИИ
            </button>
            <button
              type="button"
              onClick={handleAdd}
              className="flex whitespace-nowrap items-center gap-1 rounded-lg bg-(--accent-main) px-2.5 py-1.5 text-xs font-medium text-(--bg-0) hover:opacity-90 cursor-pointer"
            >
              + Добавить героя
            </button>
          </div>
        )}
      </div>

      <div id="book-characters-panel" hidden={collapsed}>
        <CharactersPrompt
          bookTitle={bookTitle}
          bookAuthor={bookAuthor}
          genre={genre}
          description={description}
          seriesName={seriesName}
          expectedUniverseSlug={expectedUniverseSlug}
        />

        {jsonOpen && (
          <div className="mt-3 rounded-xl border border-(--ink-3) bg-(--bg-0) p-3 space-y-2">
            <textarea
              aria-label="JSON персонажей из ИИ"
              rows={6}
              value={jsonInput}
              onChange={(e) => setJsonInput(e.target.value)}
              placeholder='[{"name": "Пол Атрейдес", "role": "protagonist", ...}]'
              className={`w-full resize-y rounded-lg border bg-(--bg-1) px-3 py-2 font-mono text-xs text-(--ink-0) outline-none ${
                jsonError
                  ? "border-red-500 text-red-200"
                  : "border-(--ink-3) focus:border-(--accent-main)"
              }`}
            />
            {jsonError && <p className="text-xs text-red-400">{jsonError}</p>}
            <div className="flex flex-wrap items-center gap-2">
              <PasteFromClipboardButton
                fieldName="JSON персонажей"
                onText={(text) => {
                  setJsonInput(text);
                  setJsonError(null);
                }}
              />
              <button
                type="button"
                onClick={handleApplyJson}
                className="whitespace-nowrap rounded-lg bg-(--accent-main) px-3 py-1.5 text-xs font-semibold text-(--bg-0) hover:opacity-90 cursor-pointer"
              >
                Применить JSON
              </button>
              <button
                type="button"
                onClick={() => {
                  setJsonOpen(false);
                  setJsonError(null);
                  setPendingImport(null);
                }}
                className="whitespace-nowrap rounded-lg border border-(--ink-3) px-3 py-1.5 text-xs text-(--ink-1) hover:bg-(--ink-3) cursor-pointer"
              >
                Отмена
              </button>
            </div>

            {pendingImport && (
              <div className="mt-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-(--ink-1)">
                <p>
                  ИИ вернул universeSlug:{" "}
                  <strong>{pendingSlugs.join(", ")}</strong>, а ожидался{" "}
                  <strong>{expectedUniverseSlug ?? "null"}</strong>. Что сделать?
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => applyImportedItems(pendingImport)}
                    className="whitespace-nowrap rounded-lg border border-(--ink-3) px-3 py-1.5 font-semibold hover:bg-(--bg-2) cursor-pointer"
                  >
                    Оставить вариант ИИ
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      applyImportedItems(
                        pendingImport.map((item) => ({
                          ...item,
                          universeSlug: expectedUniverseSlug ?? null,
                        })),
                      )
                    }
                    className="whitespace-nowrap rounded-lg bg-(--accent-main) px-3 py-1.5 font-semibold text-(--bg-0) hover:opacity-90 cursor-pointer"
                  >
                    Заменить на ожидаемый: {expectedUniverseSlug ?? "null"}
                  </button>
                </div>
                {universeSlugSuggestions.length > 0 && (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <label htmlFor="universe-slug-suggestion">Существующий slug вселенной:</label>
                    <select
                      id="universe-slug-suggestion"
                      value={pickedUniverseSlug}
                      onChange={(e) => setPickedUniverseSlug(e.target.value)}
                      className="rounded-lg border border-(--ink-3) bg-(--bg-1) px-2 py-1.5"
                    >
                      {universeSlugSuggestions.map((slug) => (
                        <option key={slug} value={slug}>
                          {slug}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={!pickedUniverseSlug}
                      onClick={() =>
                        applyImportedItems(
                          pendingImport.map((item) => ({
                            ...item,
                            universeSlug: pickedUniverseSlug,
                          })),
                        )
                      }
                      className="whitespace-nowrap rounded-lg border border-(--ink-3) px-3 py-1.5 font-semibold hover:bg-(--bg-2) cursor-pointer disabled:opacity-50"
                    >
                      Применить выбранный slug
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {value.length === 0 ? (
          <p className="mt-2 text-xs text-(--ink-2)">
            Пока нет персонажей — добавьте вручную или вставьте JSON из ИИ.
          </p>
        ) : (
          <div className="mt-3 space-y-3">
            {value.map((char, idx) => {
              const otherNames = value
                .filter((_, i) => i !== idx)
                .map((c) => c.name.trim())
                .filter(Boolean);

              return (
                <CharacterCard
                  key={rowKeys[idx] ?? `fallback-${idx}`}
                  character={char}
                  index={idx}
                  total={value.length}
                  otherNames={otherNames}
                  seriesId={seriesId}
                  takenIds={value.flatMap((c, i) => i !== idx && c.characterId ? [c.characterId] : [])}
                  onUpdate={(patch) => handleUpdate(idx, patch)}
                  onMove={(dir) => handleMove(idx, dir)}
                  onRemove={() => handleRemove(idx)}
                />
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
