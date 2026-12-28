import { More } from "./EditorialControls";
import { decision } from "../editorial/notes";

const names = { passport: "паспорта", guide: "гида", chain: "фактов", insights: "смысловых блоков", characters: "персонажей", review: "отчёта" };

export function EditorialNotes({ messages, section }: { messages: string[]; section?: keyof typeof names }) {
  if (!messages.length) return null;
  const decisions = [...new Set(messages.map(decision).filter(Boolean))];
  const title = section === "review" ? "Общие замечания и результаты проверки" : section && `Подробности проверки ${names[section]}`;
  return <>
    {decisions.map(line => <p key={line} role="note" className="text-sm text-[var(--collection-primary)] [overflow-wrap:anywhere]">{line}</p>)}
    {title && <More title={`${title} · ${messages.length}`}>
      {messages.map((message, i) => <p key={i} className="text-sm [overflow-wrap:anywhere]">{message}</p>)}
    </More>}
  </>;
}
