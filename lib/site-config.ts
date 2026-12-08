export const SITE_CONFIG = {
  name: "SLIDESOL",
  tagline: "Imported luxury slippers curated for warm-climate ease and global movement",
  url: process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000",
  contact: {
    email: "concierge@slidesol.com",
    phone: "+233 30 274 8810",
    whatsappNumber: "233551234567",
    whatsappDisplay: "+233 55 123 4567",
    hours: "Monday to Saturday, 9:00 AM – 7:00 PM GMT",
  },
  social: {
    instagram: "https://instagram.com/slidesol",
    tiktok: "https://tiktok.com/@slidesol",
    instagramHandle: "@slidesol",
    tiktokHandle: "@slidesol",
  },
  stores: [
    {
      id: "accra-osu",
      name: "SLIDESOL Osu Flagship",
      city: "Accra",
      region: "Greater Accra",
      country: "Ghana",
      address: "14 Cantonments Road, Osu RE, Accra",
      ghanaPostGps: "GA-054-2291",
      hours: "Mon–Sat: 10:00 AM – 7:00 PM · Sun: 1:00 PM – 6:00 PM",
      phone: "+233 30 274 8810",
      services: ["Full slipper archive", "In-store size fitting", "Order pickup & exchanges"],
    },
    {
      id: "accra-east-legon",
      name: "SLIDESOL East Legon Salon",
      city: "Accra",
      region: "Greater Accra",
      country: "Ghana",
      address: "28 Boundary Road, East Legon, Accra",
      ghanaPostGps: "GD-112-8410",
      hours: "Mon–Sat: 10:00 AM – 7:00 PM · Sun: Closed",
      phone: "+233 30 274 8824",
      services: ["Seasonal releases", "Care & leather conditioning", "Same-day Accra dispatch"],
    },
    {
      id: "kumasi-nhyiaeso",
      name: "SLIDESOL Kumasi Stockist",
      city: "Kumasi",
      region: "Ashanti",
      country: "Ghana",
      address: "7 Hudson Road, Nhyiaeso, Kumasi",
      ghanaPostGps: "AK-039-4418",
      hours: "Mon–Sat: 9:30 AM – 6:00 PM · Sun: Closed",
      phone: "+233 32 204 1920",
      services: ["Core leather collection", "Speedaf pickup point"],
    },
  ],
  reviews: [
    {
      id: "rev-1",
      author: "Abena Mensah",
      location: "East Legon, Accra",
      productCode: "SLD-001",
      productName: "Accra Leather Slipper",
      rating: 5,
      quote:
        "The leather softens to your foot within two days without losing the sharp silhouette. Speedaf delivered to my gate the afternoon after checkout.",
      verified: true,
    },
    {
      id: "rev-2",
      author: "Kwame Boateng",
      location: "London, United Kingdom",
      productCode: "SLD-003",
      productName: "Osu Woven Slipper",
      rating: 5,
      quote:
        "Ordered via DHL to London and tracked every customs update directly on the SLIDESOL page. The woven espresso calfskin feels substantial and refined.",
      verified: true,
    },
    {
      id: "rev-3",
      author: "Efua Osei-Tutu",
      location: "Airport Residential, Accra",
      productCode: "SLD-004",
      productName: "Keta Platform Slide",
      rating: 5,
      quote:
        "Finally a platform slipper that is light enough for all-day wear yet structured enough for evening dinners. The soft beige tone pairs with everything.",
      verified: true,
    },
  ],
  sizeChart: [
    { eu: "37", usWomen: "6.5", usMen: "5", uk: "4", cm: "23.5" },
    { eu: "38", usWomen: "7.5", usMen: "6", uk: "5", cm: "24.2" },
    { eu: "39", usWomen: "8.5", usMen: "6.5", uk: "6", cm: "24.8" },
    { eu: "40", usWomen: "9.5", usMen: "7", uk: "6.5", cm: "25.5" },
    { eu: "41", usWomen: "10", usMen: "8", uk: "7.5", cm: "26.2" },
    { eu: "42", usWomen: "11", usMen: "9", uk: "8", cm: "26.8" },
    { eu: "43", usWomen: "12", usMen: "10", uk: "9", cm: "27.5" },
    { eu: "44", usWomen: "13", usMen: "11", uk: "10", cm: "28.2" },
    { eu: "45", usWomen: "14", usMen: "12", uk: "11", cm: "28.8" },
  ],
} as const;

export function buildWhatsAppInquiryUrl(params: {
  productName: string;
  productCode: string;
  size?: string;
  color?: string;
}) {
  const parts = [
    `Hello SLIDESOL Client Services, I would like to inquire about ${params.productName} (${params.productCode})`,
  ];
  if (params.color) parts.push(`Color: ${params.color}`);
  if (params.size) parts.push(`Size: EU ${params.size}`);
  const text = encodeURIComponent(parts.join(" — "));
  return `https://wa.me/${SITE_CONFIG.contact.whatsappNumber}?text=${text}`;
}
