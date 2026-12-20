/**
 * Multimodal Fridge & Grocery Receipt Camera Scan modal allowing users to snap a live
 * camera photo, upload an image from disk, or test with the sample fridge photo so
 * Gemini detects ingredients and estimates days until spoilage automatically.
 */

import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Camera, Check, ImagePlus, Loader2, Trash2, Upload, X } from 'lucide-react';
import { APP_CONFIG } from '../config/appConfig';
import { scanPantryPhoto } from '../services/culinaryApiClient';
import type { PantrySource, ScannedIngredientCandidate } from '../types/kitchen';
import { logFunctionCall } from '../utils/structuredLogger';

interface FridgeReceiptScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImportCandidates: (items: ScannedIngredientCandidate[], source: PantrySource) => Promise<void>;
}

/**
 * Converts a File or Blob into a data URL string and MIME type.
 */
function readBlobAsDataUrl(blob: Blob): Promise<{ dataUrl: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve({
        dataUrl: String(reader.result || ''),
        mimeType: blob.type || 'image/jpeg',
      });
    };
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Renders the multimodal Fridge & Grocery Receipt Scanner modal with live camera capture,
 * file upload, sample fridge scan, and editable spoilage review before import.
 */
export function FridgeReceiptScannerModal({
  isOpen,
  onClose,
  onImportCandidates,
}: FridgeReceiptScannerModalProps) {
  const [scanMode, setScanMode] = useState<'fridge' | 'receipt'>('fridge');
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [detectedItems, setDetectedItems] = useState<ScannedIngredientCandidate[]>([]);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  /**
   * Stops any active webcam media tracks when closing the camera or modal.
   */
  const stopCameraStream = (): void => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setIsCameraActive(false);
  };

  useEffect(() => {
    if (!isOpen) {
      stopCameraStream();
    }
    return () => {
      stopCameraStream();
    };
  }, [isOpen]);

  if (!isOpen) {
    return null;
  }

  /**
   * Requests browser camera access for snapping an open fridge or grocery receipt photo.
   */
  const handleStartLiveCamera = async (): Promise<void> => {
    setErrorMsg('');
    logFunctionCall({
      functionName: 'FridgeReceiptScannerModal.handleStartLiveCamera',
      moduleName: 'FridgeReceiptScannerModal',
      inputSummary: { scanMode },
      status: 'started',
    });
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setIsCameraActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      });
    } catch (error) {
      const msg =
        error instanceof Error
          ? error.message
          : 'Camera permission unavailable. Upload a photo instead.';
      setErrorMsg(`Live camera unavailable (${msg}). You can upload a photo or run the sample fridge scan.`);
    }
  };

  /**
   * Sends a base64 image payload to Gemini multimodal AI and populates detected items.
   */
  const runGeminiImageScan = async (dataUrl: string, mimeType: string): Promise<void> => {
    setIsScanning(true);
    setErrorMsg('');
    setPreviewUrl(dataUrl);
    try {
      const results = await scanPantryPhoto({
        base64Data: dataUrl,
        mimeType,
        scanMode,
      });
      setDetectedItems(results);
      if (results.length === 0) {
        setErrorMsg('No edible food items were detected in that photo. Try a clearer angle.');
      }
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : 'Image scan failed.');
    } finally {
      setIsScanning(false);
    }
  };

  /**
   * Captures the current video frame from the live webcam feed and runs Gemini detection.
   */
  const handleSnapFrame = async (): Promise<void> => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 960;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
    stopCameraStream();
    await runGeminiImageScan(dataUrl, 'image/jpeg');
  };

  /**
   * Handles user file selection from disk or mobile camera roll.
   */
  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = event.target.files?.[0];
    if (!file) return;
    stopCameraStream();
    try {
      const { dataUrl, mimeType } = await readBlobAsDataUrl(file);
      await runGeminiImageScan(dataUrl, mimeType);
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : 'Failed to load selected photo.');
    }
  };

  /**
   * Fetches the built-in refrigerator showcase image and runs a real multimodal Gemini scan.
   */
  const handleScanSampleFridgePhoto = async (): Promise<void> => {
    stopCameraStream();
    setScanMode('fridge');
    setErrorMsg('');
    setIsScanning(true);
    try {
      const resp = await fetch(APP_CONFIG.ASSETS.FRIDGE_SCAN);
      const blob = await resp.blob();
      const { dataUrl, mimeType } = await readBlobAsDataUrl(blob);
      await runGeminiImageScan(dataUrl, mimeType || 'image/jpeg');
    } catch (error) {
      setIsScanning(false);
      setErrorMsg(error instanceof Error ? error.message : 'Could not load sample fridge photo.');
    }
  };

  /**
   * Updates spoilage days on a detected candidate before adding to pantry.
   */
  const handleAdjustCandidateDays = (idx: number, delta: number): void => {
    setDetectedItems((prev) =>
      prev.map((item, i) =>
        i === idx
          ? { ...item, daysUntilExpiry: Math.max(0, Math.min(180, item.daysUntilExpiry + delta)) }
          : item
      )
    );
  };

  /**
   * Imports all confirmed detected ingredients into the user's pantry inventory.
   */
  const handleConfirmImport = async (): Promise<void> => {
    if (detectedItems.length === 0) return;
    setIsSaving(true);
    try {
      const source: PantrySource = scanMode === 'receipt' ? 'receipt' : 'camera';
      await onImportCandidates(detectedItems, source);
      setDetectedItems([]);
      setPreviewUrl('');
      onClose();
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : 'Could not save scanned items.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="scanner-modal-title"
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="bg-white border border-slate-200 rounded-xl max-w-3xl w-full p-6 my-8">
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <h2 id="scanner-modal-title" className="font-display text-xl font-bold text-slate-900">
              Multimodal Fridge &amp; Receipt Scanner
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Snap or upload an open fridge, kitchen counter, or grocery receipt photo to detect
              ingredients and spoilage timelines automatically.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close scanner"
            className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Selector */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setScanMode('fridge')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                scanMode === 'fridge'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Fridge / Counter Photo
            </button>
            <button
              type="button"
              onClick={() => setScanMode('receipt')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                scanMode === 'receipt'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Grocery Receipt
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleStartLiveCamera}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5" />
              Use Live Camera
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              Upload Photo
            </button>

            <button
              type="button"
              disabled={isScanning}
              onClick={handleScanSampleFridgePhoto}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ImagePlus className="w-3.5 h-3.5" />
              Try Sample Fridge Photo
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>
        </div>

        {errorMsg && (
          <div className="mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
            {errorMsg}
          </div>
        )}

        {/* Live Camera Feed */}
        {isCameraActive && (
          <div className="mt-5 rounded-xl overflow-hidden border border-slate-200 bg-slate-950 relative">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="w-full max-h-72 object-cover"
            />
            <div className="p-3 bg-slate-900 flex items-center justify-between">
              <span className="text-xs text-slate-300">
                Frame your {scanMode === 'receipt' ? 'grocery receipt' : 'fridge shelf'} clearly
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={stopCameraStream}
                  className="px-3 py-1.5 text-xs font-medium text-slate-200 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSnapFrame}
                  className="px-4 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
                >
                  Capture &amp; Analyze
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Preview & Loading State */}
        {isScanning && (
          <div className="mt-6 py-10 border border-slate-200 rounded-xl bg-slate-50 flex flex-col items-center justify-center text-center px-4">
            <Loader2 className="w-6 h-6 text-emerald-700 animate-spin mb-2.5" />
            <p className="text-sm font-semibold text-slate-900">
              Detecting ingredients and estimating spoilage days...
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Analyzing visual freshness, quantities, and grocery value
            </p>
          </div>
        )}

        {/* Detected Results Table */}
        {!isScanning && detectedItems.length > 0 && (
          <div className="mt-5">
            <div className="flex items-center justify-between mb-3">
              <p className="text-xs font-semibold text-slate-700">
                Detected {detectedItems.length} edible item{detectedItems.length === 1 ? '' : 's'} ·
                Review spoilage estimates before adding
              </p>
              {previewUrl && (
                <span className="text-xs text-slate-500">
                  Source: {scanMode === 'receipt' ? 'Receipt OCR' : 'Fridge Vision'}
                </span>
              )}
            </div>

            <div className="border border-slate-200 rounded-lg divide-y divide-slate-200 max-h-64 overflow-y-auto">
              {detectedItems.map((item, idx) => (
                <div
                  key={`${item.name}_${idx}`}
                  className="flex items-center justify-between gap-4 px-4 py-2.5 text-sm"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900 truncate">{item.name}</p>
                    <p className="text-xs text-slate-500 font-mono-tabular">
                      {item.quantityLabel} · {item.category} · {item.estimatedGrams}g · $
                      {(item.estimatedCostCents / 100).toFixed(2)}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleAdjustCandidateDays(idx, -1)}
                      className="px-2 py-1 text-xs bg-slate-100 hover:bg-slate-200 rounded text-slate-700 font-mono-tabular cursor-pointer"
                    >
                      -1d
                    </button>
                    <span className="text-xs font-mono-tabular text-slate-800 w-16 text-center">
                      {item.daysUntilExpiry}d left
                    </span>
                    <button
                      type="button"
                      onClick={() => handleAdjustCandidateDays(idx, 1)}
                      className="px-2 py-1 text-xs bg-slate-100 hover:bg-slate-200 rounded text-slate-700 font-mono-tabular cursor-pointer"
                    >
                      +1d
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove ${item.name}`}
                      onClick={() =>
                        setDetectedItems((prev) => prev.filter((_, index) => index !== idx))
                      }
                      className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-5 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setDetectedItems([])}
                className="px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Clear Scan
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={handleConfirmImport}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                {isSaving
                  ? 'Adding to Pantry...'
                  : `Add ${detectedItems.length} Items to Pantry`}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
