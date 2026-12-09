import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Crosshair,
  Eraser,
  Focus,
  Maximize2,
  RefreshCw,
  RotateCcw,
  Scissors,
  Sparkles,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { compositeDocumentToCanvas, loadImageCached, preloadDocumentAssets } from '../engine/compositor';
import { applyRetouchDab, magicWandMaskDataUrl } from '../engine/pixelEngine';
import { CROP_PRESETS } from '../engine/passportAndPrint';
import { Language, SelectionState, StudioDocument, StudioLayer, ToolId } from '../types/studio';

export interface CropRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Props {
  doc: StudioDocument;
  activeTool: ToolId;
  brushSize: number;
  brushHardness: number;
  brushOpacity: number;
  brushColor: string;
  maskBrushMode: 'reveal' | 'hide';
  wandTolerance: number;
  zoom: number;
  setZoom: React.Dispatch<React.SetStateAction<number>>;
  compareMode: boolean;
  selection: SelectionState;
  setSelection: React.Dispatch<React.SetStateAction<SelectionState>>;
  cropPresetId: string;
  setCropPresetId: (id: string) => void;
  cropRect: CropRect;
  setCropRect: React.Dispatch<React.SetStateAction<CropRect>>;
  aiMaskVersion: number;
  aiMaskCanvasRef: React.MutableRefObject<HTMLCanvasElement | null>;
  hasAiMarks: boolean;
  setHasAiMarks: (v: boolean) => void;
  onApplyAiRemoval: () => void;
  onClearAiMarks: () => void;
  onUpdateLayer: (layerId: string, patch: Partial<StudioLayer>, commitHistory?: boolean) => void;
  onApplyCrop: (rect: CropRect, targetW?: number, targetH?: number, isPassport?: boolean) => void;
  onCancelTool: () => void;
  onPickColor: (hex: string) => void;
  isSelectingSubject: boolean;
  onSelectSubject: (opts?: {
    targetPoint?: { x: number; y: number };
    targetBox?: { xmin: number; ymin: number; xmax: number; ymax: number };
  }) => void;
  onInvertSelection: () => void;
  onCopySelectionToLayer: () => void;
  onAutoSkinSmooth: () => void;
  onCreateMaskFromSelection: () => void;
  onDeleteSelectedPixels: () => void;
  onPlaceTextAt: (x: number, y: number) => void;
  lang: Language;
}

function docToLayerCoords(
  layer: StudioLayer,
  docW: number,
  docH: number,
  imgW: number,
  imgH: number,
  dx: number,
  dy: number
): { lx: number; ly: number } {
  // Inverse of: translate(docW/2 + layer.x, docH/2 + layer.y) -> rotate -> scale -> drawImage(-imgW/2, -imgH/2)
  let px = dx - (docW / 2 + layer.x);
  let py = dy - (docH / 2 + layer.y);
  const rad = (-layer.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const rx = px * cos - py * sin;
  const ry = px * sin + py * cos;
  const sx = rx / (layer.scaleX * (layer.flipH ? -1 : 1));
  const sy = ry / (layer.scaleY * (layer.flipV ? -1 : 1));
  return {
    lx: sx + imgW / 2,
    ly: sy + imgH / 2,
  };
}

export const StudioCanvas: React.FC<Props> = ({
  doc,
  activeTool,
  brushSize,
  brushHardness,
  brushOpacity,
  brushColor,
  maskBrushMode,
  wandTolerance,
  zoom,
  setZoom,
  compareMode,
  selection,
  setSelection,
  cropPresetId,
  cropRect,
  setCropRect,
  aiMaskVersion,
  aiMaskCanvasRef,
  hasAiMarks,
  setHasAiMarks,
  onApplyAiRemoval,
  onClearAiMarks,
  onUpdateLayer,
  onApplyCrop,
  onCancelTool,
  onPickColor,
  isSelectingSubject,
  onSelectSubject,
  onInvertSelection,
  onCopySelectionToLayer,
  onAutoSkinSmooth,
  onCreateMaskFromSelection,
  onDeleteSelectedPixels,
  onPlaceTextAt,
  lang,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const displayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const originalCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const workingLayerCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const workingMaskCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [containerSize, setContainerSize] = useState({ w: 800, h: 600 });
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [compareSplit, setCompareSplit] = useState(0.5);
  const [draggingSplit, setDraggingSplit] = useState(false);

  // Clone stamp state
  const [cloneSource, setCloneSource] = useState<{ x: number; y: number } | null>(null);
  const [pickingCloneSource, setPickingCloneSource] = useState(false);
  const cloneOffsetRef = useRef<{ dx: number; dy: number } | null>(null);

  // Crop drag ref in doc coordinates
  const cropDragRef = useRef<{
    mode: 'move' | 'nw' | 'ne' | 'sw' | 'se';
    startX: number;
    startY: number;
    orig: CropRect;
  } | null>(null);

  // Pointer drawing state
  const isDrawingRef = useRef(false);
  const lastDocPtRef = useRef<{ x: number; y: number } | null>(null);
  const moveStartRef = useRef<{ startX: number; startY: number; origLayerX: number; origLayerY: number } | null>(null);
  const panStartRef = useRef<{ startX: number; startY: number; origPanX: number; origPanY: number } | null>(null);
  const lassoPointsRef = useRef<Array<{ x: number; y: number }>>([]);
  const marqueeStartRef = useRef<{ x: number; y: number } | null>(null);
  const subjectStartRef = useRef<{ x: number; y: number } | null>(null);
  const [subjectDragBox, setSubjectDragBox] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [hoverDocPt, setHoverDocPt] = useState<{ x: number; y: number } | null>(null);
  const [assetsReadyTick, setAssetsReadyTick] = useState(0);

  const activeLayer = useMemo(
    () => doc.layers.find((l) => l.id === doc.activeLayerId) ?? doc.layers[0],
    [doc.layers, doc.activeLayerId]
  );

  // Resize observer for viewport fit calculation
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const e of entries) {
        setContainerSize({ w: e.contentRect.width, h: e.contentRect.height });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Ensure AI removal mask canvas matches document size
  useEffect(() => {
    if (!aiMaskCanvasRef.current) {
      aiMaskCanvasRef.current = document.createElement('canvas');
    }
    if (aiMaskCanvasRef.current.width !== doc.width || aiMaskCanvasRef.current.height !== doc.height) {
      aiMaskCanvasRef.current.width = doc.width;
      aiMaskCanvasRef.current.height = doc.height;
      setHasAiMarks(false);
    }
  }, [doc.width, doc.height, aiMaskCanvasRef, setHasAiMarks]);

  const fitScale = useMemo(() => {
    const pad = 44;
    const availW = Math.max(120, containerSize.w - pad);
    const availH = Math.max(120, containerSize.h - pad);
    return Math.min(availW / doc.width, availH / doc.height, 1.5);
  }, [containerSize, doc.width, doc.height]);

  const effectiveScale = fitScale * zoom;

  // Render document to displayCanvas whenever doc, assets, or compareSplit changes
  const redrawCanvas = useCallback(() => {
    const canvas = displayCanvasRef.current;
    if (!canvas) return;
    compositeDocumentToCanvas(doc, canvas);

    if (compareMode) {
      if (!originalCanvasRef.current) {
        originalCanvasRef.current = document.createElement('canvas');
      }
      compositeDocumentToCanvas(doc, originalCanvasRef.current, { bypassAdjustments: true });
      const ctx = canvas.getContext('2d')!;
      const splitX = Math.round(doc.width * compareSplit);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, splitX, doc.height);
      ctx.clip();
      ctx.drawImage(originalCanvasRef.current, 0, 0);
      ctx.restore();
    }

    // Overlay AI Removal mask if present
    if (aiMaskCanvasRef.current && hasAiMarks) {
      const ctx = canvas.getContext('2d')!;
      ctx.save();
      ctx.globalAlpha = 0.55;
      ctx.drawImage(aiMaskCanvasRef.current, 0, 0);
      ctx.restore();
    }
  }, [doc, compareMode, compareSplit, aiMaskCanvasRef, hasAiMarks]);

  useEffect(() => {
    let active = true;
    preloadDocumentAssets(doc).then(() => {
      if (active) {
        redrawCanvas();
        setAssetsReadyTick((t) => t + 1);
      }
    });
    return () => {
      active = false;
    };
  }, [doc, redrawCanvas]);

  useEffect(() => {
    redrawCanvas();
  }, [redrawCanvas, assetsReadyTick, aiMaskVersion]);

  const getDocCoords = (e: React.PointerEvent): { x: number; y: number } => {
    const canvas = displayCanvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) / (rect.width / doc.width),
      y: (e.clientY - rect.top) / (rect.height / doc.height),
    };
  };

  // Prepare offscreen working canvas for active layer pixel operations
  const prepareWorkingLayerCanvas = async (): Promise<{
    canvas: HTMLCanvasElement;
    w: number;
    h: number;
  } | null> => {
    if (!activeLayer || activeLayer.type !== 'image' || !activeLayer.imageDataUrl) return null;
    const img = await loadImageCached(activeLayer.imageDataUrl);
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    c.getContext('2d')!.drawImage(img, 0, 0);
    workingLayerCanvasRef.current = c;
    return { canvas: c, w, h };
  };

  const prepareWorkingMaskCanvas = async (): Promise<HTMLCanvasElement> => {
    const c = document.createElement('canvas');
    c.width = doc.width;
    c.height = doc.height;
    const ctx = c.getContext('2d')!;
    if (activeLayer?.maskDataUrl) {
      const img = await loadImageCached(activeLayer.maskDataUrl);
      ctx.drawImage(img, 0, 0, doc.width, doc.height);
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, doc.width, doc.height);
    }
    workingMaskCanvasRef.current = c;
    return c;
  };

  const paintSoftDab = (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    color: string,
    alpha: number,
    erase = false
  ) => {
    ctx.save();
    if (erase) {
      ctx.globalCompositeOperation = 'destination-out';
    }
    const innerR = radius * (brushHardness / 100) * 0.85;
    const grad = ctx.createRadialGradient(x, y, innerR, x, y, radius);
    if (erase) {
      grad.addColorStop(0, `rgba(0,0,0,${alpha})`);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
    } else {
      // Parse hex color for smooth radial alpha gradient
      const temp = document.createElement('canvas');
      temp.width = 1;
      temp.height = 1;
      const tCtx = temp.getContext('2d')!;
      tCtx.fillStyle = color;
      tCtx.fillRect(0, 0, 1, 1);
      const [r, g, b] = tCtx.getImageData(0, 0, 1, 1).data;
      grad.addColorStop(0, `rgba(${r},${g},${b},${alpha})`);
      grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  const previewWorkingToDisplay = (
    working: HTMLCanvasElement,
    isMask = false,
    isAiMask = false
  ) => {
    const display = displayCanvasRef.current;
    if (!display) return;
    if (isAiMask) {
      redrawCanvas();
      return;
    }
    if (isMask) {
      const patchedDoc: StudioDocument = {
        ...doc,
        layers: doc.layers.map((l) => (l.id === activeLayer.id ? { ...l, maskEnabled: true } : l)),
      };
      compositeDocumentToCanvas(patchedDoc, display, {
        maskCanvasOverrides: { [activeLayer.id]: working },
      });
      return;
    }

    if (!activeLayer) return;
    compositeDocumentToCanvas(doc, display);
    const dCtx = display.getContext('2d')!;
    dCtx.imageSmoothingEnabled = true;
    dCtx.imageSmoothingQuality = 'high';

    // Draw live working strokes directly aligned to layer transform
    dCtx.save();
    dCtx.translate(doc.width / 2 + activeLayer.x, doc.height / 2 + activeLayer.y);
    dCtx.rotate((activeLayer.rotation * Math.PI) / 180);
    dCtx.scale(
      activeLayer.scaleX * (activeLayer.flipH ? -1 : 1),
      activeLayer.scaleY * (activeLayer.flipV ? -1 : 1)
    );
    dCtx.drawImage(working, -working.width / 2, -working.height / 2);
    dCtx.restore();
  };

  const handlePointerDown = async (e: React.PointerEvent) => {
    if (draggingSplit) return;
    const pt = getDocCoords(e);
    setHoverDocPt(pt);

    if (activeTool === 'pan') {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      panStartRef.current = { startX: e.clientX, startY: e.clientY, origPanX: pan.x, origPanY: pan.y };
      return;
    }

    if (activeTool === 'move' && activeLayer && !activeLayer.locked) {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      moveStartRef.current = {
        startX: pt.x,
        startY: pt.y,
        origLayerX: activeLayer.x,
        origLayerY: activeLayer.y,
      };
      return;
    }

    if (activeTool === 'eyedropper') {
      const display = displayCanvasRef.current;
      if (!display) return;
      const sx = Math.min(doc.width - 1, Math.max(0, Math.round(pt.x)));
      const sy = Math.min(doc.height - 1, Math.max(0, Math.round(pt.y)));
      const [r, g, b] = display.getContext('2d')!.getImageData(sx, sy, 1, 1).data;
      const hex = `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
      onPickColor(hex);
      return;
    }

    if (activeTool === 'text') {
      onPlaceTextAt(pt.x - doc.width / 2, pt.y - doc.height / 2);
      return;
    }

    if (activeTool === 'magic-wand') {
      const display = displayCanvasRef.current;
      if (!display) return;
      const maskUrl = magicWandMaskDataUrl(display, pt.x, pt.y, wandTolerance);
      setSelection((prev) => ({ active: true, type: 'mask', maskDataUrl: maskUrl, feather: prev.feather }));
      return;
    }

    if (activeTool === 'subject-select') {
      if (isSelectingSubject) return;
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      subjectStartRef.current = pt;
      setSubjectDragBox({ x: pt.x, y: pt.y, w: 0, h: 0 });
      return;
    }

    if (activeTool === 'marquee-rect' || activeTool === 'marquee-ellipse') {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      marqueeStartRef.current = pt;
      setSelection((prev) => ({
        active: true,
        type: activeTool === 'marquee-rect' ? 'rect' : 'ellipse',
        rect: { x: pt.x, y: pt.y, w: 0, h: 0 },
        feather: prev.feather,
      }));
      return;
    }

    if (activeTool === 'lasso') {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      lassoPointsRef.current = [pt];
      setSelection((prev) => ({ active: true, type: 'lasso', points: [pt], feather: prev.feather }));
      return;
    }

    // Clone stamp source selection (Alt+Click or pickingCloneSource mode)
    if (activeTool === 'clone' && (e.altKey || pickingCloneSource || !cloneSource)) {
      if (!activeLayer || activeLayer.type !== 'image' || !activeLayer.imageDataUrl) return;
      const prep = await prepareWorkingLayerCanvas();
      if (!prep) return;
      const { lx, ly } = docToLayerCoords(activeLayer, doc.width, doc.height, prep.w, prep.h, pt.x, pt.y);
      setCloneSource({ x: lx, y: ly });
      setPickingCloneSource(false);
      cloneOffsetRef.current = null;
      return;
    }

    // AI Removal brush paints on aiMaskCanvasRef
    if (activeTool === 'ai-remove') {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      isDrawingRef.current = true;
      lastDocPtRef.current = pt;
      const mCanvas = aiMaskCanvasRef.current;
      if (mCanvas) {
        const ctx = mCanvas.getContext('2d')!;
        paintSoftDab(ctx, pt.x, pt.y, brushSize / 2, '#ef4444', 0.9);
        setHasAiMarks(true);
        previewWorkingToDisplay(mCanvas, false, true);
      }
      return;
    }

    // Layer Mask Brush
    if (activeTool === 'mask-brush' && activeLayer && !activeLayer.locked) {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      isDrawingRef.current = true;
      lastDocPtRef.current = pt;
      const mCanvas = await prepareWorkingMaskCanvas();
      const ctx = mCanvas.getContext('2d')!;
      if (maskBrushMode === 'reveal') {
        paintSoftDab(ctx, pt.x, pt.y, brushSize / 2, '#ffffff', brushOpacity / 100, false);
      } else {
        paintSoftDab(ctx, pt.x, pt.y, brushSize / 2, '#000000', brushOpacity / 100, true);
      }
      previewWorkingToDisplay(mCanvas, true, false);
      return;
    }

    // Image painting & retouch brushes
    if (
      activeLayer &&
      activeLayer.type === 'image' &&
      !activeLayer.locked &&
      ['brush', 'eraser', 'heal', 'smooth', 'dodge', 'burn', 'clone'].includes(activeTool)
    ) {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      const prep = await prepareWorkingLayerCanvas();
      if (!prep) return;
      isDrawingRef.current = true;
      const { lx, ly } = docToLayerCoords(activeLayer, doc.width, doc.height, prep.w, prep.h, pt.x, pt.y);
      lastDocPtRef.current = { x: lx, y: ly };

      if (activeTool === 'clone' && cloneSource && !cloneOffsetRef.current) {
        cloneOffsetRef.current = { dx: cloneSource.x - lx, dy: cloneSource.y - ly };
      }

      const ctx = prep.canvas.getContext('2d')!;
      if (activeTool === 'brush') {
        paintSoftDab(ctx, lx, ly, brushSize / 2, brushColor, brushOpacity / 100, false);
      } else if (activeTool === 'eraser') {
        paintSoftDab(ctx, lx, ly, brushSize / 2, '#000000', brushOpacity / 100, true);
      } else {
        applyRetouchDab(
          prep.canvas,
          activeTool as 'heal' | 'smooth' | 'dodge' | 'burn' | 'clone',
          lx,
          ly,
          brushSize / 2,
          brushOpacity / 100,
          cloneOffsetRef.current ?? undefined
        );
      }
      previewWorkingToDisplay(prep.canvas);
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const pt = getDocCoords(e);
    setHoverDocPt(pt);

    if (panStartRef.current) {
      const dx = e.clientX - panStartRef.current.startX;
      const dy = e.clientY - panStartRef.current.startY;
      setPan({ x: panStartRef.current.origPanX + dx, y: panStartRef.current.origPanY + dy });
      return;
    }

    if (moveStartRef.current && activeLayer) {
      const dx = pt.x - moveStartRef.current.startX;
      const dy = pt.y - moveStartRef.current.startY;
      onUpdateLayer(
        activeLayer.id,
        {
          x: Math.round(moveStartRef.current.origLayerX + dx),
          y: Math.round(moveStartRef.current.origLayerY + dy),
        },
        false
      );
      return;
    }

    if (marqueeStartRef.current) {
      const s = marqueeStartRef.current;
      setSelection((prev) => ({
        active: true,
        type: activeTool === 'marquee-rect' ? 'rect' : 'ellipse',
        rect: {
          x: Math.min(s.x, pt.x),
          y: Math.min(s.y, pt.y),
          w: Math.abs(pt.x - s.x),
          h: Math.abs(pt.y - s.y),
        },
        feather: prev.feather,
      }));
      return;
    }

    if (subjectStartRef.current) {
      const s = subjectStartRef.current;
      setSubjectDragBox({
        x: Math.min(s.x, pt.x),
        y: Math.min(s.y, pt.y),
        w: Math.abs(pt.x - s.x),
        h: Math.abs(pt.y - s.y),
      });
      return;
    }

    if (activeTool === 'lasso' && lassoPointsRef.current.length > 0 && e.buttons === 1) {
      lassoPointsRef.current.push(pt);
      setSelection((prev) => ({ active: true, type: 'lasso', points: [...lassoPointsRef.current], feather: prev.feather }));
      return;
    }

    if (!isDrawingRef.current) return;

    if (activeTool === 'ai-remove' && aiMaskCanvasRef.current) {
      const ctx = aiMaskCanvasRef.current.getContext('2d')!;
      const prev = lastDocPtRef.current ?? pt;
      const dist = Math.hypot(pt.x - prev.x, pt.y - prev.y);
      const steps = Math.max(1, Math.ceil(dist / Math.max(2, brushSize * 0.25)));
      for (let i = 1; i <= steps; i++) {
        const ix = prev.x + ((pt.x - prev.x) * i) / steps;
        const iy = prev.y + ((pt.y - prev.y) * i) / steps;
        paintSoftDab(ctx, ix, iy, brushSize / 2, '#ef4444', 0.9);
      }
      lastDocPtRef.current = pt;
      previewWorkingToDisplay(aiMaskCanvasRef.current, false, true);
      return;
    }

    if (activeTool === 'mask-brush' && workingMaskCanvasRef.current) {
      const ctx = workingMaskCanvasRef.current.getContext('2d')!;
      const prev = lastDocPtRef.current ?? pt;
      const dist = Math.hypot(pt.x - prev.x, pt.y - prev.y);
      const steps = Math.max(1, Math.ceil(dist / Math.max(2, brushSize * 0.25)));
      for (let i = 1; i <= steps; i++) {
        const ix = prev.x + ((pt.x - prev.x) * i) / steps;
        const iy = prev.y + ((pt.y - prev.y) * i) / steps;
        paintSoftDab(
          ctx,
          ix,
          iy,
          brushSize / 2,
          maskBrushMode === 'reveal' ? '#ffffff' : '#000000',
          brushOpacity / 100,
          maskBrushMode === 'hide'
        );
      }
      lastDocPtRef.current = pt;
      previewWorkingToDisplay(workingMaskCanvasRef.current, true, false);
      return;
    }

    if (workingLayerCanvasRef.current && activeLayer) {
      const wCanvas = workingLayerCanvasRef.current;
      const { lx, ly } = docToLayerCoords(
        activeLayer,
        doc.width,
        doc.height,
        wCanvas.width,
        wCanvas.height,
        pt.x,
        pt.y
      );
      const prev = lastDocPtRef.current ?? { x: lx, y: ly };
      const dist = Math.hypot(lx - prev.x, ly - prev.y);
      const spacing = activeTool === 'smooth' || activeTool === 'heal' ? Math.max(4, brushSize * 0.35) : Math.max(2, brushSize * 0.22);
      const steps = Math.max(1, Math.ceil(dist / spacing));
      const ctx = wCanvas.getContext('2d')!;

      for (let i = 1; i <= steps; i++) {
        const ix = prev.x + ((lx - prev.x) * i) / steps;
        const iy = prev.y + ((ly - prev.y) * i) / steps;
        if (activeTool === 'brush') {
          paintSoftDab(ctx, ix, iy, brushSize / 2, brushColor, brushOpacity / 100, false);
        } else if (activeTool === 'eraser') {
          paintSoftDab(ctx, ix, iy, brushSize / 2, '#000000', brushOpacity / 100, true);
        } else {
          applyRetouchDab(
            wCanvas,
            activeTool as 'heal' | 'smooth' | 'dodge' | 'burn' | 'clone',
            ix,
            iy,
            brushSize / 2,
            brushOpacity / 100,
            cloneOffsetRef.current ?? undefined
          );
        }
      }
      lastDocPtRef.current = { x: lx, y: ly };
      previewWorkingToDisplay(wCanvas);
    }
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (panStartRef.current) {
      panStartRef.current = null;
      return;
    }
    if (moveStartRef.current && activeLayer) {
      moveStartRef.current = null;
      onUpdateLayer(activeLayer.id, { x: activeLayer.x, y: activeLayer.y }, true);
      return;
    }
    if (marqueeStartRef.current) {
      marqueeStartRef.current = null;
      return;
    }
    if (subjectStartRef.current) {
      const s = subjectStartRef.current;
      const endPt = getDocCoords(e);
      subjectStartRef.current = null;
      setSubjectDragBox(null);
      const boxW = Math.abs(endPt.x - s.x);
      const boxH = Math.abs(endPt.y - s.y);
      if (boxW > 18 && boxH > 18) {
        const xmin = Math.max(0, Math.min(1000, Math.round((Math.min(s.x, endPt.x) / doc.width) * 1000)));
        const ymin = Math.max(0, Math.min(1000, Math.round((Math.min(s.y, endPt.y) / doc.height) * 1000)));
        const xmax = Math.max(0, Math.min(1000, Math.round((Math.max(s.x, endPt.x) / doc.width) * 1000)));
        const ymax = Math.max(0, Math.min(1000, Math.round((Math.max(s.y, endPt.y) / doc.height) * 1000)));
        onSelectSubject({ targetBox: { xmin, ymin, xmax, ymax } });
      } else {
        const x = Math.max(0, Math.min(1000, Math.round((endPt.x / doc.width) * 1000)));
        const y = Math.max(0, Math.min(1000, Math.round((endPt.y / doc.height) * 1000)));
        onSelectSubject({ targetPoint: { x, y } });
      }
      return;
    }
    if (activeTool === 'lasso' && lassoPointsRef.current.length > 0) {
      lassoPointsRef.current = [];
      return;
    }
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    lastDocPtRef.current = null;

    if (activeTool === 'mask-brush' && workingMaskCanvasRef.current && activeLayer) {
      const maskUrl = workingMaskCanvasRef.current.toDataURL('image/png');
      workingMaskCanvasRef.current = null;
      onUpdateLayer(activeLayer.id, { maskDataUrl: maskUrl, maskEnabled: true }, true);
      return;
    }

    if (workingLayerCanvasRef.current && activeLayer) {
      const nextUrl = workingLayerCanvasRef.current.toDataURL('image/png');
      workingLayerCanvasRef.current = null;
      onUpdateLayer(activeLayer.id, { imageDataUrl: nextUrl }, true);
    }
  };

  // Crop Drag handlers
  const handleCropPointerDown = (mode: 'move' | 'nw' | 'ne' | 'sw' | 'se', e: React.PointerEvent) => {
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    cropDragRef.current = {
      mode,
      startX: e.clientX,
      startY: e.clientY,
      orig: { ...cropRect },
    };
  };

  const handleCropPointerMove = (e: React.PointerEvent) => {
    if (!cropDragRef.current) return;
    const { mode, startX, startY, orig } = cropDragRef.current;
    const dx = (e.clientX - startX) / effectiveScale;
    const dy = (e.clientY - startY) / effectiveScale;
    const preset = CROP_PRESETS.find((p) => p.id === cropPresetId);
    const lockedRatio = preset?.ratio ?? null;

    let next = { ...orig };
    if (mode === 'move') {
      next.x = Math.max(0, Math.min(doc.width - orig.w, orig.x + dx));
      next.y = Math.max(0, Math.min(doc.height - orig.h, orig.y + dy));
    } else {
      if (mode.includes('e')) {
        next.w = Math.max(40, Math.min(doc.width - orig.x, orig.w + dx));
      }
      if (mode.includes('s')) {
        next.h = Math.max(40, Math.min(doc.height - orig.y, orig.h + dy));
      }
      if (mode.includes('w')) {
        const nw = Math.max(40, orig.w - dx);
        const maxW = orig.x + orig.w;
        next.w = Math.min(maxW, nw);
        next.x = orig.x + orig.w - next.w;
      }
      if (mode.includes('n')) {
        const nh = Math.max(40, orig.h - dy);
        const maxH = orig.y + orig.h;
        next.h = Math.min(maxH, nh);
        next.y = orig.y + orig.h - next.h;
      }
      if (lockedRatio) {
        next.h = Math.round(next.w / lockedRatio);
        if (next.y + next.h > doc.height) {
          next.h = doc.height - next.y;
          next.w = Math.round(next.h * lockedRatio);
        }
      }
    }
    setCropRect({
      x: Math.round(next.x),
      y: Math.round(next.y),
      w: Math.round(next.w),
      h: Math.round(next.h),
    });
  };

  const handleCropPointerUp = () => {
    cropDragRef.current = null;
  };

  const handleWheel = (e: React.WheelEvent) => {
    if (e.ctrlKey || Math.abs(e.deltaY) > 0) {
      const factor = e.deltaY < 0 ? 1.08 : 0.92;
      setZoom((z) => Math.min(4, Math.max(0.25, Number((z * factor).toFixed(2)))));
    }
  };

  const isBrushTool = ['brush', 'eraser', 'heal', 'smooth', 'dodge', 'burn', 'clone', 'ai-remove', 'mask-brush'].includes(activeTool);
  const activeCropPreset = CROP_PRESETS.find((p) => p.id === cropPresetId);

  return (
    <div
      ref={containerRef}
      onWheel={handleWheel}
      className="relative flex-1 overflow-hidden bg-[#0a0c10] select-none flex items-center justify-center touch-none"
    >
      {/* Subtle radial studio spotlight */}
      <div
        className="pointer-events-none absolute inset-0 opacity-40"
        style={{
          background: 'radial-gradient(circle at center, rgba(255,255,255,0.035) 0%, transparent 70%)',
        }}
      />

      {/* Transformed Canvas Stage */}
      <div
        className="relative shadow-2xl shadow-black/80 ring-1 ring-white/10"
        style={{
          width: doc.width * effectiveScale,
          height: doc.height * effectiveScale,
          transform: `translate(${pan.x}px, ${pan.y}px)`,
        }}
      >
        <div className="studio-checkerboard absolute inset-0" />

        <canvas
          ref={displayCanvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="relative block w-full h-full touch-none"
          style={{
            cursor:
              activeTool === 'pan'
                ? 'grab'
                : activeTool === 'move'
                ? 'move'
                : activeTool === 'eyedropper'
                ? 'crosshair'
                : isBrushTool
                ? 'none'
                : 'crosshair',
          }}
        />

        {/* Passport Guide Overlay when enabled outside crop */}
        {doc.passportGuideEnabled && activeTool !== 'crop' && (
          <svg
            viewBox={`0 0 ${doc.width} ${doc.height}`}
            className="pointer-events-none absolute inset-0 w-full h-full"
          >
            <ellipse
              cx={doc.width * 0.5}
              cy={doc.height * 0.42}
              rx={doc.width * 0.24}
              ry={doc.height * 0.23}
              fill="none"
              stroke="#f59e0b"
              strokeWidth={Math.max(1.5, doc.width * 0.002)}
              strokeDasharray="8 6"
              opacity={0.75}
            />
            <line
              x1={doc.width * 0.12}
              y1={doc.height * 0.39}
              x2={doc.width * 0.88}
              y2={doc.height * 0.39}
              stroke="#38bdf8"
              strokeWidth={Math.max(1, doc.width * 0.0015)}
              strokeDasharray="6 6"
              opacity={0.7}
            />
            <line
              x1={doc.width * 0.5}
              y1={0}
              x2={doc.width * 0.5}
              y2={doc.height}
              stroke="#f59e0b"
              strokeWidth={Math.max(1, doc.width * 0.0015)}
              strokeDasharray="4 6"
              opacity={0.45}
            />
          </svg>
        )}

        {/* Pixel Mask Selection Highlight Overlay */}
        {selection.active && selection.type === 'mask' && selection.maskDataUrl && (
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              backgroundColor: 'rgba(245, 158, 11, 0.34)',
              WebkitMaskImage: `url(${selection.maskDataUrl})`,
              maskImage: `url(${selection.maskDataUrl})`,
              WebkitMaskSize: '100% 100%',
              maskSize: '100% 100%',
            }}
          />
        )}

        {/* Subject Select Drag Box Preview */}
        {subjectDragBox && subjectDragBox.w > 4 && subjectDragBox.h > 4 && (
          <svg
            viewBox={`0 0 ${doc.width} ${doc.height}`}
            className="pointer-events-none absolute inset-0 w-full h-full"
          >
            <rect
              x={subjectDragBox.x}
              y={subjectDragBox.y}
              width={subjectDragBox.w}
              height={subjectDragBox.h}
              fill="rgba(245, 158, 11, 0.1)"
              stroke="#fbbf24"
              strokeWidth={Math.max(1.5, doc.width * 0.0025)}
              strokeDasharray="8 5"
            />
          </svg>
        )}

        {/* Selection Marching Ants SVG Overlay */}
        {selection.active && (
          <svg
            viewBox={`0 0 ${doc.width} ${doc.height}`}
            className="pointer-events-none absolute inset-0 w-full h-full"
          >
            {selection.type === 'rect' && selection.rect && (
              <rect
                x={selection.rect.x}
                y={selection.rect.y}
                width={selection.rect.w}
                height={selection.rect.h}
                fill="rgba(245, 158, 11, 0.08)"
                stroke="#fbbf24"
                strokeWidth={Math.max(1.5, doc.width * 0.0025)}
                strokeDasharray="8 5"
              />
            )}
            {selection.type === 'ellipse' && selection.rect && (
              <ellipse
                cx={selection.rect.x + selection.rect.w / 2}
                cy={selection.rect.y + selection.rect.h / 2}
                rx={selection.rect.w / 2}
                ry={selection.rect.h / 2}
                fill="rgba(245, 158, 11, 0.08)"
                stroke="#fbbf24"
                strokeWidth={Math.max(1.5, doc.width * 0.0025)}
                strokeDasharray="8 5"
              />
            )}
            {selection.type === 'lasso' && selection.points && selection.points.length > 1 && (
              <polygon
                points={selection.points.map((p) => `${p.x},${p.y}`).join(' ')}
                fill="rgba(245, 158, 11, 0.1)"
                stroke="#fbbf24"
                strokeWidth={Math.max(1.5, doc.width * 0.0025)}
                strokeDasharray="8 5"
              />
            )}
          </svg>
        )}

        {/* Interactive Crop Overlay */}
        {activeTool === 'crop' && (
          <div className="absolute inset-0">
            {/* Darkened outside mask */}
            <div
              className="pointer-events-none absolute inset-0 bg-black/60"
              style={{
                clipPath: `polygon(
                  0% 0%, 100% 0%, 100% 100%, 0% 100%,
                  0% ${(cropRect.y / doc.height) * 100}%,
                  ${(cropRect.x / doc.width) * 100}% ${(cropRect.y / doc.height) * 100}%,
                  ${(cropRect.x / doc.width) * 100}% ${((cropRect.y + cropRect.h) / doc.height) * 100}%,
                  ${((cropRect.x + cropRect.w) / doc.width) * 100}% ${((cropRect.y + cropRect.h) / doc.height) * 100}%,
                  ${((cropRect.x + cropRect.w) / doc.width) * 100}% ${(cropRect.y / doc.height) * 100}%,
                  0% ${(cropRect.y / doc.height) * 100}%
                )`,
              }}
            />

            {/* Draggable Crop Box */}
            <div
              onPointerDown={(e) => handleCropPointerDown('move', e)}
              onPointerMove={handleCropPointerMove}
              onPointerUp={handleCropPointerUp}
              style={{
                left: cropRect.x * effectiveScale,
                top: cropRect.y * effectiveScale,
                width: cropRect.w * effectiveScale,
                height: cropRect.h * effectiveScale,
              }}
              className="absolute border-2 border-amber-400 cursor-move touch-none"
            >
              {/* Rule of thirds */}
              <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
                {Array.from({ length: 9 }).map((_, idx) => (
                  <div key={idx} className="border border-white/20" />
                ))}
              </div>

              {/* Passport Head Guide inside Crop Box */}
              {activeCropPreset?.isPassport && (
                <svg viewBox="0 0 100 128" className="pointer-events-none absolute inset-0 w-full h-full opacity-80">
                  <ellipse cx="50" cy="52" rx="25" ry="30" fill="none" stroke="#fbbf24" strokeWidth="1" strokeDasharray="3 3" />
                  <line x1="15" y1="48" x2="85" y2="48" stroke="#38bdf8" strokeWidth="0.8" strokeDasharray="2 2" />
                </svg>
              )}

              {/* 4 Corner Handles */}
              {(['nw', 'ne', 'sw', 'se'] as const).map((corner) => (
                <div
                  key={corner}
                  onPointerDown={(e) => handleCropPointerDown(corner, e)}
                  onPointerMove={handleCropPointerMove}
                  onPointerUp={handleCropPointerUp}
                  className={`absolute w-5 h-5 bg-amber-400 border-2 border-[#0d0f13] rounded-sm touch-none ${
                    corner === 'nw'
                      ? '-top-2.5 -left-2.5 cursor-nwse-resize'
                      : corner === 'ne'
                      ? '-top-2.5 -right-2.5 cursor-nesw-resize'
                      : corner === 'sw'
                      ? '-bottom-2.5 -left-2.5 cursor-nesw-resize'
                      : '-bottom-2.5 -right-2.5 cursor-nwse-resize'
                  }`}
                />
              ))}
            </div>
          </div>
        )}

        {/* Before / After Compare Divider */}
        {compareMode && (
          <div
            onPointerDown={(e) => {
              e.stopPropagation();
              (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
              setDraggingSplit(true);
            }}
            onPointerMove={(e) => {
              if (!draggingSplit || !displayCanvasRef.current) return;
              const rect = displayCanvasRef.current.getBoundingClientRect();
              const ratio = Math.min(0.95, Math.max(0.05, (e.clientX - rect.left) / rect.width));
              setCompareSplit(ratio);
            }}
            onPointerUp={() => setDraggingSplit(false)}
            style={{ left: `${compareSplit * 100}%` }}
            className="absolute inset-y-0 w-0.5 bg-amber-400 cursor-ew-resize z-20"
          >
            <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-8 h-8 rounded-full bg-amber-500 text-slate-950 font-bold text-xs flex items-center justify-center shadow-lg">
              ↔
            </div>
          </div>
        )}

        {/* Live Brush Ring Cursor */}
        {isBrushTool && hoverDocPt && (
          <div
            className="pointer-events-none absolute rounded-full border border-amber-300/90 shadow-[0_0_0_1px_rgba(0,0,0,0.6)]"
            style={{
              left: hoverDocPt.x * effectiveScale - (brushSize * effectiveScale) / 2,
              top: hoverDocPt.y * effectiveScale - (brushSize * effectiveScale) / 2,
              width: brushSize * effectiveScale,
              height: brushSize * effectiveScale,
            }}
          />
        )}
      </div>

      {/* Contextual Floating Bar: Crop Apply */}
      {activeTool === 'crop' && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 px-3 py-2 rounded-xl bg-[#15181e]/95 border border-white/15 shadow-2xl backdrop-blur-md">
          <span className="text-xs font-mono-num text-slate-300 hidden sm:inline">
            {activeCropPreset?.targetWidth
              ? `${activeCropPreset.targetWidth}×${activeCropPreset.targetHeight}px`
              : `${cropRect.w}×${cropRect.h}px`}
          </span>
          <button
            type="button"
            onClick={() =>
              onApplyCrop(
                cropRect,
                activeCropPreset?.targetWidth,
                activeCropPreset?.targetHeight,
                activeCropPreset?.isPassport
              )
            }
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400 min-h-[36px]"
          >
            <Check className="w-3.5 h-3.5" />
            <span>{lang === 'bn' ? 'ক্রপ প্রয়োগ' : 'Apply Crop'}</span>
          </button>
          <button
            type="button"
            onClick={onCancelTool}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 text-slate-200 text-xs hover:bg-white/15 min-h-[36px]"
          >
            <X className="w-3.5 h-3.5" />
            <span>{lang === 'bn' ? 'বাতিল' : 'Cancel'}</span>
          </button>
        </div>
      )}

      {/* Contextual Floating Bar: Clone Stamp Source Picker */}
      {activeTool === 'clone' && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 px-3 py-2 rounded-xl bg-[#15181e]/95 border border-white/15 shadow-2xl backdrop-blur-md">
          <button
            type="button"
            onClick={() => setPickingCloneSource(true)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium min-h-[36px] ${
              pickingCloneSource || !cloneSource
                ? 'bg-amber-500 text-slate-950 font-semibold'
                : 'bg-white/10 text-slate-200 hover:bg-white/15'
            }`}
          >
            <Crosshair className="w-3.5 h-3.5" />
            <span>
              {pickingCloneSource || !cloneSource
                ? lang === 'bn'
                  ? 'সোর্স পয়েন্টে ট্যাপ করুন'
                  : 'Tap Clone Source'
                : lang === 'bn'
                ? 'নতুন সোর্স নিন'
                : 'Repick Source'}
            </span>
          </button>
        </div>
      )}

      {/* Contextual Floating Bar: AI Removal Apply */}
      {activeTool === 'ai-remove' && hasAiMarks && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 px-3 py-2 rounded-xl bg-[#15181e]/95 border border-white/15 shadow-2xl backdrop-blur-md">
          <button
            type="button"
            onClick={onApplyAiRemoval}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400 min-h-[36px]"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{lang === 'bn' ? 'এআই রিমুভ করুন' : 'Remove Marked Area'}</span>
          </button>
          <button
            type="button"
            onClick={onClearAiMarks}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 text-slate-200 text-xs hover:bg-white/15 min-h-[36px]"
          >
            <Eraser className="w-3.5 h-3.5" />
            <span>{lang === 'bn' ? 'মুছুন' : 'Clear'}</span>
          </button>
        </div>
      )}

      {/* Contextual Floating Bar: Auto Skin Smooth Quick Trigger */}
      {activeTool === 'smooth' && activeLayer && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 px-3 py-2 rounded-xl bg-[#15181e]/95 border border-white/15 shadow-2xl backdrop-blur-md">
          <button
            type="button"
            onClick={onAutoSkinSmooth}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors min-h-[36px] whitespace-nowrap ${
              (activeLayer.adjustments.skinSmooth ?? 0) > 0
                ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                : 'bg-amber-500 text-slate-950 hover:bg-amber-400'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>
              {(activeLayer.adjustments.skinSmooth ?? 0) > 0
                ? lang === 'bn'
                  ? `অটো স্মুথ (${activeLayer.adjustments.skinSmooth}%)`
                  : `Auto Smooth (${activeLayer.adjustments.skinSmooth}%)`
                : lang === 'bn'
                ? 'অটো স্কিন স্মুথ করুন'
                : 'Auto Smooth Skin'}
            </span>
          </button>
        </div>
      )}

      {/* Contextual Floating Bar: Subject Selection Prompt */}
      {activeTool === 'subject-select' && !selection.active && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 px-3 py-2 rounded-xl bg-[#15181e]/95 border border-white/15 shadow-2xl backdrop-blur-md max-w-[92vw]">
          <span className="text-[11px] text-slate-300 hidden sm:inline whitespace-nowrap">
            {lang === 'bn' ? 'সাবজেক্টে ট্যাপ/ড্র্যাগ করুন অথবা:' : 'Tap or drag an object, or:'}
          </span>
          <button
            type="button"
            disabled={isSelectingSubject}
            onClick={() => onSelectSubject()}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400 disabled:opacity-60 min-h-[36px] whitespace-nowrap"
          >
            <Focus className="w-3.5 h-3.5" />
            <span>
              {isSelectingSubject
                ? lang === 'bn'
                  ? 'সাবজেক্ট সিলেক্ট হচ্ছে...'
                  : 'Selecting Subject...'
                : lang === 'bn'
                ? 'সাবজেক্ট সিলেক্ট করুন'
                : 'Select Subject'}
            </span>
          </button>
        </div>
      )}

      {/* Contextual Floating Bar: Active Selection Actions */}
      {selection.active && ['subject-select', 'marquee-rect', 'marquee-ellipse', 'lasso', 'magic-wand'].includes(activeTool) && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#15181e]/95 border border-white/15 shadow-2xl backdrop-blur-md max-w-[94vw] overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={onCopySelectionToLayer}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400 min-h-[36px] whitespace-nowrap shrink-0"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>{lang === 'bn' ? 'নতুন লেয়ার' : 'To Layer'}</span>
          </button>
          <button
            type="button"
            onClick={onCreateMaskFromSelection}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/10 text-slate-100 text-xs font-medium hover:bg-white/15 min-h-[36px] whitespace-nowrap shrink-0"
          >
            <Scissors className="w-3.5 h-3.5 text-amber-400" />
            <span>{lang === 'bn' ? 'মাস্ক তৈরি' : 'Make Mask'}</span>
          </button>
          <button
            type="button"
            onClick={onInvertSelection}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 text-slate-200 text-xs hover:bg-white/15 min-h-[36px] whitespace-nowrap shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{lang === 'bn' ? 'উল্টান' : 'Invert'}</span>
          </button>
          <button
            type="button"
            onClick={onDeleteSelectedPixels}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-500/20 text-rose-300 text-xs hover:bg-rose-500/30 min-h-[36px] whitespace-nowrap shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{lang === 'bn' ? 'মুছুন' : 'Delete'}</span>
          </button>
          <button
            type="button"
            onClick={() => setSelection({ active: false, type: 'rect', feather: 0 })}
            className="px-2.5 py-1.5 rounded-lg bg-white/10 text-slate-300 text-xs hover:bg-white/15 min-h-[36px] shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Compact Top-Right Zoom & Reset Controls */}
      <div className="absolute top-3 right-3 z-20 flex items-center gap-1 px-1.5 py-1 rounded-xl bg-[#15181e]/90 border border-white/10 backdrop-blur-md">
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(0.25, Number((z - 0.15).toFixed(2))))}
          className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10"
          title="Zoom Out"
        >
          <ZoomOut className="w-3.5 h-3.5" />
        </button>
        <span className="px-1.5 text-[11px] font-mono-num text-slate-200 min-w-[42px] text-center">
          {Math.round(zoom * 100)}%
        </span>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(4, Number((z + 0.15).toFixed(2))))}
          className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10"
          title="Zoom In"
        >
          <ZoomIn className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => {
            setZoom(1);
            setPan({ x: 0, y: 0 });
          }}
          className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10"
          title="Fit Screen"
        >
          {pan.x !== 0 || pan.y !== 0 ? <RotateCcw className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
        </button>
      </div>
    </div>
  );
};
