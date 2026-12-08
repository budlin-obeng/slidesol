export interface SeedProductInput {
  productCode: string;
  name: string;
  slug: string;
  collectionName: string;
  category: "Men" | "Women" | "Unisex";
  style: string;
  priceGHS: number;
  description: string;
  details: string[];
  images: {
    speaker: string;
    side: string;
    top: string;
  };
  variants: {
    colorName: string;
    colorHex: string;
    sizes: { size: string; stock: number }[];
  }[];
  flags: {
    isNewArrival: boolean;
    isBestSeller: boolean;
    isFeatured: boolean;
  };
}

export const SEED_PRODUCTS: SeedProductInput[] = [
  {
    productCode: "SLD-001",
    name: "Accra Leather Slipper",
    slug: "accra-leather-slipper",
    collectionName: "Atelier Core",
    category: "Unisex",
    style: "Leather Slipper",
    priceGHS: 680,
    description:
      "Cut from vegetable-tanned coffee brown calfskin with a single architectural vamp strap and a gently sculpted espresso leather footbed that molds to the arch over time.",
    details: [
      "Full-grain vegetable-tanned calfskin upper in Coffee Brown",
      "Anatomically contoured leather-lined footbed",
      "Hand-burnished edges with tonal waxed stitching",
      "Anti-slip grooved rubber and stacked leather outsole",
      "Imported full-grain edition curated for warm-climate daily wear",
    ],
    images: {
      speaker: "/images/products/sld-001-speaker.jpg",
      side: "/images/products/sld-001-side.jpg",
      top: "/images/products/sld-001-top.jpg",
    },
    variants: [
      {
        colorName: "Coffee Brown",
        colorHex: "#6F4E37",
        sizes: [
          { size: "38", stock: 6 },
          { size: "39", stock: 8 },
          { size: "40", stock: 10 },
          { size: "41", stock: 7 },
          { size: "42", stock: 2 },
          { size: "43", stock: 9 },
          { size: "44", stock: 5 },
          { size: "45", stock: 3 },
        ],
      },
      {
        colorName: "Espresso",
        colorHex: "#1F1814",
        sizes: [
          { size: "39", stock: 5 },
          { size: "40", stock: 6 },
          { size: "41", stock: 4 },
          { size: "42", stock: 7 },
          { size: "43", stock: 2 },
          { size: "44", stock: 4 },
        ],
      },
    ],
    flags: { isNewArrival: true, isBestSeller: true, isFeatured: true },
  },
  {
    productCode: "SLD-002",
    name: "Solis Cross-Strap Slipper",
    slug: "solis-cross-strap-slipper",
    collectionName: "Harmattan Resort",
    category: "Women",
    style: "Cross-Strap Slipper",
    priceGHS: 720,
    description:
      "Interlocking brushed suede straps in dusty brown drape cleanly across the instep, grounded by a warm beige leather sole with quiet recessed stitching.",
    details: [
      "Supple brushed suede cross-strap upper in Dusty Brown",
      "Cushioned soft beige nappa leather insole",
      "Lightweight 18mm flat-profile outsole for effortless stride",
      "Reinforced heel seat for long-wear stability",
      "Delivered in an unbleached cotton SLIDESOL dust bag",
    ],
    images: {
      speaker: "/images/products/sld-002-speaker.jpg",
      side: "/images/products/sld-002-side.jpg",
      top: "/images/products/sld-002-top.jpg",
    },
    variants: [
      {
        colorName: "Dusty Brown",
        colorHex: "#8C6D53",
        sizes: [
          { size: "37", stock: 5 },
          { size: "38", stock: 9 },
          { size: "39", stock: 2 },
          { size: "40", stock: 7 },
          { size: "41", stock: 4 },
          { size: "42", stock: 0 },
        ],
      },
      {
        colorName: "Soft Beige",
        colorHex: "#EAE0D5",
        sizes: [
          { size: "37", stock: 4 },
          { size: "38", stock: 6 },
          { size: "39", stock: 5 },
          { size: "40", stock: 3 },
          { size: "41", stock: 2 },
        ],
      },
    ],
    flags: { isNewArrival: true, isBestSeller: true, isFeatured: true },
  },
  {
    productCode: "SLD-003",
    name: "Osu Woven Slipper",
    slug: "osu-woven-slipper",
    collectionName: "Atelier Core",
    category: "Men",
    style: "Woven Slipper",
    priceGHS: 790,
    description:
      "Hand-plaited espresso calfskin creates a tactile geometric upper on our sharpest open-toe slipper silhouette, finished with a low stacked leather heel.",
    details: [
      "Hand-woven intrecciato calfskin upper in Espresso Black",
      "Smooth breathable calf-leather lining",
      "Low 15mm stacked leather heel with protective rubber tap",
      "Hand-finished welt and debossed SLIDESOL footbed stamp",
      "True to EU sizing — choose your standard size",
    ],
    images: {
      speaker: "/images/products/sld-003-speaker.jpg",
      side: "/images/products/sld-003-side.jpg",
      top: "/images/products/sld-003-top.jpg",
    },
    variants: [
      {
        colorName: "Espresso",
        colorHex: "#1F1814",
        sizes: [
          { size: "40", stock: 4 },
          { size: "41", stock: 8 },
          { size: "42", stock: 6 },
          { size: "43", stock: 2 },
          { size: "44", stock: 5 },
          { size: "45", stock: 3 },
        ],
      },
      {
        colorName: "Coffee Brown",
        colorHex: "#6F4E37",
        sizes: [
          { size: "41", stock: 5 },
          { size: "42", stock: 4 },
          { size: "43", stock: 6 },
          { size: "44", stock: 2 },
        ],
      },
    ],
    flags: { isNewArrival: false, isBestSeller: true, isFeatured: true },
  },
  {
    productCode: "SLD-004",
    name: "Keta Platform Slide",
    slug: "keta-platform-slide",
    collectionName: "Coastal Edit",
    category: "Women",
    style: "Platform Slide",
    priceGHS: 840,
    description:
      "A lightly padded soft beige nappa leather bridge rests over a sculpted 35mm matte platform sole, balancing architectural height with featherweight comfort.",
    details: [
      "Padded smooth nappa leather wide strap in Soft Beige",
      "Sculpted 35mm lightweight high-density matte platform sole",
      "Contoured suede-touch inner footbed",
      "Micro-textured outsole engineered for grip on stone and tile",
      "Care: wipe with a dry soft cloth and condition leather seasonally",
    ],
    images: {
      speaker: "/images/products/sld-004-speaker.jpg",
      side: "/images/products/sld-004-side.jpg",
      top: "/images/products/sld-004-top.jpg",
    },
    variants: [
      {
        colorName: "Soft Beige",
        colorHex: "#EAE0D5",
        sizes: [
          { size: "37", stock: 6 },
          { size: "38", stock: 7 },
          { size: "39", stock: 5 },
          { size: "40", stock: 2 },
          { size: "41", stock: 4 },
        ],
      },
      {
        colorName: "Dusty Brown",
        colorHex: "#8C6D53",
        sizes: [
          { size: "37", stock: 3 },
          { size: "38", stock: 5 },
          { size: "39", stock: 4 },
          { size: "40", stock: 4 },
        ],
      },
    ],
    flags: { isNewArrival: true, isBestSeller: true, isFeatured: true },
  },
  {
    productCode: "SLD-005",
    name: "Aburi Mule Slipper",
    slug: "aburi-mule-slipper",
    collectionName: "Atelier Core",
    category: "Men",
    style: "Lifestyle Slipper",
    priceGHS: 750,
    description:
      "Structured saddle-toned calfskin meets an effortless slip-on heel profile, tailored for travel days, gallery openings, and unhurried coastal evenings.",
    details: [
      "Structured saddle calfskin upper in Coffee Brown",
      "Double-stitched leather apron detail",
      "Memory-cushioned calfskin footbed",
      "Flexible natural-tone rubber outsole",
      "Includes cedar shoe-form insert and travel dust bag",
    ],
    images: {
      speaker: "/images/products/sld-005-speaker.jpg",
      side: "/images/products/sld-005-side.jpg",
      top: "/images/products/sld-005-top.jpg",
    },
    variants: [
      {
        colorName: "Coffee Brown",
        colorHex: "#6F4E37",
        sizes: [
          { size: "40", stock: 6 },
          { size: "41", stock: 5 },
          { size: "42", stock: 8 },
          { size: "43", stock: 4 },
          { size: "44", stock: 1 },
          { size: "45", stock: 3 },
        ],
      },
    ],
    flags: { isNewArrival: true, isBestSeller: false, isFeatured: true },
  },
  {
    productCode: "SLD-006",
    name: "Dune Sculpted Slide",
    slug: "dune-sculpted-slide",
    collectionName: "Harmattan Resort",
    category: "Unisex",
    style: "Lifestyle Slipper",
    priceGHS: 640,
    description:
      "A monolithic resort slipper sculpted from matte warm-sand compound with a cradled heel cup and soft-touch strap contour designed for poolside to street.",
    details: [
      "Water-resistant matte sculpted botanical-blend compound",
      "Deep ergonomic arch support and rolled toe crest",
      "Slip-resistant wave tread outsole",
      "Easy-rinse finish built for coastal humidity",
      "Unisex sizing from EU 37 to EU 45",
    ],
    images: {
      speaker: "/images/products/sld-006-speaker.jpg",
      side: "/images/products/sld-006-side.jpg",
      top: "/images/products/sld-006-top.jpg",
    },
    variants: [
      {
        colorName: "Warm Sand",
        colorHex: "#EAE0D5",
        sizes: [
          { size: "37", stock: 5 },
          { size: "38", stock: 7 },
          { size: "39", stock: 9 },
          { size: "40", stock: 8 },
          { size: "41", stock: 6 },
          { size: "42", stock: 10 },
          { size: "43", stock: 5 },
          { size: "44", stock: 2 },
          { size: "45", stock: 4 },
        ],
      },
      {
        colorName: "Dusty Brown",
        colorHex: "#8C6D53",
        sizes: [
          { size: "38", stock: 5 },
          { size: "39", stock: 6 },
          { size: "40", stock: 7 },
          { size: "41", stock: 5 },
          { size: "42", stock: 6 },
          { size: "43", stock: 3 },
        ],
      },
    ],
    flags: { isNewArrival: false, isBestSeller: true, isFeatured: true },
  },
];

export const COLLECTION_METADATA: Record<
  string,
  { title: string; subtitle: string; filterType: "all" | "new" | "category" | "collection" | "bestsellers"; value?: string }
> = {
  all: {
    title: "All Slippers",
    subtitle: "The complete SLIDESOL archive of sculpted leather, suede, and resort slippers.",
    filterType: "all",
  },
  "new-in": {
    title: "New In",
    subtitle: "Latest imported arrivals curated in seasonal earth tones.",
    filterType: "new",
  },
  women: {
    title: "Women",
    subtitle: "Sculpted platform slides, cross-strap suede slippers, and warm-climate silhouettes.",
    filterType: "category",
    value: "Women",
  },
  men: {
    title: "Men",
    subtitle: "Hand-woven espresso leather, structured mules, and architectural open-toe slippers.",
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
    subtitle: "The most requested SLIDESOL slippers across Accra, London, and Lagos.",
    filterType: "bestsellers",
  },
  "atelier-core": {
    title: "Atelier Core",
    subtitle: "Permanent full-grain calfskin slippers built on contoured leather footbeds.",
    filterType: "collection",
    value: "Atelier Core",
  },
  "harmattan-resort": {
    title: "Harmattan Resort",
    subtitle: "Lightweight suede and sculpted resort slides made for effortless sun-warmed wear.",
    filterType: "collection",
    value: "Harmattan Resort",
  },
  "coastal-edit": {
    title: "Coastal Edit",
    subtitle: "Elevated matte platforms and soft beige nappa leather silhouettes.",
    filterType: "collection",
    value: "Coastal Edit",
  },
};
