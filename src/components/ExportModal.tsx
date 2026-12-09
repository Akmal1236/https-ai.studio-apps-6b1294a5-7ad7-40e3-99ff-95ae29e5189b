import React, { useState } from 'react';
import { Download, Printer, X } from 'lucide-react';
import { Language, StudioDocument } from '../types/studio';
import { compositeDocumentToCanvas } from '../engine/compositor';

interface Props {
  open: boolean;
  onClose: () => void;
  doc: StudioDocument;
  lang: Language;
  onOpenPrint4R: () => void;
}

export const ExportModal: React.FC<Props> = ({ open, onClose, doc, lang, onOpenPrint4R }) => {
  const [format, setFormat] = useState<'png' | 'jpeg' | 'webp'>('png');
  const [quality, setQuality] = useState(96);
  const [scale, setScale] = useState<1 | 2>(1);
  const [transparentBg, setTransparentBg] = useState(false);

  if (!open) return null;

  const handleDownload = () => {
    const baseCanvas = document.createElement('canvas');
    compositeDocumentToCanvas(doc, baseCanvas, { transparentBg: format === 'png' && transparentBg });

    const outW = Math.round(doc.width * scale);
    const outH = Math.round(doc.height * scale);
    const outCanvas = document.createElement('canvas');
    outCanvas.width = outW;
    outCanvas.height = outH;
    const ctx = outCanvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    if (format === 'jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, outW, outH);
    }
    ctx.drawImage(baseCanvas, 0, 0, outW, outH);

    const mime = format === 'png' ? 'image/png' : format === 'webp' ? 'image/webp' : 'image/jpeg';
    const dataUrl = outCanvas.toDataURL(mime, quality / 100);
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `${doc.name.replace(/\s+/g, '_').toLowerCase()}_${outW}x${outH}.${format}`;
    a.click();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl bg-[#15181e] border border-white/10 p-5 shadow-2xl">
        <div className="flex items-center justify-between pb-3 border-b border-white/10">
          <h3 className="text-base font-semibold text-white">
            {lang === 'bn' ? 'ফটো এক্সপোর্ট করুন' : 'Export Studio Image'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          <div className="flex items-center justify-between text-xs text-slate-400 font-mono-num">
            <span>{lang === 'bn' ? 'আউটপুট রেজোলিউশন' : 'Output Dimensions'}</span>
            <span className="text-slate-200">
              {Math.round(doc.width * scale)} × {Math.round(doc.height * scale)} px · {doc.dpi} DPI
            </span>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-2">
              {lang === 'bn' ? 'ফাইল ফরম্যাট' : 'Format'}
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(['png', 'jpeg', 'webp'] as const).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setFormat(fmt)}
                  className={`py-2.5 rounded-xl text-xs font-semibold uppercase transition-colors border ${
                    format === fmt
                      ? 'bg-amber-500 text-slate-950 border-amber-400'
                      : 'bg-[#1c2028] text-slate-300 border-white/10 hover:bg-white/10'
                  }`}
                >
                  {fmt}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-2">
              {lang === 'bn' ? 'রেজোলিউশন স্কেল' : 'Resolution Scale'}
            </label>
            <div className="grid grid-cols-2 gap-2">
              {([1, 2] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setScale(s)}
                  className={`py-2 rounded-xl text-xs font-medium transition-colors border font-mono-num ${
                    scale === s
                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/50'
                      : 'bg-[#1c2028] text-slate-300 border-white/10'
                  }`}
                >
                  {s}x ({Math.round(doc.width * s)}×{Math.round(doc.height * s)})
                </button>
              ))}
            </div>
          </div>

          {format !== 'png' && (
            <div>
              <div className="flex justify-between text-xs text-slate-300 mb-1.5">
                <span>{lang === 'bn' ? 'কোয়ালিটি' : 'Quality'}</span>
                <span className="font-mono-num text-amber-300">{quality}%</span>
              </div>
              <input
                type="range"
                min={50}
                max={100}
                value={quality}
                onChange={(e) => setQuality(Number(e.target.value))}
                className="w-full studio-range"
              />
            </div>
          )}

          {format === 'png' && (
            <label className="flex items-center justify-between py-2 px-3 rounded-xl bg-[#1c2028] border border-white/10 cursor-pointer">
              <span className="text-xs text-slate-200">
                {lang === 'bn' ? 'স্বচ্ছ (Transparent) ব্যাকগ্রাউন্ড রাখুন' : 'Keep Transparent Background'}
              </span>
              <input
                type="checkbox"
                checked={transparentBg}
                onChange={(e) => setTransparentBg(e.target.checked)}
                className="accent-amber-500 w-4 h-4"
              />
            </label>
          )}

          <div className="pt-2 flex flex-col gap-2">
            <button
              type="button"
              onClick={handleDownload}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-amber-500 py-3 text-sm font-semibold text-slate-950 hover:bg-amber-400 transition-colors"
            >
              <Download className="w-4 h-4" />
              <span>{lang === 'bn' ? 'ডিভাইসে সেভ করুন' : 'Download Image'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenPrint4R();
              }}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#1c2028] border border-white/10 py-2.5 text-xs font-medium text-slate-200 hover:bg-white/10 transition-colors"
            >
              <Printer className="w-4 h-4 text-amber-400" />
              <span>{lang === 'bn' ? '4R পেজে ৯টি ফটো প্রিন্ট শীটে যান' : 'Open 4R 9-Photo Print Sheet'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
