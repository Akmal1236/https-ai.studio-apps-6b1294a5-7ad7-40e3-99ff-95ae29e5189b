import React, { useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronRight,
  Crop,
  Eraser,
  FolderOpen,
  Grid,
  Paintbrush,
  RotateCcw,
  Scissors,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { STRINGS } from '../../i18n/strings';
import { BgRemovalMode } from '../../engine/pixelEngine';
import {
  ColorAdjustments,
  DEFAULT_PHOTO_BORDER,
  Language,
  PhotoBorderConfig,
  StudioDocument,
  StudioLayer,
} from '../../types/studio';

interface Props {
  doc: StudioDocument;
  activeLayer: StudioLayer | undefined;
  lang: Language;
  isOnline: boolean;
  bgEngine: 'ai' | 'offline';
  setBgEngine: (engine: 'ai' | 'offline') => void;
  bgSensitivity: number;
  setBgSensitivity: (v: number) => void;
  bgFeather: number;
  setBgFeather: (v: number) => void;
  bgTightness: number;
  setBgTightness: (v: number) => void;
  bgMode: BgRemovalMode;
  setBgMode: (m: BgRemovalMode) => void;
  isProcessingBg: boolean;
  bgError: string | null;
  onRemoveBg: (forceOffline?: boolean) => void;
  onRestoreOriginalBg: () => void;
  onActivateRefineMask: (mode: 'reveal' | 'hide') => void;
  onSetBackdropColor: (color: string) => void;
  onUpdatePhotoBorder: (patch: Partial<PhotoBorderConfig>, commit?: boolean) => void;
  onApplyPassportPreset: (presetId: 'passport-3.5x4.5-in' | 'passport-35x45-mm' | 'passport-2x2-in') => void;
  onTogglePassportGuide: () => void;
  onUpdateLayer: (id: string, patch: Partial<StudioLayer>, commit?: boolean) => void;
  onAutoSkinSmooth: () => void;
  hasAiMarks: boolean;
  onActivateAiBrush: () => void;
  onApplyAiRemoval: () => void;
  onClearAiMarks: () => void;
  onGoToPagePrint: () => void;
  onOpenCamera: () => void;
  onOpenPhoto: () => void;
  autoSmoothOnImport: boolean;
  setAutoSmoothOnImport: (v: boolean) => void;
}

const STUDIO_BACKDROPS = [
  { color: 'transparent', labelBn: 'স্বচ্ছ', labelEn: 'Clear' },
  { color: '#ffffff', labelBn: 'সাদা', labelEn: 'White' },
  { color: '#3b82f6', labelBn: 'নীল', labelEn: 'Sky Blue' },
  { color: '#1d4ed8', labelBn: 'রয়্যাল', labelEn: 'Royal' },
  { color: '#e2e8f0', labelBn: 'ধূসর', labelEn: 'Gray' },
];

export const QuickStudioPanel: React.FC<Props> = ({
  doc,
  activeLayer,
  lang,
  isOnline,
  bgEngine,
  setBgEngine,
  bgSensitivity,
  setBgSensitivity,
  bgFeather,
  setBgFeather,
  bgTightness,
  setBgTightness,
  bgMode,
  setBgMode,
  isProcessingBg,
  bgError,
  onRemoveBg,
  onRestoreOriginalBg,
  onActivateRefineMask,
  onSetBackdropColor,
  onUpdatePhotoBorder,
  onApplyPassportPreset,
  onTogglePassportGuide,
  onUpdateLayer,
  onAutoSkinSmooth,
  hasAiMarks,
  onActivateAiBrush,
  onApplyAiRemoval,
  onClearAiMarks,
  onGoToPagePrint,
  onOpenCamera,
  onOpenPhoto,
  autoSmoothOnImport,
  setAutoSmoothOnImport,
}) => {
  const t = STRINGS[lang];
  const [showBgAdvanced, setShowBgAdvanced] = useState(false);

  const usingAi = bgEngine === 'ai' && isOnline;
  const skinSmooth = activeLayer?.adjustments.skinSmooth ?? 0;
  const skinGlow = activeLayer?.adjustments.skinGlow ?? 0;
  const photoBorder = doc.photoBorder ?? DEFAULT_PHOTO_BORDER;

  const setAdj = (patch: Partial<ColorAdjustments>, commit = false) => {
    if (!activeLayer) return;
    onUpdateLayer(activeLayer.id, { adjustments: { ...activeLayer.adjustments, ...patch } }, commit);
  };

  return (
    <div className="space-y-4">
      {/* Top 1-Tap Mobile Camera + Open Photo + Instant Smooth Toggle */}
      <section className="p-3 rounded-xl bg-[#1c2028] border border-white/10 space-y-2.5">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onOpenCamera}
            className="flex items-center justify-center gap-2 rounded-xl bg-amber-500 py-2.5 px-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 min-h-[44px] whitespace-nowrap"
          >
            <Camera className="w-4 h-4 shrink-0" />
            <span>{lang === 'bn' ? 'মোবাইল ক্যামেরা' : 'Camera'}</span>
          </button>
          <button
            type="button"
            onClick={onOpenPhoto}
            className="flex items-center justify-center gap-2 rounded-xl bg-white/10 py-2.5 px-2 text-xs font-medium text-white hover:bg-white/15 min-h-[44px] whitespace-nowrap"
          >
            <FolderOpen className="w-4 h-4 text-amber-400 shrink-0" />
            <span>{lang === 'bn' ? 'গ্যালারি থেকে ছবি' : 'Open Photo'}</span>
          </button>
        </div>

        <label className="flex items-center justify-between gap-2 pt-1 border-t border-white/10 cursor-pointer">
          <span className="text-[11px] text-slate-200">
            {lang === 'bn' ? 'ছবি তুললে/খুললে সঙ্গে সঙ্গে স্মুথ হবে' : 'Auto Smooth on Capture / Open'}
          </span>
          <input
            type="checkbox"
            checked={autoSmoothOnImport}
            onChange={(e) => setAutoSmoothOnImport(e.target.checked)}
            className="accent-amber-500 w-4 h-4"
          />
        </label>
      </section>

      {/* 1. 1-Click Background Removal & Studio Backdrop */}
      <section className="p-3.5 rounded-xl bg-[#1c2028] border border-white/10 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold text-white">
            {lang === 'bn' ? '১. ব্যাকগ্রাউন্ড ও রঙ পরিবর্তন' : '1. Background & Backdrop'}
          </h3>
          {activeLayer?.originalImageDataUrl && (
            <button
              type="button"
              onClick={onRestoreOriginalBg}
              className="flex items-center gap-1 text-[11px] text-amber-400 hover:underline whitespace-nowrap"
            >
              <RotateCcw className="w-3 h-3" />
              <span>{lang === 'bn' ? 'আসল ছবি' : 'Restore'}</span>
            </button>
          )}
        </div>

        <button
          type="button"
          disabled={isProcessingBg}
          onClick={() => onRemoveBg(!usingAi)}
          className="w-full flex items-center justify-center gap-2 rounded-xl bg-amber-500 py-2.5 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50 transition-colors min-h-[44px]"
        >
          {usingAi ? <Sparkles className="w-4 h-4" /> : <Scissors className="w-4 h-4" />}
          <span>
            {isProcessingBg
              ? lang === 'bn'
                ? 'প্রসেস হচ্ছে...'
                : 'Removing...'
              : usingAi
              ? lang === 'bn'
                ? 'ব্যাকগ্রাউন্ড রিমুভ করুন (AI)'
                : 'Remove Background (AI)'
              : t.autoRemoveBg}
          </span>
        </button>

        {bgError && (
          <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-[11px] text-rose-200 space-y-2">
            <div className="leading-relaxed">{bgError}</div>
            <button
              type="button"
              onClick={() => {
                setBgEngine('offline');
                onRemoveBg(true);
              }}
              className="w-full py-1.5 rounded-lg bg-white/10 text-slate-100 font-medium hover:bg-white/15"
            >
              {lang === 'bn' ? 'অফলাইন রিমুভ ব্যবহার করুন' : 'Use Offline Removal'}
            </button>
          </div>
        )}

        {/* Quick Backdrop Swatches */}
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <span className="text-[11px] text-slate-300 whitespace-nowrap">
            {lang === 'bn' ? 'পেছনের রঙ:' : 'Backdrop:'}
          </span>
          <div className="flex items-center gap-1.5">
            {STUDIO_BACKDROPS.map((b) => {
              const active = doc.passportBgColor === b.color;
              return (
                <button
                  key={b.color}
                  type="button"
                  onClick={() => onSetBackdropColor(b.color)}
                  title={lang === 'bn' ? b.labelBn : b.labelEn}
                  className={`w-7 h-7 rounded-lg border transition-transform ${
                    b.color === 'transparent' ? 'studio-checkerboard' : ''
                  } ${active ? 'border-amber-400 ring-2 ring-amber-400/50 scale-105' : 'border-white/25'}`}
                  style={b.color !== 'transparent' ? { backgroundColor: b.color } : undefined}
                />
              );
            })}
            <input
              type="color"
              value={doc.passportBgColor.startsWith('#') ? doc.passportBgColor : '#ffffff'}
              onChange={(e) => onSetBackdropColor(e.target.value)}
              className="w-7 h-7 rounded-lg bg-transparent border border-white/20 cursor-pointer p-0"
              title={lang === 'bn' ? 'নিজের পছন্দের রঙ' : 'Custom color'}
            />
          </div>
        </div>

        {/* Collapsible Edge & Engine Refinement */}
        <button
          type="button"
          onClick={() => setShowBgAdvanced((v) => !v)}
          className="w-full flex items-center justify-between pt-2 border-t border-white/10 text-[11px] text-slate-400 hover:text-slate-200"
        >
          <span className="flex items-center gap-1.5">
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>{lang === 'bn' ? 'সূক্ষ্ম ক্লিপিং সেটিংস ও ব্রাশ' : 'Fine Edge Settings & Brush'}</span>
          </span>
          {showBgAdvanced ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
        </button>

        {showBgAdvanced && (
          <div className="space-y-3 pt-1">
            <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#111419] border border-white/10">
              <button
                type="button"
                disabled={!isOnline}
                onClick={() => setBgEngine('ai')}
                className={`py-1.5 rounded text-[11px] font-medium disabled:opacity-45 ${
                  usingAi ? 'bg-amber-500 text-slate-950 font-semibold' : 'text-slate-300'
                }`}
              >
                {lang === 'bn' ? 'AI ক্লিপিং' : 'AI Mode'}
              </button>
              <button
                type="button"
                onClick={() => setBgEngine('offline')}
                className={`py-1.5 rounded text-[11px] font-medium ${
                  !usingAi ? 'bg-amber-500 text-slate-950 font-semibold' : 'text-slate-300'
                }`}
              >
                {lang === 'bn' ? 'অফলাইন মোড' : 'Offline'}
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#111419] border border-white/10">
              {(
                [
                  { id: 'auto', bn: 'অটো', en: 'Auto' },
                  { id: 'portrait', bn: 'পোর্ট্রেট', en: 'Portrait' },
                  { id: 'studio', bn: 'স্টুডিও', en: 'Studio' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setBgMode(m.id)}
                  className={`py-1 rounded text-[11px] ${
                    bgMode === m.id ? 'bg-white/15 text-amber-300 font-semibold' : 'text-slate-300'
                  }`}
                >
                  {lang === 'bn' ? m.bn : m.en}
                </button>
              ))}
            </div>

            <div>
              <div className="flex justify-between text-[11px] text-slate-300 mb-1">
                <span>{t.bgSensitivity}</span>
                <span className="font-mono-num text-amber-300">{bgSensitivity}</span>
              </div>
              <input
                type="range"
                min={15}
                max={85}
                value={bgSensitivity}
                onChange={(e) => setBgSensitivity(Number(e.target.value))}
                className="w-full studio-range"
              />
            </div>

            <div>
              <div className="flex justify-between text-[11px] text-slate-300 mb-1">
                <span>{lang === 'bn' ? 'এজ স্মুথনেস' : 'Edge Feather'}</span>
                <span className="font-mono-num text-amber-300">{bgFeather}px</span>
              </div>
              <input
                type="range"
                min={0}
                max={8}
                value={bgFeather}
                onChange={(e) => setBgFeather(Number(e.target.value))}
                className="w-full studio-range"
              />
            </div>

            <div>
              <div className="flex justify-between text-[11px] text-slate-300 mb-1">
                <span>{lang === 'bn' ? 'হ্যালো রিমুভ (Tightness)' : 'Tightness'}</span>
                <span className="font-mono-num text-amber-300">{bgTightness}</span>
              </div>
              <input
                type="range"
                min={-15}
                max={15}
                value={bgTightness}
                onChange={(e) => setBgTightness(Number(e.target.value))}
                className="w-full studio-range"
              />
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => onActivateRefineMask('hide')}
                className="flex items-center justify-center gap-1 py-2 rounded-lg bg-[#111419] border border-white/10 text-[11px] text-slate-200 hover:bg-white/10"
              >
                <Eraser className="w-3.5 h-3.5 text-rose-400" />
                <span>{lang === 'bn' ? 'বাড়তি মুছুন' : 'Erase Edge'}</span>
              </button>
              <button
                type="button"
                onClick={() => onActivateRefineMask('reveal')}
                className="flex items-center justify-center gap-1 py-2 rounded-lg bg-[#111419] border border-white/10 text-[11px] text-slate-200 hover:bg-white/10"
              >
                <Paintbrush className="w-3.5 h-3.5 text-emerald-400" />
                <span>{lang === 'bn' ? 'ফিরিয়ে আনুন' : 'Restore'}</span>
              </button>
            </div>
          </div>
        )}
      </section>

      {/* 2. 1-Click Auto Skin Smooth */}
      {activeLayer && (
        <section className="p-3.5 rounded-xl bg-[#1c2028] border border-white/10 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-white">
              {lang === 'bn' ? '২. ফেস স্মুথ ও উজ্জ্বলতা' : '2. Auto Skin & Face Glow'}
            </h3>
            {skinSmooth > 0 && (
              <span className="text-[11px] font-mono-num text-amber-300">{skinSmooth}%</span>
            )}
          </div>

          <button
            type="button"
            onClick={onAutoSkinSmooth}
            className={`w-full flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-semibold transition-colors min-h-[44px] ${
              skinSmooth > 0
                ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                : 'bg-white/10 text-slate-100 hover:bg-white/15'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            <span>
              {skinSmooth > 0
                ? lang === 'bn'
                  ? 'অটো স্কিন স্মুথ চালু আছে (বন্ধ করুন)'
                  : 'Skin Smooth Active (Turn Off)'
                : lang === 'bn'
                ? '১-ক্লিকে অটো স্কিন স্মুথ করুন'
                : 'Auto Smooth Skin (1-Click)'}
            </span>
          </button>

          <div className="grid grid-cols-2 gap-2.5 pt-0.5">
            <div>
              <div className="flex justify-between text-[11px] text-slate-300 mb-1">
                <span>{lang === 'bn' ? 'স্মুথ' : 'Smooth'}</span>
                <span className="font-mono-num text-amber-300">{skinSmooth}</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={skinSmooth}
                onChange={(e) => setAdj({ skinSmooth: Number(e.target.value) })}
                onPointerUp={() => setAdj({}, true)}
                className="w-full studio-range"
              />
            </div>
            <div>
              <div className="flex justify-between text-[11px] text-slate-300 mb-1">
                <span>{lang === 'bn' ? 'উজ্জ্বলতা' : 'Glow'}</span>
                <span className="font-mono-num text-amber-300">{skinGlow}</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={skinGlow}
                onChange={(e) => setAdj({ skinGlow: Number(e.target.value) })}
                onPointerUp={() => setAdj({}, true)}
                className="w-full studio-range"
              />
            </div>
          </div>
        </section>
      )}

      {/* 3. 1-Click Passport Framing & Direct Page Print */}
      <section className="p-3.5 rounded-xl bg-[#1c2028] border border-white/10 space-y-2.5">
        <h3 className="text-xs font-semibold text-white">
          {lang === 'bn' ? '৩. পাসপোর্ট ও পেজ প্রিন্ট' : '3. Passport & Page Print'}
        </h3>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => onApplyPassportPreset('passport-3.5x4.5-in')}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-white/10 py-2.5 px-2 text-xs font-medium text-slate-100 hover:bg-white/15 min-h-[44px] whitespace-nowrap"
          >
            <Crop className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>{lang === 'bn' ? '৩.৫×৪.৫ পাসপোর্ট' : '3.5×4.5" Frame'}</span>
          </button>

          <button
            type="button"
            onClick={onGoToPagePrint}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-amber-500/20 border border-amber-500/40 py-2.5 px-2 text-xs font-semibold text-amber-300 hover:bg-amber-500/30 min-h-[44px] whitespace-nowrap"
          >
            <Grid className="w-3.5 h-3.5 shrink-0" />
            <span>{lang === 'bn' ? 'পেজে সাজান →' : 'Page Sheet →'}</span>
          </button>
        </div>

        <label className="flex items-center justify-between pt-1 cursor-pointer">
          <span className="text-xs text-slate-300">{t.passportGuide}</span>
          <input
            type="checkbox"
            checked={doc.passportGuideEnabled}
            onChange={onTogglePassportGuide}
            className="accent-amber-500 w-4 h-4"
          />
        </label>
      </section>

      {/* 4. Photo Border & Frame */}
      <section className="p-3.5 rounded-xl bg-[#1c2028] border border-white/10 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold text-white">
            {lang === 'bn' ? '৪. ছবির বর্ডার ও ফ্রেম' : '4. Photo Border & Frame'}
          </h3>
          <button
            type="button"
            onClick={() => onUpdatePhotoBorder({ enabled: !photoBorder.enabled }, true)}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
              photoBorder.enabled
                ? 'bg-amber-500 text-slate-950'
                : 'bg-white/10 text-slate-300 hover:bg-white/15'
            }`}
          >
            {photoBorder.enabled ? (lang === 'bn' ? 'চালু আছে' : 'On') : lang === 'bn' ? 'চালু করুন' : 'Off'}
          </button>
        </div>

        {/* 4 Border Styles */}
        <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-[#111419] border border-white/10">
          {(
            [
              { id: 'solid', bn: 'সাধারণ', en: 'Solid' },
              { id: 'double', bn: 'ডাবল', en: 'Double' },
              { id: 'polaroid', bn: 'পোলারয়েড', en: 'Polaroid' },
              { id: 'rounded', bn: 'রাউন্ড', en: 'Round' },
            ] as const
          ).map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => onUpdatePhotoBorder({ enabled: true, style: st.id }, true)}
              className={`py-1.5 rounded text-[11px] transition-colors whitespace-nowrap ${
                photoBorder.enabled && photoBorder.style === st.id
                  ? 'bg-amber-500 text-slate-950 font-semibold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {lang === 'bn' ? st.bn : st.en}
            </button>
          ))}
        </div>

        {/* Border Color Swatches & Thickness */}
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] text-slate-300">{lang === 'bn' ? 'বর্ডার রঙ:' : 'Color:'}</span>
          <div className="flex items-center gap-1.5">
            {['#ffffff', '#0f172a', '#f59e0b', '#cbd5e1', '#1d4ed8'].map((bc) => (
              <button
                key={bc}
                type="button"
                onClick={() => onUpdatePhotoBorder({ enabled: true, color: bc }, true)}
                className={`w-6 h-6 rounded-md border ${
                  photoBorder.enabled && photoBorder.color === bc
                    ? 'border-amber-400 ring-2 ring-amber-400/50'
                    : 'border-white/25'
                }`}
                style={{ backgroundColor: bc }}
                title={bc}
              />
            ))}
            <input
              type="color"
              value={photoBorder.color}
              onChange={(e) => onUpdatePhotoBorder({ enabled: true, color: e.target.value }, true)}
              className="w-6 h-6 rounded-md bg-transparent border border-white/20 cursor-pointer p-0"
            />
          </div>
        </div>

        <div>
          <div className="flex justify-between text-[11px] text-slate-300 mb-1">
            <span>{lang === 'bn' ? 'বর্ডার সাইজ' : 'Border Width'}</span>
            <span className="font-mono-num text-amber-300">{photoBorder.width}px</span>
          </div>
          <input
            type="range"
            min={4}
            max={80}
            value={photoBorder.width}
            onChange={(e) => onUpdatePhotoBorder({ enabled: true, width: Number(e.target.value) }, false)}
            onPointerUp={() => onUpdatePhotoBorder({}, true)}
            className="w-full studio-range"
          />
        </div>
      </section>

      {/* 5. Quick AI Object Erase */}
      <section className="p-3.5 rounded-xl bg-[#1c2028] border border-white/10 space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold text-white">
            {lang === 'bn' ? '৫. অবাঞ্ছিত দাগ বা বস্তু মুছুন' : '5. Erase Unwanted Objects'}
          </h3>
        </div>
        <button
          type="button"
          onClick={onActivateAiBrush}
          className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#111419] border border-white/15 py-2.5 text-xs font-medium text-slate-200 hover:bg-white/10 min-h-[42px]"
        >
          <Paintbrush className="w-3.5 h-3.5 text-amber-400" />
          <span>{lang === 'bn' ? 'দাগ/বস্তু মুছার ব্রাশ নিন' : 'Pick Erase Brush'}</span>
        </button>

        {hasAiMarks && (
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onApplyAiRemoval}
              className="flex items-center justify-center gap-1.5 rounded-xl bg-amber-500 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 min-h-[40px]"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'মুছে ফেলুন' : 'Apply Erase'}</span>
            </button>
            <button
              type="button"
              onClick={onClearAiMarks}
              className="flex items-center justify-center gap-1.5 rounded-xl bg-white/10 py-2 text-xs text-slate-200 hover:bg-white/15 min-h-[40px]"
            >
              <Eraser className="w-3.5 h-3.5" />
              <span>{t.clearAiMask}</span>
            </button>
          </div>
        )}
      </section>
    </div>
  );
};
