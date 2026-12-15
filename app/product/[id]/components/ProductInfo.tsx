"use client";

import { useState } from "react";
import Image from "next/image";
import { IoCartOutline, IoShieldCheckmark, IoCarOutline, IoRemove, IoAdd, IoArrowBack, IoCheckmarkCircle } from "react-icons/io5";
import type { Product } from "../../../components/products/types";

function SAR({ className }: { className?: string }) {
  return (
    <Image
      src="/money-icon.webp"
      alt="ر.س"
      width={32}
      height={32}
      className={`inline-block align-middle ${className ?? ""}`}
    />
  );
}

const fmt = (n: number) => n.toLocaleString("en-US");
interface Props {
  product: Product;
  addedToCart: boolean;
  onAddToCart: (qty: number, variant?: { color?: string; storage?: string; price?: number; image?: string }) => void;
  onBuyNow: (qty: number, variant?: { color?: string; storage?: string; price?: number; image?: string }) => void;
  onVariantChange?: (images: string[]) => void;
}

export default function ProductInfo({ product, addedToCart, onAddToCart, onBuyNow, onVariantChange }: Props) {
  const variants = product.variants ?? [];
  const [colorIdx, setColorIdx] = useState(0);
  const [storage, setStorage] = useState(variants[0]?.defaultStorage ?? product.storage ?? "");
  const [qty, setQty] = useState(1);
  const variant = variants[colorIdx];
  const options = variant?.storageOptions ?? [];
  const selected = options.find((s) => s.storage?.trim() === storage?.trim()) ?? options[0];

  const directOriginal = product.originalPrice || product.price || 0;
  const directSale = product.salePrice && product.salePrice > 0 ? product.salePrice : null;

  // إذا في سعة مختارة، يستخدم سعرها المحدد للسعة
  let original: number;
  let sale: number | null = null;
  if (selected) {
    const selOriginal = selected.originalPrice || 0;
    const selSale = selected.salePrice || 0;

    if (selSale > 0 && selOriginal > 0 && selSale < selOriginal) {
      original = selOriginal;
      sale = selSale;
    } else {
      original = selOriginal > 0 ? selOriginal : selSale > 0 ? selSale : directOriginal;
      sale = null;
    }
  } else {
    original = directOriginal;
    sale = directSale;
  }
  const price = sale ?? original;
  const available = product.inStock !== false;
  const canInstall = price >= 1000;

  const currentVariantData = {
    color: variant?.color || product.color || "",
    storage: selected?.storage || storage || "",
    price,
    image: variant?.images?.[0] || product.images?.[0] || (product as { image?: string }).image || "",
  };

  return (
    <div className="product-info" dir="rtl" id="product-options">
      <div className="product-eyebrow">
        {product.brand?.toLowerCase().includes("apple") && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full" style={{ background: "#f5f5f7" }}>
            <Image src="/Apple_Logo_0.svg" alt="Apple" width={7} height={8} className="product-brand-logo" style={{ opacity: 0.8 }} />
          </span>
        )}
        <span className={available ? "stock-label" : ""}>{available ? "متوفر للطلب" : "غير متوفر حاليًا"}</span>
      </div>
      <h1>{variant?.name || product.name.replace(/^"|"$/g, "")}</h1>
      <div className="product-price"><span className="field-label">سعر الجهاز</span><div><strong>{fmt(price)}</strong> <SAR className="mb-0.5" />{original > price && <del>{fmt(original)} <SAR className="opacity-50 mb-0.5" /></del>}</div>{product.taxIncluded && <small>شامل ضريبة القيمة المضافة</small>}</div>

      {canInstall ? (
        <section className="installment-card" aria-label="التقسيط بسعر الكاش">
          <div className="installment-heading"><span className="installment-icon"><IoCheckmarkCircle size={22}/></span><div><h2>تقسيط بسعر الكاش</h2><p>على سنتين بدون فوائد</p></div></div>
          <div className="installment-numbers"><div><span>الدفعة الأولى</span><p><strong>1,000</strong> <SAR className="mb-0.5" /></p></div><div><span>المتبقي للتقسيط</span><p><strong>{fmt(Math.max(0, price - 1000))}</strong> <SAR className="mb-0.5" /></p></div></div>
          <div className="installment-foot"><span>نفس سعر الكاش</span><span>24 شهر · بدون فوائد</span></div>
        </section>
      ) : (
        <section className="installment-card" aria-label="الدفع الكامل">
          <div className="installment-heading"><span className="installment-icon"><IoCheckmarkCircle size={22}/></span><div><h2>الدفع الكامل</h2><p>متاح بسعر الكاش الفوري</p></div></div>
          <div className="installment-foot"><span>شحن سريع ومضمون</span><span>ضمان الجودة</span></div>
        </section>
      )}

      <div className="product-choices">
        <div className="choices-row">
          {variants.length > 0 && (
            <fieldset className="choices-field">
              <legend>اللون <span>— {variant?.color}</span></legend>
              <div className="color-options">
                {variants.map((v, i) => (
                  <button key={i} type="button" aria-label={v.color} aria-pressed={i === colorIdx} title={v.color}
                    className={i === colorIdx ? "color-option selected" : "color-option"}
                    onClick={() => {
                      setColorIdx(i);
                      const hasCurrentStorage = v.storageOptions?.some((s) => s.storage?.trim() === storage?.trim());
                      if (!hasCurrentStorage) {
                        setStorage(v.defaultStorage || v.storageOptions?.[0]?.storage || "");
                      }
                      onVariantChange?.(v.images);
                    }}>
                    <span style={{ background: v.colorCode }} />
                  </button>
                ))}
              </div>
            </fieldset>
          )}
          <fieldset className="choices-field quantity-field">
            <legend>الكمية</legend>
            <div className="quantity-control">
              <button type="button" aria-label="تقليل الكمية" disabled={qty === 1} onClick={() => setQty(Math.max(1, qty - 1))}><IoRemove /></button>
              <output>{qty}</output>
              <button type="button" aria-label="زيادة الكمية" onClick={() => setQty(qty + 1)}><IoAdd /></button>
            </div>
          </fieldset>
        </div>
        {options.length > 0
          ? <fieldset><legend>سعة التخزين</legend><div className="storage-options">{options.map((opt) => <button key={opt.storage} type="button" aria-pressed={selected?.storage === opt.storage} className={selected?.storage === opt.storage ? "selected" : ""} onClick={() => setStorage(opt.storage)}>{opt.storage}</button>)}</div></fieldset>
          : product.storage && <div className="single-storage"><span>سعة التخزين</span><strong>{product.storage}</strong></div>
        }
      </div>

      <div className="purchase-actions">
        <button type="button" disabled={!available} className="primary-purchase" onClick={() => onBuyNow(qty, currentVariantData)}>
          {canInstall ? "اطلبه بالتقسيط" : "شراء الآن"} <IoArrowBack size={19}/>
        </button>
        <button type="button" disabled={!available} className="secondary-purchase" onClick={() => onAddToCart(qty, currentVariantData)}><IoCartOutline size={20}/>{addedToCart ? "تمت الإضافة للسلة ✓" : "أضف إلى السلة"}</button>
      </div>
      <div className="product-assurances">{product.freeDelivery && <span><IoCarOutline size={19}/>شحن مجاني{product.deliveryTime ? ` · ${product.deliveryTime}` : ""}</span>}{product.warrantyYears > 0 && <span><IoShieldCheckmark size={18}/>ضمان {product.warrantyYears === 1 ? "سنة" : product.warrantyYears === 2 ? "سنتين" : `${product.warrantyYears} سنوات`}</span>}</div>
      {!!product.installment?.conditions?.length && canInstall && <details className="installment-conditions"><summary>شروط وتفاصيل التقسيط</summary><ul>{product.installment.conditions.map((condition, i) => <li key={i}>{condition}</li>)}</ul><p>يتم تفعيل التقسيط بعد مراجعة البيانات والموافقة.</p></details>}
    </div>
  );
}

