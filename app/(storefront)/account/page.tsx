"use client";

import React, {
  Suspense,
  useEffect,
  useState,
  useCallback,
  useRef,
} from "react";
import Link from "next/link";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import {
  Gift,
  Package,
  MapPin,
  Heart,
  RotateCcw,
  User as UserIcon,
  Trash2,
  Copy,
  Check,
  Lock,
  Download,
} from "lucide-react";
import { useStore } from "@/components/providers/StoreProvider";
import {
  isClerkConfiguredClient,
  ClerkSignInBox,
  ClerkSignUpBox,
  ClerkSignOutButton,
} from "@/components/providers/ClerkWrapper";
import { formatGHS, formatMoney } from "@/lib/currency";
import { safeFetchJson } from "@/lib/http";
import { GHANA_REGIONS, SUPPORTED_COUNTRIES } from "@/lib/shipping";
import type { SerializedProduct } from "@/lib/catalog-service";

const TRACK_HANDOFF_KEY = "slidesol_track_handoff";
const EU_SIZES = ["37", "38", "39", "40", "41", "42", "43", "44", "45"];
const VALID_TABS = ["orders", "addresses", "wishlist", "returns", "profile"];
const IS_DEV = process.env.NODE_ENV === "development";

function getDaysInMonth(monthStr: string): number {
  const m = Number(monthStr);
  if (!Number.isInteger(m) || m < 1 || m > 12) return 31;
  if (m === 2) return 29;
  if (m === 4 || m === 6 || m === 9 || m === 11) return 30;
  return 31;
}

function formatDate(value?: string): string {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

interface AccountUser {
  _id?: string;
  id?: string;
  fullName: string;
  email: string;
  phone: string;
  birthday?: { month: number; day: number };
  birthdayLocked?: boolean;
  wishlist: SerializedProduct[];
  savedAddresses: {
    _id: string;
    label: string;
    country: string;
    region?: string;
    city: string;
    landmarkOrGps?: string;
    streetAddress?: string;
    postalCode?: string;
    isDefault: boolean;
  }[];
  role: "customer" | "admin";
}

interface OrderRecord {
  orderNumber: string;
  courier: string;
  deliveryMethod?: "delivery" | "pickup";
  pickupStore?: string;
  trackingNumber: string;
  createdAt: string;
  pricing: { totalGHS: number };
  payment: { status: string };
  trackingTimeline: { stage: string; completed: boolean }[];
}

interface ReturnRecord {
  _id: string;
  orderNumber: string;
  type: "Return" | "Exchange";
  reason: string;
  status: string;
  createdAt: string;
  items?: {
    productCode?: string;
    name?: string;
    size?: string;
    requestedSize?: string;
  }[];
}

function AccountContent() {
  const sp = useSearchParams();
  const queryTab = sp.get("tab");
  const queryOrder = sp.get("order");
  const clerkConfigured = isClerkConfiguredClient();
  const {
    currency,
    wishlist: localWishlistIds,
    toggleWishlist,
    refreshAuthAndSyncWishlist,
  } = useStore();

  const initialTab =
    queryTab && VALID_TABS.includes(queryTab) ? queryTab : "orders";
  const [tab, setTab] = useState(initialTab);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<AccountUser | null>(null);
  const [birthdayBenefit, setBirthdayBenefit] = useState<{
    eligible: boolean;
    code: string | null;
    used: boolean;
  }>({ eligible: false, code: null, used: false });
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [returns, setReturns] = useState<ReturnRecord[]>([]);

  // Tab refs for mobile scrollIntoView
  const tabButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  // Guest wishlist catalog resolution
  const [guestCatalog, setGuestCatalog] = useState<SerializedProduct[]>([]);
  const [loadingGuestWishlist, setLoadingGuestWishlist] = useState(false);

  // Auth form fields
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [bdayMonth, setBdayMonth] = useState("");
  const [bdayDay, setBdayDay] = useState("");
  const [authError, setAuthError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [forgotMode, setForgotMode] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotSending, setForgotSending] = useState(false);
  const [forgotNotice, setForgotNotice] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);

  // Birthday claim & copy state
  const [claimingBirthday, setClaimingBirthday] = useState(false);
  const [birthdayError, setBirthdayError] = useState("");
  const [copiedBirthdayCode, setCopiedBirthdayCode] = useState(false);

  // Profile / Birthday editor state
  const [profileName, setProfileName] = useState("");
  const [profilePhone, setProfilePhone] = useState("");
  const [profileBdayMonth, setProfileBdayMonth] = useState("");
  const [profileBdayDay, setProfileBdayDay] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState("");
  const [profileError, setProfileError] = useState("");

  // Data & privacy state
  const [exportingData, setExportingData] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteConfirmInput, setDeleteConfirmInput] = useState("");
  const [deletingData, setDeletingData] = useState(false);
  const [privacyNotice, setPrivacyNotice] = useState("");
  const [privacyError, setPrivacyError] = useState("");

  // Return form
  const [retOrderNumber, setRetOrderNumber] = useState("");
  const [retUseManualOrder, setRetUseManualOrder] = useState(false);
  const [retType, setRetType] = useState<"Return" | "Exchange">("Exchange");
  const [retRequestedSize, setRetRequestedSize] = useState("");
  const [retReason, setRetReason] = useState("");
  const [retNotice, setRetNotice] = useState("");
  const [retError, setRetError] = useState("");
  const [submittingReturn, setSubmittingReturn] = useState(false);

  // Address form
  const [addrLabel, setAddrLabel] = useState("");
  const [addrCountry, setAddrCountry] = useState("Ghana");
  const [addrCustomCountry, setAddrCustomCountry] = useState("");
  const [addrRegion, setAddrRegion] = useState("Greater Accra");
  const [addrCity, setAddrCity] = useState("");
  const [addrLandmark, setAddrLandmark] = useState("");
  const [addrStreet, setAddrStreet] = useState("");
  const [addrPostal, setAddrPostal] = useState("");
  const [savingAddress, setSavingAddress] = useState(false);
  const [removingAddressId, setRemovingAddressId] = useState<string | null>(
    null
  );
  const [confirmDeleteAddressId, setConfirmDeleteAddressId] = useState<
    string | null
  >(null);
  const [settingDefaultAddressId, setSettingDefaultAddressId] = useState<
    string | null
  >(null);
  const [addrError, setAddrError] = useState("");
  const [addrNotice, setAddrNotice] = useState("");

  // Sync tab when URL query param changes (e.g. clicking Header wishlist heart while on /account)
  useEffect(() => {
    if (queryTab && VALID_TABS.includes(queryTab)) {
      setTab(queryTab);
    }
  }, [queryTab]);

  // Scroll active tab into view on mobile when deep-linked or changed
  useEffect(() => {
    const el = tabButtonRefs.current[tab];
    if (el && typeof el.scrollIntoView === "function") {
      el.scrollIntoView({
        behavior: "smooth",
        inline: "center",
        block: "nearest",
      });
    }
  }, [tab, user]);

  // Pre-fill Return/Exchange order number when ?order=SLD-... is provided
  useEffect(() => {
    if (queryOrder && queryOrder.trim()) {
      setRetOrderNumber(queryOrder.trim().toUpperCase());
    }
  }, [queryOrder]);

  function handleSelectTab(nextTab: string) {
    setTab(nextTab);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set("tab", nextTab);
      window.history.replaceState(null, "", url.pathname + url.search);
    } catch {
      // ignore history errors
    }
  }

  const loadAccount = useCallback(async () => {
    setLoading(true);
    try {
      const { ok, data } = await safeFetchJson<{
        authenticated?: boolean;
        user?: AccountUser;
        birthdayBenefit?: {
          eligible: boolean;
          code: string | null;
          used: boolean;
        };
      }>("/api/account/profile");
      if (!ok || !data?.authenticated || !data.user) {
        setUser(null);
        setLoading(false);
        return;
      }
      setUser(data.user);
      setProfileName(data.user.fullName || "");
      setProfilePhone(data.user.phone || "");
      setProfileBdayMonth(
        data.user.birthday?.month ? String(data.user.birthday.month) : ""
      );
      setProfileBdayDay(
        data.user.birthday?.day ? String(data.user.birthday.day) : ""
      );
      setBirthdayBenefit(
        data.birthdayBenefit || { eligible: false, code: null, used: false }
      );

      const [ordersResult, returnsResult] = await Promise.all([
        safeFetchJson<{ orders?: OrderRecord[] }>("/api/orders"),
        safeFetchJson<{ returns?: ReturnRecord[] }>("/api/returns"),
      ]);
      if (ordersResult.ok) {
        const loadedOrders: OrderRecord[] = ordersResult.data?.orders || [];
        setOrders(loadedOrders);
        if (loadedOrders[0]?.orderNumber) {
          setRetOrderNumber((prev) => prev || loadedOrders[0].orderNumber);
        }
      }
      if (returnsResult.ok) {
        setReturns(returnsResult.data?.returns || []);
      }
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAccount();
  }, [loadAccount]);

  // Fetch products to render guest wishlist cleanly before sign-in
  useEffect(() => {
    if (user || localWishlistIds.length === 0) return;
    const controller = new AbortController();
    setLoadingGuestWishlist(true);
    safeFetchJson<{ products?: SerializedProduct[] }>("/api/products", {
      signal: controller.signal,
    })
      .then(({ ok, data }) => {
        if (ok && Array.isArray(data?.products)) {
          setGuestCatalog(data.products);
        }
      })
      .finally(() => setLoadingGuestWishlist(false));
    return () => controller.abort();
  }, [user, localWishlistIds.length]);

  const guestWishlistedProducts = guestCatalog.filter((p) =>
    localWishlistIds.includes(p._id)
  );

  async function handleAuthSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setAuthError("");

    if (authMode === "register" && (bdayMonth || bdayDay)) {
      const m = Number(bdayMonth);
      const d = Number(bdayDay);
      const maxDay = getDaysInMonth(bdayMonth);
      if (!m || !d || d < 1 || d > maxDay) {
        setAuthError(
          `Please enter a valid birthday day between 1 and ${maxDay} for the selected month.`
        );
        return;
      }
    }

    setSubmitting(true);
    try {
      const endpoint =
        authMode === "login" ? "/api/auth/login" : "/api/auth/register";
      const payload =
        authMode === "login"
          ? { email, password }
          : {
              fullName,
              email,
              password,
              phone,
              birthdayMonth: bdayMonth ? Number(bdayMonth) : undefined,
              birthdayDay: bdayDay ? Number(bdayDay) : undefined,
            };

      const { ok, data, error: fetchError } = await safeFetchJson<{
        error?: string;
      }>(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!ok) {
        setAuthError(data?.error || fetchError || "Authentication failed.");
      } else {
        await refreshAuthAndSyncWishlist();
        await loadAccount();
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleForgotPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!forgotEmail.trim() || forgotSending) return;
    setForgotSending(true);
    setForgotNotice(null);
    const { ok, data, error: fetchError } = await safeFetchJson<{
      message?: string;
      error?: string;
    }>("/api/auth/forgot-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: forgotEmail.trim() }),
    });
    if (!ok) {
      setForgotNotice({
        type: "error",
        text: data?.error || fetchError || "Unable to send reset link.",
      });
    } else {
      setForgotNotice({
        type: "ok",
        text: data?.message || "Password reset link sent.",
      });
    }
    setForgotSending(false);
  }

  async function handleLocalSignOutCleanup() {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // ignore network error on sign out
    }
    await refreshAuthAndSyncWishlist({ signedOut: true });
    setUser(null);
    setOrders([]);
    setReturns([]);
  }

  async function handleClaimBirthday() {
    if (claimingBirthday) return;
    setClaimingBirthday(true);
    setBirthdayError("");
    const { ok, data, error: fetchError } = await safeFetchJson<{
      error?: string;
    }>("/api/account/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "claim_birthday_code" }),
    });
    if (!ok) {
      setBirthdayError(
        data?.error || fetchError || "Could not claim birthday code."
      );
    } else {
      await loadAccount();
    }
    setClaimingBirthday(false);
  }

  async function handleCopyBirthdayCode(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedBirthdayCode(true);
      setTimeout(() => setCopiedBirthdayCode(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  }

  const trimmedCustomCountry = addrCustomCountry.trim();
  const isAddrOtherIntl = addrCountry === "Other International";
  const isAddrGhana =
    addrCountry === "Ghana" ||
    (isAddrOtherIntl && trimmedCustomCountry.toLowerCase() === "ghana");

  async function handleAddAddress(e: React.FormEvent) {
    e.preventDefault();
    if (savingAddress) return;
    setAddrError("");
    setAddrNotice("");

    const finalCountry = isAddrGhana
      ? "Ghana"
      : isAddrOtherIntl
        ? trimmedCustomCountry
        : addrCountry;
    if (!finalCountry) {
      setAddrError("Please enter your country name.");
      return;
    }

    setSavingAddress(true);
    const { ok, data, error: fetchError } = await safeFetchJson<{
      error?: string;
    }>("/api/account/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "add_address",
        address: {
          label: addrLabel.trim() || "Primary Address",
          country: finalCountry,
          region: isAddrGhana ? addrRegion : "",
          city: addrCity.trim(),
          landmarkOrGps: isAddrGhana ? addrLandmark.trim() : "",
          streetAddress: isAddrGhana ? "" : addrStreet.trim(),
          postalCode: isAddrGhana ? "" : addrPostal.trim(),
          isDefault: true,
        },
      }),
    });
    if (!ok) {
      setAddrError(
        data?.error || fetchError || "Could not save delivery address."
      );
    } else {
      setAddrLabel("");
      setAddrCustomCountry("");
      setAddrCity("");
      setAddrLandmark("");
      setAddrStreet("");
      setAddrPostal("");
      setAddrNotice("Delivery address saved.");
      await loadAccount();
    }
    setSavingAddress(false);
  }

  async function handleSetDefaultAddress(addressId: string) {
    if (settingDefaultAddressId) return;
    setSettingDefaultAddressId(addressId);
    setAddrError("");
    setAddrNotice("");
    const { ok, data, error: fetchError } = await safeFetchJson<{
      error?: string;
    }>("/api/account/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "set_default_address", addressId }),
    });
    if (!ok) {
      setAddrError(
        data?.error || fetchError || "Could not update default address."
      );
    } else {
      setAddrNotice("Default delivery address updated.");
      await loadAccount();
    }
    setSettingDefaultAddressId(null);
  }

  async function handleRemoveAddress(addressId: string) {
    if (removingAddressId) return;
    setRemovingAddressId(addressId);
    setConfirmDeleteAddressId(null);
    setAddrError("");
    setAddrNotice("");
    const { ok, data, error: fetchError } = await safeFetchJson<{
      error?: string;
    }>("/api/account/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "remove_address", addressId }),
    });
    if (!ok) {
      setAddrError(data?.error || fetchError || "Could not delete address.");
    } else {
      setAddrNotice("Address removed.");
      await loadAccount();
    }
    setRemovingAddressId(null);
  }

  async function handleProfileUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (savingProfile || !user) return;
    setProfileError("");
    setProfileNotice("");

    const birthdayLockedNow = Boolean(
      user.birthdayLocked || (user.birthday?.month && user.birthday?.day)
    );

    const payload: Record<string, unknown> = {
      fullName: profileName.trim(),
      phone: profilePhone.trim(),
    };

    if (!birthdayLockedNow && (profileBdayMonth || profileBdayDay)) {
      const m = Number(profileBdayMonth);
      const d = Number(profileBdayDay);
      const maxDay = getDaysInMonth(profileBdayMonth);
      if (!m || !d || d < 1 || d > maxDay) {
        setProfileError(
          `Please enter a valid day between 1 and ${maxDay} for the selected month.`
        );
        return;
      }
      payload.birthday = { month: m, day: d };
    }

    setSavingProfile(true);
    const { ok, data, error: fetchError } = await safeFetchJson<{
      error?: string;
    }>("/api/account/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!ok) {
      setProfileError(
        data?.error || fetchError || "Could not update profile."
      );
    } else {
      setProfileNotice("Profile details updated.");
      await loadAccount();
    }
    setSavingProfile(false);
  }

  async function handleDownloadMyData() {
    if (exportingData) return;
    setExportingData(true);
    setPrivacyError("");
    setPrivacyNotice("");
    try {
      const response = await fetch("/api/account/export", {
        method: "GET",
        cache: "no-store",
      });
      if (!response.ok) {
        let message = "Could not export your data right now.";
        try {
          const errJson = (await response.json()) as { error?: string };
          if (errJson?.error) message = errJson.error;
        } catch {
          // ignore non-JSON error body
        }
        setPrivacyError(message);
        return;
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "slidesol-my-data.json";
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      setPrivacyNotice("Your data export has been downloaded.");
    } catch {
      setPrivacyError("Could not export your data right now.");
    } finally {
      setExportingData(false);
    }
  }

  async function handleDeleteMyData(e: React.FormEvent) {
    e.preventDefault();
    if (deletingData) return;
    setPrivacyError("");
    setPrivacyNotice("");

    if (deleteConfirmInput.trim() !== "DELETE") {
      setPrivacyError("Type DELETE in uppercase to confirm.");
      return;
    }

    setDeletingData(true);
    const { ok, data, error: fetchError } = await safeFetchJson<{
      ok?: boolean;
      message?: string;
      error?: string;
    }>("/api/account/delete", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirm: "DELETE" }),
    });

    if (!ok) {
      setPrivacyError(
        data?.error || fetchError || "Could not anonymize your data right now."
      );
    } else {
      setShowDeleteConfirm(false);
      setDeleteConfirmInput("");
      setPrivacyNotice(
        data?.message || "Your SLIDESOL profile data has been anonymized."
      );
      setProfileName("Deleted Client");
      setProfilePhone("");
      setProfileBdayMonth("");
      setProfileBdayDay("");
      setUser((prev) =>
        prev
          ? {
              ...prev,
              fullName: "Deleted Client",
              phone: "",
              savedAddresses: [],
              wishlist: [],
              birthday: undefined,
              birthdayLocked: false,
            }
          : prev
      );
    }
    setDeletingData(false);
  }

  async function handleReturnSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submittingReturn) return;
    setRetNotice("");
    setRetError("");

    if (retType === "Exchange" && !retRequestedSize) {
      setRetError("Please select your preferred EU size for an exchange.");
      return;
    }

    setSubmittingReturn(true);
    const { ok, data, error: fetchError } = await safeFetchJson<{
      error?: string;
    }>("/api/returns", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        orderNumber: retOrderNumber.trim(),
        type: retType,
        requestedSize: retType === "Exchange" ? retRequestedSize : "",
        reason: retReason.trim(),
      }),
    });
    if (!ok) {
      setRetError(data?.error || fetchError || "Could not submit request.");
    } else {
      setRetReason("");
      setRetRequestedSize("");
      setRetNotice("Your request has been sent to our team.");
      await loadAccount();
    }
    setSubmittingReturn(false);
  }

  function handleRemoveSignedInWishlist(productId: string) {
    toggleWishlist(productId);
    setUser((prev) =>
      prev
        ? {
            ...prev,
            wishlist: prev.wishlist.filter((p) => p._id !== productId),
          }
        : prev
    );
  }

  function storeTrackHandoff(orderNumber: string, contactEmail: string) {
    try {
      sessionStorage.setItem(
        TRACK_HANDOFF_KEY,
        JSON.stringify({ orderNumber, contact: contactEmail })
      );
    } catch {
      // ignore storage errors
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-[1120px] px-6 pt-28 pb-20 sm:px-8 sm:pt-32 sm:pb-24 text-sm text-ink-secondary">
        Loading My SLIDESOL...
      </div>
    );
  }

  if (!user) {
    const showGuestWishlist = tab === "wishlist";
    const regMaxDay = getDaysInMonth(bdayMonth);

    return (
      <div className="mx-auto max-w-[1120px] px-6 pt-28 pb-20 sm:px-8 sm:pt-32 sm:pb-24">
        {showGuestWishlist && (
          <section className="mb-12 border-b border-hairline pb-12">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-xs font-medium text-ink-muted">
                  Saved on this device
                </p>
                <h1 className="mt-1 font-serif text-3xl sm:text-4xl font-light text-espresso tabular-nums">
                  Your wishlist ({localWishlistIds.length})
                </h1>
              </div>
              <p className="text-xs text-ink-secondary">
                Sign in below to sync across devices.
              </p>
            </div>

            {localWishlistIds.length === 0 ? (
              <div className="mt-6 border border-hairline bg-studio p-6 sm:p-8 text-sm text-ink-secondary">
                No slippers saved yet.{" "}
                <Link
                  href="/collections/all"
                  className="text-coffee underline underline-offset-4 hover:text-espresso"
                >
                  Explore collections
                </Link>
              </div>
            ) : loadingGuestWishlist ? (
              <p className="mt-6 text-sm text-ink-secondary">
                Loading saved slippers...
              </p>
            ) : guestWishlistedProducts.length === 0 ? (
              <p className="mt-6 text-sm text-ink-secondary">
                Your saved slippers are no longer available in the catalog.
              </p>
            ) : (
              <div className="mt-6 grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-4">
                {guestWishlistedProducts.map((p) => (
                  <div
                    key={p._id}
                    className="flex min-w-0 flex-col border border-hairline bg-studio"
                  >
                    <Link
                      href={`/product/${p.slug}`}
                      className="relative block aspect-[3/4] w-full overflow-hidden border-b border-hairline bg-studio focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee"
                    >
                      <Image
                        src={p.images.speaker}
                        alt={p.name}
                        fill
                        sizes="(max-width: 640px) 50vw, 25vw"
                        className="object-cover"
                      />
                    </Link>
                    <div className="flex flex-1 flex-col justify-between p-3.5 sm:p-4">
                      <div>
                        <p className="text-[11px] font-medium text-ink-muted uppercase tabular-nums">
                          {p.productCode}
                        </p>
                        <Link
                          href={`/product/${p.slug}`}
                          className="mt-1 block truncate text-sm font-medium text-espresso hover:text-coffee"
                        >
                          {p.name}
                        </Link>
                        <p className="mt-1 text-xs text-ink-secondary tabular-nums">
                          {formatMoney(p.priceGHS, currency)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleWishlist(p._id)}
                        className="mt-3 inline-flex min-h-11 items-center gap-1.5 text-xs text-ink-muted hover:text-red-700 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee lg:min-h-9"
                      >
                        <Trash2 size={16} strokeWidth={1.5} />
                        <span>Remove</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {clerkConfigured ? (
          <div className="mx-auto max-w-md space-y-6">
            <div className="text-center">
              <p className="text-xs font-medium text-ink-muted">My SLIDESOL</p>
              <h1 className="mt-2 font-serif text-3xl font-light text-espresso sm:text-4xl">
                {authMode === "login"
                  ? "Sign in to your account"
                  : "Create your account"}
              </h1>
            </div>

            <div className="grid grid-cols-2 border border-hairline text-xs">
              <button
                type="button"
                onClick={() => {
                  setAuthMode("login");
                  setAuthError("");
                }}
                className={`h-11 font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee ${
                  authMode === "login"
                    ? "bg-espresso text-alabaster"
                    : "bg-studio text-ink-secondary hover:text-espresso"
                }`}
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode("register");
                  setAuthError("");
                }}
                className={`h-11 font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee ${
                  authMode === "register"
                    ? "bg-espresso text-alabaster"
                    : "bg-studio text-ink-secondary hover:text-espresso"
                }`}
              >
                Create account
              </button>
            </div>

            <div className="flex justify-center">
              {authMode === "login" ? <ClerkSignInBox /> : <ClerkSignUpBox />}
            </div>
          </div>
        ) : (
          <div className="mx-auto max-w-lg border border-hairline bg-studio p-6 sm:p-8">
            <p className="text-xs font-medium text-ink-muted">My SLIDESOL</p>
            <h1 className="mt-2 font-serif text-2xl sm:text-3xl font-light text-espresso">
              {authMode === "login"
                ? "Sign in to your account"
                : "Create your account"}
            </h1>

            <div className="mt-6 grid grid-cols-2 border border-hairline text-xs">
              <button
                type="button"
                onClick={() => {
                  setAuthMode("login");
                  setAuthError("");
                }}
                className={`h-11 font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee ${
                  authMode === "login"
                    ? "bg-espresso text-alabaster"
                    : "bg-alabaster text-ink-secondary hover:text-espresso"
                }`}
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode("register");
                  setAuthError("");
                }}
                className={`h-11 font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee ${
                  authMode === "register"
                    ? "bg-espresso text-alabaster"
                    : "bg-alabaster text-ink-secondary hover:text-espresso"
                }`}
              >
                Create account
              </button>
            </div>

            <form onSubmit={handleAuthSubmit} className="mt-6 space-y-4">
              {authMode === "register" && (
                <>
                  <div>
                    <label
                      htmlFor="auth-full-name"
                      className="mb-1 block text-xs text-ink-secondary"
                    >
                      Full name
                    </label>
                    <input
                      id="auth-full-name"
                      type="text"
                      required
                      autoComplete="name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="h-11 w-full border border-hairline bg-alabaster px-3 text-base sm:text-sm text-espresso focus:border-espresso focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="auth-phone"
                      className="mb-1 block text-xs text-ink-secondary"
                    >
                      Phone / WhatsApp
                    </label>
                    <input
                      id="auth-phone"
                      type="tel"
                      autoComplete="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+233..."
                      className="h-11 w-full border border-hairline bg-alabaster px-3 text-base sm:text-sm text-espresso focus:border-espresso focus:outline-none"
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2">
                    <div>
                      <label
                        htmlFor="auth-bday-month"
                        className="mb-1 block text-xs text-ink-secondary tabular-nums"
                      >
                        Birthday month (10% gift)
                      </label>
                      <select
                        id="auth-bday-month"
                        value={bdayMonth}
                        onChange={(e) => {
                          const nextMonth = e.target.value;
                          setBdayMonth(nextMonth);
                          const limit = getDaysInMonth(nextMonth);
                          if (bdayDay && Number(bdayDay) > limit) {
                            setBdayDay(String(limit));
                          }
                        }}
                        className="h-11 w-full border border-hairline bg-alabaster px-3 text-base sm:text-sm text-espresso focus:border-espresso focus:outline-none"
                      >
                        <option value="">Month</option>
                        {Array.from({ length: 12 }, (_, i) => i + 1).map(
                          (m) => (
                            <option key={m} value={m}>
                              {new Date(2026, m - 1, 1).toLocaleString(
                                "en-US",
                                {
                                  month: "long",
                                }
                              )}
                            </option>
                          )
                        )}
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="auth-bday-day"
                        className="mb-1 block text-xs text-ink-secondary"
                      >
                        Day
                      </label>
                      <input
                        id="auth-bday-day"
                        type="number"
                        min={1}
                        max={regMaxDay}
                        value={bdayDay}
                        onChange={(e) => setBdayDay(e.target.value)}
                        placeholder={`1–${regMaxDay}`}
                        className="h-11 w-full border border-hairline bg-alabaster px-3 text-base sm:text-sm text-espresso tabular-nums focus:border-espresso focus:outline-none"
                      />
                    </div>
                  </div>
                </>
              )}

              <div>
                <label
                  htmlFor="auth-email"
                  className="mb-1 block text-xs text-ink-secondary"
                >
                  Email address
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="h-11 w-full border border-hairline bg-alabaster px-3 text-base sm:text-sm text-espresso focus:border-espresso focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="auth-password"
                  className="mb-1 block text-xs text-ink-secondary"
                >
                  Password
                </label>
                <input
                  id="auth-password"
                  type="password"
                  required
                  minLength={8}
                  autoComplete={
                    authMode === "login" ? "current-password" : "new-password"
                  }
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-11 w-full border border-hairline bg-alabaster px-3 text-base sm:text-sm text-espresso focus:border-espresso focus:outline-none"
                />
              </div>

              {authError && (
                <p role="alert" className="text-xs text-red-700">
                  {authError}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="h-12 w-full bg-espresso text-sm font-medium text-alabaster hover:bg-coffee transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {submitting
                  ? "Please wait"
                  : authMode === "login"
                    ? "Sign in"
                    : "Create account"}
              </button>

              {authMode === "login" && (
                <div className="pt-1 text-right">
                  <button
                    type="button"
                    onClick={() => {
                      setForgotMode((v) => !v);
                      setForgotEmail(email);
                      setForgotNotice(null);
                    }}
                    className="inline-flex min-h-11 items-center text-xs text-coffee hover:underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee"
                  >
                    {forgotMode ? "Hide password reset" : "Forgot password?"}
                  </button>
                </div>
              )}
            </form>

            {authMode === "login" && forgotMode && (
              <form
                onSubmit={handleForgotPassword}
                className="mt-5 border-t border-hairline pt-5 space-y-3"
              >
                <p className="text-xs font-medium text-espresso">
                  Reset your password
                </p>
                <p className="text-xs text-ink-secondary">
                  Enter your email to get a 30-minute reset link.
                </p>
                <div>
                  <label
                    htmlFor="forgot-email"
                    className="sr-only"
                  >
                    Email address for password reset
                  </label>
                  <input
                    id="forgot-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    placeholder="Email address"
                    className="h-11 w-full border border-hairline bg-alabaster px-3 text-base sm:text-sm text-espresso focus:border-espresso focus:outline-none"
                  />
                </div>
                {forgotNotice && (
                  <p
                    role={forgotNotice.type === "error" ? "alert" : "status"}
                    className={`text-xs ${
                      forgotNotice.type === "error"
                        ? "text-red-700"
                        : "text-coffee"
                    }`}
                  >
                    {forgotNotice.text}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={forgotSending}
                  className="h-11 w-full border border-espresso bg-alabaster text-xs font-medium text-espresso hover:bg-espresso hover:text-alabaster transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {forgotSending
                    ? "Sending link..."
                    : "Send password reset link"}
                </button>
              </form>
            )}

            {IS_DEV && (
              <p className="mt-6 border-t border-hairline pt-4 text-[11px] leading-relaxed text-ink-muted">
                Dev notice: Clerk authentication activates automatically when
                Clerk keys are configured locally.
              </p>
            )}
          </div>
        )}
      </div>
    );
  }

  const profileMaxDay = getDaysInMonth(profileBdayMonth);
  const isBirthdayLocked = Boolean(
    user.birthdayLocked || (user.birthday?.month && user.birthday?.day)
  );
  const accountTabs = [
    { id: "orders", label: "Orders", icon: Package },
    { id: "addresses", label: "Addresses", icon: MapPin },
    { id: "wishlist", label: "Wishlist", icon: Heart },
    { id: "returns", label: "Returns", icon: RotateCcw },
    { id: "profile", label: "Profile", icon: UserIcon },
  ];

  const hasOrdersForSelect = orders.length > 0;
  const orderMatchesList = orders.some((o) => o.orderNumber === retOrderNumber);
  const showManualReturnInput =
    !hasOrdersForSelect ||
    retUseManualOrder ||
    (Boolean(retOrderNumber) && !orderMatchesList);

  return (
    <div className="mx-auto max-w-[1280px] px-6 pt-24 pb-20 sm:px-8 sm:pt-28 sm:pb-24 lg:px-10">
      <div className="flex flex-col gap-4 border-b border-hairline pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-medium text-ink-muted">My SLIDESOL</p>
          <h1 className="mt-1 font-serif text-3xl sm:text-4xl font-light text-espresso break-words">
            {user.fullName}
          </h1>
          <p className="mt-1 text-xs text-ink-secondary break-all">
            {user.email}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
          {user.role === "admin" && (
            <Link
              href="/admin"
              className="inline-flex h-11 items-center border border-espresso px-4 text-xs font-medium text-espresso hover:bg-espresso hover:text-alabaster transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee"
            >
              Open admin portal
            </Link>
          )}
          <ClerkSignOutButton
            onBeforeSignOut={handleLocalSignOutCleanup}
            redirectUrl="/account"
            className="inline-flex h-11 items-center gap-2 border border-hairline bg-studio px-4 text-xs font-medium text-espresso hover:border-espresso transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee disabled:opacity-60 disabled:cursor-not-allowed"
          />
        </div>
      </div>

      {/* Birthday 10% Privilege Banner */}
      <div className="mt-6 flex flex-col gap-4 border border-hairline bg-beige/45 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3 min-w-0">
          <Gift
            size={18}
            strokeWidth={1.5}
            className="mt-0.5 text-coffee shrink-0"
          />
          <div className="min-w-0">
            <p className="text-sm font-medium text-espresso tabular-nums">
              10% birthday discount
            </p>
            <p className="mt-0.5 text-xs text-ink-secondary">
              {birthdayBenefit.code ? (
                <>
                  Your <span className="tabular-nums">10%</span> code is{" "}
                  <strong className="font-medium text-espresso uppercase tabular-nums break-all">
                    {birthdayBenefit.code}
                  </strong>
                  {birthdayBenefit.used ? " (used)" : " — use at checkout"}.
                </>
              ) : birthdayBenefit.eligible ? (
                <span className="tabular-nums">
                  It is your birthday month. Claim your one-time 10% code now.
                </span>
              ) : user.birthday?.month ? (
                "Ready to claim in your birthday month."
              ) : (
                <span className="tabular-nums">
                  Add your birthday in Profile to get 10% off during your
                  birthday month.
                </span>
              )}
            </p>
            {birthdayError && (
              <p role="alert" className="mt-1 text-xs text-red-700">
                {birthdayError}
              </p>
            )}
          </div>
        </div>
        {birthdayBenefit.code && !birthdayBenefit.used && (
          <button
            type="button"
            onClick={() => handleCopyBirthdayCode(birthdayBenefit.code!)}
            className="inline-flex h-11 w-full sm:w-auto shrink-0 items-center justify-center gap-2 border border-espresso bg-studio px-4 text-xs font-medium text-espresso hover:bg-espresso hover:text-alabaster transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee"
          >
            {copiedBirthdayCode ? (
              <>
                <Check size={16} strokeWidth={1.5} />
                <span>Code copied</span>
              </>
            ) : (
              <>
                <Copy size={16} strokeWidth={1.5} />
                <span>Copy code</span>
              </>
            )}
          </button>
        )}
        {birthdayBenefit.eligible && !birthdayBenefit.code && (
          <button
            type="button"
            disabled={claimingBirthday}
            onClick={handleClaimBirthday}
            className="h-11 w-full sm:w-auto shrink-0 bg-espresso px-5 text-xs font-medium text-alabaster hover:bg-coffee transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee disabled:opacity-60 disabled:cursor-not-allowed tabular-nums"
          >
            {claimingBirthday ? "Claiming..." : "Claim 10% code"}
          </button>
        )}
      </div>

      {/* Architectural Underline Tab Bar */}
      <div className="mt-8 -mx-6 sm:mx-0">
        <div
          role="tablist"
          aria-label="My SLIDESOL sections"
          className="flex gap-6 sm:gap-8 overflow-x-auto border-b border-hairline px-6 sm:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {accountTabs.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                ref={(el) => {
                  tabButtonRefs.current[item.id] = el;
                }}
                id={`tab-${item.id}`}
                role="tab"
                type="button"
                aria-selected={active}
                aria-controls={`panel-${item.id}`}
                onClick={() => handleSelectTab(item.id)}
                className={`inline-flex h-12 shrink-0 whitespace-nowrap items-center gap-2 border-b-2 -mb-px px-1 text-xs font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee ${
                  active
                    ? "border-espresso text-espresso"
                    : "border-transparent text-ink-muted hover:text-espresso"
                }`}
              >
                <Icon size={16} strokeWidth={1.5} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab Body */}
      <div
        id={`panel-${tab}`}
        role="tabpanel"
        aria-labelledby={`tab-${tab}`}
        className="mt-6 sm:mt-8"
      >
        {tab === "orders" && (
          <div className="space-y-4">
            {orders.length === 0 ? (
              <div className="border border-hairline bg-studio p-6 sm:p-8 text-sm text-ink-secondary">
                You have not placed an order yet.{" "}
                <Link
                  href="/collections/all"
                  className="text-coffee underline underline-offset-4 hover:text-espresso"
                >
                  Explore slippers
                </Link>
              </div>
            ) : (
              orders.map((ord) => {
                const latestStage =
                  [...ord.trackingTimeline].reverse().find((s) => s.completed)
                    ?.stage || "Order Confirmed";
                return (
                  <div
                    key={ord.orderNumber}
                    className="flex flex-col gap-4 border border-hairline bg-studio p-5 sm:p-6 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-medium tracking-wider text-ink-muted uppercase tabular-nums break-all">
                        {ord.orderNumber}
                      </p>
                      <p className="mt-1 text-sm font-medium text-espresso">
                        {latestStage} ·{" "}
                        {ord.deliveryMethod === "pickup"
                          ? ord.pickupStore
                            ? `In-store pickup (${ord.pickupStore})`
                            : "In-store pickup"
                          : ord.courier}
                      </p>
                      <p className="mt-0.5 text-xs text-ink-secondary tabular-nums">
                        {formatDate(ord.createdAt)} ·{" "}
                        {formatGHS(ord.pricing.totalGHS)} · Payment{" "}
                        {ord.payment.status}
                      </p>
                    </div>
                    <div className="flex w-full shrink-0 flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
                      <Link
                        href={`/account/orders/${encodeURIComponent(ord.orderNumber)}`}
                        className="inline-flex h-11 w-full sm:w-auto items-center justify-center bg-espresso px-5 text-xs font-medium text-alabaster hover:bg-coffee transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee"
                      >
                        View order details
                      </Link>
                      <Link
                        href={`/track?orderNumber=${encodeURIComponent(ord.orderNumber)}`}
                        onClick={() =>
                          storeTrackHandoff(ord.orderNumber, user.email)
                        }
                        className="inline-flex h-11 w-full sm:w-auto items-center justify-center border border-espresso px-5 text-xs font-medium text-espresso hover:bg-espresso hover:text-alabaster transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee"
                      >
                        Track order
                      </Link>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {tab === "addresses" && (
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-6">
              {user.savedAddresses.length === 0 ? (
                <p className="text-sm text-ink-secondary">
                  No saved addresses yet.
                </p>
              ) : (
                user.savedAddresses.map((addr) => {
                  const isConfirming = confirmDeleteAddressId === addr._id;
                  return (
                    <div
                      key={addr._id}
                      className="flex flex-col gap-4 border border-hairline bg-studio p-5 text-sm sm:flex-row sm:items-start sm:justify-between"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-medium text-espresso break-words">
                            {addr.label}
                          </p>
                          {addr.isDefault && (
                            <span className="border border-hairline bg-alabaster px-2 py-0.5 text-[10px] font-medium text-coffee">
                              Default
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-ink-secondary break-words">
                          {addr.city}
                          {addr.region ? `, ${addr.region}` : ""},{" "}
                          {addr.country}
                        </p>
                        {addr.landmarkOrGps && (
                          <p className="mt-0.5 text-xs text-ink-muted break-words tabular-nums">
                            Landmark / GPS: {addr.landmarkOrGps}
                          </p>
                        )}
                        {addr.streetAddress && (
                          <p className="mt-0.5 text-xs text-ink-muted break-words tabular-nums">
                            {addr.streetAddress} {addr.postalCode}
                          </p>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {!addr.isDefault && !isConfirming && (
                          <button
                            type="button"
                            disabled={settingDefaultAddressId === addr._id}
                            onClick={() => handleSetDefaultAddress(addr._id)}
                            className="inline-flex h-11 items-center border border-hairline px-3 text-xs font-medium text-espresso hover:border-espresso transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {settingDefaultAddressId === addr._id
                              ? "Updating..."
                              : "Set as default"}
                          </button>
                        )}
                        {isConfirming ? (
                          <>
                            <button
                              type="button"
                              disabled={removingAddressId === addr._id}
                              onClick={() => handleRemoveAddress(addr._id)}
                              className="inline-flex h-11 items-center border border-red-700 bg-red-700 px-3 text-xs font-medium text-alabaster hover:bg-red-800 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              Confirm delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteAddressId(null)}
                              className="inline-flex h-11 items-center border border-hairline px-3 text-xs text-ink-secondary hover:border-espresso hover:text-espresso transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee"
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            disabled={removingAddressId === addr._id}
                            onClick={() => setConfirmDeleteAddressId(addr._id)}
                            aria-label={`Delete ${addr.label}`}
                            className="inline-flex h-11 items-center gap-1.5 border border-hairline px-3 text-xs text-ink-muted hover:border-red-300 hover:text-red-700 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            <Trash2 size={16} strokeWidth={1.5} />
                            <span>
                              {removingAddressId === addr._id
                                ? "Removing"
                                : "Delete"}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <form
              onSubmit={handleAddAddress}
              className="border border-hairline bg-studio p-5 sm:p-6 space-y-4 lg:col-span-6"
            >
              <h2 className="font-serif text-xl text-espresso">
                Add delivery address
              </h2>

              <div>
                <label
                  htmlFor="addr-label"
                  className="mb-1 block text-xs text-ink-muted"
                >
                  Address label
                </label>
                <input
                  id="addr-label"
                  type="text"
                  required
                  value={addrLabel}
                  onChange={(e) => setAddrLabel(e.target.value)}
                  placeholder="e.g. East Legon Home"
                  className="h-11 w-full border border-hairline bg-alabaster px-3 text-base sm:text-sm text-espresso focus:border-espresso focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="addr-country"
                  className="mb-1 block text-xs text-ink-muted"
                >
                  Country
                </label>
                <select
                  id="addr-country"
                  value={addrCountry}
                  onChange={(e) => setAddrCountry(e.target.value)}
                  className="h-11 w-full border border-hairline bg-alabaster px-3 text-base sm:text-sm text-espresso focus:border-espresso focus:outline-none"
                >
                  {SUPPORTED_COUNTRIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              {isAddrOtherIntl && (
                <div>
                  <label
                    htmlFor="addr-custom-country"
                    className="mb-1 block text-xs text-ink-muted"
                  >
                    Country name
                  </label>
                  <input
                    id="addr-custom-country"
                    type="text"
                    required
                    value={addrCustomCountry}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val.trim().toLowerCase() === "ghana") {
                        setAddrCountry("Ghana");
                        setAddrCustomCountry("");
                        return;
                      }
                      setAddrCustomCountry(val);
                    }}
                    placeholder="e.g. Switzerland, Japan"
                    className="h-11 w-full border border-hairline bg-alabaster px-3 text-base sm:text-sm text-espresso focus:border-espresso focus:outline-none"
                  />
                </div>
              )}

              {isAddrGhana && (
                <div>
                  <label
                    htmlFor="addr-region"
                    className="mb-1 block text-xs text-ink-muted"
                  >
                    Region
                  </label>
                  <select
                    id="addr-region"
                    value={addrRegion}
                    onChange={(e) => setAddrRegion(e.target.value)}
                    className="h-11 w-full border border-hairline bg-alabaster px-3 text-base sm:text-sm text-espresso focus:border-espresso focus:outline-none"
                  >
                    {GHANA_REGIONS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label
                  htmlFor="addr-city"
                  className="mb-1 block text-xs text-ink-muted"
                >
                  City / Area
                </label>
                <input
                  id="addr-city"
                  type="text"
                  required
                  value={addrCity}
                  onChange={(e) => setAddrCity(e.target.value)}
                  placeholder="East Legon, Osu, Kumasi..."
                  className="h-11 w-full border border-hairline bg-alabaster px-3 text-base sm:text-sm text-espresso focus:border-espresso focus:outline-none"
                />
              </div>

              {isAddrGhana ? (
                <div>
                  <label
                    htmlFor="addr-landmark"
                    className="mb-1 block text-xs text-ink-muted"
                  >
                    Landmark or GhanaPost GPS
                  </label>
                  <input
                    id="addr-landmark"
                    type="text"
                    required
                    value={addrLandmark}
                    onChange={(e) => setAddrLandmark(e.target.value)}
                    placeholder="e.g. Opposite A&C Mall · GD-112-8410"
                    className="h-11 w-full border border-hairline bg-alabaster px-3 text-base sm:text-sm text-espresso focus:border-espresso focus:outline-none"
                  />
                </div>
              ) : (
                <>
                  <div>
                    <label
                      htmlFor="addr-street"
                      className="mb-1 block text-xs text-ink-muted"
                    >
                      Street address
                    </label>
                    <input
                      id="addr-street"
                      type="text"
                      required
                      value={addrStreet}
                      onChange={(e) => setAddrStreet(e.target.value)}
                      placeholder="24 Marylebone High Street, Flat 3"
                      className="h-11 w-full border border-hairline bg-alabaster px-3 text-base sm:text-sm text-espresso focus:border-espresso focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="addr-postal"
                      className="mb-1 block text-xs text-ink-muted"
                    >
                      Postal / ZIP code
                    </label>
                    <input
                      id="addr-postal"
                      type="text"
                      required
                      value={addrPostal}
                      onChange={(e) => setAddrPostal(e.target.value)}
                      placeholder="W1U 4PQ"
                      className="h-11 w-full border border-hairline bg-alabaster px-3 text-base sm:text-sm text-espresso tabular-nums focus:border-espresso focus:outline-none"
                    />
                  </div>
                </>
              )}

              {addrError && (
                <p role="alert" className="text-xs text-red-700">
                  {addrError}
                </p>
              )}
              {addrNotice && (
                <p role="status" className="text-xs text-coffee">
                  {addrNotice}
                </p>
              )}
              <button
                type="submit"
                disabled={savingAddress}
                className="h-11 w-full bg-espresso text-xs font-medium text-alabaster hover:bg-coffee transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {savingAddress ? "Saving..." : "Save address"}
              </button>
            </form>
          </div>
        )}

        {tab === "wishlist" && (
          <div>
            {user.wishlist.length === 0 ? (
              <div className="border border-hairline bg-studio p-6 sm:p-8 text-sm text-ink-secondary">
                No slippers saved to your wishlist yet.{" "}
                <Link
                  href="/collections/all"
                  className="text-coffee underline underline-offset-4 hover:text-espresso"
                >
                  Browse slippers
                </Link>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-4">
                {user.wishlist.map((p) => (
                  <div
                    key={p._id || p.productCode}
                    className="flex min-w-0 flex-col border border-hairline bg-studio"
                  >
                    <Link
                      href={`/product/${p.slug}`}
                      className="relative block aspect-[3/4] w-full overflow-hidden border-b border-hairline bg-studio focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee"
                    >
                      {p.images?.speaker && (
                        <Image
                          src={p.images.speaker}
                          alt={p.name}
                          fill
                          sizes="(max-width: 640px) 50vw, 25vw"
                          className="object-cover"
                        />
                      )}
                    </Link>
                    <div className="flex flex-1 flex-col justify-between p-3.5 sm:p-4">
                      <div>
                        <p className="text-[11px] font-medium text-ink-muted uppercase tabular-nums">
                          {p.productCode}
                        </p>
                        <Link
                          href={`/product/${p.slug}`}
                          className="mt-1 block truncate text-sm font-medium text-espresso hover:text-coffee"
                        >
                          {p.name}
                        </Link>
                        <p className="mt-1 text-xs text-ink-secondary tabular-nums">
                          {formatMoney(p.priceGHS, currency)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveSignedInWishlist(p._id)}
                        className="mt-3 inline-flex min-h-11 items-center gap-1.5 text-xs text-ink-muted hover:text-red-700 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee lg:min-h-9"
                      >
                        <Trash2 size={16} strokeWidth={1.5} />
                        <span>Remove</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === "returns" && (
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            <form
              onSubmit={handleReturnSubmit}
              className="border border-hairline bg-studio p-5 sm:p-6 space-y-4 lg:col-span-6"
            >
              <h2 className="font-serif text-xl sm:text-2xl text-espresso">
                Request a return or exchange
              </h2>
              <div>
                <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="ret-order-number"
                    className="block text-xs text-ink-muted"
                  >
                    Order number
                  </label>
                  {hasOrdersForSelect && (
                    <button
                      type="button"
                      onClick={() => {
                        if (showManualReturnInput) {
                          setRetUseManualOrder(false);
                          setRetOrderNumber(orders[0]?.orderNumber || "");
                        } else {
                          setRetUseManualOrder(true);
                        }
                      }}
                      className="inline-flex min-h-11 items-center text-xs text-coffee hover:underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee"
                    >
                      {showManualReturnInput
                        ? "Select from my orders"
                        : "Enter order manually"}
                    </button>
                  )}
                </div>

                {showManualReturnInput ? (
                  <input
                    id="ret-order-number"
                    type="text"
                    required
                    value={retOrderNumber}
                    onChange={(e) => setRetOrderNumber(e.target.value)}
                    placeholder="SLD-2026-XXXX"
                    className="h-11 w-full border border-hairline bg-alabaster px-3 text-base sm:text-sm uppercase text-espresso tabular-nums focus:border-espresso focus:outline-none"
                  />
                ) : (
                  <select
                    id="ret-order-number"
                    required
                    value={retOrderNumber}
                    onChange={(e) => setRetOrderNumber(e.target.value)}
                    className="h-11 w-full border border-hairline bg-alabaster px-3 text-base sm:text-sm text-espresso tabular-nums focus:border-espresso focus:outline-none"
                  >
                    <option value="">Select an order</option>
                    {orders.map((o) => (
                      <option key={o.orderNumber} value={o.orderNumber}>
                        {o.orderNumber} — {formatGHS(o.pricing.totalGHS)} (
                        {o.payment.status})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="ret-type"
                    className="mb-1 block text-xs text-ink-muted"
                  >
                    Request type
                  </label>
                  <select
                    id="ret-type"
                    value={retType}
                    onChange={(e) =>
                      setRetType(e.target.value as "Return" | "Exchange")
                    }
                    className="h-11 w-full border border-hairline bg-alabaster px-3 text-base sm:text-sm text-espresso focus:border-espresso focus:outline-none"
                  >
                    <option value="Exchange">Size exchange</option>
                    <option value="Return">Return for refund</option>
                  </select>
                </div>
                {retType === "Exchange" && (
                  <div>
                    <label
                      htmlFor="ret-requested-size"
                      className="mb-1 block text-xs text-ink-muted"
                    >
                      Preferred EU size
                    </label>
                    <select
                      id="ret-requested-size"
                      required
                      value={retRequestedSize}
                      onChange={(e) => setRetRequestedSize(e.target.value)}
                      className="h-11 w-full border border-hairline bg-alabaster px-3 text-base sm:text-sm text-espresso tabular-nums focus:border-espresso focus:outline-none"
                    >
                      <option value="">Select EU size</option>
                      {EU_SIZES.map((sz) => (
                        <option key={sz} value={sz}>
                          EU {sz}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div>
                <label
                  htmlFor="ret-reason"
                  className="mb-1 block text-xs text-ink-muted"
                >
                  Reason
                </label>
                <textarea
                  id="ret-reason"
                  required
                  rows={3}
                  value={retReason}
                  onChange={(e) => setRetReason(e.target.value)}
                  placeholder="Tell us why you need a return or size change..."
                  className="w-full border border-hairline bg-alabaster p-3 text-base sm:text-sm text-espresso focus:border-espresso focus:outline-none"
                />
              </div>

              {retError && (
                <p role="alert" className="text-xs text-red-700">
                  {retError}
                </p>
              )}
              {retNotice && (
                <p role="status" className="text-xs text-coffee">
                  {retNotice}
                </p>
              )}
              <button
                type="submit"
                disabled={submittingReturn}
                className="h-11 w-full bg-espresso text-xs font-medium text-alabaster hover:bg-coffee transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {submittingReturn ? "Submitting..." : "Submit request"}
              </button>
            </form>

            <div className="space-y-4 lg:col-span-6">
              <h2 className="font-serif text-xl sm:text-2xl text-espresso">
                Submitted requests
              </h2>
              {returns.length === 0 ? (
                <p className="text-sm text-ink-secondary">
                  No return or exchange requests yet.
                </p>
              ) : (
                returns.map((r) => {
                  const requestedSizes = Array.from(
                    new Set(
                      (r.items || [])
                        .map((i) => i.requestedSize)
                        .filter(Boolean)
                    )
                  );
                  return (
                    <div
                      key={r._id}
                      className="border border-hairline bg-studio p-5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-medium text-ink-muted tabular-nums">
                          <span className="tracking-wider uppercase break-all">
                            {r.orderNumber}
                          </span>{" "}
                          · {r.type}
                          {requestedSizes.length > 0
                            ? ` (EU ${requestedSizes.join(", EU ")})`
                            : ""}
                        </span>
                        <span className="text-xs font-medium text-coffee">
                          {r.status}
                        </span>
                      </div>
                      <p className="mt-2 text-sm text-espresso break-words">
                        {r.reason}
                      </p>
                      {r.createdAt && (
                        <p className="mt-2 text-xs text-ink-muted tabular-nums">
                          Submitted {formatDate(r.createdAt)}
                        </p>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {tab === "profile" && (
          <div className="max-w-xl space-y-6">
            <form
              onSubmit={handleProfileUpdate}
              className="border border-hairline bg-studio p-5 sm:p-6 space-y-4"
            >
              <h2 className="font-serif text-xl sm:text-2xl text-espresso">
                Profile &amp; birthday
              </h2>
              <div>
                <label
                  htmlFor="profile-full-name"
                  className="mb-1 block text-xs text-ink-muted"
                >
                  Full name
                </label>
                <input
                  id="profile-full-name"
                  type="text"
                  required
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  className="h-11 w-full border border-hairline bg-alabaster px-3 text-base sm:text-sm text-espresso focus:border-espresso focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="profile-phone"
                  className="mb-1 block text-xs text-ink-muted"
                >
                  Phone / WhatsApp
                </label>
                <input
                  id="profile-phone"
                  type="tel"
                  value={profilePhone}
                  onChange={(e) => setProfilePhone(e.target.value)}
                  placeholder="+233..."
                  className="h-11 w-full border border-hairline bg-alabaster px-3 text-base sm:text-sm text-espresso focus:border-espresso focus:outline-none"
                />
              </div>

              <div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="profile-bday-month"
                      className="mb-1 block text-xs text-ink-muted tabular-nums"
                    >
                      Birthday month (10% annual gift)
                    </label>
                    <select
                      id="profile-bday-month"
                      disabled={isBirthdayLocked}
                      value={profileBdayMonth}
                      onChange={(e) => {
                        const nextMonth = e.target.value;
                        setProfileBdayMonth(nextMonth);
                        const limit = getDaysInMonth(nextMonth);
                        if (profileBdayDay && Number(profileBdayDay) > limit) {
                          setProfileBdayDay(String(limit));
                        }
                      }}
                      className="h-11 w-full border border-hairline bg-alabaster px-3 text-base sm:text-sm text-espresso focus:border-espresso focus:outline-none disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                      <option value="">Month</option>
                      {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                        <option key={m} value={m}>
                          {new Date(2026, m - 1, 1).toLocaleString("en-US", {
                            month: "long",
                          })}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="profile-bday-day"
                      className="mb-1 block text-xs text-ink-muted"
                    >
                      Day
                    </label>
                    <input
                      id="profile-bday-day"
                      type="number"
                      min={1}
                      max={profileMaxDay}
                      disabled={isBirthdayLocked}
                      value={profileBdayDay}
                      onChange={(e) => setProfileBdayDay(e.target.value)}
                      placeholder={`1–${profileMaxDay}`}
                      className="h-11 w-full border border-hairline bg-alabaster px-3 text-base sm:text-sm text-espresso tabular-nums focus:border-espresso focus:outline-none disabled:opacity-60 disabled:cursor-not-allowed"
                    />
                  </div>
                </div>

                {isBirthdayLocked && (
                  <p className="mt-2 flex items-start gap-2 text-xs text-ink-muted">
                    <Lock
                      size={16}
                      strokeWidth={1.5}
                      className="mt-0.5 shrink-0 text-coffee"
                    />
                    <span>
                      Birthday is locked once saved. Contact{" "}
                      <Link
                        href="/client-services"
                        className="text-coffee underline underline-offset-4 hover:text-espresso"
                      >
                        SLIDESOL Client Services
                      </Link>{" "}
                      to change it.
                    </span>
                  </p>
                )}
              </div>

              {profileError && (
                <p role="alert" className="text-xs text-red-700">
                  {profileError}
                </p>
              )}
              {profileNotice && (
                <p role="status" className="text-xs text-coffee">
                  {profileNotice}
                </p>
              )}

              <button
                type="submit"
                disabled={savingProfile}
                className="h-11 w-full sm:w-auto bg-espresso px-6 text-xs font-medium text-alabaster hover:bg-coffee transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {savingProfile ? "Saving..." : "Save profile"}
              </button>
            </form>

            <section
              aria-labelledby="data-privacy-heading"
              className="border border-hairline bg-studio p-5 sm:p-6 space-y-4"
            >
              <div>
                <h2
                  id="data-privacy-heading"
                  className="font-serif text-xl sm:text-2xl text-espresso"
                >
                  Data &amp; privacy
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">
                  Download a copy of your account data or anonymize your
                  personal details under the Ghana Data Protection Act (Act 843)
                  and GDPR. Read our{" "}
                  <Link
                    href="/legal/privacy-policy"
                    className="text-coffee underline underline-offset-4 hover:text-espresso"
                  >
                    Privacy Policy
                  </Link>{" "}
                  for retention details.
                </p>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                <button
                  type="button"
                  disabled={exportingData}
                  onClick={handleDownloadMyData}
                  className="inline-flex h-11 w-full sm:w-auto items-center justify-center gap-2 border border-espresso bg-alabaster px-4 text-xs font-medium text-espresso hover:bg-espresso hover:text-alabaster transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  <Download size={16} strokeWidth={1.5} />
                  <span>
                    {exportingData ? "Preparing file" : "Download my data"}
                  </span>
                </button>

                {!showDeleteConfirm && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowDeleteConfirm(true);
                      setDeleteConfirmInput("");
                      setPrivacyError("");
                      setPrivacyNotice("");
                    }}
                    className="inline-flex h-11 w-full sm:w-auto items-center justify-center gap-2 border border-hairline bg-alabaster px-4 text-xs font-medium text-red-700 hover:border-red-700 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee"
                  >
                    <Trash2 size={16} strokeWidth={1.5} />
                    <span>Delete my data</span>
                  </button>
                )}
              </div>

              {showDeleteConfirm && (
                <form
                  onSubmit={handleDeleteMyData}
                  className="border-t border-hairline pt-4 space-y-3"
                >
                  <p className="text-xs leading-relaxed text-ink-secondary">
                    This removes your name, phone, saved addresses, and email
                    subscriptions from SLIDESOL. Anonymized order totals and
                    order numbers remain stored for 6 years as required by Ghana
                    tax law.
                  </p>
                  <div>
                    <label
                      htmlFor="delete-data-confirm"
                      className="mb-1 block text-xs text-ink-muted"
                    >
                      Type DELETE to confirm
                    </label>
                    <input
                      id="delete-data-confirm"
                      type="text"
                      required
                      autoComplete="off"
                      value={deleteConfirmInput}
                      onChange={(e) => setDeleteConfirmInput(e.target.value)}
                      placeholder="DELETE"
                      className="h-11 w-full border border-hairline bg-alabaster px-3 text-base sm:text-sm text-espresso focus:border-espresso focus:outline-none"
                    />
                  </div>
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <button
                      type="submit"
                      disabled={
                        deletingData || deleteConfirmInput.trim() !== "DELETE"
                      }
                      className="inline-flex h-11 w-full sm:w-auto items-center justify-center border border-red-700 bg-red-700 px-4 text-xs font-medium text-alabaster hover:bg-red-800 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {deletingData ? "Anonymizing" : "Confirm data deletion"}
                    </button>
                    <button
                      type="button"
                      disabled={deletingData}
                      onClick={() => {
                        setShowDeleteConfirm(false);
                        setDeleteConfirmInput("");
                        setPrivacyError("");
                      }}
                      className="inline-flex h-11 w-full sm:w-auto items-center justify-center border border-hairline bg-alabaster px-4 text-xs font-medium text-ink-secondary hover:border-espresso hover:text-espresso transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coffee disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              {privacyError && (
                <p role="alert" className="text-xs text-red-700">
                  {privacyError}
                </p>
              )}
              {privacyNotice && (
                <p role="status" className="text-xs text-coffee">
                  {privacyNotice}
                </p>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  );
}

export default function AccountPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[1280px] px-6 pt-28 pb-20 sm:px-8 sm:pt-32 sm:pb-24 lg:px-10 text-sm text-ink-secondary">
          Loading My SLIDESOL...
        </div>
      }
    >
      <AccountContent />
    </Suspense>
  );
}
