import { Link, useSearchParams, useNavigate } from "react-router-dom";
import { useReducer, useState } from "react";
import { EyeIcon, EyeOffIcon } from "lucide-react";
import { apiLogin, apiRegister, setAuthToken } from "@/lib/authApi";
import { StorageService } from "@/lib/storage";
import { pushDataLayerEvent } from "@/lib/gtm";
import { YM_GOALS } from "@/lib/ym-goals";
import { reachYmGoal } from "@/lib/ym";
import { useAuth } from "@/hooks/useAuthContext";
import { Button } from "@/ui/Button";
import { Card } from "@/ui/Card";

type FormMode = "login" | "register";

interface AuthState {
  formData: {
    username: string;
    email: string;
    password: string;
  };
  loading: boolean;
  error: string | null;
  showPassword: boolean;
}

type AuthAction =
  | { type: "SET_FIELD"; field: keyof AuthState["formData"]; value: string }
  | { type: "SET_LOADING"; loading: boolean }
  | { type: "SET_ERROR"; error: string | null }
  | { type: "TOGGLE_PASSWORD" }
  | { type: "RESET" }
  | { type: "SUBMIT_START" }
  | { type: "SUBMIT_SUCCESS" }
  | { type: "SUBMIT_FAILURE"; error: string };

const initialAuthState: AuthState = {
  formData: { username: "", email: "", password: "" },
  loading: false,
  error: null,
  showPassword: false,
};

function authReducer(state: AuthState, action: AuthAction): AuthState {
  switch (action.type) {
    case "SET_FIELD":
      return { ...state, formData: { ...state.formData, [action.field]: action.value }, error: null }
    case "SET_LOADING":
      return { ...state, loading: action.loading }
    case "SET_ERROR":
      return { ...state, error: action.error }
    case "TOGGLE_PASSWORD":
      return { ...state, showPassword: !state.showPassword }
    case "RESET":
      return { ...initialAuthState }
    case "SUBMIT_START":
      return { ...state, loading: true, error: null }
    case "SUBMIT_SUCCESS":
      return { ...state, loading: false }
    case "SUBMIT_FAILURE":
      return { ...state, loading: false, error: action.error }
    default:
      return state
  }
}

/** Валидация одного поля формы */
function validateField(name: string, value: string, mode: FormMode): string | null {
  switch (name) {
    case "username": {
      if (!value.trim()) return "Логин обязателен";
      if (value.trim().length < 2) return "Минимум 2 символа";
      if (value.trim().length > 30) return "Максимум 30 символов";
      return null;
    }
    case "email": {
      if (mode !== "register") return null;
      if (!value.trim()) return "Email обязателен";
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())) return "Некорректный email";
      return null;
    }
    case "password": {
      if (!value) return "Пароль обязателен";
      if (mode === "register" && value.length < 6) return "Минимум 6 символов";
      return null;
    }
    default:
      return null;
  }
}

export function AuthForm() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { loginWithData } = useAuth();
  const [mode, setMode] = useState<FormMode>(() => {
    return searchParams.get("mode") === "register" ? "register" : "login"
  });
  const redirectTo = searchParams.get("redirect") || "/dashboard";
  const [state, dispatch] = useReducer(authReducer, initialAuthState);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string | null>>({});

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target
    dispatch({ type: "SET_FIELD", field: name as keyof AuthState["formData"], value })
    // Валидируем поле сразу при изменении
    const error = validateField(name, value, mode);
    setFieldErrors((prev) => ({ ...prev, [name]: error }));
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    // Валидируем все поля
    const errors: Record<string, string | null> = {};
    const fields = mode === "register"
      ? ["username", "email", "password"]
      : ["username", "password"];
    let hasErrors = false;
    for (const field of fields) {
      const error = validateField(field, state.formData[field as keyof typeof state.formData], mode);
      errors[field] = error;
      if (error) hasErrors = true;
    }
    setFieldErrors(errors);
    if (hasErrors) {
      const firstErrorField = fields.find((f) => errors[f]);
      if (firstErrorField) {
        document.getElementById(firstErrorField)?.focus();
      }
      return;
    }

    dispatch({ type: "SUBMIT_START" })

    const trimmedUsername = state.formData.username.trim()
    const trimmedEmail = state.formData.email.trim().toLowerCase()

    try {
      if (mode === "login") {
        const result = await apiLogin({
          username: trimmedUsername,
          password: state.formData.password,
        })
        setAuthToken(result.accessToken)
        StorageService.setString("username", result.username)
        // Мгновенно ставим пользователя — ProtectedRoute увидит isAuthenticated=true
        // до первого кадра и не отправит обратно на /auth (гонка с apiGetMe).
        loginWithData({ userId: result.userId, username: result.username, role: result.role })
        reachYmGoal(YM_GOALS.LOGIN)
        navigate(redirectTo)
        dispatch({ type: "SUBMIT_SUCCESS" })
      } else {
        const result = await apiRegister({
          username: trimmedUsername,
          email: trimmedEmail,
          password: state.formData.password,
          acceptedTerms: true,
        })
        setAuthToken(result.accessToken)
        StorageService.setString("username", result.username)
        // Мгновенно ставим пользователя — ProtectedRoute увидит isAuthenticated=true
        // до первого кадра и не отправит обратно на /auth (гонка с apiGetMe).
        loginWithData({ userId: result.userId, username: result.username })
        reachYmGoal(YM_GOALS.REGISTER)
        pushDataLayerEvent("sign_up", { method: "email" })
        navigate(redirectTo)
        dispatch({ type: "SUBMIT_SUCCESS" })
      }
    } catch (err) {
      dispatch({ type: "SUBMIT_FAILURE", error: err instanceof Error ? err.message : "Ошибка" })
    }
  }

  return (
      <div className="relative min-h-dvh overflow-hidden">
        <div className="absolute inset-0">
          <video
            autoPlay
            muted
            playsInline
            poster="/library.webp"
            preload="metadata"
            className="hidden md:block absolute inset-0 w-full h-full object-cover"
          >
            <source src="/library4k-hq-full.mp4" type="video/mp4" />
          </video>
          <img src="/library.webp" alt="" fetchPriority="high" className="md:hidden absolute inset-0 w-full h-full object-cover" />
        </div>
        <div className="absolute inset-0 bg-black/20" />
        <div className="relative z-10 flex min-h-dvh items-center justify-center p-4">
          <Card className="w-full max-w-sm md:max-w-md bg-white/25 backdrop-blur-xs shadow-[0_20px_60px_rgba(0,0,0,0.25)] border border-white/30">
            <div className="p-6 md:p-8">
            <div className="mb-6 md:mb-8 text-center">
              <h1 className="text-lg md:text-xl font-medium tracking-widest text-slate-800 uppercase">
                Добро пожаловать
              </h1>
              <p className="mt-3 text-xs tracking-wide text-slate-600">
                {mode === "register"
                  ? "Сохраняйте тир-листы, собирайте Полку и открывайте Книжный ДНК"
                  : "С возвращением — ваши тир-листы и Полка ждут вас"}
              </p>
            </div>

            <div className="relative flex justify-center gap-0 mb-6 md:mb-10 text-md tracking-widest font-semibold">
              {(["login", "register"] as FormMode[]).map((m) => {
                const active = mode === m
                return (
                  <button
                    key={m}
                    data-analytics={`auth.tab_${m}`}
                    onClick={() => {
                      setMode(m);
                      dispatch({ type: "SET_ERROR", error: null });
                      setFieldErrors({});
                    }}
                    className={`relative w-32 py-3 text-center transition-colors duration-200 cursor-pointer ${active ? "text-slate-900" : "text-slate-500 hover:text-slate-700"}`}
                  >
                    {m === "login" ? "Вход" : "Регистрация"}
                  </button>
                )
              })}
              <span
                className="absolute bottom-0 h-0.5 w-12 bg-orange-500 rounded-full transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]"
                style={{ transform: mode === "login" ? "translateX(-65px)" : "translateX(60px)" }}
              />
            </div>

            <form key={mode} onSubmit={handleSubmit} autoComplete="on" className="space-y-4 md:space-y-5">
              <div className="relative group">
                <label htmlFor="username" className="text-xs uppercase tracking-widest text-slate-500 font-medium mb-1 block">
                  {mode === "login" ? "Логин или email" : "Логин"} <span className="text-red-500">*</span>
                </label>
                <input
                  id="username" type="text" name="username"
                  value={state.formData.username} onChange={handleChange} required
                  autoComplete="username"
                  className={`peer w-full bg-transparent border-b py-2 text-slate-900 placeholder:transition-opacity placeholder:duration-200 focus:placeholder:opacity-0 tracking-wide focus:outline-none focus:text-slate-950 transition-colors duration-200 ${
                    fieldErrors.username ? "border-red-500" : "border-slate-500/60"
                  }`}
                />
                <span className="pointer-events-none absolute left-0 -bottom-px h-0.5 w-full origin-left scale-x-0 bg-orange-500 transition-transform duration-300 ease-out peer-focus:scale-x-100" />
                {fieldErrors.username && <p className="text-xs text-red-500 mt-1">{fieldErrors.username}</p>}
              </div>

              {mode === "register" && (
                <div className="relative group">
                  <label htmlFor="email" className="text-xs uppercase tracking-widest text-slate-500 font-medium mb-1 block">
                    Email <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="email" type="email" name="email"
                    value={state.formData.email} onChange={handleChange} required
                    autoComplete="email"
                    className={`peer w-full bg-transparent border-b py-2 text-slate-900 placeholder:transition-opacity placeholder:duration-200 focus:placeholder:opacity-0 tracking-wide focus:outline-none transition-colors duration-200 ${
                      fieldErrors.email ? "border-red-500" : "border-slate-500/60"
                    }`}
                  />
                  <span className="pointer-events-none absolute left-0 -bottom-px h-0.5 w-full origin-left scale-x-0 bg-orange-500 transition-transform duration-300 ease-out peer-focus:scale-x-100" />
                  {fieldErrors.email && <p className="text-xs text-red-500 mt-1">{fieldErrors.email}</p>}
                </div>
              )}

              <div className="relative group">
                <label htmlFor="password" className="text-xs uppercase tracking-widest text-slate-500 font-medium mb-1 block">
                  Пароль <span className="text-red-500">*</span>
                </label>
                <input
                  id="password" type={state.showPassword ? "text" : "password"} name="password"
                  value={state.formData.password} onChange={handleChange} required
                  autoComplete={mode === "register" ? "new-password" : "current-password"}
                  className={`peer w-full bg-transparent border-b py-2 text-slate-900 placeholder:transition-opacity placeholder:duration-200 focus:placeholder:opacity-0 tracking-wide focus:outline-none pr-10 transition-colors duration-200 ${
                    fieldErrors.password ? "border-red-500" : "border-slate-500/60"
                  }`}
                />
                <button
                  type="button" onClick={() => dispatch({ type: "TOGGLE_PASSWORD" })}
                  aria-label={state.showPassword ? "Скрыть пароль" : "Показать пароль"}
                  className="absolute right-1 top-1/2 -translate-y-1/2 p-3 text-slate-500 hover:text-slate-700 cursor-pointer"
                >
                  {state.showPassword ? <EyeOffIcon size={20} /> : <EyeIcon size={20} />}
                </button>
                <span className="pointer-events-none absolute left-0 -bottom-px h-0.5 w-full origin-left scale-x-0 bg-orange-500 transition-transform duration-300 ease-out peer-focus:scale-x-100" />
                {fieldErrors.password && <p className="text-xs text-red-500 mt-1">{fieldErrors.password}</p>}
              </div>
              {mode === "login" && (
                <div className="flex justify-end -mt-2">
                  <Link data-analytics="auth.forgot_password" to="/forgot-password" className="text-xs text-slate-500 hover:text-orange-500 transition-colors">
                    Забыли пароль?
                  </Link>
                </div>
              )}

              {state.error && (
                <div className="text-sm text-red-600 bg-red-50 p-3 rounded">{state.error}</div>
              )}

              <Button
                type="submit"
                data-analytics={`auth.submit_${mode}`}
                isLoading={state.loading}
                className="w-full rounded-full bg-orange-500! hover:bg-orange-600! border-orange-500! hover:border-orange-600! text-white! tracking-wider focus-visible:ring-2 focus-visible:ring-orange-400/60 focus-visible:ring-offset-2 focus-visible:ring-offset-transparent transition-colors duration-200 text-sm py-3"
              >
                {mode === "login" ? "Войти" : "Зарегистрироваться"}
              </Button>

              {mode === "register" && (
                <p className="text-xs text-center text-slate-500 leading-relaxed pt-1">
                  Нажимая «Зарегистрироваться», вы принимаете{" "}
                  <Link to="/terms" target="_blank" className="text-slate-700 hover:text-orange-600 underline">
                    условия использования
                  </Link>{" "}
                  и даете согласие на обработку данных согласно{" "}
                  <Link to="/privacy" target="_blank" className="text-slate-700 hover:text-orange-600 underline">
                    политике конфиденциальности
                  </Link>
                </p>
              )}
            </form>
          </div>
        </Card>
      </div>
    </div>
  )
}
