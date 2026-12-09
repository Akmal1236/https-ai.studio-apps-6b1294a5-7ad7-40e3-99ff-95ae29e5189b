import React, { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  FlipHorizontal2,
  FlipVertical2,
  ImagePlus,
  Layers,
  Lock,
  Paintbrush,
  Palette,
  SlidersHorizontal,
  Trash2,
  Type,
  Unlock,
} from 'lucide-react';
import { STRINGS } from '../../i18n/strings';
import { BlendMode, Language, StudioDocument, StudioLayer } from '../../types/studio';
import { LayerStylesPanel } from './StylesAndAiPanel';

interface Props {
  doc: StudioDocument;
  lang: Language;
  onSelectLayer: (id: string) => void;
  onUpdateLayer: (id: string, patch: Partial<StudioLayer>, commit?: boolean) => void;
  onMoveLayer: (id: string, dir: 'up' | 'down') => void;
  onDuplicateLayer: (id: string) => void;
  onDeleteLayer: (id: string) => void;
  onMergeDown: (id: string) => void;
  onFlattenAll: () => void;
  onAddImageLayer: (file: File) => void;
  onAddTextLayer: () => void;
  onAddFillLayer: () => void;
  onActivateMaskBrush: () => void;
  onInvertMask: (id: string) => void;
}

const BLEND_MODES: { value: BlendMode; label: string }[] = [
  { value: 'source-over', label: 'Normal' },
  { value: 'multiply', label: 'Multiply' },
  { value: 'screen', label: 'Screen' },
  { value: 'overlay', label: 'Overlay' },
  { value: 'darken', label: 'Darken' },
  { value: 'lighten', label: 'Lighten' },
  { value: 'color-dodge', label: 'Color Dodge' },
  { value: 'color-burn', label: 'Color Burn' },
  { value: 'hard-light', label: 'Hard Light' },
  { value: 'soft-light', label: 'Soft Light' },
  { value: 'difference', label: 'Difference' },
  { value: 'exclusion', label: 'Exclusion' },
  { value: 'hue', label: 'Hue' },
  { value: 'saturation', label: 'Saturation' },
  { value: 'color', label: 'Color' },
  { value: 'luminosity', label: 'Luminosity' },
];

export const LayersPanel: React.FC<Props> = ({
  doc,
  lang,
  onSelectLayer,
  onUpdateLayer,
  onMoveLayer,
  onDuplicateLayer,
  onDeleteLayer,
  onMergeDown,
  onFlattenAll,
  onAddImageLayer,
  onAddTextLayer,
  onAddFillLayer,
  onActivateMaskBrush,
  onInvertMask,
}) => {
  const t = STRINGS[lang];
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [subTab, setSubTab] = useState<'layers' | 'fx'>('layers');
  const [showTransform, setShowTransform] = useState(false);

  const activeLayer = doc.layers.find((l) => l.id === doc.activeLayerId) ?? doc.layers[0];
  const reversedLayers = [...doc.layers].reverse();

  return (
    <div className="space-y-3.5">
      {/* Clean 2-mode Segmented Toggle: Layers | Layer Effects (fx) */}
      <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#111419] border border-white/10">
        <button
          type="button"
          onClick={() => setSubTab('layers')}
          className={`py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
            subTab === 'layers' ? 'bg-amber-500 text-slate-950 font-semibold' : 'text-slate-300 hover:text-white'
          }`}
        >
          {lang === 'bn' ? 'লেয়ার সমূহ' : 'Layers'}
        </button>
        <button
          type="button"
          onClick={() => setSubTab('fx')}
          className={`py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
            subTab === 'fx' ? 'bg-amber-500 text-slate-950 font-semibold' : 'text-slate-300 hover:text-white'
          }`}
        >
          {lang === 'bn' ? 'লেয়ার ইফেক্ট (fx)' : 'Effects (fx)'}
        </button>
      </div>

      {subTab === 'fx' ? (
        <LayerStylesPanel layer={activeLayer} lang={lang} onUpdateLayer={onUpdateLayer} />
      ) : (
        <div className="space-y-3.5">
          {/* Add Layer Bar */}
          <div className="grid grid-cols-3 gap-1.5">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onAddImageLayer(f);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-xl bg-[#1c2028] border border-white/10 text-[11px] text-slate-200 hover:bg-white/10 min-h-[44px]"
            >
              <ImagePlus className="w-4 h-4 text-amber-400" />
              <span className="truncate max-w-full">{lang === 'bn' ? 'ছবি' : 'Image'}</span>
            </button>
            <button
              type="button"
              onClick={onAddTextLayer}
              className="flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-xl bg-[#1c2028] border border-white/10 text-[11px] text-slate-200 hover:bg-white/10 min-h-[44px]"
            >
              <Type className="w-4 h-4 text-amber-400" />
              <span className="truncate max-w-full">{lang === 'bn' ? 'টেক্সট' : 'Text'}</span>
            </button>
            <button
              type="button"
              onClick={onAddFillLayer}
              className="flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-xl bg-[#1c2028] border border-white/10 text-[11px] text-slate-200 hover:bg-white/10 min-h-[44px]"
            >
              <Palette className="w-4 h-4 text-amber-400" />
              <span className="truncate max-w-full">{lang === 'bn' ? 'ফিল কালার' : 'Solid Fill'}</span>
            </button>
          </div>

          {/* Layer Stack */}
          <div className="space-y-1.5">
            {reversedLayers.map((layer) => {
              const isActive = layer.id === doc.activeLayerId;
              return (
                <div
                  key={layer.id}
                  onClick={() => onSelectLayer(layer.id)}
                  className={`flex items-center gap-2 p-2 rounded-xl border transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-amber-500/12 border-amber-500/50'
                      : 'bg-[#1c2028] border-white/10 hover:bg-white/5'
                  }`}
                >
                  <div className="w-10 h-10 rounded-lg studio-checkerboard overflow-hidden border border-white/10 shrink-0 flex items-center justify-center">
                    {layer.type === 'image' && layer.imageDataUrl ? (
                      <img src={layer.imageDataUrl} alt={layer.name} className="w-full h-full object-cover" />
                    ) : layer.type === 'fill' ? (
                      <div className="w-full h-full" style={{ backgroundColor: layer.fillColor }} />
                    ) : (
                      <Type className="w-4 h-4 text-amber-300" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-medium text-slate-100 truncate">{layer.name}</div>
                    <div className="text-[11px] text-slate-400 font-mono-num truncate">
                      {layer.blendMode === 'source-over' ? 'Normal' : layer.blendMode} · {layer.opacity}%
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onUpdateLayer(layer.id, { visible: !layer.visible }, true);
                    }}
                    className="p-1.5 rounded-lg text-slate-300 hover:bg-white/10 min-w-[34px] min-h-[34px] flex items-center justify-center"
                    title={layer.visible ? 'Hide' : 'Show'}
                  >
                    {layer.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5 text-slate-500" />}
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onUpdateLayer(layer.id, { locked: !layer.locked }, true);
                    }}
                    className="p-1.5 rounded-lg text-slate-300 hover:bg-white/10 min-w-[34px] min-h-[34px] flex items-center justify-center"
                    title={layer.locked ? 'Unlock' : 'Lock'}
                  >
                    {layer.locked ? <Lock className="w-3.5 h-3.5 text-amber-400" /> : <Unlock className="w-3.5 h-3.5 text-slate-500" />}
                  </button>
                </div>
              );
            })}
          </div>

          {/* Layer Stack Quick Actions */}
          {activeLayer && (
            <div className="grid grid-cols-5 gap-1.5">
              <button
                type="button"
                onClick={() => onMoveLayer(activeLayer.id, 'up')}
                className="p-2 rounded-lg bg-[#1c2028] border border-white/10 text-slate-200 hover:bg-white/10 flex items-center justify-center min-h-[40px]"
                title="Move Up"
              >
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onMoveLayer(activeLayer.id, 'down')}
                className="p-2 rounded-lg bg-[#1c2028] border border-white/10 text-slate-200 hover:bg-white/10 flex items-center justify-center min-h-[40px]"
                title="Move Down"
              >
                <ArrowDown className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onDuplicateLayer(activeLayer.id)}
                className="p-2 rounded-lg bg-[#1c2028] border border-white/10 text-slate-200 hover:bg-white/10 flex items-center justify-center min-h-[40px]"
                title={t.duplicateLayer}
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onMergeDown(activeLayer.id)}
                disabled={doc.layers.length < 2}
                className="p-2 rounded-lg bg-[#1c2028] border border-white/10 text-slate-200 hover:bg-white/10 disabled:opacity-35 flex items-center justify-center min-h-[40px]"
                title={t.mergeDown}
              >
                <Layers className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onDeleteLayer(activeLayer.id)}
                disabled={doc.layers.length <= 1}
                className="p-2 rounded-lg bg-rose-500/15 border border-rose-500/25 text-rose-300 hover:bg-rose-500/25 disabled:opacity-35 flex items-center justify-center min-h-[40px]"
                title={t.deleteLayer}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Active Layer Opacity & Blend Mode */}
          {activeLayer && (
            <div className="p-3 rounded-xl bg-[#1c2028] border border-white/10 space-y-2.5">
              <div className="grid grid-cols-2 gap-2 items-center">
                <label className="text-xs text-slate-300">{t.blendMode}</label>
                <select
                  value={activeLayer.blendMode}
                  onChange={(e) => onUpdateLayer(activeLayer.id, { blendMode: e.target.value as BlendMode }, true)}
                  className="w-full rounded-lg bg-[#111419] border border-white/10 px-2 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
                >
                  {BLEND_MODES.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex justify-between text-xs text-slate-300 mb-1">
                  <span>{t.opacity}</span>
                  <span className="font-mono-num text-amber-300">{activeLayer.opacity}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={activeLayer.opacity}
                  onChange={(e) => onUpdateLayer(activeLayer.id, { opacity: Number(e.target.value) }, false)}
                  onPointerUp={() => onUpdateLayer(activeLayer.id, { opacity: activeLayer.opacity }, true)}
                  className="w-full studio-range"
                />
              </div>

              {doc.layers.length > 1 && (
                <button
                  type="button"
                  onClick={onFlattenAll}
                  className="w-full py-2 rounded-lg bg-white/5 border border-white/10 text-xs text-slate-300 hover:bg-white/10"
                >
                  {t.flattenAll}
                </button>
              )}
            </div>
          )}

          {/* Text Layer Editor (shown directly when text layer selected) */}
          {activeLayer && activeLayer.type === 'text' && (
            <div className="p-3 rounded-xl bg-[#1c2028] border border-white/10 space-y-2.5">
              <div className="text-xs font-medium text-slate-200">
                {lang === 'bn' ? 'টেক্সট এডিটর' : 'Text Properties'}
              </div>
              <textarea
                rows={2}
                value={activeLayer.text ?? ''}
                onChange={(e) => onUpdateLayer(activeLayer.id, { text: e.target.value }, true)}
                className="w-full rounded-lg bg-[#111419] border border-white/10 p-2 text-xs text-white focus:outline-none focus:border-amber-500"
              />
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={activeLayer.textColor ?? '#ffffff'}
                  onChange={(e) => onUpdateLayer(activeLayer.id, { textColor: e.target.value }, true)}
                  className="w-9 h-9 rounded-lg bg-transparent border border-white/10 cursor-pointer"
                />
                <div className="flex-1">
                  <div className="flex justify-between text-[11px] text-slate-300">
                    <span>{lang === 'bn' ? 'ফন্ট সাইজ' : 'Size'}</span>
                    <span className="font-mono-num">{activeLayer.fontSize ?? 56}px</span>
                  </div>
                  <input
                    type="range"
                    min={14}
                    max={180}
                    value={activeLayer.fontSize ?? 56}
                    onChange={(e) => onUpdateLayer(activeLayer.id, { fontSize: Number(e.target.value) }, false)}
                    onPointerUp={() => onUpdateLayer(activeLayer.id, { fontSize: activeLayer.fontSize }, true)}
                    className="w-full studio-range"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Fill Layer Color Picker */}
          {activeLayer && activeLayer.type === 'fill' && (
            <div className="p-3 rounded-xl bg-[#1c2028] border border-white/10 flex items-center justify-between">
              <span className="text-xs text-slate-200">{lang === 'bn' ? 'ফিল কালার' : 'Solid Color'}</span>
              <input
                type="color"
                value={activeLayer.fillColor ?? '#2563eb'}
                onChange={(e) => onUpdateLayer(activeLayer.id, { fillColor: e.target.value }, true)}
                className="w-10 h-8 rounded-lg bg-transparent border border-white/10 cursor-pointer"
              />
            </div>
          )}

          {/* Collapsible Transform & Mask Section */}
          {activeLayer && (
            <div className="p-3 rounded-xl bg-[#1c2028] border border-white/10 space-y-2.5">
              <button
                type="button"
                onClick={() => setShowTransform((v) => !v)}
                className="w-full flex items-center justify-between text-[11px] text-slate-300 hover:text-white"
              >
                <span className="flex items-center gap-1.5">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-amber-400" />
                  <span>{lang === 'bn' ? 'ট্রান্সফর্ম ও মাস্ক (Scale, Rotate, Mask)' : 'Transform & Mask Options'}</span>
                </span>
                {showTransform ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
              </button>

              {showTransform && (
                <div className="space-y-2.5 pt-2 border-t border-white/10">
                  <div>
                    <div className="flex justify-between text-[11px] text-slate-300 mb-1">
                      <span>{lang === 'bn' ? 'স্কেল' : 'Scale'}</span>
                      <span className="font-mono-num">{Math.round(activeLayer.scaleX * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={20}
                      max={250}
                      value={Math.round(activeLayer.scaleX * 100)}
                      onChange={(e) => {
                        const s = Number(e.target.value) / 100;
                        onUpdateLayer(activeLayer.id, { scaleX: s, scaleY: s }, false);
                      }}
                      onPointerUp={() => onUpdateLayer(activeLayer.id, { scaleX: activeLayer.scaleX }, true)}
                      className="w-full studio-range"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-[11px] text-slate-300 mb-1">
                      <span>{lang === 'bn' ? 'রোটেশন' : 'Rotate'}</span>
                      <span className="font-mono-num">{activeLayer.rotation}°</span>
                    </div>
                    <input
                      type="range"
                      min={-180}
                      max={180}
                      value={activeLayer.rotation}
                      onChange={(e) => onUpdateLayer(activeLayer.id, { rotation: Number(e.target.value) }, false)}
                      onPointerUp={() => onUpdateLayer(activeLayer.id, { rotation: activeLayer.rotation }, true)}
                      className="w-full studio-range"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => onUpdateLayer(activeLayer.id, { flipH: !activeLayer.flipH }, true)}
                      className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs border ${
                        activeLayer.flipH
                          ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
                          : 'bg-[#111419] border-white/10 text-slate-300'
                      }`}
                    >
                      <FlipHorizontal2 className="w-3.5 h-3.5" />
                      <span>{lang === 'bn' ? 'হরিজন্টাল ফ্লিপ' : 'Flip H'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateLayer(activeLayer.id, { flipV: !activeLayer.flipV }, true)}
                      className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs border ${
                        activeLayer.flipV
                          ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
                          : 'bg-[#111419] border-white/10 text-slate-300'
                      }`}
                    >
                      <FlipVertical2 className="w-3.5 h-3.5" />
                      <span>{lang === 'bn' ? 'ভার্টিকাল ফ্লিপ' : 'Flip V'}</span>
                    </button>
                  </div>

                  <div className="pt-2 border-t border-white/10 flex items-center justify-between">
                    <span className="text-xs text-slate-300">{t.maskToggle}</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={onActivateMaskBrush}
                        className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-300 text-[11px] hover:bg-amber-500/25"
                      >
                        <Paintbrush className="w-3 h-3" />
                        <span>{lang === 'bn' ? 'মাস্ক আঁকুন' : 'Paint Mask'}</span>
                      </button>
                      {activeLayer.maskDataUrl && (
                        <button
                          type="button"
                          onClick={() => onInvertMask(activeLayer.id)}
                          className="px-2 py-1 rounded-lg bg-white/10 text-slate-200 text-[11px] hover:bg-white/15"
                        >
                          {t.invertMask}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
