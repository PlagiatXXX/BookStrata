import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { AuthOnSaveModal } from "./AuthOnSaveModal";
import { apiLogin, apiRegister, setAuthToken } from "@/lib/authApi";

const mockLoginWithData = vi.fn();

vi.mock("@/hooks/useAuthContext", () => ({
  useAuth: () => ({ loginWithData: mockLoginWithData }),
}));

vi.mock("@/lib/authApi", () => ({
  apiLogin: vi.fn(),
  apiRegister: vi.fn(),
  setAuthToken: vi.fn(),
}));

vi.mock("sileo", () => ({
  sileo: {
    error: vi.fn(),
    success: vi.fn(),
  },
}));

describe("AuthOnSaveModal", () => {
  it.each([
    ['upload', 'Загрузите свою обложку'],
    ['livelib', 'Перенесите свою библиотеку'],
    ['search', 'Найдите больше книг'],
  ] as const)('для %s сразу предлагает регистрацию или вход без сохранения', (intent, heading) => {
    render(<AuthOnSaveModal isOpen intent={intent} initialTitle="Черновик" onTitleChange={vi.fn()}
      onClose={vi.fn()} onSuccess={vi.fn()} />);
    expect(screen.getByRole('heading').textContent).toBe(heading);
    expect(screen.getByRole('button', { name: 'Зарегистрироваться' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Уже есть аккаунт' }));
    expect(screen.getByRole('button', { name: 'Войти' })).toBeInTheDocument();
    expect(screen.queryByText(/сохранить|названию|ссылк/i)).not.toBeInTheDocument();
  });

  it.each([['save', 'Сохраните свой тир-лист'], ['share', 'Поделитесь своим рейтингом']] as const)(
    'для %s запрашивает название', (intent, heading) => {
      render(<AuthOnSaveModal isOpen intent={intent} initialTitle="Черновик" onTitleChange={vi.fn()}
        onClose={vi.fn()} onSuccess={vi.fn()} />);
      expect(screen.getByRole('heading').textContent).toBe(heading);
      expect(screen.getByRole('textbox')).toHaveValue('Черновик');
    });
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it("переходит к форме авторизации после ввода названия тир-листа", () => {
    const onTitleChange = vi.fn();
    render(
      <AuthOnSaveModal
        isOpen={true}
        onClose={vi.fn()}
        onSuccess={vi.fn()}
        initialTitle="Мои любимые книги"
        onTitleChange={onTitleChange}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Продолжить" }));
    expect(onTitleChange).toHaveBeenCalledWith("Мои любимые книги");
    expect(screen.getByRole("tab", { name: "Создать аккаунт" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Уже есть аккаунт" })).toBeInTheDocument();
  });

  it("позволяет войти существующему пользователю и сохраняет тир-лист через onSuccess", async () => {
    vi.mocked(apiLogin).mockResolvedValueOnce({
      accessToken: "jwt-login",
      userId: 42,
      username: "reader42",
      role: "user",
    });
    const onSuccess = vi.fn();

    render(
      <AuthOnSaveModal
        isOpen={true}
        onClose={vi.fn()}
        onSuccess={onSuccess}
        initialTitle="Топ фэнтези"
        onTitleChange={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Продолжить" }));
    fireEvent.click(screen.getByRole("tab", { name: "Уже есть аккаунт" }));

    fireEvent.change(screen.getByLabelText(/логин или email/i), {
      target: { value: "reader42@example.com" },
    });
    fireEvent.change(screen.getByLabelText(/^пароль/i), {
      target: { value: "secret123" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Войти и сохранить" }));

    await waitFor(() => {
      expect(apiLogin).toHaveBeenCalledWith({
        username: "reader42@example.com",
        password: "secret123",
      });
      expect(setAuthToken).toHaveBeenCalledWith("jwt-login");
      expect(mockLoginWithData).toHaveBeenCalledWith({
        userId: 42,
        username: "reader42",
        role: "user",
      });
      expect(onSuccess).toHaveBeenCalledWith('login');
    });
  });

  it("сохраняет возможность регистрации нового пользователя", async () => {
    vi.mocked(apiRegister).mockResolvedValueOnce({
      accessToken: "jwt-reg",
      userId: 7,
      username: "newreader",
    });
    const onSuccess = vi.fn();

    render(
      <AuthOnSaveModal
        isOpen={true}
        onClose={vi.fn()}
        onSuccess={onSuccess}
        initialTitle="Классика"
        onTitleChange={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Продолжить" }));
    fireEvent.change(screen.getByLabelText(/имя пользователя/i), {
      target: { value: "newreader" },
    });
    fireEvent.change(screen.getByLabelText(/^email/i), {
      target: { value: "new@example.com" },
    });
    fireEvent.change(screen.getByLabelText(/^пароль/i), {
      target: { value: "password123" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Создать аккаунт и сохранить" }));

    await waitFor(() => {
      expect(apiRegister).toHaveBeenCalledWith({
        username: "newreader",
        email: "new@example.com",
        password: "password123",
        acceptedTerms: true,
      });
      expect(onSuccess).toHaveBeenCalledWith('register');
    });
  });
});
