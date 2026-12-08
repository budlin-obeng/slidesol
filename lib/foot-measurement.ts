import { SITE_CONFIG } from "@/lib/site-config";

export type ReferenceType = "a4" | "card";
export type FitPreference = "snug" | "standard" | "relaxed";

export const REFERENCE_DIMENSIONS_CM: Record<
  ReferenceType,
  { label: string; heightCm: number; widthCm: number; helper: string }
> = {
  a4: {
    label: "A4 paper sheet",
    heightCm: 29.7,
    widthCm: 21.0,
    helper: "Place your bare foot flat on a standard A4 sheet (29.7 × 21.0 cm) with your heel aligned to the bottom edge.",
  },
  card: {
    label: "ID / payment card",
    heightCm: 8.56,
    widthCm: 5.4,
    helper: "Place a standard Ghana Card or bank card (8.56 × 5.40 cm) flat vertically beside your bare foot on a contrasting floor.",
  },
};

export interface CalibrationMarkers {
  /** Normalized [0..1] vertical positions on the image */
  refTopY: number;
  refBottomY: number;
  /** Normalized [0..1] foot heel-to-longest-toe vertical positions */
  toeY: number;
  heelY: number;
  /** Normalized [0..1] horizontal widest forefoot points */
  footLeftX: number;
  footRightX: number;
}

export interface DetectionResult {
  markers: CalibrationMarkers;
  confidence: "high" | "medium" | "manual";
  summary: string;
}

export interface FootMeasurementResult {
  lengthCm: number;
  widthCm: number;
  widthClass: "Narrow" | "Standard" | "Wide";
  recommendedEu: string;
  usWomen: string;
  usMen: string;
  uk: string;
  fitNote: string;
  fitPreference: FitPreference;
  measuredAt: string;
  outOfRange?: "below" | "above" | null;
}

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

/**
 * Pure client-side computer vision analyzer for foot + reference-object photography.
 * All processing runs on local Canvas ImageData — images never leave the customer's device.
 */
export function autoDetectFootAndReference(
  imageData: ImageData,
  refType: ReferenceType
): DetectionResult {
  const { width, height, data } = imageData;

  if (refType === "card") {
    // Card has small area and varies heavily in color — provide clean centered calibration guides
    // and try detecting the foot silhouette vertically in the center band.
    const footBounds = detectFootRegionByContrast(imageData, {
      minX: Math.floor(width * 0.25),
      maxX: Math.floor(width * 0.85),
      minY: Math.floor(height * 0.1),
      maxY: Math.floor(height * 0.92),
    });

    return {
      markers: {
        refTopY: 0.52,
        refBottomY: 0.78,
        toeY: footBounds ? footBounds.toeY : 0.18,
        heelY: footBounds ? footBounds.heelY : 0.82,
        footLeftX: footBounds ? footBounds.leftX : 0.38,
        footRightX: footBounds ? footBounds.rightX : 0.64,
      },
      confidence: "manual",
      summary:
        "Align the reference bars to the top and bottom edges of your card, then verify the toe and heel markers.",
    };
  }

  // A4 Paper Mode:
  // 1. Identify bright, low-saturation paper pixels across the frame.
  const rowWhiteRatio = new Float32Array(height);
  const colWhiteRatio = new Float32Array(width);

  // Sample luminance statistics to adapt to indoor lighting
  let totalLum = 0;
  const sampleStep = 4;
  let sampleCount = 0;
  for (let y = 0; y < height; y += sampleStep) {
    for (let x = 0; x < width; x += sampleStep) {
      const idx = (y * width + x) * 4;
      const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
      totalLum += lum;
      sampleCount++;
    }
  }
  const avgLum = sampleCount > 0 ? totalLum / sampleCount : 128;
  const whiteThreshold = clamp(Math.max(155, avgLum + 24), 150, 215);

  const isPaperMask = new Uint8Array(width * height);

  for (let y = 0; y < height; y++) {
    let rowWhites = 0;
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const sat = maxC === 0 ? 0 : (maxC - minC) / maxC;
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;

      if (lum >= whiteThreshold && sat <= 0.22) {
        isPaperMask[y * width + x] = 1;
        rowWhites++;
        colWhiteRatio[x] += 1;
      }
    }
    rowWhiteRatio[y] = rowWhites / width;
  }

  for (let x = 0; x < width; x++) {
    colWhiteRatio[x] /= height;
  }

  // Find longest contiguous vertical band where >= 22% of row pixels are bright paper
  let paperTop = -1;
  let paperBottom = -1;
  for (let y = Math.floor(height * 0.03); y < Math.floor(height * 0.97); y++) {
    if (rowWhiteRatio[y] >= 0.2) {
      if (paperTop === -1) paperTop = y;
      paperBottom = y;
    }
  }

  let paperLeft = -1;
  let paperRight = -1;
  for (let x = Math.floor(width * 0.03); x < Math.floor(width * 0.97); x++) {
    if (colWhiteRatio[x] >= 0.2) {
      if (paperLeft === -1) paperLeft = x;
      paperRight = x;
    }
  }

  const paperHeightRatio =
    paperTop >= 0 && paperBottom > paperTop ? (paperBottom - paperTop) / height : 0;
  const paperWidthRatio =
    paperLeft >= 0 && paperRight > paperLeft ? (paperRight - paperLeft) / width : 0;

  const detectedPaper =
    paperHeightRatio >= 0.32 &&
    paperHeightRatio <= 0.96 &&
    paperWidthRatio >= 0.22 &&
    paperWidthRatio <= 0.96;

  if (!detectedPaper) {
    return {
      markers: {
        refTopY: 0.08,
        refBottomY: 0.92,
        toeY: 0.2,
        heelY: 0.9,
        footLeftX: 0.36,
        footRightX: 0.64,
      },
      confidence: "manual",
      summary:
        "Paper edges had low contrast against the floor. Drag the A4 top/bottom bars and toe/heel markers to match your photo.",
    };
  }

  // 2. Inside the detected A4 sheet, locate non-paper (foot) pixels
  const padX = Math.max(4, Math.floor((paperRight - paperLeft) * 0.08));
  const padY = Math.max(4, Math.floor((paperBottom - paperTop) * 0.03));
  const scanMinX = paperLeft + padX;
  const scanMaxX = paperRight - padX;
  const scanMinY = paperTop + padY;
  const scanMaxY = paperBottom - padY;

  let toeY = -1;
  let heelY = -1;
  let footLeftX = scanMaxX;
  let footRightX = scanMinX;
  let footRows = 0;

  const scanWidth = Math.max(1, scanMaxX - scanMinX);

  for (let y = scanMinY; y <= scanMaxY; y++) {
    let darkCount = 0;
    let rowMinX = scanMaxX;
    let rowMaxX = scanMinX;

    for (let x = scanMinX; x <= scanMaxX; x++) {
      if (isPaperMask[y * width + x] === 0) {
        const idx = (y * width + x) * 4;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        // Distinctly darker or warmer than paper sheet
        if (lum < whiteThreshold - 18 || r - b > 14) {
          darkCount++;
          if (x < rowMinX) rowMinX = x;
          if (x > rowMaxX) rowMaxX = x;
        }
      }
    }

    if (darkCount / scanWidth >= 0.08) {
      footRows++;
      if (toeY === -1) toeY = y;
      heelY = y;
      // Measure widest part in upper-middle forefoot zone
      if (rowMinX < footLeftX) footLeftX = rowMinX;
      if (rowMaxX > footRightX) footRightX = rowMaxX;
    }
  }

  const footSpanRatio =
    toeY >= 0 && heelY > toeY ? (heelY - toeY) / (paperBottom - paperTop) : 0;

  if (footRows > 15 && footSpanRatio >= 0.45 && footSpanRatio <= 0.99) {
    return {
      markers: {
        refTopY: clamp(paperTop / height, 0.02, 0.92),
        refBottomY: clamp(paperBottom / height, 0.08, 0.98),
        toeY: clamp(toeY / height, 0.04, 0.9),
        heelY: clamp(heelY / height, 0.1, 0.97),
        footLeftX: clamp(footLeftX / width, 0.08, 0.85),
        footRightX: clamp(footRightX / width, 0.15, 0.92),
      },
      confidence: "high",
      summary:
        "A4 paper and foot contour detected automatically. Fine-tune any handle if needed for millimeter accuracy.",
    };
  }

  return {
    markers: {
      refTopY: clamp(paperTop / height, 0.02, 0.92),
      refBottomY: clamp(paperBottom / height, 0.08, 0.98),
      toeY: clamp((paperTop + (paperBottom - paperTop) * 0.16) / height, 0.05, 0.9),
      heelY: clamp((paperBottom - (paperBottom - paperTop) * 0.02) / height, 0.12, 0.97),
      footLeftX: clamp((paperLeft + (paperRight - paperLeft) * 0.25) / width, 0.1, 0.85),
      footRightX: clamp((paperLeft + (paperRight - paperLeft) * 0.75) / width, 0.15, 0.9),
    },
    confidence: "medium",
    summary:
      "A4 paper detected. Drag the Toe and Heel lines directly onto the tip of your longest toe and back of your heel.",
  };
}

function detectFootRegionByContrast(
  imageData: ImageData,
  roi: { minX: number; maxX: number; minY: number; maxY: number }
) {
  const { width, height, data } = imageData;
  // Estimate background color from perimeter of ROI
  let bgR = 0;
  let bgG = 0;
  let bgB = 0;
  let bgCount = 0;
  for (let x = roi.minX; x <= roi.maxX; x += 4) {
    const topIdx = (roi.minY * width + x) * 4;
    bgR += data[topIdx];
    bgG += data[topIdx + 1];
    bgB += data[topIdx + 2];
    bgCount++;
  }
  if (bgCount === 0) return null;
  bgR /= bgCount;
  bgG /= bgCount;
  bgB /= bgCount;

  let toeY = -1;
  let heelY = -1;
  let leftX = roi.maxX;
  let rightX = roi.minX;

  for (let y = roi.minY; y <= roi.maxY; y += 2) {
    let hits = 0;
    for (let x = roi.minX; x <= roi.maxX; x += 2) {
      const idx = (y * width + x) * 4;
      const dist =
        Math.abs(data[idx] - bgR) +
        Math.abs(data[idx + 1] - bgG) +
        Math.abs(data[idx + 2] - bgB);
      if (dist > 75) {
        hits++;
        if (x < leftX) leftX = x;
        if (x > rightX) rightX = x;
      }
    }
    if (hits > 8) {
      if (toeY === -1) toeY = y;
      heelY = y;
    }
  }

  if (toeY >= 0 && heelY - toeY > height * 0.25) {
    return {
      toeY: clamp(toeY / height, 0.06, 0.9),
      heelY: clamp(heelY / height, 0.12, 0.96),
      leftX: clamp(leftX / width, 0.1, 0.85),
      rightX: clamp(rightX / width, 0.15, 0.9),
    };
  }
  return null;
}

/**
 * Converts normalized markers and natural image aspect ratio into real-world centimeters.
 */
export function calculateCmFromMarkers(params: {
  markers: CalibrationMarkers;
  refType: ReferenceType;
  imageWidth: number;
  imageHeight: number;
}): { lengthCm: number; widthCm: number } {
  const safeWidth = Math.max(1, params.imageWidth);
  const safeHeight = Math.max(1, params.imageHeight);
  const refHeightCm = REFERENCE_DIMENSIONS_CM[params.refType].heightCm;
  const refSpanPx = Math.max(
    1,
    Math.abs(params.markers.refBottomY - params.markers.refTopY) * safeHeight
  );
  const pxPerCm = refSpanPx / refHeightCm;

  const footLengthPx =
    Math.abs(params.markers.heelY - params.markers.toeY) * safeHeight;
  const footWidthPx =
    Math.abs(params.markers.footRightX - params.markers.footLeftX) * safeWidth;

  const lengthCm = clamp(Number((footLengthPx / pxPerCm).toFixed(1)), 15.0, 35.0);
  const widthCm = clamp(Number((footWidthPx / pxPerCm).toFixed(1)), 6.0, 15.0);

  return { lengthCm, widthCm };
}

/**
 * Maps measured foot length (cm) and width (cm) to SLIDESOL EU/US/UK slipper sizing.
 */
export function computeFootSize(params: {
  lengthCm: number;
  widthCm?: number;
  fitPreference?: FitPreference;
  useWidthMeasurement?: boolean;
}): FootMeasurementResult {
  const fitPreference = params.fitPreference || "standard";
  const safeInputLength = Number.isFinite(params.lengthCm) ? params.lengthCm : 26.2;
  const lengthCm = clamp(Number(safeInputLength.toFixed(1)), 15.0, 35.0);

  const outOfRange: "below" | "above" | null =
    lengthCm < 23.0 ? "below" : lengthCm > 29.1 ? "above" : null;

  const useWidth = Boolean(
    params.useWidthMeasurement &&
      typeof params.widthCm === "number" &&
      Number.isFinite(params.widthCm) &&
      params.widthCm > 0
  );

  const widthCm =
    typeof params.widthCm === "number" &&
    Number.isFinite(params.widthCm) &&
    params.widthCm > 0
      ? Number(params.widthCm.toFixed(1))
      : Number((lengthCm * 0.38).toFixed(1));

  // Width-to-length anatomical ratio classification only when width guides are enabled/verified
  const ratio = widthCm / lengthCm;
  const widthClass: "Narrow" | "Standard" | "Wide" = useWidth
    ? ratio < 0.355
      ? "Narrow"
      : ratio > 0.405
        ? "Wide"
        : "Standard"
    : "Standard";

  // Open-toe slipper sizing adjustment:
  // Snug: 0 cm allowance; Standard: +0.2 cm comfortable heel margin; Relaxed: +0.55 cm
  // Wide forefoot (+0.25 cm) applies ONLY when width guides were actively enabled/verified
  let allowance = 0.2;
  if (fitPreference === "snug") allowance = 0;
  if (fitPreference === "relaxed") allowance = 0.55;
  if (useWidth && widthClass === "Wide" && fitPreference !== "snug") {
    allowance += 0.25;
  }

  const targetCm = lengthCm + allowance;

  const chart = SITE_CONFIG.sizeChart;
  let matched = chart[chart.length - 1];
  for (const row of chart) {
    if (targetCm <= Number(row.cm) + 0.15) {
      matched = row;
      break;
    }
  }
  if (targetCm < Number(chart[0].cm) - 0.5) {
    matched = chart[0];
  }

  let fitNote = `Based on ${lengthCm.toFixed(1)} cm foot length with balanced open-toe heel clearance.`;
  if (outOfRange === "below") {
    fitNote = `Measured length (${lengthCm.toFixed(1)} cm) is below our stocked EU 37–45 slipper range (starting at 23.0 cm). Contact Client Services for guidance on smaller sizing.`;
  } else if (outOfRange === "above") {
    fitNote = `Measured length (${lengthCm.toFixed(1)} cm) is above our stocked EU 37–45 slipper range (up to 29.1 cm). Contact Client Services to inquire about extended-size availability.`;
  } else if (useWidth && widthClass === "Wide") {
    fitNote = `Measured wider forefoot (${widthCm.toFixed(1)} cm). EU ${matched.eu} provides comfortable strap volume without crowding your instep.`;
  } else if (fitPreference === "relaxed") {
    fitNote = `Includes extra heel margin for a relaxed open-toe slipper drape in warm weather.`;
  } else if (fitPreference === "snug") {
    fitNote = `Tailored closer to your exact ${lengthCm.toFixed(1)} cm heel-to-toe length for a sculpted fit.`;
  }

  return {
    lengthCm,
    widthCm,
    widthClass,
    recommendedEu: matched.eu,
    usWomen: matched.usWomen,
    usMen: matched.usMen,
    uk: matched.uk,
    fitNote,
    fitPreference,
    measuredAt: new Date().toISOString(),
    outOfRange,
  };
}
