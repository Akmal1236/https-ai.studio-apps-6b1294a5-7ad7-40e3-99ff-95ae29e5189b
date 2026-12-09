import { CropAspectPreset, PageSizeId, PhotoCellPresetId, Print4RConfig } from '../types/studio';

export const CROP_PRESETS: CropAspectPreset[] = [
  {
    id: 'passport-3.5x4.5-in',
    labelBn: 'পাসপোর্ট ৩.৫×৪.৫ ইঞ্চি',
    labelEn: 'Passport 3.5×4.5 in',
    ratio: 3.5 / 4.5,
    targetWidth: 1050, // 3.5 in @ 300 DPI
    targetHeight: 1350, // 4.5 in @ 300 DPI
    isPassport: true,
  },
  {
    id: 'passport-35x45-mm',
    labelBn: 'পাসপোর্ট ৩৫×৪৫ মিমি',
    labelEn: 'Passport 35×45 mm',
    ratio: 35 / 45,
    targetWidth: 413,
    targetHeight: 531,
    isPassport: true,
  },
  {
    id: 'passport-2x2-in',
    labelBn: 'পাসপোর্ট ২×২ ইঞ্চি',
    labelEn: 'Passport 2×2 in',
    ratio: 1,
    targetWidth: 600,
    targetHeight: 600,
    isPassport: true,
  },
  {
    id: '4r-portrait',
    labelBn: '4R পোর্ট্রেট (৪×৬ ইঞ্চি)',
    labelEn: '4R Portrait (4×6 in)',
    ratio: 4 / 6,
    targetWidth: 1200,
    targetHeight: 1800,
  },
  {
    id: 'free',
    labelBn: 'ফ্রি ক্রপ',
    labelEn: 'Freeform',
    ratio: null,
  },
  {
    id: '1:1',
    labelBn: '১:১ স্কয়ার',
    labelEn: '1:1 Square',
    ratio: 1,
  },
  {
    id: '4:3',
    labelBn: '৪:৩ স্ট্যান্ডার্ড',
    labelEn: '4:3 Standard',
    ratio: 4 / 3,
  },
  {
    id: '16:9',
    labelBn: '১৬:৯ ওয়াইড',
    labelEn: '16:9 Wide',
    ratio: 16 / 9,
  },
];

export const PAGE_SIZES: Array<{
  id: PageSizeId;
  labelBn: string;
  labelEn: string;
  widthIn: number;
  heightIn: number;
}> = [
  { id: '4r', labelBn: '4R (৪×৬ ইঞ্চি)', labelEn: '4R (4×6")', widthIn: 4, heightIn: 6 },
  { id: '5r', labelBn: '5R (৫×৭ ইঞ্চি)', labelEn: '5R (5×7")', widthIn: 5, heightIn: 7 },
  { id: 'a4', labelBn: 'A4 পেজ', labelEn: 'A4 Sheet', widthIn: 8.27, heightIn: 11.69 },
  { id: 'a5', labelBn: 'A5 পেজ', labelEn: 'A5 Sheet', widthIn: 5.83, heightIn: 8.27 },
  { id: 'letter', labelBn: 'Letter (৮.৫×১১)', labelEn: 'Letter (8.5×11")', widthIn: 8.5, heightIn: 11 },
  { id: 'legal', labelBn: 'Legal (৮.৫×১৪)', labelEn: 'Legal (8.5×14")', widthIn: 8.5, heightIn: 14 },
  { id: 'custom', labelBn: 'কাস্টম সাইজ', labelEn: 'Custom Size', widthIn: 8, heightIn: 10 },
];

export const PHOTO_CELL_PRESETS: Array<{
  id: PhotoCellPresetId;
  labelBn: string;
  labelEn: string;
  ratio: number | null; // null = keep source photo ratio
}> = [
  { id: '3.5x4.5-in', labelBn: 'পাসপোর্ট ৩.৫×৪.৫ ইঞ্চি', labelEn: 'Passport 3.5×4.5"', ratio: 3.5 / 4.5 },
  { id: '35x45-mm', labelBn: '৩৫×৪৫ মিমি', labelEn: '35×45 mm', ratio: 35 / 45 },
  { id: 'stamp', labelBn: 'স্ট্যাম্প সাইজ (২০×২৫ মিমি)', labelEn: 'Stamp (20×25 mm)', ratio: 20 / 25 },
  { id: '2x2-in', labelBn: '২×২ ইঞ্চি (স্কয়ার)', labelEn: '2×2" Square', ratio: 1 },
  { id: '4r-single', labelBn: '৪×৬ ইঞ্চি (4R ফটো)', labelEn: '4×6" Photo', ratio: 4 / 6 },
  { id: 'auto-ratio', labelBn: 'ছবির আসল অনুপাত', labelEn: 'Original Ratio', ratio: null },
];

export const PAGE_SETUP_TEMPLATES: Array<{
  id: string;
  labelBn: string;
  labelEn: string;
  patch: Partial<Print4RConfig>;
}> = [
  {
    id: '4r-9',
    labelBn: '4R · ৯টি পাসপোর্ট (৩×৩)',
    labelEn: '4R · 9 Passport (3×3)',
    patch: {
      pageSize: '4r',
      orientation: 'portrait',
      photoPreset: '3.5x4.5-in',
      layoutMode: 'custom-grid',
      cols: 3,
      rows: 3,
      photoCount: 9,
      marginPx: 38,
      gapPx: 26,
    },
  },
  {
    id: 'a4-20',
    labelBn: 'A4 · ২০টি পাসপোর্ট (৪×৫)',
    labelEn: 'A4 · 20 Passport (4×5)',
    patch: {
      pageSize: 'a4',
      orientation: 'portrait',
      photoPreset: '3.5x4.5-in',
      layoutMode: 'custom-grid',
      cols: 4,
      rows: 5,
      photoCount: 20,
      marginPx: 75,
      gapPx: 36,
    },
  },
  {
    id: 'a4-30',
    labelBn: 'A4 · ৩০টি পাসপোর্ট (৫×৬)',
    labelEn: 'A4 · 30 Passport (5×6)',
    patch: {
      pageSize: 'a4',
      orientation: 'portrait',
      photoPreset: '35x45-mm',
      layoutMode: 'custom-grid',
      cols: 5,
      rows: 6,
      photoCount: 30,
      marginPx: 70,
      gapPx: 30,
    },
  },
  {
    id: 'a4-42-stamp',
    labelBn: 'A4 · ৪২টি স্ট্যাম্প (৬×৭)',
    labelEn: 'A4 · 42 Stamp (6×7)',
    patch: {
      pageSize: 'a4',
      orientation: 'portrait',
      photoPreset: 'stamp',
      layoutMode: 'custom-grid',
      cols: 6,
      rows: 7,
      photoCount: 42,
      marginPx: 65,
      gapPx: 26,
    },
  },
  {
    id: '5r-12',
    labelBn: '5R · ১২টি পাসপোর্ট (৩×৪)',
    labelEn: '5R · 12 Passport (3×4)',
    patch: {
      pageSize: '5r',
      orientation: 'portrait',
      photoPreset: '3.5x4.5-in',
      layoutMode: 'custom-grid',
      cols: 3,
      rows: 4,
      photoCount: 12,
      marginPx: 45,
      gapPx: 26,
    },
  },
  {
    id: 'a4-4-4r',
    labelBn: 'A4 · ৪টি বড় 4R ফটো (২×২)',
    labelEn: 'A4 · 4 Large 4R (2×2)',
    patch: {
      pageSize: 'a4',
      orientation: 'portrait',
      photoPreset: '4r-single',
      layoutMode: 'custom-grid',
      cols: 2,
      rows: 2,
      photoCount: 4,
      marginPx: 80,
      gapPx: 48,
    },
  },
];

export const DEFAULT_PRINT_4R_CONFIG: Print4RConfig = {
  pageSize: '4r',
  customWidthIn: 8,
  customHeightIn: 10,
  orientation: 'portrait',
  photoPreset: '3.5x4.5-in',
  layoutMode: 'custom-grid',
  cols: 3,
  rows: 3,
  photoCount: 9,
  gapPx: 26,
  marginPx: 38,
  borderWidth: 2,
  borderColor: '#cbd5e1',
  showCutMarks: true,
  backgroundColor: '#ffffff',
  slotImages: Array(48).fill(null),
};

export function getPageDimensions(config: Print4RConfig): {
  widthIn: number;
  heightIn: number;
  widthPx: number;
  heightPx: number;
} {
  const def = PAGE_SIZES.find((p) => p.id === (config.pageSize || '4r')) ?? PAGE_SIZES[0];
  const baseW = config.pageSize === 'custom' ? Math.max(2, Math.min(24, config.customWidthIn || 8)) : def.widthIn;
  const baseH = config.pageSize === 'custom' ? Math.max(2, Math.min(24, config.customHeightIn || 10)) : def.heightIn;

  const widthIn = config.orientation === 'portrait' ? Math.min(baseW, baseH) : Math.max(baseW, baseH);
  const heightIn = config.orientation === 'portrait' ? Math.max(baseW, baseH) : Math.min(baseW, baseH);

  // 300 DPI target, capped at 4200px max dimension for smooth browser canvas rendering
  const rawW = Math.round(widthIn * 300);
  const rawH = Math.round(heightIn * 300);
  const capScale = Math.min(1, 4200 / Math.max(rawW, rawH));

  return {
    widthIn: Number(widthIn.toFixed(2)),
    heightIn: Number(heightIn.toFixed(2)),
    widthPx: Math.round(rawW * capScale),
    heightPx: Math.round(rawH * capScale),
  };
}

export function getGridForCount(
  count: number,
  orientation: 'portrait' | 'landscape',
  cols?: number,
  rows?: number,
  layoutMode: 'auto-grid' | 'custom-grid' = 'auto-grid'
): { cols: number; rows: number } {
  if (layoutMode === 'custom-grid' && cols && rows) {
    return { cols: Math.max(1, cols), rows: Math.max(1, rows) };
  }
  if (count <= 1) return { cols: 1, rows: 1 };
  if (count === 2) return orientation === 'portrait' ? { cols: 1, rows: 2 } : { cols: 2, rows: 1 };
  if (count === 4) return { cols: 2, rows: 2 };
  if (count === 6) return orientation === 'portrait' ? { cols: 2, rows: 3 } : { cols: 3, rows: 2 };
  if (count === 8) return orientation === 'portrait' ? { cols: 2, rows: 4 } : { cols: 4, rows: 2 };
  if (count === 9) return { cols: 3, rows: 3 };
  if (count === 12) return orientation === 'portrait' ? { cols: 3, rows: 4 } : { cols: 4, rows: 3 };

  const sqrt = Math.sqrt(count);
  let c = orientation === 'portrait' ? Math.floor(sqrt) : Math.ceil(sqrt);
  c = Math.max(1, c);
  let r = Math.ceil(count / c);
  if (orientation === 'portrait' && c > r) [c, r] = [r, c];
  if (orientation === 'landscape' && r > c) [c, r] = [r, c];
  return { cols: c, rows: r };
}

export function render4RSheetCanvas(
  primaryPhotoCanvas: HTMLCanvasElement,
  config: Print4RConfig,
  extraImagesMap: Record<string, HTMLImageElement> = {}
): HTMLCanvasElement {
  const { widthPx: sheetW, heightPx: sheetH } = getPageDimensions(config);

  const sheet = document.createElement('canvas');
  sheet.width = sheetW;
  sheet.height = sheetH;
  const ctx = sheet.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  ctx.fillStyle = config.backgroundColor || '#ffffff';
  ctx.fillRect(0, 0, sheetW, sheetH);

  const { cols, rows } = getGridForCount(
    config.photoCount,
    config.orientation,
    config.cols,
    config.rows,
    config.layoutMode
  );
  const maxItems = Math.min(config.photoCount, cols * rows);

  const availW = Math.max(40, sheetW - config.marginPx * 2 - config.gapPx * (cols - 1));
  const availH = Math.max(40, sheetH - config.marginPx * 2 - config.gapPx * (rows - 1));

  const presetDef = PHOTO_CELL_PRESETS.find((p) => p.id === (config.photoPreset || '3.5x4.5-in'));
  const targetRatio =
    presetDef && presetDef.ratio !== null
      ? presetDef.ratio
      : primaryPhotoCanvas.width / Math.max(1, primaryPhotoCanvas.height);

  let cellW = availW / cols;
  let cellH = cellW / targetRatio;

  if (cellH * rows > availH) {
    cellH = availH / rows;
    cellW = cellH * targetRatio;
  }

  const totalGridW = cellW * cols + config.gapPx * (cols - 1);
  const totalGridH = cellH * rows + config.gapPx * (rows - 1);
  const startX = (sheetW - totalGridW) / 2;
  const startY = (sheetH - totalGridH) / 2;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      if (idx >= maxItems) break;

      const x = startX + c * (cellW + config.gapPx);
      const y = startY + r * (cellH + config.gapPx);

      const overrideUrl = config.slotImages[idx];
      const source: HTMLCanvasElement | HTMLImageElement =
        overrideUrl && extraImagesMap[overrideUrl] ? extraImagesMap[overrideUrl] : primaryPhotoCanvas;

      const srcW = source instanceof HTMLImageElement ? source.naturalWidth || source.width : source.width;
      const srcH = source instanceof HTMLImageElement ? source.naturalHeight || source.height : source.height;

      const srcRatio = srcW / Math.max(1, srcH);
      const dstRatio = cellW / Math.max(1, cellH);
      let sx = 0, sy = 0, sw = srcW, sh = srcH;
      if (srcRatio > dstRatio) {
        sw = srcH * dstRatio;
        sx = (srcW - sw) / 2;
      } else {
        sh = srcW / dstRatio;
        sy = (srcH - sh) / 2;
      }

      ctx.drawImage(source, sx, sy, sw, sh, x, y, cellW, cellH);

      if (config.borderWidth > 0) {
        ctx.strokeStyle = config.borderColor || '#cbd5e1';
        ctx.lineWidth = config.borderWidth;
        ctx.strokeRect(x, y, cellW, cellH);
      }

      if (config.showCutMarks) {
        ctx.save();
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = Math.max(1.5, Math.round(sheetW / 900));
        const tick = Math.max(10, Math.round(sheetW / 110));
        ctx.beginPath();
        ctx.moveTo(x - tick, y);
        ctx.lineTo(x + 2, y);
        ctx.moveTo(x, y - tick);
        ctx.lineTo(x, y + 2);
        ctx.moveTo(x + cellW - 2, y);
        ctx.lineTo(x + cellW + tick, y);
        ctx.moveTo(x + cellW, y - tick);
        ctx.lineTo(x + cellW, y + 2);
        ctx.moveTo(x - tick, y + cellH);
        ctx.lineTo(x + 2, y + cellH);
        ctx.moveTo(x, y + cellH - 2);
        ctx.lineTo(x, y + cellH + tick);
        ctx.moveTo(x + cellW - 2, y + cellH);
        ctx.lineTo(x + cellW + tick, y + cellH);
        ctx.moveTo(x + cellW, y + cellH - 2);
        ctx.lineTo(x + cellW, y + cellH + tick);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  return sheet;
}
