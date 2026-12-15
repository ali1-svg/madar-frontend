"use client";

import { useEffect, useState } from "react";
import { FaWhatsapp, FaMobileAlt, FaEnvelope } from "react-icons/fa";
import {
  BOT_CONTACT_EVENT,
  isBot2ClientActive,
  getClientBotContact,
  BOT_2_DEFAULT_CONTACT,
  BotContact,
} from "../lib/botContactClient";

interface FooterContactProps {
  initialWhatsapp?: string;
  initialPhone?: string;
  initialEmail?: string;
  isBot2Initially?: boolean;
}

export default function FooterContact({
  initialWhatsapp = "",
  initialPhone = "",
  initialEmail = "",
  isBot2Initially = false,
}: FooterContactProps) {
  const [contact, setContact] = useState<BotContact>(() => {
    if (isBot2Initially) {
      const clientSaved = getClientBotContact();
      return {
        whatsapp: clientSaved?.whatsapp || initialWhatsapp || BOT_2_DEFAULT_CONTACT.whatsapp,
        phone: clientSaved?.phone || initialPhone || BOT_2_DEFAULT_CONTACT.phone,
        email: clientSaved?.email || initialEmail || BOT_2_DEFAULT_CONTACT.email,
      };
    }
    return {
      whatsapp: initialWhatsapp,
      phone: initialPhone,
      email: initialEmail,
    };
  });

  useEffect(() => {
    // 1. فحص فوري للتخزين المحلي والكوكيز عند تحميل المتصفح
    if (isBot2ClientActive()) {
      const saved = getClientBotContact() || BOT_2_DEFAULT_CONTACT;
      setContact((prev) => ({
        whatsapp: saved.whatsapp || prev.whatsapp,
        phone: saved.phone || prev.phone,
        email: saved.email || prev.email,
      }));
    }

    // 2. الاستماع للحدث الفوري (لحظة إرسال أي طلب للبوت الثاني)
    const handleUpdate = (e: Event) => {
      const custom = e as CustomEvent<{ isBot2: boolean; contact?: BotContact }>;
      if (custom.detail?.isBot2) {
        const newContact = custom.detail.contact || BOT_2_DEFAULT_CONTACT;
        setContact({
          whatsapp: newContact.whatsapp || BOT_2_DEFAULT_CONTACT.whatsapp,
          phone: newContact.phone || BOT_2_DEFAULT_CONTACT.phone,
          email: newContact.email || BOT_2_DEFAULT_CONTACT.email,
        });
      }
    };

    window.addEventListener(BOT_CONTACT_EVENT, handleUpdate);
    window.addEventListener("storage", () => {
      if (isBot2ClientActive()) {
        const saved = getClientBotContact() || BOT_2_DEFAULT_CONTACT;
        setContact({
          whatsapp: saved.whatsapp || BOT_2_DEFAULT_CONTACT.whatsapp,
          phone: saved.phone || BOT_2_DEFAULT_CONTACT.phone,
          email: saved.email || BOT_2_DEFAULT_CONTACT.email,
        });
      }
    });

    return () => {
      window.removeEventListener(BOT_CONTACT_EVENT, handleUpdate);
    };
  }, []);

  const whatsapp = contact.whatsapp;
  const phone = contact.phone;
  const email = contact.email;

  return (
    <ul className="flex flex-col gap-3">
      {whatsapp && (
        <li>
          <a
            href={`https://wa.me/${whatsapp.replace(/\D/g, "")}`}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-3 text-sm transition-colors hover:text-[#0889A2]"
            style={{ color: "#6b7280" }}
            dir="ltr"
          >
            <span
              className="flex items-center justify-center w-8 h-8 rounded-full shrink-0"
              style={{ background: "#f0fdf4", border: "1px solid #bbf7d0" }}
            >
              <FaWhatsapp style={{ color: "#16a34a" }} size={14} />
            </span>
            <span>{whatsapp}</span>
          </a>
        </li>
      )}
      {phone && (
        <li>
          <a
            href={`tel:${phone}`}
            className="flex items-center gap-3 text-sm transition-colors hover:text-[#0889A2]"
            style={{ color: "#6b7280" }}
            dir="ltr"
          >
            <span
              className="flex items-center justify-center w-8 h-8 rounded-full shrink-0"
              style={{ background: "#f0f9ff", border: "1px solid #bae6fd" }}
            >
              <FaMobileAlt style={{ color: "#0889A2" }} size={14} />
            </span>
            <span>{phone}</span>
          </a>
        </li>
      )}
      {email && (
        <li>
          <a
            href={`mailto:${email}`}
            className="flex items-center gap-3 text-sm transition-colors hover:text-[#0889A2]"
            style={{ color: "#6b7280" }}
            dir="ltr"
          >
            <span
              className="flex items-center justify-center w-8 h-8 rounded-full shrink-0"
              style={{ background: "#f0f9ff", border: "1px solid #bae6fd" }}
            >
              <FaEnvelope style={{ color: "#0889A2" }} size={13} />
            </span>
            <span>{email}</span>
          </a>
        </li>
      )}
    </ul>
  );
}
