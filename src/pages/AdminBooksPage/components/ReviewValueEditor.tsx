import { useState } from "react";
import schema from "../../../../backend/src/shared/editorial/editorial.schema.json" with { type: "json" };
import { readable } from "../editorial/fieldLabels";
import type { ReviewRow } from "../editorial/review";
import { control, primary } from "./EditorialControls";

const { service, claim, edition, rating, axis, character, chainItem } = schema.definitions;
const enums: Record<string, (string | null)[]> = {
  "book.service.representation.status": service.properties.representation.allOf[1].properties!.status.enum,
  "book.service.restrictionsRU.status": service.properties.restrictionsRU.allOf[1].properties!.status.enum,
  status: claim.properties.status.enum,
  format: edition.properties.format.enum,
  method: rating.properties.method.enum,
  site: rating.properties.site.enum,
  level: axis.properties.level.enum,
  role: character.properties.role.enum,
  icon: chainItem.properties.icon.enum,
  quoteKind: chainItem.properties.quoteKind.enum,
};
const numeric = new Set(["firstYear", "firstVolumeYear", "year", "number", "pages", "score", "scale", "count", "value"]);
const nullableObjects = new Set(["series", "evidence", "quote"]);

interface Props {
  row: ReviewRow;
  prepared?: unknown;
  submit: (value: unknown) => void;
}

export function ReviewValueEditor({ row, prepared, submit }: Props) {
  const { live, path } = row;
  const field = path.split(".").at(-1)!;
  const initial = prepared ?? row.proposed ?? live;
  // Неверный тип предложенной замены не должен определять тип редактора.
  const boolean = typeof live === "boolean";
  const options = boolean ? ["true", "false"] : (enums[path] ?? enums[field])?.filter(value => value !== null);
  const number = numeric.has(field);
  const json = (live != null && typeof live === "object") || nullableObjects.has(field);
  const [text, setText] = useState(() => {
    if (json) return JSON.stringify(initial, null, 2);
    if (options) return options.includes(String(initial)) ? String(initial) : "";
    return typeof initial === (number ? "number" : "string") ? String(initial) : "";
  });
  const [syntaxError, setSyntaxError] = useState(false);

  function apply() {
    if (!json) return submit(boolean ? text === "true" : number ? Number(text) : text);
    let parsed: unknown;
    try { parsed = JSON.parse(text); }
    catch { setSyntaxError(true); return; }
    setSyntaxError(false);
    submit(parsed);
  }

  return <div className="space-y-2">
    <label className="block">{json ? "Новое значение JSON" : "Новое значение"}
      {options ? <select className={control} value={text} onChange={event => setText(event.target.value)}>
        {!text && <option value="" disabled>Выберите значение</option>}
        {options.map(value => <option key={value} value={value}>
          {boolean ? (value === "true" ? "Да" : "Нет") : readable[field]?.[value] ?? value}
        </option>)}
      </select> : number ? <input type="number" step="any" className={control} value={text} onChange={event => setText(event.target.value)} />
        : <textarea className={control} rows={json ? 5 : 3} value={text} onChange={event => { setText(event.target.value); setSyntaxError(false); }} />}
    </label>
    {syntaxError && <p role="alert">Проверьте синтаксис JSON.</p>}
    <button type="button" className={primary} disabled={((!!options || number) && !text) || (number && !Number.isFinite(Number(text)))}
      onClick={apply}>Проверить и применить</button>
  </div>;
}
