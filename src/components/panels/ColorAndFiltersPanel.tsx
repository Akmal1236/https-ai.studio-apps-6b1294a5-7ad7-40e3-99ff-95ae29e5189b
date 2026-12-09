import React, { useState } from 'react';
import { RotateCcw, Sparkles } from 'lucide-react';
import { STRINGS } from '../../i18n/strings';
import {
  ColorAdjustments,
  DEFAULT_ADJUSTMENTS,
  FilterPresetId,
  Language,
  StudioLayer,
} from '../../types/studio';

interface AdjustProps {
  layer: StudioLayer | undefined;
  lang: Language;
  onUpdateLayer: (id: string, patch: Partial<StudioLayer>, commit?: boolean) => void;
}

const SliderRow: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
  onCommit: () => void;
}> = ({ label, value, min, max, onChange, onCommit }) => (
  <div>
    <div className="flex justify-between text-xs text-slate-300 mb-1">
      <span>{label}</span>
      <span className="font-mono-num text-amber-300">{value > 0 && min < 0 ? `+${value}` : value}</span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      onPointerUp={onCommit}
      className="w-full studio-range"
    />
  </div>
);

interface FilterDef {
  id: FilterPresetId;
  nameBn: string;
  nameEn: string;
  swatch: string;
}

const FILTERS: FilterDef[] = [
  { id: 'none', nameBn: 'অরিজিনাল', nameEn: 'Original', swatch: 'linear-gradient(135deg,#334155,#1e293b)' },
  { id: 'vivid', nameBn: 'স্টুডিও ভিভিড', nameEn: 'Studio Vivid', swatch: 'linear-gradient(135deg,#f59e0b,#ef4444)' },
  { id: 'matte', nameBn: 'ম্যাট ফিল্ম', nameEn: 'Matte Film', swatch: 'linear-gradient(135deg,#64748b,#475569)' },
  { id: 'teal-orange', nameBn: 'টিল ও অরেঞ্জ', nameEn: 'Teal & Orange', swatch: 'linear-gradient(135deg,#0d9488,#ea580c)' },
  { id: 'bw-classic', nameBn: 'সাদাকালো', nameEn: 'Classic B&W', swatch: 'linear-gradient(135deg,#e2e8f0,#1e293b)' },
  { id: 'noir', nameBn: 'হাই-কনট্রাস্ট নয়ার', nameEn: 'High Noir', swatch: 'linear-gradient(135deg,#94a3b8,#020617)' },
  { id: 'golden-hour', nameBn: 'গোল্ডেন আওয়ার', nameEn: 'Golden Hour', swatch: 'linear-gradient(135deg,#fbbf24,#b45309)' },
  { id: 'fuji-cool', nameBn: 'ফুজি কুল', nameEn: 'Fuji Cool', swatch: 'linear-gradient(135deg,#38bdf8,#0f766e)' },
  { id: 'kodachrome', nameBn: 'কোডাক্রোম', nameEn: 'Kodachrome', swatch: 'linear-gradient(135deg,#fb7185,#d97706)' },
  { id: 'pastel-soft', nameBn: 'সফট প্যাস্টেল', nameEn: 'Soft Pastel', swatch: 'linear-gradient(135deg,#fbcfe8,#bae6fd)' },
  { id: 'sepia', nameBn: 'আর্কাইভাল সেপিয়া', nameEn: 'Sepia', swatch: 'linear-gradient(135deg,#d6b88d,#785634)' },
  { id: 'sharpen', nameBn: 'ক্রিস্প শার্পেন', nameEn: 'Sharpen', swatch: 'linear-gradient(135deg,#f8fafc,#475569)' },
  { id: 'gaussian-blur', nameBn: 'গসিয়ান ব্লার', nameEn: 'Gaussian Blur', swatch: 'linear-gradient(135deg,#94a3b8,#334155)' },
  { id: 'emboss', nameBn: 'এমবস থ্রিডি', nameEn: 'Emboss', swatch: 'linear-gradient(135deg,#cbd5e1,#64748b)' },
  { id: 'edge-detect', nameBn: 'এজ ডিটেক্ট', nameEn: 'Edge Detect', swatch: 'linear-gradient(135deg,#18181b,#f59e0b)' },
];

export const LookPanel: React.FC<AdjustProps> = ({ layer, lang, onUpdateLayer }) => {
  const [subTab, setSubTab] = useState<'filters' | 'basic' | 'pro'>('filters');
  const t = STRINGS[lang];
  if (!layer) return null;

  const adj = layer.adjustments;
  const skinSmooth = adj.skinSmooth ?? 0;
  const skinGlow = adj.skinGlow ?? 0;

  const setAdj = (patch: Partial<ColorAdjustments>, commit = false) => {
    onUpdateLayer(layer.id, { adjustments: { ...adj, ...patch } }, commit);
  };

  const bX = (adj.curveBlack / 255) * 100;
  const wX = (adj.curveWhite / 255) * 100;
  const midY = Math.max(5, Math.min(95, 50 - (adj.curveMid / 50) * 35));

  return (
    <div className="space-y-3.5">
      {/* Clean 3-mode Segmented Toggle */}
      <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#111419] border border-white/10">
        <button
          type="button"
          onClick={() => setSubTab('filters')}
          className={`py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
            subTab === 'filters' ? 'bg-amber-500 text-slate-950 font-semibold' : 'text-slate-300 hover:text-white'
          }`}
        >
          {lang === 'bn' ? 'ফিল্টার' : 'Filters'}
        </button>
        <button
          type="button"
          onClick={() => setSubTab('basic')}
          className={`py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
            subTab === 'basic' ? 'bg-amber-500 text-slate-950 font-semibold' : 'text-slate-300 hover:text-white'
          }`}
        >
          {lang === 'bn' ? 'সাধারণ রঙ' : 'Basic'}
        </button>
        <button
          type="button"
          onClick={() => setSubTab('pro')}
          className={`py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
            subTab === 'pro' ? 'bg-amber-500 text-slate-950 font-semibold' : 'text-slate-300 hover:text-white'
          }`}
        >
          {lang === 'bn' ? 'প্রো গ্রেডিং' : 'Pro Grade'}
        </button>
      </div>

      {subTab === 'filters' && (
        <div className="space-y-3.5">
          <div className="p-3 rounded-xl bg-[#1c2028] border border-white/10">
            <div className="flex justify-between text-xs text-slate-300 mb-1.5">
              <span>{lang === 'bn' ? 'ফিল্টার ইনটেনসিটি' : 'Filter Intensity'}</span>
              <span className="font-mono-num text-amber-300">{layer.filterIntensity}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={layer.filterIntensity}
              onChange={(e) => onUpdateLayer(layer.id, { filterIntensity: Number(e.target.value) }, false)}
              onPointerUp={() => onUpdateLayer(layer.id, { filterIntensity: layer.filterIntensity }, true)}
              className="w-full studio-range"
            />
          </div>

          <div className="grid grid-cols-3 gap-2">
            {FILTERS.map((f) => {
              const active = layer.filterPreset === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => onUpdateLayer(layer.id, { filterPreset: f.id }, true)}
                  className={`group flex flex-col overflow-hidden rounded-xl border text-left transition-all ${
                    active
                      ? 'border-amber-400 ring-1 ring-amber-400/50 bg-amber-500/10'
                      : 'border-white/10 bg-[#1c2028] hover:border-white/25'
                  }`}
                >
                  <div className="h-12 w-full relative overflow-hidden" style={{ background: f.swatch }}>
                    {layer.imageDataUrl && (
                      <img
                        src={layer.imageDataUrl}
                        alt={f.nameEn}
                        className="w-full h-full object-cover mix-blend-overlay opacity-75"
                      />
                    )}
                  </div>
                  <div className="px-1.5 py-1.5 text-[11px] font-medium text-slate-200 truncate w-full">
                    {lang === 'bn' ? f.nameBn : f.nameEn}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {subTab === 'basic' && (
        <div className="space-y-3.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-200">
              {lang === 'bn' ? 'আলো ও রঙ ঠিক করুন' : 'Essential Tone & Color'}
            </span>
            <button
              type="button"
              onClick={() => onUpdateLayer(layer.id, { adjustments: { ...DEFAULT_ADJUSTMENTS } }, true)}
              className="flex items-center gap-1 text-[11px] text-amber-400 hover:underline"
            >
              <RotateCcw className="w-3 h-3" />
              <span>{t.resetAll}</span>
            </button>
          </div>

          <div className="p-3 rounded-xl bg-[#1c2028] border border-white/10 space-y-2.5">
            <SliderRow label={t.brightness} value={adj.brightness} min={-100} max={100} onChange={(v) => setAdj({ brightness: v })} onCommit={() => setAdj({}, true)} />
            <SliderRow label={t.contrast} value={adj.contrast} min={-100} max={100} onChange={(v) => setAdj({ contrast: v })} onCommit={() => setAdj({}, true)} />
            <SliderRow label={t.exposure} value={adj.exposure} min={-100} max={100} onChange={(v) => setAdj({ exposure: v })} onCommit={() => setAdj({}, true)} />
            <SliderRow label={t.saturation} value={adj.saturation} min={-100} max={100} onChange={(v) => setAdj({ saturation: v })} onCommit={() => setAdj({}, true)} />
            <SliderRow label={t.temperature} value={adj.temperature} min={-100} max={100} onChange={(v) => setAdj({ temperature: v })} onCommit={() => setAdj({}, true)} />
            <SliderRow label={t.clarity} value={adj.clarity} min={0} max={100} onChange={(v) => setAdj({ clarity: v })} onCommit={() => setAdj({}, true)} />
          </div>

          {/* Skin Smooth quick toggle */}
          <div className="p-3 rounded-xl bg-[#1c2028] border border-white/10 space-y-2.5">
            <button
              type="button"
              onClick={() =>
                skinSmooth > 0
                  ? setAdj({ skinSmooth: 0, skinGlow: 0 }, true)
                  : setAdj({ skinSmooth: 65, skinGlow: 25 }, true)
              }
              className={`w-full flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition-colors min-h-[40px] ${
                skinSmooth > 0
                  ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                  : 'bg-amber-500/15 border border-amber-500/40 text-amber-300 hover:bg-amber-500/25'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                {skinSmooth > 0
                  ? lang === 'bn'
                    ? 'অটো স্কিন স্মুথ চালু (বন্ধ করুন)'
                    : 'Auto Skin Smooth Active'
                  : t.autoSkinSmooth}
              </span>
            </button>
            <SliderRow label={t.skinSmoothness} value={skinSmooth} min={0} max={100} onChange={(v) => setAdj({ skinSmooth: v })} onCommit={() => setAdj({}, true)} />
            <SliderRow label={t.skinGlow} value={skinGlow} min={0} max={100} onChange={(v) => setAdj({ skinGlow: v })} onCommit={() => setAdj({}, true)} />
          </div>
        </div>
      )}

      {subTab === 'pro' && (
        <div className="space-y-3.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-200">{t.gradingSection}</span>
            <button
              type="button"
              onClick={() => onUpdateLayer(layer.id, { adjustments: { ...DEFAULT_ADJUSTMENTS } }, true)}
              className="flex items-center gap-1 text-[11px] text-amber-400 hover:underline"
            >
              <RotateCcw className="w-3 h-3" />
              <span>{t.resetAll}</span>
            </button>
          </div>

          <div className="p-3 rounded-xl bg-[#1c2028] border border-white/10 space-y-2.5">
            <SliderRow label={t.highlights} value={adj.highlights} min={-100} max={100} onChange={(v) => setAdj({ highlights: v })} onCommit={() => setAdj({}, true)} />
            <SliderRow label={t.shadows} value={adj.shadows} min={-100} max={100} onChange={(v) => setAdj({ shadows: v })} onCommit={() => setAdj({}, true)} />
            <SliderRow label={t.tint} value={adj.tint} min={-100} max={100} onChange={(v) => setAdj({ tint: v })} onCommit={() => setAdj({}, true)} />
            <SliderRow label={t.vibrance} value={adj.vibrance} min={-100} max={100} onChange={(v) => setAdj({ vibrance: v })} onCommit={() => setAdj({}, true)} />
          </div>

          <div className="p-3 rounded-xl bg-[#1c2028] border border-white/10 space-y-3">
            {(
              [
                {
                  title: lang === 'bn' ? 'শ্যাডো টোন (Shadows)' : 'Shadows Wheel',
                  hueKey: 'shadowsHue',
                  satKey: 'shadowsSat',
                  hue: adj.shadowsHue,
                  sat: adj.shadowsSat,
                },
                {
                  title: lang === 'bn' ? 'মিডটোন (Midtones)' : 'Midtones Wheel',
                  hueKey: 'midtonesHue',
                  satKey: 'midtonesSat',
                  hue: adj.midtonesHue,
                  sat: adj.midtonesSat,
                },
                {
                  title: lang === 'bn' ? 'হাইলাইট (Highlights)' : 'Highlights Wheel',
                  hueKey: 'highlightsHue',
                  satKey: 'highlightsSat',
                  hue: adj.highlightsHue,
                  sat: adj.highlightsSat,
                },
              ] as const
            ).map((wheel) => (
              <div key={wheel.hueKey} className="space-y-1.5 pb-2 border-b border-white/5 last:border-0 last:pb-0">
                <div className="flex items-center justify-between text-xs text-slate-300">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-4 h-4 rounded-full border border-white/20 shrink-0"
                      style={{ backgroundColor: `hsl(${wheel.hue}, ${Math.max(25, wheel.sat)}%, 55%)` }}
                    />
                    <span>{wheel.title}</span>
                  </div>
                  <span className="font-mono-num text-[11px] text-slate-400">
                    {wheel.hue}° · {wheel.sat}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={360}
                  value={wheel.hue}
                  onChange={(e) => setAdj({ [wheel.hueKey]: Number(e.target.value) })}
                  onPointerUp={() => setAdj({}, true)}
                  className="w-full studio-range"
                  style={{
                    background:
                      'linear-gradient(to right, #ef4444, #f59e0b, #eab308, #22c55e, #06b6d4, #3b82f6, #a855f7, #ef4444)',
                  }}
                />
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={wheel.sat}
                  onChange={(e) => setAdj({ [wheel.satKey]: Number(e.target.value) })}
                  onPointerUp={() => setAdj({}, true)}
                  className="w-full studio-range"
                />
              </div>
            ))}
          </div>

          <div className="p-3 rounded-xl bg-[#1c2028] border border-white/10 space-y-2.5">
            <div className="h-24 w-full rounded-lg bg-[#111419] border border-white/10 p-2">
              <svg viewBox="0 0 100 100" className="w-full h-full overflow-visible">
                <line x1="0" y1="50" x2="100" y2="50" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
                <line x1="50" y1="0" x2="50" y2="100" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
                <line x1="0" y1="100" x2="100" y2="0" stroke="rgba(255,255,255,0.12)" strokeDasharray="3 3" strokeWidth="1" />
                <path
                  d={`M 0 100 L ${bX} 100 Q ${(bX + wX) / 2} ${midY} ${wX} 0 L 100 0`}
                  fill="none"
                  stroke="#f59e0b"
                  strokeWidth="2.5"
                />
              </svg>
            </div>
            <SliderRow label={lang === 'bn' ? 'ব্ল্যাক পয়েন্ট' : 'Blacks'} value={adj.curveBlack} min={0} max={90} onChange={(v) => setAdj({ curveBlack: v })} onCommit={() => setAdj({}, true)} />
            <SliderRow label={lang === 'bn' ? 'মিড লিফট' : 'Mid Curve'} value={adj.curveMid} min={-45} max={45} onChange={(v) => setAdj({ curveMid: v })} onCommit={() => setAdj({}, true)} />
            <SliderRow label={lang === 'bn' ? 'হোয়াইট পয়েন্ট' : 'Whites'} value={adj.curveWhite} min={165} max={255} onChange={(v) => setAdj({ curveWhite: v })} onCommit={() => setAdj({}, true)} />
            <SliderRow label={t.vignette} value={adj.vignette} min={0} max={100} onChange={(v) => setAdj({ vignette: v })} onCommit={() => setAdj({}, true)} />
            <SliderRow label={t.grain} value={adj.grain} min={0} max={100} onChange={(v) => setAdj({ grain: v })} onCommit={() => setAdj({}, true)} />
          </div>
        </div>
      )}
    </div>
  );
};
