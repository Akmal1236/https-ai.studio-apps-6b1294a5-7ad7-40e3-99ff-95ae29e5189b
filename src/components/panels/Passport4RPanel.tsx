import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Download,
  FileImage,
  Grid,
  ImagePlus,
  LayoutTemplate,
  Minus,
  Plus,
  Printer,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { compositeDocumentToCanvas, loadImageCached } from '../../engine/compositor';
import {
  getGridForCount,
  getPageDimensions,
  PAGE_SETUP_TEMPLATES,
  PAGE_SIZES,
  PHOTO_CELL_PRESETS,
  render4RSheetCanvas,
} from '../../engine/passportAndPrint';
import { STRINGS } from '../../i18n/strings';
import { Language, PageSizeId, PhotoCellPresetId, Print4RConfig, StudioDocument } from '../../types/studio';
import { fileToNormalizedDataUrl } from '../../utils/storage';

interface Props {
  doc: StudioDocument;
  lang: Language;
  printConfig: Print4RConfig;
  setPrintConfig: React.Dispatch<React.SetStateAction<Print4RConfig>>;
  onApplyPassportPreset: (presetId: 'passport-3.5x4.5-in' | 'passport-35x45-mm' | 'passport-2x2-in') => void;
  onTogglePassportGuide: () => void;
  onSetBackdropColor: (color: string) => void;
  onPrintDataUrlChange: (dataUrl: string) => void;
  onOpenSheetInStudio?: (dataUrl: string, width: number, height: number, title: string) => void;
}

export const Passport4RPanel: React.FC<Props> = ({
  doc,
  lang,
  printConfig,
  setPrintConfig,
  onApplyPassportPreset,
  onTogglePassportGuide,
  onSetBackdropColor,
  onPrintDataUrlChange,
  onOpenSheetInStudio,
}) => {
  const t = STRINGS[lang];
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const slotInputRef = useRef<HTMLInputElement | null>(null);
  const [activeSlotIdx, setActiveSlotIdx] = useState<number>(0);
  const [extraImages, setExtraImages] = useState<Record<string, HTMLImageElement>>({});
  const [showAdvancedLayout, setShowAdvancedLayout] = useState(false);
  const [showPassportTools, setShowPassportTools] = useState(false);

  const pageDims = useMemo(() => getPageDimensions(printConfig), [printConfig]);
  const grid = useMemo(
    () =>
      getGridForCount(
        printConfig.photoCount,
        printConfig.orientation,
        printConfig.cols,
        printConfig.rows,
        printConfig.layoutMode
      ),
    [printConfig.photoCount, printConfig.orientation, printConfig.cols, printConfig.rows, printConfig.layoutMode]
  );

  useEffect(() => {
    const urls = printConfig.slotImages.filter((u): u is string => !!u);
    if (urls.length === 0) {
      setExtraImages({});
      return;
    }
    let cancelled = false;
    Promise.all(urls.map((u) => loadImageCached(u).then((img) => [u, img] as const).catch(() => null))).then(
      (pairs) => {
        if (cancelled) return;
        const map: Record<string, HTMLImageElement> = {};
        for (const p of pairs) {
          if (p) map[p[0]] = p[1];
        }
        setExtraImages(map);
      }
    );
    return () => {
      cancelled = true;
    };
  }, [printConfig.slotImages]);

  useEffect(() => {
    const photoCanvas = document.createElement('canvas');
    compositeDocumentToCanvas(doc, photoCanvas);
    const sheet = render4RSheetCanvas(photoCanvas, printConfig, extraImages);

    const preview = previewCanvasRef.current;
    if (preview) {
      const maxPrev = 680;
      const scale = Math.min(1, maxPrev / Math.max(sheet.width, sheet.height));
      preview.width = Math.max(1, Math.round(sheet.width * scale));
      preview.height = Math.max(1, Math.round(sheet.height * scale));
      const pctx = preview.getContext('2d')!;
      pctx.imageSmoothingEnabled = true;
      pctx.imageSmoothingQuality = 'high';
      pctx.drawImage(sheet, 0, 0, preview.width, preview.height);
    }

    const timer = window.setTimeout(() => {
      onPrintDataUrlChange(sheet.toDataURL('image/jpeg', 0.95));
    }, 120);
    return () => window.clearTimeout(timer);
  }, [doc, printConfig, extraImages, onPrintDataUrlChange]);

  const buildFullResSheet = () => {
    const photoCanvas = document.createElement('canvas');
    compositeDocumentToCanvas(doc, photoCanvas);
    return render4RSheetCanvas(photoCanvas, printConfig, extraImages);
  };

  const handleDownloadSinglePassport = () => {
    const c = document.createElement('canvas');
    compositeDocumentToCanvas(doc, c);
    const out = document.createElement('canvas');
    out.width = 1050;
    out.height = 1350;
    const ctx = out.getContext('2d')!;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, out.width, out.height);

    const srcRatio = c.width / Math.max(1, c.height);
    const dstRatio = out.width / out.height;
    let sx = 0,
      sy = 0,
      sw = c.width,
      sh = c.height;
    if (srcRatio > dstRatio) {
      sw = c.height * dstRatio;
      sx = (c.width - sw) / 2;
    } else {
      sh = c.width / dstRatio;
      sy = (c.height - sh) / 2;
    }
    ctx.drawImage(c, sx, sy, sw, sh, 0, 0, out.width, out.height);

    const a = document.createElement('a');
    a.href = out.toDataURL('image/png');
    a.download = `passport_3.5x4.5_300dpi.png`;
    a.click();
  };

  const handleDownloadSheet = (format: 'jpg' | 'png') => {
    const sheet = buildFullResSheet();
    const a = document.createElement('a');
    a.href = format === 'png' ? sheet.toDataURL('image/png') : sheet.toDataURL('image/jpeg', 0.96);
    a.download = `chobistudio_${printConfig.pageSize}_${grid.cols}x${grid.rows}_${printConfig.photoCount}photos_300dpi.${format}`;
    a.click();
  };

  const handlePrintNow = () => {
    const sheet = buildFullResSheet();
    onPrintDataUrlChange(sheet.toDataURL('image/jpeg', 0.96));
    window.setTimeout(() => window.print(), 60);
  };

  const handleOpenInCanvas = () => {
    if (!onOpenSheetInStudio) return;
    const sheet = buildFullResSheet();
    const label = `${printConfig.pageSize.toUpperCase()} Sheet (${grid.cols}×${grid.rows})`;
    onOpenSheetInStudio(sheet.toDataURL('image/png'), sheet.width, sheet.height, label);
  };

  const updateGridDimensions = (nextCols: number, nextRows: number) => {
    const clampedCols = Math.max(1, Math.min(8, nextCols));
    const clampedRows = Math.max(1, Math.min(8, nextRows));
    const maxSlots = Math.min(48, clampedCols * clampedRows);
    setPrintConfig((p) => {
      const nextSlots =
        p.slotImages.length >= maxSlots
          ? p.slotImages
          : [...p.slotImages, ...Array(maxSlots - p.slotImages.length).fill(null)];
      return {
        ...p,
        layoutMode: 'custom-grid',
        cols: clampedCols,
        rows: clampedRows,
        photoCount: maxSlots,
        slotImages: nextSlots,
      };
    });
  };

  const updatePhotoCount = (rawCount: number) => {
    const nextCount = Math.max(1, Math.min(48, Math.round(rawCount || 1)));
    setPrintConfig((p) => {
      const nextSlots =
        p.slotImages.length >= nextCount
          ? p.slotImages
          : [...p.slotImages, ...Array(nextCount - p.slotImages.length).fill(null)];
      let cols = p.cols || 3;
      let rows = p.rows || 3;
      if (nextCount > cols * rows) {
        const auto = getGridForCount(nextCount, p.orientation, cols, rows, 'auto-grid');
        cols = auto.cols;
        rows = auto.rows;
      }
      return {
        ...p,
        photoCount: nextCount,
        cols,
        rows,
        layoutMode: 'custom-grid',
        slotImages: nextSlots,
      };
    });
    setActiveSlotIdx((idx) => Math.min(idx, nextCount - 1));
  };

  const safeSlotLength = Math.min(48, printConfig.photoCount);
  const currentActiveSlot = Math.min(activeSlotIdx, Math.max(0, safeSlotLength - 1));

  return (
    <div className="space-y-3.5">
      {/* Main Clean Page Setup Card */}
      <div className="p-3.5 rounded-xl bg-[#1c2028] border border-white/10 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
            <Grid className="w-4 h-4 text-amber-400 shrink-0" />
            <span>{t.print4RTitle}</span>
          </div>
          <span className="text-[11px] font-mono-num text-amber-300 whitespace-nowrap">
            {pageDims.widthIn}×{pageDims.heightIn}"
          </span>
        </div>

        {/* Live Sheet Preview */}
        <div className="rounded-xl bg-[#0d0f13] p-2.5 border border-white/10 flex flex-col items-center">
          <canvas
            ref={previewCanvasRef}
            className="max-h-48 max-w-full w-auto rounded shadow-lg border border-white/10"
          />
          <div className="mt-2 flex flex-wrap items-center justify-center gap-x-2 text-[11px] font-mono-num text-slate-400">
            <span>
              {pageDims.widthPx} × {pageDims.heightPx} px
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {grid.cols}×{grid.rows}
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-amber-300">
              {printConfig.photoCount} {lang === 'bn' ? 'টি ছবি' : 'Photos'}
            </span>
          </div>
        </div>

        {/* 1-Click Page Templates */}
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-300">
            <LayoutTemplate className="w-3.5 h-3.5 text-amber-400" />
            <span>{lang === 'bn' ? '১-ক্লিক পেজ টেমপ্লেট' : 'Quick Page Templates'}</span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {PAGE_SETUP_TEMPLATES.map((tpl) => {
              const isSelected =
                printConfig.pageSize === tpl.patch.pageSize &&
                printConfig.cols === tpl.patch.cols &&
                printConfig.rows === tpl.patch.rows &&
                printConfig.photoPreset === tpl.patch.photoPreset;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => setPrintConfig((p) => ({ ...p, ...tpl.patch }))}
                  className={`px-2 py-2 rounded-lg text-[11px] text-left leading-tight border transition-colors ${
                    isSelected
                      ? 'bg-amber-500 text-slate-950 font-semibold border-amber-400'
                      : 'bg-[#111419] text-slate-200 border-white/10 hover:bg-white/10'
                  }`}
                >
                  {lang === 'bn' ? tpl.labelBn : tpl.labelEn}
                </button>
              );
            })}
          </div>
        </div>

        {/* Compact Page Size, Orientation & Photo Cell Dropdown */}
        <div className="grid grid-cols-2 gap-2 pt-1 border-t border-white/10">
          <label className="space-y-1">
            <span className="block text-[10px] text-slate-400">{lang === 'bn' ? 'পেজ সাইজ' : 'Page Size'}</span>
            <select
              value={printConfig.pageSize}
              onChange={(e) => setPrintConfig((p) => ({ ...p, pageSize: e.target.value as PageSizeId }))}
              className="w-full rounded-lg bg-[#111419] border border-white/15 px-2 py-2 text-xs text-slate-100"
            >
              {PAGE_SIZES.map((ps) => (
                <option key={ps.id} value={ps.id}>
                  {lang === 'bn' ? ps.labelBn : ps.labelEn}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="block text-[10px] text-slate-400">{lang === 'bn' ? 'ছবির অনুপাত' : 'Photo Size'}</span>
            <select
              value={printConfig.photoPreset}
              onChange={(e) => setPrintConfig((p) => ({ ...p, photoPreset: e.target.value as PhotoCellPresetId }))}
              className="w-full rounded-lg bg-[#111419] border border-white/15 px-2 py-2 text-xs text-slate-100"
            >
              {PHOTO_CELL_PRESETS.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {lang === 'bn' ? preset.labelBn : preset.labelEn}
                </option>
              ))}
            </select>
          </label>
        </div>

        {printConfig.pageSize === 'custom' && (
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">
              <span className="text-[10px] text-slate-400">{lang === 'bn' ? 'প্রস্থ (ইঞ্চি)' : 'Width (in)'}</span>
              <input
                type="number"
                min={2}
                max={24}
                step={0.1}
                value={printConfig.customWidthIn}
                onChange={(e) =>
                  setPrintConfig((p) => ({
                    ...p,
                    customWidthIn: Math.max(2, Math.min(24, Number(e.target.value) || 8)),
                  }))
                }
                className="w-full rounded-lg bg-[#111419] border border-white/15 px-2.5 py-1.5 text-xs font-mono-num text-slate-100"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] text-slate-400">{lang === 'bn' ? 'উচ্চতা (ইঞ্চি)' : 'Height (in)'}</span>
              <input
                type="number"
                min={2}
                max={24}
                step={0.1}
                value={printConfig.customHeightIn}
                onChange={(e) =>
                  setPrintConfig((p) => ({
                    ...p,
                    customHeightIn: Math.max(2, Math.min(24, Number(e.target.value) || 10)),
                  }))
                }
                className="w-full rounded-lg bg-[#111419] border border-white/15 px-2.5 py-1.5 text-xs font-mono-num text-slate-100"
              />
            </label>
          </div>
        )}

        {/* Portrait / Landscape + Quick Count */}
        <div className="grid grid-cols-2 gap-1.5">
          {(['portrait', 'landscape'] as const).map((ori) => (
            <button
              key={ori}
              type="button"
              onClick={() => setPrintConfig((p) => ({ ...p, orientation: ori }))}
              className={`py-1.5 rounded-lg text-xs border whitespace-nowrap ${
                printConfig.orientation === ori
                  ? 'bg-amber-500/20 border-amber-500/50 text-amber-300 font-medium'
                  : 'bg-[#111419] border-white/10 text-slate-300 hover:bg-white/10'
              }`}
            >
              {ori === 'portrait'
                ? lang === 'bn'
                  ? 'পোর্ট্রেট (লম্বা)'
                  : 'Portrait'
                : lang === 'bn'
                ? 'ল্যান্ডস্কেপ (চওড়া)'
                : 'Landscape'}
            </button>
          ))}
        </div>

        {/* Cols x Rows & Total Count */}
        <div className="grid grid-cols-3 gap-1.5">
          <div className="rounded-lg bg-[#111419] border border-white/10 p-1.5 flex items-center justify-between">
            <button
              type="button"
              onClick={() => updateGridDimensions(grid.cols - 1, grid.rows)}
              className="p-1 rounded hover:bg-white/10 text-slate-300"
              title="Less columns"
            >
              <Minus className="w-3 h-3" />
            </button>
            <span className="text-[11px] font-mono-num text-slate-200">{grid.cols} কলাম</span>
            <button
              type="button"
              onClick={() => updateGridDimensions(grid.cols + 1, grid.rows)}
              className="p-1 rounded hover:bg-white/10 text-slate-300"
              title="More columns"
            >
              <Plus className="w-3 h-3" />
            </button>
          </div>

          <div className="rounded-lg bg-[#111419] border border-white/10 p-1.5 flex items-center justify-between">
            <button
              type="button"
              onClick={() => updateGridDimensions(grid.cols, grid.rows - 1)}
              className="p-1 rounded hover:bg-white/10 text-slate-300"
              title="Less rows"
            >
              <Minus className="w-3 h-3" />
            </button>
            <span className="text-[11px] font-mono-num text-slate-200">{grid.rows} সারি</span>
            <button
              type="button"
              onClick={() => updateGridDimensions(grid.cols, grid.rows + 1)}
              className="p-1 rounded hover:bg-white/10 text-slate-300"
              title="More rows"
            >
              <Plus className="w-3 h-3" />
            </button>
          </div>

          <div className="rounded-lg bg-[#111419] border border-white/10 px-2 py-1 flex items-center justify-between gap-1">
            <span className="text-[10px] text-slate-400">{lang === 'bn' ? 'মোট' : 'Total'}</span>
            <input
              type="number"
              min={1}
              max={48}
              value={printConfig.photoCount}
              onChange={(e) => updatePhotoCount(Number(e.target.value))}
              className="w-10 bg-transparent text-right text-xs font-mono-num font-semibold text-amber-300 focus:outline-none"
            />
          </div>
        </div>

        {/* Quick Sheet Photo Border */}
        <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/10">
          <div className="flex items-center gap-2 flex-1 min-w-0">
            <span className="text-[11px] text-slate-300 whitespace-nowrap">
              {lang === 'bn' ? 'ফটো বর্ডার' : 'Photo Border'}
            </span>
            <input
              type="range"
              min={0}
              max={10}
              value={printConfig.borderWidth}
              onChange={(e) => setPrintConfig((p) => ({ ...p, borderWidth: Number(e.target.value) }))}
              className="flex-1 studio-range"
            />
            <span className="text-[11px] font-mono-num text-amber-300 w-7 text-right">
              {printConfig.borderWidth}px
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {['#cbd5e1', '#0f172a', '#ffffff'].map((bc) => (
              <button
                key={bc}
                type="button"
                onClick={() =>
                  setPrintConfig((p) => ({
                    ...p,
                    borderColor: bc,
                    borderWidth: p.borderWidth === 0 ? 3 : p.borderWidth,
                  }))
                }
                className={`w-5 h-5 rounded border ${
                  printConfig.borderColor === bc && printConfig.borderWidth > 0
                    ? 'border-amber-400 ring-1 ring-amber-400'
                    : 'border-white/25'
                }`}
                style={{ backgroundColor: bc }}
              />
            ))}
          </div>
        </div>

        {/* Save, Open on Canvas & Print Actions */}
        <div className="space-y-2 pt-1">
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => handleDownloadSheet('jpg')}
              className="flex items-center justify-center gap-1.5 rounded-xl bg-amber-500 py-2.5 px-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 min-h-[44px] whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>{lang === 'bn' ? 'সেভ JPG' : 'Save JPG'}</span>
            </button>
            <button
              type="button"
              onClick={() => handleDownloadSheet('png')}
              className="flex items-center justify-center gap-1.5 rounded-xl bg-amber-500/20 border border-amber-500/40 py-2.5 px-2 text-xs font-semibold text-amber-300 hover:bg-amber-500/30 min-h-[44px] whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>{lang === 'bn' ? 'সেভ PNG' : 'Save PNG'}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handlePrintNow}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#111419] border border-white/15 py-2.5 text-xs font-medium text-slate-100 hover:bg-white/10 min-h-[44px] whitespace-nowrap"
          >
            <Printer className="w-4 h-4 text-amber-400 shrink-0" />
            <span>{t.print4RBtn}</span>
          </button>

          {onOpenSheetInStudio && (
            <button
              type="button"
              onClick={handleOpenInCanvas}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-white/5 py-2 text-xs font-medium text-slate-200 hover:bg-white/10 min-h-[40px] whitespace-nowrap"
            >
              <FileImage className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>{lang === 'bn' ? 'ক্যানভাসে পেজ এডিট করুন' : 'Edit Sheet in Canvas'}</span>
            </button>
          )}
        </div>

        {/* Collapsible Fine Spacing & Slot Overrides */}
        <button
          type="button"
          onClick={() => setShowAdvancedLayout((v) => !v)}
          className="w-full flex items-center justify-between pt-2 border-t border-white/10 text-[11px] text-slate-400 hover:text-slate-200"
        >
          <span className="flex items-center gap-1.5">
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>{lang === 'bn' ? 'মার্জিন, গ্যাপ, বর্ডার ও আলাদা স্লট ছবি' : 'Margins, Gaps, Borders & Slots'}</span>
          </span>
          {showAdvancedLayout ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
        </button>

        {showAdvancedLayout && (
          <div className="space-y-2.5 pt-1">
            <div>
              <div className="flex justify-between text-[11px] text-slate-300 mb-1">
                <span>{lang === 'bn' ? 'পেজ মার্জিন' : 'Page Margin'}</span>
                <span className="font-mono-num">{printConfig.marginPx}px</span>
              </div>
              <input
                type="range"
                min={0}
                max={140}
                value={printConfig.marginPx}
                onChange={(e) => setPrintConfig((p) => ({ ...p, marginPx: Number(e.target.value) }))}
                className="w-full studio-range"
              />
            </div>

            <div>
              <div className="flex justify-between text-[11px] text-slate-300 mb-1">
                <span>{lang === 'bn' ? 'ছবির গ্যাপ' : 'Photo Gap'}</span>
                <span className="font-mono-num">{printConfig.gapPx}px</span>
              </div>
              <input
                type="range"
                min={0}
                max={90}
                value={printConfig.gapPx}
                onChange={(e) => setPrintConfig((p) => ({ ...p, gapPx: Number(e.target.value) }))}
                className="w-full studio-range"
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex-1">
                <div className="flex justify-between text-[11px] text-slate-300 mb-1">
                  <span>{lang === 'bn' ? 'ছবির বর্ডার' : 'Border'}</span>
                  <span className="font-mono-num">{printConfig.borderWidth}px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={8}
                  value={printConfig.borderWidth}
                  onChange={(e) => setPrintConfig((p) => ({ ...p, borderWidth: Number(e.target.value) }))}
                  className="w-full studio-range"
                />
              </div>
              <div className="flex items-center gap-1 pt-4">
                {['#cbd5e1', '#94a3b8', '#0f172a', '#ffffff'].map((bc) => (
                  <button
                    key={bc}
                    type="button"
                    onClick={() => setPrintConfig((p) => ({ ...p, borderColor: bc }))}
                    className={`w-5 h-5 rounded border ${
                      printConfig.borderColor === bc ? 'border-amber-400 ring-1 ring-amber-400' : 'border-white/25'
                    }`}
                    style={{ backgroundColor: bc }}
                  />
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-[11px] text-slate-300">{lang === 'bn' ? 'পেজের রঙ' : 'Page Color'}</span>
              <div className="flex items-center gap-1.5">
                {['#ffffff', '#f8fafc', '#e2e8f0', '#0f172a'].map((bg) => (
                  <button
                    key={bg}
                    type="button"
                    onClick={() => setPrintConfig((p) => ({ ...p, backgroundColor: bg }))}
                    className={`w-5 h-5 rounded border ${
                      printConfig.backgroundColor === bg ? 'border-amber-400 ring-1 ring-amber-400' : 'border-white/25'
                    }`}
                    style={{ backgroundColor: bg }}
                  />
                ))}
                <input
                  type="color"
                  value={printConfig.backgroundColor}
                  onChange={(e) => setPrintConfig((p) => ({ ...p, backgroundColor: e.target.value }))}
                  className="w-6 h-5 rounded bg-transparent border border-white/20 cursor-pointer p-0"
                />
              </div>
            </div>

            <label className="flex items-center justify-between cursor-pointer pt-0.5">
              <span className="text-xs text-slate-300">{t.cutMarks}</span>
              <input
                type="checkbox"
                checked={printConfig.showCutMarks}
                onChange={(e) => setPrintConfig((p) => ({ ...p, showCutMarks: e.target.checked }))}
                className="accent-amber-500 w-4 h-4"
              />
            </label>

            {/* Custom Slot Photo Override */}
            <div className="pt-2 border-t border-white/10 space-y-2">
              <input
                ref={slotInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  const { dataUrl } = await fileToNormalizedDataUrl(f, 1400);
                  setPrintConfig((p) => {
                    const next =
                      p.slotImages.length >= 48
                        ? [...p.slotImages]
                        : [...p.slotImages, ...Array(48 - p.slotImages.length).fill(null)];
                    next[currentActiveSlot] = dataUrl;
                    return { ...p, slotImages: next };
                  });
                  e.target.value = '';
                }}
              />
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>{lang === 'bn' ? 'ভিন্ন স্লটে অন্য ছবি দিন' : 'Custom Slot Photo'}</span>
                {printConfig.slotImages.some(Boolean) && (
                  <button
                    type="button"
                    onClick={() => setPrintConfig((p) => ({ ...p, slotImages: Array(48).fill(null) }))}
                    className="flex items-center gap-1 text-amber-400 hover:underline"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>{lang === 'bn' ? 'রিসেট' : 'Reset'}</span>
                  </button>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <select
                  value={currentActiveSlot}
                  onChange={(e) => setActiveSlotIdx(Number(e.target.value))}
                  className="flex-1 rounded-lg bg-[#111419] border border-white/10 px-2 py-1.5 text-xs text-slate-200"
                >
                  {Array.from({ length: safeSlotLength }).map((_, idx) => (
                    <option key={idx} value={idx}>
                      {lang === 'bn' ? `স্লট #${idx + 1}` : `Slot #${idx + 1}`}
                      {printConfig.slotImages[idx] ? ' ✓' : ''}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => slotInputRef.current?.click()}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 text-xs text-slate-200 hover:bg-white/15 whitespace-nowrap"
                >
                  <ImagePlus className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'বাছুন' : 'Set'}</span>
                </button>
                {printConfig.slotImages[currentActiveSlot] && (
                  <button
                    type="button"
                    onClick={() =>
                      setPrintConfig((p) => {
                        const next = [...p.slotImages];
                        next[currentActiveSlot] = null;
                        return { ...p, slotImages: next };
                      })
                    }
                    className="p-1.5 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-300 hover:bg-rose-500/25"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Collapsible Single Passport Crop Card */}
      <div className="p-3.5 rounded-xl bg-[#1c2028] border border-white/10 space-y-2.5">
        <button
          type="button"
          onClick={() => setShowPassportTools((v) => !v)}
          className="w-full flex items-center justify-between text-xs font-semibold text-white"
        >
          <span>{t.passportPresetTitle}</span>
          {showPassportTools ? <ChevronDown className="w-4 h-4 text-slate-400" /> : <ChevronRight className="w-4 h-4 text-slate-400" />}
        </button>

        {showPassportTools && (
          <div className="space-y-2.5 pt-1 border-t border-white/10">
            <button
              type="button"
              onClick={() => onApplyPassportPreset('passport-3.5x4.5-in')}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-amber-500/15 border border-amber-500/40 py-2 text-xs font-semibold text-amber-300 hover:bg-amber-500/25 min-h-[40px]"
            >
              <Sparkles className="w-4 h-4" />
              <span>{t.applyPassportPreset}</span>
            </button>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => onApplyPassportPreset('passport-35x45-mm')}
                className="py-2 px-2 rounded-lg bg-[#111419] border border-white/10 text-[11px] text-slate-200 hover:bg-white/10"
              >
                35×45 mm (Intl)
              </button>
              <button
                type="button"
                onClick={() => onApplyPassportPreset('passport-2x2-in')}
                className="py-2 px-2 rounded-lg bg-[#111419] border border-white/10 text-[11px] text-slate-200 hover:bg-white/10"
              >
                2×2 inch (US)
              </button>
            </div>
            <label className="flex items-center justify-between pt-0.5 cursor-pointer">
              <span className="text-xs text-slate-300">{t.passportGuide}</span>
              <input
                type="checkbox"
                checked={doc.passportGuideEnabled}
                onChange={onTogglePassportGuide}
                className="accent-amber-500 w-4 h-4"
              />
            </label>
            <div className="flex items-center justify-between pt-1 border-t border-white/10">
              <span className="text-[11px] text-slate-400">{lang === 'bn' ? 'ব্যাকগ্রাউন্ড:' : 'Backdrop:'}</span>
              <div className="flex items-center gap-1.5">
                {['#ffffff', '#3b82f6', '#1d4ed8', '#e2e8f0'].map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => onSetBackdropColor(c)}
                    className={`w-6 h-6 rounded-md border ${
                      doc.passportBgColor === c ? 'border-amber-400 ring-1 ring-amber-400' : 'border-white/25'
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>
            <button
              type="button"
              onClick={handleDownloadSinglePassport}
              className="w-full flex items-center justify-center gap-1.5 rounded-lg bg-white/10 py-2 text-xs font-medium text-slate-200 hover:bg-white/15"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'একক ৩.৫×৪.৫ ছবি সেভ' : 'Save Single 3.5×4.5"'}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
