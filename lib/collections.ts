export type CollectionFilterType =
  | "all"
  | "new"
  | "category"
  | "collection"
  | "bestsellers";

export interface CollectionMetadata {
  title: string;
  subtitle: string;
  filterType: CollectionFilterType;
  value?: string;
}

export interface CollectionCopy {
  title: string;
  subtitle: string;
}

export const COLLECTION_METADATA: Record<string, CollectionMetadata> = {
  all: {
    title: "All Slippers",
    subtitle:
      "The complete SLIDESOL archive of sculpted leather, suede, and resort slippers.",
    filterType: "all",
  },
  "new-in": {
    title: "New In",
    subtitle: "Latest imported arrivals curated in seasonal earth tones.",
    filterType: "new",
  },
  women: {
    title: "Women",
    subtitle:
      "Sculpted platform slides, cross-strap suede slippers, and warm-climate silhouettes.",
    filterType: "category",
    value: "Women",
  },
  men: {
    title: "Men",
    subtitle:
      "Hand-woven espresso leather, structured mules, and architectural open-toe slippers.",
    filterType: "category",
    value: "Men",
  },
  unisex: {
    title: "Unisex",
    subtitle: "Shared studio silhouettes designed across EU 37 to EU 45.",
    filterType: "category",
    value: "Unisex",
  },
  "best-sellers": {
    title: "Best Sellers",
    subtitle:
      "The most requested SLIDESOL slippers across Accra, London, and Lagos.",
    filterType: "bestsellers",
  },
  "atelier-core": {
    title: "Atelier Core",
    subtitle:
      "Permanent full-grain calfskin slippers built on contoured leather footbeds.",
    filterType: "collection",
    value: "Atelier Core",
  },
  "harmattan-resort": {
    title: "Harmattan Resort",
    subtitle:
      "Lightweight suede and sculpted resort slides made for effortless sun-warmed wear.",
    filterType: "collection",
    value: "Harmattan Resort",
  },
  "coastal-edit": {
    title: "Coastal Edit",
    subtitle:
      "Elevated matte platforms and soft beige nappa leather silhouettes.",
    filterType: "collection",
    value: "Coastal Edit",
  },
};

export const COLLECTION_COPY: Record<string, CollectionCopy> = {
  all: {
    title: "All slippers",
    subtitle: "Imported luxury slippers, ready to ship from Accra.",
  },
  "new-in": {
    title: "New arrivals",
    subtitle: "Our latest slippers, ready to ship.",
  },
  women: {
    title: "Women",
    subtitle: "Luxury slippers and slides for women.",
  },
  men: {
    title: "Men",
    subtitle: "Luxury slippers and slides for men.",
  },
  unisex: {
    title: "Unisex",
    subtitle: "Shared slipper styles in EU 37 to 45.",
  },
  "best-sellers": {
    title: "Best sellers",
    subtitle: "Our most popular slippers.",
  },
  "atelier-core": {
    title: "Atelier Core",
    subtitle: "Classic full-grain leather slippers.",
  },
  "harmattan-resort": {
    title: "Harmattan Resort",
    subtitle: "Soft suede and resort slides.",
  },
  "coastal-edit": {
    title: "Coastal Edit",
    subtitle: "Elevated matte platform slippers.",
  },
};

export function getCollectionCopy(slug: string): CollectionCopy {
  const base = COLLECTION_METADATA[slug];
  const override = COLLECTION_COPY[slug];
  return {
    title: override?.title ?? base.title,
    subtitle: override?.subtitle ?? base.subtitle,
  };
}
