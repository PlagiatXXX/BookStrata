// Частые вопросы жанра — нативные <details> (без JS, ответы в DOM и в HTML
// пререндера). JSON-LD FAQPage собирается в TopicPage из тех же текстов.
import { ChevronDown } from "lucide-react";

interface TopicFaqProps {
  items?: { q: string; a: string }[];
}

export function TopicFaq({ items }: TopicFaqProps) {
  if (!items || items.length === 0) return null;

  return (
    <section className="mb-12 max-w-3xl">
      <h2 className="text-xl font-bold text-(--ink-0) mb-4">Частые вопросы</h2>
      <div className="divide-y divide-(--line-soft) border-y border-(--line-soft)">
        {items.map((item) => (
          <details key={item.q} className="group py-4">
            <summary className="flex justify-between items-center gap-4 cursor-pointer list-none font-semibold text-(--ink-0) [&::-webkit-details-marker]:hidden">
              {item.q}
              <ChevronDown
                size={18}
                aria-hidden
                className="shrink-0 transition-transform group-open:rotate-180"
              />
            </summary>
            <p className="mt-3 text-(--ink-1) leading-relaxed">{item.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
