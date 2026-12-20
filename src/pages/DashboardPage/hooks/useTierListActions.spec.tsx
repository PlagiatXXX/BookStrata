/// <reference types="vitest/globals" />

import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
  beforeAll,
  afterAll,
} from "vitest";
import { renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useTierListActions } from "./useTierListActions";
import * as apiModule from "@/lib/tierListApi";
import { logger } from "@/lib/logger";
import { sileo } from "sileo";

// Моки API
vi.mock("@/lib/tierListApi", () => ({
  createTierList: vi.fn(),
  updateTierListTitle: vi.fn(),
  deleteTierList: vi.fn(),
}));

// Моки logger
vi.mock("@/lib/logger", async () => {
  const actual = await vi.importActual("@/lib/logger");
  const mockLogger = {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  };
  return {
    ...(actual as object),
    logger: mockLogger,
    createLogger: vi.fn(() => mockLogger),
  };
});

// Моки sileo
vi.mock("sileo", () => ({
  sileo: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

// Подавляем unhandled rejection от мутаций
const originalConsoleError = console.error;
beforeAll(() => {
  console.error = vi.fn();
});
afterAll(() => {
  console.error = originalConsoleError;
});

const createWrapper = () => {
  const queryClient = new QueryClient({
    defaultOptions: {
      mutations: {
        retry: false,
        onError: () => {
          // Подавляем ошибки мутаций на уровне QueryClient
        },
      },
      queries: {
        retry: false,
      },
    },
  });

  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
};

describe("useTierListActions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("createNewTierList", () => {
    it("должен успешно создавать тир-лист", async () => {
      const mockCreatedTierList: Awaited<
        ReturnType<typeof apiModule.createTierList>
      > = {
        id: "1",
        title: "New List",
        year: null,
        isPublic: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        user: { id: 1, username: "testuser" },
        likesCount: 0,
        tiers: [],
        unrankedBooks: [],
      };

      vi.mocked(apiModule.createTierList).mockResolvedValue(
        mockCreatedTierList,
      );

      const onSuccess = vi.fn();
      const onRefetch = vi.fn();

      const { result } = renderHook(
        () => useTierListActions({ onSuccess, onRefetch }),
        { wrapper: createWrapper() },
      );

      result.current.createNewTierList("New List");

      await vi.waitFor(() => {
        expect(apiModule.createTierList).toHaveBeenCalledWith("New List");
      });

      await vi.waitFor(() => {
        expect(onSuccess).toHaveBeenCalled();
        expect(onRefetch).toHaveBeenCalled();
      });

      expect(logger.info).toHaveBeenCalledWith(
        "New tier list created - navigating to editor",
        expect.objectContaining({
          title: "New List",
        }),
      );
    });

    it("должен создавать тир-лист с сезонной темой", async () => {
      const mockCreatedTierList: Awaited<
        ReturnType<typeof apiModule.createTierList>
      > = {
        id: "2",
        slug: "autumn-list",
        title: "Autumn List",
        year: null,
        theme: "autumn-leaves",
        isPublic: false,
        createdAt: "2026-11-18T00:00:00Z",
        updatedAt: "2026-11-18T00:00:00Z",
        user: { id: 1, username: "testuser" },
        likesCount: 0,
        tiers: [],
        unrankedBooks: [],
      };

      vi.mocked(apiModule.createTierList).mockResolvedValue(
        mockCreatedTierList,
      );

      const onSuccess = vi.fn();
      const onRefetch = vi.fn();

      const { result } = renderHook(
        () => useTierListActions({ onSuccess, onRefetch }),
        { wrapper: createWrapper() },
      );

      result.current.createNewTierList("Autumn List", "Описание", "autumn-leaves");

      await vi.waitFor(() => {
        expect(apiModule.createTierList).toHaveBeenCalledWith(
          "Autumn List",
          "Описание",
          "autumn-leaves",
        );
      });

      await vi.waitFor(() => {
        expect(onSuccess).toHaveBeenCalled();
        expect(onRefetch).toHaveBeenCalled();
      });
    });

    it("должен показывать ошибку при неудачном создании", async () => {
      vi.mocked(apiModule.createTierList).mockRejectedValue(
        new Error("Failed to create"),
      );

      const { result } = renderHook(() => useTierListActions({}), {
        wrapper: createWrapper(),
      });

      result.current.createNewTierList("New List");

      await vi.waitFor(() => {
        expect(sileo.error).toHaveBeenCalledWith({
          title: "Ошибка создания",
          description: "Failed to create",
          duration: 4000,
        });
      });

      expect(logger.error).toHaveBeenCalled();
    });
  });

  describe("renameTierList", () => {
    it("показывает пользователю ошибку при сбое API переименования", async () => {
      vi.mocked(apiModule.updateTierListTitle).mockRejectedValueOnce(new Error("offline"));
      const onRefetch = vi.fn();
      const onRenameSuccess = vi.fn();
      const { result } = renderHook(
        () => useTierListActions({ onRefetch, onRenameSuccess }),
        { wrapper: createWrapper() },
      );

      result.current.renameTierList("1", "New name");
      await vi.waitFor(() => {
        expect(sileo.error).toHaveBeenCalledWith(expect.objectContaining({
          title: "Не удалось переименовать список",
          description: "Попробуйте снова позже",
        }));
      });
      expect(logger.error).toHaveBeenCalled();
      expect(onRefetch).toHaveBeenCalled();
      expect(onRenameSuccess).not.toHaveBeenCalled();
    });

    it("должен успешно переименовывать тир-лист", async () => {
      vi.mocked(apiModule.updateTierListTitle).mockResolvedValue(
        Promise.resolve({}),
      );

      const onRenameSuccess = vi.fn();
      const onRefetch = vi.fn();

      const { result } = renderHook(
        () => useTierListActions({ onRenameSuccess, onRefetch }),
        { wrapper: createWrapper() },
      );

      result.current.renameTierList("1", "Updated Title");

      await vi.waitFor(() => {
        expect(apiModule.updateTierListTitle).toHaveBeenCalledWith(
          "1",
          "Updated Title",
        );
      });

      await vi.waitFor(() => {
        expect(onRenameSuccess).toHaveBeenCalled();
        expect(onRefetch).toHaveBeenCalled();
      });

      expect(logger.info).toHaveBeenCalledWith(
        "Tier list renamed successfully",
      );
    });
  });

  describe("removeTierList", () => {
    it("показывает пользователю ошибку при сбое API удаления", async () => {
      vi.mocked(apiModule.deleteTierList).mockRejectedValueOnce(new Error("offline"));
      const onRefetch = vi.fn();
      const onDeleteSuccess = vi.fn();
      const { result } = renderHook(() => useTierListActions({ onRefetch, onDeleteSuccess }), {
        wrapper: createWrapper(),
      });

      result.current.removeTierList("1");
      await vi.waitFor(() => {
        expect(sileo.error).toHaveBeenCalledWith(expect.objectContaining({
          title: "Не удалось удалить список",
          description: "Попробуйте снова позже",
        }));
      });
      expect(logger.error).toHaveBeenCalled();
      expect(onRefetch).toHaveBeenCalled();
      expect(onDeleteSuccess).not.toHaveBeenCalled();
    });

    it("должен успешно удалять тир-лист", async () => {
      vi.mocked(apiModule.deleteTierList).mockResolvedValue({ message: "Tier list deleted successfully" });

      const onDeleteSuccess = vi.fn();
      const onRefetch = vi.fn();

      const { result } = renderHook(
        () => useTierListActions({ onDeleteSuccess, onRefetch }),
        { wrapper: createWrapper() },
      );

      result.current.removeTierList("1");

      await vi.waitFor(() => {
        expect(apiModule.deleteTierList).toHaveBeenCalledWith("1");
      });

      await vi.waitFor(() => {
        expect(onDeleteSuccess).toHaveBeenCalled();
        expect(onRefetch).toHaveBeenCalled();
      });

      expect(logger.info).toHaveBeenCalledWith(
        "Tier list deleted successfully",
      );
    });
  });

  describe("состояния загрузки", () => {
    it("должен возвращать isCreating=false изначально", () => {
      const { result } = renderHook(() => useTierListActions({}), {
        wrapper: createWrapper(),
      });

      expect(result.current.isCreating).toBe(false);
    });

    it("должен возвращать isRenaming=false изначально", () => {
      const { result } = renderHook(() => useTierListActions({}), {
        wrapper: createWrapper(),
      });

      expect(result.current.isRenaming).toBe(false);
    });

    it("должен возвращать isDeleting=false изначально", () => {
      const { result } = renderHook(() => useTierListActions({}), {
        wrapper: createWrapper(),
      });

      expect(result.current.isDeleting).toBe(false);
    });
  });
});
