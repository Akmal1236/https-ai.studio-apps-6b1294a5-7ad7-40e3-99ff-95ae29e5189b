import React, { useEffect, useRef, useState } from 'react';
import { Camera, RefreshCw, Smartphone, Sparkles, X } from 'lucide-react';
import { Language } from '../types/studio';
import { fileToNormalizedDataUrl } from '../utils/storage';

interface CaptureOptions {
  autoSmooth: boolean;
}

interface Props {
  open: boolean;
  onClose: () => void;
  onCapture: (dataUrl: string, width: number, height: number, options?: CaptureOptions) => void;
  lang: Language;
}

export const CameraModal: React.FC<Props> = ({ open, onClose, onCapture, lang }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const nativeCamInputRef = useRef<HTMLInputElement | null>(null);

  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('environment');
  const [autoSmooth, setAutoSmooth] = useState(true);
  const [showGuide, setShowGuide] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;

    const startCamera = async () => {
      setError(null);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        setError(
          lang === 'bn'
            ? 'সরাসরি লাইভ ক্যামেরা পাওয়া যায়নি—নিচের "ফোনের ক্যামেরা" বাটনে চাপুন।'
            : 'Live browser camera unavailable — tap "Phone Camera" below.'
        );
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode, width: { ideal: 1440 }, height: { ideal: 1920 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      } catch {
        setError(
          lang === 'bn'
            ? 'ব্রাউজারে ক্যামেরা অনুমতি পাওয়া যায়নি। নিচের "ফোনের ক্যামেরা" বাটন দিয়ে সরাসরি ছবি তুলুন।'
            : 'Camera permission unavailable. Use the "Phone Camera" button below to snap directly.'
        );
      }
    };

    startCamera();

    return () => {
      cancelled = true;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [open, facingMode, lang]);

  if (!open) return null;

  const handleSnap = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d')!;
    if (facingMode === 'user') {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0);
    onCapture(canvas.toDataURL('image/jpeg', 0.96), canvas.width, canvas.height, { autoSmooth });
    onClose();
  };

  const handleNativeCameraFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const { dataUrl, width, height } = await fileToNormalizedDataUrl(file, 2400);
    onCapture(dataUrl, width, height, { autoSmooth });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-3 sm:p-4">
      <div className="w-full max-w-md rounded-2xl bg-[#15181e] border border-white/10 overflow-hidden shadow-2xl">
        {/* Hidden Native Mobile Camera Capture Input */}
        <input
          ref={nativeCamInputRef}
          type="file"
          accept="image/*"
          capture={facingMode}
          className="hidden"
          onChange={handleNativeCameraFile}
        />

        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
          <h3 className="text-sm font-semibold text-white">
            {lang === 'bn' ? 'মোবাইল ও স্টুডিও ক্যামেরা' : 'Mobile & Studio Camera'}
          </h3>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowGuide((g) => !g)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border ${
                showGuide
                  ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                  : 'bg-white/5 border-white/10 text-slate-300'
              }`}
            >
              {lang === 'bn' ? 'গাইড' : 'Guide'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="relative bg-black aspect-[3/4] flex items-center justify-center overflow-hidden">
          {error ? (
            <div className="px-6 text-center space-y-4">
              <p className="text-sm text-slate-300 leading-relaxed">{error}</p>
              <button
                type="button"
                onClick={() => nativeCamInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-amber-500 text-sm font-semibold text-slate-950 hover:bg-amber-400 min-h-[48px]"
              >
                <Smartphone className="w-4 h-4" />
                <span>{lang === 'bn' ? 'ফোনের ক্যামেরা খুলুন' : 'Open Phone Camera'}</span>
              </button>
            </div>
          ) : (
            <>
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className={`w-full h-full object-cover ${facingMode === 'user' ? '-scale-x-100' : ''}`}
              />
              {showGuide && (
                <svg
                  viewBox="0 0 350 450"
                  className="pointer-events-none absolute inset-0 w-full h-full opacity-70"
                >
                  <rect x="25" y="20" width="300" height="410" fill="none" stroke="#f59e0b" strokeWidth="1.5" strokeDasharray="6 6" />
                  <ellipse cx="175" cy="180" rx="74" ry="96" fill="none" stroke="#f8fafc" strokeWidth="1.5" strokeDasharray="5 5" />
                  <line x1="175" y1="20" x2="175" y2="430" stroke="#f59e0b" strokeWidth="1" strokeDasharray="4 4" opacity="0.6" />
                  <line x1="60" y1="168" x2="290" y2="168" stroke="#38bdf8" strokeWidth="1" strokeDasharray="4 4" />
                </svg>
              )}
            </>
          )}
        </div>

        {/* Immediate Auto Smooth Toggle Row */}
        <div className="px-4 py-2.5 bg-[#12151b] border-t border-white/10 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setAutoSmooth((s) => !s)}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              autoSmooth
                ? 'bg-emerald-500/20 border border-emerald-500/40 text-emerald-300'
                : 'bg-white/5 border border-white/10 text-slate-300'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>
              {autoSmooth
                ? lang === 'bn'
                  ? 'তুললেই অটো স্মুথ (চালু)'
                  : 'Instant Auto Smooth (On)'
                : lang === 'bn'
                ? 'অটো স্মুথ বন্ধ'
                : 'Auto Smooth Off'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => nativeCamInputRef.current?.click()}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 text-xs text-slate-200 hover:bg-white/15 whitespace-nowrap"
          >
            <Smartphone className="w-3.5 h-3.5 text-amber-400" />
            <span>{lang === 'bn' ? 'ফোনের ক্যামেরা' : 'Phone Cam'}</span>
          </button>
        </div>

        {/* Capture Controls */}
        <div className="flex items-center justify-between gap-2 px-4 py-3.5 bg-[#15181e]">
          <button
            type="button"
            onClick={() => setFacingMode((m) => (m === 'user' ? 'environment' : 'user'))}
            className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-[#1c2028] border border-white/10 text-xs font-medium text-slate-200 hover:bg-white/10 min-h-[44px]"
          >
            <RefreshCw className="w-4 h-4" />
            <span>
              {facingMode === 'environment'
                ? lang === 'bn'
                  ? 'সেলফি ক্যামেরা'
                  : 'Front Cam'
                : lang === 'bn'
                ? 'ব্যাক ক্যামেরা'
                : 'Back Cam'}
            </span>
          </button>

          <button
            type="button"
            disabled={!!error}
            onClick={handleSnap}
            className="flex-1 flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500 text-sm font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-40 min-h-[44px]"
          >
            <Camera className="w-4 h-4" />
            <span>{lang === 'bn' ? 'ছবি তুলুন ও স্মুথ করুন' : 'Capture & Smooth'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
