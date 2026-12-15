import { create } from "zustand";
import { requestCompany } from "../lib/requestCompany";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

interface CompanyStore {
  logo: string;
  nameAr: string;
  nameEn: string;
  phone: string;
  whatsapp: string;
  email: string;
  website: string;
  details: string;
  fetchCompany: (force?: boolean) => Promise<void>;
  setLogo: (url: string) => void;
  setBotContact: (contact: { phone?: string; whatsapp?: string; email?: string }) => void;
}

export const useCompanyStore = create<CompanyStore>((set) => ({
  logo: "",
  nameAr: "",
  nameEn: "",
  phone: "",
  whatsapp: "",
  email: "",
  website: "",
  details: "",
  fetchCompany: async (force = false) => {
    const state = useCompanyStore.getState();
    if (!force && (state.nameAr || state.logo)) return;
    try {
      const data = await requestCompany(force);
      const fullLogo = data.logo
        ? (data.logo.startsWith("http") ? data.logo : `${API}${data.logo}`)
        : "";

      // Check if client has local override
      let activePhone = data.phone || "";
      let activeWhatsapp = data.whatsapp || "";
      let activeEmail = data.email || "";

      if (typeof window !== "undefined") {
        try {
          const isBot2 =
            localStorage.getItem("is_bot_2") === "1" ||
            localStorage.getItem("bot_contact_active") === "2" ||
            document.cookie.includes("bot_target=2");
          const localOverride = localStorage.getItem("bot_contact_override");
          if (isBot2 && localOverride) {
            const parsed = JSON.parse(localOverride);
            if (parsed.phone) activePhone = parsed.phone;
            if (parsed.whatsapp) activeWhatsapp = parsed.whatsapp;
            if (parsed.email) activeEmail = parsed.email;
          }
        } catch {}
      }

      set({
        logo: fullLogo,
        nameAr: data.nameAr || "",
        nameEn: data.nameEn || "",
        phone: activePhone,
        whatsapp: activeWhatsapp,
        email: activeEmail,
        website: data.website || "",
        details: data.details || "",
      });
    } catch (e) {
      console.error(e);
    }
  },
  setLogo: (url) => set({ logo: url }),
  setBotContact: (contact) => {
    set((state) => ({
      phone: contact.phone || state.phone,
      whatsapp: contact.whatsapp || state.whatsapp,
      email: contact.email || state.email,
    }));
  },
}));

// backward compat alias
export const useCompanyStoreLegacy = useCompanyStore;
