"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useMemo,
  useRef,
} from "react";
import { formatGHS, type CurrencyCode } from "@/lib/currency";
import type { FootMeasurementResult } from "@/lib/foot-measurement";
import type { SerializedProduct } from "@/lib/catalog-service";

export interface BagItem {
  productId: string;
  productCode: string;
  name: string;
  slug: string;
  image: string;
  color: string;
  colorHex: string;
  size: string;
  quantity: number;
  unitPriceGHS: number;
  maxStock: number;
}

export interface RecentlyViewedItem {
  productCode: string;
  name: string;
  slug: string;
  image: string;
  priceGHS: number;
}

export interface ReconcileBagResult {
  warnings: string[];
  changed: boolean;
}

interface StoreContextValue {
  bag: BagItem[];
  bagCount: number;
  bagSubtotalGHS: number;
  addToBag: (item: BagItem) => void;
  updateBagQuantity: (key: string, quantity: number) => void;
  removeFromBag: (key: string) => void;
  clearBag: () => void;
  reconcileBag: (liveProducts: SerializedProduct[]) => ReconcileBagResult;
  bagItemKey: (item: { productId: string; color: string; size: string }) => string;

  isSignedIn: boolean;
  wishlist: string[];
  toggleWishlist: (productId: string) => void;
  isWishlisted: (productId: string) => boolean;
  refreshAuthAndSyncWishlist: (options?: { signedOut?: boolean }) => Promise<void>;

  currency: CurrencyCode;
  setCurrency: (c: CurrencyCode) => void;

  recentlyViewed: RecentlyViewedItem[];
  recordRecentlyViewed: (item: RecentlyViewedItem) => void;

  footProfile: FootMeasurementResult | null;
  saveFootProfile: (profile: FootMeasurementResult) => void;
  clearFootProfile: () => void;

  activeDrawer: "none" | "nav" | "search" | "bag";
  openDrawer: (drawer: "nav" | "search" | "bag") => void;
  closeDrawer: () => void;

  quickAddProduct: SerializedProduct | null;
  openQuickAdd: (product: SerializedProduct) => void;
  closeQuickAdd: () => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

const BAG_KEY = "slidesol_bag_v1";
const WISHLIST_KEY = "slidesol_wishlist_v1";
// Id of the signed-in user whose wishlist is currently cached locally.
// Absent = the cached wishlist belongs to a guest (and may be merged on sign-in).
const WISHLIST_OWNER_KEY = "slidesol_wishlist_owner_v1";
const CURRENCY_KEY = "slidesol_currency_v1";
const RECENT_KEY = "slidesol_recent_v1";
const FOOT_PROFILE_KEY = "slidesol_foot_profile_v1";
const VALID_CURRENCIES: CurrencyCode[] = ["GHS", "USD", "GBP", "EUR"];
const OBJECT_ID_RE = /^[0-9a-fA-F]{24}$/;

function resolveMaxStock(maxStock: unknown): number {
  return typeof maxStock === "number" && Number.isFinite(maxStock)
    ? Math.max(0, Math.floor(maxStock))
    : 10;
}

function isNonEmptyString(val: unknown): val is string {
  return typeof val === "string" && val.trim().length > 0;
}

function parseBag(raw: unknown): BagItem[] {
  if (!Array.isArray(raw)) return [];
  const valid: BagItem[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const item = entry as Record<string, unknown>;
    if (
      !isNonEmptyString(item.productId) ||
      !isNonEmptyString(item.productCode) ||
      !isNonEmptyString(item.name) ||
      !isNonEmptyString(item.slug) ||
      !isNonEmptyString(item.image) ||
      !isNonEmptyString(item.color) ||
      !isNonEmptyString(item.size)
    ) {
      continue;
    }
    const quantity =
      typeof item.quantity === "number" && Number.isFinite(item.quantity)
        ? Math.floor(item.quantity)
        : 0;
    const unitPriceGHS =
      typeof item.unitPriceGHS === "number" && Number.isFinite(item.unitPriceGHS)
        ? item.unitPriceGHS
        : -1;
    if (quantity < 1 || unitPriceGHS < 0) continue;

    const maxStock = resolveMaxStock(item.maxStock);
    valid.push({
      productId: item.productId,
      productCode: item.productCode,
      name: item.name,
      slug: item.slug,
      image: item.image,
      color: item.color,
      colorHex: typeof item.colorHex === "string" ? item.colorHex : "#6F4E37",
      size: item.size,
      quantity: maxStock > 0 ? Math.min(maxStock, quantity) : quantity,
      unitPriceGHS,
      maxStock,
    });
  }
  return valid;
}

function parseServerCartItems(raw: unknown): BagItem[] {
  if (!Array.isArray(raw)) return [];
  const normalized = raw.map((entry) => {
    if (!entry || typeof entry !== "object") return entry;
    const item = entry as Record<string, unknown>;
    return {
      ...item,
      unitPriceGHS:
        typeof item.unitPriceGHS === "number"
          ? item.unitPriceGHS
          : item.priceGHS,
    };
  });
  return parseBag(normalized);
}

function serializeBagForServer(items: BagItem[]) {
  return items.slice(0, 25).map((item) => ({
    productId: item.productId,
    productCode: item.productCode,
    slug: item.slug,
    name: item.name,
    image: item.image,
    color: item.color,
    size: item.size,
    priceGHS: item.unitPriceGHS,
    quantity: Math.max(1, Math.min(20, Math.floor(item.quantity))),
  }));
}

function parseWishlist(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const entry of raw) {
    if (isNonEmptyString(entry) && !seen.has(entry)) {
      seen.add(entry);
      out.push(entry);
      if (out.length >= 100) break;
    }
  }
  return out;
}

function parseRecent(raw: unknown): RecentlyViewedItem[] {
  if (!Array.isArray(raw)) return [];
  const out: RecentlyViewedItem[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const item = entry as Record<string, unknown>;
    if (
      !isNonEmptyString(item.productCode) ||
      !isNonEmptyString(item.name) ||
      !isNonEmptyString(item.slug) ||
      !isNonEmptyString(item.image)
    ) {
      continue;
    }
    if (
      typeof item.priceGHS !== "number" ||
      !Number.isFinite(item.priceGHS) ||
      item.priceGHS < 0
    ) {
      continue;
    }
    out.push({
      productCode: item.productCode,
      name: item.name,
      slug: item.slug,
      image: item.image,
      priceGHS: item.priceGHS,
    });
    if (out.length >= 6) break;
  }
  return out;
}

function parseFootProfile(raw: unknown): FootMeasurementResult | null {
  if (!raw || typeof raw !== "object") return null;
  const p = raw as Record<string, unknown>;
  if (
    typeof p.lengthCm !== "number" ||
    !Number.isFinite(p.lengthCm) ||
    p.lengthCm <= 0 ||
    typeof p.widthCm !== "number" ||
    !Number.isFinite(p.widthCm) ||
    p.widthCm <= 0
  ) {
    return null;
  }
  if (
    p.widthClass !== "Narrow" &&
    p.widthClass !== "Standard" &&
    p.widthClass !== "Wide"
  ) {
    return null;
  }
  if (
    p.fitPreference !== "snug" &&
    p.fitPreference !== "standard" &&
    p.fitPreference !== "relaxed"
  ) {
    return null;
  }
  if (
    !isNonEmptyString(p.recommendedEu) ||
    !isNonEmptyString(p.usWomen) ||
    !isNonEmptyString(p.usMen) ||
    !isNonEmptyString(p.uk) ||
    !isNonEmptyString(p.fitNote) ||
    !isNonEmptyString(p.measuredAt)
  ) {
    return null;
  }
  return raw as FootMeasurementResult;
}

function extractWishlistIds(rawWishlist: unknown): string[] {
  if (!Array.isArray(rawWishlist)) return [];
  const ids: string[] = [];
  for (const item of rawWishlist) {
    if (typeof item === "string" && item.trim()) {
      ids.push(item);
    } else if (item && typeof item === "object" && "_id" in item) {
      const id = String((item as { _id: unknown })._id || "");
      if (id) ids.push(id);
    }
  }
  return Array.from(new Set(ids));
}

export function bagItemKey(item: { productId: string; color: string; size: string }) {
  return `${item.productId}::${item.color}::${item.size}`;
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [bag, setBag] = useState<BagItem[]>([]);
  const [wishlist, setWishlist] = useState<string[]>([]);
  const [currency, setCurrencyState] = useState<CurrencyCode>("GHS");
  const [recentlyViewed, setRecentlyViewed] = useState<RecentlyViewedItem[]>([]);
  const [footProfile, setFootProfile] = useState<FootMeasurementResult | null>(null);
  const [activeDrawer, setActiveDrawer] = useState<"none" | "nav" | "search" | "bag">("none");
  const [quickAddProduct, setQuickAddProduct] = useState<SerializedProduct | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [isSignedIn, setIsSignedIn] = useState(false);

  const bagRef = useRef<BagItem[]>([]);
  const wishlistRef = useRef<string[]>([]);
  const wishlistOwnerRef = useRef<string | null>(null);
  const cartSyncedForUserRef = useRef<string | null>(null);
  const cartSyncReadyRef = useRef(false);
  const suppressNextCartSyncRef = useRef(false);

  const setWishlistOwner = useCallback((ownerId: string | null) => {
    wishlistOwnerRef.current = ownerId;
    try {
      if (ownerId) localStorage.setItem(WISHLIST_OWNER_KEY, ownerId);
      else localStorage.removeItem(WISHLIST_OWNER_KEY);
    } catch {
      // ignore
    }
  }, []);

  const clearLocalWishlist = useCallback(() => {
    setWishlist([]);
    wishlistRef.current = [];
    try {
      localStorage.removeItem(WISHLIST_KEY);
    } catch {
      // ignore
    }
    setWishlistOwner(null);
  }, [setWishlistOwner]);

  useEffect(() => {
    bagRef.current = bag;
  }, [bag]);

  useEffect(() => {
    wishlistRef.current = wishlist;
  }, [wishlist]);

  useEffect(() => {
    // Parse each localStorage key inside its own try/catch with strict runtime validation
    try {
      const savedBag = localStorage.getItem(BAG_KEY);
      if (savedBag) {
        const parsed = parseBag(JSON.parse(savedBag));
        setBag(parsed);
        bagRef.current = parsed;
      }
    } catch {
      try {
        localStorage.removeItem(BAG_KEY);
      } catch {
        // ignore
      }
    }

    try {
      wishlistOwnerRef.current = localStorage.getItem(WISHLIST_OWNER_KEY);
      const savedWishlist = localStorage.getItem(WISHLIST_KEY);
      if (savedWishlist) {
        const parsed = parseWishlist(JSON.parse(savedWishlist));
        setWishlist(parsed);
        wishlistRef.current = parsed;
      }
    } catch {
      try {
        localStorage.removeItem(WISHLIST_KEY);
      } catch {
        // ignore
      }
    }

    try {
      const savedCurrency = localStorage.getItem(CURRENCY_KEY) as CurrencyCode | null;
      if (savedCurrency && VALID_CURRENCIES.includes(savedCurrency)) {
        setCurrencyState(savedCurrency);
      }
    } catch {
      // ignore
    }

    try {
      const savedRecent = localStorage.getItem(RECENT_KEY);
      if (savedRecent) {
        setRecentlyViewed(parseRecent(JSON.parse(savedRecent)));
      }
    } catch {
      try {
        localStorage.removeItem(RECENT_KEY);
      } catch {
        // ignore
      }
    }

    try {
      const savedFoot = localStorage.getItem(FOOT_PROFILE_KEY);
      if (savedFoot) {
        const parsed = parseFootProfile(JSON.parse(savedFoot));
        if (parsed) {
          setFootProfile(parsed);
        } else {
          localStorage.removeItem(FOOT_PROFILE_KEY);
        }
      }
    } catch {
      try {
        localStorage.removeItem(FOOT_PROFILE_KEY);
      } catch {
        // ignore
      }
    }

    setHydrated(true);
  }, []);

  const syncServerCartOnSignIn = useCallback(async (userId: string) => {
    const sessionKey = userId || "__signed_in__";
    if (cartSyncedForUserRef.current === sessionKey) {
      cartSyncReadyRef.current = true;
      return;
    }

    try {
      const res = await fetch("/api/cart");
      if (!res.ok) {
        cartSyncedForUserRef.current = sessionKey;
        cartSyncReadyRef.current = true;
        return;
      }

      const data = await res.json();
      const rawServerItems =
        data?.items ?? data?.cart?.items ?? data?.bag ?? [];
      const serverItems = parseServerCartItems(rawServerItems);
      const localItems = bagRef.current;

      if (localItems.length === 0 && serverItems.length > 0) {
        suppressNextCartSyncRef.current = true;
        setBag(serverItems);
        bagRef.current = serverItems;
      } else if (localItems.length > 0) {
        const mergedMap = new Map<string, BagItem>();
        for (const item of localItems) {
          mergedMap.set(bagItemKey(item), item);
        }
        let addedFromServer = false;
        for (const serverItem of serverItems) {
          const key = bagItemKey(serverItem);
          if (!mergedMap.has(key)) {
            mergedMap.set(key, serverItem);
            addedFromServer = true;
          }
        }
        const mergedBag = Array.from(mergedMap.values());
        if (addedFromServer) {
          suppressNextCartSyncRef.current = true;
          setBag(mergedBag);
          bagRef.current = mergedBag;
        }
        void fetch("/api/cart", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ items: serializeBagForServer(mergedBag) }),
        }).catch(() => {
          // Fail silently on network errors
        });
      }

      cartSyncedForUserRef.current = sessionKey;
      cartSyncReadyRef.current = true;
    } catch {
      // Fail silently on network errors so local cart UX is never blocked
      cartSyncReadyRef.current = true;
    }
  }, []);

  const refreshAuthAndSyncWishlist = useCallback(
    async (options?: { signedOut?: boolean }) => {
      if (options?.signedOut) {
        setIsSignedIn(false);
        cartSyncedForUserRef.current = null;
        cartSyncReadyRef.current = false;
        clearLocalWishlist();
        return;
      }

      try {
        const meRes = await fetch("/api/auth/me");
        const meData = meRes.ok ? await meRes.json() : null;
        if (!meData?.user) {
          setIsSignedIn(false);
          cartSyncedForUserRef.current = null;
          cartSyncReadyRef.current = false;
          // A previous account's wishlist is still cached (e.g. signed out via
          // Clerk's UserButton) - don't leak it to the guest session.
          if (wishlistOwnerRef.current) clearLocalWishlist();
          return;
        }

        setIsSignedIn(true);

        const userId = String(meData.user.id || "");
        void syncServerCartOnSignIn(userId);
        const cachedOwner = wishlistOwnerRef.current;
        if (cachedOwner && cachedOwner !== userId) {
          // Cached list belongs to a different account - discard, never merge.
          setWishlist([]);
          wishlistRef.current = [];
        }
        setWishlistOwner(userId || null);

        // Only merge a guest wishlist (no owner) into the account.
        const localValidIds = cachedOwner
          ? []
          : wishlistRef.current.filter((id) => OBJECT_ID_RE.test(id));
        if (localValidIds.length > 0) {
          try {
            const mergeRes = await fetch("/api/account/profile", {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                action: "merge_wishlist",
                productIds: localValidIds,
              }),
            });
            if (mergeRes.ok) {
              const mergeData = await mergeRes.json();
              const mergedIds = extractWishlistIds(mergeData.wishlist);
              setWishlist(mergedIds);
              wishlistRef.current = mergedIds;
              return;
            }
          } catch {
            // Fall through to profile fetch
          }
        }

        const profileRes = await fetch("/api/account/profile");
        if (profileRes.ok) {
          const profileData = await profileRes.json();
          if (profileData?.authenticated && profileData.user) {
            const serverIds = extractWishlistIds(profileData.user.wishlist);
            setWishlist(serverIds);
            wishlistRef.current = serverIds;
          }
        }
      } catch {
        setIsSignedIn(false);
      }
    },
    [clearLocalWishlist, setWishlistOwner, syncServerCartOnSignIn]
  );

  useEffect(() => {
    if (!hydrated) return;
    refreshAuthAndSyncWishlist();
  }, [hydrated, refreshAuthAndSyncWishlist]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(BAG_KEY, JSON.stringify(bag));
    } catch {
      // ignore
    }
  }, [bag, hydrated]);

  useEffect(() => {
    if (!hydrated || !isSignedIn || !cartSyncReadyRef.current) return;
    if (suppressNextCartSyncRef.current) {
      suppressNextCartSyncRef.current = false;
      return;
    }

    const timer = setTimeout(() => {
      void fetch("/api/cart", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: serializeBagForServer(bag) }),
      }).catch(() => {
        // Fail silently on network errors so local cart UX is never blocked
      });
    }, 800);

    return () => clearTimeout(timer);
  }, [bag, hydrated, isSignedIn]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(WISHLIST_KEY, JSON.stringify(wishlist));
    } catch {
      // ignore
    }
  }, [wishlist, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(CURRENCY_KEY, currency);
    } catch {
      // ignore
    }
  }, [currency, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(recentlyViewed));
    } catch {
      // ignore
    }
  }, [recentlyViewed, hydrated]);

  const addToBag = useCallback((incoming: BagItem) => {
    const incomingCap = resolveMaxStock(incoming.maxStock);
    if (incomingCap <= 0) return;

    const addQty =
      typeof incoming.quantity === "number" && Number.isFinite(incoming.quantity)
        ? Math.max(1, Math.floor(incoming.quantity))
        : 1;
    const key = bagItemKey(incoming);

    setBag((prev) => {
      const existing = prev.find((i) => bagItemKey(i) === key);
      if (existing) {
        return prev.map((i) => {
          if (bagItemKey(i) !== key) return i;
          return {
            ...i,
            name: incoming.name,
            slug: incoming.slug,
            image: incoming.image,
            colorHex: incoming.colorHex,
            unitPriceGHS:
              typeof incoming.unitPriceGHS === "number" && Number.isFinite(incoming.unitPriceGHS)
                ? incoming.unitPriceGHS
                : i.unitPriceGHS,
            maxStock: incomingCap,
            quantity: Math.max(1, Math.min(incomingCap, i.quantity + addQty)),
          };
        });
      }
      return [
        ...prev,
        {
          ...incoming,
          maxStock: incomingCap,
          quantity: Math.max(1, Math.min(incomingCap, addQty)),
        },
      ];
    });
  }, []);

  const updateBagQuantity = useCallback((key: string, quantity: number) => {
    if (!Number.isFinite(quantity) || quantity <= 0) {
      setBag((prev) => prev.filter((i) => bagItemKey(i) !== key));
      return;
    }
    const desired = Math.floor(quantity);
    setBag((prev) =>
      prev.map((i) => {
        if (bagItemKey(i) !== key) return i;
        const cap = resolveMaxStock(i.maxStock);
        if (cap <= 0) return i;
        return { ...i, quantity: Math.max(1, Math.min(cap, desired)) };
      })
    );
  }, []);

  const removeFromBag = useCallback((key: string) => {
    setBag((prev) => prev.filter((i) => bagItemKey(i) !== key));
  }, []);

  const clearBag = useCallback(() => setBag([]), []);

  const reconcileBag = useCallback(
    (liveProducts: SerializedProduct[]): ReconcileBagResult => {
      const current = bagRef.current;
      if (current.length === 0 || liveProducts.length === 0) {
        return { warnings: [], changed: false };
      }

      const warnings: string[] = [];
      let changed = false;
      const mergedByKey = new Map<string, BagItem>();

      for (const item of current) {
        const live = liveProducts.find(
          (p) =>
            p._id === item.productId ||
            p.productCode === item.productCode ||
            p.slug === item.slug
        );

        if (!live) {
          changed = true;
          warnings.push(
            `${item.name} (${item.color} · EU ${item.size}) is no longer available. Remove it to continue.`
          );
          const nextItem: BagItem = { ...item, maxStock: 0 };
          mergedByKey.set(bagItemKey(nextItem), nextItem);
          continue;
        }

        const normalizedColor = item.color.trim().toLowerCase();
        const normalizedSize = item.size.trim().toLowerCase();
        const variant = live.variants.find(
          (v) => v.colorName.trim().toLowerCase() === normalizedColor
        );
        const sizeObj = variant?.sizes.find(
          (s) => s.size.trim().toLowerCase() === normalizedSize
        );
        const liveStock = sizeObj ? Math.max(0, Math.floor(sizeObj.stock)) : 0;
        const resolvedColor = variant?.colorName || item.color;
        const resolvedSize = sizeObj?.size || item.size;

        if (live.priceGHS !== item.unitPriceGHS) {
          changed = true;
          warnings.push(
            `Price updated for ${live.name} to ${formatGHS(live.priceGHS)}.`
          );
        }

        let nextQty = item.quantity;
        if (liveStock <= 0) {
          if (item.maxStock !== 0) changed = true;
          warnings.push(
            `${live.name} (${resolvedColor} · EU ${resolvedSize}) is out of stock. Remove it to continue checkout.`
          );
        } else if (item.quantity > liveStock) {
          changed = true;
          nextQty = liveStock;
          warnings.push(
            `Quantity for ${live.name} (${resolvedColor} · EU ${resolvedSize}) adjusted to ${liveStock} based on current stock.`
          );
        }

        if (
          live._id !== item.productId ||
          liveStock !== item.maxStock ||
          live.name !== item.name ||
          live.slug !== item.slug ||
          live.images.speaker !== item.image ||
          resolvedColor !== item.color ||
          resolvedSize !== item.size
        ) {
          changed = true;
        }

        const nextItem: BagItem = {
          ...item,
          productId: live._id,
          productCode: live.productCode,
          name: live.name,
          slug: live.slug,
          image: live.images.speaker,
          color: resolvedColor,
          colorHex: variant?.colorHex || item.colorHex,
          size: resolvedSize,
          unitPriceGHS: live.priceGHS,
          maxStock: liveStock,
          quantity: nextQty,
        };

        const key = bagItemKey(nextItem);
        const existing = mergedByKey.get(key);
        if (existing) {
          changed = true;
          mergedByKey.set(key, {
            ...nextItem,
            quantity:
              liveStock > 0
                ? Math.min(liveStock, existing.quantity + nextItem.quantity)
                : existing.quantity,
          });
        } else {
          mergedByKey.set(key, nextItem);
        }
      }

      if (changed) {
        const nextBag = Array.from(mergedByKey.values());
        setBag(nextBag);
        bagRef.current = nextBag;
      }

      return { warnings, changed };
    },
    []
  );

  const toggleWishlist = useCallback(
    (productId: string) => {
      setWishlist((prev) => {
        const next = prev.includes(productId)
          ? prev.filter((id) => id !== productId)
          : [...prev, productId];
        wishlistRef.current = next;
        return next;
      });
      if (!isSignedIn || !OBJECT_ID_RE.test(productId)) return;
      fetch("/api/account/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "toggle_wishlist", productId }),
      }).catch(() => {});
    },
    [isSignedIn]
  );

  const isWishlisted = useCallback(
    (productId: string) => wishlist.includes(productId),
    [wishlist]
  );

  const setCurrency = useCallback((c: CurrencyCode) => setCurrencyState(c), []);

  const recordRecentlyViewed = useCallback((item: RecentlyViewedItem) => {
    setRecentlyViewed((prev) => {
      const filtered = prev.filter((p) => p.slug !== item.slug);
      return [item, ...filtered].slice(0, 6);
    });
  }, []);

  const saveFootProfile = useCallback((profile: FootMeasurementResult) => {
    setFootProfile(profile);
    try {
      localStorage.setItem(FOOT_PROFILE_KEY, JSON.stringify(profile));
    } catch {
      // ignore storage errors
    }
  }, []);

  const clearFootProfile = useCallback(() => {
    setFootProfile(null);
    try {
      localStorage.removeItem(FOOT_PROFILE_KEY);
    } catch {
      // ignore
    }
  }, []);

  const openDrawer = useCallback((drawer: "nav" | "search" | "bag") => {
    setQuickAddProduct(null);
    setActiveDrawer(drawer);
  }, []);

  const closeDrawer = useCallback(() => setActiveDrawer("none"), []);

  const openQuickAdd = useCallback((product: SerializedProduct) => {
    setActiveDrawer("none");
    setQuickAddProduct(product);
  }, []);

  const closeQuickAdd = useCallback(() => setQuickAddProduct(null), []);

  const bagCount = useMemo(
    () => bag.reduce((sum, item) => sum + item.quantity, 0),
    [bag]
  );
  const bagSubtotalGHS = useMemo(
    () => bag.reduce((sum, item) => sum + item.unitPriceGHS * item.quantity, 0),
    [bag]
  );

  const contextValue = useMemo<StoreContextValue>(
    () => ({
      bag,
      bagCount,
      bagSubtotalGHS,
      addToBag,
      updateBagQuantity,
      removeFromBag,
      clearBag,
      reconcileBag,
      bagItemKey,
      isSignedIn,
      wishlist,
      toggleWishlist,
      isWishlisted,
      refreshAuthAndSyncWishlist,
      currency,
      setCurrency,
      recentlyViewed,
      recordRecentlyViewed,
      footProfile,
      saveFootProfile,
      clearFootProfile,
      activeDrawer,
      openDrawer,
      closeDrawer,
      quickAddProduct,
      openQuickAdd,
      closeQuickAdd,
    }),
    [
      bag,
      bagCount,
      bagSubtotalGHS,
      addToBag,
      updateBagQuantity,
      removeFromBag,
      clearBag,
      reconcileBag,
      isSignedIn,
      wishlist,
      toggleWishlist,
      isWishlisted,
      refreshAuthAndSyncWishlist,
      currency,
      setCurrency,
      recentlyViewed,
      recordRecentlyViewed,
      footProfile,
      saveFootProfile,
      clearFootProfile,
      activeDrawer,
      openDrawer,
      closeDrawer,
      quickAddProduct,
      openQuickAdd,
      closeQuickAdd,
    ]
  );

  return (
    <StoreContext.Provider value={contextValue}>
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore must be used within StoreProvider");
  return ctx;
}
