// src/pages/BookPage/BookSignUpCta.tsx
// Призыв к регистрации в конце страницы книги — виден только неавторизованным.
// Glass-панель с неоновым свечением, в стиле арт-деко (как BookComments).
import { Link } from "react-router-dom";
import { useAuth } from "@/hooks/useAuthContext";
import { Icon } from "@/components/Icon";

interface BookSignUpCtaProps {
  /** Куда вернуть после входа/регистрации */
  redirectTo: string;
}

export function BookSignUpCta({ redirectTo }: BookSignUpCtaProps) {
  const { user } = useAuth();

  // Авторизованным CTA не показываем
  if (user) return null;

  const redirect = encodeURIComponent(redirectTo);

  return (
    <section className="relative overflow-hidden py-6 md:py-10">
      <div className="relative z-10">
        <div className="relative overflow-hidden rounded-[24px] border border-(--bp-primary)/30 bg-(--bp-surface-container)/60 p-8 text-center backdrop-blur-xl md:p-10">
          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full border border-(--bp-primary)/30 bg-(--bp-primary)/10">
            <Icon name="person_add" className="text-3xl text-(--bp-primary)" />
          </div>

          <h2 className="bp-font-headline mb-3 text-[28px] font-semibold leading-[34px] text-(--bp-on-surface) md:text-[36px] md:leading-[42px]">
            Присоединяйтесь к BookStrata
          </h2>
          <p className="mx-auto mb-8 max-w-md bp-font-body text-[15px] leading-[22px] text-(--bp-on-surface-variant)">
            Оценивайте книги, составляйте тир-листы, делитесь впечатлениями
            с единомышленниками
          </p>

          <div className="flex flex-wrap items-center justify-center gap-4">
            <Link
              to={`/auth?mode=register&redirect=${redirect}`}
              className="inline-flex items-center gap-2 rounded-[12px] bg-(--bp-primary) px-7 py-3 bp-font-label text-[14px] font-bold leading-5 text-(--bp-on-primary) transition-opacity hover:opacity-90"
            >
              <Icon name="person_add" className="text-sm" />
              Создать аккаунт
            </Link>
            <Link
              to={`/auth?mode=login&redirect=${redirect}`}
              className="bp-font-label text-[14px] font-bold leading-5 text-(--bp-on-surface-variant) transition-colors hover:text-(--bp-on-surface)"
            >
              Войти
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
