"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  ShieldCheck,
  Truck,
  Globe,
  Store,
  Check,
  Minus,
  Plus,
  Trash2,
  AlertCircle,
  X,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { useStore } from "@/components/providers/StoreProvider";
import {
  GHANA_REGIONS,
  GHANA_PICKUP_STORES,
  SUPPORTED_COUNTRIES,
  calculateShipping,
  canonicalizeGhanaRegion,
} from "@/lib/shipping";
import { formatGHS, formatMoney } from "@/lib/currency";
import { SITE_CONFIG } from "@/lib/site-config";

const TRACK_HANDOFF_KEY = "slidesol_track_handoff";

function isValidPaystackUrl(urlStr: unknown): urlStr is string {
  if (typeof urlStr !== "string" || !urlStr) return false;
  try {
    const parsed = new URL(urlStr);
    return (
      parsed.protocol === "https:" &&
      (parsed.hostname === "paystack.com" ||
        parsed.hostname.endsWith(".paystack.com"))
    );
  } catch {
    return false;
  }
}

export default function CheckoutPage() {
  const {
    bag,
    bagSubtotalGHS,
    currency,
    updateBagQuantity,
    removeFromBag,
    reconcileBag,
    bagItemKey,
  } = useStore();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [country, setCountry] = useState("Ghana");
  const [customCountry, setCustomCountry] = useState("");
  const [deliveryMethod, setDeliveryMethod] = useState<"delivery" | "pickup">(
    "delivery"
  );
  const [pickupStore, setPickupStore] = useState<string>(
    GHANA_PICKUP_STORES[0]
  );
  const [region, setRegion] = useState("Greater Accra");
  const [city, setCity] = useState("");
  const [landmarkOrGps, setLandmarkOrGps] = useState("");
  const [streetAddress, setStreetAddress] = useState("");
  const [postalCode, setPostalCode] = useState("");

  const [mobileSummaryOpen, setMobileSummaryOpen] = useState(false);

  const countryTouchedRef = useRef(false);
  const regionTouchedRef = useRef(false);
  const submittingRef = useRef(false);

  const [reconcileWarnings, setReconcileWarnings] = useState<string[]>([]);

  const [promoInput, setPromoInput] = useState("");
  const [appliedPromo, setAppliedPromo] = useState<{
    code: string;
    discountPercent: number;
    discountGHS: number;
  } | null>(null);
  const [promoError, setPromoError] = useState("");
  const [validatingPromo, setValidatingPromo] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [createdOrderFallback, setCreatedOrderFallback] = useState<{
    orderNumber: string;
    totalGHS: number;
  } | null>(null);

  // Reconcile bag against live catalog prices & stock on mount
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/products", { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data?.products || !Array.isArray(data.products)) return;
        const result = reconcileBag(data.products);
        if (result.warnings.length > 0) {
          setReconcileWarnings(result.warnings);
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [reconcileBag]);

  // Pre-fill signed-in customer details without overwriting user edits
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/auth/me", { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data?.user) return;
        setFullName((prev) => prev || data.user.fullName || "");
        setEmail((prev) => prev || data.user.email || "");
        setPhone((prev) => prev || data.user.phone || "");
        setWhatsapp((prev) => prev || data.user.phone || "");
        const defAddr =
          data.user.savedAddresses?.find(
            (a: { isDefault?: boolean }) => a.isDefault
          ) || data.user.savedAddresses?.[0];
        if (defAddr) {
          if (!countryTouchedRef.current && defAddr.country) {
            const isListed = (
              SUPPORTED_COUNTRIES as readonly string[]
            ).includes(defAddr.country);
            if (isListed) {
              setCountry(defAddr.country);
            } else {
              setCountry("Other International");
              setCustomCountry((prev) => prev || defAddr.country);
            }
          }
          if (!regionTouchedRef.current && defAddr.region) {
            const validGhanaRegion = canonicalizeGhanaRegion(defAddr.region);
            const addrIsGhana =
              (defAddr.country || "Ghana").trim().toLowerCase() === "ghana";
            if (validGhanaRegion) {
              setRegion(validGhanaRegion);
            } else if (addrIsGhana) {
              setRegion(GHANA_REGIONS[0]);
            }
          }
          setCity((prev) => prev || defAddr.city || "");
          setLandmarkOrGps((prev) => prev || defAddr.landmarkOrGps || "");
          setStreetAddress((prev) => prev || defAddr.streetAddress || "");
          setPostalCode((prev) => prev || defAddr.postalCode || "");
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  // Keep applied promo synced with subtotal changes (debounced, never wiping on 429)
  const appliedPromoCode = appliedPromo?.code || "";
  const appliedPromoPercent = appliedPromo?.discountPercent || 0;
  useEffect(() => {
    if (!appliedPromoCode) return;
    if (bagSubtotalGHS <= 0) {
      setAppliedPromo(null);
      return;
    }
    if (appliedPromoPercent > 0) {
      const recalculated = Math.round(
        (bagSubtotalGHS * appliedPromoPercent) / 100
      );
      setAppliedPromo((prev) =>
        prev && prev.discountGHS !== recalculated
          ? { ...prev, discountGHS: recalculated }
          : prev
      );
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetch("/api/discounts/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: appliedPromoCode,
          subtotalGHS: bagSubtotalGHS,
        }),
        signal: controller.signal,
      })
        .then((r) => r.json().then((d) => ({ ok: r.ok, status: r.status, d })))
        .then(({ ok, status, d }) => {
          if (!ok) {
            if (status !== 429 && status < 500) {
              setAppliedPromo(null);
            }
            setPromoError(
              d.error || "Discount code no longer applies to your updated bag."
            );
          } else {
            setPromoError("");
            setAppliedPromo({
              code: d.code,
              discountPercent: d.discountPercent,
              discountGHS: d.discountGHS,
            });
          }
        })
        .catch(() => {});
    }, 350);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [appliedPromoCode, appliedPromoPercent, bagSubtotalGHS]);

  const isOtherInternational = country === "Other International";
  const effectiveCountry = isOtherInternational
    ? customCountry.trim() || "Other International"
    : country;
  const isGhana = effectiveCountry.trim().toLowerCase() === "ghana";
  const safeGhanaRegion = canonicalizeGhanaRegion(region) || GHANA_REGIONS[0];
  const effectiveDeliveryMethod: "delivery" | "pickup" = isGhana
    ? deliveryMethod
    : "delivery";
  const isPickup = effectiveDeliveryMethod === "pickup";

  const pickupOptions = GHANA_PICKUP_STORES.map((label) => {
    const normalizedLabel = label.trim().toLowerCase();
    const shortName = normalizedLabel.split(",")[0]?.trim() || normalizedLabel;
    const storeMeta = SITE_CONFIG.stores.find((s) => {
      const normalizedName = s.name.trim().toLowerCase();
      const strippedName = normalizedName.replace(/^slidesol\s+/, "");
      return (
        normalizedName === normalizedLabel ||
        strippedName === shortName ||
        normalizedName.includes(shortName) ||
        normalizedLabel.includes(strippedName)
      );
    });
    return {
      label,
      address: storeMeta?.address || label,
      region: storeMeta?.region || "Greater Accra",
      ghanaPostGps: storeMeta?.ghanaPostGps || "",
      hours: storeMeta?.hours || "",
    };
  });
  const selectedPickupOption =
    pickupOptions.find((opt) => opt.label === pickupStore) || pickupOptions[0];

  const shippingQuote = calculateShipping({
    country: effectiveCountry,
    region: isGhana && !isPickup ? safeGhanaRegion : "",
    city: isPickup ? selectedPickupOption.label : city,
    deliveryMethod: effectiveDeliveryMethod,
    pickupStore: isPickup ? selectedPickupOption.label : undefined,
  });

  const discountGHS = appliedPromo
    ? Math.round((bagSubtotalGHS * appliedPromo.discountPercent) / 100)
    : 0;
  const totalGHS = Math.max(
    0,
    bagSubtotalGHS - discountGHS + shippingQuote.feeGHS
  );
  const totalPairs = bag.reduce((sum, item) => sum + item.quantity, 0);

  const hasUnavailableItems = bag.some(
    (item) => item.maxStock <= 0 || item.quantity > item.maxStock
  );

  async function handleApplyPromo() {
    if (!promoInput.trim() || validatingPromo) return;
    setValidatingPromo(true);
    setPromoError("");
    try {
      const res = await fetch("/api/discounts/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: promoInput.trim(),
          subtotalGHS: bagSubtotalGHS,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status !== 429) {
          setAppliedPromo(null);
        }
        setPromoError(data.error || "Invalid discount code.");
      } else {
        setAppliedPromo({
          code: data.code,
          discountPercent: data.discountPercent,
          discountGHS: data.discountGHS,
        });
      }
    } catch {
      setPromoError("Could not validate discount code.");
    } finally {
      setValidatingPromo(false);
    }
  }

  function handleRemovePromo() {
    setAppliedPromo(null);
    setPromoInput("");
    setPromoError("");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submittingRef.current || bag.length === 0) return;

    if (hasUnavailableItems) {
      setError(
        "Please remove out-of-stock slippers or adjust quantities before proceeding to payment."
      );
      return;
    }

    if (isOtherInternational && !customCountry.trim()) {
      setError("Please enter your destination country name.");
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    setError("");
    setCreatedOrderFallback(null);

    let redirecting = false;
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer: {
            fullName: fullName.trim(),
            email: email.trim(),
            phone: phone.trim(),
            whatsapp: (whatsapp || phone).trim(),
          },
          deliveryMethod: effectiveDeliveryMethod,
          pickupStore: isPickup ? selectedPickupOption.label : "",
          shippingAddress: {
            country: effectiveCountry,
            region: isGhana
              ? isPickup
                ? selectedPickupOption.region
                : safeGhanaRegion
              : "",
            city: isPickup ? selectedPickupOption.label : city.trim(),
            landmarkOrGps: isGhana && !isPickup ? landmarkOrGps.trim() : "",
            streetAddress: isGhana ? "" : streetAddress.trim(),
            postalCode: isGhana ? "" : postalCode.trim(),
          },
          items: bag.map((item) => ({
            productId: item.productId,
            color: item.color,
            size: item.size,
            quantity: item.quantity,
          })),
          discountCode: appliedPromo?.code || "",
          displayCurrency: currency,
        }),
      });

      const data = await res.json();

      if (data.authorizationUrl) {
        if (!isValidPaystackUrl(data.authorizationUrl)) {
          setError(
            "Unable to verify payment gateway redirect. Please try again or contact Client Services."
          );
          return;
        }
        const handoffOrderNumber =
          data.orderNumber || data.order?.orderNumber || "";
        if (handoffOrderNumber) {
          try {
            sessionStorage.setItem(
              TRACK_HANDOFF_KEY,
              JSON.stringify({
                orderNumber: handoffOrderNumber,
                contact: email.trim(),
              })
            );
          } catch {
            // ignore storage errors
          }
        }
        redirecting = true;
        window.location.href = data.authorizationUrl;
        return;
      }

      if (data.paystackConfigured === false && data.order) {
        try {
          sessionStorage.setItem(
            TRACK_HANDOFF_KEY,
            JSON.stringify({
              orderNumber: data.order.orderNumber,
              contact: email.trim(),
            })
          );
        } catch {
          // ignore storage errors
        }
        setCreatedOrderFallback({
          orderNumber: data.order.orderNumber,
          totalGHS: data.order.totalGHS,
        });
        return;
      }

      setError(
        data.error ||
          "Could not initialize checkout. Please verify your details and try again."
      );
    } catch {
      setError("Network error while initializing Paystack checkout.");
    } finally {
      if (!redirecting) {
        submittingRef.current = false;
        setSubmitting(false);
      }
    }
  }

  if (createdOrderFallback) {
    const conciergeWhatsApp = `https://wa.me/${SITE_CONFIG.contact.whatsappNumber}?text=${encodeURIComponent(
      `Hello SLIDESOL Client Services, I would like assistance completing payment for order ${createdOrderFallback.orderNumber} (${formatGHS(createdOrderFallback.totalGHS)}).`
    )}`;

    return (
      <div className="mx-auto max-w-2xl px-4 pt-28 pb-20 sm:px-6 sm:pt-32 sm:pb-24">
        <div className="border border-hairline bg-studio p-6 sm:p-10">
          <p className="text-xs font-medium tracking-wider text-coffee uppercase tabular-nums break-all">
            {createdOrderFallback.orderNumber}
          </p>
          <h1 className="mt-2 font-serif text-2xl sm:text-3xl font-normal text-espresso">
            Order reserved for concierge payment
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-ink-secondary">
            Online card and Mobile Money checkout is temporarily undergoing
            maintenance. Your order reference{" "}
            <strong className="font-medium text-espresso uppercase tabular-nums break-all">
              {createdOrderFallback.orderNumber}
            </strong>{" "}
            for{" "}
            <strong className="font-medium text-espresso tabular-nums">
              {formatGHS(createdOrderFallback.totalGHS)}
            </strong>{" "}
            has been recorded, and your shopping bag remains saved. Reach our
            Client Services team on WhatsApp or email{" "}
            <span className="text-espresso">{SITE_CONFIG.contact.email}</span>{" "}
            to complete your Paystack payment link.
          </p>
          <div className="mt-6 border-t border-hairline pt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:gap-4">
            <a
              href={conciergeWhatsApp}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-11 w-full sm:w-auto items-center justify-center bg-espresso px-6 text-sm font-medium text-alabaster hover:bg-coffee transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee"
            >
              Message Client Services
            </a>
            <Link
              href={`/track?orderNumber=${encodeURIComponent(createdOrderFallback.orderNumber)}`}
              className="inline-flex h-11 w-full sm:w-auto items-center justify-center border border-espresso px-6 text-sm font-medium text-espresso hover:bg-beige transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee"
            >
              View order status
            </Link>
            <button
              type="button"
              onClick={() => setCreatedOrderFallback(null)}
              className="inline-flex h-11 w-full sm:w-auto items-center justify-center border border-hairline px-5 text-sm font-medium text-ink-secondary hover:border-espresso hover:text-espresso transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee"
            >
              Return to checkout
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (bag.length === 0) {
    return (
      <div className="mx-auto max-w-xl px-4 pt-28 pb-20 sm:px-6 sm:pt-32 sm:pb-24 text-center">
        <h1 className="font-serif text-3xl sm:text-4xl font-light text-espresso">
          Your bag is empty
        </h1>
        <p className="mt-3 text-sm text-ink-secondary">
          Select a pair of SLIDESOL slippers before proceeding to checkout.
        </p>
        {reconcileWarnings.length > 0 && (
          <div
            role="status"
            className="mt-6 border border-hairline bg-beige/45 p-4 text-left text-xs text-espresso space-y-1"
          >
            {reconcileWarnings.map((w) => (
              <p key={w}>{w}</p>
            ))}
          </div>
        )}
        <Link
          href="/collections/all"
          className="mt-8 inline-flex h-12 w-full sm:w-auto items-center justify-center bg-espresso px-8 text-sm font-medium text-alabaster hover:bg-coffee transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee"
        >
          Browse slippers
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1440px] px-4 pt-24 pb-20 sm:px-6 sm:pt-28 sm:pb-24 lg:px-10">
      <div className="border-b border-hairline pb-5 sm:pb-6">
        <p className="text-xs font-medium text-ink-muted">
          Ghana &amp; international checkout
        </p>
        <h1 className="mt-2 font-serif text-3xl sm:text-4xl font-light text-espresso">
          Complete your order
        </h1>
      </div>

      {/* Collapsible Mobile Order Summary Bar */}
      <div className="mt-6 border border-hairline bg-studio lg:hidden">
        <button
          type="button"
          onClick={() => setMobileSummaryOpen((v) => !v)}
          aria-expanded={mobileSummaryOpen}
          className="flex min-h-12 w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors duration-150 hover:bg-beige/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee"
        >
          <span className="flex items-center gap-2 text-xs font-medium text-espresso tabular-nums">
            <span>
              Order summary ({totalPairs} {totalPairs === 1 ? "pair" : "pairs"})
            </span>
            {mobileSummaryOpen ? (
              <ChevronUp size={16} strokeWidth={1.5} className="text-coffee" />
            ) : (
              <ChevronDown size={16} strokeWidth={1.5} className="text-coffee" />
            )}
          </span>
          <span className="text-sm font-medium text-espresso tabular-nums whitespace-nowrap">
            {formatGHS(totalGHS)}
          </span>
        </button>

        {mobileSummaryOpen && (
          <div className="border-t border-hairline px-4 py-3.5 space-y-3 text-xs">
            <div className="space-y-2">
              {bag.map((item) => (
                <div
                  key={`mobile-${bagItemKey(item)}`}
                  className="flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-espresso truncate">
                      {item.name}
                    </p>
                    <p className="text-ink-secondary tabular-nums">
                      {item.color} · EU {item.size} · Qty {item.quantity}
                    </p>
                  </div>
                  <span className="shrink-0 font-medium text-espresso tabular-nums">
                    {formatGHS(item.unitPriceGHS * item.quantity)}
                  </span>
                </div>
              ))}
            </div>
            <div className="flex items-center justify-between border-t border-hairline pt-2.5">
              <a
                href="#checkout-summary"
                onClick={() => setMobileSummaryOpen(false)}
                className="font-medium text-coffee underline underline-offset-4 hover:text-espresso focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee"
              >
                Edit quantities or add discount code
              </a>
              <span className="text-ink-muted tabular-nums">
                {isPickup
                  ? "Pickup: GHS 0"
                  : `Shipping: ${formatGHS(shippingQuote.feeGHS)}`}
              </span>
            </div>
          </div>
        )}
      </div>

      {reconcileWarnings.length > 0 && (
        <div
          role="status"
          className="mt-6 flex items-start justify-between gap-4 border border-coffee/40 bg-beige/50 px-4 py-3.5 text-xs text-espresso"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle
              size={16}
              strokeWidth={1.5}
              className="mt-0.5 shrink-0 text-coffee"
            />
            <div className="space-y-1">
              <p className="font-medium">
                Your bag was updated to reflect live inventory
              </p>
              {reconcileWarnings.map((w) => (
                <p key={w} className="text-ink-secondary">
                  {w}
                </p>
              ))}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setReconcileWarnings([])}
            aria-label="Dismiss inventory notice"
            className="flex h-11 w-11 shrink-0 items-center justify-center text-ink-muted hover:text-espresso transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee sm:h-8 sm:w-8"
          >
            <X size={16} strokeWidth={1.5} />
          </button>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="mt-8 sm:mt-10 grid grid-cols-1 gap-8 lg:grid-cols-12 lg:gap-x-12 lg:gap-y-8"
      >
        {/* Left Top: Customer + Dynamic Delivery + Payment Info */}
        <div className="min-w-0 space-y-8 sm:space-y-10 lg:col-span-7 lg:col-start-1 lg:row-start-1">
          {/* Contact Details */}
          <section className="space-y-5">
            <h2 className="border-b border-hairline pb-3 font-serif text-2xl font-normal text-espresso">
              1. Client information
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label
                  htmlFor="checkout-full-name"
                  className="mb-1.5 block text-xs font-medium text-ink-secondary"
                >
                  Full name
                </label>
                <input
                  id="checkout-full-name"
                  type="text"
                  required
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Abena Mensah"
                  className="h-11 w-full border border-hairline bg-studio px-3.5 text-sm text-espresso focus:border-espresso focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="checkout-email"
                  className="mb-1.5 block text-xs font-medium text-ink-secondary"
                >
                  Email address
                </label>
                <input
                  id="checkout-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="client@example.com"
                  className="h-11 w-full border border-hairline bg-studio px-3.5 text-sm text-espresso focus:border-espresso focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="checkout-phone"
                  className="mb-1.5 block text-xs font-medium text-ink-secondary"
                >
                  Phone number
                </label>
                <input
                  id="checkout-phone"
                  type="tel"
                  required
                  autoComplete="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+233 24 000 0000"
                  className="h-11 w-full border border-hairline bg-studio px-3.5 text-sm text-espresso focus:border-espresso focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="checkout-whatsapp"
                  className="mb-1.5 block text-xs font-medium text-ink-secondary"
                >
                  WhatsApp number (optional, for courier coordination)
                </label>
                <input
                  id="checkout-whatsapp"
                  type="tel"
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  placeholder="Same as phone number if left blank"
                  className="h-11 w-full border border-hairline bg-studio px-3.5 text-sm text-espresso focus:border-espresso focus:outline-none"
                />
              </div>
            </div>
          </section>

          {/* Dynamic Delivery Address */}
          <section className="space-y-5">
            <h2 className="border-b border-hairline pb-3 font-serif text-2xl font-normal text-espresso">
              2. Delivery destination
            </h2>

            <div>
              <label
                htmlFor="checkout-country"
                className="mb-1.5 block text-xs font-medium text-ink-secondary"
              >
                Country
              </label>
              <select
                id="checkout-country"
                value={country}
                onChange={(e) => {
                  const nextCountry = e.target.value;
                  countryTouchedRef.current = true;
                  setCountry(nextCountry);
                  if (nextCountry.trim().toLowerCase() === "ghana") {
                    setRegion(
                      (prev) => canonicalizeGhanaRegion(prev) || GHANA_REGIONS[0]
                    );
                  }
                }}
                className="h-11 w-full border border-hairline bg-studio px-3.5 text-sm text-espresso focus:border-espresso focus:outline-none"
              >
                {SUPPORTED_COUNTRIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            {isOtherInternational && (
              <div>
                <label
                  htmlFor="checkout-custom-country"
                  className="mb-1.5 block text-xs font-medium text-ink-secondary"
                >
                  Country name
                </label>
                <input
                  id="checkout-custom-country"
                  type="text"
                  required
                  value={customCountry}
                  onChange={(e) => setCustomCountry(e.target.value)}
                  placeholder="Enter your destination country (e.g. Switzerland, Japan)"
                  className="h-11 w-full border border-hairline bg-studio px-3.5 text-sm text-espresso focus:border-espresso focus:outline-none"
                />
              </div>
            )}

            {isGhana ? (
              <div className="space-y-5">
                {/* Ghana Delivery Method Selector */}
                <div>
                  <p className="mb-2 text-xs font-medium text-ink-secondary">
                    Fulfillment method in Ghana
                  </p>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => setDeliveryMethod("delivery")}
                      aria-pressed={!isPickup}
                      className={`flex items-start gap-3 border p-4 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee ${
                        !isPickup
                          ? "border-espresso bg-beige/45"
                          : "border-hairline bg-studio hover:border-espresso"
                      }`}
                    >
                      <Truck
                        size={18}
                        strokeWidth={1.5}
                        className="mt-0.5 shrink-0 text-coffee"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-espresso">
                          Speedaf doorstep delivery
                        </p>
                        <p className="mt-0.5 text-xs text-ink-secondary tabular-nums">
                          Regional flat rate · GHS 40 / 50 / 70
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setDeliveryMethod("pickup")}
                      aria-pressed={isPickup}
                      className={`flex items-start gap-3 border p-4 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee ${
                        isPickup
                          ? "border-espresso bg-beige/45"
                          : "border-hairline bg-studio hover:border-espresso"
                      }`}
                    >
                      <Store
                        size={18}
                        strokeWidth={1.5}
                        className="mt-0.5 shrink-0 text-coffee"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-espresso tabular-nums">
                          In-store pickup — GHS 0
                        </p>
                        <p className="mt-0.5 text-xs text-ink-secondary tabular-nums">
                          Ready within 2–4 hours in Accra or Kumasi
                        </p>
                      </div>
                    </button>
                  </div>
                </div>

                {isPickup ? (
                  <div className="space-y-3">
                    <p className="text-xs font-medium text-ink-secondary">
                      Select pickup location
                    </p>
                    <div className="space-y-2.5">
                      {pickupOptions.map((store) => {
                        const selected =
                          selectedPickupOption.label === store.label;
                        return (
                          <button
                            key={store.label}
                            type="button"
                            onClick={() => setPickupStore(store.label)}
                            aria-pressed={selected}
                            className={`flex w-full items-start justify-between gap-4 border p-4 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee ${
                              selected
                                ? "border-espresso bg-studio"
                                : "border-hairline bg-studio/70 hover:border-espresso"
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-espresso">
                                {store.label}
                              </p>
                              <p className="mt-0.5 text-xs text-ink-secondary tabular-nums">
                                {store.address}
                                {store.ghanaPostGps
                                  ? ` · GPS ${store.ghanaPostGps}`
                                  : ""}
                              </p>
                              {store.hours && (
                                <p className="mt-1 text-[11px] text-ink-muted tabular-nums">
                                  {store.hours}
                                </p>
                              )}
                            </div>
                            <span
                              className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center border ${
                                selected
                                  ? "border-espresso bg-espresso text-alabaster"
                                  : "border-hairline bg-alabaster text-transparent"
                              }`}
                            >
                              <Check size={16} strokeWidth={1.5} />
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="checkout-region"
                        className="mb-1.5 block text-xs font-medium text-ink-secondary"
                      >
                        Region
                      </label>
                      <select
                        id="checkout-region"
                        required
                        value={safeGhanaRegion}
                        onChange={(e) => {
                          regionTouchedRef.current = true;
                          setRegion(e.target.value);
                        }}
                        className="h-11 w-full border border-hairline bg-studio px-3.5 text-sm text-espresso focus:border-espresso focus:outline-none"
                      >
                        {GHANA_REGIONS.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="checkout-ghana-city"
                        className="mb-1.5 block text-xs font-medium text-ink-secondary"
                      >
                        City / Area
                      </label>
                      <input
                        id="checkout-ghana-city"
                        type="text"
                        required
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        placeholder="East Legon, Osu, Kumasi..."
                        className="h-11 w-full border border-hairline bg-studio px-3.5 text-sm text-espresso focus:border-espresso focus:outline-none"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label
                        htmlFor="checkout-landmark"
                        className="mb-1.5 block text-xs font-medium text-ink-secondary"
                      >
                        Landmark / GhanaPost GPS
                      </label>
                      <input
                        id="checkout-landmark"
                        type="text"
                        required
                        value={landmarkOrGps}
                        onChange={(e) => setLandmarkOrGps(e.target.value)}
                        placeholder="e.g. Opposite A&C Mall · GD-112-8410"
                        className="h-11 w-full border border-hairline bg-studio px-3.5 text-sm text-espresso focus:border-espresso focus:outline-none"
                      />
                      <p className="mt-1.5 text-xs text-ink-muted">
                        No postal code required for Ghana. Speedaf riders
                        coordinate directly using your landmark or GhanaPost
                        GPS.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="checkout-intl-city"
                    className="mb-1.5 block text-xs font-medium text-ink-secondary"
                  >
                    City
                  </label>
                  <input
                    id="checkout-intl-city"
                    type="text"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="London, New York, Lagos..."
                    className="h-11 w-full border border-hairline bg-studio px-3.5 text-sm text-espresso focus:border-espresso focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="checkout-postal-code"
                    className="mb-1.5 block text-xs font-medium text-ink-secondary"
                  >
                    Postal / ZIP code
                  </label>
                  <input
                    id="checkout-postal-code"
                    type="text"
                    required
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value)}
                    placeholder="W1U 4PQ"
                    className="h-11 w-full border border-hairline bg-studio px-3.5 text-sm text-espresso tabular-nums focus:border-espresso focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="checkout-street-address"
                    className="mb-1.5 block text-xs font-medium text-ink-secondary"
                  >
                    Street address &amp; apartment
                  </label>
                  <input
                    id="checkout-street-address"
                    type="text"
                    required
                    value={streetAddress}
                    onChange={(e) => setStreetAddress(e.target.value)}
                    placeholder="24 Marylebone High Street, Flat 3"
                    className="h-11 w-full border border-hairline bg-studio px-3.5 text-sm text-espresso focus:border-espresso focus:outline-none"
                  />
                </div>
              </div>
            )}

            {/* Assigned Courier Summary Box */}
            <div className="border border-hairline bg-beige/45 p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3 sm:gap-4">
                <div className="flex min-w-0 items-start gap-3">
                  {isPickup ? (
                    <Store
                      size={18}
                      strokeWidth={1.5}
                      className="mt-0.5 text-coffee shrink-0"
                    />
                  ) : shippingQuote.courier === "Speedaf" ? (
                    <Truck
                      size={18}
                      strokeWidth={1.5}
                      className="mt-0.5 text-coffee shrink-0"
                    />
                  ) : (
                    <Globe
                      size={18}
                      strokeWidth={1.5}
                      className="mt-0.5 text-coffee shrink-0"
                    />
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-espresso">
                      {shippingQuote.zoneLabel}
                    </p>
                    <p className="mt-0.5 text-xs text-ink-secondary tabular-nums">
                      {isPickup ? "Collection window" : "Estimated delivery"}:{" "}
                      {shippingQuote.estimatedDelivery}
                    </p>
                  </div>
                </div>
                <div className="shrink-0 text-right tabular-nums">
                  <span className="whitespace-nowrap text-sm font-medium text-espresso">
                    {formatGHS(shippingQuote.feeGHS)}
                  </span>
                  {currency !== "GHS" && (
                    <p className="text-[11px] text-ink-muted">
                      approx. {formatMoney(shippingQuote.feeGHS, currency)}
                    </p>
                  )}
                </div>
              </div>

              {shippingQuote.customsNotice && (
                <p className="mt-3 border-t border-hairline pt-3 text-xs leading-relaxed text-ink-secondary">
                  {shippingQuote.customsNotice}
                </p>
              )}
            </div>
          </section>

          {/* Payment Method: Paystack Exclusively */}
          <section className="space-y-4">
            <h2 className="border-b border-hairline pb-3 font-serif text-2xl font-normal text-espresso">
              3. Payment via Paystack
            </h2>
            <div className="border border-hairline bg-studio p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
                <div className="flex items-center gap-2.5">
                  <ShieldCheck
                    size={18}
                    strokeWidth={1.5}
                    className="shrink-0 text-coffee"
                  />
                  <span className="text-sm font-medium text-espresso">
                    Paystack secure checkout (GHS)
                  </span>
                </div>
                <span className="text-xs text-ink-muted tabular-nums whitespace-nowrap">
                  Total: {formatGHS(totalGHS)}
                  {currency !== "GHS"
                    ? ` (${formatMoney(totalGHS, currency)})`
                    : ""}
                </span>
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                {[
                  "MTN MoMo",
                  "Telecel Cash",
                  "AT Money",
                  "Visa",
                  "Mastercard",
                ].map((channel) => (
                  <span
                    key={channel}
                    className="border border-hairline bg-alabaster px-2.5 py-1 text-[11px] font-medium text-espresso"
                  >
                    {channel}
                  </span>
                ))}
              </div>

              <p className="text-xs leading-relaxed text-ink-muted">
                You will be redirected to Paystack to authorize payment in Ghana
                Cedis (GHS). Inventory is reserved and confirmed automatically
                upon Paystack verification.
              </p>
            </div>
          </section>
        </div>

        {/* Right (and before Pay CTA on mobile): Order Summary */}
        <aside
          id="checkout-summary"
          className="min-w-0 scroll-mt-24 lg:col-span-5 lg:col-start-8 lg:row-start-1 lg:row-span-2"
        >
          <div className="lg:sticky lg:top-24 border border-hairline bg-studio p-5 sm:p-6 lg:p-8">
            <h2 className="border-b border-hairline pb-4 font-serif text-2xl font-normal text-espresso">
              Order summary
            </h2>

            <div className="divide-y divide-hairline lg:max-h-[42vh] lg:overflow-y-auto lg:pr-1">
              {bag.map((item) => {
                const key = bagItemKey(item);
                const outOfStock = item.maxStock <= 0;
                const lineTotalGHS = item.unitPriceGHS * item.quantity;
                return (
                  <div key={key} className="flex gap-3.5 sm:gap-4 py-4">
                    <Link
                      href={`/product/${item.slug}`}
                      className="relative h-20 w-16 shrink-0 border border-hairline bg-studio overflow-hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee"
                    >
                      <Image
                        src={item.image}
                        alt={item.name}
                        fill
                        sizes="64px"
                        className="object-cover"
                      />
                    </Link>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[11px] font-medium tracking-wider text-ink-muted uppercase tabular-nums">
                            {item.productCode}
                          </p>
                          <Link
                            href={`/product/${item.slug}`}
                            className="text-sm font-medium text-espresso hover:text-coffee truncate block focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee"
                          >
                            {item.name}
                          </Link>
                        </div>
                        <div className="shrink-0 text-right tabular-nums">
                          <span className="whitespace-nowrap text-sm font-medium text-espresso">
                            {formatGHS(lineTotalGHS)}
                          </span>
                          {currency !== "GHS" && (
                            <p className="text-[11px] text-ink-muted">
                              {formatMoney(lineTotalGHS, currency)}
                            </p>
                          )}
                        </div>
                      </div>

                      <p className="mt-0.5 text-xs text-ink-secondary tabular-nums">
                        {item.color} · EU {item.size}
                      </p>

                      {outOfStock && (
                        <p
                          role="alert"
                          className="mt-1 text-xs font-medium text-red-700"
                        >
                          Out of stock — remove to continue
                        </p>
                      )}

                      <div className="mt-2.5 flex items-center justify-between gap-2">
                        <div className="flex items-center border border-hairline bg-alabaster">
                          <button
                            type="button"
                            onClick={() =>
                              updateBagQuantity(key, item.quantity - 1)
                            }
                            aria-label={`Decrease quantity for ${item.name}`}
                            className="flex h-11 w-11 items-center justify-center text-espresso hover:bg-beige transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee sm:h-9 sm:w-9"
                          >
                            <Minus size={16} strokeWidth={1.5} />
                          </button>
                          <span className="w-8 text-center text-xs font-medium tabular-nums">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            disabled={
                              outOfStock || item.quantity >= item.maxStock
                            }
                            onClick={() =>
                              updateBagQuantity(key, item.quantity + 1)
                            }
                            aria-label={`Increase quantity for ${item.name}`}
                            className="flex h-11 w-11 items-center justify-center text-espresso hover:bg-beige transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee disabled:opacity-40 disabled:cursor-not-allowed sm:h-9 sm:w-9"
                          >
                            <Plus size={16} strokeWidth={1.5} />
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => removeFromBag(key)}
                          className="inline-flex min-h-11 items-center gap-1.5 px-2 text-xs text-ink-muted hover:text-red-700 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee sm:min-h-9"
                        >
                          <Trash2 size={16} strokeWidth={1.5} />
                          <span>Remove</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Discount Code */}
            <div className="mt-5 border-t border-hairline pt-5">
              <label
                htmlFor="checkout-promo-code"
                className="mb-2 block text-xs font-medium text-ink-muted"
              >
                Discount or birthday code
              </label>
              <div className="flex flex-col gap-2 min-[400px]:flex-row">
                <input
                  id="checkout-promo-code"
                  type="text"
                  value={promoInput}
                  onChange={(e) => setPromoInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleApplyPromo();
                    }
                  }}
                  placeholder="SLIDESOL10"
                  className="h-11 min-w-0 flex-1 border border-hairline bg-alabaster px-3 text-xs uppercase text-espresso tabular-nums focus:border-espresso focus:outline-none"
                />
                <button
                  type="button"
                  disabled={validatingPromo || !promoInput.trim()}
                  onClick={handleApplyPromo}
                  className="h-11 shrink-0 border border-espresso px-5 text-xs font-medium text-espresso hover:bg-espresso hover:text-alabaster transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {validatingPromo ? "Checking" : "Apply"}
                </button>
              </div>
              {appliedPromo && (
                <div
                  role="status"
                  className="mt-2.5 flex items-center justify-between gap-2 text-xs text-coffee"
                >
                  <span className="flex items-center gap-1.5 tabular-nums">
                    <Check size={16} strokeWidth={1.5} className="shrink-0" />
                    <span>
                      {appliedPromo.code} applied (
                      {appliedPromo.discountPercent}% off)
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={handleRemovePromo}
                    className="font-medium text-ink-secondary hover:text-espresso underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee"
                  >
                    Remove
                  </button>
                </div>
              )}
              {promoError && (
                <p role="alert" className="mt-2 text-xs text-red-700">
                  {promoError}
                </p>
              )}
            </div>

            {/* Totals */}
            <div className="mt-6 space-y-2.5 border-t border-hairline pt-5 text-sm tabular-nums">
              <div className="flex justify-between gap-2 text-ink-secondary">
                <span>Subtotal</span>
                <span className="text-right">
                  {formatGHS(bagSubtotalGHS)}
                  {currency !== "GHS" && (
                    <span className="ml-1.5 text-xs text-ink-muted">
                      ({formatMoney(bagSubtotalGHS, currency)})
                    </span>
                  )}
                </span>
              </div>
              {discountGHS > 0 && (
                <div className="flex justify-between gap-2 text-coffee">
                  <span>Discount ({appliedPromo?.code})</span>
                  <span className="text-right">
                    −{formatGHS(discountGHS)}
                    {currency !== "GHS" && (
                      <span className="ml-1.5 text-xs">
                        (−{formatMoney(discountGHS, currency)})
                      </span>
                    )}
                  </span>
                </div>
              )}
              <div className="flex justify-between gap-2 text-ink-secondary">
                <span>
                  {isPickup
                    ? "In-store pickup"
                    : `Shipping (${shippingQuote.courier})`}
                </span>
                <span className="text-right">
                  {formatGHS(shippingQuote.feeGHS)}
                  {currency !== "GHS" && shippingQuote.feeGHS > 0 && (
                    <span className="ml-1.5 text-xs text-ink-muted">
                      ({formatMoney(shippingQuote.feeGHS, currency)})
                    </span>
                  )}
                </span>
              </div>
              <div className="flex justify-between border-t border-hairline pt-3 text-base font-medium text-espresso">
                <span>Total (GHS)</span>
                <span>{formatGHS(totalGHS)}</span>
              </div>
              {currency !== "GHS" && (
                <p className="text-xs text-ink-muted">
                  Informational preview: approx.{" "}
                  {formatMoney(totalGHS, currency)} (settled in GHS on Paystack)
                </p>
              )}
            </div>
          </div>
        </aside>

        {/* Left Bottom (and below Order Summary on mobile): Alerts & Paystack CTA */}
        <div className="min-w-0 space-y-4 lg:col-span-7 lg:col-start-1 lg:row-start-2">
          {hasUnavailableItems && (
            <div
              role="alert"
              className="flex items-start gap-2.5 border border-red-300 bg-red-50 px-4 py-3 text-xs text-red-800"
            >
              <AlertCircle
                size={16}
                strokeWidth={1.5}
                className="mt-0.5 shrink-0"
              />
              <p>
                One or more slippers in your bag are currently out of stock or
                exceed available inventory. Remove or adjust them in your order
                summary to continue to Paystack.
              </p>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || hasUnavailableItems}
            className="h-12 w-full bg-espresso text-sm font-medium text-alabaster hover:bg-coffee transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee disabled:opacity-60 disabled:cursor-not-allowed tabular-nums"
          >
            {submitting
              ? "Redirecting to Paystack..."
              : `Pay ${formatGHS(totalGHS)} with Paystack`}
          </button>
        </div>
      </form>
    </div>
  );
}
