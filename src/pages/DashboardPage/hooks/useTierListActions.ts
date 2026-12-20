import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createTierList, updateTierListTitle, deleteTierList } from "@/lib/tierListApi";
import type { PaginatedTierListsResponse, TierListShort, TierListTheme } from "@/lib/tierListApi";
import { createLogger } from "@/lib/logger";
import { pushDataLayerEvent } from "@/lib/gtm";
import { sileo } from "sileo";

// Логгер для хука действий тир-листов
const logger = createLogger("TierListActions", { color: "magenta" });

interface UseTierListActionsOptions {
  onSuccess?: (tierListId?: string) => void;
  onRenameSuccess?: () => void;
  onDeleteSuccess?: () => void;
  onRefetch?: () => void;
}

interface UseTierListActionsReturn {
  createNewTierList: (title: string, description?: string | null, theme?: TierListTheme) => void;
  renameTierList: (id: string, title: string) => void;
  removeTierList: (id: string) => void;
  isCreating: boolean;
  isRenaming: boolean;
  isDeleting: boolean;
}

/**
 * Хук для CRUD операций с тир-листами
 * Инкапсулирует useMutation и обработку ошибок
 */
export function useTierListActions({
  onSuccess,
  onRenameSuccess,
  onDeleteSuccess,
  onRefetch,
}: UseTierListActionsOptions): UseTierListActionsReturn {
  const queryClient = useQueryClient();

  const { mutate: createNewTierListMutate, isPending: isCreating } = useMutation({
    mutationFn: ({
      title,
      description,
      theme,
    }: {
      title: string;
      description?: string | null;
      theme?: TierListTheme;
    }) => {
      if (theme && theme !== "default") {
        return createTierList(title, description, theme);
      }
      if (description) {
        return createTierList(title, description);
      }
      return createTierList(title);
    },
    onSuccess: async (tierList) => {
      logger.info("New tier list created - navigating to editor", {
        id: tierList.id,
        slug: tierList.slug,
        title: tierList.title,
      });
      pushDataLayerEvent("create_tier_list", {
        tier_list_id: tierList.id,
        tier_list_title: tierList.title,
      });
      // Инвалидируем кэш статистики пользователя
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["user", "stats"] }),
        queryClient.invalidateQueries({ queryKey: ["userTierLists"] })
      ]);
      onSuccess?.(tierList?.slug || tierList?.id);
      onRefetch?.();
    },
    onError: (mutationError) => {
      logger.error(
        mutationError instanceof Error
          ? mutationError
          : new Error(String(mutationError)),
        { action: "createTierList" },
      );
      sileo.error({
        title: "Ошибка создания",
        description: mutationError instanceof Error ? mutationError.message : "Попробуйте снова",
        duration: 4000,
      });
    },
  });

  const createNewTierList = (
    title: string,
    description?: string | null,
    theme?: TierListTheme,
  ) => {
    createNewTierListMutate({ title, description, theme });
  };

  const { mutate: renameMutation, isPending: isRenaming } = useMutation({
    mutationFn: ({ id, title }: { id: string; title: string }) =>
      updateTierListTitle(id, title),
    onMutate: async ({ id, title }) => {
      // Отменяем исходящие рефетчи, чтобы они не перетерли оптимистичное обновление
      await queryClient.cancelQueries({ queryKey: ["userTierLists"] });

      // Сохраняем текущее состояние для отката
      const previousTierLists = queryClient.getQueryData(["userTierLists"]);

      // Оптимистично обновляем название в кэше
      queryClient.setQueriesData<PaginatedTierListsResponse>({ queryKey: ["userTierLists"] }, (old) => {
        if (!old || !old.data) return old;
        return {
          ...old,
          data: old.data.map((item: TierListShort) => 
            String(item.id) === String(id) ? { ...item, title } : item
          )
        };
      });

      return { previousTierLists };
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["user", "myTierLists"] });
      logger.info("Tier list renamed successfully");
      onRenameSuccess?.();
    },
    onError: (mutationError, _variables, context) => {
      // Откат при ошибке
      if (context?.previousTierLists) {
        queryClient.setQueryData(["userTierLists"], context.previousTierLists);
      }
      logger.error(
        mutationError instanceof Error
          ? mutationError
          : new Error(String(mutationError)),
        { action: "renameTierList" },
      );
      sileo.error({
        title: "Не удалось переименовать список",
        description: "Попробуйте снова позже",
        duration: 3000,
      });
    },
    onSettled: () => {
      // Синхронизируем кэш списка, используемый редактором и библиотекой.
      queryClient.invalidateQueries({ queryKey: ["userTierLists"] });
      onRefetch?.();
    },
    throwOnError: false,
  });

  const { mutate: deleteMutation, isPending: isDeleting } = useMutation({
    mutationFn: (id: string) => deleteTierList(id),
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: ["userTierLists"] });
      const previousTierLists = queryClient.getQueryData(["userTierLists"]);

      // Оптимистично удаляем из списка
      queryClient.setQueriesData<PaginatedTierListsResponse>({ queryKey: ["userTierLists"] }, (old) => {
        if (!old || !old.data) return old;
        return {
          ...old,
          data: old.data.filter((item: TierListShort) => String(item.id) !== String(id))
        };
      });

      return { previousTierLists };
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["user", "myTierLists"] });
      logger.info("Tier list deleted successfully");
      onDeleteSuccess?.();
    },
    onError: (mutationError, _id, context) => {
      if (context?.previousTierLists) {
        queryClient.setQueryData(["userTierLists"], context.previousTierLists);
      }
      logger.error(
        mutationError instanceof Error
          ? mutationError
          : new Error(String(mutationError)),
        { action: "deleteTierList" },
      );
      sileo.error({
        title: "Не удалось удалить список",
        description: "Попробуйте снова позже",
        duration: 3000,
      });
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["user", "stats"] });
      queryClient.invalidateQueries({ queryKey: ["userTierLists"] });
      onRefetch?.();
    },
    throwOnError: false,
  });

  const renameTierList = (id: string, title: string) => {
    renameMutation({ id, title });
  };

  const removeTierList = (id: string) => {
    deleteMutation(id);
  };

  return {
    createNewTierList,
    renameTierList,
    removeTierList,
    isCreating,
    isRenaming,
    isDeleting,
  };
}
