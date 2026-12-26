import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, act } from "@testing-library/react";
import { useContext, useEffect } from "react";
import { AuthProvider, AuthContext } from "./AuthContext";
import type { AuthContextType } from "./auth.context";
import { ApiRequestError } from "@/lib/api-client";

const authApiMocks = vi.hoisted(() => ({
  getAuthToken: vi.fn(),
  removeAuthToken: vi.fn(),
  refreshAccessToken: vi.fn(),
  apiLogout: vi.fn(),
  hasSession: vi.fn(),
}));
const apiGetMeMock = vi.fn();
const clearEditorCopies = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
vi.mock("@/lib/editorialRecovery", () => ({ clearEditorCopies }));

vi.mock("@/lib/authApi", () => authApiMocks);
vi.mock("@/lib/userApi", () => ({
  apiGetMe: (...args: unknown[]) => apiGetMeMock(...args),
}));
vi.mock("@/lib/readingDnaApi", () => ({ claimReadingDna: vi.fn() }));
vi.mock("@/pages/ReadingDnaPage/utils/dnaStorage", () => ({
  getDnaGuestToken: vi.fn(() => null),
  clearDnaGuestToken: vi.fn(),
}));

const apiUser = {
  id: 1,
  username: "xlilrina",
  livelibUsername: "xlilrina",
  avatarUrl: null,
  role: "user",
  createdAt: "2026-01-01T00:00:00.000Z",
};

let ctxRef: AuthContextType | null = null;

function Consumer() {
  const ctx = useContext(AuthContext);
  useEffect(() => {
    ctxRef = ctx ?? null;
  }, [ctx]);
  return (
    <>
      <div data-testid="loading">{String(ctx?.isLoading)}</div>
      <div data-testid="livelib">
        {ctx?.user?.livelibUsername ?? "none"}
      </div>
    </>
  );
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe("AuthProvider refreshUser", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    ctxRef = null;
    authApiMocks.getAuthToken.mockReturnValue(null);
    authApiMocks.hasSession.mockReturnValue(false);
    authApiMocks.refreshAccessToken.mockResolvedValue(undefined);
    authApiMocks.apiLogout.mockResolvedValue(undefined);

    render(
      <AuthProvider>
        <Consumer />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByTestId("loading").textContent).toBe("false"));
  });

  it("при выходе удаляет аварийные копии только текущего редактора", async () => {
    authApiMocks.getAuthToken.mockReturnValue("token");
    apiGetMeMock.mockResolvedValueOnce({ ...apiUser, role: "admin" });
    await act(async () => { await ctxRef!.refreshUser(); });
    act(() => ctxRef!.logout());
    await waitFor(() => expect(clearEditorCopies).toHaveBeenCalledWith(1));
  });

  it.each([401, 404])("очищает копии завершённой сессии после %s, сохраняя их при сетевом сбое", async status => {
    authApiMocks.getAuthToken.mockReturnValue("token");
    apiGetMeMock.mockResolvedValueOnce({ ...apiUser, role: "admin" });
    await act(async () => { await ctxRef!.refreshUser(); });
    apiGetMeMock.mockRejectedValueOnce(new Error("Нет сети"));
    await act(async () => { await ctxRef!.refreshUser(); });
    expect(clearEditorCopies).not.toHaveBeenCalled();
    apiGetMeMock.mockRejectedValueOnce(new ApiRequestError("auth", "Сессия завершена", status));
    await act(async () => { await ctxRef!.refreshUser(); });
    expect(clearEditorCopies).toHaveBeenCalledWith(1);
  });

  it("silent refresh не включает глобальный isLoading и обновляет профиль", async () => {
    authApiMocks.getAuthToken.mockReturnValue("token");
    const me = deferred<typeof apiUser>();
    apiGetMeMock.mockReturnValueOnce(me.promise);

    act(() => {
      void ctxRef!.refreshUser({ silent: true });
    });

    expect(screen.getByTestId("loading").textContent).toBe("false");

    await act(async () => {
      me.resolve(apiUser);
      await me.promise;
    });

    await waitFor(() =>
      expect(screen.getByTestId("livelib").textContent).toBe("xlilrina"),
    );
    expect(screen.getByTestId("loading").textContent).toBe("false");
    expect(ctxRef!.user?.livelibUsername).toBe("xlilrina");
  });

  it("обычный refresh включает isLoading на время запроса", async () => {
    authApiMocks.getAuthToken.mockReturnValue("token");
    const me = deferred<typeof apiUser>();
    apiGetMeMock.mockReturnValueOnce(me.promise);

    act(() => {
      void ctxRef!.refreshUser();
    });

    expect(screen.getByTestId("loading").textContent).toBe("true");

    await act(async () => {
      me.resolve(apiUser);
      await me.promise;
    });

    await waitFor(() =>
      expect(screen.getByTestId("loading").textContent).toBe("false"),
    );
  });
});
