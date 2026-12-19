"use client";

import React, { useEffect, useState, useCallback } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  Plus,
  Trash2,
  Upload,
  Edit3,
  ExternalLink,
  CheckCircle2,
  Loader2,
  X,
  Copy,
  Check,
  Share2,
  Link2,
  ChevronDown,
  ChevronUp,
  MapPin,
} from "lucide-react";
import { formatGHS } from "@/lib/currency";
import { safeFetchJson } from "@/lib/http";
import { SITE_CONFIG } from "@/lib/site-config";
import type { SerializedProduct } from "@/lib/catalog-service";

const ALL_STORE_IDS: string[] = SITE_CONFIG.stores.map((s) => s.id);

const DEFAULT_SIZES = ["37", "38", "39", "40", "41", "42", "43", "44", "45"];
const DEFAULT_SPEAKER_IMG = "/images/products/sld-001-speaker.jpg";
const DEFAULT_SIDE_IMG = "/images/products/sld-001-side.jpg";
const DEFAULT_TOP_IMG = "/images/products/sld-001-top.jpg";

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coffee/40";

const COLORWAY_PRESETS = [
  { colorName: "Coffee Brown", colorHex: "#6F4E37" },
  { colorName: "Espresso Black", colorHex: "#1F1814" },
  { colorName: "Soft Beige", colorHex: "#EAE0D5" },
  { colorName: "Saddle Tan", colorHex: "#8C6D53" },
  { colorName: "Warm Stone", colorHex: "#C4B7A6" },
];

type ImageSlotKey = "speaker" | "side" | "top" | "onFoot";
type ColorwayImageSlot = "speaker" | "side" | "top";

interface VariantImages {
  speaker?: string;
  side?: string;
  top?: string;
  onFoot?: string;
}

type AdminProduct = Omit<SerializedProduct, "images" | "variants"> & {
  images: SerializedProduct["images"] & { onFoot?: string };
  variants: (SerializedProduct["variants"][number] & {
    images?: VariantImages;
  })[];
};

interface ColorwayDraft {
  id: string;
  colorName: string;
  colorHex: string;
  sizeStocks: Record<string, string>;
  customPhotosOpen: boolean;
  images: {
    speaker: string;
    side: string;
    top: string;
  };
}

function makeColorwayDraft(
  index: number,
  overrides?: Partial<Omit<ColorwayDraft, "id">>
): ColorwayDraft {
  const preset = COLORWAY_PRESETS[index % COLORWAY_PRESETS.length];
  return {
    id: `cw-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`,
    colorName: overrides?.colorName ?? preset.colorName,
    colorHex: overrides?.colorHex ?? preset.colorHex,
    sizeStocks:
      overrides?.sizeStocks ??
      Object.fromEntries(DEFAULT_SIZES.map((s) => [s, "5"])),
    customPhotosOpen: overrides?.customPhotosOpen ?? false,
    images: {
      speaker: overrides?.images?.speaker ?? "",
      side: overrides?.images?.side ?? "",
      top: overrides?.images?.top ?? "",
    },
  };
}

const ALLOWED_IMAGE_URL_ERROR =
  "Only Cloudinary image URLs (https://res.cloudinary.com/...) or built-in /images/... paths are allowed.";
const MAX_AUTO_CODE_NUMBER = 999_999;

const LOCAL_IMAGE_PATH_RE = /^\/images\/[a-zA-Z0-9/_-]+\.(?:jpe?g|png|webp)$/i;
const CLOUDINARY_UPLOAD_PATH_RE = /^\/[^/]+\/image\/upload\/.+$/;
const DISALLOWED_CLOUDINARY_EXT_RE = /\.(?:svg|html?)$/i;

function isAllowedPreviewImageSrc(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (LOCAL_IMAGE_PATH_RE.test(trimmed)) {
    return !trimmed.includes("//") && !trimmed.includes("..");
  }
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol !== "https:" ||
      parsed.hostname !== "res.cloudinary.com" ||
      parsed.username !== "" ||
      parsed.password !== "" ||
      parsed.port !== ""
    ) {
      return false;
    }
    const pathname = parsed.pathname;
    if (
      !CLOUDINARY_UPLOAD_PATH_RE.test(pathname) ||
      pathname.includes("..") ||
      /%2e/i.test(pathname) ||
      DISALLOWED_CLOUDINARY_EXT_RE.test(pathname)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function computeNextProductCode(products: AdminProduct[]): string {
  let maxNumber = 0;
  for (const item of products) {
    const match = /^SLD-(\d+)$/i.exec((item.productCode || "").trim());
    if (match) {
      const parsed = Number.parseInt(match[1], 10);
      if (
        !Number.isNaN(parsed) &&
        parsed <= MAX_AUTO_CODE_NUMBER &&
        parsed > maxNumber
      ) {
        maxNumber = parsed;
      }
    }
  }
  return `SLD-${String(maxNumber + 1).padStart(3, "0")}`;
}

function getProductLiveUrl(slug: string): string {
  if (typeof window !== "undefined" && window.location.origin) {
    return `${window.location.origin}/product/${slug}`;
  }
  return `/product/${slug}`;
}

function buildWhatsAppShareUrl(params: {
  name: string;
  productCode: string;
  slug: string;
  priceGHS?: number;
}): string {
  const url = getProductLiveUrl(params.slug);
  const priceLine =
    typeof params.priceGHS === "number" && params.priceGHS > 0
      ? ` — ${formatGHS(params.priceGHS)}`
      : "";
  const text = `SLIDESOL ${params.productCode}: ${params.name}${priceLine}\nView and order: ${url}`;
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export default function AdminProductsPage() {
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editingSlug, setEditingSlug] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [publishedNotice, setPublishedNotice] = useState<{
    productCode: string;
    name: string;
    slug: string;
    priceGHS: number;
    action: "published" | "updated";
  } | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploadingSlot, setUploadingSlot] = useState<ImageSlotKey | null>(null);
  const [uploadingColorwayKey, setUploadingColorwayKey] = useState<
    string | null
  >(null);
  const [urlOpenSlots, setUrlOpenSlots] = useState<
    Record<ImageSlotKey, boolean>
  >({
    speaker: false,
    side: false,
    top: false,
    onFoot: false,
  });
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const [confirmDeleteSlug, setConfirmDeleteSlug] = useState<string | null>(
    null
  );
  const [deletingSlug, setDeletingSlug] = useState<string | null>(null);

  // Form State (numeric drafts stored as strings to avoid empty-to-0 snapping)
  const [productCode, setProductCode] = useState("");
  const [name, setName] = useState("");
  const [collectionName, setCollectionName] = useState("Atelier Core");
  const [category, setCategory] = useState<"Men" | "Women" | "Unisex">("Unisex");
  const [style, setStyle] = useState("Leather Slipper");
  const [priceGHSDraft, setPriceGHSDraft] = useState("680");
  const [description, setDescription] = useState("");
  const [speakerImg, setSpeakerImg] = useState(DEFAULT_SPEAKER_IMG);
  const [sideImg, setSideImg] = useState(DEFAULT_SIDE_IMG);
  const [topImg, setTopImg] = useState(DEFAULT_TOP_IMG);
  const [onFootImg, setOnFootImg] = useState("");
  const [colorways, setColorways] = useState<ColorwayDraft[]>(() => [
    makeColorwayDraft(0),
  ]);
  const [availableStores, setAvailableStores] = useState<string[]>(() => [
    ...ALL_STORE_IDS,
  ]);
  const [isNewArrival, setIsNewArrival] = useState(true);
  const [isBestSeller, setIsBestSeller] = useState(false);
  const [isFeatured, setIsFeatured] = useState(true);

  const loadProducts = useCallback(async (options?: { silent?: boolean }) => {
    if (!options?.silent) setLoading(true);
    setError("");
    const result = await safeFetchJson<{
      products?: AdminProduct[];
      error?: string;
    }>("/api/products");
    if (!result.ok) {
      setError(result.error || "Unable to load catalog products.");
    } else {
      setProducts(result.data?.products || []);
    }
    if (!options?.silent) setLoading(false);
  }, []);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  async function handleCopyProductLink(slug: string) {
    const url = getProductLiveUrl(slug);
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      } else {
        const textarea = document.createElement("textarea");
        textarea.value = url;
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand("copy");
        document.body.removeChild(textarea);
      }
      setCopiedSlug(slug);
      window.setTimeout(() => {
        setCopiedSlug((prev) => (prev === slug ? null : prev));
      }, 2000);
    } catch {
      setError("Could not copy link. Copy it from the live product page.");
    }
  }

  function resetForm(closeForm = false) {
    setEditingSlug(null);
    setProductCode("");
    setName("");
    setCollectionName("Atelier Core");
    setCategory("Unisex");
    setStyle("Leather Slipper");
    setPriceGHSDraft("680");
    setDescription("");
    setSpeakerImg(DEFAULT_SPEAKER_IMG);
    setSideImg(DEFAULT_SIDE_IMG);
    setTopImg(DEFAULT_TOP_IMG);
    setOnFootImg("");
    setUrlOpenSlots({ speaker: false, side: false, top: false, onFoot: false });
    setColorways([makeColorwayDraft(0)]);
    setAvailableStores([...ALL_STORE_IDS]);
    setIsNewArrival(true);
    setIsBestSeller(false);
    setIsFeatured(true);
    if (closeForm) setFormOpen(false);
  }

  function openNewSlipperForm() {
    if (formOpen && !editingSlug) {
      setFormOpen(false);
      return;
    }
    resetForm(false);
    setError("");
    setMessage("");
    setFormOpen(true);
  }

  function populateEdit(p: AdminProduct) {
    setEditingSlug(p.slug);
    setProductCode(p.productCode);
    setName(p.name);
    setCollectionName(p.collectionName);
    setCategory(p.category);
    setStyle(p.style);
    setPriceGHSDraft(String(p.priceGHS));
    setDescription(p.description);
    setSpeakerImg(p.images.speaker);
    setSideImg(p.images.side);
    setTopImg(p.images.top);
    setOnFootImg(p.images.onFoot || "");
    setUrlOpenSlots({ speaker: false, side: false, top: false, onFoot: false });

    const mappedColorways: ColorwayDraft[] =
      p.variants.length > 0
        ? p.variants.map((v, idx) => {
            const stockMap: Record<string, string> = {};
            for (const sz of DEFAULT_SIZES) {
              stockMap[sz] = "0";
            }
            for (const s of v.sizes) {
              stockMap[s.size] = String(Math.max(0, s.stock));
            }
            const customSpeaker = (v.images?.speaker || "").trim();
            const customSide = (v.images?.side || "").trim();
            const customTop = (v.images?.top || "").trim();
            const hasCustomPhotos = Boolean(
              customSpeaker || customSide || customTop
            );
            return makeColorwayDraft(idx, {
              colorName: v.colorName,
              colorHex: v.colorHex,
              sizeStocks: stockMap,
              customPhotosOpen: hasCustomPhotos,
              images: {
                speaker: customSpeaker,
                side: customSide,
                top: customTop,
              },
            });
          })
        : [makeColorwayDraft(0)];

    setColorways(mappedColorways);
    setAvailableStores(
      Array.isArray(p.availableStores)
        ? p.availableStores.filter((id) => ALL_STORE_IDS.includes(id))
        : [...ALL_STORE_IDS]
    );
    setIsNewArrival(p.flags.isNewArrival);
    setIsBestSeller(p.flags.isBestSeller);
    setIsFeatured(p.flags.isFeatured);
    setError("");
    setMessage("");
    setPublishedNotice(null);
    setConfirmDeleteSlug(null);
    setFormOpen(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function addColorway() {
    setColorways((prev) => [...prev, makeColorwayDraft(prev.length)]);
  }

  function toggleAvailableStore(storeId: string) {
    setAvailableStores((prev) =>
      prev.includes(storeId)
        ? prev.filter((id) => id !== storeId)
        : [...prev, storeId]
    );
  }

  function removeColorway(id: string) {
    setColorways((prev) =>
      prev.length <= 1 ? prev : prev.filter((c) => c.id !== id)
    );
  }

  function updateColorwayField(
    id: string,
    field: "colorName" | "colorHex",
    value: string
  ) {
    setColorways((prev) =>
      prev.map((cw) => (cw.id === id ? { ...cw, [field]: value } : cw))
    );
  }

  function updateColorwaySizeStockDraft(
    id: string,
    size: string,
    rawValue: string
  ) {
    if (rawValue !== "" && !/^\d*$/.test(rawValue)) return;
    setColorways((prev) =>
      prev.map((cw) =>
        cw.id === id
          ? {
              ...cw,
              sizeStocks: {
                ...cw.sizeStocks,
                [size]: rawValue,
              },
            }
          : cw
      )
    );
  }

  function normalizeColorwaySizeStock(id: string, size: string) {
    setColorways((prev) =>
      prev.map((cw) => {
        if (cw.id !== id) return cw;
        const parsed = Number.parseInt(cw.sizeStocks[size] || "", 10);
        const safe = Number.isNaN(parsed) ? 0 : Math.max(0, parsed);
        return {
          ...cw,
          sizeStocks: {
            ...cw.sizeStocks,
            [size]: String(safe),
          },
        };
      })
    );
  }

  function toggleColorwayCustomPhotos(id: string) {
    setColorways((prev) =>
      prev.map((cw) =>
        cw.id === id ? { ...cw, customPhotosOpen: !cw.customPhotosOpen } : cw
      )
    );
  }

  function updateColorwayImage(
    id: string,
    slot: ColorwayImageSlot,
    value: string
  ) {
    setColorways((prev) =>
      prev.map((cw) =>
        cw.id === id
          ? {
              ...cw,
              images: {
                ...cw.images,
                [slot]: value,
              },
            }
          : cw
      )
    );
  }

  async function handleColorwayImageUpload(
    id: string,
    slot: ColorwayImageSlot,
    file: File
  ) {
    if (uploadingSlot || uploadingColorwayKey) return;
    const uploadKey = `${id}:${slot}`;
    setError("");
    setUploadingColorwayKey(uploadKey);
    setMessage("Uploading colorway photo...");
    const formData = new FormData();
    formData.append("file", file);
    const result = await safeFetchJson<{ url?: string; error?: string }>(
      "/api/upload",
      { method: "POST", body: formData }
    );
    if (!result.ok || !result.data?.url) {
      setMessage("");
      setError(result.error || "Upload failed.");
    } else {
      updateColorwayImage(id, slot, result.data.url);
      setMessage("Colorway photo uploaded.");
    }
    setUploadingColorwayKey(null);
  }

  async function handleUpload(
    slotKey: ImageSlotKey,
    file: File,
    setter: React.Dispatch<React.SetStateAction<string>>
  ) {
    if (uploadingSlot || uploadingColorwayKey) return;
    setError("");
    setUploadingSlot(slotKey);
    setMessage("Uploading portrait image...");
    const formData = new FormData();
    formData.append("file", file);
    const result = await safeFetchJson<{ url?: string; error?: string }>(
      "/api/upload",
      { method: "POST", body: formData }
    );
    if (!result.ok || !result.data?.url) {
      setMessage("");
      setError(result.error || "Upload failed.");
    } else {
      setter(result.data.url);
      setMessage("Portrait image uploaded.");
    }
    setUploadingSlot(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (saving || uploadingSlot || uploadingColorwayKey) return;

    const parsedPrice = Number.parseFloat(priceGHSDraft);
    if (Number.isNaN(parsedPrice) || parsedPrice < 50) {
      setError("Enter a valid slipper price of at least GHS 50.");
      return;
    }

    if (editingSlug) {
      const trimmedCode = productCode.trim();
      if (!/^[A-Z0-9-]{2,32}$/i.test(trimmedCode)) {
        setError(
          "Product code must be 2-32 characters using letters, numbers, and hyphens only."
        );
        return;
      }
    }

    const imageEntries: { label: string; value: string }[] = [
      { label: "Front view", value: speakerImg.trim() },
      { label: "Side view", value: sideImg.trim() },
      { label: "Top view", value: topImg.trim() },
    ];
    for (const img of imageEntries) {
      if (!isAllowedPreviewImageSrc(img.value)) {
        setError(`${img.label}: ${ALLOWED_IMAGE_URL_ERROR}`);
        return;
      }
    }

    const trimmedOnFoot = onFootImg.trim();
    if (trimmedOnFoot && !isAllowedPreviewImageSrc(trimmedOnFoot)) {
      setError(`On-foot lifestyle: ${ALLOWED_IMAGE_URL_ERROR}`);
      return;
    }

    for (const cw of colorways) {
      const cwLabel = cw.colorName.trim() || "Colorway";
      const customEntries: { label: string; value: string }[] = [
        { label: "Front view", value: cw.images.speaker.trim() },
        { label: "Side view", value: cw.images.side.trim() },
        { label: "Top view", value: cw.images.top.trim() },
      ];
      for (const entry of customEntries) {
        if (entry.value && !isAllowedPreviewImageSrc(entry.value)) {
          setError(`${cwLabel} (${entry.label}): ${ALLOWED_IMAGE_URL_ERROR}`);
          return;
        }
      }
    }

    const cleanedVariants = colorways
      .map((cw) => {
        const customSpeaker = cw.images.speaker.trim();
        const customSide = cw.images.side.trim();
        const customTop = cw.images.top.trim();
        const hasCustomImages = Boolean(
          customSpeaker || customSide || customTop
        );
        return {
          colorName: cw.colorName.trim(),
          colorHex: cw.colorHex.trim() || "#6F4E37",
          sizes: Object.entries(cw.sizeStocks)
            .map(([size, stockStr]) => {
              const parsedStock = Number.parseInt(stockStr, 10);
              return {
                size: size.trim(),
                stock: Number.isNaN(parsedStock)
                  ? 0
                  : Math.max(0, parsedStock),
              };
            })
            .filter((s) => s.size.length > 0),
          ...(hasCustomImages
            ? {
                images: {
                  ...(customSpeaker ? { speaker: customSpeaker } : {}),
                  ...(customSide ? { side: customSide } : {}),
                  ...(customTop ? { top: customTop } : {}),
                },
              }
            : {}),
        };
      })
      .filter((v) => v.colorName.length > 0);

    if (cleanedVariants.length === 0) {
      setError("Please add at least one colorway with a color name.");
      return;
    }

    const seenColors = new Set<string>();
    for (const variant of cleanedVariants) {
      const colorKey = variant.colorName.toLowerCase();
      if (seenColors.has(colorKey)) {
        setError(
          `Duplicate colorway "${variant.colorName}" is not allowed. Use a unique name for each colorway.`
        );
        return;
      }
      seenColors.add(colorKey);

      if (variant.sizes.length === 0) {
        setError(
          `Colorway "${variant.colorName}" must include at least one EU size.`
        );
        return;
      }

      const seenSizes = new Set<string>();
      for (const s of variant.sizes) {
        const sizeKey = s.size.toLowerCase();
        if (seenSizes.has(sizeKey)) {
          setError(
            `Colorway "${variant.colorName}" contains duplicate size "EU ${s.size}".`
          );
          return;
        }
        seenSizes.add(sizeKey);
      }
    }

    setSaving(true);
    setMessage("");
    setError("");
    setPublishedNotice(null);

    const nextAutoCode = computeNextProductCode(products);
    const payload = {
      ...(editingSlug && productCode.trim()
        ? { productCode: productCode.toUpperCase().trim() }
        : {}),
      name: name.trim(),
      collectionName: collectionName.trim(),
      category,
      style: style.trim(),
      priceGHS: Math.max(50, Math.round(parsedPrice)),
      description: description.trim(),
      images: {
        speaker: speakerImg.trim(),
        side: sideImg.trim(),
        top: topImg.trim(),
        ...(trimmedOnFoot
          ? { onFoot: trimmedOnFoot }
          : editingSlug
            ? { onFoot: "" }
            : {}),
      },
      variants: cleanedVariants,
      availableStores,
      flags: { isNewArrival, isBestSeller, isFeatured },
    };

    const wasEditing = Boolean(editingSlug);
    const result = await safeFetchJson<{
      product?: {
        slug?: string;
        name?: string;
        productCode?: string;
        priceGHS?: number;
      };
      error?: string;
    }>(editingSlug ? `/api/products/${editingSlug}` : "/api/products", {
      method: editingSlug ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (!result.ok) {
      setError(result.error || "Could not save slipper.");
    } else {
      const savedSlug = result.data?.product?.slug || editingSlug || "";
      const savedName = result.data?.product?.name || payload.name;
      const savedCode =
        result.data?.product?.productCode || payload.productCode || nextAutoCode;
      const savedPrice = result.data?.product?.priceGHS ?? payload.priceGHS;
      setPublishedNotice({
        productCode: savedCode,
        name: savedName,
        slug: savedSlug,
        priceGHS: savedPrice,
        action: wasEditing ? "updated" : "published",
      });
      setMessage(
        wasEditing
          ? "Slipper updated on the live storefront."
          : "Slipper published to the live storefront."
      );
      resetForm(true);
      await loadProducts({ silent: true });
    }
    setSaving(false);
  }

  async function handleConfirmDelete(slug: string, slipperName: string) {
    if (deletingSlug) return;
    setDeletingSlug(slug);
    setError("");
    setMessage("");
    setPublishedNotice(null);
    const result = await safeFetchJson<{ error?: string }>(
      `/api/products/${slug}`,
      { method: "DELETE" }
    );
    if (!result.ok) {
      setError(result.error || "Could not delete product.");
    } else {
      if (editingSlug === slug) {
        resetForm(true);
      }
      setConfirmDeleteSlug(null);
      setMessage(`${slipperName} removed from catalog and live storefront.`);
      await loadProducts({ silent: true });
    }
    setDeletingSlug(null);
  }

  const imageSlots: {
    key: ImageSlotKey;
    label: string;
    value: string;
    setter: React.Dispatch<React.SetStateAction<string>>;
    optional?: boolean;
  }[] = [
    {
      key: "speaker",
      label: "Front view (3:4)",
      value: speakerImg,
      setter: setSpeakerImg,
    },
    {
      key: "side",
      label: "Side view (3:4)",
      value: sideImg,
      setter: setSideImg,
    },
    {
      key: "top",
      label: "Top view (3:4)",
      value: topImg,
      setter: setTopImg,
    },
    {
      key: "onFoot",
      label: "On-foot lifestyle (3:4)",
      value: onFootImg,
      setter: setOnFootImg,
      optional: true,
    },
  ];

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-hairline pb-4 sm:pb-5">
        <div>
          <p className="text-xs text-ink-muted">Catalog operations</p>
          <h1 className="mt-1 font-serif text-2xl font-normal text-espresso sm:text-3xl">
            Products manager
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {formOpen && editingSlug && (
            <button
              type="button"
              onClick={() => resetForm(true)}
              className={`h-11 rounded-[4px] border border-hairline bg-studio px-4 text-xs font-medium text-espresso hover:border-espresso transition-colors duration-150 lg:h-9 ${FOCUS_RING}`}
            >
              Cancel edit
            </button>
          )}
          <button
            type="button"
            onClick={openNewSlipperForm}
            className={`inline-flex h-11 items-center gap-1.5 rounded-[4px] px-4 text-xs font-medium transition-colors duration-150 lg:h-9 ${FOCUS_RING} ${
              formOpen && !editingSlug
                ? "border border-hairline bg-studio text-espresso hover:border-espresso"
                : "bg-espresso text-alabaster hover:bg-coffee"
            }`}
          >
            {formOpen && !editingSlug ? (
              <>
                <X size={16} strokeWidth={1.5} />
                <span>Close form</span>
              </>
            ) : (
              <>
                <Plus size={16} strokeWidth={1.5} />
                <span>Add new slipper</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Instant Storefront Publish Confirmation */}
      {publishedNotice && (
        <div
          role="status"
          className="flex flex-col gap-3 rounded-[6px] border border-coffee/40 bg-beige/50 px-4 py-3.5 text-xs sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5 text-espresso">
            <CheckCircle2
              size={16}
              strokeWidth={1.5}
              className="mt-0.5 shrink-0 text-coffee"
            />
            <div>
              <p className="font-medium">
                <span className="uppercase tabular-nums">
                  {publishedNotice.productCode}
                </span>{" "}
                · {publishedNotice.name}{" "}
                {publishedNotice.action === "published"
                  ? "is now live on the storefront"
                  : "has been updated on the live storefront"}
              </p>
              <p className="mt-0.5 text-ink-secondary">
                Storefront collections and product pages were revalidated
                immediately.
              </p>
            </div>
          </div>
          {publishedNotice.slug && (
            <div className="flex flex-wrap items-center gap-2">
              <a
                href={buildWhatsAppShareUrl({
                  name: publishedNotice.name,
                  productCode: publishedNotice.productCode,
                  slug: publishedNotice.slug,
                  priceGHS: publishedNotice.priceGHS,
                })}
                target="_blank"
                rel="noopener noreferrer"
                className={`inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-[4px] border border-hairline bg-studio px-3 text-xs font-medium text-espresso hover:border-espresso transition-colors duration-150 lg:h-9 ${FOCUS_RING}`}
              >
                <Share2 size={16} strokeWidth={1.5} />
                <span>Share to WhatsApp</span>
              </a>
              <button
                type="button"
                onClick={() => handleCopyProductLink(publishedNotice.slug)}
                className={`inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-[4px] border border-hairline bg-studio px-3 text-xs font-medium text-espresso hover:border-espresso transition-colors duration-150 lg:h-9 ${FOCUS_RING}`}
              >
                {copiedSlug === publishedNotice.slug ? (
                  <>
                    <Check size={16} strokeWidth={1.5} className="text-coffee" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy size={16} strokeWidth={1.5} />
                    <span>Copy link</span>
                  </>
                )}
              </button>
              <Link
                href={`/product/${publishedNotice.slug}`}
                target="_blank"
                rel="noopener noreferrer"
                className={`inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-[4px] bg-espresso px-3.5 text-xs font-medium text-alabaster hover:bg-coffee transition-colors duration-150 lg:h-9 ${FOCUS_RING}`}
              >
                <span>View live</span>
                <ExternalLink size={16} strokeWidth={1.5} />
              </Link>
            </div>
          )}
        </div>
      )}

      {!formOpen && message && !publishedNotice && (
        <p role="status" className="text-xs text-coffee">
          {message}
        </p>
      )}

      {!formOpen && error && (
        <div
          role="alert"
          className="rounded-[4px] border border-red-300 bg-red-50 px-4 py-3 text-xs text-red-800"
        >
          {error}
        </div>
      )}

      {/* Collapsible Add / Edit Slipper Form */}
      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="space-y-5 rounded-[6px] border border-hairline bg-studio p-4 sm:space-y-6 sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline pb-3">
            <h2 className="text-sm font-medium text-espresso">
              {editingSlug
                ? `Editing ${productCode.toUpperCase()}`
                : "Add new slipper model"}
            </h2>
            {message && (
              <span role="status" className="text-xs text-coffee">
                {message}
              </span>
            )}
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-[4px] border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs text-red-800"
            >
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label
                  htmlFor="product-code"
                  className="block text-xs text-ink-muted"
                >
                  Product code
                </label>
                {!editingSlug && (
                  <span className="text-[11px] text-coffee">
                    Auto-generated
                  </span>
                )}
              </div>
              {editingSlug ? (
                <input
                  id="product-code"
                  type="text"
                  required
                  value={productCode}
                  onChange={(e) => setProductCode(e.target.value)}
                  placeholder="SLD-007"
                  className={`h-11 w-full rounded-[4px] border border-hairline bg-alabaster px-3 text-sm uppercase tabular-nums text-espresso focus:border-espresso lg:h-10 ${FOCUS_RING}`}
                />
              ) : (
                <input
                  id="product-code"
                  type="text"
                  readOnly
                  aria-describedby="product-code-auto-hint"
                  value={computeNextProductCode(products)}
                  className={`h-11 w-full cursor-default rounded-[4px] border border-hairline bg-beige/40 px-3 text-sm uppercase tabular-nums text-ink-secondary lg:h-10 ${FOCUS_RING}`}
                />
              )}
              {!editingSlug && (
                <p
                  id="product-code-auto-hint"
                  className="mt-1 text-[11px] text-ink-muted"
                >
                  Assigned sequentially on save.
                </p>
              )}
            </div>
            <div className="lg:col-span-2">
              <label
                htmlFor="product-name"
                className="mb-1 block text-xs text-ink-muted"
              >
                Slipper name
              </label>
              <input
                id="product-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Labadi Suede Slipper"
                className={`h-11 w-full rounded-[4px] border border-hairline bg-alabaster px-3 text-sm text-espresso focus:border-espresso lg:h-10 ${FOCUS_RING}`}
              />
            </div>

            <div>
              <label
                htmlFor="product-collection"
                className="mb-1 block text-xs text-ink-muted"
              >
                Collection
              </label>
              <input
                id="product-collection"
                type="text"
                required
                value={collectionName}
                onChange={(e) => setCollectionName(e.target.value)}
                className={`h-11 w-full rounded-[4px] border border-hairline bg-alabaster px-3 text-sm text-espresso focus:border-espresso lg:h-10 ${FOCUS_RING}`}
              />
            </div>

            <div>
              <label
                htmlFor="product-category"
                className="mb-1 block text-xs text-ink-muted"
              >
                Category
              </label>
              <select
                id="product-category"
                value={category}
                onChange={(e) =>
                  setCategory(e.target.value as "Men" | "Women" | "Unisex")
                }
                className={`h-11 w-full rounded-[4px] border border-hairline bg-alabaster px-3 text-sm text-espresso focus:border-espresso lg:h-10 ${FOCUS_RING}`}
              >
                <option value="Unisex">Unisex</option>
                <option value="Women">Women</option>
                <option value="Men">Men</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="product-price"
                className="mb-1 block text-xs text-ink-muted"
              >
                Price (GHS)
              </label>
              <input
                id="product-price"
                type="number"
                inputMode="numeric"
                required
                min={50}
                value={priceGHSDraft}
                onChange={(e) => setPriceGHSDraft(e.target.value)}
                onBlur={() => {
                  const parsed = Number.parseFloat(priceGHSDraft);
                  if (!Number.isNaN(parsed)) {
                    setPriceGHSDraft(String(Math.max(50, Math.round(parsed))));
                  }
                }}
                className={`h-11 w-full rounded-[4px] border border-hairline bg-alabaster px-3 text-sm tabular-nums text-espresso focus:border-espresso lg:h-10 ${FOCUS_RING}`}
              />
            </div>

            <div className="lg:col-span-3">
              <label
                htmlFor="product-style"
                className="mb-1 block text-xs text-ink-muted"
              >
                Style
              </label>
              <input
                id="product-style"
                type="text"
                required
                value={style}
                onChange={(e) => setStyle(e.target.value)}
                placeholder="Leather Slipper, Platform Slide..."
                className={`h-11 w-full rounded-[4px] border border-hairline bg-alabaster px-3 text-sm text-espresso focus:border-espresso lg:h-10 ${FOCUS_RING}`}
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="product-description"
              className="mb-1 block text-xs text-ink-muted"
            >
              Description
            </label>
            <textarea
              id="product-description"
              required
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className={`w-full rounded-[4px] border border-hairline bg-alabaster p-3 text-sm text-espresso focus:border-espresso ${FOCUS_RING}`}
            />
          </div>

          {/* 3:4 Portrait Image Inputs — Tap-to-Upload Frame First, Quiet Paste URL Toggle */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {imageSlots.map((slot) => {
              const inputId = `product-img-${slot.key}`;
              const isUploading = uploadingSlot === slot.key;
              const canPreview = isAllowedPreviewImageSrc(slot.value);
              const hasInvalidUrl = Boolean(slot.value.trim()) && !canPreview;
              const isUrlOpen = urlOpenSlots[slot.key] || hasInvalidUrl;

              return (
                <div
                  key={slot.key}
                  className="flex min-w-0 flex-col gap-2.5 rounded-[4px] border border-hairline bg-alabaster/50 p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-medium text-espresso">
                      {slot.label}
                      {slot.optional && (
                        <span className="ml-1 font-normal text-ink-muted">
                          (optional)
                        </span>
                      )}
                    </span>
                    <div className="flex shrink-0 items-center gap-1">
                      {slot.optional && slot.value.trim() && (
                        <button
                          type="button"
                          onClick={() => slot.setter("")}
                          className={`inline-flex min-h-8 items-center rounded-[4px] px-1.5 text-[11px] text-ink-muted hover:text-red-700 transition-colors duration-150 ${FOCUS_RING}`}
                        >
                          Clear
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setUrlOpenSlots((prev) => ({
                            ...prev,
                            [slot.key]: !prev[slot.key],
                          }))
                        }
                        className={`inline-flex min-h-8 items-center gap-1 rounded-[4px] px-1.5 text-[11px] text-ink-muted hover:text-espresso transition-colors duration-150 ${FOCUS_RING}`}
                      >
                        <Link2 size={16} strokeWidth={1.5} />
                        <span>{isUrlOpen ? "Hide URL" : "Paste URL"}</span>
                      </button>
                    </div>
                  </div>

                  <label
                    className={`group relative block aspect-[3/4] w-full overflow-hidden rounded-[4px] border bg-studio transition-colors duration-150 focus-within:ring-2 focus-within:ring-coffee/40 ${
                      hasInvalidUrl
                        ? "border-red-400"
                        : "border-hairline hover:border-coffee"
                    } ${uploadingSlot || uploadingColorwayKey ? "cursor-not-allowed opacity-70" : "cursor-pointer"}`}
                  >
                    {canPreview ? (
                      <Image
                        src={slot.value.trim()}
                        alt={`${name || "Slipper"} ${slot.label.toLowerCase()}`}
                        fill
                        sizes="(max-width: 640px) 100vw, 240px"
                        className="object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center gap-2 px-3 text-center text-xs text-ink-muted">
                        <Upload size={18} strokeWidth={1.5} />
                        <span>
                          {slot.optional
                            ? "Optional on-foot 3:4 photo"
                            : "Tap to upload 3:4 photo"}
                        </span>
                      </div>
                    )}

                    <div className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1.5 border-t border-hairline bg-studio/95 px-2.5 py-2 text-xs font-medium text-espresso transition-colors duration-150 group-hover:text-coffee">
                      {isUploading ? (
                        <Loader2
                          size={16}
                          strokeWidth={1.5}
                          className="shrink-0 animate-spin text-coffee"
                        />
                      ) : (
                        <Upload
                          size={16}
                          strokeWidth={1.5}
                          className="shrink-0 text-coffee"
                        />
                      )}
                      <span className="truncate">
                        {isUploading
                          ? "Uploading..."
                          : canPreview
                            ? "Tap to replace photo"
                            : "Tap to upload"}
                      </span>
                    </div>

                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      disabled={Boolean(uploadingSlot || uploadingColorwayKey)}
                      className="sr-only"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleUpload(slot.key, f, slot.setter);
                        e.target.value = "";
                      }}
                    />
                  </label>

                  {isUrlOpen && (
                    <div className="space-y-1">
                      <label
                        htmlFor={inputId}
                        className="block text-[11px] text-ink-muted"
                      >
                        Image URL
                      </label>
                      <input
                        id={inputId}
                        type="text"
                        required={!slot.optional}
                        value={slot.value}
                        onChange={(e) => slot.setter(e.target.value)}
                        placeholder="https://res.cloudinary.com/... or /images/..."
                        className={`h-11 w-full min-w-0 rounded-[4px] border bg-studio px-2.5 text-xs text-espresso focus:border-espresso lg:h-9 ${FOCUS_RING} ${
                          hasInvalidUrl ? "border-red-400" : "border-hairline"
                        }`}
                      />
                      {hasInvalidUrl && (
                        <p className="text-[11px] text-red-700">
                          Use a Cloudinary URL (https://res.cloudinary.com/...)
                          or a built-in /images/... path.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Multi-Colorway & EU Size Stock Matrix */}
          <div className="space-y-4 border-t border-hairline pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-medium text-espresso tabular-nums">
                  Colorways &amp; EU size stock ({colorways.length})
                </p>
                <p className="text-[11px] text-ink-muted">
                  Configure each colorway and its live stock count per EU size
                </p>
              </div>
              <button
                type="button"
                onClick={addColorway}
                className={`inline-flex h-11 items-center gap-1.5 rounded-[4px] border border-espresso bg-studio px-3 text-xs font-medium text-espresso hover:bg-espresso hover:text-alabaster transition-colors duration-150 lg:h-9 ${FOCUS_RING}`}
              >
                <Plus size={16} strokeWidth={1.5} />
                <span>Add colorway</span>
              </button>
            </div>

            <div className="space-y-4">
              {colorways.map((cw, idx) => (
                <div
                  key={cw.id}
                  className="space-y-4 rounded-[4px] border border-hairline bg-alabaster/50 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline pb-2.5">
                    <div className="flex items-center gap-2">
                      <span
                        aria-hidden="true"
                        style={{ backgroundColor: cw.colorHex || "#6F4E37" }}
                        className="h-3.5 w-3.5 shrink-0 border border-hairline"
                      />
                      <span className="text-xs font-medium text-espresso tabular-nums">
                        Colorway {idx + 1}
                      </span>
                    </div>
                    {colorways.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeColorway(cw.id)}
                        className={`inline-flex h-11 items-center gap-1.5 rounded-[4px] border border-hairline bg-studio px-3 text-xs font-medium text-ink-muted hover:border-red-300 hover:text-red-700 transition-colors duration-150 lg:h-8 lg:px-2.5 lg:text-[11px] ${FOCUS_RING}`}
                      >
                        <Trash2 size={16} strokeWidth={1.5} />
                        <span>Remove colorway</span>
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor={`cw-name-${cw.id}`}
                        className="mb-1 block text-xs text-ink-muted"
                      >
                        Color name
                      </label>
                      <input
                        id={`cw-name-${cw.id}`}
                        type="text"
                        required
                        value={cw.colorName}
                        onChange={(e) =>
                          updateColorwayField(
                            cw.id,
                            "colorName",
                            e.target.value
                          )
                        }
                        placeholder="Coffee Brown, Espresso Black..."
                        className={`h-11 w-full rounded-[4px] border border-hairline bg-studio px-3 text-sm text-espresso focus:border-espresso lg:h-10 ${FOCUS_RING}`}
                      />
                    </div>

                    <div className="min-w-0">
                      <label
                        htmlFor={`cw-hex-${cw.id}`}
                        className="mb-1 block text-xs text-ink-muted"
                      >
                        Color hex
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          aria-label={`Pick color for colorway ${idx + 1}`}
                          value={
                            /^#[0-9A-Fa-f]{6}$/.test(cw.colorHex)
                              ? cw.colorHex
                              : "#6F4E37"
                          }
                          onChange={(e) =>
                            updateColorwayField(
                              cw.id,
                              "colorHex",
                              e.target.value
                            )
                          }
                          className={`h-11 w-12 shrink-0 cursor-pointer rounded-[4px] border border-hairline bg-studio p-1 lg:h-10 ${FOCUS_RING}`}
                        />
                        <input
                          id={`cw-hex-${cw.id}`}
                          type="text"
                          value={cw.colorHex}
                          onChange={(e) =>
                            updateColorwayField(
                              cw.id,
                              "colorHex",
                              e.target.value
                            )
                          }
                          className={`h-11 min-w-0 flex-1 rounded-[4px] border border-hairline bg-studio px-3 text-sm tabular-nums text-espresso focus:border-espresso lg:h-10 ${FOCUS_RING}`}
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <p className="mb-2 text-[11px] text-ink-muted">
                      Stock per EU size
                    </p>
                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-9">
                      {Object.entries(cw.sizeStocks).map(([sz, countDraft]) => {
                        const sizeInputId = `cw-${cw.id}-eu-${sz}`;
                        return (
                          <div
                            key={sz}
                            className="rounded-[4px] border border-hairline bg-studio p-2.5 transition-colors duration-150 focus-within:border-espresso focus-within:ring-2 focus-within:ring-coffee/30"
                          >
                            <label
                              htmlFor={sizeInputId}
                              className="block text-[11px] text-ink-muted tabular-nums"
                            >
                              EU {sz}
                            </label>
                            <input
                              id={sizeInputId}
                              type="text"
                              inputMode="numeric"
                              value={countDraft}
                              onChange={(e) =>
                                updateColorwaySizeStockDraft(
                                  cw.id,
                                  sz,
                                  e.target.value
                                )
                              }
                              onBlur={() =>
                                normalizeColorwaySizeStock(cw.id, sz)
                              }
                              className="mt-1 w-full bg-transparent text-sm font-medium text-espresso tabular-nums focus:outline-none"
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Collapsible Optional Per-Colorway Photos */}
                  <div className="border-t border-hairline pt-3">
                    {(() => {
                      const customCount = [
                        cw.images.speaker,
                        cw.images.side,
                        cw.images.top,
                      ].filter((u) => u.trim().length > 0).length;
                      const customSlots: {
                        key: ColorwayImageSlot;
                        label: string;
                      }[] = [
                        { key: "speaker", label: "Front view URL" },
                        { key: "side", label: "Side view URL" },
                        { key: "top", label: "Top view URL" },
                      ];
                      return (
                        <>
                          <button
                            type="button"
                            onClick={() => toggleColorwayCustomPhotos(cw.id)}
                            aria-expanded={cw.customPhotosOpen}
                            className={`flex w-full items-center justify-between gap-2 rounded-[4px] py-1.5 text-left text-xs text-espresso hover:text-coffee transition-colors duration-150 ${FOCUS_RING}`}
                          >
                            <span className="flex flex-wrap items-center gap-2 font-medium">
                              <span>Custom photos for this colorway</span>
                              <span className="text-[11px] font-normal text-ink-muted tabular-nums">
                                {customCount > 0
                                  ? `${customCount} set`
                                  : "Optional — blank inherits main photos"}
                              </span>
                            </span>
                            {cw.customPhotosOpen ? (
                              <ChevronUp
                                size={16}
                                strokeWidth={1.5}
                                className="shrink-0 text-ink-muted"
                              />
                            ) : (
                              <ChevronDown
                                size={16}
                                strokeWidth={1.5}
                                className="shrink-0 text-ink-muted"
                              />
                            )}
                          </button>

                          {cw.customPhotosOpen && (
                            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                              {customSlots.map((slot) => {
                                const val = cw.images[slot.key];
                                const trimmedVal = val.trim();
                                const isInvalid =
                                  Boolean(trimmedVal) &&
                                  !isAllowedPreviewImageSrc(trimmedVal);
                                const uploadKey = `${cw.id}:${slot.key}`;
                                const isUploadingThis =
                                  uploadingColorwayKey === uploadKey;
                                const inputId = `cw-${cw.id}-img-${slot.key}`;

                                return (
                                  <div
                                    key={slot.key}
                                    className="space-y-1.5 rounded-[4px] border border-hairline bg-studio p-2.5"
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <label
                                        htmlFor={inputId}
                                        className="text-[11px] font-medium text-espresso"
                                      >
                                        {slot.label}
                                      </label>
                                      <label
                                        className={`inline-flex cursor-pointer items-center gap-1 text-[11px] text-coffee hover:text-espresso ${
                                          uploadingSlot || uploadingColorwayKey
                                            ? "pointer-events-none opacity-60"
                                            : ""
                                        }`}
                                      >
                                        {isUploadingThis ? (
                                          <Loader2
                                            size={16}
                                            strokeWidth={1.5}
                                            className="animate-spin"
                                          />
                                        ) : (
                                          <Upload size={16} strokeWidth={1.5} />
                                        )}
                                        <span>
                                          {isUploadingThis
                                            ? "Uploading..."
                                            : "Upload"}
                                        </span>
                                        <input
                                          type="file"
                                          accept="image/jpeg,image/png,image/webp"
                                          disabled={Boolean(
                                            uploadingSlot ||
                                              uploadingColorwayKey
                                          )}
                                          className="sr-only"
                                          onChange={(e) => {
                                            const f = e.target.files?.[0];
                                            if (f) {
                                              handleColorwayImageUpload(
                                                cw.id,
                                                slot.key,
                                                f
                                              );
                                            }
                                            e.target.value = "";
                                          }}
                                        />
                                      </label>
                                    </div>
                                    <input
                                      id={inputId}
                                      type="text"
                                      value={val}
                                      onChange={(e) =>
                                        updateColorwayImage(
                                          cw.id,
                                          slot.key,
                                          e.target.value
                                        )
                                      }
                                      placeholder="Inherit main photo"
                                      className={`h-10 w-full min-w-0 rounded-[4px] border bg-alabaster px-2.5 text-xs text-espresso focus:border-espresso lg:h-9 ${FOCUS_RING} ${
                                        isInvalid
                                          ? "border-red-400"
                                          : "border-hairline"
                                      }`}
                                    />
                                    {isInvalid && (
                                      <p className="text-[11px] text-red-700">
                                        Use a Cloudinary URL or /images/... path.
                                      </p>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </>
                      );
                    })()}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Store Availability */}
          <div className="space-y-3 rounded-[6px] border border-hairline bg-alabaster/40 p-3.5 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="flex items-center gap-1.5 text-xs font-medium text-espresso">
                  <MapPin size={15} strokeWidth={1.5} className="text-coffee" />
                  <span>Store availability</span>
                </p>
                <p className="mt-0.5 text-[11px] text-ink-muted">
                  Tick the SLIDESOL shops where this slipper is stocked (leave both unticked for online-only).
                </p>
              </div>
              <span className="text-[11px] font-medium text-coffee tabular-nums">
                {availableStores.length === 0
                  ? "Online only"
                  : `${availableStores.length} of ${SITE_CONFIG.stores.length} selected`}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {SITE_CONFIG.stores.map((store) => {
                const checked = availableStores.includes(store.id);
                const checkboxId = `store-availability-${store.id}`;
                return (
                  <label
                    key={store.id}
                    htmlFor={checkboxId}
                    className={`flex min-h-11 cursor-pointer items-start gap-3 rounded-[4px] border p-3 transition-colors duration-150 ${
                      checked
                        ? "border-coffee bg-studio"
                        : "border-hairline bg-studio/60 hover:border-espresso/40"
                    }`}
                  >
                    <input
                      id={checkboxId}
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleAvailableStore(store.id)}
                      className={`mt-0.5 h-4 w-4 shrink-0 accent-coffee ${FOCUS_RING}`}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs font-medium text-espresso">
                        {store.name}
                      </span>
                      <span className="mt-0.5 block text-[11px] text-ink-muted">
                        {store.address} · {store.plusCode}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs">
            <label
              htmlFor="flag-new-arrival"
              className="inline-flex min-h-11 cursor-pointer items-center gap-2 lg:min-h-9"
            >
              <input
                id="flag-new-arrival"
                type="checkbox"
                checked={isNewArrival}
                onChange={(e) => setIsNewArrival(e.target.checked)}
                className={`h-4 w-4 shrink-0 accent-coffee ${FOCUS_RING}`}
              />
              <span>New arrival</span>
            </label>
            <label
              htmlFor="flag-best-seller"
              className="inline-flex min-h-11 cursor-pointer items-center gap-2 lg:min-h-9"
            >
              <input
                id="flag-best-seller"
                type="checkbox"
                checked={isBestSeller}
                onChange={(e) => setIsBestSeller(e.target.checked)}
                className={`h-4 w-4 shrink-0 accent-coffee ${FOCUS_RING}`}
              />
              <span>Best seller</span>
            </label>
            <label
              htmlFor="flag-featured"
              className="inline-flex min-h-11 cursor-pointer items-center gap-2 lg:min-h-9"
            >
              <input
                id="flag-featured"
                type="checkbox"
                checked={isFeatured}
                onChange={(e) => setIsFeatured(e.target.checked)}
                className={`h-4 w-4 shrink-0 accent-coffee ${FOCUS_RING}`}
              />
              <span>Featured</span>
            </label>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <button
              type="submit"
              disabled={saving || Boolean(uploadingSlot || uploadingColorwayKey)}
              className={`inline-flex h-11 w-full items-center justify-center gap-2 rounded-[4px] bg-espresso px-5 text-xs font-medium text-alabaster hover:bg-coffee transition-colors duration-150 disabled:opacity-60 sm:w-auto lg:h-9 ${FOCUS_RING}`}
            >
              <Plus size={16} strokeWidth={1.5} />
              <span>
                {saving
                  ? "Saving..."
                  : editingSlug
                    ? "Update slipper"
                    : "Publish slipper to storefront"}
              </span>
            </button>
            <button
              type="button"
              onClick={() => resetForm(true)}
              className={`inline-flex h-11 w-full items-center justify-center rounded-[4px] border border-hairline bg-studio px-4 text-xs font-medium text-espresso hover:border-espresso transition-colors duration-150 sm:w-auto lg:h-9 ${FOCUS_RING}`}
            >
              {editingSlug ? "Cancel edit" : "Cancel"}
            </button>
          </div>
        </form>
      )}

      {/* Catalog Table */}
      <div className="min-w-0 rounded-[6px] border border-hairline bg-studio p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline pb-4">
          <h2 className="text-sm font-medium text-espresso tabular-nums">
            Active slipper catalog ({products.length})
          </h2>
        </div>

        {loading ? (
          <p role="status" className="py-6 text-xs text-ink-muted">
            Loading products...
          </p>
        ) : products.length === 0 ? (
          <p className="py-6 text-xs text-ink-muted">
            No slipper models in catalog yet. Select &quot;Add new slipper&quot;
            to publish the first model.
          </p>
        ) : (
          <>
            {/* Mobile Stacked Product Cards */}
            <div className="mt-4 space-y-3 md:hidden">
              {products.map((p) => {
                const totalStock = p.variants.reduce(
                  (s, v) => s + v.sizes.reduce((ss, sz) => ss + sz.stock, 0),
                  0
                );
                const isConfirmingDelete = confirmDeleteSlug === p.slug;
                const isDeleting = deletingSlug === p.slug;
                const isCopied = copiedSlug === p.slug;
                const safeSpeakerSrc = isAllowedPreviewImageSrc(p.images.speaker)
                  ? p.images.speaker.trim()
                  : DEFAULT_SPEAKER_IMG;

                return (
                  <div
                    key={p._id || p.productCode}
                    className="space-y-3 rounded-[6px] border border-hairline bg-alabaster/40 p-3.5"
                  >
                    <div className="flex items-start gap-3">
                      <div className="relative h-16 w-12 shrink-0 overflow-hidden rounded-[2px] border border-hairline bg-studio">
                        <Image
                          src={safeSpeakerSrc}
                          alt={p.name}
                          fill
                          sizes="48px"
                          className="object-cover"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-[11px] font-medium uppercase text-ink-muted tabular-nums">
                            {p.productCode}
                          </p>
                          <p className="shrink-0 text-sm font-medium text-espresso tabular-nums">
                            {formatGHS(p.priceGHS)}
                          </p>
                        </div>
                        <p className="mt-0.5 truncate text-sm font-medium text-espresso">
                          {p.name}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-ink-secondary tabular-nums">
                          <span>{p.category}</span>
                          <span>·</span>
                          <span>{totalStock} in stock</span>
                          <span>·</span>
                          <span>
                            {(() => {
                              const storeCities = SITE_CONFIG.stores
                                .filter((s) =>
                                  (p.availableStores ?? ALL_STORE_IDS).includes(
                                    s.id
                                  )
                                )
                                .map((s) => s.city);
                              return storeCities.length > 0
                                ? storeCities.join(", ")
                                : "Online only";
                            })()}
                          </span>
                          <span>·</span>
                          <span className="inline-flex items-center gap-1">
                            {p.variants.map((v, vIdx) => (
                              <span
                                key={`${v.colorName}-${vIdx}`}
                                title={v.colorName}
                                style={{ backgroundColor: v.colorHex }}
                                className="inline-block h-2.5 w-2.5 border border-hairline"
                              />
                            ))}
                            <span>
                              {p.variants.length}{" "}
                              {p.variants.length === 1
                                ? "colorway"
                                : "colorways"}
                            </span>
                          </span>
                        </div>
                      </div>
                    </div>

                    {isConfirmingDelete ? (
                      <div className="flex items-center justify-between gap-2 border-t border-hairline pt-3">
                        <span className="text-xs font-medium text-red-800">
                          Delete {p.productCode}?
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => handleConfirmDelete(p.slug, p.name)}
                            className={`inline-flex h-11 items-center rounded-[4px] border border-red-300 bg-red-50 px-3.5 text-xs font-medium text-red-800 hover:bg-red-100 transition-colors duration-150 disabled:opacity-60 ${FOCUS_RING}`}
                          >
                            {isDeleting ? "Deleting..." : "Confirm"}
                          </button>
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => setConfirmDeleteSlug(null)}
                            className={`inline-flex h-11 items-center rounded-[4px] border border-hairline bg-studio px-3.5 text-xs font-medium text-ink-secondary hover:border-espresso hover:text-espresso transition-colors duration-150 ${FOCUS_RING}`}
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-2 border-t border-hairline pt-3">
                        <a
                          href={buildWhatsAppShareUrl({
                            name: p.name,
                            productCode: p.productCode,
                            slug: p.slug,
                            priceGHS: p.priceGHS,
                          })}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`inline-flex h-11 items-center justify-center gap-1.5 rounded-[4px] border border-hairline bg-studio px-3 text-xs font-medium text-espresso hover:border-espresso transition-colors duration-150 ${FOCUS_RING}`}
                        >
                          <Share2 size={16} strokeWidth={1.5} />
                          <span>Share to WhatsApp</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => handleCopyProductLink(p.slug)}
                          className={`inline-flex h-11 items-center justify-center gap-1.5 rounded-[4px] border border-hairline bg-studio px-3 text-xs font-medium text-espresso hover:border-espresso transition-colors duration-150 ${FOCUS_RING}`}
                        >
                          {isCopied ? (
                            <>
                              <Check
                                size={16}
                                strokeWidth={1.5}
                                className="text-coffee"
                              />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy size={16} strokeWidth={1.5} />
                              <span>Copy link</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => populateEdit(p)}
                          className={`inline-flex h-11 items-center justify-center gap-1.5 rounded-[4px] border border-hairline bg-studio px-3 text-xs font-medium text-espresso hover:border-espresso transition-colors duration-150 ${FOCUS_RING}`}
                        >
                          <Edit3 size={16} strokeWidth={1.5} />
                          <span>Edit</span>
                        </button>
                        <div className="flex items-center gap-2">
                          <Link
                            href={`/product/${p.slug}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`View ${p.name} live`}
                            className={`inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-[4px] border border-hairline bg-studio px-2.5 text-xs font-medium text-ink-secondary hover:border-espresso hover:text-espresso transition-colors duration-150 ${FOCUS_RING}`}
                          >
                            <ExternalLink size={16} strokeWidth={1.5} />
                            <span>Live</span>
                          </Link>
                          <button
                            type="button"
                            disabled={Boolean(deletingSlug)}
                            onClick={() => setConfirmDeleteSlug(p.slug)}
                            aria-label={`Delete ${p.name}`}
                            className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[4px] border border-hairline bg-studio text-ink-muted hover:border-red-300 hover:text-red-700 transition-colors duration-150 disabled:opacity-40 ${FOCUS_RING}`}
                          >
                            <Trash2 size={16} strokeWidth={1.5} />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Desktop Product Table */}
            <div className="mt-4 hidden overflow-x-auto md:block">
              <table className="w-full min-w-[680px] text-left text-xs tabular-nums">
                <thead>
                  <tr className="border-b border-hairline text-ink-muted">
                    <th className="whitespace-nowrap py-2.5 pr-3 font-medium">
                      Model
                    </th>
                    <th className="whitespace-nowrap py-2.5 pr-3 font-medium">
                      Code
                    </th>
                    <th className="whitespace-nowrap py-2.5 pr-3 font-medium">
                      Category
                    </th>
                    <th className="whitespace-nowrap py-2.5 pr-3 text-right font-medium">
                      Price
                    </th>
                    <th className="whitespace-nowrap py-2.5 pr-3 text-right font-medium">
                      Stock
                    </th>
                    <th className="whitespace-nowrap py-2.5 text-right font-medium">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  {products.map((p) => {
                    const totalStock = p.variants.reduce(
                      (s, v) =>
                        s + v.sizes.reduce((ss, sz) => ss + sz.stock, 0),
                      0
                    );
                    const isConfirmingDelete = confirmDeleteSlug === p.slug;
                    const isDeleting = deletingSlug === p.slug;
                    const isCopied = copiedSlug === p.slug;
                    const safeSpeakerSrc = isAllowedPreviewImageSrc(
                      p.images.speaker
                    )
                      ? p.images.speaker.trim()
                      : DEFAULT_SPEAKER_IMG;
                    return (
                      <tr
                        key={p._id || p.productCode}
                        className="hover:bg-alabaster"
                      >
                        <td className="py-3 pr-3">
                          <div className="flex items-center gap-3">
                            <div className="relative h-12 w-9 shrink-0 border border-hairline bg-studio">
                              <Image
                                src={safeSpeakerSrc}
                                alt={p.name}
                                fill
                                sizes="36px"
                                className="object-cover"
                              />
                            </div>
                            <div className="min-w-0">
                              <p className="max-w-[180px] truncate font-medium text-espresso">
                                {p.name}
                              </p>
                              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-ink-muted">
                                <span>{p.collectionName}</span>
                                <span>·</span>
                                <span>
                                  {(() => {
                                    const storeCities = SITE_CONFIG.stores
                                      .filter((s) =>
                                        (
                                          p.availableStores ?? ALL_STORE_IDS
                                        ).includes(s.id)
                                      )
                                      .map((s) => s.city);
                                    return storeCities.length > 0
                                      ? storeCities.join(", ")
                                      : "Online only";
                                  })()}
                                </span>
                                <span>·</span>
                                <span className="inline-flex items-center gap-1">
                                  {p.variants.map((v, vIdx) => (
                                    <span
                                      key={`${v.colorName}-${vIdx}`}
                                      title={v.colorName}
                                      style={{ backgroundColor: v.colorHex }}
                                      className="inline-block h-2.5 w-2.5 border border-hairline"
                                    />
                                  ))}
                                  <span>
                                    {p.variants.length}{" "}
                                    {p.variants.length === 1
                                      ? "colorway"
                                      : "colorways"}
                                  </span>
                                </span>
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="whitespace-nowrap py-3 pr-3 font-medium uppercase text-ink-secondary">
                          {p.productCode}
                        </td>
                        <td className="whitespace-nowrap py-3 pr-3 text-ink-secondary">
                          {p.category}
                        </td>
                        <td className="whitespace-nowrap py-3 pr-3 text-right font-medium text-espresso">
                          {formatGHS(p.priceGHS)}
                        </td>
                        <td className="whitespace-nowrap py-3 pr-3 text-right text-espresso">
                          {totalStock}
                        </td>
                        <td className="whitespace-nowrap py-3 text-right">
                          {isConfirmingDelete ? (
                            <div className="inline-flex items-center gap-1.5">
                              <span className="text-[11px] font-medium text-red-800">
                                Delete?
                              </span>
                              <button
                                type="button"
                                aria-label={`Confirm delete ${p.productCode}`}
                                disabled={isDeleting}
                                onClick={() =>
                                  handleConfirmDelete(p.slug, p.name)
                                }
                                className={`inline-flex h-11 items-center rounded-[4px] border border-red-300 bg-red-50 px-3 text-xs font-medium text-red-800 hover:bg-red-100 transition-colors duration-150 disabled:opacity-60 lg:h-8 lg:px-2.5 lg:text-[11px] ${FOCUS_RING}`}
                              >
                                {isDeleting ? "..." : "Yes"}
                              </button>
                              <button
                                type="button"
                                aria-label={`Cancel delete ${p.productCode}`}
                                disabled={isDeleting}
                                onClick={() => setConfirmDeleteSlug(null)}
                                className={`inline-flex h-11 items-center rounded-[4px] border border-hairline bg-studio px-3 text-xs font-medium text-ink-secondary hover:border-espresso hover:text-espresso transition-colors duration-150 lg:h-8 lg:px-2.5 lg:text-[11px] ${FOCUS_RING}`}
                              >
                                No
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1.5">
                              <a
                                href={buildWhatsAppShareUrl({
                                  name: p.name,
                                  productCode: p.productCode,
                                  slug: p.slug,
                                  priceGHS: p.priceGHS,
                                })}
                                target="_blank"
                                rel="noopener noreferrer"
                                title="Share to WhatsApp"
                                aria-label={`Share ${p.name} to WhatsApp`}
                                className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-[4px] border border-hairline px-2.5 text-ink-secondary hover:border-espresso hover:text-espresso transition-colors duration-150 ${FOCUS_RING}`}
                              >
                                <Share2 size={16} strokeWidth={1.5} />
                                <span className="hidden 2xl:inline">
                                  WhatsApp
                                </span>
                              </a>
                              <button
                                type="button"
                                title="Copy product link"
                                aria-label={`Copy link for ${p.name}`}
                                onClick={() => handleCopyProductLink(p.slug)}
                                className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-[4px] border border-hairline px-2.5 text-ink-secondary hover:border-espresso hover:text-espresso transition-colors duration-150 ${FOCUS_RING}`}
                              >
                                {isCopied ? (
                                  <>
                                    <Check
                                      size={16}
                                      strokeWidth={1.5}
                                      className="text-coffee"
                                    />
                                    <span className="text-coffee">Copied</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy size={16} strokeWidth={1.5} />
                                    <span className="hidden 2xl:inline">
                                      Copy link
                                    </span>
                                  </>
                                )}
                              </button>
                              <Link
                                href={`/product/${p.slug}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label={`View ${p.name} live`}
                                className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-[4px] border border-hairline px-2.5 text-ink-secondary hover:border-espresso hover:text-espresso transition-colors duration-150 ${FOCUS_RING}`}
                              >
                                <ExternalLink size={16} strokeWidth={1.5} />
                                <span className="hidden xl:inline">
                                  View live
                                </span>
                              </Link>
                              <button
                                type="button"
                                onClick={() => populateEdit(p)}
                                className={`inline-flex h-9 items-center gap-1.5 rounded-[4px] border border-hairline px-2.5 text-espresso hover:border-espresso transition-colors duration-150 ${FOCUS_RING}`}
                              >
                                <Edit3 size={16} strokeWidth={1.5} />
                                <span>Edit</span>
                              </button>
                              <button
                                type="button"
                                disabled={Boolean(deletingSlug)}
                                onClick={() => setConfirmDeleteSlug(p.slug)}
                                aria-label={`Delete ${p.name}`}
                                className={`inline-flex h-9 w-9 items-center justify-center rounded-[4px] border border-hairline text-ink-muted hover:border-red-300 hover:text-red-700 transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-40 ${FOCUS_RING}`}
                              >
                                <Trash2 size={16} strokeWidth={1.5} />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
