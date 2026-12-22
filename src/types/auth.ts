// Типы для auth API ответов
export interface AuthResponse {
  accessToken: string;
  userId: number;
  username: string;
  role?: string;
}

export interface ValidateTokenResponse {
  valid: boolean;
  userId?: number;
  username?: string;
  role?: string;
}

export interface User {
  userId: number;
  username: string;
  livelibUsername?: string | null;
  avatarUrl?: string | null;
  role?: string;
  feedbackDismissedAt?: string | null;
  createdAt?: string;
}

export interface AuthError {
  error: string;
}

export type BadgeColor = "purple" | "blue" | "amber" | "green" | "red" | "cyan";

export interface UserBadge {
  id: number;
  userId: number;
  text: string;
  color: BadgeColor;
  createdAt: string;
}

// Тип для админки (все пользователи)
export interface AdminUser {
  userId: number;
  email: string;
  username: string;
  livelibUsername?: string | null;
  isPro: boolean;
  isDonor: boolean;
  proExpiresAt: string | null;
  lastActivityAt: string | null;
  totalActiveMinutes: number;
  onlineStatus?: "active" | "idle" | "offline";
  currentPage?: string | null;
  role: string;
  createdAt: string;
  badges: UserBadge[];
}

