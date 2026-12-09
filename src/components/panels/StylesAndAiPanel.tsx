import React from 'react';
import { Eraser, Paintbrush, RotateCcw, Scissors, Sparkles } from 'lucide-react';
import { STRINGS } from '../../i18n/strings';
import { DEFAULT_LAYER_STYLE, Language, LayerStyle, StudioDocument, StudioLayer } from '../../types/studio';

interface StylesProps {
  layer: StudioLayer | undefined;
  lang: Language;
  onUpdateLayer: (id: string, patch: Partial<StudioLayer>, commit?: boolean) => void;
}

export const LayerStylesPanel: React.FC<StylesProps> = ({ layer, lang, onUpdateLayer }) => {
  if (!layer) return null;
  const st = layer.styles;

  const updateStyle = (patch: Partial<LayerStyle>, commit = true) => {
    onUpdateLayer(layer.id, { styles: { ...st, ...patch } }, commit);
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-slate-200">
          {lang === 'bn' ? 'লেয়ার স্টাইল (fx)' : 'Layer Styles (fx)'}
        </span>
        <button
          type="button"
          onClick={() => onUpdateLayer(layer.id, { styles: structuredClone(DEFAULT_LAYER_STYLE) }, true)}
          className="text-[11px] text-amber-400 hover:underline flex items-center gap-1"
        >
          <RotateCcw className="w-3 h-3" />
          <span>{STRINGS[lang].resetAll}</span>
        </button>
      </div>

      {/* Drop Shadow */}
      <div className="p-3 rounded-xl bg-[#1c2028] border border-white/10 space-y-2.5">
        <label className="flex items-center justify-between cursor-pointer">
          <span className="text-xs font-medium text-slate-100">
            {lang === 'bn' ? 'ড্রপ শ্যাডো (Drop Shadow)' : 'Drop Shadow'}
          </span>
          <input
            type="checkbox"
            checked={st.dropShadow.enabled}
            onChange={(e) => updateStyle({ dropShadow: { ...st.dropShadow, enabled: e.target.checked } })}
            className="accent-amber-500 w-4 h-4"
          />
        </label>
        {st.dropShadow.enabled && (
          <div className="space-y-2 pt-1 border-t border-white/5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-slate-400">{lang === 'bn' ? 'রঙ ও অপাসিটি' : 'Color & Opacity'}</span>
              <input
                type="color"
                value={st.dropShadow.color}
                onChange={(e) => updateStyle({ dropShadow: { ...st.dropShadow, color: e.target.value } })}
                className="w-7 h-6 rounded bg-transparent border border-white/10"
              />
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={st.dropShadow.opacity}
              onChange={(e) => updateStyle({ dropShadow: { ...st.dropShadow, opacity: Number(e.target.value) } }, false)}
              onPointerUp={() => updateStyle({}, true)}
              className="w-full studio-range"
            />
            <div className="flex justify-between text-[11px] text-slate-400">
              <span>{lang === 'bn' ? 'ব্লার' : 'Blur'}</span>
              <span className="font-mono-num">{st.dropShadow.blur}px</span>
            </div>
            <input
              type="range"
              min={0}
              max={60}
              value={st.dropShadow.blur}
              onChange={(e) => updateStyle({ dropShadow: { ...st.dropShadow, blur: Number(e.target.value) } }, false)}
              onPointerUp={() => updateStyle({}, true)}
              className="w-full studio-range"
            />
            <div className="grid grid-cols-2 gap-2">
              <div>
                <span className="text-[11px] text-slate-400">X: {st.dropShadow.offsetX}</span>
                <input
                  type="range"
                  min={-40}
                  max={40}
                  value={st.dropShadow.offsetX}
                  onChange={(e) => updateStyle({ dropShadow: { ...st.dropShadow, offsetX: Number(e.target.value) } }, false)}
                  onPointerUp={() => updateStyle({}, true)}
                  className="w-full studio-range"
                />
              </div>
              <div>
                <span className="text-[11px] text-slate-400">Y: {st.dropShadow.offsetY}</span>
                <input
                  type="range"
                  min={-40}
                  max={40}
                  value={st.dropShadow.offsetY}
                  onChange={(e) => updateStyle({ dropShadow: { ...st.dropShadow, offsetY: Number(e.target.value) } }, false)}
                  onPointerUp={() => updateStyle({}, true)}
                  className="w-full studio-range"
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Outer Glow */}
      <div className="p-3 rounded-xl bg-[#1c2028] border border-white/10 space-y-2.5">
        <label className="flex items-center justify-between cursor-pointer">
          <span className="text-xs font-medium text-slate-100">
            {lang === 'bn' ? 'আউটার গ্লো (Outer Glow)' : 'Outer Glow'}
          </span>
          <input
            type="checkbox"
            checked={st.outerGlow.enabled}
            onChange={(e) => updateStyle({ outerGlow: { ...st.outerGlow, enabled: e.target.checked } })}
            className="accent-amber-500 w-4 h-4"
          />
        </label>
        {st.outerGlow.enabled && (
          <div className="space-y-2 pt-1 border-t border-white/5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-slate-400">{lang === 'bn' ? 'গ্লো রঙ' : 'Glow Color'}</span>
              <input
                type="color"
                value={st.outerGlow.color}
                onChange={(e) => updateStyle({ outerGlow: { ...st.outerGlow, color: e.target.value } })}
                className="w-7 h-6 rounded bg-transparent border border-white/10"
              />
            </div>
            <div className="flex justify-between text-[11px] text-slate-400">
              <span>{lang === 'bn' ? 'ব্লার' : 'Spread'}</span>
              <span className="font-mono-num">{st.outerGlow.blur}px</span>
            </div>
            <input
              type="range"
              min={2}
              max={60}
              value={st.outerGlow.blur}
              onChange={(e) => updateStyle({ outerGlow: { ...st.outerGlow, blur: Number(e.target.value) } }, false)}
              onPointerUp={() => updateStyle({}, true)}
              className="w-full studio-range"
            />
          </div>
        )}
      </div>

      {/* Stroke */}
      <div className="p-3 rounded-xl bg-[#1c2028] border border-white/10 space-y-2.5">
        <label className="flex items-center justify-between cursor-pointer">
          <span className="text-xs font-medium text-slate-100">
            {lang === 'bn' ? 'স্ট্রোক আউটলাইন (Stroke)' : 'Stroke Outline'}
          </span>
          <input
            type="checkbox"
            checked={st.stroke.enabled}
            onChange={(e) => updateStyle({ stroke: { ...st.stroke, enabled: e.target.checked } })}
            className="accent-amber-500 w-4 h-4"
          />
        </label>
        {st.stroke.enabled && (
          <div className="space-y-2 pt-1 border-t border-white/5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-slate-400">{lang === 'bn' ? 'বর্ডার রঙ' : 'Stroke Color'}</span>
              <input
                type="color"
                value={st.stroke.color}
                onChange={(e) => updateStyle({ stroke: { ...st.stroke, color: e.target.value } })}
                className="w-7 h-6 rounded bg-transparent border border-white/10"
              />
            </div>
            <div className="flex justify-between text-[11px] text-slate-400">
              <span>{lang === 'bn' ? 'পুরুত্ব' : 'Width'}</span>
              <span className="font-mono-num">{st.stroke.width}px</span>
            </div>
            <input
              type="range"
              min={1}
              max={24}
              value={st.stroke.width}
              onChange={(e) => updateStyle({ stroke: { ...st.stroke, width: Number(e.target.value) } }, false)}
              onPointerUp={() => updateStyle({}, true)}
              className="w-full studio-range"
            />
          </div>
        )}
      </div>

      {/* Inner Shadow & Bevel */}
      <div className="p-3 rounded-xl bg-[#1c2028] border border-white/10 space-y-2.5">
        <label className="flex items-center justify-between cursor-pointer">
          <span className="text-xs font-medium text-slate-100">
            {lang === 'bn' ? 'ইনার শ্যাডো (Inner Shadow)' : 'Inner Shadow'}
          </span>
          <input
            type="checkbox"
            checked={st.innerShadow.enabled}
            onChange={(e) => updateStyle({ innerShadow: { ...st.innerShadow, enabled: e.target.checked } })}
            className="accent-amber-500 w-4 h-4"
          />
        </label>
        <label className="flex items-center justify-between cursor-pointer pt-1 border-t border-white/5">
          <span className="text-xs font-medium text-slate-100">
            {lang === 'bn' ? 'বেভেল ও এমবস (Bevel)' : 'Bevel & Emboss'}
          </span>
          <input
            type="checkbox"
            checked={st.bevel.enabled}
            onChange={(e) => updateStyle({ bevel: { ...st.bevel, enabled: e.target.checked } })}
            className="accent-amber-500 w-4 h-4"
          />
        </label>
      </div>
    </div>
  );
};

interface AiBgProps {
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
  bgMode: 'auto' | 'portrait' | 'studio';
  setBgMode: (m: 'auto' | 'portrait' | 'studio') => void;
  isProcessingBg: boolean;
  bgError: string | null;
  onRemoveBg: (forceOffline?: boolean) => void;
  onRestoreOriginalBg: () => void;
  onActivateRefineMask: (mode: 'reveal' | 'hide') => void;
  onSetBackdropColor: (color: string) => void;
  hasAiMarks: boolean;
  brushSize: number;
  setBrushSize: (v: number) => void;
  onActivateAiBrush: () => void;
  onApplyAiRemoval: () => void;
  onClearAiMarks: () => void;
}

const STUDIO_BACKDROPS = [
  { color: 'transparent', labelBn: 'স্বচ্ছ', labelEn: 'Transparent' },
  { color: '#ffffff', labelBn: 'সাদা', labelEn: 'White' },
  { color: '#3b82f6', labelBn: 'পাসপোর্ট নীল', labelEn: 'Sky Blue' },
  { color: '#1d4ed8', labelBn: 'রয়্যাল নীল', labelEn: 'Royal Blue' },
  { color: '#e2e8f0', labelBn: 'হালকা ধূসর', labelEn: 'Studio Gray' },
  { color: '#0f172a', labelBn: 'ডার্ক স্টুডিও', labelEn: 'Dark Slate' },
];

export const AiAndBgPanel: React.FC<AiBgProps> = ({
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
  hasAiMarks,
  brushSize,
  setBrushSize,
  onActivateAiBrush,
  onApplyAiRemoval,
  onClearAiMarks,
}) => {
  const t = STRINGS[lang];
  const usingAi = bgEngine === 'ai' && isOnline;

  return (
    <div className="space-y-4">
      {/* AI & Studio Background Removal */}
      <div className="p-3.5 rounded-xl bg-[#1c2028] border border-white/10 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-semibold text-white">
            <Sparkles className="w-4 h-4 text-amber-400" />
            <span>{lang === 'bn' ? 'AI ব্যাকগ্রাউন্ড রিমুভ' : 'AI Background Removal'}</span>
          </div>
          {activeLayer?.originalImageDataUrl && (
            <button
              type="button"
              onClick={onRestoreOriginalBg}
              className="text-[11px] text-amber-400 hover:underline flex items-center gap-1"
            >
              <RotateCcw className="w-3 h-3" />
              <span>{lang === 'bn' ? 'আসল ছবি' : 'Restore'}</span>
            </button>
          )}
        </div>

        {/* Engine Switcher: Gemini Vision AI vs Offline Local */}
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#111419] border border-white/10">
          <button
            type="button"
            disabled={!isOnline}
            onClick={() => setBgEngine('ai')}
            className={`py-1.5 rounded-lg text-[11px] font-medium transition-colors flex items-center justify-center gap-1 disabled:opacity-45 ${
              usingAi
                ? 'bg-amber-500 text-slate-950 font-semibold'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Sparkles className="w-3 h-3" />
            <span>{lang === 'bn' ? 'AI ক্লিপিং' : 'AI Clipping'}</span>
          </button>
          <button
            type="button"
            onClick={() => setBgEngine('offline')}
            className={`py-1.5 rounded-lg text-[11px] font-medium transition-colors flex items-center justify-center gap-1 ${
              !usingAi
                ? 'bg-amber-500 text-slate-950 font-semibold'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Scissors className="w-3 h-3" />
            <span>{lang === 'bn' ? 'অফলাইন মোড' : 'Offline Mode'}</span>
          </button>
        </div>

        {/* Subject Focus Mode */}
        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#111419] border border-white/10">
          {(
            [
              { id: 'auto', bn: 'স্মার্ট অটো', en: 'Smart Auto' },
              { id: 'portrait', bn: 'পোর্ট্রেট', en: 'Portrait' },
              { id: 'studio', bn: 'স্টুডিও', en: 'Studio' },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setBgMode(m.id)}
              className={`py-1.5 rounded-lg text-[11px] font-medium transition-colors ${
                bgMode === m.id
                  ? 'bg-white/15 text-amber-300 font-semibold'
                  : 'text-slate-300 hover:text-white'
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
            <span>{lang === 'bn' ? 'এজ স্মুথনেস (ফেদার)' : 'Edge Smoothness'}</span>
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
            <span>{lang === 'bn' ? 'ক্লিপিং টাইটনেস (হ্যালো রিমুভ)' : 'Edge Tightness'}</span>
            <span className="font-mono-num text-amber-300">{bgTightness > 0 ? `+${bgTightness}` : bgTightness}</span>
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

        <button
          type="button"
          disabled={isProcessingBg}
          onClick={() => onRemoveBg(!usingAi)}
          className="w-full flex items-center justify-center gap-2 rounded-xl bg-amber-500 py-2.5 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50 transition-colors min-h-[44px]"
        >
          {usingAi ? <Sparkles className="w-4 h-4" /> : <Scissors className="w-4 h-4" />}
          <span>
            {isProcessingBg
              ? usingAi
                ? lang === 'bn'
                  ? 'AI ক্লিপিং চলছে...'
                  : 'AI Segmenting...'
                : lang === 'bn'
                ? 'প্রসেস হচ্ছে...'
                : 'Processing...'
              : usingAi
              ? lang === 'bn'
                ? 'AI দিয়ে ব্যাকগ্রাউন্ড রিমুভ করুন'
                : 'Remove Background with AI'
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
              {lang === 'bn' ? 'অফলাইন ক্লিপিং ব্যবহার করুন' : 'Run Offline Clipping Instead'}
            </button>
          </div>
        )}

        {/* Manual Refine Edge Brushes */}
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => onActivateRefineMask('hide')}
            className="flex items-center justify-center gap-1 py-2 rounded-lg bg-[#111419] border border-white/10 text-[11px] text-slate-200 hover:bg-white/10 min-h-[38px]"
          >
            <Eraser className="w-3.5 h-3.5 text-rose-400" />
            <span>{lang === 'bn' ? 'বাড়তি মুছুন' : 'Erase Edge'}</span>
          </button>
          <button
            type="button"
            onClick={() => onActivateRefineMask('reveal')}
            className="flex items-center justify-center gap-1 py-2 rounded-lg bg-[#111419] border border-white/10 text-[11px] text-slate-200 hover:bg-white/10 min-h-[38px]"
          >
            <Paintbrush className="w-3.5 h-3.5 text-emerald-400" />
            <span>{lang === 'bn' ? 'অংশ ফিরিয়ে আনুন' : 'Restore Edge'}</span>
          </button>
        </div>

        {/* Backdrop Color Switcher */}
        <div className="pt-2 border-t border-white/10">
          <div className="text-[11px] font-medium text-slate-300 mb-2">{t.studioBackdrop}</div>
          <div className="grid grid-cols-3 gap-1.5">
            {STUDIO_BACKDROPS.map((b) => {
              const active = doc.passportBgColor === b.color;
              return (
                <button
                  key={b.color}
                  type="button"
                  onClick={() => onSetBackdropColor(b.color)}
                  className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg border text-[11px] transition-colors min-h-[36px] ${
                    active
                      ? 'border-amber-400 bg-amber-500/15 text-amber-200'
                      : 'border-white/10 bg-[#111419] text-slate-300 hover:bg-white/5'
                  }`}
                >
                  <span
                    className={`w-3.5 h-3.5 rounded-sm border border-white/25 shrink-0 ${
                      b.color === 'transparent' ? 'studio-checkerboard' : ''
                    }`}
                    style={b.color !== 'transparent' ? { backgroundColor: b.color } : undefined}
                  />
                  <span className="truncate">{lang === 'bn' ? b.labelBn : b.labelEn}</span>
                </button>
              );
            })}
          </div>
          <div className="mt-2 flex items-center justify-between">
            <span className="text-[11px] text-slate-400">{lang === 'bn' ? 'কাস্টম রঙ' : 'Custom Backdrop'}</span>
            <input
              type="color"
              value={doc.passportBgColor.startsWith('#') ? doc.passportBgColor : '#ffffff'}
              onChange={(e) => onSetBackdropColor(e.target.value)}
              className="w-8 h-7 rounded bg-transparent border border-white/10 cursor-pointer"
            />
          </div>
        </div>
      </div>

      {/* Offline AI Object Removal */}
      <div className="p-3.5 rounded-xl bg-[#1c2028] border border-white/10 space-y-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-white">
          <Sparkles className="w-4 h-4 text-amber-400" />
          <span>{t.aiRemoveTitle}</span>
        </div>
        <p className="text-xs text-slate-400 leading-relaxed">{t.aiRemoveHint}</p>

        <div>
          <div className="flex justify-between text-[11px] text-slate-300 mb-1">
            <span>{lang === 'bn' ? 'ব্রাশ সাইজ' : 'Brush Size'}</span>
            <span className="font-mono-num text-amber-300">{brushSize}px</span>
          </div>
          <input
            type="range"
            min={8}
            max={120}
            value={brushSize}
            onChange={(e) => setBrushSize(Number(e.target.value))}
            className="w-full studio-range"
          />
        </div>

        <button
          type="button"
          onClick={onActivateAiBrush}
          className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#111419] border border-amber-500/40 py-2.5 text-xs font-medium text-amber-300 hover:bg-amber-500/15 min-h-[44px]"
        >
          <Paintbrush className="w-4 h-4" />
          <span>{lang === 'bn' ? 'এআই রিমুভাল ব্রাশ চালু করুন' : 'Select AI Removal Brush'}</span>
        </button>

        {hasAiMarks && (
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onApplyAiRemoval}
              className="flex items-center justify-center gap-1.5 rounded-xl bg-amber-500 py-2.5 text-xs font-semibold text-slate-950 hover:bg-amber-400 min-h-[44px]"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'রিমুভ' : 'Remove'}</span>
            </button>
            <button
              type="button"
              onClick={onClearAiMarks}
              className="flex items-center justify-center gap-1.5 rounded-xl bg-white/10 py-2.5 text-xs text-slate-200 hover:bg-white/15 min-h-[44px]"
            >
              <Eraser className="w-3.5 h-3.5" />
              <span>{t.clearAiMask}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
