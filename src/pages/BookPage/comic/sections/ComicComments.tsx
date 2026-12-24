import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "@/hooks/useAuthContext";
import { Icon } from "@/components/Icon";
import {
  useBookComments,
  useCreateBookComment,
  useDeleteBookComment,
  useToggleCommentLike,
  useUpdateBookComment,
} from "@/hooks/useBook";
import { useBodyScrollLock } from "@/hooks/useBodyScrollLock";
import type { BookComment as BookCommentType } from "@/lib/bookApi";
import { formatRelativeTime } from "@/utils/timeFormat";
import { pluralize } from "@/lib/plural";
import {
  ComicButton,
  ComicPanel,
  ComicSticker,
} from "../ui/ComicPrimitives";

interface ComicCommentsProps {
  slug: string;
  bookTitle: string;
  initialItems: BookCommentType[];
  initialTotal: number;
}

export function ComicComments({
  slug,
  bookTitle,
  initialItems,
  initialTotal,
}: ComicCommentsProps) {
  const { user } = useAuth();
  const location = useLocation();
  const [draft, setDraft] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [replyToId, setReplyToId] = useState<number | null>(null);
  const [replyDraft, setReplyDraft] = useState("");
  const [replyFocusKey, setReplyFocusKey] = useState(0);
  const replyTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<BookCommentType | null>(null);
  const [commentsLimit, setCommentsLimit] = useState(4);

  useEffect(() => {
    if (replyToId) {
      const timer = requestAnimationFrame(() => {
        if (replyTextareaRef.current) {
          const el = replyTextareaRef.current;
          el.focus();
          const len = el.value.length;
          el.setSelectionRange(len, len);
        }
      });
      return () => cancelAnimationFrame(timer);
    }
  }, [replyToId, replyFocusKey]);

  const { data, isFetching } = useBookComments(slug, commentsLimit);
  const total = data?.total ?? initialTotal;

  const createComment = useCreateBookComment(slug);
  const updateComment = useUpdateBookComment(slug);
  const deleteComment = useDeleteBookComment(slug);
  const toggleLike = useToggleCommentLike(slug);

  const comments = data?.items ?? initialItems;
  const currentUserId = user?.userId ?? null;
  const isAdminOrModerator =
    user?.role === "admin" || user?.role === "moderator";

  const canEdit = (c: BookCommentType) =>
    !c.isDeleted && (c.user.id === currentUserId || isAdminOrModerator);
  const canDelete = (c: BookCommentType) =>
    !c.isDeleted && (c.user.id === currentUserId || isAdminOrModerator);
  const canLike = (c: BookCommentType) =>
    !c.isDeleted && c.user.id !== currentUserId;

  const submitCreate = (parentId?: number, customContent?: string) => {
    const content = (customContent ?? draft).trim();
    if (!content || createComment.isPending) return;
    createComment.mutate(
      { content, parentId },
      {
        onSuccess: () => {
          if (parentId) {
            setReplyToId(null);
            setReplyDraft("");
          } else {
            setDraft("");
          }
          setCommentsLimit((prev) => (prev > 4 ? prev + 1 : prev));
        },
      },
    );
  };

  const submitEdit = (c: BookCommentType) => {
    const content = editDraft.trim();
    if (!content || updateComment.isPending) return;
    updateComment.mutate(
      { commentId: c.id, content },
      { onSuccess: () => setEditingId(null) },
    );
  };

  const rootComments = comments.filter((c) => !c.parentId);
  const repliesByParentId = comments.reduce<Record<number, BookCommentType[]>>(
    (acc, c) => {
      if (c.parentId) {
        if (!acc[c.parentId]) acc[c.parentId] = [];
        acc[c.parentId].push(c);
      }
      return acc;
    },
    {},
  );

  const renderCommentCard = (c: BookCommentType, isReply = false) => {
    const initials = c.isDeleted
      ? "×"
      : (c.user.username || "?").slice(0, 2).toUpperCase();

    return (
      <article
        key={c.id}
        className={
          isReply
            ? "border-2 border-white/30 bg-black/35 p-3.5 sm:p-4"
            : "bpc-panel bpc-tilt-nth !p-4 sm:!p-5"
        }
      >
        <div className="flex items-start gap-3">
          {/* Квадратный комикс-аватар */}
          {c.isDeleted ? (
            <span className="w-8 h-8 shrink-0 grid place-items-center border-2 border-white/30 text-white/40 bpc-font-comic text-[10px]">
              ×
            </span>
          ) : (
            <Link
              to={`/users/${c.user.id}`}
              aria-label={`Профиль ${c.user.username}`}
              className="w-8 h-8 shrink-0 grid place-items-center border-2 border-(--bpc-yellow) text-(--bpc-yellow) bg-(--bpc-ink) overflow-hidden bpc-font-comic text-[10px] no-underline hover:border-white transition-colors"
            >
              {c.user.avatarUrl ? (
                <img
                  src={c.user.avatarUrl}
                  alt={c.user.username || "Аватар"}
                  className="w-full h-full object-cover"
                />
              ) : (
                initials
              )}
            </Link>
          )}

          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1 mb-2">
              {c.isDeleted ? (
                <span className="bpc-font-comic text-[11px] text-white/45">
                  Пользователь
                </span>
              ) : (
                <Link
                  to={`/users/${c.user.id}`}
                  className="bpc-font-comic text-[11px] sm:text-xs text-(--bpc-yellow) hover:text-white transition-colors no-underline truncate max-w-[200px] sm:max-w-none"
                >
                  {c.user.username}
                </Link>
              )}
              <time
                dateTime={c.createdAt}
                title={new Date(c.createdAt).toLocaleString("ru-RU")}
                className="text-[11px] text-(--bpc-faint) shrink-0"
              >
                {formatRelativeTime(c.createdAt)}
                {c.editedAt ? " · ред." : ""}
              </time>
            </div>

            {editingId === c.id ? (
              <div className="mb-3">
                <textarea
                  value={editDraft}
                  onChange={(e) => setEditDraft(e.target.value)}
                  maxLength={2000}
                  rows={3}
                  className="w-full min-w-0 bg-black/50 border-2 border-white p-3 text-sm text-white outline-none focus:border-(--bpc-yellow) resize-y"
                />
                <div className="flex flex-wrap gap-2 mt-2">
                  <ComicButton
                    variant="primary"
                    onClick={() => submitEdit(c)}
                    disabled={updateComment.isPending}
                    className="!py-1.5 !px-3.5 !text-[10.5px] disabled:opacity-50"
                  >
                    Сохранить
                  </ComicButton>
                  <ComicButton
                    variant="mini"
                    onClick={() => setEditingId(null)}
                  >
                    Отмена
                  </ComicButton>
                </div>
              </div>
            ) : (
              <p
                className={`${
                  c.isDeleted ? "text-white/45 italic" : "text-(--bpc-body)"
                } text-[13.5px] leading-relaxed mb-3 whitespace-pre-wrap break-words [overflow-wrap:anywhere]`}
              >
                {c.content}
              </p>
            )}

            {/* Действия под комментарием */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-2 border-t border-white/10 text-xs">
              {!c.isDeleted && canLike(c) && (
                <button
                  type="button"
                  onClick={() => toggleLike.mutate(c.id)}
                  className="inline-flex items-center gap-1.5 text-(--bpc-muted) hover:text-(--bpc-yellow) transition-colors"
                >
                  <Icon
                    name="favorite"
                    className="text-sm"
                    style={{
                      fontVariationSettings:
                        c.likesCount > 0 ? "'FILL' 1" : "'FILL' 0",
                    }}
                  />
                  {c.likesCount > 0 ? c.likesCount : "Нравится"}
                </button>
              )}

              {!c.isDeleted && !canLike(c) && (
                <span className="inline-flex items-center gap-1.5 text-(--bpc-faint)">
                  <Icon name="favorite" className="text-sm" />
                  {c.likesCount > 0 ? c.likesCount : "Нравится"}
                </span>
              )}

              {user && (
                <button
                  type="button"
                  onClick={() => {
                    const targetParentId = isReply ? (c.parentId ?? c.id) : c.id;
                    const newDraft = c.isDeleted ? "" : `@${c.user.username}, `;
                    if (
                      replyToId === targetParentId &&
                      replyDraft === newDraft
                    ) {
                      setReplyToId(null);
                      setReplyDraft("");
                    } else {
                      setReplyToId(targetParentId);
                      setReplyDraft(newDraft);
                      setReplyFocusKey((k) => k + 1);
                    }
                  }}
                  className="inline-flex items-center gap-1 text-(--bpc-muted) hover:text-(--bpc-yellow) transition-colors"
                >
                  <Icon name="reply" className="text-sm" />
                  Ответить
                </button>
              )}

              {canEdit(c) && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(c.id);
                    setEditDraft(c.content);
                  }}
                  className="inline-flex items-center gap-1 text-(--bpc-muted) hover:text-white transition-colors"
                >
                  <Icon name="edit" className="text-sm" />
                  Редактировать
                </button>
              )}

              {canDelete(c) && (
                <button
                  type="button"
                  onClick={() => setDeleteTarget(c)}
                  className="inline-flex items-center gap-1 text-(--bpc-muted) hover:text-[#ff7aa2] transition-colors"
                >
                  <Icon name="delete" className="text-sm" />
                  Удалить
                </button>
              )}
            </div>

            {/* Форма ответа */}
            {replyToId === c.id && (
              <div className="mt-3 pt-3 border-t border-dashed border-white/25 bg-black/30 p-3">
                <div className="flex items-center justify-between mb-2">
                  <span className="bpc-font-comic text-[10px] text-(--bpc-yellow)">
                    {replyDraft.startsWith("@")
                      ? `Ответ для ${replyDraft.split(",")[0]}`
                      : c.isDeleted
                        ? "Ответ в ветку"
                        : `Ответ для @${c.user.username}`}
                  </span>
                  <button
                    type="button"
                    onClick={() => setReplyToId(null)}
                    className="text-white/50 hover:text-white"
                    aria-label="Закрыть форму ответа"
                  >
                    <Icon name="close" className="text-sm" />
                  </button>
                </div>
                <textarea
                  ref={replyTextareaRef}
                  value={replyDraft}
                  onChange={(e) => setReplyDraft(e.target.value)}
                  placeholder="Напиши ответ..."
                  maxLength={2000}
                  rows={2}
                  className="w-full min-w-0 bg-black/50 border-2 border-white p-2.5 text-sm text-white placeholder-white/40 outline-none focus:border-(--bpc-yellow) resize-y"
                />
                <div className="flex justify-end gap-2 mt-2">
                  <ComicButton
                    variant="mini"
                    onClick={() => setReplyToId(null)}
                  >
                    Отмена
                  </ComicButton>
                  <button
                    type="button"
                    onClick={() => submitCreate(c.id, replyDraft)}
                    disabled={!replyDraft.trim() || createComment.isPending}
                    className="bpc-btn bpc-font-comic !py-1.5 !px-4 !text-[10.5px] bg-(--bpc-magenta) text-white hover:bg-[#f03670] shadow-[4px_4px_0_rgba(0,0,0,0.45)] disabled:opacity-45"
                  >
                    {createComment.isPending ? "Отправка..." : "Ответить ▸"}
                  </button>
                </div>
              </div>
            )}

            {/* Вложенные ответы */}
            {repliesByParentId[c.id]?.length > 0 && (
              <div className="mt-4 pl-3 sm:pl-4 border-l-[3px] border-(--bpc-magenta) space-y-3">
                {repliesByParentId[c.id].map((reply) =>
                  renderCommentCard(reply, true),
                )}
              </div>
            )}
          </div>
        </div>
      </article>
    );
  };

  const badgeLabel =
    total === 0
      ? "0 писем · будьте первым!"
      : `${total} ${pluralize(total, ["мысль", "мысли", "мыслей"])}`;

  return (
    <section
      id="discussion"
      aria-labelledby="book-discussion-heading"
      className="py-8 md:py-11 scroll-mt-20"
    >
      <div className="bpc-wrap">
        {/* Заголовок + жёлтый стикер-счётчик (как на макете) */}
        <div className="flex flex-wrap items-center gap-3 sm:gap-4 mb-6">
          <h2
            id="book-discussion-heading"
            className="bpc-font-comic bpc-shadow-h2 text-[22px] sm:text-[28px] md:text-[32px] text-white leading-tight"
          >
            Отзывы и обсуждение
          </h2>
          <ComicSticker color="yellow" rotate={-2}>
            {badgeLabel}
          </ComicSticker>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[1.45fr_1fr] gap-6 items-start">
          {/* Левая колонка: реальные комментарии или 2 редакционные карточки-подсказки */}
          <div className="flex flex-col gap-4 min-w-0">
            {rootComments.length === 0 ? (
              <>
                <ComicPanel tilt="a" accent="magenta" className="!p-5">
                  <div className="flex items-center gap-2.5 mb-2.5">
                    <span className="w-8 h-8 grid place-items-center border-2 border-(--bpc-yellow) text-(--bpc-yellow) bpc-font-comic text-[10px]">
                      BS
                    </span>
                    <strong className="bpc-font-comic text-xs text-(--bpc-yellow)">
                      BookStrata
                    </strong>
                    <span className="text-xs text-(--bpc-faint)">
                      идея для старта
                    </span>
                  </div>
                  <p className="text-[13.5px] text-(--bpc-body) leading-relaxed">
                    Какая сцена или мысль в «{bookTitle}» зацепила вас сильнее
                    всего — и кому бы вы точно посоветовали эту книгу?
                  </p>
                </ComicPanel>

                <ComicPanel tilt="b" accent="magenta" className="!p-5">
                  <div className="flex items-center gap-2.5 mb-2.5">
                    <span className="w-8 h-8 grid place-items-center border-2 border-(--bpc-magenta) text-(--bpc-magenta) bpc-font-comic text-xs">
                      ?
                    </span>
                    <strong className="bpc-font-comic text-xs text-(--bpc-yellow)">
                      А что если…
                    </strong>
                    <span className="text-xs text-(--bpc-faint)">
                      без спойлеров
                    </span>
                  </div>
                  <p className="text-[13.5px] text-(--bpc-body) leading-relaxed">
                    Оправдала ли книга ожидания по темпу и финалу? Поделитесь
                    впечатлением справа — ваш отзыв поможет другим читателям.
                  </p>
                </ComicPanel>

                <p className="text-xs italic text-(--bpc-faint) mt-1">
                  Пока нет обсуждений читателей — эти две панели просто
                  подсказывают, о чём можно поговорить.
                </p>
              </>
            ) : (
              <>
                {rootComments.map((c) => renderCommentCard(c, false))}

                {commentsLimit === 4 && total > 4 && (
                  <ComicButton
                    variant="mini"
                    onClick={() => setCommentsLimit(total)}
                    disabled={isFetching}
                    className="self-center mt-2 disabled:opacity-50"
                  >
                    {isFetching
                      ? "Загрузка..."
                      : `Показать ещё (${total - 4})`}
                  </ComicButton>
                )}
              </>
            )}
          </div>

          {/* Правая колонка: форма «Твоё мнение» в жёлто-теневой комикс-панели */}
          <div className="min-w-0 lg:sticky lg:top-24">
            <ComicPanel accent="yellow" hoverable={false} className="!p-5">
              <h3 className="bpc-font-comic text-xs sm:text-[13px] text-(--bpc-yellow) mb-3">
                Твоё мнение
              </h3>

              {user ? (
                <>
                  <textarea
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder="Поделитесь впечатлением о книге… без спойлеров!"
                    maxLength={2000}
                    rows={5}
                    className="w-full min-w-0 bg-black/50 border-2 border-white p-3 text-sm text-white placeholder-white/40 outline-none focus:border-(--bpc-yellow) transition-colors resize-y"
                  />
                  <div className="flex items-center justify-between gap-3 mt-3">
                    <span className="text-xs text-(--bpc-faint) tabular-nums">
                      {draft.length} / 2000
                    </span>
                    <button
                      type="button"
                      onClick={() => submitCreate()}
                      disabled={!draft.trim() || createComment.isPending}
                      className="bpc-btn bpc-font-comic !py-2.5 !px-5 !text-xs bg-(--bpc-magenta) text-white hover:bg-[#f03670] shadow-[5px_5px_0_rgba(0,0,0,0.45)] disabled:opacity-45"
                    >
                      {createComment.isPending ? "Отправка..." : "Отправить ▸"}
                    </button>
                  </div>
                </>
              ) : (
                <div className="space-y-3">
                  <p className="text-[13.5px] text-(--bpc-body) leading-relaxed">
                    Войдите в аккаунт, чтобы оставить впечатление о книге и
                    обсудить её с другими читателями.
                  </p>
                  <Link
                    to={`/auth?redirect=${encodeURIComponent(location.pathname)}`}
                    className="bpc-btn bpc-font-comic !py-2.5 !px-5 !text-xs bg-(--bpc-magenta) text-white hover:bg-[#f03670] shadow-[5px_5px_0_rgba(0,0,0,0.45)] no-underline inline-flex"
                  >
                    Войти и написать ▸
                  </Link>
                </div>
              )}
            </ComicPanel>
          </div>
        </div>
      </div>

      {/* Модалка подтверждения удаления */}
      {deleteTarget && (
        <ComicDeleteCommentModal
          comment={deleteTarget}
          isPending={deleteComment.isPending}
          onCancel={() => setDeleteTarget(null)}
          onConfirm={() => {
            deleteComment.mutate(deleteTarget.id);
            setDeleteTarget(null);
          }}
        />
      )}
    </section>
  );
}

function ComicDeleteCommentModal({
  comment,
  isPending,
  onCancel,
  onConfirm,
}: {
  comment: BookCommentType;
  isPending: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  useBodyScrollLock(true);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onCancel]);

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 backdrop-blur-xs p-4"
      onClick={onCancel}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Удаление комментария"
        className="bpc-panel bpc-panel--magenta w-full max-w-md !p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-3 mb-4">
          <Icon name="delete" className="text-2xl text-(--bpc-magenta) mt-0.5" />
          <div>
            <h3 className="bpc-font-comic text-base text-(--bpc-yellow) mb-1">
              Удалить комментарий?
            </h3>
            <p className="text-xs text-(--bpc-muted) leading-relaxed">
              Если на него уже ответили другие читатели, вместо текста появится
              «Комментарий удалён», чтобы ветка не сломалась.
            </p>
          </div>
        </div>

        <div className="border-2 border-dashed border-white/25 bg-black/35 p-3 mb-5">
          <p className="text-sm text-(--bpc-body) line-clamp-2 break-words [overflow-wrap:anywhere]">
            {comment.content}
          </p>
        </div>

        <div className="flex justify-end gap-3">
          <ComicButton variant="mini" onClick={onCancel} disabled={isPending}>
            Отмена
          </ComicButton>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isPending}
            className="bpc-btn bpc-font-comic !py-2 !px-4 !text-xs bg-(--bpc-magenta) text-white hover:bg-[#f03670] shadow-[4px_4px_0_rgba(0,0,0,0.45)] disabled:opacity-45"
          >
            {isPending ? "Удаляем..." : "Удалить"}
          </button>
        </div>
      </div>
    </div>
  );
}
