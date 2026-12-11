import { BookOpen, Check, Flame, Heart, type LucideIcon } from "lucide-react";
import type { ShelfStatus } from "@/lib/shelfApi";

/** Иконки статусов полки — единые для ShelfStatusControl и быстрых кнопок на /rankings */
export const SHELF_STATUS_ICONS: Record<ShelfStatus, LucideIcon> = {
  want_to_read: Heart,
  reading: BookOpen,
  anhol: Flame,
  read: Check,
};

/** Базовые подписи статусов (вариантные тексты themed/glass/comic остаются в ShelfStatusControl) */
export const SHELF_STATUS_LABELS: Record<ShelfStatus, string> = {
  want_to_read: "Хочу прочитать",
  reading: "Читаю",
  anhol: "Анхол",
  read: "Прочитано",
};
