import { useEffect, useRef, useState } from "react";
import { Link, useBlocker } from "react-router-dom";
import { useIsMutating, useMutation } from "@tanstack/react-query";
import { createSeriesKey } from '../hooks/useEditorialMatching';
import { ArrowLeft, ArrowRight, Check, Save } from "lucide-react";
import { useAuth } from "@/hooks/useAuthContext";
import { uploadBookCover, type EditorialPayload, type PublicationConfirmation } from "@/lib/adminBooksApi";
import { PublicationComparison } from './MergeModal';
import { PublicationError, PublicationPanel } from './PublicationPanel';
import { NoticeList } from './PublicationHistory';
import { prepareReview, reviewPrompt } from '../editorial/reviewSnapshot';
import { publicationText } from '../editorial/publication';
import { useEditorialDraft } from "../hooks/useEditorialDraft";
import { useEditorialRecovery } from "../hooks/useEditorialRecovery";
import { checkFields } from "../editorial/fields";
import { reviewSaveError } from "../editorial/review";
import { dnaCount, editSection, firstUnfinished, isFinished, sections, statuses, suggestedStatus, titles, type Section, type Status } from "../editorial/progress";
import { EditorialProgress } from "./EditorialProgress";
import { EditorialFields } from "./EditorialFields";
import { EditorialImport } from "./EditorialImport";
import { EditorialReview } from "./EditorialReview";
import { EditorialComparison } from "./EditorialComparison";
import { control, primary, secondary } from "./EditorialControls";

interface Props { bookId: number; onClose: () => void }

export default function EditorialWorkspace({ bookId, onClose }: Props) {
  const { user } = useAuth();
  if (!user || user.role !== "admin") return <p role="alert">Редактор доступен только администратору.</p>;
  return <Workspace key={`${user.userId}:${bookId}`} adminId={user.userId} bookId={bookId} onClose={onClose} />;
}

function dateTime(value: string | number | null) {
  return value ? new Date(value).toLocaleString("ru-RU", { dateStyle: "short", timeStyle: "short" }) : "ещё не сохраняли";
}

function Workspace({ adminId, bookId, onClose }: Props & { adminId: number }) {
  const draft = useEditorialDraft(adminId, bookId);
  const { server, payload, changes, dirty, saving, edit } = draft;
  const recovery = useEditorialRecovery(adminId, bookId, changes);
  const { copy } = recovery;
  const [comparing, setComparing] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [selected, setSelected] = useState<Section>();
  const [fieldError, setFieldError] = useState<string>();
  const [recheck, setRecheck] = useState<{ revision: string; copied?: boolean }>();
  const exitDialog = useRef<HTMLDialogElement>(null);
  const upload = useMutation({
    mutationFn: uploadBookCover,
    networkMode: "always", retry: false, gcTime: 0,
    onSuccess: cover => {
      if (payload) edit(editSection(payload, "passport", { cover: { ...payload.cover, ...cover } }));
    },
  });
  const { publication } = draft;
  const result = publication.data;
  const creatingSeries = useIsMutating({ mutationKey: createSeriesKey }) > 0;
  const busy = saving || upload.isPending || draft.reloading || publication.isPending || creatingSeries;
  const blocker = useBlocker(dirty || upload.isPending || publication.isPending || creatingSeries);
  const conflict = draft.conflict || (!!changes && changes.expectedVersion !== server?.version);

  useEffect(() => {
    if (!dirty && !upload.isPending && !publication.isPending && !creatingSeries) return;
    function preventExit(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener("beforeunload", preventExit);
    return () => window.removeEventListener("beforeunload", preventExit);
  }, [dirty, upload.isPending, publication.isPending, creatingSeries]);

  useEffect(() => {
    if (blocker.state === "blocked") exitDialog.current?.showModal();
    else exitDialog.current?.close();
  }, [blocker.state]);

  async function save() {
    if (busy || conflict || !payload) return false;
    const error = checkFields(payload) ?? (server && reviewSaveError(payload, server.payload, bookId));
    if (error) {
      select(error.section);
      setFieldError(error.message);
      return false;
    }
    setFieldError(undefined);
    if (!await draft.save()) return false;
    await recovery.clear();
    return true;
  }

  async function publish(confirmation?: PublicationConfirmation, revised?: EditorialPayload) {
    if (busy || conflict || !payload) return;
    const error = checkFields(revised ?? payload);
    if (error) {
      select(error.section);
      setFieldError(error.message);
      return;
    }
    setFieldError(undefined);
    if (!revised) window.scrollTo(0, 0);
    if (await draft.publish(confirmation, revised)) await recovery.clear();
  }

  async function recheckChanges(paths: string[]) {
    if (busy || conflict || !payload) return;
    const request = prepareReview(bookId, payload, paths);
    if (!request.next) { setFieldError(publicationText(request.error, payload)); return; }
    setFieldError(undefined);
    const { revision } = request.snapshot;
    setRecheck({ revision });
    edit(request.next);
    select('review');
    try {
      await navigator.clipboard.writeText(reviewPrompt(request.snapshot));
      setRecheck({ revision, copied: true });
    } catch { setRecheck({ revision, copied: false }); }
  }

  async function leave(withSave: boolean) {
    if (blocker.state !== "blocked" || busy || leaving) return;
    setLeaving(true);
    if (withSave && dirty && !await save()) {
      setLeaving(false);
      blocker.reset();
      return;
    }
    if (!withSave) await recovery.clear();
    blocker.proceed();
  }

  async function openSaved() {
    await recovery.clear();
    draft.discard();
    setSelected(undefined);
    setComparing(false);
  }

  function select(section: Section) {
    if (creatingSeries) return;
    setSelected(section);
    window.scrollTo(0, 0);
  }

  const back = <button type="button" className={`${secondary} border-transparent px-2`} onClick={onClose}>
    <ArrowLeft size={17} aria-hidden />К каталогу
  </button>;
  const container = "min-h-dvh bg-[var(--bg-0)] text-[var(--ink-0)] [overflow-wrap:anywhere] [&_:focus-visible]:outline-2 [&_:focus-visible]:outline-offset-2 [&_:focus-visible]:outline-[var(--collection-primary)]";
  if (!server || !payload || !recovery.ready) {
    return <main className={`${container} space-y-5 p-6`}>{back}
      {draft.loadError ? <div role="alert" className="space-y-4">
        <p>Не удалось открыть черновик. {draft.loadError.message}</p>
        <button type="button" className={secondary} onClick={() => void draft.reload()}>Повторить</button>
      </div> : <p role="status">Открываем черновик…</p>}
    </main>;
  }
  if (result?.status === 'published') {
    return <main className={`${container} p-4 sm:p-8`}>{back}
      <section className="mx-auto mt-12 max-w-xl space-y-5">
        <h1 className="text-2xl font-semibold">Книга опубликована</h1>
        <Link className={primary} to={`/books/${result.slug}`}>Открыть страницу книги</Link>
        {!!result.warnings.length && <details><summary className="cursor-pointer py-2">Журнал публикации · {result.warnings.length}</summary>
          <NoticeList messages={result.warnings.map(line => publicationText(line, payload))} />
        </details>}
      </section>
    </main>;
  }
  if (copy) {
    return <main className={`${container} p-4 sm:p-8`}>{back}
      <section className="mx-auto mt-12 max-w-xl space-y-5">
        <h1 className="text-2xl font-semibold">Восстановить изменения в книге «{server.payload.book.title || `№${bookId}`}»?</h1>
        {recovery.copies.length > 1 && <label className="block">Локальная копия
          <select className={control} aria-label="Локальная копия" value={copy.copyId} onChange={e => recovery.select(e.target.value)}>
            {recovery.copies.map((item, index) => <option key={item.copyId} value={item.copyId}>
              {index + 1}. {dateTime(item.savedAt)} · {item.payload.book.title || "Без названия"}
            </option>)}
          </select>
        </label>}
        <p>На сервере: {dateTime(server.updatedAt)}<br />В этом браузере: {dateTime(copy.savedAt)}</p>
        {copy.expectedVersion !== server.version && <p role="alert" className="text-[var(--collection-primary)]">Серверная версия изменилась. После восстановления сравните версии перед сохранением.</p>}
        <p className="text-[var(--ink-1)]">Восстановление вернёт правки в форму. Если открыть сохранённую версию, локальная копия будет удалена.</p>
        <div className="flex flex-wrap gap-3">
          <button type="button" className={primary} onClick={() => { edit(copy.payload, copy.expectedVersion); recovery.dismiss(); }}>Восстановить изменения</button>
          <button type="button" className={secondary} onClick={openSaved}>Открыть сохранённую версию</button>
        </div>
      </section>
    </main>;
  }

  const active = selected ?? firstUnfinished(payload.progress);
  const lastReview = payload.reviews?.at(-1);
  const status = payload.progress[active];
  const next = sections[sections.indexOf(active) + 1];
  const savedAt = server.updatedAt && new Date(server.updatedAt).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
  let message = server.source === "draft" && savedAt ? `Черновик сохранён в ${savedAt}` : "Нет несохранённых изменений";
  if (dirty) message = "Есть несохранённые изменения";
  if (draft.saveError) message = "Не удалось сохранить черновик";
  if (saving) message = "Сохраняем черновик…";
  if (upload.isPending) message = "Загружаем обложку…";

  function update(data: EditorialPayload) {
    // Удерживаем текущий раздел, даже если его отметка изменилась.
    setFieldError(undefined);
    setSelected(active);
    edit(data);
  }
  function mark(value: Status) {
    if (payload) update({ ...payload, progress: { ...payload.progress, [active]: value } });
  }

  return (
    <main className={container}>
      <dialog ref={exitDialog} aria-labelledby="editorial-exit-title" onCancel={event => {
        event.preventDefault();
        if (!leaving) blocker.reset?.();
      }}
        className="m-auto w-[min(30rem,92vw)] rounded-2xl border border-[var(--ink-1)]/30 bg-[var(--bg-1)] p-6 text-[var(--ink-0)] backdrop:bg-black/65">
        <h2 id="editorial-exit-title" className="text-xl font-semibold">Сохранить изменения перед выходом?</h2>
        <p className="my-4 text-[var(--ink-1)]">При выходе без сохранения локальная копия тоже будет удалена.</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={secondary} disabled={leaving} onClick={() => blocker.reset?.()}>Остаться</button>
          <button type="button" className={primary} disabled={busy || conflict || leaving} onClick={() => void leave(true)}>Сохранить и выйти</button>
          <button type="button" className={secondary} disabled={busy || leaving} onClick={() => void leave(false)}>Выйти без сохранения</button>
        </div>
      </dialog>
      {comparing ? <EditorialComparison local={payload} remote={server.payload} cancel={() => setComparing(false)}
        useRemote={openSaved} keepLocal={() => { draft.keepLocal(); setComparing(false); }} /> : (
        <>
          <header className="sticky top-0 z-10 border-b border-[var(--ink-1)]/20 bg-[var(--bg-1)]">
            <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2 sm:px-6 lg:py-3">
              {back}
              <div className="min-w-0 flex-1 truncate text-base font-medium">{payload.book.title || `Книга №${bookId}`}</div>
              <div className="flex w-full flex-wrap items-center justify-between gap-2 sm:w-auto sm:gap-4">
                <span role="status" className="min-w-0 text-sm leading-tight text-[var(--ink-1)]">{message}</span>
                <button type="button" className={`${primary} max-sm:px-2`} disabled={!dirty || busy || conflict} onClick={() => void save()}>
                  <Save size={16} aria-hidden className="hidden sm:block" />Сохранить черновик
                </button>
                {result?.status !== 'review' && <button type="button" className={`${secondary} max-sm:px-2`} disabled={busy || conflict} onClick={() => void publish()}>
                  {publication.isPending ? (publication.variables.preview ? 'Проверяем…' : 'Публикуем…') : 'Опубликовать'}
                </button>}
              </div>
            </div>
          </header>
          <div className="mx-auto grid max-w-7xl gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-12 lg:py-9">
            <EditorialProgress data={payload} active={active} onSelect={select} />
            <form onSubmit={e => e.preventDefault()} className="min-w-0 max-w-4xl space-y-6 lg:border-l lg:border-[var(--ink-1)]/20 lg:pl-10">
              {fieldError && <p role="alert" className="text-[var(--collection-primary)]">{fieldError}</p>}
              {publication.error && !conflict && <PublicationError error={publication.error} data={payload} />}
              {result?.status === 'review' && <PublicationComparison key={result.token} review={result} busy={busy || conflict}
                confirm={value => void publish(value)} postpone={() => publication.reset()}>
                {main => <PublicationPanel data={payload} review={result} main={main} recheck={paths => void recheckChanges(paths)}
                  change={patch => void publish(undefined, patch.contextChain ? { ...payload, ...patch } : editSection(payload, 'passport', patch))} />}
              </PublicationComparison>}
              {recovery.unavailable && <p role="alert">Хранилище браузера недоступно. Сохраняйте черновик на сервере перед перерывом.</p>}
              {upload.error && <p role="alert">Не удалось загрузить обложку. {upload.error.message}</p>}
              {draft.saveError && !conflict && <p role="alert">{draft.saveError.message}. Введённые данные остались в форме.</p>}
              {conflict && <div role="alert" className="space-y-3 border-l-2 border-[var(--collection-primary)] pl-4">
                <p>Версия на сервере изменилась.{dirty && ' Ваши правки остались в форме.'}</p>
                {draft.loadError && <p>Не удалось загрузить данные для сравнения. {draft.loadError.message}</p>}
                <button type="button" className={secondary} disabled={busy} onClick={async () => {
                  const result = await draft.reload();
                  if (!result.isSuccess) return;
                  if (dirty) setComparing(true);
                  else draft.discard();
                }}>{dirty ? 'Сравнить версии' : 'Загрузить свежую версию'}</button>
              </div>}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="min-w-0 text-2xl font-semibold tracking-tight sm:text-3xl">{titles[active]}</h1>
                <select aria-label="Статус раздела" className={`${control} max-w-full sm:w-auto sm:text-sm`} value={status} disabled={busy} onChange={e => mark(e.target.value as Status)}>
                  {Object.entries(statuses).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
                </select>
              </div>
              <fieldset className="min-w-0 space-y-5" disabled={busy}>
                <EditorialImport active={active} bookId={bookId} data={payload} edit={update} savedVersion={server.version} />
                <EditorialFields key={active} data={payload} section={active} edit={update} upload={file => upload.mutate(file)} />
                {active === 'review' && recheck && lastReview?.snapshot.revision === recheck.revision && !lastReview.report && recheck.copied !== undefined &&
                  <p role={recheck.copied ? 'status' : 'alert'}>{recheck.copied ? 'Запрос перепроверки скопирован. Передайте его в новый диалог.'
                    : 'Нет доступа к буферу. Раскройте отправленный снимок и скопируйте запрос вручную.'}</p>}
                <EditorialReview key={recheck?.revision} active={active === "review"} data={payload} bookId={bookId} edit={update} savedVersion={server.version} />
              </fieldset>
              <div className="space-y-4 border-t border-[var(--ink-1)]/20 pt-5">
                {active === "dna" && dnaCount(payload) < 6 && <p className="text-sm text-[var(--ink-1)]">Заполнено осей: {dnaCount(payload)}/6. При публикации потребуется проверить неполный ДНК.</p>}
                {!isFinished(status) && active !== "review" && suggestedStatus(payload, active) === "attention" &&
                  <p className="text-sm text-[var(--ink-1)]">Перед завершением проверьте пропуски и замечания раздела.</p>}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  {active !== "review" && !isFinished(status) && <button type="button" className={secondary} disabled={busy} onClick={() => mark(suggestedStatus(payload, active) === "not_applicable" ? "not_applicable" : "processed")}>
                    <Check size={16} aria-hidden />Завершить обработку раздела
                  </button>}
                  {next && <button type="button" className={secondary} onClick={() => select(next)}>Далее <ArrowRight size={16} aria-hidden /></button>}
                </div>
              </div>
            </form>
          </div>
        </>
      )}
    </main>
  );
}
