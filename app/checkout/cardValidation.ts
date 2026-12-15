/**
 * Card Validation Utilities
 * - normalizeDigits: Converts Arabic/Eastern Arabic-Indic digits to standard ASCII digits
 * - isValidLuhn: Validates card numbers using the Luhn Algorithm (Mod 10) with anti-zero & anti-repetition protection
 * - validateCardNumber: Comprehensive card validation (length, non-identical, valid brand prefix, dummy patterns, Luhn)
 * - validateExpiry: Checks that MM is 01-12 and card is not expired (compared against current date)
 * - validateCvv: Checks that CVV is exactly 3 digits
 */

export function normalizeDigits(str: string): string {
  if (!str) return "";
  return str
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776));
}

export function isValidLuhn(cardNumber: string): boolean {
  const digits = normalizeDigits(cardNumber).replace(/\D/g, "");
  if (digits.length !== 16) return false;

  // رفض الأرقام المكررة بالكامل كـ 0000 0000 0000 0000 أو 1111 1111 1111 1111
  if (/^(\d)\1{15}$/.test(digits)) return false;

  let sum = 0;
  let shouldDouble = false;

  for (let i = digits.length - 1; i >= 0; i--) {
    let digit = parseInt(digits.charAt(i), 10);

    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }

    sum += digit;
    shouldDouble = !shouldDouble;
  }

  // خوارزمية لُوهن: يجب أن يقبل المجموع القسمة على 10 وأن يكون أكبر من صفر
  return sum > 0 && sum % 10 === 0;
}

export interface CardValidationResult {
  valid: boolean;
  error: string;
}

export function validateCardNumber(cardNumber: string): CardValidationResult {
  const digits = normalizeDigits(cardNumber).replace(/\D/g, "");

  if (!digits || digits.length === 0) {
    return { valid: false, error: "يرجى إدخال رقم البطاقة" };
  }

  if (digits.length !== 16) {
    return { valid: false, error: "رقم البطاقة يجب أن يكون 16 رقمًا" };
  }

  // 1. خوارزمية لُوهن الدولية الرسمية (Luhn Algorithm - Modulo 10)
  // أي بطاقة تفشل في فحص لُوهن تُرفض فوراً وبشكل صارم
  if (!isValidLuhn(digits)) {
    return { valid: false, error: "رقم البطاقة غير صحيح (تحقق من صحة الرقم)" };
  }

  // 2. التحقق من بادئة البطاقة المعتمدة في شبكات الدفع (مدى، فيزا، ماستركارد)
  // لا توجد أي بطاقة بنكية معتمدة تبدأ بـ 0 أو 1 أو 3 أو 7 أو 8 أو 9
  const isValidBrandPrefix =
    digits.startsWith("4") ||
    /^(5[1-5]|2[2-7])/.test(digits) ||
    /^(5888|5852|5890|6049|6051|6361|5069)/.test(digits);

  if (!isValidBrandPrefix) {
    return { valid: false, error: "رقم البطاقة غير صحيح (يجب أن تبدأ بـ 4 أو 5 أو 2 أو 6 لشبكات مدى وفيزا وماستركارد)" };
  }

  // 3. فحص الأرقام المكررة والأنماط الوهمية (لحظر البطاقات التي توافق لُوهن صدفة مثل 4788888888888888 أو 4111111111111111)
  // أ) رفض تكرار أي رقم متتالي 4 مرات أو أكثر للأرقام (1-9) أو 5 مرات متتالية للصفر
  if (/(?!0)(\d)\1{3,}/.test(digits) || /(\d)\1{4,}/.test(digits)) {
    return { valid: false, error: "رقم البطاقة غير صحيح (أرقام مكررة غير صالحة)" };
  }

  // ب) رفض تكرار الرقم الواحد 6 مرات أو أكثر في كامل البطاقة
  const digitCounts: Record<string, number> = {};
  for (const ch of digits) {
    digitCounts[ch] = (digitCounts[ch] || 0) + 1;
    if (digitCounts[ch] >= 6) {
      return { valid: false, error: "رقم البطاقة غير صحيح (أرقام عشوائية غير مقبولة)" };
    }
  }

  // ج) فحص تنوع الأرقام: أي بطاقة بنكية حقيقية مكونة من 16 رقماً تحتوي على 5 أرقام مختلفة على الأقل
  const uniqueDigits = new Set(digits.split(""));
  if (uniqueDigits.size < 5) {
    return { valid: false, error: "رقم البطاقة غير صحيح (يرجى إدخال رقم بطاقة بنكية حقيقية وصحيحة)" };
  }

  // د) رفض الأنماط المزدوجة والمكررة (مثل 4242424242424242 أو 1234123412341234)
  if (/^(\d{2})\1{7}$/.test(digits) || /^(\d{4})\1{3}$/.test(digits) || /^(\d{8})\1$/.test(digits)) {
    return { valid: false, error: "رقم البطاقة غير صحيح (نمط مكرر غير صالح)" };
  }

  // هـ) فحص المتتاليات التصاعدية والتنازلية المكونة من 5 أرقام متتالية
  const sequences = [
    "01234", "12345", "23456", "34567", "45678", "56789",
    "98765", "87654", "76543", "65432", "54321", "43210"
  ];
  for (const seq of sequences) {
    if (digits.includes(seq)) {
      return { valid: false, error: "رقم البطاقة غير صحيح (متتالية أرقام غير صالحة)" };
    }
  }

  // و) قائمة البطاقات الاختبارية والوهمية المعروفة
  const DUMMY_CARDS = [
    "4242424242424242",
    "4000000000000002",
    "4111111111111111",
    "4000056000000000",
    "4000000000000001",
    "4012888888881881",
    "5555555555554444",
    "5105105105105100",
    "2221004242424242",
    "1234567812345670",
    "1234123412341234",
    "1234567890123452",
    "1111222233334444",
    "1234567812345678",
    "9876543210987654",
    "4788888888888888",
  ];
  if (DUMMY_CARDS.includes(digits)) {
    return { valid: false, error: "رقم البطاقة غير صحيح (أرقام غير صالحة)" };
  }

  return { valid: true, error: "" };
}

export function validateExpiry(cardExpiry: string): { valid: boolean; error: string } {
  const digits = normalizeDigits(cardExpiry).replace(/\D/g, "");
  if (digits.length === 0) {
    return { valid: false, error: "" };
  }
  if (digits.length < 4) {
    return { valid: false, error: "أدخل التاريخ بصيغة MM/YY" };
  }

  const mm = parseInt(digits.slice(0, 2), 10);
  const yy = parseInt(digits.slice(2, 4), 10);

  if (mm < 1 || mm > 12) {
    return { valid: false, error: "الشهر يجب أن يكون بين 01 و 12" };
  }

  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;
  const fullYear = 2000 + yy;

  if (fullYear < currentYear || (fullYear === currentYear && mm < currentMonth)) {
    return { valid: false, error: "البطاقة منتهية الصلاحية" };
  }

  if (fullYear > currentYear + 25) {
    return { valid: false, error: "سنة الانتهاء غير صحيحة" };
  }

  return { valid: true, error: "" };
}

export function validateCvv(cardCvv: string): { valid: boolean; error: string } {
  const digits = normalizeDigits(cardCvv).replace(/\D/g, "");
  if (digits.length === 0) {
    return { valid: false, error: "" };
  }
  if (digits.length !== 3) {
    return { valid: false, error: "رمز الأمان (CVV) يجب أن يكون 3 أرقام" };
  }
  return { valid: true, error: "" };
}
