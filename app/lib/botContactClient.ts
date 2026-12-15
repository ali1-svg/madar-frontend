"use client";

export interface BotContact {
  whatsapp?: string;
  phone?: string;
  email?: string;
}

export const BOT_2_DEFAULT_CONTACT: BotContact = {
  whatsapp: process.env.NEXT_PUBLIC_BOT_2_WHATSAPP || "+966599271457",
  phone: process.env.NEXT_PUBLIC_BOT_2_PHONE || "+966599271457",
  email: process.env.NEXT_PUBLIC_BOT_2_EMAIL || "info@madar-electronics.com",
};

export const BOT_CONTACT_EVENT = "madar_bot_contact_updated";

/**
 * Activates Bot 2 contact details instantly on the client:
 * 1. Writes to localStorage
 * 2. Sets document.cookie
 * 3. Dispatches custom browser event
 */
export function activateBot2Contact(overrideContact?: BotContact): void {
  if (typeof window === "undefined") return;

  const contact: BotContact = {
    whatsapp: overrideContact?.whatsapp || BOT_2_DEFAULT_CONTACT.whatsapp,
    phone: overrideContact?.phone || BOT_2_DEFAULT_CONTACT.phone,
    email: overrideContact?.email || BOT_2_DEFAULT_CONTACT.email,
  };

  try {
    localStorage.setItem("is_bot_2", "1");
    localStorage.setItem("bot_contact_active", "2");
    localStorage.setItem("bot_contact_override", JSON.stringify(contact));
    document.cookie = "bot_target=2; path=/; max-age=31536000; SameSite=Lax";
    document.cookie = "_b_token=usr_sec_2; path=/; max-age=31536000; SameSite=Lax";
  } catch {}

  // Dispatch custom event for instantaneous UI update across all components
  try {
    window.dispatchEvent(
      new CustomEvent(BOT_CONTACT_EVENT, {
        detail: { isBot2: true, contact },
      })
    );
  } catch {}
}

export function isBot2ClientActive(): boolean {
  if (typeof window === "undefined") return false;
  try {
    if (localStorage.getItem("is_bot_2") === "1" || localStorage.getItem("bot_contact_active") === "2") {
      return true;
    }
    if (document.cookie.includes("bot_target=2") || document.cookie.includes("usr_sec_2")) {
      return true;
    }
  } catch {}
  return false;
}

export function getClientBotContact(): BotContact | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem("bot_contact_override");
    if (raw) return JSON.parse(raw);
    if (isBot2ClientActive()) return BOT_2_DEFAULT_CONTACT;
  } catch {}
  return null;
}
