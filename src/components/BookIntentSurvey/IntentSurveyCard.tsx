import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Download,
  Headphones,
  Info,
  MessageCircle,
  ShoppingBag,
  Sparkles,
  X,
} from "lucide-react";
import { Highlighter } from "@/components/ui/highlighter";
import { HanddrawnSmiley } from "@/components/ui/handdrawn-smiley";
import { Icon } from "@/components/Icon";
import { usePromptOrchestrator } from "@/prompts/PromptProvider";
import type { ShelfBookData } from "@/lib/shelfApi";
import { ReadingIntentAction } from "./ReadingIntentAction";

const INTENTS = [
  { id: "download", label: "Скачать книгу", Icon: Download },
  { id: "read_online", label: "Читать онлайн", Icon: BookOpen },
  { id: "listen", label: "Слушать аудиокнигу", Icon: Headphones },
  { id: "buy", label: "Найти, где купить", Icon: ShoppingBag },
  { id: "information", label: "Узнать о книге", Icon: Info },
  { id: "opinions", label: "Почитать мнения", Icon: MessageCircle },
  { id: "other", label: "Другое / просто посмотреть", Icon: Sparkles },
] as const;

type IntentId = (typeof INTENTS)[number]["id"];

const ANSWERS = {
  download: {
    text: "BookStrata не хранит файлы книг. Скачать книгу здесь нельзя.",
  },
  read_online: {
    text: "В BookStrata нет полного текста и онлайн-читалки.",
  },
  listen: {
    text: "Аудиокниги на BookStrata не воспроизводятся. Зато здесь можно получить информацию по книге с неожиданных сторон с помощью лонгрида. Пройти тест 'какой я читатель', получить читательский билет и сравнивать книги со своей совместимостью! Собрать бесплатный тир-лист без ограничения по числу книг: отметить, что хочется прочитать или послушать, сравнить истории и расставить их по настроению. Основная задача сайта - помочь читателю разобраться в книге и авторе, сохранять свои прочитанные книги и составлять красивые тир-листы.",
    action: "Создать свой тир-лист",
  },
  buy: {
    text: "BookStrata не магазин: здесь нельзя заказать или оплатить книгу. Зато можно разобраться, что это за история, кто её написал и как её оценивают читатели. А чтобы не потерять книгу среди будущих покупок, добавьте её в бесплатный тир-лист — подборок и книг в них можно создавать сколько угодно.",
    action: "Создать свой тир-лист",
  },
  information: {
    text: "Тогда вы по адресу. Здесь можно узнать о книге, её авторе, ключевых героях и цикле, разобраться в порядке чтения и посмотреть книжное ДНК. А если хотите не просто посмотреть, а собрать своё читательское мнение — добавьте книгу в тир-лист. Подборки бесплатные, а количество книг и списков не ограничено.",
    action: "Создать свой тир-лист",
  },
  opinions: {
    text: "У каждого читателя свой рейтинг. На BookStrata можно посмотреть тир-листы других читателей, увидеть, с какими книгами они сравнивают эту историю, а затем составить собственный список — даже если ваше мнение окажется совсем другим. Вы можете оставить свой прекрасный отзыв на книгу, предварительно зарегистрировавшись. Тир-лист можно создать бесплатно и добавлять в него сколько угодно книг.",
    action: "Создать свой тир-лист",
  },
  other: {
    text: "На BookStrata можно бесплатно создавать тир-листы без ограничения по количеству и собирать в них книги: ранжировать прочитанное, планировать будущее чтение или просто сравнивать любимые истории. А эта страница поможет узнать о книге чуть больше.",
    action: "Создать свой тир-лист",
  },
};

export function IntentSurveyCard({
  bookId,
  bookData,
  onCreateTierList,
}: {
  bookId: string;
  bookData: ShelfBookData;
  onCreateTierList: () => void;
}) {
  const { answerActive, dismissActive } = usePromptOrchestrator();
  const [selectedIntent, setSelectedIntent] = useState<IntentId | null>(null);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") dismissActive();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [dismissActive]);

  const handleAnswer = (intent: IntentId) => {
    setSelectedIntent(intent);
    answerActive({ intent });
  };

  const handleDismiss = () => dismissActive();
  const readingIntent = selectedIntent === "download" || selectedIntent === "read_online";
  const answerHeading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (readingIntent) answerHeading.current?.focus();
  }, [readingIntent]);

  return (
    <div
      className="fixed bottom-3 right-3 z-50 w-[calc(100vw-1.5rem)] max-w-[380px] sm:bottom-5 sm:right-5"
      data-book-intent-card
    >
      <section
        role="region"
        aria-labelledby="book-intent-title"
        aria-live="polite"
        data-book-intent-dialog
        className="relative max-h-[min(70dvh,520px)] overflow-y-auto border border-[#d6cdb9] bg-[#f5f0e5] text-[#192a32] shadow-[0_24px_80px_rgba(0,0,0,0.42)] rounded"
      >
        <div className="relative p-5 sm:p-7">
          <div className="pointer-events-none absolute left-0 top-0 h-1 w-full bg-[#c97d60]" />
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Закрыть опрос"
            className="absolute right-3 top-3 z-10 flex size-9 items-center justify-center border border-[#aeb8b6] text-[#53656a] transition-colors hover:bg-[#e8e1d3] hover:text-[#192a32] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#bf5537] active:translate-y-px sm:right-5 sm:top-5"
          >
            <X aria-hidden="true" size={18} />
          </button>

          <div className="mb-4 flex items-center gap-3 pr-11 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#647b7e]">
            <span>Записка на полях</span>
            <span className="h-px flex-1 -rotate-[0.25deg] bg-[#c97d60]/50" />
            <div data-history-smiley aria-hidden="true">
              <HanddrawnSmiley size={24} />
            </div>
          </div>

          {selectedIntent ? (
            <div aria-live="polite">
              <button
                type="button"
                onClick={() => setSelectedIntent(null)}
                className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-[#536b70] underline decoration-[#c97d60] underline-offset-4 hover:text-[#192a32] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#bf5537]"
              >
                <ArrowLeft aria-hidden="true" size={14} />К вариантам
              </button>
              <h2
                ref={answerHeading}
                tabIndex={-1}
                id="book-intent-title"
                className="mb-3 max-w-136 [overflow-wrap:anywhere] text-[1.6rem] font-bold leading-tight text-[#192a32] sm:text-[1.9rem]"
                style={{ fontFamily: '"Caveat", "Segoe Script", cursive' }}
              >
                {selectedIntent === "buy"
                  ? "Купить? Не, не слышали..."
                  : selectedIntent === "opinions"
                    ? "Сравним читательские мнения?"
                    : `Вы искали «${bookData.title}»`}
              </h2>
              <div className="mb-5 h-1 w-20 -rotate-1 rounded-full bg-[#c97d60]/90" />
              <p className="max-w-152 text-sm leading-6 text-[#3d5053] sm:text-[15px] sm:leading-7">
                {ANSWERS[selectedIntent].text}
              </p>
              <div
                className={readingIntent
                  ? "mt-4 grid gap-3"
                  : "mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2"}
              >
                {readingIntent && (
                  <ReadingIntentAction
                    intent={selectedIntent}
                    bookId={bookId}
                    bookData={bookData}
                  />
                )}
                <button
                  type="button"
                  onClick={handleDismiss}
                  className="inline-flex min-h-11 items-center justify-center gap-2 border border-[#c7c9bd] bg-[#fbf8f0] px-4 py-2.5 text-sm font-semibold text-[#263b40] transition-colors hover:border-[#cb7957] hover:bg-[#eee7d8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#bf5537] active:translate-y-px"
                >
                  К книге
                  <ArrowRight aria-hidden="true" size={16} />
                </button>
                {!readingIntent && (
                  <button
                    type="button"
                    onClick={onCreateTierList}
                    className="inline-flex min-h-11 items-center justify-center gap-2 border border-[#b74e32] bg-[#bd5639] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#a9472d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#192a32] active:translate-y-px"
                  >
                    {ANSWERS[selectedIntent].action}
                    <ArrowRight aria-hidden="true" size={16} />
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
              <h2
                id="book-intent-title"
                className="mb-3 max-w-136 text-[1.8rem] font-bold leading-tight text-[#192a32] sm:text-[2.1rem]"
                style={{ fontFamily: '"Caveat", "Segoe Script", cursive' }}
              >
                Привет!{" "}
                <Highlighter
                  action="underline"
                  color="#c97d60"
                  strokeWidth={2}
                  iterations={3}
                  padding={4}
                  animationDuration={800}
                >
                  Не будем гадать
                </Highlighter>{" "}
                <svg
                  data-history-palm
                  aria-hidden="true"
                  viewBox="0 0 34 34"
                  className="inline-block h-[1.05em] w-[1.05em] align-[-0.12em] text-[#c97d60]"
                  fill="none"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path
                    d="M11.8 18.2V8.4c0-1.7 1.1-2.7 2.3-2.7 1.3.1 2 1.1 2 2.7v8.1"
                    strokeWidth="1.7"
                  />
                  <path
                    d="M16.1 15.7V6.9c0-1.6 1-2.5 2.2-2.5 1.3 0 2.1 1.1 2.1 2.6v9.2"
                    strokeWidth="1.7"
                  />
                  <path
                    d="M20.4 16.4V8.7c0-1.4.8-2.3 2-2.3 1.2.1 1.9 1 1.9 2.4v10.1"
                    strokeWidth="1.7"
                  />
                  <path
                    d="M24.3 19.1v-5.4c0-1.3.7-2.1 1.8-2.1 1.1.1 1.8.9 1.8 2.2v7.6c0 5.4-3.6 8.8-8.7 8.8-4.8 0-7.3-2.3-9.7-6.2l-2.2-3.6c-.7-1.2-.4-2.4.6-3 1-.5 2-.1 2.7.9l2.4 3.2"
                    strokeWidth="1.7"
                  />
                  <path
                    d="M11.9 21.6c2.1 1.1 4.3 1.8 6.8 1.7"
                    strokeWidth="1.2"
                    opacity="0.7"
                  />
                </svg>
              </h2>
              <div className="mb-4 h-1 w-28 -rotate-1 rounded-full bg-[#c97d60]/90" />
              <p
                id="book-intent-description"
                className="mb-5 max-w-152 text-sm leading-6 text-[#3d5053] sm:text-[15px] sm:leading-7"
              >
                Что вы хотели найти? Выберите один ответ и возможно сэкономите
                свое время — я честно подскажу, найдете ли вы здесь то, что вам
                нужно. Вам полезно получать релевантные ответы, а мне полезно
                дать вам{" "}
                <span data-history-oval>
                  <Highlighter
                    action="circle"
                    color="#c97d60"
                    strokeWidth={2}
                    iterations={3}
                    padding={5}
                    animationDuration={700}
                    multiline={false}
                  >
                    <span className="inline-block whitespace-nowrap">ЭТО</span>
                  </Highlighter>
                </span>
                . С вашей помощью мы можем улучшить сервис. Не хочется
                отвечать? Проигнорируйте это, закройте на крестик и продолжайте.
                ps. А вообще мы тут книжные тир-листы составляем, пользуйтесь!
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {INTENTS.map(({ id, label, Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleAnswer(id)}
                    className="group flex min-h-11 items-center gap-3 border border-[#c7c9bd] bg-[#fbf8f0] px-3 py-2.5 text-left text-sm font-medium leading-5 text-[#263b40] transition-colors hover:border-[#cb7957] hover:bg-[#eee7d8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#bf5537] active:translate-y-px"
                  >
                    <Icon
                      aria-hidden="true"
                      size={17}
                      strokeWidth={1.8}
                      className="shrink-0 text-[#c97d60]"
                    />
                    <span className="min-w-0 flex-1">{label}</span>
                    <ArrowRight
                      aria-hidden="true"
                      size={14}
                      className="shrink-0 text-[#82918d] transition-transform group-hover:translate-x-0.5"
                    />
                  </button>
                ))}
                <a
                  href="/reading-dna?tab=test"
                  className="group flex min-h-11 items-center gap-3 border border-[#4f7f78]/60 bg-[#4f7f78]/10 px-3 py-2.5 text-left text-sm font-medium leading-5 text-[#365e59] transition-colors hover:border-[#2f6b64] hover:bg-[#4f7f78]/16 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4f7f78] active:translate-y-px"
                  aria-label="Пройти тест какой я читатель"
                >
                  <Icon name="dna" className="shrink-0 text-[20px] text-[#4f7f78]" />
                  <span className="min-w-0 flex-1">Тест: какой я читатель</span>
                  <ArrowRight
                    aria-hidden="true"
                    size={14}
                    className="shrink-0 text-[#4f7f78] transition-transform group-hover:translate-x-0.5"
                  />
                </a>
              </div>
              <p className="mt-4 border-t border-[#d6d3c7] pt-3 text-xs leading-5 text-[#6a7774]">
                Ответ необязателен. Используем его для общей статистики и
                улучшения сервиса.
              </p>
            </>
          )}
        </div>
        <div className="h-[env(safe-area-inset-bottom)]" aria-hidden="true" />
      </section>
    </div>
  );
}
