import { useState } from "react";
import { Icon } from "@/components/Icon";
import type { EditorialPayload } from "@/lib/adminBooksApi";
import { pluralize } from "@/lib/plural";
import { QUOTE_ICON, splitContextChain, splitHeroFact } from "../../BookPage/contextChain";
import { control, secondary } from "./EditorialControls";
import { factIcons as icons } from "../editorial/fieldLabels";

type Fact = NonNullable<EditorialPayload["contextChain"]>[number];

export function FactIconPicker({ item, index, onChange, draft }: {
  item: Fact;
  index: number;
  onChange?: (icon: string) => void;
  draft?: Fact[];
}) {
  const icon = item.icon ?? "";
  const known = Object.hasOwn(icons, icon);
  const length = Array.from(item.title?.trim() ?? "").length;
  return <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
    <label className="flex min-w-0 items-center gap-2">
      <Icon name={known ? icon : "fact_check"} aria-hidden="true" className="shrink-0 text-[22px] text-[var(--collection-primary)]" />
      <select aria-label={`Значок: ${item.title?.trim() || `факт ${index + 1}`}`} className={`${control} text-sm`}
        disabled={!onChange} value={icon} onChange={event => onChange?.(event.target.value)}>
        {!known && <option value={icon} disabled>Выберите значок</option>}
        {Object.entries(icons).map(([value, label]) => (
          <option key={value} value={value} disabled={value !== icon && (value === "movie" || value === "flag") && draft?.some(other => other.icon === value)}>
            {label}
          </option>
        ))}
      </select>
    </label>
    {(icon === "movie" || icon === "theater_comedy") && <span className="text-xs font-medium text-[var(--collection-primary)]"
      title="После проверки и публикации этот факт участвует в подборке адаптаций автора">Для страницы автора</span>}
    {length > 35 && <span className="text-sm text-[var(--ink-1)]">Заголовок: {length} {pluralize(length, ["знак", "знака", "знаков"])}. Лучше сократить до 35.</span>}
  </div>;
}

/** Черновой порядок на странице книги: ни источники, ни служебные замечания читателю не видны. */
export function FactPreview({ items, selected = false }: { items: Fact[]; selected?: boolean }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const { facts, quote } = splitContextChain(items.map(({ icon, title, text }) => ({
    icon: icon ?? "fact_check", title: title ?? "", text: text ?? "",
  })));
  const { heroFact, restFacts } = splitHeroFact(facts);
  if (!heroFact && !quote) return null;
  const current = restFacts[active] ?? restFacts[0];
  const label = selected ? "Предпросмотр выбранных фактов" : "Предпросмотр фактов";
  return <div className="min-w-0 space-y-3">
    <button type="button" className={`${secondary} whitespace-normal!`} aria-expanded={open} onClick={() => setOpen(!open)}>
      {label}
    </button>
    {open && <section aria-label={label} className="space-y-4 rounded-xl border border-[var(--ink-1)]/25 p-4 text-sm leading-relaxed [overflow-wrap:anywhere]">
      <p className="text-[var(--ink-1)]">Это черновик. На страницу попадут только факты, подтверждённые на шаге №7.</p>
      {heroFact && <div className="space-y-1 rounded-lg bg-[var(--bg-1)] p-3">
        <p className="text-xs text-[var(--ink-1)]">В начале страницы</p>
        <h3 className="text-base font-semibold">{heroFact.title}</h3>
        <p>{heroFact.text}</p>
      </div>}
      {current && <div className="space-y-3">
        <div className="flex items-start gap-2 overflow-x-auto py-1">
          {restFacts.map((fact, i) => <button key={i} type="button" aria-pressed={fact === current} onClick={() => setActive(i)}
            className="flex min-w-[72px] flex-1 cursor-pointer flex-col items-center gap-2 rounded-lg text-xs leading-4 font-semibold text-[var(--ink-1)] focus-visible:outline-offset-[-2px] aria-pressed:text-[var(--collection-primary)]">
            <Icon name={Object.hasOwn(icons, fact.icon) ? fact.icon : "fact_check"} aria-hidden="true" className="text-[22px]" />
            <span className="max-w-[110px] md:max-w-none">{fact.title}</span>
          </button>)}
        </div>
        <p aria-live="polite">{current.text}</p>
      </div>}
      {quote && <blockquote className="border-l-2 border-[var(--collection-primary)] pl-3">
        <Icon name={QUOTE_ICON} aria-hidden="true" className="text-[var(--collection-primary)]" />
        <p>{quote.text}</p><footer className="mt-1 text-[var(--ink-1)]">{quote.title}</footer>
      </blockquote>}
    </section>}
  </div>;
}
