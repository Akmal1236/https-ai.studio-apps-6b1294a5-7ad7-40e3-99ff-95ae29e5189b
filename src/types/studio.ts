export type Language = 'bn' | 'en';

export type ToolId =
  | 'move'
  | 'crop'
  | 'subject-select'
  | 'marquee-rect'
  | 'marquee-ellipse'
  | 'lasso'
  | 'magic-wand'
  | 'brush'
  | 'eraser'
  | 'heal'
  | 'smooth'
  | 'dodge'
  | 'burn'
  | 'clone'
  | 'ai-remove'
  | 'mask-brush'
  | 'text'
  | 'eyedropper'
  | 'pan';

export type InspectorTab = 'quick' | 'look' | 'print-4r' | 'layers';

export type BlendMode =
  | 'source-over'
  | 'multiply'
  | 'screen'
  | 'overlay'
  | 'darken'
  | 'lighten'
  | 'color-dodge'
  | 'color-burn'
  | 'hard-light'
  | 'soft-light'
  | 'difference'
  | 'exclusion'
  | 'hue'
  | 'saturation'
  | 'color'
  | 'luminosity';

export interface LayerStyle {
  dropShadow: {
    enabled: boolean;
    color: string;
    opacity: number; // 0..100
    blur: number; // 0..60
    offsetX: number; // -50..50
    offsetY: number; // -50..50
  };
  outerGlow: {
    enabled: boolean;
    color: string;
    opacity: number; // 0..100
    blur: number; // 0..60
  };
  stroke: {
    enabled: boolean;
    color: string;
    width: number; // 1..30
    opacity: number; // 0..100
  };
  innerShadow: {
    enabled: boolean;
    color: string;
    opacity: number; // 0..100
    blur: number; // 0..40
  };
  bevel: {
    enabled: boolean;
    depth: number; // 1..20
    opacity: number; // 0..100
  };
}

export interface ColorAdjustments {
  exposure: number; // -100..100
  brightness: number; // -100..100
  contrast: number; // -100..100
  highlights: number; // -100..100
  shadows: number; // -100..100
  temperature: number; // -100..100
  tint: number; // -100..100
  vibrance: number; // -100..100
  saturation: number; // -100..100
  clarity: number; // 0..100
  vignette: number; // 0..100
  grain: number; // 0..100
  // Split-toning color grading
  shadowsHue: number; // 0..360
  shadowsSat: number; // 0..100
  midtonesHue: number; // 0..360
  midtonesSat: number; // 0..100
  highlightsHue: number; // 0..360
  highlightsSat: number; // 0..100
  // Simple RGB curve control points (0..255)
  curveBlack: number; // 0..100
  curveMid: number; // -50..50
  curveWhite: number; // 155..255
  // Automatic Portrait Skin Retouch
  skinSmooth?: number; // 0..100
  skinGlow?: number; // 0..100
}

export type FilterPresetId =
  | 'none'
  | 'vivid'
  | 'matte'
  | 'teal-orange'
  | 'bw-classic'
  | 'noir'
  | 'golden-hour'
  | 'fuji-cool'
  | 'kodachrome'
  | 'pastel-soft'
  | 'sepia'
  | 'gaussian-blur'
  | 'sharpen'
  | 'emboss'
  | 'edge-detect';

export interface StudioLayer {
  id: string;
  name: string;
  type: 'image' | 'text' | 'fill';
  visible: boolean;
  locked: boolean;
  opacity: number; // 0..100
  blendMode: BlendMode;
  x: number;
  y: number;
  scaleX: number;
  scaleY: number;
  rotation: number; // degrees
  flipH: boolean;
  flipV: boolean;
  // Image / bitmap backing data (stored as dataURL for serializable undo/IndexedDB + cached HTMLCanvasElement in memory)
  imageDataUrl?: string;
  originalImageDataUrl?: string; // preserved full-res original for non-destructive BG removal re-tuning
  maskDataUrl?: string; // grayscale/alpha mask (white = visible, black = hidden)
  maskEnabled: boolean;
  fillColor?: string;
  // Text properties
  text?: string;
  fontSize?: number;
  fontFamily?: string;
  textColor?: string;
  fontWeight?: '400' | '600' | '700';
  fontStyle?: 'normal' | 'italic';
  textAlign?: 'left' | 'center' | 'right';
  // Adjustments & Filter
  adjustments: ColorAdjustments;
  filterPreset: FilterPresetId;
  filterIntensity: number; // 0..100
  styles: LayerStyle;
}

export interface SelectionState {
  active: boolean;
  type: 'rect' | 'ellipse' | 'lasso' | 'mask';
  rect?: { x: number; y: number; w: number; h: number };
  points?: Array<{ x: number; y: number }>;
  maskDataUrl?: string; // pixel mask matching document dimensions
  feather: number;
}

export interface CropAspectPreset {
  id: string;
  labelBn: string;
  labelEn: string;
  ratio: number | null; // width / height
  targetWidth?: number; // px at 300 DPI
  targetHeight?: number;
  isPassport?: boolean;
}

export type PageSizeId = '4r' | '5r' | 'a4' | 'a5' | 'letter' | 'legal' | 'custom';
export type PhotoCellPresetId = '3.5x4.5-in' | '35x45-mm' | '2x2-in' | 'stamp' | '4r-single' | 'auto-ratio';

export interface Print4RConfig {
  pageSize: PageSizeId;
  customWidthIn: number;
  customHeightIn: number;
  orientation: 'portrait' | 'landscape';
  photoPreset: PhotoCellPresetId;
  layoutMode: 'auto-grid' | 'custom-grid';
  cols: number;
  rows: number;
  photoCount: number; // default 9 (3x3 on 4R)
  gapPx: number;
  marginPx: number;
  borderWidth: number;
  borderColor: string;
  showCutMarks: boolean;
  backgroundColor: string;
  slotImages: (string | null)[]; // optional overrides per slot; null = current edited photo
}

export interface PhotoBorderConfig {
  enabled: boolean;
  width: number; // relative units (2..80)
  color: string;
  style: 'solid' | 'double' | 'polaroid' | 'rounded';
  innerLineColor?: string;
}

export interface StudioDocument {
  id: string;
  name: string;
  width: number;
  height: number;
  dpi: number;
  layers: StudioLayer[];
  activeLayerId: string;
  passportGuideEnabled: boolean;
  passportBgColor: string;
  photoBorder?: PhotoBorderConfig;
}

export const DEFAULT_PHOTO_BORDER: PhotoBorderConfig = {
  enabled: false,
  width: 24,
  color: '#ffffff',
  style: 'solid',
  innerLineColor: '#0f172a',
};

export const DEFAULT_ADJUSTMENTS: ColorAdjustments = {
  exposure: 0,
  brightness: 0,
  contrast: 0,
  highlights: 0,
  shadows: 0,
  temperature: 0,
  tint: 0,
  vibrance: 0,
  saturation: 0,
  clarity: 0,
  vignette: 0,
  grain: 0,
  shadowsHue: 210,
  shadowsSat: 0,
  midtonesHue: 35,
  midtonesSat: 0,
  highlightsHue: 45,
  highlightsSat: 0,
  curveBlack: 0,
  curveMid: 0,
  curveWhite: 255,
  skinSmooth: 0,
  skinGlow: 0,
};

export const DEFAULT_LAYER_STYLE: LayerStyle = {
  dropShadow: { enabled: false, color: '#000000', opacity: 55, blur: 18, offsetX: 6, offsetY: 10 },
  outerGlow: { enabled: false, color: '#fbbf24', opacity: 60, blur: 20 },
  stroke: { enabled: false, color: '#ffffff', width: 4, opacity: 100 },
  innerShadow: { enabled: false, color: '#000000', opacity: 50, blur: 12 },
  bevel: { enabled: false, depth: 4, opacity: 45 },
};
