import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Brush,
  Camera,
  ChevronDown,
  Contrast,
  Crop,
  Download,
  Focus,
  FolderOpen,
  Grid,
  Images,
  Layers,
  Minus,
  Move,
  Plus,
  Redo2,
  Sliders,
  Sparkles,
  Type,
  Undo2,
  WifiOff,
  X,
} from 'lucide-react';
import { CameraModal } from './components/CameraModal';
import { ExportModal } from './components/ExportModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { CropRect, StudioCanvas } from './components/StudioCanvas';
import { LookPanel } from './components/panels/ColorAndFiltersPanel';
import { LayersPanel } from './components/panels/LayersPanel';
import { Passport4RPanel } from './components/panels/Passport4RPanel';
import { QuickStudioPanel } from './components/panels/QuickStudioPanel';
import { compositeDocumentToCanvas, loadImageCached, renderSingleLayerCanvas } from './engine/compositor';
import { CROP_PRESETS, DEFAULT_PRINT_4R_CONFIG } from './engine/passportAndPrint';
import {
  AiSegmentationGuidance,
  BgRemovalMode,
  inpaintMaskOffline,
  removeBackgroundOffline,
} from './engine/pixelEngine';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { STRINGS } from './i18n/strings';
import {
  DEFAULT_ADJUSTMENTS,
  DEFAULT_LAYER_STYLE,
  DEFAULT_PHOTO_BORDER,
  InspectorTab,
  Language,
  PhotoBorderConfig,
  Print4RConfig,
  SelectionState,
  StudioDocument,
  StudioLayer,
  ToolId,
} from './types/studio';
import {
  fileToNormalizedDataUrl,
  loadProjectOffline,
  saveProjectOffline,
  STUDIO_SAMPLES,
  urlToNormalizedDataUrl,
} from './utils/storage';

function createLayer(partial: Partial<StudioLayer> & { id: string; name: string; type: StudioLayer['type'] }): StudioLayer {
  return {
    visible: true,
    locked: false,
    opacity: 100,
    blendMode: 'source-over',
    x: 0,
    y: 0,
    scaleX: 1,
    scaleY: 1,
    rotation: 0,
    flipH: false,
    flipV: false,
    maskEnabled: true,
    adjustments: { ...DEFAULT_ADJUSTMENTS },
    filterPreset: 'none',
    filterIntensity: 100,
    styles: structuredClone(DEFAULT_LAYER_STYLE),
    ...partial,
  };
}

interface ToolSizeControlProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  buttonStep?: number;
  unit?: string;
  onChange: (next: number) => void;
  onCommit?: () => void;
}

const ToolSizeControl: React.FC<ToolSizeControlProps> = ({
  label,
  value,
  min,
  max,
  step = 1,
  buttonStep = 5,
  unit = '',
  onChange,
  onCommit,
}) => {
  const clamp = (v: number) => Math.min(max, Math.max(min, Math.round(v)));
  return (
    <div className="flex items-center gap-1.5 shrink-0">
      <span className="text-slate-400 text-[11px] whitespace-nowrap">{label}</span>
      <button
        type="button"
        onClick={() => {
          onChange(clamp(value - buttonStep));
          onCommit?.();
        }}
        disabled={value <= min}
        className="w-7 h-7 rounded-md bg-[#1c2028] border border-white/15 text-slate-200 hover:bg-white/10 active:scale-95 disabled:opacity-35 flex items-center justify-center shrink-0"
        title="-"
      >
        <Minus className="w-3.5 h-3.5" />
      </button>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={clamp(value)}
        onChange={(e) => onChange(Number(e.target.value))}
        onPointerUp={() => onCommit?.()}
        onKeyUp={() => onCommit?.()}
        className="w-20 sm:w-24 studio-range"
      />
      <button
        type="button"
        onClick={() => {
          onChange(clamp(value + buttonStep));
          onCommit?.();
        }}
        disabled={value >= max}
        className="w-7 h-7 rounded-md bg-[#1c2028] border border-white/15 text-slate-200 hover:bg-white/10 active:scale-95 disabled:opacity-35 flex items-center justify-center shrink-0"
        title="+"
      >
        <Plus className="w-3.5 h-3.5" />
      </button>
      <span className="font-mono-num text-[11px] text-amber-300 min-w-[36px] whitespace-nowrap">
        {clamp(value)}
        {unit}
      </span>
    </div>
  );
};

type ToolCategoryId = 'move' | 'crop' | 'select' | 'retouch' | 'paint' | 'text';

const TOOL_CATEGORIES: Array<{
  id: ToolCategoryId;
  icon: React.FC<{ className?: string }>;
  labelKey: string;
  defaultTool: ToolId;
  tools: Array<{ id: ToolId; labelKey: string }>;
}> = [
  {
    id: 'move',
    icon: Move,
    labelKey: 'groupMove',
    defaultTool: 'move',
    tools: [
      { id: 'move', labelKey: 'move' },
      { id: 'pan', labelKey: 'pan' },
    ],
  },
  {
    id: 'crop',
    icon: Crop,
    labelKey: 'groupCrop',
    defaultTool: 'crop',
    tools: [{ id: 'crop', labelKey: 'crop' }],
  },
  {
    id: 'select',
    icon: Focus,
    labelKey: 'groupSelect',
    defaultTool: 'subject-select',
    tools: [
      { id: 'subject-select', labelKey: 'subjectSelect' },
      { id: 'marquee-rect', labelKey: 'marqueeRect' },
      { id: 'marquee-ellipse', labelKey: 'marqueeEllipse' },
      { id: 'lasso', labelKey: 'lasso' },
      { id: 'magic-wand', labelKey: 'magicWand' },
    ],
  },
  {
    id: 'retouch',
    icon: Sparkles,
    labelKey: 'groupRetouch',
    defaultTool: 'smooth',
    tools: [
      { id: 'smooth', labelKey: 'smooth' },
      { id: 'heal', labelKey: 'heal' },
      { id: 'ai-remove', labelKey: 'aiRemove' },
      { id: 'dodge', labelKey: 'dodge' },
      { id: 'burn', labelKey: 'burn' },
      { id: 'clone', labelKey: 'clone' },
    ],
  },
  {
    id: 'paint',
    icon: Brush,
    labelKey: 'groupPaint',
    defaultTool: 'brush',
    tools: [
      { id: 'brush', labelKey: 'brush' },
      { id: 'eraser', labelKey: 'eraser' },
      { id: 'mask-brush', labelKey: 'maskBrush' },
      { id: 'eyedropper', labelKey: 'eyedropper' },
    ],
  },
  {
    id: 'text',
    icon: Type,
    labelKey: 'groupText',
    defaultTool: 'text',
    tools: [{ id: 'text', labelKey: 'textTool' }],
  },
];

export default function App() {
  const isOnline = useOnlineStatus();
  const [lang, setLang] = useState<Language>('bn');
  const t = STRINGS[lang];

  const [doc, setDoc] = useState<StudioDocument | null>(null);
  const [history, setHistory] = useState<StudioDocument[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);

  const [activeTool, setActiveTool] = useState<ToolId>('move');
  const [activeTab, setActiveTab] = useState<InspectorTab>('quick');
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);

  // Brush & Tool Options
  const [brushSize, setBrushSize] = useState(36);
  const [brushHardness, setBrushHardness] = useState(65);
  const [brushOpacity, setBrushOpacity] = useState(85);
  const [brushColor, setBrushColor] = useState('#f59e0b');
  const [maskBrushMode, setMaskBrushMode] = useState<'reveal' | 'hide'>('hide');
  const [wandTolerance, setWandTolerance] = useState(34);
  const [defaultTextSize, setDefaultTextSize] = useState(56);
  const [zoom, setZoom] = useState(1);
  const [compareMode, setCompareMode] = useState(false);
  const [cropPresetId, setCropPresetId] = useState('passport-3.5x4.5-in');
  const [cropRect, setCropRect] = useState<CropRect>({ x: 0, y: 0, w: 1000, h: 1000 });

  // Selection & AI Removal
  const [selection, setSelection] = useState<SelectionState>({ active: false, type: 'rect', feather: 0 });
  const aiMaskCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [aiMaskVersion, setAiMaskVersion] = useState(0);
  const [hasAiMarks, setHasAiMarks] = useState(false);

  // Background removal settings
  const [bgEngine, setBgEngine] = useState<'ai' | 'offline'>('ai');
  const [bgSensitivity, setBgSensitivity] = useState(50);
  const [bgFeather, setBgFeather] = useState(2);
  const [bgTightness, setBgTightness] = useState(2);
  const [bgMode, setBgMode] = useState<BgRemovalMode>('auto');
  const [isProcessingBg, setIsProcessingBg] = useState(false);
  const [isSelectingSubject, setIsSelectingSubject] = useState(false);
  const [bgError, setBgError] = useState<string | null>(null);
  const aiGuidanceCacheRef = useRef<Record<string, AiSegmentationGuidance>>({});

  // 4R Print Config
  const [printConfig, setPrintConfig] = useState<Print4RConfig>(DEFAULT_PRINT_4R_CONFIG);
  const [printSheetDataUrl, setPrintSheetDataUrl] = useState('');

  // Modals & Menus
  const [autoSmoothOnImport, setAutoSmoothOnImport] = useState(true);
  const [exportOpen, setExportOpen] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [samplesMenuOpen, setSamplesMenuOpen] = useState(false);
  const openFileRef = useRef<HTMLInputElement | null>(null);

  const commitDoc = useCallback(
    (nextDoc: StudioDocument, recordHistory = true) => {
      setDoc(nextDoc);
      if (recordHistory) {
        setHistory((prev) => {
          const sliced = prev.slice(0, historyIndex + 1);
          const appended = [...sliced, nextDoc].slice(-25);
          setHistoryIndex(appended.length - 1);
          return appended;
        });
      }
    },
    [historyIndex]
  );

  // Handle Android home-screen app shortcut actions
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const action = params.get('action');
    if (action === 'camera') {
      setCameraOpen(true);
      window.history.replaceState({}, '', '/');
    } else if (action === 'print4r') {
      setActiveTab('print-4r');
      setMobileSheetOpen(true);
      window.history.replaceState({}, '', '/');
    }
  }, []);

  // Load saved offline project or initialize with bundled studio portrait sample
  useEffect(() => {
    let mounted = true;
    (async () => {
      const saved = await loadProjectOffline();
      if (mounted && saved && saved.layers?.length > 0) {
        setDoc(saved);
        setHistory([saved]);
        setHistoryIndex(0);
        return;
      }
      try {
        const sample = STUDIO_SAMPLES[0];
        const { dataUrl, width, height } = await urlToNormalizedDataUrl(sample.url, 2400);
        if (!mounted) return;
        const initialDoc: StudioDocument = {
          id: 'doc-1',
          name: 'Studio Portrait',
          width,
          height,
          dpi: 300,
          passportGuideEnabled: false,
          passportBgColor: 'transparent',
          activeLayerId: 'layer-1',
          layers: [
            createLayer({
              id: 'layer-1',
              name: 'Main Portrait',
              type: 'image',
              imageDataUrl: dataUrl,
            }),
          ],
        };
        setDoc(initialDoc);
        setHistory([initialDoc]);
        setHistoryIndex(0);
      } catch {
        // Fallback blank canvas if sample fetch fails
        if (!mounted) return;
        const fallbackDoc: StudioDocument = {
          id: 'doc-1',
          name: 'Untitled Studio',
          width: 1050,
          height: 1350,
          dpi: 300,
          passportGuideEnabled: false,
          passportBgColor: '#ffffff',
          activeLayerId: 'layer-1',
          layers: [
            createLayer({
              id: 'layer-1',
              name: 'Canvas Fill',
              type: 'fill',
              fillColor: '#1c2028',
            }),
          ],
        };
        setDoc(fallbackDoc);
        setHistory([fallbackDoc]);
        setHistoryIndex(0);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  // Auto-save offline to IndexedDB
  useEffect(() => {
    if (!doc) return;
    const timer = window.setTimeout(() => {
      saveProjectOffline(doc);
    }, 800);
    return () => window.clearTimeout(timer);
  }, [doc]);

  const activeLayer = useMemo(
    () => doc?.layers.find((l) => l.id === doc.activeLayerId) ?? doc?.layers[0],
    [doc]
  );

  // Sync crop rectangle when entering crop tool or changing crop preset / document dimensions
  useEffect(() => {
    if (!doc || activeTool !== 'crop') return;
    const preset = CROP_PRESETS.find((p) => p.id === cropPresetId);
    if (!preset || !preset.ratio) {
      const margin = Math.round(Math.min(doc.width, doc.height) * 0.08);
      setCropRect({
        x: margin,
        y: margin,
        w: Math.max(40, doc.width - margin * 2),
        h: Math.max(40, doc.height - margin * 2),
      });
      return;
    }
    const targetRatio = preset.ratio;
    const docRatio = doc.width / doc.height;
    let w = doc.width;
    let h = doc.height;
    if (docRatio > targetRatio) {
      w = Math.round(doc.height * targetRatio);
    } else {
      h = Math.round(doc.width / targetRatio);
    }
    setCropRect({
      x: Math.round((doc.width - w) / 2),
      y: Math.round((doc.height - h) / 2),
      w,
      h,
    });
  }, [activeTool, cropPresetId, doc?.width, doc?.height]);

  const cropMaxDims = useMemo(() => {
    if (!doc) return { maxW: 1000, maxH: 1000, ratio: null as number | null };
    const preset = CROP_PRESETS.find((p) => p.id === cropPresetId);
    if (!preset || !preset.ratio) {
      return { maxW: doc.width, maxH: doc.height, ratio: null as number | null };
    }
    const ratio = preset.ratio;
    const docRatio = doc.width / doc.height;
    if (docRatio > ratio) {
      return { maxW: Math.round(doc.height * ratio), maxH: doc.height, ratio };
    }
    return { maxW: doc.width, maxH: Math.round(doc.width / ratio), ratio };
  }, [doc, cropPresetId]);

  const cropSizePct = useMemo(() => {
    if (!cropMaxDims.maxW) return 100;
    return Math.min(100, Math.max(15, Math.round((cropRect.w / cropMaxDims.maxW) * 100)));
  }, [cropRect.w, cropMaxDims.maxW]);

  const handleResizeCropPct = (nextPct: number) => {
    if (!doc) return;
    const clampedPct = Math.min(100, Math.max(15, nextPct));
    const aspect = cropMaxDims.ratio ?? cropRect.w / Math.max(1, cropRect.h);
    let nextW = Math.max(40, Math.min(doc.width, Math.round((cropMaxDims.maxW * clampedPct) / 100)));
    let nextH = Math.max(40, Math.round(nextW / Math.max(0.05, aspect)));
    if (nextH > doc.height) {
      nextH = doc.height;
      nextW = Math.max(40, Math.round(nextH * aspect));
    }
    const cx = cropRect.x + cropRect.w / 2;
    const cy = cropRect.y + cropRect.h / 2;
    const nextX = Math.max(0, Math.min(doc.width - nextW, Math.round(cx - nextW / 2)));
    const nextY = Math.max(0, Math.min(doc.height - nextH, Math.round(cy - nextH / 2)));
    setCropRect({ x: nextX, y: nextY, w: nextW, h: nextH });
  };

  const handleResizeSelectionRect = (nextPct: number) => {
    if (!doc || !selection.rect) return;
    const pct = Math.min(100, Math.max(5, nextPct));
    const curRect = selection.rect;
    const curBase = Math.max(curRect.w, curRect.h, 1);
    const maxDim = Math.max(doc.width, doc.height);
    const targetMax = Math.max(24, (maxDim * pct) / 100);
    const factor = targetMax / curBase;
    let nextW = Math.max(20, Math.min(doc.width, Math.round(curRect.w * factor)));
    let nextH = Math.max(20, Math.min(doc.height, Math.round(curRect.h * factor)));
    const cx = curRect.x + curRect.w / 2;
    const cy = curRect.y + curRect.h / 2;
    const nextX = Math.max(0, Math.min(doc.width - nextW, Math.round(cx - nextW / 2)));
    const nextY = Math.max(0, Math.min(doc.height - nextH, Math.round(cy - nextH / 2)));
    setSelection((prev) => ({
      ...prev,
      rect: { x: nextX, y: nextY, w: nextW, h: nextH },
    }));
  };

  const handleUndo = () => {
    if (historyIndex <= 0) return;
    const nextIdx = historyIndex - 1;
    setHistoryIndex(nextIdx);
    setDoc(history[nextIdx]);
  };

  const handleRedo = () => {
    if (historyIndex >= history.length - 1) return;
    const nextIdx = historyIndex + 1;
    setHistoryIndex(nextIdx);
    setDoc(history[nextIdx]);
  };

  const handleUpdateLayer = useCallback(
    (layerId: string, patch: Partial<StudioLayer>, commitHistory = true) => {
      if (!doc) return;
      const nextDoc: StudioDocument = {
        ...doc,
        layers: doc.layers.map((l) => (l.id === layerId ? { ...l, ...patch } : l)),
      };
      commitDoc(nextDoc, commitHistory);
    },
    [doc, commitDoc]
  );

  const loadNewDocumentFromDataUrl = (
    name: string,
    dataUrl: string,
    width: number,
    height: number,
    applyAutoSmooth = autoSmoothOnImport
  ) => {
    const newDoc: StudioDocument = {
      id: `doc-${Date.now()}`,
      name,
      width,
      height,
      dpi: 300,
      passportGuideEnabled: false,
      passportBgColor: 'transparent',
      activeLayerId: 'layer-1',
      layers: [
        createLayer({
          id: 'layer-1',
          name: name,
          type: 'image',
          imageDataUrl: dataUrl,
          adjustments: applyAutoSmooth
            ? { ...DEFAULT_ADJUSTMENTS, skinSmooth: 65, skinGlow: 25 }
            : { ...DEFAULT_ADJUSTMENTS },
        }),
      ],
    };
    setSelection({ active: false, type: 'rect', feather: 0 });
    setHasAiMarks(false);
    setZoom(1);
    commitDoc(newDoc, true);
  };

  const handleOpenFile = async (file: File) => {
    const { dataUrl, width, height } = await fileToNormalizedDataUrl(file, 2400);
    loadNewDocumentFromDataUrl(file.name.replace(/\.[^.]+$/, ''), dataUrl, width, height, autoSmoothOnImport);
  };

  const handleLoadSample = async (sampleUrl: string, sampleName: string) => {
    setSamplesMenuOpen(false);
    const { dataUrl, width, height } = await urlToNormalizedDataUrl(sampleUrl, 2400);
    loadNewDocumentFromDataUrl(sampleName, dataUrl, width, height, false);
  };

  // Layer Actions
  const handleMoveLayer = (id: string, dir: 'up' | 'down') => {
    if (!doc) return;
    const idx = doc.layers.findIndex((l) => l.id === id);
    if (idx < 0) return;
    const targetIdx = dir === 'up' ? idx + 1 : idx - 1;
    if (targetIdx < 0 || targetIdx >= doc.layers.length) return;
    const next = [...doc.layers];
    [next[idx], next[targetIdx]] = [next[targetIdx], next[idx]];
    commitDoc({ ...doc, layers: next }, true);
  };

  const handleDuplicateLayer = (id: string) => {
    if (!doc) return;
    const target = doc.layers.find((l) => l.id === id);
    if (!target) return;
    const copy = createLayer({
      ...structuredClone(target),
      id: `layer-${Date.now()}`,
      name: `${target.name} Copy`,
      x: target.x + 16,
      y: target.y + 16,
    });
    const idx = doc.layers.findIndex((l) => l.id === id);
    const next = [...doc.layers];
    next.splice(idx + 1, 0, copy);
    commitDoc({ ...doc, layers: next, activeLayerId: copy.id }, true);
  };

  const handleDeleteLayer = (id: string) => {
    if (!doc || doc.layers.length <= 1) return;
    const next = doc.layers.filter((l) => l.id !== id);
    const nextActive = doc.activeLayerId === id ? next[next.length - 1].id : doc.activeLayerId;
    commitDoc({ ...doc, layers: next, activeLayerId: nextActive }, true);
  };

  const handleMergeDown = (id: string) => {
    if (!doc) return;
    const idx = doc.layers.findIndex((l) => l.id === id);
    if (idx <= 0) return;
    const lower = doc.layers[idx - 1];
    const upper = doc.layers[idx];

    const c = document.createElement('canvas');
    c.width = doc.width;
    c.height = doc.height;
    const ctx = c.getContext('2d')!;
    const cLow = renderSingleLayerCanvas(lower, doc.width, doc.height);
    const cUp = renderSingleLayerCanvas(upper, doc.width, doc.height);
    ctx.globalAlpha = lower.opacity / 100;
    ctx.globalCompositeOperation = lower.blendMode;
    ctx.drawImage(cLow, 0, 0);
    ctx.globalAlpha = upper.opacity / 100;
    ctx.globalCompositeOperation = upper.blendMode;
    ctx.drawImage(cUp, 0, 0);

    const merged = createLayer({
      id: `layer-${Date.now()}`,
      name: `${lower.name} + ${upper.name}`,
      type: 'image',
      imageDataUrl: c.toDataURL('image/png'),
    });
    const next = [...doc.layers];
    next.splice(idx - 1, 2, merged);
    commitDoc({ ...doc, layers: next, activeLayerId: merged.id }, true);
  };

  const handleFlattenAll = () => {
    if (!doc) return;
    const c = document.createElement('canvas');
    compositeDocumentToCanvas(doc, c);
    const flat = createLayer({
      id: `layer-${Date.now()}`,
      name: 'Flattened Studio',
      type: 'image',
      imageDataUrl: c.toDataURL('image/png'),
    });
    commitDoc({ ...doc, layers: [flat], activeLayerId: flat.id }, true);
  };

  const handleAddImageLayer = async (file: File) => {
    if (!doc) return;
    const { dataUrl } = await fileToNormalizedDataUrl(file, 2400);
    const added = createLayer({
      id: `layer-${Date.now()}`,
      name: file.name.replace(/\.[^.]+$/, ''),
      type: 'image',
      imageDataUrl: dataUrl,
      originalImageDataUrl: dataUrl,
    });
    commitDoc({ ...doc, layers: [...doc.layers, added], activeLayerId: added.id }, true);
  };

  const handleAddTextLayer = (x = 0, y = 0) => {
    if (!doc) return;
    const fontSize = Math.max(14, Math.min(240, defaultTextSize));
    const added = createLayer({
      id: `layer-${Date.now()}`,
      name: lang === 'bn' ? 'টেক্সট লেয়ার' : 'Text Layer',
      type: 'text',
      text: lang === 'bn' ? 'স্টুডিও টেক্সট' : 'Studio Text',
      fontSize,
      textColor: brushColor,
      x: Math.round(x),
      y: Math.round(y),
    });
    commitDoc({ ...doc, layers: [...doc.layers, added], activeLayerId: added.id }, true);
    setActiveTab('layers');
    setMobileSheetOpen(true);
  };

  const handleAddFillLayer = () => {
    if (!doc) return;
    const added = createLayer({
      id: `layer-${Date.now()}`,
      name: lang === 'bn' ? 'সলিড কালার' : 'Color Fill',
      type: 'fill',
      fillColor: '#2563eb',
      opacity: 35,
      blendMode: 'overlay',
    });
    commitDoc({ ...doc, layers: [...doc.layers, added], activeLayerId: added.id }, true);
  };

  // Selection -> Layer Mask & Delete Selected Pixels
  const buildSelectionMaskCanvas = async (): Promise<HTMLCanvasElement | null> => {
    if (!doc || !selection.active) return null;
    const m = document.createElement('canvas');
    m.width = doc.width;
    m.height = doc.height;
    const ctx = m.getContext('2d')!;
    if (selection.feather > 0) {
      ctx.filter = `blur(${selection.feather}px)`;
    }
    if (selection.type === 'mask' && selection.maskDataUrl) {
      const img = await loadImageCached(selection.maskDataUrl);
      ctx.drawImage(img, 0, 0, doc.width, doc.height);
      ctx.filter = 'none';
      return m;
    }
    ctx.fillStyle = '#ffffff';
    if (selection.type === 'rect' && selection.rect) {
      ctx.fillRect(selection.rect.x, selection.rect.y, selection.rect.w, selection.rect.h);
    } else if (selection.type === 'ellipse' && selection.rect) {
      ctx.beginPath();
      ctx.ellipse(
        selection.rect.x + selection.rect.w / 2,
        selection.rect.y + selection.rect.h / 2,
        Math.max(1, selection.rect.w / 2),
        Math.max(1, selection.rect.h / 2),
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();
    } else if (selection.type === 'lasso' && selection.points && selection.points.length > 2) {
      ctx.beginPath();
      selection.points.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
      ctx.closePath();
      ctx.fill();
    }
    ctx.filter = 'none';
    return m;
  };

  const handleCreateMaskFromSelection = async () => {
    if (!doc || !activeLayer) return;
    const m = await buildSelectionMaskCanvas();
    if (!m) return;
    handleUpdateLayer(activeLayer.id, { maskDataUrl: m.toDataURL('image/png'), maskEnabled: true }, true);
    setSelection({ active: false, type: 'rect', feather: 0 });
  };

  const handleInvertSelection = async () => {
    if (!doc || !selection.active) return;
    const m = await buildSelectionMaskCanvas();
    if (!m) return;
    const ctx = m.getContext('2d')!;
    const imgData = ctx.getImageData(0, 0, doc.width, doc.height);
    const px = imgData.data;
    for (let i = 0; i < px.length; i += 4) {
      const inv = 255 - px[i + 3];
      px[i] = 255;
      px[i + 1] = 255;
      px[i + 2] = 255;
      px[i + 3] = inv;
    }
    ctx.putImageData(imgData, 0, 0);
    setSelection({ active: true, type: 'mask', maskDataUrl: m.toDataURL('image/png'), feather: 0 });
  };

  const handleCopySelectionToLayer = async () => {
    if (!doc || !activeLayer || !selection.active) return;
    const m = await buildSelectionMaskCanvas();
    if (!m) return;
    const rendered = renderSingleLayerCanvas(activeLayer, doc.width, doc.height, true);
    const ctx = rendered.getContext('2d')!;
    ctx.globalCompositeOperation = 'destination-in';
    ctx.drawImage(m, 0, 0);

    const copiedUrl = rendered.toDataURL('image/png');
    const copyLayer = createLayer({
      id: `layer-${Date.now()}`,
      name: lang === 'bn' ? 'সিলেক্টেড সাবজেক্ট' : 'Subject Cutout',
      type: 'image',
      imageDataUrl: copiedUrl,
      originalImageDataUrl: copiedUrl,
    });
    const idx = doc.layers.findIndex((l) => l.id === activeLayer.id);
    const nextLayers = [...doc.layers];
    nextLayers.splice(idx + 1, 0, copyLayer);
    commitDoc({ ...doc, layers: nextLayers, activeLayerId: copyLayer.id }, true);
    setSelection({ active: false, type: 'rect', feather: 0 });
    setActiveTool('move');
  };

  const handleAutoSkinSmooth = () => {
    if (!doc || !activeLayer) return;
    const current = activeLayer.adjustments.skinSmooth ?? 0;
    const nextSmooth = current > 0 ? 0 : 65;
    const nextGlow = current > 0 ? 0 : 25;
    handleUpdateLayer(
      activeLayer.id,
      {
        adjustments: {
          ...activeLayer.adjustments,
          skinSmooth: nextSmooth,
          skinGlow: nextGlow,
        },
      },
      true
    );
  };

  const handleSelectSubject = async (opts?: {
    targetPoint?: { x: number; y: number };
    targetBox?: { xmin: number; ymin: number; xmax: number; ymax: number };
  }) => {
    if (!doc || !activeLayer) return;
    setIsSelectingSubject(true);
    setBgError(null);
    try {
      const unmaskedLayer = { ...activeLayer, maskEnabled: false };
      const docLayerCanvas = renderSingleLayerCanvas(unmaskedLayer, doc.width, doc.height, true);

      let aiGuidance: AiSegmentationGuidance | undefined;
      if (isOnline) {
        const maxAiDim = 768;
        const aiScale = Math.min(1, maxAiDim / Math.max(docLayerCanvas.width, docLayerCanvas.height));
        const aiCanvas = document.createElement('canvas');
        aiCanvas.width = Math.max(64, Math.round(docLayerCanvas.width * aiScale));
        aiCanvas.height = Math.max(64, Math.round(docLayerCanvas.height * aiScale));
        const aiCtx = aiCanvas.getContext('2d')!;
        aiCtx.imageSmoothingEnabled = true;
        aiCtx.imageSmoothingQuality = 'high';
        aiCtx.drawImage(docLayerCanvas, 0, 0, aiCanvas.width, aiCanvas.height);

        const jpegDataUrl = aiCanvas.toDataURL('image/jpeg', 0.88);
        const resp = await fetch('/api/ai-remove-bg', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageBase64: jpegDataUrl,
            mimeType: 'image/jpeg',
            mode: bgMode,
            targetPoint: opts?.targetPoint,
            targetBox: opts?.targetBox,
          }),
        });
        const payload = await resp.json().catch(() => ({}));
        if (!resp.ok) {
          throw new Error(
            payload?.error ||
              (lang === 'bn'
                ? 'সাবজেক্ট সিলেক্ট করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।'
                : 'Subject selection request failed.')
          );
        }
        aiGuidance = payload as AiSegmentationGuidance;
      }

      const { maskCanvas } = removeBackgroundOffline(
        docLayerCanvas,
        bgSensitivity,
        bgFeather,
        bgMode,
        bgTightness,
        aiGuidance
      );

      setSelection((prev) => ({
        active: true,
        type: 'mask',
        maskDataUrl: maskCanvas.toDataURL('image/png'),
        feather: prev.feather,
      }));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Subject selection failed.';
      setBgError(msg);
    } finally {
      setIsSelectingSubject(false);
    }
  };

  const handleDeleteSelectedPixels = async () => {
    if (!doc || !activeLayer || activeLayer.type !== 'image' || !activeLayer.imageDataUrl) return;
    const m = await buildSelectionMaskCanvas();
    if (!m) return;
    const rendered = renderSingleLayerCanvas(activeLayer, doc.width, doc.height, true);
    const ctx = rendered.getContext('2d')!;
    ctx.globalCompositeOperation = 'destination-out';
    ctx.drawImage(m, 0, 0);
    handleUpdateLayer(
      activeLayer.id,
      { imageDataUrl: rendered.toDataURL('image/png'), x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0 },
      true
    );
    setSelection({ active: false, type: 'rect', feather: 0 });
  };

  const handleInvertMask = async (layerId: string) => {
    if (!doc) return;
    const l = doc.layers.find((x) => x.id === layerId);
    if (!l?.maskDataUrl) return;
    const img = await loadImageCached(l.maskDataUrl);
    const c = document.createElement('canvas');
    c.width = doc.width;
    c.height = doc.height;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(img, 0, 0, doc.width, doc.height);
    const imgData = ctx.getImageData(0, 0, doc.width, doc.height);
    const px = imgData.data;
    for (let i = 0; i < px.length; i += 4) {
      const inv = 255 - px[i + 3];
      px[i] = 255;
      px[i + 1] = 255;
      px[i + 2] = 255;
      px[i + 3] = inv;
    }
    ctx.putImageData(imgData, 0, 0);
    handleUpdateLayer(layerId, { maskDataUrl: c.toDataURL('image/png'), maskEnabled: true }, true);
  };

  // Crop & Passport Preset Execution
  const handleApplyCrop = (
    rect: { x: number; y: number; w: number; h: number },
    targetW?: number,
    targetH?: number,
    isPassport?: boolean
  ) => {
    if (!doc) return;
    const outW = targetW ?? Math.max(40, rect.w);
    const outH = targetH ?? Math.max(40, rect.h);

    const updatedLayers = doc.layers.map((layer) => {
      const rendered = renderSingleLayerCanvas(layer, doc.width, doc.height, true);
      const cropped = document.createElement('canvas');
      cropped.width = outW;
      cropped.height = outH;
      const ctx = cropped.getContext('2d')!;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(rendered, rect.x, rect.y, rect.w, rect.h, 0, 0, outW, outH);
      const croppedUrl = cropped.toDataURL('image/png');
      return createLayer({
        ...layer,
        type: 'image',
        imageDataUrl: croppedUrl,
        originalImageDataUrl: croppedUrl,
        x: 0,
        y: 0,
        scaleX: 1,
        scaleY: 1,
        rotation: 0,
        flipH: false,
        flipV: false,
        maskDataUrl: undefined,
        maskEnabled: false,
      });
    });

    commitDoc(
      {
        ...doc,
        width: outW,
        height: outH,
        layers: updatedLayers,
        passportGuideEnabled: isPassport ? true : doc.passportGuideEnabled,
      },
      true
    );
    setActiveTool('move');
  };

  const handleApplyPassportPreset = (presetId: 'passport-3.5x4.5-in' | 'passport-35x45-mm' | 'passport-2x2-in') => {
    setCropPresetId(presetId);
    setActiveTool('crop');
    setMobileSheetOpen(false);
  };

  // AI + Offline Studio Background Removal (non-destructive using originalImageDataUrl at full native resolution)
  const handleRemoveBg = async (forceOffline = false) => {
    if (!doc || !activeLayer || activeLayer.type !== 'image' || !activeLayer.imageDataUrl) return;
    setIsProcessingBg(true);
    setBgError(null);
    await new Promise((r) => setTimeout(r, 20));
    try {
      const sourceUrl = activeLayer.originalImageDataUrl ?? activeLayer.imageDataUrl;
      const sourceImg = await loadImageCached(sourceUrl);
      const sourceCanvas = document.createElement('canvas');
      sourceCanvas.width = sourceImg.naturalWidth || sourceImg.width;
      sourceCanvas.height = sourceImg.naturalHeight || sourceImg.height;
      const sCtx = sourceCanvas.getContext('2d')!;
      sCtx.imageSmoothingEnabled = true;
      sCtx.imageSmoothingQuality = 'high';
      sCtx.drawImage(sourceImg, 0, 0);

      let aiGuidance: AiSegmentationGuidance | undefined;
      const useAi = bgEngine === 'ai' && isOnline && !forceOffline;

      if (useAi) {
        const cacheKey = `${activeLayer.id}::${bgMode}::${sourceUrl.length}`;
        if (aiGuidanceCacheRef.current[cacheKey]) {
          aiGuidance = aiGuidanceCacheRef.current[cacheKey];
        } else {
          // Prepare compact <= 768px JPEG for fast AI vision analysis
          const maxAiDim = 768;
          const aiScale = Math.min(1, maxAiDim / Math.max(sourceCanvas.width, sourceCanvas.height));
          const aiCanvas = document.createElement('canvas');
          aiCanvas.width = Math.max(64, Math.round(sourceCanvas.width * aiScale));
          aiCanvas.height = Math.max(64, Math.round(sourceCanvas.height * aiScale));
          const aiCtx = aiCanvas.getContext('2d')!;
          aiCtx.imageSmoothingEnabled = true;
          aiCtx.imageSmoothingQuality = 'high';
          aiCtx.drawImage(sourceCanvas, 0, 0, aiCanvas.width, aiCanvas.height);

          const jpegDataUrl = aiCanvas.toDataURL('image/jpeg', 0.88);
          const resp = await fetch('/api/ai-remove-bg', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              imageBase64: jpegDataUrl,
              mimeType: 'image/jpeg',
              mode: bgMode,
            }),
          });
          const payload = await resp.json().catch(() => ({}));
          if (!resp.ok) {
            throw new Error(
              payload?.error ||
                (lang === 'bn'
                  ? 'AI ব্যাকগ্রাউন্ড রিমুভ করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।'
                  : 'AI background removal request failed.')
            );
          }
          aiGuidance = payload as AiSegmentationGuidance;
          aiGuidanceCacheRef.current[cacheKey] = aiGuidance;
        }
      }

      const { opaqueRgbCanvas, maskCanvas } = removeBackgroundOffline(
        sourceCanvas,
        bgSensitivity,
        bgFeather,
        bgMode,
        bgTightness,
        aiGuidance
      );

      // Align maskCanvas to document space using the layer's current transform
      const docMaskCanvas = document.createElement('canvas');
      docMaskCanvas.width = doc.width;
      docMaskCanvas.height = doc.height;
      const dmCtx = docMaskCanvas.getContext('2d')!;
      dmCtx.imageSmoothingEnabled = true;
      dmCtx.imageSmoothingQuality = 'high';
      dmCtx.save();
      dmCtx.translate(doc.width / 2 + activeLayer.x, doc.height / 2 + activeLayer.y);
      dmCtx.rotate((activeLayer.rotation * Math.PI) / 180);
      dmCtx.scale(
        activeLayer.scaleX * (activeLayer.flipH ? -1 : 1),
        activeLayer.scaleY * (activeLayer.flipV ? -1 : 1)
      );
      dmCtx.drawImage(maskCanvas, -maskCanvas.width / 2, -maskCanvas.height / 2);
      dmCtx.restore();

      const rgbUrl = opaqueRgbCanvas.toDataURL('image/png');
      const maskUrl = docMaskCanvas.toDataURL('image/png');
      const nextDoc: StudioDocument = {
        ...doc,
        layers: doc.layers.map((l) =>
          l.id === activeLayer.id
            ? {
                ...l,
                originalImageDataUrl: sourceUrl,
                imageDataUrl: rgbUrl,
                maskDataUrl: maskUrl,
                maskEnabled: true,
              }
            : l
        ),
      };
      commitDoc(nextDoc, true);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'AI background removal failed.';
      setBgError(msg);
    } finally {
      setIsProcessingBg(false);
    }
  };

  const handleRestoreOriginalBg = () => {
    if (!doc || !activeLayer || !activeLayer.originalImageDataUrl) return;
    handleUpdateLayer(
      activeLayer.id,
      {
        imageDataUrl: activeLayer.originalImageDataUrl,
        maskDataUrl: undefined,
        maskEnabled: false,
      },
      true
    );
  };

  // Offline AI Object Removal (Inpainting)
  const handleApplyAiRemoval = () => {
    if (!doc || !activeLayer || !aiMaskCanvasRef.current) return;
    const rendered = renderSingleLayerCanvas(activeLayer, doc.width, doc.height, true);
    const cleaned = inpaintMaskOffline(rendered, aiMaskCanvasRef.current);
    // Clear AI mask
    const mCtx = aiMaskCanvasRef.current.getContext('2d')!;
    mCtx.clearRect(0, 0, aiMaskCanvasRef.current.width, aiMaskCanvasRef.current.height);
    setHasAiMarks(false);
    setAiMaskVersion((v) => v + 1);

    handleUpdateLayer(
      activeLayer.id,
      {
        type: 'image',
        imageDataUrl: cleaned.toDataURL('image/png'),
        x: 0,
        y: 0,
        scaleX: 1,
        scaleY: 1,
        rotation: 0,
      },
      true
    );
  };

  const handleClearAiMarks = () => {
    if (!aiMaskCanvasRef.current) return;
    aiMaskCanvasRef.current.getContext('2d')!.clearRect(0, 0, aiMaskCanvasRef.current.width, aiMaskCanvasRef.current.height);
    setHasAiMarks(false);
    setAiMaskVersion((v) => v + 1);
  };

  if (!doc) {
    return (
      <div className="h-screen w-screen bg-[#0d0f13] flex items-center justify-center text-slate-300 text-sm">
        Loading ChobiStudio...
      </div>
    );
  }

  const showBrushOptions = ['brush', 'eraser', 'heal', 'smooth', 'dodge', 'burn', 'clone', 'ai-remove', 'mask-brush'].includes(activeTool);
  const activeCategory =
    TOOL_CATEGORIES.find((cat) => cat.tools.some((item) => item.id === activeTool)) ?? TOOL_CATEGORIES[0];

  return (
    <div className="h-screen w-screen flex flex-col bg-[#0d0f13] text-slate-100 overflow-hidden">
      {/* Hidden Print-Only Sheet */}
      {printSheetDataUrl && (
        <img src={printSheetDataUrl} alt="Print Sheet" className="hidden print-only-sheet" />
      )}

      {/* Clean 3-Zone Top Studio Header */}
      <header className="no-print h-13 shrink-0 flex items-center justify-between gap-3 px-3 sm:px-4 bg-[#15181e] border-b border-white/10 z-30">
        {/* Zone 1: Brand Wordmark */}
        <div className="flex items-center gap-2 shrink-0">
          <img src="/icon.svg" alt="ChobiStudio" className="w-7 h-7 rounded-lg" />
          <span className="font-display text-base font-bold tracking-tight text-white whitespace-nowrap">
            {t.appName}
          </span>
        </div>

        {/* Zone 2: Clean File, Samples/Camera, Undo/Redo & Compare */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <input
            ref={openFileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleOpenFile(f);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => openFileRef.current?.click()}
            className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-white/10 text-xs font-medium text-white hover:bg-white/15 whitespace-nowrap shrink-0 min-h-[36px]"
          >
            <FolderOpen className="w-3.5 h-3.5 text-amber-400" />
            <span className="hidden sm:inline">{t.openPhoto}</span>
          </button>

          <button
            type="button"
            onClick={() => setCameraOpen(true)}
            className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-amber-500/20 border border-amber-500/40 text-xs font-semibold text-amber-300 hover:bg-amber-500/30 whitespace-nowrap shrink-0 min-h-[36px]"
            title={t.camera}
          >
            <Camera className="w-3.5 h-3.5" />
            <span>{t.camera}</span>
          </button>

          {/* Combined Samples + Camera Picker */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setSamplesMenuOpen((o) => !o)}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/5 border border-white/10 text-xs font-medium text-slate-200 hover:bg-white/10 whitespace-nowrap shrink-0 min-h-[36px]"
            >
              <Images className="w-3.5 h-3.5 text-amber-400" />
              <span className="hidden md:inline">{t.samples}</span>
              <ChevronDown className="w-3 h-3 text-slate-400" />
            </button>
            {samplesMenuOpen && (
              <div className="fixed sm:absolute top-14 sm:top-full right-3 sm:right-0 sm:mt-1.5 w-60 rounded-xl bg-[#1c2028] border border-white/15 shadow-2xl p-1.5 z-50 space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    setSamplesMenuOpen(false);
                    setCameraOpen(true);
                  }}
                  className="w-full flex items-center gap-2.5 p-2 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 text-left text-amber-300"
                >
                  <Camera className="w-4 h-4 shrink-0" />
                  <span className="text-xs font-semibold">{lang === 'bn' ? 'ক্যামেরায় ছবি তুলুন' : 'Take Camera Photo'}</span>
                </button>
                <div className="h-px bg-white/10" />
                {STUDIO_SAMPLES.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => handleLoadSample(s.url, lang === 'bn' ? s.labelBn : s.labelEn)}
                    className="w-full flex items-center gap-2.5 p-2 rounded-lg hover:bg-white/10 text-left"
                  >
                    <img src={s.url} alt={s.labelEn} className="w-9 h-9 rounded-md object-cover shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-white truncate">
                        {lang === 'bn' ? s.labelBn : s.labelEn}
                      </div>
                      <div className="text-[11px] font-mono-num text-slate-400">{s.aspect}</div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="h-5 w-px bg-white/10 mx-0.5 hidden sm:block" />

          <button
            type="button"
            onClick={handleUndo}
            disabled={historyIndex <= 0}
            className="p-2 rounded-lg text-slate-200 hover:bg-white/10 disabled:opacity-30 min-w-[36px] min-h-[36px] flex items-center justify-center"
            title={t.undo}
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={historyIndex >= history.length - 1}
            className="p-2 rounded-lg text-slate-200 hover:bg-white/10 disabled:opacity-30 min-w-[36px] min-h-[36px] flex items-center justify-center"
            title={t.redo}
          >
            <Redo2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setCompareMode((c) => !c)}
            className={`hidden sm:flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border whitespace-nowrap shrink-0 min-h-[36px] ${
              compareMode
                ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
                : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
            }`}
          >
            <Contrast className="w-3.5 h-3.5" />
            <span>{t.compare}</span>
          </button>

          <button
            type="button"
            onClick={() => setLang((l) => (l === 'bn' ? 'en' : 'bn'))}
            className="px-2 py-1.5 rounded-lg bg-white/5 border border-white/10 text-xs font-medium text-slate-200 hover:bg-white/10 whitespace-nowrap shrink-0 min-h-[36px]"
          >
            {lang === 'bn' ? 'EN' : 'বাংলা'}
          </button>

          <PWAInstallButton lang={lang} />
        </div>

        {/* Zone 3: Primary Export CTA */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setExportOpen(true)}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0 min-h-[36px]"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{t.exportBtn}</span>
          </button>
        </div>
      </header>

      {/* Main Studio Workspace */}
      <div className="no-print flex-1 flex min-h-0 overflow-hidden">
        {/* Left Categorized Tool Rail with Clear Labels (Desktop) */}
        <aside className="hidden lg:flex flex-col w-[68px] shrink-0 bg-[#15181e] border-r border-white/10 py-2.5 px-1.5 items-center gap-1.5 overflow-y-auto studio-scroll">
          {TOOL_CATEGORIES.map((cat) => {
            const Icon = cat.icon;
            const active = activeCategory.id === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  if (!active) setActiveTool(cat.defaultTool);
                }}
                className={`w-full py-2 px-1 rounded-xl flex flex-col items-center justify-center gap-1 transition-colors shrink-0 ${
                  active
                    ? 'bg-amber-500 text-slate-950 font-semibold shadow-md shadow-amber-500/20'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="text-[10px] leading-none whitespace-nowrap">{t[cat.labelKey]}</span>
              </button>
            );
          })}
        </aside>

        {/* Center Column: Clean Sub-Tools + Tool Options Strip + Canvas Viewport */}
        <main className="flex-1 flex flex-col min-w-0 min-h-0 relative">
          {/* Contextual Tool & Sub-Tool Bar */}
          <div className="min-h-10 shrink-0 px-3 py-1 bg-[#12151b] border-b border-white/10 flex items-center justify-between gap-3 overflow-x-auto no-scrollbar text-xs">
            <div className="flex items-center gap-2 shrink-0">
              {activeCategory.tools.length > 1 ? (
                <div className="flex items-center gap-1 bg-[#1c2028] p-0.5 rounded-lg border border-white/10">
                  {activeCategory.tools.map((sub) => (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => setActiveTool(sub.id)}
                      className={`px-2 py-1 rounded-md text-[11px] font-medium whitespace-nowrap transition-colors ${
                        activeTool === sub.id
                          ? 'bg-amber-500 text-slate-950 font-semibold'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {t[sub.labelKey]}
                    </button>
                  ))}
                </div>
              ) : (
                <span className="font-medium text-amber-400 whitespace-nowrap">
                  {t[activeCategory.tools[0].labelKey]}
                </span>
              )}

              {showBrushOptions && (
                <div className="flex items-center gap-3">
                  <ToolSizeControl
                    label={lang === 'bn' ? 'সাইজ' : 'Size'}
                    value={brushSize}
                    min={4}
                    max={300}
                    step={1}
                    buttonStep={8}
                    unit="px"
                    onChange={setBrushSize}
                  />

                  {activeTool !== 'ai-remove' && (
                    <div className="flex items-center gap-1.5">
                      <span className="text-slate-400 text-[11px]">{lang === 'bn' ? 'অপাসিটি' : 'Flow'}</span>
                      <input
                        type="range"
                        min={10}
                        max={100}
                        value={brushOpacity}
                        onChange={(e) => setBrushOpacity(Number(e.target.value))}
                        className="w-16 studio-range"
                      />
                      <span className="font-mono-num text-[11px] text-slate-200 w-8">{brushOpacity}%</span>
                    </div>
                  )}

                  {activeTool === 'smooth' && activeLayer && (
                    <div className="flex items-center gap-2 pl-1 border-l border-white/10">
                      <button
                        type="button"
                        onClick={handleAutoSkinSmooth}
                        className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap ${
                          (activeLayer.adjustments.skinSmooth ?? 0) > 0
                            ? 'bg-emerald-500 text-slate-950'
                            : 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                        }`}
                      >
                        <Sparkles className="w-3 h-3" />
                        <span>{t.autoSkinSmooth}</span>
                      </button>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={activeLayer.adjustments.skinSmooth ?? 0}
                        onChange={(e) =>
                          handleUpdateLayer(
                            activeLayer.id,
                            {
                              adjustments: {
                                ...activeLayer.adjustments,
                                skinSmooth: Number(e.target.value),
                              },
                            },
                            false
                          )
                        }
                        onPointerUp={() => handleUpdateLayer(activeLayer.id, {}, true)}
                        className="w-20 studio-range"
                        title={t.skinSmoothness}
                      />
                      <span className="font-mono-num text-[11px] text-amber-300 w-7">
                        {activeLayer.adjustments.skinSmooth ?? 0}
                      </span>
                    </div>
                  )}

                  {activeTool === 'brush' && (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="color"
                        value={brushColor}
                        onChange={(e) => setBrushColor(e.target.value)}
                        className="w-6 h-6 rounded border border-white/20 bg-transparent cursor-pointer"
                      />
                    </div>
                  )}

                  {activeTool === 'mask-brush' && (
                    <div className="flex items-center gap-1 bg-[#1c2028] p-0.5 rounded-lg border border-white/10">
                      <button
                        type="button"
                        onClick={() => setMaskBrushMode('hide')}
                        className={`px-2 py-0.5 rounded text-[11px] ${
                          maskBrushMode === 'hide' ? 'bg-amber-500 text-slate-950 font-semibold' : 'text-slate-300'
                        }`}
                      >
                        {lang === 'bn' ? 'লুকান' : 'Hide'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setMaskBrushMode('reveal')}
                        className={`px-2 py-0.5 rounded text-[11px] ${
                          maskBrushMode === 'reveal' ? 'bg-amber-500 text-slate-950 font-semibold' : 'text-slate-300'
                        }`}
                      >
                        {lang === 'bn' ? 'দেখান' : 'Reveal'}
                      </button>
                    </div>
                  )}

                  {['brush', 'eraser', 'mask-brush'].includes(activeTool) && (
                    <div className="hidden sm:flex items-center gap-1.5">
                      <span className="text-slate-400 text-[11px]">{lang === 'bn' ? 'হার্ডনেস' : 'Hardness'}</span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={brushHardness}
                        onChange={(e) => setBrushHardness(Number(e.target.value))}
                        className="w-16 studio-range"
                      />
                    </div>
                  )}
                </div>
              )}

              {activeTool === 'move' && activeLayer && (
                <div className="flex items-center gap-2.5">
                  <ToolSizeControl
                    label={lang === 'bn' ? 'ছবির সাইজ' : 'Layer Size'}
                    value={Math.round(activeLayer.scaleX * 100)}
                    min={20}
                    max={250}
                    step={2}
                    buttonStep={10}
                    unit="%"
                    onChange={(nextPct) => {
                      const scale = Number((nextPct / 100).toFixed(2));
                      handleUpdateLayer(activeLayer.id, { scaleX: scale, scaleY: scale }, false);
                    }}
                    onCommit={() => handleUpdateLayer(activeLayer.id, {}, true)}
                  />
                  {Math.round(activeLayer.scaleX * 100) !== 100 && (
                    <button
                      type="button"
                      onClick={() => handleUpdateLayer(activeLayer.id, { scaleX: 1, scaleY: 1, x: 0, y: 0 }, true)}
                      className="px-2 py-1 rounded-md bg-white/10 text-[11px] text-slate-200 hover:bg-white/15 whitespace-nowrap"
                    >
                      100%
                    </button>
                  )}
                </div>
              )}

              {(activeTool === 'pan' || activeTool === 'eyedropper') && (
                <ToolSizeControl
                  label={lang === 'bn' ? 'জুম সাইজ' : 'View Size'}
                  value={Math.round(zoom * 100)}
                  min={25}
                  max={400}
                  step={5}
                  buttonStep={15}
                  unit="%"
                  onChange={(nextPct) => setZoom(Number((nextPct / 100).toFixed(2)))}
                />
              )}

              {activeTool === 'text' && (
                <div className="flex items-center gap-2.5">
                  <ToolSizeControl
                    label={lang === 'bn' ? 'টেক্সট সাইজ' : 'Text Size'}
                    value={activeLayer?.type === 'text' ? (activeLayer.fontSize ?? defaultTextSize) : defaultTextSize}
                    min={14}
                    max={240}
                    step={2}
                    buttonStep={6}
                    unit="px"
                    onChange={(nextPx) => {
                      setDefaultTextSize(nextPx);
                      if (activeLayer?.type === 'text') {
                        handleUpdateLayer(activeLayer.id, { fontSize: nextPx }, false);
                      }
                    }}
                    onCommit={() => {
                      if (activeLayer?.type === 'text') {
                        handleUpdateLayer(activeLayer.id, {}, true);
                      }
                    }}
                  />
                  <input
                    type="color"
                    value={activeLayer?.type === 'text' ? (activeLayer.textColor ?? brushColor) : brushColor}
                    onChange={(e) => {
                      setBrushColor(e.target.value);
                      if (activeLayer?.type === 'text') {
                        handleUpdateLayer(activeLayer.id, { textColor: e.target.value }, true);
                      }
                    }}
                    className="w-6 h-6 rounded border border-white/20 bg-transparent cursor-pointer shrink-0"
                  />
                </div>
              )}

              {activeTool === 'subject-select' && (
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    disabled={isSelectingSubject}
                    onClick={() => handleSelectSubject()}
                    className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500 text-slate-950 text-[11px] font-semibold hover:bg-amber-400 disabled:opacity-50 whitespace-nowrap"
                  >
                    <Focus className="w-3 h-3" />
                    <span>
                      {isSelectingSubject
                        ? lang === 'bn'
                          ? 'সিলেক্ট হচ্ছে...'
                          : 'Selecting...'
                        : lang === 'bn'
                        ? 'সাবজেক্ট সিলেক্ট করুন'
                        : 'Select Subject'}
                    </span>
                  </button>
                  <ToolSizeControl
                    label={lang === 'bn' ? 'এজ সাইজ' : 'Edge Size'}
                    value={selection.active ? selection.feather : bgFeather}
                    min={0}
                    max={selection.active ? 40 : 15}
                    step={1}
                    buttonStep={2}
                    unit="px"
                    onChange={(nextVal) => {
                      if (selection.active) {
                        setSelection((prev) => ({ ...prev, feather: nextVal }));
                      } else {
                        setBgFeather(nextVal);
                      }
                    }}
                  />
                  {bgError && (
                    <span className="text-[11px] text-rose-300 truncate max-w-[220px]">{bgError}</span>
                  )}
                </div>
              )}

              {(activeTool === 'marquee-rect' || activeTool === 'marquee-ellipse' || activeTool === 'lasso') && (
                <div className="flex items-center gap-3">
                  {selection.active && selection.rect && (activeTool === 'marquee-rect' || activeTool === 'marquee-ellipse') && (
                    <ToolSizeControl
                      label={lang === 'bn' ? 'সিলেকশন সাইজ' : 'Box Size'}
                      value={Math.min(
                        100,
                        Math.max(
                          5,
                          Math.round(
                            (Math.max(selection.rect.w, selection.rect.h) / Math.max(doc.width, doc.height)) * 100
                          )
                        )
                      )}
                      min={5}
                      max={100}
                      step={1}
                      buttonStep={6}
                      unit="%"
                      onChange={handleResizeSelectionRect}
                    />
                  )}
                  <ToolSizeControl
                    label={lang === 'bn' ? 'সফট এজ' : 'Feather'}
                    value={selection.feather}
                    min={0}
                    max={40}
                    step={1}
                    buttonStep={3}
                    unit="px"
                    onChange={(nextVal) => setSelection((prev) => ({ ...prev, feather: nextVal }))}
                  />
                </div>
              )}

              {activeTool === 'magic-wand' && (
                <div className="flex items-center gap-3">
                  <ToolSizeControl
                    label={lang === 'bn' ? 'সিলেক্ট সাইজ' : 'Area Size'}
                    value={wandTolerance}
                    min={5}
                    max={95}
                    step={1}
                    buttonStep={5}
                    onChange={setWandTolerance}
                  />
                  {selection.active && (
                    <ToolSizeControl
                      label={lang === 'bn' ? 'সফট এজ' : 'Feather'}
                      value={selection.feather}
                      min={0}
                      max={40}
                      step={1}
                      buttonStep={3}
                      unit="px"
                      onChange={(nextVal) => setSelection((prev) => ({ ...prev, feather: nextVal }))}
                    />
                  )}
                </div>
              )}

              {activeTool === 'crop' && (
                <div className="flex items-center gap-2.5">
                  <select
                    value={cropPresetId}
                    onChange={(e) => setCropPresetId(e.target.value)}
                    className="rounded-lg bg-[#1c2028] border border-white/15 px-2.5 py-1 text-xs text-slate-100"
                  >
                    {CROP_PRESETS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {lang === 'bn' ? p.labelBn : p.labelEn}
                      </option>
                    ))}
                  </select>
                  <ToolSizeControl
                    label={lang === 'bn' ? 'ফ্রেম সাইজ' : 'Frame Size'}
                    value={cropSizePct}
                    min={15}
                    max={100}
                    step={1}
                    buttonStep={5}
                    unit="%"
                    onChange={handleResizeCropPct}
                  />
                </div>
              )}
            </div>

            {/* Clean unboxed tabular document metadata */}
            <div className="hidden md:flex items-center gap-2 text-[11px] text-slate-400 font-mono-num whitespace-nowrap shrink-0">
              <span>{doc.width} × {doc.height} px</span>
              <span aria-hidden="true">·</span>
              <span>{doc.dpi} DPI</span>
              <span aria-hidden="true">·</span>
              <span>{doc.layers.length} {lang === 'bn' ? 'লেয়ার' : 'layers'}</span>
            </div>
          </div>

          {/* Interactive Canvas */}
          <StudioCanvas
            doc={doc}
            activeTool={activeTool}
            brushSize={brushSize}
            brushHardness={brushHardness}
            brushOpacity={brushOpacity}
            brushColor={brushColor}
            maskBrushMode={maskBrushMode}
            wandTolerance={wandTolerance}
            zoom={zoom}
            setZoom={setZoom}
            compareMode={compareMode}
            selection={selection}
            setSelection={setSelection}
            cropPresetId={cropPresetId}
            setCropPresetId={setCropPresetId}
            cropRect={cropRect}
            setCropRect={setCropRect}
            aiMaskVersion={aiMaskVersion}
            aiMaskCanvasRef={aiMaskCanvasRef}
            hasAiMarks={hasAiMarks}
            setHasAiMarks={setHasAiMarks}
            onApplyAiRemoval={handleApplyAiRemoval}
            onClearAiMarks={handleClearAiMarks}
            onUpdateLayer={handleUpdateLayer}
            onApplyCrop={handleApplyCrop}
            onCancelTool={() => setActiveTool('move')}
            onPickColor={(hex) => {
              setBrushColor(hex);
              setActiveTool('brush');
            }}
            isSelectingSubject={isSelectingSubject}
            onSelectSubject={handleSelectSubject}
            onInvertSelection={handleInvertSelection}
            onCopySelectionToLayer={handleCopySelectionToLayer}
            onAutoSkinSmooth={handleAutoSkinSmooth}
            onCreateMaskFromSelection={handleCreateMaskFromSelection}
            onDeleteSelectedPixels={handleDeleteSelectedPixels}
            onPlaceTextAt={handleAddTextLayer}
            lang={lang}
          />

          {/* Mobile Clean 6-Category Tool Strip */}
          <div className="lg:hidden shrink-0 h-11 bg-[#12151b] border-t border-white/10 flex items-center justify-around gap-1 px-2 overflow-x-auto no-scrollbar">
            {TOOL_CATEGORIES.map((cat) => {
              const Icon = cat.icon;
              const active = activeCategory.id === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    if (!active) setActiveTool(cat.defaultTool);
                  }}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs whitespace-nowrap shrink-0 min-h-[36px] ${
                    active
                      ? 'bg-amber-500 text-slate-950 font-semibold'
                      : 'bg-[#1c2028] text-slate-300'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{t[cat.labelKey]}</span>
                </button>
              );
            })}
          </div>
        </main>

        {/* Right Studio Inspector Dock (Desktop, 4 Clear Tabs) */}
        <aside className="hidden lg:flex flex-col w-[340px] shrink-0 bg-[#15181e] border-l border-white/10">
          <div className="grid grid-cols-4 border-b border-white/10 bg-[#12151b] p-1 gap-1">
            {(
              [
                { id: 'quick', icon: Sparkles, label: t.tabQuick },
                { id: 'look', icon: Sliders, label: t.tabLook },
                { id: 'print-4r', icon: Grid, label: t.tabPrint4R },
                { id: 'layers', icon: Layers, label: t.tabLayers },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex flex-col items-center justify-center gap-0.5 py-2 rounded-lg text-[11px] font-medium transition-colors ${
                    active
                      ? 'bg-amber-500/15 text-amber-300 border border-amber-500/40'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-white/5 border border-transparent'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span className="truncate max-w-full px-0.5">{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex-1 overflow-y-auto studio-scroll p-3.5">
            {activeTab === 'quick' && (
              <QuickStudioPanel
                doc={doc}
                activeLayer={activeLayer}
                lang={lang}
                isOnline={isOnline}
                bgEngine={bgEngine}
                setBgEngine={setBgEngine}
                bgSensitivity={bgSensitivity}
                setBgSensitivity={setBgSensitivity}
                bgFeather={bgFeather}
                setBgFeather={setBgFeather}
                bgTightness={bgTightness}
                setBgTightness={setBgTightness}
                bgMode={bgMode}
                setBgMode={setBgMode}
                isProcessingBg={isProcessingBg}
                bgError={bgError}
                onRemoveBg={handleRemoveBg}
                onRestoreOriginalBg={handleRestoreOriginalBg}
                onActivateRefineMask={(mode) => {
                  setMaskBrushMode(mode);
                  setActiveTool('mask-brush');
                }}
                onSetBackdropColor={(c) => commitDoc({ ...doc, passportBgColor: c }, true)}
                onUpdatePhotoBorder={(patch: Partial<PhotoBorderConfig>, commit = true) =>
                  commitDoc(
                    {
                      ...doc,
                      photoBorder: { ...(doc.photoBorder ?? DEFAULT_PHOTO_BORDER), ...patch },
                    },
                    commit
                  )
                }
                onApplyPassportPreset={handleApplyPassportPreset}
                onTogglePassportGuide={() =>
                  commitDoc({ ...doc, passportGuideEnabled: !doc.passportGuideEnabled }, false)
                }
                onUpdateLayer={handleUpdateLayer}
                onAutoSkinSmooth={handleAutoSkinSmooth}
                hasAiMarks={hasAiMarks}
                onActivateAiBrush={() => setActiveTool('ai-remove')}
                onApplyAiRemoval={handleApplyAiRemoval}
                onClearAiMarks={handleClearAiMarks}
                onGoToPagePrint={() => setActiveTab('print-4r')}
                onOpenCamera={() => setCameraOpen(true)}
                onOpenPhoto={() => openFileRef.current?.click()}
                autoSmoothOnImport={autoSmoothOnImport}
                setAutoSmoothOnImport={setAutoSmoothOnImport}
              />
            )}
            {activeTab === 'look' && (
              <LookPanel layer={activeLayer} lang={lang} onUpdateLayer={handleUpdateLayer} />
            )}
            {activeTab === 'print-4r' && (
              <Passport4RPanel
                doc={doc}
                lang={lang}
                printConfig={printConfig}
                setPrintConfig={setPrintConfig}
                onApplyPassportPreset={handleApplyPassportPreset}
                onTogglePassportGuide={() =>
                  commitDoc({ ...doc, passportGuideEnabled: !doc.passportGuideEnabled }, false)
                }
                onSetBackdropColor={(c) => commitDoc({ ...doc, passportBgColor: c }, true)}
                onPrintDataUrlChange={setPrintSheetDataUrl}
                onOpenSheetInStudio={(dataUrl, w, h, title) => {
                  loadNewDocumentFromDataUrl(title, dataUrl, w, h, false);
                  setActiveTool('move');
                }}
              />
            )}
            {activeTab === 'layers' && (
              <LayersPanel
                doc={doc}
                lang={lang}
                onSelectLayer={(id) => setDoc({ ...doc, activeLayerId: id })}
                onUpdateLayer={handleUpdateLayer}
                onMoveLayer={handleMoveLayer}
                onDuplicateLayer={handleDuplicateLayer}
                onDeleteLayer={handleDeleteLayer}
                onMergeDown={handleMergeDown}
                onFlattenAll={handleFlattenAll}
                onAddImageLayer={handleAddImageLayer}
                onAddTextLayer={() => handleAddTextLayer(0, 0)}
                onAddFillLayer={handleAddFillLayer}
                onActivateMaskBrush={() => setActiveTool('mask-brush')}
                onInvertMask={handleInvertMask}
              />
            )}
          </div>
        </aside>
      </div>

      {/* Mobile / Android Bottom Tab Bar (4 Spacious Thumb Tabs) */}
      <nav className="no-print lg:hidden h-14 shrink-0 bg-[#15181e] border-t border-white/10 grid grid-cols-4 items-center px-1 z-30">
        {(
          [
            { id: 'quick', icon: Sparkles, label: t.tabQuick },
            { id: 'look', icon: Sliders, label: t.tabLook },
            { id: 'print-4r', icon: Grid, label: t.tabPrint4R },
            { id: 'layers', icon: Layers, label: t.tabLayers },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = mobileSheetOpen && activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                if (mobileSheetOpen && activeTab === tab.id) {
                  setMobileSheetOpen(false);
                } else {
                  setActiveTab(tab.id);
                  setMobileSheetOpen(true);
                }
              }}
              className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-lg min-h-[44px] ${
                active ? 'text-amber-400' : 'text-slate-400'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="text-[11px] font-medium truncate max-w-full px-0.5">{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Mobile Slide-Up Bottom Sheet Inspector */}
      {mobileSheetOpen && (
        <div className="no-print lg:hidden fixed inset-x-0 bottom-14 z-40 rounded-t-3xl bg-[#15181e] border-t border-white/15 shadow-2xl max-h-[54vh] flex flex-col">
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/10 shrink-0">
            <div className="w-10 h-1 bg-slate-600 rounded-full mx-auto absolute left-1/2 -translate-x-1/2 top-2" />
            <span className="text-xs font-semibold text-white pt-1">
              {
                {
                  quick: t.tabQuick,
                  look: t.tabLook,
                  'print-4r': t.tabPrint4R,
                  layers: t.tabLayers,
                }[activeTab]
              }
            </span>
            <button
              type="button"
              onClick={() => setMobileSheetOpen(false)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto studio-scroll p-3.5">
            {activeTab === 'quick' && (
              <QuickStudioPanel
                doc={doc}
                activeLayer={activeLayer}
                lang={lang}
                isOnline={isOnline}
                bgEngine={bgEngine}
                setBgEngine={setBgEngine}
                bgSensitivity={bgSensitivity}
                setBgSensitivity={setBgSensitivity}
                bgFeather={bgFeather}
                setBgFeather={setBgFeather}
                bgTightness={bgTightness}
                setBgTightness={setBgTightness}
                bgMode={bgMode}
                setBgMode={setBgMode}
                isProcessingBg={isProcessingBg}
                bgError={bgError}
                onRemoveBg={handleRemoveBg}
                onRestoreOriginalBg={handleRestoreOriginalBg}
                onActivateRefineMask={(mode) => {
                  setMaskBrushMode(mode);
                  setActiveTool('mask-brush');
                  setMobileSheetOpen(false);
                }}
                onSetBackdropColor={(c) => commitDoc({ ...doc, passportBgColor: c }, true)}
                onUpdatePhotoBorder={(patch: Partial<PhotoBorderConfig>, commit = true) =>
                  commitDoc(
                    {
                      ...doc,
                      photoBorder: { ...(doc.photoBorder ?? DEFAULT_PHOTO_BORDER), ...patch },
                    },
                    commit
                  )
                }
                onApplyPassportPreset={(preset) => {
                  handleApplyPassportPreset(preset);
                  setMobileSheetOpen(false);
                }}
                onTogglePassportGuide={() =>
                  commitDoc({ ...doc, passportGuideEnabled: !doc.passportGuideEnabled }, false)
                }
                onUpdateLayer={handleUpdateLayer}
                onAutoSkinSmooth={handleAutoSkinSmooth}
                hasAiMarks={hasAiMarks}
                onActivateAiBrush={() => {
                  setActiveTool('ai-remove');
                  setMobileSheetOpen(false);
                }}
                onApplyAiRemoval={handleApplyAiRemoval}
                onClearAiMarks={handleClearAiMarks}
                onGoToPagePrint={() => setActiveTab('print-4r')}
                onOpenCamera={() => setCameraOpen(true)}
                onOpenPhoto={() => openFileRef.current?.click()}
                autoSmoothOnImport={autoSmoothOnImport}
                setAutoSmoothOnImport={setAutoSmoothOnImport}
              />
            )}
            {activeTab === 'look' && (
              <LookPanel layer={activeLayer} lang={lang} onUpdateLayer={handleUpdateLayer} />
            )}
            {activeTab === 'print-4r' && (
              <Passport4RPanel
                doc={doc}
                lang={lang}
                printConfig={printConfig}
                setPrintConfig={setPrintConfig}
                onApplyPassportPreset={(preset) => {
                  handleApplyPassportPreset(preset);
                  setMobileSheetOpen(false);
                }}
                onTogglePassportGuide={() =>
                  commitDoc({ ...doc, passportGuideEnabled: !doc.passportGuideEnabled }, false)
                }
                onSetBackdropColor={(c) => commitDoc({ ...doc, passportBgColor: c }, true)}
                onPrintDataUrlChange={setPrintSheetDataUrl}
                onOpenSheetInStudio={(dataUrl, w, h, title) => {
                  loadNewDocumentFromDataUrl(title, dataUrl, w, h, false);
                  setActiveTool('move');
                  setMobileSheetOpen(false);
                }}
              />
            )}
            {activeTab === 'layers' && (
              <LayersPanel
                doc={doc}
                lang={lang}
                onSelectLayer={(id) => setDoc({ ...doc, activeLayerId: id })}
                onUpdateLayer={handleUpdateLayer}
                onMoveLayer={handleMoveLayer}
                onDuplicateLayer={handleDuplicateLayer}
                onDeleteLayer={handleDeleteLayer}
                onMergeDown={handleMergeDown}
                onFlattenAll={handleFlattenAll}
                onAddImageLayer={handleAddImageLayer}
                onAddTextLayer={() => handleAddTextLayer(0, 0)}
                onAddFillLayer={handleAddFillLayer}
                onActivateMaskBrush={() => {
                  setActiveTool('mask-brush');
                  setMobileSheetOpen(false);
                }}
                onInvertMask={handleInvertMask}
              />
            )}
          </div>
        </div>
      )}

      {/* Offline Connectivity Banner (only shown when network is offline) */}
      {!isOnline && (
        <div className="no-print fixed bottom-16 lg:bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 shadow-lg">
          <WifiOff className="w-3.5 h-3.5" />
          <span>{t.offlineReady}</span>
        </div>
      )}

      {/* Modals */}
      <ExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        doc={doc}
        lang={lang}
        onOpenPrint4R={() => {
          setActiveTab('print-4r');
          setMobileSheetOpen(true);
        }}
      />
      <CameraModal
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        lang={lang}
        onCapture={(dataUrl, w, h, opts) =>
          loadNewDocumentFromDataUrl('Camera Portrait', dataUrl, w, h, opts?.autoSmooth ?? autoSmoothOnImport)
        }
      />
    </div>
  );
}
