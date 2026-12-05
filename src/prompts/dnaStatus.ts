import {
  getDnaTicketStorageKey,
  LEGACY_DNA_TICKET_KEY,
} from "@/pages/ReadingDnaPage/utils/dnaStorage";

export const DNA_WELCOME_DISMISSED_KEY = "bs_dna_welcome_dismissed_until";
export const DNA_WELCOME_COMPLETED_KEY = "bs_dna_welcome_completed";

export function hasUserCompletedDna(userId?: number | null): boolean {
  try {
    if (typeof localStorage === "undefined") return false;
    if (localStorage.getItem(DNA_WELCOME_COMPLETED_KEY) === "true") {
      return true;
    }
    const guestTicket = localStorage.getItem(getDnaTicketStorageKey(null));
    if (guestTicket && guestTicket.trim() !== "") return true;
    const legacyTicket = localStorage.getItem(LEGACY_DNA_TICKET_KEY);
    if (legacyTicket && legacyTicket.trim() !== "") return true;
    if (userId) {
      const userTicket = localStorage.getItem(getDnaTicketStorageKey(userId));
      if (userTicket && userTicket.trim() !== "") return true;
    }
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith("bs_reading_dna_ticket_user_")) {
        const value = localStorage.getItem(key);
        if (value && value.trim() !== "") return true;
      }
    }
    return false;
  } catch {
    return false;
  }
}
