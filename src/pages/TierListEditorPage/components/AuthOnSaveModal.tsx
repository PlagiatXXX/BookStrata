import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { X, Mail, User, Lock, Loader } from "lucide-react";
import { apiLogin, apiRegister, setAuthToken } from "@/lib/authApi";
import { StorageService } from "@/lib/storage";
import { useAuth } from "@/hooks/useAuthContext";
import { sileo } from "sileo";
import { createLogger } from "@/lib/logger";
import type { BookAuthAction } from '@/components/BookSearchModal/BookSearchModal';

const logger = createLogger("AuthOnSaveModal", { color: "purple" });

const prompts = {
  upload: {
    heading: 'Загрузите свою обложку',
    description: 'Войдите или зарегистрируйтесь, чтобы добавить изображения с устройства. Ваш тир-лист останется на месте.',
  },
  livelib: {
    heading: 'Перенесите свою библиотеку',
    description: 'После входа мы загрузим список прочитанного из LiveLib. Вы сможете выбрать книги для тир-листа.',
  },
  search: {
    heading: 'Найдите больше книг',
    description: 'После входа мы повторим ваш запрос в Google Books. Вводить его заново не придётся.',
  },
  save: {
    heading: 'Сохраните свой тир-лист',
    description: 'Дайте тир-листу название. После входа мы сохраним его в вашем профиле.',
  },
  share: {
    heading: 'Поделитесь своим рейтингом',
    description: 'Дайте тир-листу название для красивой ссылки. После входа мы сохраним рейтинг и покажем, как им поделиться.',
  },
};

interface AuthOnSaveModalProps {
  intent?: BookAuthAction['intent'] | 'save' | 'share';
  isOpen: boolean;
  onClose: () => void;
  /** Вызывается после успешной регистрации или входа */
  onSuccess: (mode: AuthMode) => void;
  /** Предзаполненное название тир-листа */
  initialTitle: string;
  /** Обновить название перед сохранением */
  onTitleChange: (title: string) => void;
}

type AuthMode = "register" | "login";

export function AuthOnSaveModal({
  intent = 'save',
  isOpen,
  onClose,
  onSuccess,
  initialTitle,
  onTitleChange,
}: AuthOnSaveModalProps) {
  const { loginWithData } = useAuth();
  const savesList = intent === 'save' || intent === 'share';
  const prompt = prompts[intent];
  const [step, setStep] = useState<"title" | "auth">("title");
  const [authMode, setAuthMode] = useState<AuthMode>("register");
  const [title, setTitle] = useState(initialTitle);
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setTitle(initialTitle);
    }
  }, [isOpen, initialTitle]);

  const handleContinue = () => {
    if (!title.trim()) {
      sileo.error({ title: "Введите название тир-листа" });
      return;
    }
    onTitleChange(title.trim());
    setStep("auth");
  };

  const handleModeChange = (mode: AuthMode) => {
    setAuthMode(mode);
    setError(null);
  };

  const handleSubmitAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (authMode === "login") {
      if (!username.trim() || !password.trim()) {
        setError("Введите логин (или email) и пароль");
        return;
      }

      setIsSubmitting(true);
      try {
        const result = await apiLogin({
          username: username.trim(),
          password,
        });
        setAuthToken(result.accessToken);
        StorageService.setString("username", result.username);
        loginWithData({
          userId: result.userId,
          username: result.username,
          role: result.role,
        });

        logger.info("Вход в модалке успешен", {
          userId: result.userId,
          username: result.username,
        });
        sileo.success({
          title: "Вход выполнен!",
          description: savesList ? "Сохраняем ваш тир-лист..." : undefined,
        });
        onSuccess('login');
      } catch (err) {
        logger.error(err instanceof Error ? err : new Error(String(err)), {
          action: "login",
        });
        setError(err instanceof Error ? err.message : "Ошибка входа");
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (!username.trim() || !email.trim() || !password.trim()) {
      setError("Заполните все поля");
      return;
    }
    if (password.length < 6) {
      setError("Пароль должен быть не менее 6 символов");
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await apiRegister({
        username: username.trim(),
        email: email.trim(),
        password,
        acceptedTerms: true,
      });

      // Устанавливаем токен в память и контекст сразу —
      // ProtectedRoute и редактор увидят isAuthenticated=true без гонки с apiGetMe.
      setAuthToken(result.accessToken);
      StorageService.setString("username", result.username);
      loginWithData({ userId: result.userId, username: result.username });

      logger.info("Регистрация в модалке успешна", {
        userId: result.userId,
        username: result.username,
      });
      sileo.success({
        title: "Аккаунт создан!",
        description: savesList ? "Сохраняем ваш тир-лист..." : undefined,
      });
      onSuccess('register');
    } catch (err) {
      logger.error(err instanceof Error ? err : new Error(String(err)), {
        action: "register",
      });
      setError(err instanceof Error ? err.message : "Ошибка регистрации");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClose = () => {
    if (!isSubmitting) {
      setStep("title");
      setAuthMode("register");
      setError(null);
      onClose();
    }
  };

  if (!isOpen) return null;

  const registerLabel = savesList ? 'Создать аккаунт и сохранить' : 'Зарегистрироваться';
  const loginLabel = savesList ? 'Войти и сохранить' : 'Войти';

  return (
    <div className="fixed inset-0 z-70 flex items-center justify-center">
      <div
        className="absolute inset-0 bg-black/75"
        onClick={handleClose}
        aria-hidden="true"
      />
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.2 }}
        className="relative mx-4 max-h-[95dvh] overflow-y-auto w-full max-w-md nb-heavy-border bg-(--theme-surface-3) text-(--theme-text) shadow-(--theme-shadow-lg)"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b-(--theme-border-width) border-(--theme-border) bg-(--theme-surface-2) p-5">
          <h2 className="text-lg font-black tracking-[-0.02em]">
            {prompt.heading}
          </h2>
          <button
            type="button"
            onClick={handleClose}
            disabled={isSubmitting}
            className="flex size-8 cursor-pointer items-center justify-center nb-heavy-border bg-(--theme-surface-4) text-(--theme-text-muted) transition-colors hover:border-(--theme-accent-primary) hover:text-(--theme-text) focus-visible:ring-2 focus-visible:ring-(--theme-focus) focus:outline-none disabled:opacity-50"
            aria-label="Закрыть"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6">
          {savesList && step === "title" ? (
            <div className="space-y-4">
              <p className="text-sm text-(--theme-text-muted)">
                {prompt.description}
              </p>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Например: Мои лучшие книги 2026"
                maxLength={100}
                autoFocus
                className="nb-input w-full px-4 py-3 text-sm placeholder:text-(--theme-text-muted) focus-within:ring-2 focus-within:ring-(--theme-focus)"
              />
              <button
                type="button"
                onClick={handleContinue}
                className="nb-btn-primary w-full px-5 py-3 text-sm focus-visible:ring-2 focus-visible:ring-(--theme-focus) focus:outline-none"
              >
                Продолжить
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmitAuth} className="space-y-4">
              {/* Переключатель: новый или существующий аккаунт */}
              <div
                className="grid grid-cols-2 gap-2"
                role="tablist"
                aria-label="Способ авторизации"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={authMode === "register"}
                  onClick={() => handleModeChange("register")}
                  disabled={isSubmitting}
                  className={`cursor-pointer nb-heavy-border px-3 py-2 text-xs font-bold transition-colors focus-visible:ring-2 focus-visible:ring-(--theme-focus) focus:outline-none ${
                    authMode === "register"
                      ? "bg-(--theme-accent-primary) text-(--theme-on-accent)"
                      : "bg-(--theme-surface-4) text-(--theme-text-muted) hover:text-(--theme-text)"
                  }`}
                >
                  Создать аккаунт
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={authMode === "login"}
                  onClick={() => handleModeChange("login")}
                  disabled={isSubmitting}
                  className={`cursor-pointer nb-heavy-border px-3 py-2 text-xs font-bold transition-colors focus-visible:ring-2 focus-visible:ring-(--theme-focus) focus:outline-none ${
                    authMode === "login"
                      ? "bg-(--theme-accent-primary) text-(--theme-on-accent)"
                      : "bg-(--theme-surface-4) text-(--theme-text-muted) hover:text-(--theme-text)"
                  }`}
                >
                  Уже есть аккаунт
                </button>
              </div>

              <p className="text-sm text-(--theme-text-muted)">
                {!savesList ? prompt.description : authMode === "register"
                  ? `Создайте аккаунт, чтобы сохранить тир-лист «${title}» и получить ссылку.`
                  : `Войдите в свой профиль — тир-лист «${title}» сразу сохранится в вашу коллекцию.`}
              </p>

              {error && (
                <div className="border-2 border-(--theme-danger)/50 bg-(--theme-danger)/10 px-4 py-2 text-sm text-(--theme-danger)">
                  {error}
                </div>
              )}

              <div className="space-y-1">
                <label
                  htmlFor="auth-username"
                  className="text-xs font-bold uppercase tracking-widest text-(--theme-accent-primary)"
                >
                  {authMode === "login" ? "Логин или email" : "Имя пользователя"}
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-(--theme-text-muted)" />
                  <input
                    id="auth-username"
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder={
                      authMode === "login" ? "username или email" : "username"
                    }
                    autoComplete="username"
                    autoFocus
                    className="nb-input w-full py-3 pl-10! pr-4 text-sm placeholder:text-(--theme-text-muted) focus-within:ring-2 focus-within:ring-(--theme-focus)"
                  />
                </div>
              </div>

              {authMode === "register" && (
                <div className="space-y-1">
                  <label
                    htmlFor="auth-email"
                    className="text-xs font-bold uppercase tracking-widest text-(--theme-accent-primary)"
                  >
                    Email
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-(--theme-text-muted)" />
                    <input
                      id="auth-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      autoComplete="email"
                      className="nb-input w-full py-3 pl-10! pr-4 text-sm placeholder:text-(--theme-text-muted) focus-within:ring-2 focus-within:ring-(--theme-focus)"
                    />
                  </div>
                </div>
              )}

              <div className="space-y-1">
                <label
                  htmlFor="auth-password"
                  className="text-xs font-bold uppercase tracking-widest text-(--theme-accent-primary)"
                >
                  Пароль
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-(--theme-text-muted)" />
                  <input
                    id="auth-password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={
                      authMode === "register"
                        ? "Не менее 6 символов"
                        : "Ваш пароль"
                    }
                    autoComplete={
                      authMode === "register"
                        ? "new-password"
                        : "current-password"
                    }
                    className="nb-input w-full py-3 pl-10! pr-4 text-sm placeholder:text-(--theme-text-muted) focus-within:ring-2 focus-within:ring-(--theme-focus)"
                  />
                </div>
                {authMode === "login" && (
                  <div className="flex justify-end pt-1">
                    <a
                      href="/forgot-password"
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs text-(--theme-text-muted) underline hover:text-(--theme-accent-primary)"
                    >
                      Забыли пароль?
                    </a>
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="nb-btn-primary flex w-full cursor-pointer items-center justify-center gap-2 px-5 py-3 text-sm disabled:cursor-not-allowed disabled:bg-(--theme-text-muted)/50 disabled:text-(--theme-on-accent) disabled:opacity-100 focus-visible:ring-2 focus-visible:ring-(--theme-focus) focus:outline-none"
              >
                {isSubmitting ? (
                  <>
                    <Loader className="h-4 w-4 animate-spin" />
                    <span>{authMode === 'register' ? 'Регистрация...' : 'Вход...'}</span>
                  </>
                ) : authMode === "register" ? (
                  registerLabel
                ) : (
                  loginLabel
                )}
              </button>

              {authMode === "register" && (
                <p className="text-xs text-center text-(--theme-text-muted) leading-relaxed">
                  Нажимая «{registerLabel}», вы принимаете{" "}
                  <a
                    href="/terms"
                    target="_blank"
                    className="text-(--theme-accent-primary) underline"
                    rel="noreferrer"
                  >
                    условия использования
                  </a>{" "}
                  и{" "}
                  <a
                    href="/privacy"
                    target="_blank"
                    className="text-(--theme-accent-primary) underline"
                    rel="noreferrer"
                  >
                    политику конфиденциальности
                  </a>
                </p>
              )}

              {savesList && <button
                type="button"
                onClick={() => {
                  setStep("title");
                  setError(null);
                }}
                disabled={isSubmitting}
                className="w-full cursor-pointer text-center text-xs text-(--theme-text-muted) underline transition-colors hover:text-(--theme-text) disabled:opacity-50"
              >
                ← Назад к названию
              </button>}
            </form>
          )}
        </div>
      </motion.div>
    </div>
  );
}
