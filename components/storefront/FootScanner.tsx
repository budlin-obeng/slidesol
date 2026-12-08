"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Camera,
  Video,
  Upload,
  RotateCcw,
  RotateCw,
  RefreshCw,
  ShieldCheck,
  Check,
  Ruler,
  SlidersHorizontal,
  ArrowRight,
  AlertCircle,
  MessageCircle,
  Play,
} from "lucide-react";
import {
  autoDetectFootAndReference,
  calculateCmFromMarkers,
  computeFootSize,
  REFERENCE_DIMENSIONS_CM,
  type CalibrationMarkers,
  type FitPreference,
  type FootMeasurementResult,
  type ReferenceType,
} from "@/lib/foot-measurement";
import { SITE_CONFIG } from "@/lib/site-config";
import { useStore } from "@/components/providers/StoreProvider";

interface FootScannerProps {
  /** Optional callback when embedded inside a Product Detail Page to directly select the EU size */
  onApplySize?: (euSize: string, measurement: FootMeasurementResult) => void;
  /** Compact mode when rendered inside a modal */
  compact?: boolean;
  /** Optional list of in-stock EU sizes for the currently selected colorway in PDP */
  availableSizes?: string[];
  /** Optional callback to switch to another colorway stocking the scanned EU size; returns true if switched */
  onSwitchColorway?: (euSize: string) => boolean;
}

type DragTarget =
  | "refTopY"
  | "refBottomY"
  | "toeY"
  | "heelY"
  | "footLeftX"
  | "footRightX"
  | null;

function mapCameraErrorMessage(err: unknown): string {
  const name =
    err && typeof err === "object" && "name" in err
      ? String((err as { name?: unknown }).name || "")
      : "";

  switch (name) {
    case "NotAllowedError":
    case "PermissionDeniedError":
      return "Camera permission was denied. Allow camera access in your browser settings, or use \"Take photo with phone camera\" below.";
    case "NotFoundError":
    case "DevicesNotFoundError":
      return "No camera was detected on this device. Use \"Take photo with phone camera\" or \"Upload from gallery\" instead.";
    case "NotReadableError":
    case "TrackStartError":
      return "Your camera is currently busy in another app. Close other camera apps and retry, or use \"Take photo with phone camera\".";
    case "SecurityError":
      return "Live camera preview requires a secure HTTPS connection. Use \"Take photo with phone camera\" or \"Upload from gallery\" below.";
    case "OverconstrainedError":
    case "ConstraintNotSatisfiedError":
      return "Your device camera could not match the requested video settings. Use \"Take photo with phone camera\" instead.";
    default:
      return "Unable to start the live camera preview. Use \"Take photo with phone camera\" or \"Upload from gallery\" below.";
  }
}

function buildClientServicesWhatsAppUrl(message: string): string {
  return `https://wa.me/${SITE_CONFIG.contact.whatsappNumber}?text=${encodeURIComponent(message)}`;
}

export function FootScanner({
  onApplySize,
  compact = false,
  availableSizes,
  onSwitchColorway,
}: FootScannerProps) {
  const { footProfile, saveFootProfile } = useStore();

  const [inputMode, setInputMode] = useState<"capture" | "manual">("capture");
  const [refType, setRefType] = useState<ReferenceType>("a4");
  const [fitPreference, setFitPreference] = useState<FitPreference>(
    footProfile?.fitPreference || "standard"
  );

  // Camera state
  const [activeStream, setActiveStream] = useState<MediaStream | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraLoading, setCameraLoading] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [needsTapToPlay, setNeedsTapToPlay] = useState(false);
  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const [cameraError, setCameraError] = useState("");
  const [photoError, setPhotoError] = useState("");

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const viewfinderRef = useRef<HTMLDivElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const mountedRef = useRef(true);
  const cameraRequestIdRef = useRef(0);
  const objectUrlRef = useRef<string | null>(null);
  const savedFeedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Captured photo & calibration state
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [imgDims, setImgDims] = useState<{ width: number; height: number }>({
    width: 900,
    height: 1200,
  });
  const [markers, setMarkers] = useState<CalibrationMarkers>({
    refTopY: 0.08,
    refBottomY: 0.92,
    toeY: 0.2,
    heelY: 0.9,
    footLeftX: 0.35,
    footRightX: 0.65,
  });
  const [detectionInfo, setDetectionInfo] = useState<{
    confidence: "high" | "medium" | "manual";
    summary: string;
  } | null>(null);
  const [showWidthGuides, setShowWidthGuides] = useState(false);
  const [activeDrag, setActiveDrag] = useState<DragTarget>(null);
  const [savedFeedback, setSavedFeedback] = useState(false);
  const [rotating, setRotating] = useState(false);
  const [colorwayFeedback, setColorwayFeedback] = useState<string | null>(null);

  // Manual CM fallback state (with string draft so mobile users can clear and retype cleanly)
  const initialManualCm = footProfile?.lengthCm || 26.2;
  const [manualCm, setManualCm] = useState<number>(initialManualCm);
  const [manualCmDraft, setManualCmDraft] = useState<string>(initialManualCm.toFixed(1));

  const stageRef = useRef<HTMLDivElement | null>(null);

  const replacePhotoUrl = useCallback((nextUrl: string | null, isObjectUrl: boolean) => {
    const prevObjUrl = objectUrlRef.current;
    if (prevObjUrl && prevObjUrl !== nextUrl) {
      URL.revokeObjectURL(prevObjUrl);
    }
    objectUrlRef.current = isObjectUrl && nextUrl ? nextUrl : null;
    setPhotoUrl(nextUrl);
  }, []);

  const stopCameraTracks = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.pause();
      videoRef.current.srcObject = null;
    }
  }, []);

  const stopCamera = useCallback(() => {
    cameraRequestIdRef.current += 1;
    stopCameraTracks();
    setActiveStream(null);
    setCameraActive(false);
    setCameraLoading(false);
    setVideoReady(false);
    setNeedsTapToPlay(false);
  }, [stopCameraTracks]);

  // Cleanup camera stream, object URLs, and timers on unmount
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      cameraRequestIdRef.current += 1;
      stopCameraTracks();
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
      if (savedFeedbackTimerRef.current) {
        clearTimeout(savedFeedbackTimerRef.current);
      }
    };
  }, [stopCameraTracks]);

  // Bind MediaStream to <video> AFTER React commits the mounted <video> element
  useEffect(() => {
    if (!cameraActive || photoUrl || !activeStream) return;
    const video = videoRef.current;
    if (!video) return;

    let cancelled = false;
    setVideoReady(false);
    setNeedsTapToPlay(false);

    // Imperatively set iOS Safari inline & mute attributes BEFORE attaching srcObject
    video.muted = true;
    video.defaultMuted = true;
    video.setAttribute("muted", "");
    video.setAttribute("playsinline", "true");
    video.setAttribute("webkit-playsinline", "true");

    const markReadyIfHasFrames = () => {
      if (cancelled) return;
      if (video.videoWidth > 0 && video.videoHeight > 0) {
        setVideoReady(true);
      }
    };

    const attemptPlay = async () => {
      if (cancelled) return;
      try {
        await video.play();
        if (!cancelled) {
          setNeedsTapToPlay(false);
          markReadyIfHasFrames();
        }
      } catch {
        if (!cancelled) {
          setNeedsTapToPlay(true);
        }
      }
    };

    const handleLoadedMetadata = () => {
      markReadyIfHasFrames();
      void attemptPlay();
    };

    const handleCanPlay = () => {
      markReadyIfHasFrames();
    };

    const handlePlaying = () => {
      if (!cancelled) {
        setNeedsTapToPlay(false);
        markReadyIfHasFrames();
      }
    };

    video.addEventListener("loadedmetadata", handleLoadedMetadata);
    video.addEventListener("canplay", handleCanPlay);
    video.addEventListener("playing", handlePlaying);

    video.srcObject = activeStream;

    if (video.readyState >= 1) {
      markReadyIfHasFrames();
    }
    void attemptPlay();

    return () => {
      cancelled = true;
      video.removeEventListener("loadedmetadata", handleLoadedMetadata);
      video.removeEventListener("canplay", handleCanPlay);
      video.removeEventListener("playing", handlePlaying);
    };
  }, [cameraActive, photoUrl, activeStream]);

  // Bring live viewfinder cleanly into view on mobile screens
  useEffect(() => {
    if (cameraActive && !photoUrl && viewfinderRef.current) {
      viewfinderRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [cameraActive, photoUrl]);

  const startCamera = useCallback(
    async (mode: "environment" | "user" = facingMode, options?: { isSwitch?: boolean }) => {
      const hadExistingStream = Boolean(streamRef.current);
      const requestId = ++cameraRequestIdRef.current;

      setCameraError("");
      setPhotoError("");
      setVideoReady(false);
      setNeedsTapToPlay(false);
      setActiveStream(null);
      stopCameraTracks();

      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        setCameraActive(false);
        setCameraLoading(false);
        setCameraError(
          "Live camera preview is unavailable in this browser. Use \"Take photo with phone camera\" or \"Upload from gallery\" below."
        );
        return;
      }

      setCameraLoading(true);

      // Give mobile camera hardware ~150ms to release before acquiring the switched lens
      if (options?.isSwitch || hadExistingStream) {
        await new Promise((resolve) => setTimeout(resolve, 150));
        if (!mountedRef.current || cameraRequestIdRef.current !== requestId) {
          return;
        }
      }

      const constraintChain: MediaStreamConstraints[] = [
        {
          video: {
            facingMode: { ideal: mode },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        },
        {
          video: { facingMode: mode },
          audio: false,
        },
        {
          video: true,
          audio: false,
        },
      ];

      let acquiredStream: MediaStream | null = null;
      let lastError: unknown = null;

      for (const constraints of constraintChain) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia(constraints);
          if (!mountedRef.current || cameraRequestIdRef.current !== requestId) {
            stream.getTracks().forEach((track) => track.stop());
            return;
          }
          acquiredStream = stream;
          break;
        } catch (err) {
          lastError = err;
          if (!mountedRef.current || cameraRequestIdRef.current !== requestId) {
            return;
          }
          const errName =
            err && typeof err === "object" && "name" in err
              ? String((err as { name?: unknown }).name || "")
              : "";
          if (
            errName === "NotAllowedError" ||
            errName === "PermissionDeniedError" ||
            errName === "SecurityError"
          ) {
            break;
          }
        }
      }

      if (!mountedRef.current || cameraRequestIdRef.current !== requestId) {
        if (acquiredStream) {
          acquiredStream.getTracks().forEach((track) => track.stop());
        }
        return;
      }

      if (acquiredStream) {
        streamRef.current = acquiredStream;
        replacePhotoUrl(null, false);
        setDetectionInfo(null);
        setActiveStream(acquiredStream);
        setCameraActive(true);
        setCameraLoading(false);
      } else {
        setCameraActive(false);
        setCameraLoading(false);
        setCameraError(mapCameraErrorMessage(lastError));
      }
    },
    [facingMode, replacePhotoUrl, stopCameraTracks]
  );

  async function handleTapToPlay() {
    const video = videoRef.current;
    if (!video) return;

    video.muted = true;
    video.defaultMuted = true;
    video.setAttribute("muted", "");
    video.setAttribute("playsinline", "true");
    video.setAttribute("webkit-playsinline", "true");

    try {
      await video.play();
      setNeedsTapToPlay(false);
      if (video.videoWidth > 0 && video.videoHeight > 0) {
        setVideoReady(true);
      }
    } catch {
      setCameraError(
        "Live camera playback was blocked by this browser. Use \"Take photo with phone camera\" below."
      );
      stopCamera();
    }
  }

  const analyzeImageElement = useCallback(
    (img: HTMLImageElement, targetRef: ReferenceType) => {
      const natW = img.naturalWidth || 900;
      const natH = img.naturalHeight || 1200;
      setImgDims({ width: natW, height: natH });

      // Downscale for fast, clean client-side vision analysis
      const maxDim = 480;
      const scale = Math.min(1, maxDim / Math.max(natW, natH));
      const w = Math.max(64, Math.round(natW * scale));
      const h = Math.max(64, Math.round(natH * scale));

      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      ctx.drawImage(img, 0, 0, w, h);
      const imageData = ctx.getImageData(0, 0, w, h);
      const detected = autoDetectFootAndReference(imageData, targetRef);
      setMarkers(detected.markers);
      setDetectionInfo({
        confidence: detected.confidence,
        summary: detected.summary,
      });
    },
    []
  );

  const loadImageForAnalysis = useCallback(
    (url: string, targetRef: ReferenceType, isObjectUrl: boolean) => {
      const img = new window.Image();
      img.onload = () => {
        if (!mountedRef.current) {
          if (isObjectUrl) URL.revokeObjectURL(url);
          return;
        }
        setPhotoError("");
        setCameraError("");
        replacePhotoUrl(url, isObjectUrl);
        analyzeImageElement(img, targetRef);
      };
      img.onerror = () => {
        if (isObjectUrl) {
          URL.revokeObjectURL(url);
        }
        if (!mountedRef.current) return;
        setPhotoError(
          "Could not decode this image file. Some browsers cannot read HEIC photos directly — try taking a photo with your phone camera or uploading a JPEG or PNG image."
        );
      };
      img.src = url;
    },
    [analyzeImageElement, replacePhotoUrl]
  );

  function handleCaptureFrame() {
    const video = videoRef.current;
    if (!video || !videoReady || video.videoWidth <= 0 || video.videoHeight <= 0) return;

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    stopCamera();

    if (typeof canvas.toBlob === "function") {
      canvas.toBlob(
        (blob) => {
          if (!mountedRef.current) return;
          if (blob) {
            const url = URL.createObjectURL(blob);
            loadImageForAnalysis(url, refType, true);
          } else {
            const dataUrl = canvas.toDataURL("image/jpeg", 0.92);
            loadImageForAnalysis(dataUrl, refType, false);
          }
        },
        "image/jpeg",
        0.92
      );
    } else {
      const dataUrl = canvas.toDataURL("image/jpeg", 0.92);
      loadImageForAnalysis(dataUrl, refType, false);
    }
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    stopCamera();
    setPhotoError("");
    setCameraError("");

    const objectUrl = URL.createObjectURL(file);
    loadImageForAnalysis(objectUrl, refType, true);
    e.target.value = "";
  }

  function handleRotate90() {
    if (!photoUrl || rotating) return;
    setRotating(true);
    const img = new window.Image();
    img.onload = () => {
      if (!mountedRef.current) return;
      const natW = img.naturalWidth || imgDims.width;
      const natH = img.naturalHeight || imgDims.height;

      // Cap rotated canvas dimension to avoid excessive mobile memory use
      const maxEdge = 1800;
      const scale = Math.min(1, maxEdge / Math.max(natW, natH));
      const drawW = Math.max(1, Math.round(natW * scale));
      const drawH = Math.max(1, Math.round(natH * scale));

      const canvas = document.createElement("canvas");
      canvas.width = drawH;
      canvas.height = drawW;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        setRotating(false);
        return;
      }

      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate(Math.PI / 2);
      ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);

      if (typeof canvas.toBlob === "function") {
        canvas.toBlob(
          (blob) => {
            if (!mountedRef.current) return;
            setRotating(false);
            if (blob) {
              const rotatedUrl = URL.createObjectURL(blob);
              loadImageForAnalysis(rotatedUrl, refType, true);
            } else {
              const dataUrl = canvas.toDataURL("image/jpeg", 0.92);
              loadImageForAnalysis(dataUrl, refType, false);
            }
          },
          "image/jpeg",
          0.92
        );
      } else {
        const dataUrl = canvas.toDataURL("image/jpeg", 0.92);
        setRotating(false);
        loadImageForAnalysis(dataUrl, refType, false);
      }
    };
    img.onerror = () => {
      if (mountedRef.current) {
        setRotating(false);
      }
    };
    img.src = photoUrl;
  }

  function handleRerunAutoDetect() {
    if (!photoUrl) return;
    const img = new window.Image();
    img.onload = () => {
      if (mountedRef.current) analyzeImageElement(img, refType);
    };
    img.src = photoUrl;
  }

  function handleReferenceChange(nextRef: ReferenceType) {
    setRefType(nextRef);
    if (photoUrl) {
      const img = new window.Image();
      img.onload = () => {
        if (mountedRef.current) analyzeImageElement(img, nextRef);
      };
      img.src = photoUrl;
    }
  }

  // Pointer drag handling for mobile touch + desktop mouse
  function updateMarkerFromClientPoint(target: DragTarget, clientX: number, clientY: number) {
    if (!target || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const nx = Math.max(0.02, Math.min(0.98, (clientX - rect.left) / rect.width));
    const ny = Math.max(0.02, Math.min(0.98, (clientY - rect.top) / rect.height));

    setMarkers((prev) => {
      const next = { ...prev };
      if (target === "refTopY") next.refTopY = Math.min(ny, prev.refBottomY - 0.08);
      if (target === "refBottomY") next.refBottomY = Math.max(ny, prev.refTopY + 0.08);
      if (target === "toeY") next.toeY = Math.min(ny, prev.heelY - 0.12);
      if (target === "heelY") next.heelY = Math.max(ny, prev.toeY + 0.12);
      if (target === "footLeftX") next.footLeftX = Math.min(nx, prev.footRightX - 0.08);
      if (target === "footRightX") next.footRightX = Math.max(nx, prev.footLeftX + 0.08);
      return next;
    });
  }

  function handlePointerDown(target: DragTarget, e: React.PointerEvent<HTMLButtonElement>) {
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without active pointer
    }
    setActiveDrag(target);
    updateMarkerFromClientPoint(target, e.clientX, e.clientY);
  }

  function handlePointerMove(e: React.PointerEvent<HTMLButtonElement>) {
    if (!activeDrag) return;
    updateMarkerFromClientPoint(activeDrag, e.clientX, e.clientY);
  }

  function handlePointerUp(e: React.PointerEvent<HTMLButtonElement>) {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setActiveDrag(null);
  }

  function handleMarkerKeyDown(
    target: Exclude<DragTarget, null>,
    e: React.KeyboardEvent<HTMLButtonElement>
  ) {
    const step = e.shiftKey ? 0.02 : 0.005;
    let delta = 0;
    const isHorizontal = target === "footLeftX" || target === "footRightX";
    if (isHorizontal) {
      if (e.key === "ArrowLeft") delta = -step;
      else if (e.key === "ArrowRight") delta = step;
      else return;
    } else {
      if (e.key === "ArrowUp") delta = -step;
      else if (e.key === "ArrowDown") delta = step;
      else return;
    }
    e.preventDefault();
    setMarkers((prev) => {
      const next = { ...prev };
      if (target === "refTopY") {
        next.refTopY = Math.max(0.02, Math.min(prev.refTopY + delta, prev.refBottomY - 0.08));
      } else if (target === "refBottomY") {
        next.refBottomY = Math.min(0.98, Math.max(prev.refBottomY + delta, prev.refTopY + 0.08));
      } else if (target === "toeY") {
        next.toeY = Math.max(0.02, Math.min(prev.toeY + delta, prev.heelY - 0.12));
      } else if (target === "heelY") {
        next.heelY = Math.min(0.98, Math.max(prev.heelY + delta, prev.toeY + 0.12));
      } else if (target === "footLeftX") {
        next.footLeftX = Math.max(0.02, Math.min(prev.footLeftX + delta, prev.footRightX - 0.08));
      } else if (target === "footRightX") {
        next.footRightX = Math.min(0.98, Math.max(prev.footRightX + delta, prev.footLeftX + 0.08));
      }
      return next;
    });
  }

  // Live computed measurement
  const liveMeasurement: FootMeasurementResult | null = useMemo(() => {
    if (inputMode === "manual") {
      return computeFootSize({
        lengthCm: manualCm,
        fitPreference,
        useWidthMeasurement: false,
      });
    }
    if (!photoUrl) return null;
    const { lengthCm, widthCm } = calculateCmFromMarkers({
      markers,
      refType,
      imageWidth: imgDims.width,
      imageHeight: imgDims.height,
    });
    return computeFootSize({
      lengthCm,
      widthCm,
      fitPreference,
      useWidthMeasurement: showWidthGuides,
    });
  }, [inputMode, manualCm, photoUrl, markers, refType, imgDims, fitPreference, showWidthGuides]);

  const isOutOfRange = Boolean(liveMeasurement?.outOfRange);
  const isPdpStockChecked = Array.isArray(availableSizes);
  const isRecommendedInStock =
    !isPdpStockChecked ||
    !liveMeasurement ||
    availableSizes.includes(liveMeasurement.recommendedEu);

  // Reset colorway switch notice when recommendation or colorway stock changes
  useEffect(() => {
    setColorwayFeedback(null);
  }, [liveMeasurement?.recommendedEu, availableSizes]);

  function triggerSavedFeedback() {
    setSavedFeedback(true);
    if (savedFeedbackTimerRef.current) {
      clearTimeout(savedFeedbackTimerRef.current);
    }
    savedFeedbackTimerRef.current = setTimeout(() => {
      if (mountedRef.current) setSavedFeedback(false);
    }, 2200);
  }

  function handleSaveOrApply() {
    if (!liveMeasurement || liveMeasurement.outOfRange) return;
    if (onApplySize && isPdpStockChecked && !isRecommendedInStock) return;

    saveFootProfile(liveMeasurement);
    triggerSavedFeedback();
    if (onApplySize) {
      onApplySize(liveMeasurement.recommendedEu, liveMeasurement);
    }
  }

  function handleSaveProfileOnly() {
    if (!liveMeasurement || liveMeasurement.outOfRange) return;
    saveFootProfile(liveMeasurement);
    triggerSavedFeedback();
  }

  function handleTrySwitchColorway() {
    if (!liveMeasurement || !onSwitchColorway) return;
    const switched = onSwitchColorway(liveMeasurement.recommendedEu);
    if (switched) {
      saveFootProfile(liveMeasurement);
      setColorwayFeedback(
        `Switched to an available colorway stocking EU ${liveMeasurement.recommendedEu}.`
      );
      triggerSavedFeedback();
    } else {
      setColorwayFeedback(
        `EU ${liveMeasurement.recommendedEu} is currently sold out across all colorways of this slipper.`
      );
    }
  }

  function handleManualDraftChange(raw: string) {
    setManualCmDraft(raw);
    const normalized = raw.replace(",", ".").trim();
    if (!normalized) return;
    const parsed = parseFloat(normalized);
    if (Number.isFinite(parsed) && parsed >= 15 && parsed <= 35) {
      setManualCm(Number(parsed.toFixed(1)));
    }
  }

  function handleManualDraftBlur() {
    const normalized = manualCmDraft.replace(",", ".").trim();
    const parsed = parseFloat(normalized);
    if (Number.isFinite(parsed)) {
      const clamped = Math.max(15.0, Math.min(35.0, Number(parsed.toFixed(1))));
      setManualCm(clamped);
      setManualCmDraft(clamped.toFixed(1));
    } else {
      setManualCmDraft(manualCm.toFixed(1));
    }
  }

  const refInfo = REFERENCE_DIMENSIONS_CM[refType];
  const isLandscapePhoto = imgDims.width > imgDims.height;

  const renderResultAlertsAndActions = (measurement: FootMeasurementResult) => {
    const outOfRange = measurement.outOfRange;
    const whatsappHref = buildClientServicesWhatsAppUrl(
      outOfRange
        ? `Hello SLIDESOL Client Services, my measured foot length is ${measurement.lengthCm.toFixed(
            1
          )} cm, which is ${
            outOfRange === "below" ? "below EU 37" : "above EU 45"
          }. Could you advise on sizing or extended availability?`
        : `Hello SLIDESOL Client Services, my scanned size is EU ${measurement.recommendedEu} (${measurement.lengthCm.toFixed(
            1
          )} cm), which is currently sold out in this colorway. Could you notify me or suggest an alternative?`
    );

    return (
      <div className="space-y-4">
        {outOfRange && (
          <div
            role="alert"
            className="border border-coffee/50 bg-beige/60 p-4 text-xs text-espresso space-y-2.5"
          >
            <div className="flex items-start gap-2">
              <AlertCircle size={16} strokeWidth={1.5} className="text-coffee shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-medium text-espresso">
                  {outOfRange === "below"
                    ? "Below our EU 37–45 slipper range"
                    : "Above our EU 37–45 slipper range"}
                </p>
                <p className="leading-relaxed text-ink-secondary">{measurement.fitNote}</p>
              </div>
            </div>
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-11 items-center gap-2 border border-espresso bg-studio px-3.5 text-xs font-medium text-espresso hover:bg-espresso hover:text-alabaster transition-colors duration-150"
            >
              <MessageCircle size={16} strokeWidth={1.5} />
              <span>Contact Client Services on WhatsApp</span>
            </a>
          </div>
        )}

        {!outOfRange && isPdpStockChecked && !isRecommendedInStock && (
          <div
            role="alert"
            className="border border-coffee/50 bg-beige/60 p-4 text-xs text-espresso space-y-2.5"
          >
            <div className="flex items-start gap-2">
              <AlertCircle size={16} strokeWidth={1.5} className="text-coffee shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-medium text-espresso">
                  EU {measurement.recommendedEu} is sold out in this colorway
                </p>
                <p className="leading-relaxed text-ink-secondary">
                  {availableSizes.length > 0
                    ? `In stock for this colorway: EU ${availableSizes.join(", ")}.`
                    : "This colorway is currently out of stock across all sizes."}
                </p>
                {colorwayFeedback && (
                  <p className="leading-relaxed text-espresso font-medium">{colorwayFeedback}</p>
                )}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {onSwitchColorway && (
                <button
                  type="button"
                  onClick={handleTrySwitchColorway}
                  className="inline-flex h-11 items-center gap-1.5 bg-espresso px-3.5 text-xs font-medium text-alabaster hover:bg-coffee transition-colors duration-150"
                >
                  <span>Check other colorways for EU {measurement.recommendedEu}</span>
                </button>
              )}
              <Link
                href={`/collections/all?size=${measurement.recommendedEu}`}
                className="inline-flex h-11 items-center gap-1.5 border border-espresso bg-studio px-3.5 text-xs font-medium text-espresso hover:bg-espresso hover:text-alabaster transition-colors duration-150"
              >
                <span>Browse EU {measurement.recommendedEu}</span>
                <ArrowRight size={16} strokeWidth={1.5} />
              </Link>
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-11 items-center gap-1.5 border border-hairline bg-studio px-3.5 text-xs font-medium text-ink-secondary hover:border-espresso hover:text-espresso transition-colors duration-150"
              >
                <MessageCircle size={16} strokeWidth={1.5} />
                <span>WhatsApp Client Services</span>
              </a>
            </div>
          </div>
        )}

        {!outOfRange && colorwayFeedback && isRecommendedInStock && (
          <div className="border border-hairline bg-beige/45 px-3.5 py-2.5 text-xs text-espresso flex items-center gap-2">
            <Check size={16} strokeWidth={1.5} className="text-coffee shrink-0" />
            <span>{colorwayFeedback}</span>
          </div>
        )}

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            disabled={Boolean(outOfRange) || (Boolean(onApplySize) && isPdpStockChecked && !isRecommendedInStock)}
            onClick={handleSaveOrApply}
            className="flex h-12 w-full items-center justify-center gap-2 bg-espresso px-5 text-xs sm:text-sm font-medium text-alabaster hover:bg-coffee transition-colors duration-150 disabled:cursor-not-allowed disabled:bg-ink-muted/60 disabled:text-alabaster/90"
          >
            {outOfRange ? (
              <span>Outside EU 37–45 range</span>
            ) : savedFeedback ? (
              <>
                <Check size={16} strokeWidth={1.5} />
                <span>Saved EU {measurement.recommendedEu}</span>
              </>
            ) : onApplySize && isPdpStockChecked && !isRecommendedInStock ? (
              <span>EU {measurement.recommendedEu} unavailable in this colorway</span>
            ) : onApplySize ? (
              <span>Apply EU {measurement.recommendedEu} to this slipper</span>
            ) : (
              <span>Save EU {measurement.recommendedEu} to my profile</span>
            )}
          </button>

          {!outOfRange && onApplySize && isPdpStockChecked && !isRecommendedInStock && (
            <button
              type="button"
              onClick={handleSaveProfileOnly}
              className="flex h-11 w-full items-center justify-center gap-2 border border-espresso bg-alabaster px-4 text-xs font-medium text-espresso hover:bg-beige transition-colors duration-150"
            >
              {savedFeedback ? (
                <>
                  <Check size={16} strokeWidth={1.5} />
                  <span>Saved EU {measurement.recommendedEu} to profile</span>
                </>
              ) : (
                <span>Save EU {measurement.recommendedEu} to my profile</span>
              )}
            </button>
          )}

          {!onApplySize && !outOfRange && (
            <Link
              href={`/collections/all?size=${measurement.recommendedEu}`}
              className="flex h-11 w-full items-center justify-center gap-1.5 border border-espresso bg-alabaster text-xs font-medium text-espresso hover:bg-beige transition-colors duration-150"
            >
              <span>Browse slippers in EU {measurement.recommendedEu}</span>
              <ArrowRight size={16} strokeWidth={1.5} />
            </Link>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline pb-4">
        <div className="inline-flex border border-hairline bg-studio" role="group" aria-label="Measurement mode">
          <button
            type="button"
            aria-pressed={inputMode === "capture"}
            onClick={() => setInputMode("capture")}
            className={`inline-flex h-11 items-center gap-2 px-4 text-xs font-medium transition-colors duration-150 ${
              inputMode === "capture"
                ? "bg-espresso text-alabaster"
                : "text-ink-secondary hover:text-espresso"
            }`}
          >
            <Camera size={16} strokeWidth={1.5} />
            <span>Camera / photo scan</span>
          </button>
          <button
            type="button"
            aria-pressed={inputMode === "manual"}
            onClick={() => {
              stopCamera();
              setInputMode("manual");
            }}
            className={`inline-flex h-11 items-center gap-2 px-4 text-xs font-medium transition-colors duration-150 ${
              inputMode === "manual"
                ? "bg-espresso text-alabaster"
                : "text-ink-secondary hover:text-espresso"
            }`}
          >
            <Ruler size={16} strokeWidth={1.5} />
            <span>Manual CM</span>
          </button>
        </div>

        <p className="inline-flex items-center gap-1.5 text-[11px] text-ink-muted">
          <ShieldCheck size={16} strokeWidth={1.5} className="text-coffee shrink-0" />
          <span>Processed locally in your browser — photo is never uploaded</span>
        </p>
      </div>

      {/* MANUAL CM MODE */}
      {inputMode === "manual" && liveMeasurement && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="border border-hairline bg-studio p-5 sm:p-6 space-y-5 lg:col-span-6">
            <div>
              <p className="text-xs font-medium text-ink-muted">Direct measurement</p>
              <h3 className="mt-1 font-serif text-2xl font-normal text-espresso">
                Enter your heel-to-toe length
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-ink-secondary">
                Stand barefoot with your heel lightly touching a wall, mark the tip of your longest toe, and enter the measurement in centimeters.
              </p>
            </div>

            <div className="space-y-3">
              <div className="flex items-baseline justify-between">
                <label htmlFor="manual-cm-range" className="text-xs text-ink-muted">
                  Foot length
                </label>
                <span className="font-serif text-3xl text-espresso tabular-nums">
                  {manualCm.toFixed(1)} cm
                </span>
              </div>
              <input
                id="manual-cm-range"
                type="range"
                min={20.0}
                max={31.5}
                step={0.1}
                value={Math.max(20.0, Math.min(31.5, manualCm))}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setManualCm(val);
                  setManualCmDraft(val.toFixed(1));
                }}
                className="w-full accent-coffee cursor-pointer"
              />
              <div className="flex items-center gap-3">
                <input
                  type="text"
                  inputMode="decimal"
                  aria-label="Foot length in centimeters"
                  value={manualCmDraft}
                  onChange={(e) => handleManualDraftChange(e.target.value)}
                  onBlur={handleManualDraftBlur}
                  className="h-11 w-28 border border-hairline bg-alabaster px-3 text-sm text-espresso tabular-nums focus:border-espresso focus:outline-none"
                />
                <span className="text-xs text-ink-muted">cm (exact heel to longest toe)</span>
              </div>
            </div>

            <div>
              <p className="text-xs text-ink-muted mb-2">Preferred slipper fit</p>
              <div className="grid grid-cols-3 gap-2" role="group" aria-label="Preferred slipper fit">
                {(["snug", "standard", "relaxed"] as FitPreference[]).map((pref) => (
                  <button
                    key={pref}
                    type="button"
                    aria-pressed={fitPreference === pref}
                    onClick={() => setFitPreference(pref)}
                    className={`h-11 border text-xs font-medium capitalize transition-colors duration-150 ${
                      fitPreference === pref
                        ? "border-espresso bg-espresso text-alabaster"
                        : "border-hairline bg-alabaster text-espresso hover:border-espresso"
                    }`}
                  >
                    {pref}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="border border-hairline bg-beige/40 p-5 sm:p-6 flex flex-col justify-between gap-6 lg:col-span-6">
            <div>
              <div className="flex items-center justify-between border-b border-hairline pb-3">
                <span className="text-xs font-medium text-ink-muted">SLIDESOL fit result</span>
                <span className="text-[11px] font-medium text-coffee tabular-nums">
                  {liveMeasurement.lengthCm.toFixed(1)} cm
                </span>
              </div>

              {isOutOfRange ? (
                <div className="mt-4">
                  <p className="font-serif text-3xl font-light text-espresso tabular-nums">
                    Outside EU 37–45
                  </p>
                  <p className="mt-1 text-xs text-ink-muted tabular-nums">
                    Closest chart edge: EU {liveMeasurement.recommendedEu}
                  </p>
                </div>
              ) : (
                <>
                  <p className="mt-4 font-serif text-5xl font-light text-espresso tabular-nums">
                    EU {liveMeasurement.recommendedEu}
                  </p>
                  <div className="mt-4 grid grid-cols-3 gap-3 border-y border-hairline py-3 text-xs tabular-nums">
                    <div>
                      <p className="text-ink-muted">US Women</p>
                      <p className="mt-0.5 font-medium text-espresso">{liveMeasurement.usWomen}</p>
                    </div>
                    <div>
                      <p className="text-ink-muted">US Men</p>
                      <p className="mt-0.5 font-medium text-espresso">{liveMeasurement.usMen}</p>
                    </div>
                    <div>
                      <p className="text-ink-muted">UK</p>
                      <p className="mt-0.5 font-medium text-espresso">{liveMeasurement.uk}</p>
                    </div>
                  </div>
                  <p className="mt-4 text-xs leading-relaxed text-ink-secondary">
                    {liveMeasurement.fitNote}
                  </p>
                </>
              )}
            </div>

            {renderResultAlertsAndActions(liveMeasurement)}
          </div>
        </div>
      )}

      {/* CAMERA & PHOTO SCAN MODE */}
      {inputMode === "capture" && (
        <div className="space-y-5">
          {/* Reference Object Picker — collapses to 1-line summary bar while live camera is active */}
          {cameraActive && !photoUrl ? (
            <div className="flex flex-wrap items-center justify-between gap-2 border border-hairline bg-studio px-4 py-2.5 text-xs">
              <div className="flex items-center gap-2 text-espresso">
                <span className="text-ink-muted">Reference:</span>
                <span className="font-medium">{refInfo.label}</span>
                <span className="text-ink-muted tabular-nums">
                  ({refInfo.heightCm} × {refInfo.widthCm} cm)
                </span>
              </div>
              <button
                type="button"
                onClick={() => handleReferenceChange(refType === "a4" ? "card" : "a4")}
                className="inline-flex min-h-[44px] -my-2 items-center text-xs font-medium text-coffee underline underline-offset-4 hover:text-espresso"
              >
                Switch to {refType === "a4" ? "ID / payment card" : "A4 paper sheet"}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2" role="group" aria-label="Calibration reference object">
              {(["a4", "card"] as ReferenceType[]).map((type) => {
                const cfg = REFERENCE_DIMENSIONS_CM[type];
                const active = refType === type;
                return (
                  <button
                    key={type}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleReferenceChange(type)}
                    className={`border p-4 text-left transition-colors duration-150 ${
                      active
                        ? "border-espresso bg-studio"
                        : "border-hairline bg-alabaster hover:border-dusty"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-espresso">{cfg.label}</span>
                      <span className="text-[11px] text-ink-muted tabular-nums">
                        {cfg.heightCm} × {cfg.widthCm} cm
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">
                      {cfg.helper}
                    </p>
                  </button>
                );
              })}
            </div>
          )}

          {/* State A: No photo captured yet (Native Phone Camera, Live Viewfinder, or Gallery Upload) */}
          {!photoUrl && !cameraActive && (
            <div className="border border-hairline bg-studio p-5 sm:p-8">
              <div className="grid grid-cols-1 gap-5 md:grid-cols-3 text-xs text-ink-secondary">
                <div className="border-l border-hairline pl-4">
                  <p className="font-medium text-espresso">1. Flat contrasting surface</p>
                  <p className="mt-1 leading-relaxed">
                    {refType === "a4"
                      ? "Place your bare foot on a white A4 sheet over a darker floor so edges separate cleanly."
                      : "Place a standard Ghana Card or payment card flat and upright beside your bare foot on a contrasting floor."}
                  </p>
                </div>
                <div className="border-l border-hairline pl-4">
                  <p className="font-medium text-espresso">2. Shoot straight overhead</p>
                  <p className="mt-1 leading-relaxed">
                    Hold your phone parallel to the floor showing the full {refInfo.label.toLowerCase()} and entire foot.
                  </p>
                </div>
                <div className="border-l border-hairline pl-4">
                  <p className="font-medium text-espresso">3. Automatic detection</p>
                  <p className="mt-1 leading-relaxed">
                    Our browser vision engine locks onto the reference edge and foot span, with draggable handles to fine-tune.
                  </p>
                </div>
              </div>

              {(cameraError || photoError) && (
                <div
                  role="alert"
                  className="mt-5 flex items-start gap-2.5 border border-coffee/50 bg-beige/60 px-4 py-3 text-xs text-espresso"
                >
                  <AlertCircle size={16} strokeWidth={1.5} className="text-coffee shrink-0 mt-0.5" />
                  <span className="leading-relaxed">{photoError || cameraError}</span>
                </div>
              )}

              <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <label className="inline-flex h-12 cursor-pointer items-center justify-center gap-2 bg-espresso px-4 text-xs sm:text-sm font-medium text-alabaster hover:bg-coffee transition-colors duration-150">
                  <Camera size={16} strokeWidth={1.5} className="shrink-0" />
                  <span>Take photo with phone camera</span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handleFileChange}
                    className="sr-only"
                  />
                </label>

                <button
                  type="button"
                  disabled={cameraLoading}
                  onClick={() => startCamera("environment")}
                  className="inline-flex h-12 items-center justify-center gap-2 border border-espresso bg-alabaster px-4 text-xs sm:text-sm font-medium text-espresso hover:bg-beige transition-colors duration-150 disabled:opacity-60"
                >
                  <Video size={16} strokeWidth={1.5} className="shrink-0" />
                  <span>{cameraLoading ? "Opening camera..." : "Open live camera"}</span>
                </button>

                <label className="inline-flex h-12 cursor-pointer items-center justify-center gap-2 border border-hairline bg-studio px-4 text-xs sm:text-sm font-medium text-espresso hover:border-espresso transition-colors duration-150">
                  <Upload size={16} strokeWidth={1.5} className="shrink-0" />
                  <span>Upload from gallery</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleFileChange}
                    className="sr-only"
                  />
                </label>
              </div>
            </div>
          )}

          {/* State B: Live Camera Viewfinder */}
          {cameraActive && !photoUrl && (
            <div ref={viewfinderRef} className="border border-hairline bg-espresso overflow-hidden">
              <div className="relative mx-auto w-full max-w-md min-h-[340px] h-[56dvh] max-h-[520px] bg-espresso overflow-hidden">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  onLoadedMetadata={(e) => {
                    if (e.currentTarget.videoWidth > 0 && e.currentTarget.videoHeight > 0) {
                      setVideoReady(true);
                    }
                  }}
                  onCanPlay={(e) => {
                    if (e.currentTarget.videoWidth > 0 && e.currentTarget.videoHeight > 0) {
                      setVideoReady(true);
                    }
                  }}
                  className="h-full w-full object-contain [transform:translateZ(0)]"
                />

                {/* Architectural Alignment Frame — refType-aware and 1:1 with object-contain capture */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-5 sm:inset-7 border border-dashed border-alabaster/80 flex flex-col justify-between p-3"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] text-alabaster/90">
                    <span>
                      {refType === "a4"
                        ? "Top edge of A4 sheet"
                        : "Frame full foot and card"}
                    </span>
                    <span className="tabular-nums">
                      {refType === "a4"
                        ? `${refInfo.heightCm} cm`
                        : `Card ${refInfo.heightCm} cm`}
                    </span>
                  </div>
                  <div className="border-t border-alabaster/70 pt-2 text-center text-[11px] text-alabaster">
                    {refType === "a4"
                      ? "Align back of heel along A4 bottom edge"
                      : "Keep ID / payment card flat vertically beside your foot"}
                  </div>
                </div>

                {/* iOS Safari Gesture Recovery Overlay */}
                {needsTapToPlay && (
                  <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-espresso/85 px-6 text-center">
                    <p className="text-xs text-alabaster/90 max-w-xs leading-relaxed">
                      Your browser requires a tap to start the live camera preview.
                    </p>
                    <button
                      type="button"
                      onClick={handleTapToPlay}
                      className="inline-flex h-11 items-center gap-2 border border-alabaster bg-alabaster px-5 text-xs font-medium text-espresso hover:bg-beige transition-colors duration-150"
                    >
                      <Play size={16} strokeWidth={1.5} />
                      <span>Tap to start live camera</span>
                    </button>
                  </div>
                )}

                {/* Waiting for first video frame */}
                {!videoReady && !needsTapToPlay && (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-espresso/60">
                    <span className="border border-alabaster/30 bg-espresso/90 px-3.5 py-2 text-xs text-alabaster">
                      Starting camera...
                    </span>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 bg-studio p-4 border-t border-hairline">
                <button
                  type="button"
                  disabled={cameraLoading}
                  onClick={() => {
                    const next = facingMode === "environment" ? "user" : "environment";
                    setFacingMode(next);
                    void startCamera(next, { isSwitch: true });
                  }}
                  className="inline-flex h-11 items-center gap-2 border border-hairline bg-alabaster px-4 text-xs font-medium text-espresso hover:border-espresso disabled:opacity-60"
                >
                  <RefreshCw size={16} strokeWidth={1.5} />
                  <span>Switch camera</span>
                </button>

                <button
                  type="button"
                  disabled={!videoReady || needsTapToPlay}
                  onClick={handleCaptureFrame}
                  className="inline-flex h-11 flex-1 sm:flex-initial items-center justify-center gap-2 bg-espresso px-7 text-sm font-medium text-alabaster hover:bg-coffee transition-colors duration-150 disabled:cursor-not-allowed disabled:bg-ink-muted/60"
                >
                  <Camera size={16} strokeWidth={1.5} />
                  <span>{videoReady ? "Capture photo" : "Starting camera..."}</span>
                </button>

                <button
                  type="button"
                  onClick={stopCamera}
                  className="h-11 px-4 text-xs text-ink-secondary hover:text-espresso"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* State C: Captured Photo Calibration & Live Size Output */}
          {photoUrl && liveMeasurement && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Interactive Calibration Canvas */}
              <div className="lg:col-span-7 space-y-3">
                {photoError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 border border-coffee/50 bg-beige/60 px-3.5 py-2.5 text-xs text-espresso"
                  >
                    <AlertCircle size={16} strokeWidth={1.5} className="text-coffee shrink-0 mt-0.5" />
                    <span>{photoError}</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-ink-secondary">
                    {detectionInfo?.confidence === "high"
                      ? "Auto-detected — drag handles or use arrow keys to refine"
                      : "Drag lines or use arrow keys to align reference and foot"}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={rotating}
                      onClick={handleRotate90}
                      className="inline-flex h-11 items-center gap-1.5 px-2.5 text-xs font-medium text-espresso hover:text-coffee disabled:opacity-50"
                    >
                      <RotateCw size={16} strokeWidth={1.5} />
                      <span>{rotating ? "Rotating..." : "Rotate 90°"}</span>
                    </button>
                    <button
                      type="button"
                      aria-pressed={showWidthGuides}
                      onClick={() => setShowWidthGuides((v) => !v)}
                      className="inline-flex h-11 items-center gap-1.5 px-2.5 text-xs font-medium text-coffee hover:underline"
                    >
                      <SlidersHorizontal size={16} strokeWidth={1.5} />
                      <span>{showWidthGuides ? "Hide width guides" : "Adjust width"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleRerunAutoDetect}
                      className="inline-flex h-11 items-center px-2.5 text-xs text-ink-secondary hover:text-espresso underline underline-offset-4"
                    >
                      Re-detect
                    </button>
                  </div>
                </div>

                {isLandscapePhoto && (
                  <div className="flex items-center justify-between gap-3 border border-hairline bg-beige/40 px-3.5 py-2 text-xs text-ink-secondary">
                    <span>Photo is sideways — rotate so toes point up and heel points down.</span>
                    <button
                      type="button"
                      disabled={rotating}
                      onClick={handleRotate90}
                      className="inline-flex h-11 shrink-0 items-center gap-1.5 px-2 font-medium text-espresso underline underline-offset-4 hover:text-coffee"
                    >
                      <RotateCw size={16} strokeWidth={1.5} />
                      <span>Rotate 90°</span>
                    </button>
                  </div>
                )}

                {/* Image + Draggable Handles Stage (overflow-visible so handles at 2%/98% never clip) */}
                <div className="py-5">
                  <div
                    ref={stageRef}
                    className="relative mx-auto w-full max-w-md overflow-visible border border-hairline bg-espresso select-none"
                    style={{ aspectRatio: `${imgDims.width} / ${imgDims.height}` }}
                  >
                    <div className="absolute inset-0 overflow-hidden pointer-events-none">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={photoUrl}
                        alt="Captured foot for SLIDESOL size calibration"
                        draggable={false}
                        className="h-full w-full object-contain pointer-events-none"
                      />

                      {/* Highlighted Foot Span Band */}
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 bg-coffee/15 border-y border-coffee"
                        style={{
                          top: `${markers.toeY * 100}%`,
                          height: `${Math.max(0, (markers.heelY - markers.toeY) * 100)}%`,
                        }}
                      />
                    </div>

                    {/* Reference Top Edge Handle (Left tab) */}
                    <div
                      className="absolute inset-x-0 border-t-2 border-dashed border-alabaster"
                      style={{ top: `${markers.refTopY * 100}%` }}
                    >
                      <button
                        type="button"
                        role="slider"
                        aria-orientation="vertical"
                        aria-valuemin={2}
                        aria-valuemax={98}
                        aria-valuenow={Math.round(markers.refTopY * 100)}
                        aria-label={`Adjust ${refType === "a4" ? "A4" : "Card"} top edge (drag or use Up/Down arrows)`}
                        onPointerDown={(e) => handlePointerDown("refTopY", e)}
                        onPointerMove={handlePointerMove}
                        onPointerUp={handlePointerUp}
                        onPointerCancel={handlePointerUp}
                        onKeyDown={(e) => handleMarkerKeyDown("refTopY", e)}
                        className="touch-none absolute left-2 top-0 -translate-y-1/2 flex h-11 items-center border border-espresso bg-alabaster px-3 text-[11px] font-medium text-espresso cursor-ns-resize"
                      >
                        {refType === "a4" ? "A4 top" : "Card top"}
                      </button>
                    </div>

                    {/* Reference Bottom Edge Handle (Left tab) */}
                    <div
                      className="absolute inset-x-0 border-t-2 border-dashed border-alabaster"
                      style={{ top: `${markers.refBottomY * 100}%` }}
                    >
                      <button
                        type="button"
                        role="slider"
                        aria-orientation="vertical"
                        aria-valuemin={2}
                        aria-valuemax={98}
                        aria-valuenow={Math.round(markers.refBottomY * 100)}
                        aria-label={`Adjust ${refType === "a4" ? "A4" : "Card"} bottom edge (drag or use Up/Down arrows)`}
                        onPointerDown={(e) => handlePointerDown("refBottomY", e)}
                        onPointerMove={handlePointerMove}
                        onPointerUp={handlePointerUp}
                        onPointerCancel={handlePointerUp}
                        onKeyDown={(e) => handleMarkerKeyDown("refBottomY", e)}
                        className="touch-none absolute left-2 top-0 -translate-y-1/2 flex h-11 items-center border border-espresso bg-alabaster px-3 text-[11px] font-medium text-espresso cursor-ns-resize"
                      >
                        {refType === "a4" ? "A4 base" : "Card base"}
                      </button>
                    </div>

                    {/* Longest Toe Handle (Right tab) */}
                    <div
                      className="absolute inset-x-0 border-t-2 border-coffee"
                      style={{ top: `${markers.toeY * 100}%` }}
                    >
                      <button
                        type="button"
                        role="slider"
                        aria-orientation="vertical"
                        aria-valuemin={2}
                        aria-valuemax={98}
                        aria-valuenow={Math.round(markers.toeY * 100)}
                        aria-label="Adjust longest toe line (drag or use Up/Down arrows)"
                        onPointerDown={(e) => handlePointerDown("toeY", e)}
                        onPointerMove={handlePointerMove}
                        onPointerUp={handlePointerUp}
                        onPointerCancel={handlePointerUp}
                        onKeyDown={(e) => handleMarkerKeyDown("toeY", e)}
                        className="touch-none absolute right-2 top-0 -translate-y-1/2 flex h-11 items-center bg-coffee px-3 text-[11px] font-medium text-alabaster cursor-ns-resize"
                      >
                        Toe tip
                      </button>
                    </div>

                    {/* Heel Handle (Right tab) */}
                    <div
                      className="absolute inset-x-0 border-t-2 border-coffee"
                      style={{ top: `${markers.heelY * 100}%` }}
                    >
                      <button
                        type="button"
                        role="slider"
                        aria-orientation="vertical"
                        aria-valuemin={2}
                        aria-valuemax={98}
                        aria-valuenow={Math.round(markers.heelY * 100)}
                        aria-label="Adjust heel back line (drag or use Up/Down arrows)"
                        onPointerDown={(e) => handlePointerDown("heelY", e)}
                        onPointerMove={handlePointerMove}
                        onPointerUp={handlePointerUp}
                        onPointerCancel={handlePointerUp}
                        onKeyDown={(e) => handleMarkerKeyDown("heelY", e)}
                        className="touch-none absolute right-2 top-0 -translate-y-1/2 flex h-11 items-center bg-espresso px-3 text-[11px] font-medium text-alabaster cursor-ns-resize"
                      >
                        Heel back
                      </button>
                    </div>

                    {/* Optional Forefoot Width Guides */}
                    {showWidthGuides && (
                      <>
                        <div
                          className="absolute inset-y-0 border-l-2 border-dusty"
                          style={{ left: `${markers.footLeftX * 100}%` }}
                        >
                          <button
                            type="button"
                            role="slider"
                            aria-orientation="horizontal"
                            aria-valuemin={2}
                            aria-valuemax={98}
                            aria-valuenow={Math.round(markers.footLeftX * 100)}
                            aria-label="Adjust left forefoot edge (drag or use Left/Right arrows)"
                            onPointerDown={(e) => handlePointerDown("footLeftX", e)}
                            onPointerMove={handlePointerMove}
                            onPointerUp={handlePointerUp}
                            onPointerCancel={handlePointerUp}
                            onKeyDown={(e) => handleMarkerKeyDown("footLeftX", e)}
                            className="touch-none absolute top-1/2 left-0 -translate-x-1/2 -translate-y-1/2 flex h-11 w-11 items-center justify-center bg-dusty text-[11px] font-medium text-alabaster cursor-ew-resize"
                          >
                            L
                          </button>
                        </div>
                        <div
                          className="absolute inset-y-0 border-l-2 border-dusty"
                          style={{ left: `${markers.footRightX * 100}%` }}
                        >
                          <button
                            type="button"
                            role="slider"
                            aria-orientation="horizontal"
                            aria-valuemin={2}
                            aria-valuemax={98}
                            aria-valuenow={Math.round(markers.footRightX * 100)}
                            aria-label="Adjust right forefoot edge (drag or use Left/Right arrows)"
                            onPointerDown={(e) => handlePointerDown("footRightX", e)}
                            onPointerMove={handlePointerMove}
                            onPointerUp={handlePointerUp}
                            onPointerCancel={handlePointerUp}
                            onKeyDown={(e) => handleMarkerKeyDown("footRightX", e)}
                            className="touch-none absolute top-1/2 left-0 -translate-x-1/2 -translate-y-1/2 flex h-11 w-11 items-center justify-center bg-dusty text-[11px] font-medium text-alabaster cursor-ew-resize"
                          >
                            R
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      replacePhotoUrl(null, false);
                      setDetectionInfo(null);
                      setPhotoError("");
                    }}
                    className="inline-flex h-11 items-center gap-1.5 border border-hairline bg-studio px-4 text-xs font-medium text-espresso hover:border-espresso"
                  >
                    <RotateCcw size={16} strokeWidth={1.5} />
                    <span>Retake / new photo</span>
                  </button>

                  <button
                    type="button"
                    disabled={rotating}
                    onClick={handleRotate90}
                    className="inline-flex h-11 items-center gap-1.5 border border-hairline bg-studio px-4 text-xs font-medium text-espresso hover:border-espresso disabled:opacity-50"
                  >
                    <RotateCw size={16} strokeWidth={1.5} />
                    <span>Rotate 90°</span>
                  </button>

                  <label className="inline-flex h-11 cursor-pointer items-center gap-1.5 border border-hairline bg-studio px-4 text-xs font-medium text-ink-secondary hover:border-espresso hover:text-espresso">
                    <Upload size={16} strokeWidth={1.5} />
                    <span>Choose another image</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleFileChange}
                      className="sr-only"
                    />
                  </label>
                </div>
              </div>

              {/* Right: Live Computed Recommendation */}
              <div className="lg:col-span-5 flex flex-col justify-between gap-6 border border-hairline bg-studio p-5 sm:p-6">
                <div className="space-y-5">
                  <div className="flex items-center justify-between border-b border-hairline pb-3">
                    <span className="text-xs font-medium text-ink-muted">
                      Your SLIDESOL size
                    </span>
                    <span className="text-[11px] font-medium text-coffee tabular-nums">
                      {refType === "a4" ? "A4 calibrated" : "Card calibrated"}
                    </span>
                  </div>

                  {detectionInfo && (
                    <p className="text-xs leading-relaxed text-ink-secondary bg-beige/40 p-3 border border-hairline">
                      {detectionInfo.summary}
                    </p>
                  )}

                  <div>
                    {isOutOfRange ? (
                      <>
                        <p className="font-serif text-3xl font-light text-espresso tabular-nums">
                          Outside EU 37–45
                        </p>
                        <p className="mt-1 text-xs text-ink-muted tabular-nums">
                          Closest chart edge: EU {liveMeasurement.recommendedEu}
                        </p>
                      </>
                    ) : (
                      <p className="font-serif text-5xl font-light text-espresso tabular-nums">
                        EU {liveMeasurement.recommendedEu}
                      </p>
                    )}
                    <p className="mt-1.5 text-xs text-ink-secondary tabular-nums">
                      Measured length:{" "}
                      <strong className="text-espresso">
                        {liveMeasurement.lengthCm.toFixed(1)} cm
                      </strong>
                      {showWidthGuides && (
                        <>
                          {" "}
                          · Width:{" "}
                          <strong className="text-espresso">
                            {liveMeasurement.widthCm.toFixed(1)} cm
                          </strong>{" "}
                          ({liveMeasurement.widthClass})
                        </>
                      )}
                    </p>
                  </div>

                  {!isOutOfRange && (
                    <div className="grid grid-cols-3 gap-3 border-y border-hairline py-3.5 text-xs tabular-nums">
                      <div>
                        <p className="text-ink-muted">US Women</p>
                        <p className="mt-0.5 font-medium text-espresso">{liveMeasurement.usWomen}</p>
                      </div>
                      <div>
                        <p className="text-ink-muted">US Men</p>
                        <p className="mt-0.5 font-medium text-espresso">{liveMeasurement.usMen}</p>
                      </div>
                      <div>
                        <p className="text-ink-muted">UK</p>
                        <p className="mt-0.5 font-medium text-espresso">{liveMeasurement.uk}</p>
                      </div>
                    </div>
                  )}

                  <div>
                    <p className="text-xs text-ink-muted mb-2">Slipper fit preference</p>
                    <div className="grid grid-cols-3 gap-2" role="group" aria-label="Slipper fit preference">
                      {(["snug", "standard", "relaxed"] as FitPreference[]).map((pref) => (
                        <button
                          key={pref}
                          type="button"
                          aria-pressed={fitPreference === pref}
                          onClick={() => setFitPreference(pref)}
                          className={`h-11 border text-xs font-medium capitalize transition-colors duration-150 ${
                            fitPreference === pref
                              ? "border-espresso bg-espresso text-alabaster"
                              : "border-hairline bg-alabaster text-espresso hover:border-espresso"
                          }`}
                        >
                          {pref}
                        </button>
                      ))}
                    </div>
                  </div>

                  {!isOutOfRange && (
                    <p className="text-xs leading-relaxed text-ink-secondary">
                      {liveMeasurement.fitNote}
                    </p>
                  )}
                </div>

                <div className="border-t border-hairline pt-5">
                  {renderResultAlertsAndActions(liveMeasurement)}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
