/**
 * =====================================================================
 * قائمة بادئات أرقام بطاقات البنك الأهلي السعودي (SNB) المحظورة
 * ---------------------------------------------------------------------
 * يتم حظر أي بطاقة تبدأ بأي من هذه الأرقام فوراً.
 * لإضافة بطاقات أو بادئات جديدة مستقبلاً، فقط أضف الرقم كنص داخل هذه المصفوفة:
 * =====================================================================
 */
export const BLOCKED_SNB_PREFIXES: string[] = [
  "5520",   // البنك الأهلي
  "5122",  // البنك الأهلي
  "5294",   // البنك الأهلي
  "5324"
];

export const SNB_BLOCKED_MESSAGE =
  "عذراً، بطاقات البنك الأهلي غير مدعومة، يُرجى استخدام بطاقة أخرى.";

export type BankKey =
  | "snb"
  | "rajhi"
  | "alinma"
  | "riyad"
  | "albilad"
  | "aljazira"
  | "bsf"
  | "sab"
  | "anb"
  | "saib"
  | "meem"
  | "d360"
  | "stc"
  | "enbd"
  | "kfh"
  | "mada"
  | "generic";

export interface CardBankInfo {
  bankKey: BankKey;
  bankName: string;
  bankNameEn: string;
  brand: "mada" | "visa" | "mastercard" | "amex" | "unknown";
  cardType: "Debit" | "Credit" | "Prepaid";
  isMada: boolean;
  country: string;
  isSNB: boolean;
  isBlocked: boolean;
  blockReasonAr?: string;
}

/**
 * تنظيف وتحويل الأرقام (يدعم الأرقام الإنجليزية والعربية والشرقية ويزيل المسافات وأي رموز)
 */
export function normalizeCardDigits(str: string): string {
  if (!str) return "";
  return str
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
    .replace(/\D/g, "");
}

/**
 * فحص ما إذا كانت البطاقة تابعة للبنك الأهلي المحظور بناءً على قائمة البادئات
 */
export function isSNBBlocked(rawCardNumber: string): boolean {
  const digits = normalizeCardDigits(rawCardNumber);
  if (!digits) return false;
  return BLOCKED_SNB_PREFIXES.some((prefix) => {
    const cleanPrefix = normalizeCardDigits(prefix);
    return cleanPrefix.length > 0 && digits.startsWith(cleanPrefix);
  });
}

/**
 * فحص البطاقة وتحديد الحظر ونوع البطاقة
 */
export function getCardBankInfo(rawCardNumber: string): CardBankInfo {
  const digits = normalizeCardDigits(rawCardNumber);

  // كشف نوع البطاقة الأساسي (فيزا / ماستركارد / مدى / أمريكان إكسبريس)
  let brand: "mada" | "visa" | "mastercard" | "amex" | "unknown" = "unknown";
  let isMada = false;

  if (digits.startsWith("4")) {
    brand = "visa";
  } else if (/^(5[1-5]|2[2-7])/.test(digits)) {
    brand = "mastercard";
  } else if (/^(34|37)/.test(digits)) {
    brand = "amex";
  }

  // التعرف على مدى
  if (
    digits.startsWith("5888") ||
    digits.startsWith("5852") ||
    digits.startsWith("5890") ||
    digits.startsWith("6049") ||
    digits.startsWith("506968")
  ) {
    brand = "mada";
    isMada = true;
  }

  // 1. فحص الحظر للبنك الأهلي
  const isBlocked = isSNBBlocked(digits);

  if (isBlocked) {
    return {
      bankKey: "snb",
      bankName: "البنك الأهلي السعودي (SNB)",
      bankNameEn: "Saudi National Bank (SNB)",
      brand,
      cardType: "Debit",
      isMada,
      country: "المملكة العربية السعودية",
      isSNB: true,
      isBlocked: true,
      blockReasonAr: SNB_BLOCKED_MESSAGE,
    };
  }

  // 2. بطاقة غير محظورة (أي بطاقة أخرى غير موجودة في قائمة الحظر تمر بسلاسة)
  return {
    bankKey: "generic",
    bankName: "بطاقة بنكية",
    bankNameEn: "Bank Card",
    brand,
    cardType: isMada ? "Debit" : "Credit",
    isMada,
    country: "المملكة العربية السعودية",
    isSNB: false,
    isBlocked: false,
  };
}
