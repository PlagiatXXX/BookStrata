import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";

interface NotesBlockProps {
  excerpt?: string | null;
  editorialNote?: string | null;
}

/** Визуальный лимит цитаты-excerpt: полный текст остаётся в meta description, здесь — только начало */
const EXCERPT_DISPLAY_LIMIT = 180;
/** Сколько предложений редакционной заметки видно до раскрытия */
const PREVIEW_SENTENCES = 2;

function truncateForDisplay(text: string, limit: number): string {
  if (text.length <= limit) return text;
  const cut = text.slice(0, limit);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > limit * 0.5 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

/**
 * Режет текст заметки на предложения. Точки в инициалах («Б.К. Борисон»)
 * и в числах не должны разрезать предложение — экранируем их заглушкой.
 */
function splitSentences(text: string): string[] {
  const masked = text
    .replace(/(?<![\p{L}\d])(\p{L})\./gu, "$1\u0001")
    .replace(/(\d)\.(\d)/g, "$1\u0001$2");
  const parts = masked.match(/[^.!?…]+[.!?…]+["»)]?\s*|[^.!?…]+$/gu) ?? [masked];
  return parts
    .map((p) => p.replaceAll("\u0001", ".").trim())
    .filter(Boolean);
}

/**
 * «Записка кураторов»: компактная карточка — цитата сверху, редакционная
 * заметка свёрнута после первых предложений с раскрытием по кнопке.
 * Полный текст остаётся в DOM (SEO/prerender его видит), меняется только подача.
 */
export function NotesBlock({ excerpt, editorialNote }: NotesBlockProps) {
  const [expanded, setExpanded] = useState(false);

  if (!excerpt && !editorialNote) return null;

  const sentences = editorialNote ? splitSentences(editorialNote) : [];
  const preview = sentences.slice(0, PREVIEW_SENTENCES).join(" ");
  const rest = sentences.slice(PREVIEW_SENTENCES).join(" ");
  const hasRest = rest.length > 0;

  return (
    <article className="collection-glass-card flex flex-col justify-between">
      <div>
        <div className="flex items-start justify-between gap-4 mb-4">
          <div className="flex items-center gap-2">
            {/* Явные классы на самом h2: глобальный h2 (text-3xl/4xl) перебивает размер родителя */}
            <h2 className="text-[0.6875rem] font-mono font-semibold uppercase tracking-[0.08em] text-[#f59e0b]">
              Заметки кураторской коллегии
            </h2>
          </div>
        </div>

        {excerpt && (
          <blockquote className="collection-blockquote">
            «{truncateForDisplay(excerpt.trim(), EXCERPT_DISPLAY_LIMIT)}»
          </blockquote>
        )}
        {preview && (
          <p className="text-sm leading-relaxed text-(--ink-2)">{preview}</p>
        )}
        {hasRest && (
          <>
            <div hidden={!expanded}>
              <p className="mt-3 text-sm leading-relaxed text-(--ink-2)">{rest}</p>
            </div>
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              aria-expanded={expanded}
              className="mt-3 inline-flex cursor-pointer items-center gap-1 text-sm font-semibold text-[#f59e0b] transition-colors hover:text-[#fbbf24] outline-none focus-visible:ring-2 focus-visible:ring-[#f59e0b] rounded-sm"
            >
              {expanded ? (
                <>
                  Свернуть <ChevronUp size={15} />
                </>
              ) : (
                <>
                  Читать полностью <ChevronDown size={15} />
                </>
              )}
            </button>
          </>
        )}
      </div>
    </article>
  );
}
