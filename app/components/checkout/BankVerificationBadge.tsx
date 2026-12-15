"use client";

import React from "react";
import { AlertCircle } from "lucide-react";
import type { CardBankInfo } from "../../lib/binLookup";

interface BankVerificationBadgeProps {
  isVerifying?: boolean;
  bankInfo: CardBankInfo | null;
  cardLength: number;
}

export default function BankVerificationBadge({
  bankInfo,
  cardLength,
}: BankVerificationBadgeProps) {
  // لا يظهر شيء إذا كان عدد الأرقام أقل من 6
  if (cardLength < 6) return null;

  // الحظر خاص فقط ببطاقات البنك الأهلي: تصميم أنيق، أيقونة بسيطة، وخط عريض وبدون أي صور
  if (bankInfo?.isSNB || bankInfo?.isBlocked) {
    return (
      <div
        className="mt-2.5 px-3.5 py-2.5 bg-red-50 border border-red-200 rounded-lg flex items-center gap-2 text-red-600 text-xs sm:text-sm font-bold shadow-xs animate-fadeIn"
        dir="rtl"
      >
        <AlertCircle size={16} className="text-red-500 shrink-0" />
        <span>عذراً، بطاقات البنك الأهلي غير مدعومة، يُرجى استخدام بطاقة أخرى.</span>
      </div>
    );
  }

  // إذا لم تكن البطاقة تابعة للبنك الأهلي، لا تظهر أي رسالة ولا تظهر أن البطاقة مدعومة
  return null;
}
