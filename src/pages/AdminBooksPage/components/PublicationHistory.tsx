import type { EditorialPayload } from '@/lib/adminBooksApi';
import { sections, titles } from '../editorial/progress';
import { More } from './EditorialControls';

function SourceText({ text }: { text: string }) {
  return <>{text.split(/(https?:\/\/[^\s<>«»"']+)/gi).map((part, i) => {
    if (i % 2 === 0) return part;
    let href = part.replace(/[.,;:!?]+$/, '');
    if (href.endsWith(')') && !href.includes('(')) href = href.slice(0, -1);
    if (!URL.canParse(href)) return part;
    const url = new URL(href);
    if (url.username || url.password) return part;
    return <span key={i}><a className="underline underline-offset-2" href={href} target="_blank" rel="noopener noreferrer">{href}</a>{part.slice(href.length)}</span>;
  })}</>;
}

export function NoticeList({ messages }: { messages: string[] }) {
  return <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed">
    {messages.map((message, i) => <li key={i}><SourceText text={message} /></li>)}
  </ul>;
}

export function PublicationHistory({ data }: { data: EditorialPayload }) {
  // Оставляем оригиналы, в том числе совпадающие сообщения из разных запросов.
  const reports = (data.reviews ?? []).filter(entry => entry.report);
  const start = reports.map(entry => !entry.snapshot.focus.length).lastIndexOf(true);
  const final: string[] = [];
  const earlier: string[] = [];
  reports.forEach(({ report }, index) => {
    if (!report || typeof report !== 'object' || !('alerts' in report) || !Array.isArray(report.alerts)) return;
    const target = index < start ? earlier : final;
    for (const line of report.alerts) if (typeof line === 'string') target.push(line);
  });
  const history = sections.map((section, index) => ({
    title: `№${index + 1} · ${titles[section]}`,
    messages: [...data.alerts?.[section] ?? [], ...(section === 'review' ? earlier : [])],
    links: data.sources?.filter(s => (s.step ?? 'passport') === section && s.url && /^https?:\/\//i.test(s.url)) ?? [],
  })).filter(group => group.messages.length || group.links.length);
  return <div>
    {!!final.length && <More title={`Итоговые замечания проверки №7 · ${final.length}`}>
      <NoticeList messages={final} />
    </More>}
    {!!history.length && <More title={`История проверок и источники · ${history.reduce((sum, group) => sum + group.messages.length, 0)} замечаний`}>
      {history.map(({ title, messages, links }) => <section className="space-y-2" key={title}>
        <h4 className="font-medium">{title}</h4>
        {!!messages.length && <NoticeList messages={messages} />}
        {!!links.length && <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
          {links.map((s, i) => <a key={i} href={s.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">{s.title || s.url}</a>)}
        </div>}
      </section>)}
    </More>}
  </div>;
}
