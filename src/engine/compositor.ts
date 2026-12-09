import { StudioDocument, StudioLayer } from '../types/studio';
import { applyColorAndFilterPipeline, isAdjustmentsDefault } from './pixelEngine';

// Memory image cache for fast synchronous canvas drawing
const imageCache = new Map<string, HTMLImageElement>();
const processedCache = new Map<string, HTMLCanvasElement>();

export function loadImageCached(dataUrl: string): Promise<HTMLImageElement> {
  const cached = imageCache.get(dataUrl);
  if (cached && cached.complete) return Promise.resolve(cached);
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      imageCache.set(dataUrl, img);
      resolve(img);
    };
    img.onerror = reject;
    img.src = dataUrl;
  });
}

export async function preloadDocumentAssets(doc: StudioDocument): Promise<void> {
  const urls: string[] = [];
  for (const l of doc.layers) {
    if (l.imageDataUrl) urls.push(l.imageDataUrl);
    if (l.maskDataUrl) urls.push(l.maskDataUrl);
  }
  await Promise.all(urls.map((u) => loadImageCached(u).catch(() => null)));
}

function getAdjustmentKey(layer: StudioLayer): string {
  return `${layer.imageDataUrl || ''}::${JSON.stringify(layer.adjustments)}::${layer.filterPreset}::${layer.filterIntensity}`;
}

export function renderSingleLayerCanvas(
  layer: StudioLayer,
  docWidth: number,
  docHeight: number,
  bypassAdjustments = false,
  maskCanvasOverride?: HTMLCanvasElement
): HTMLCanvasElement {
  const layerCanvas = document.createElement('canvas');
  layerCanvas.width = docWidth;
  layerCanvas.height = docHeight;
  const ctx = layerCanvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // Prepare raw source canvas for layer content
  const contentCanvas = document.createElement('canvas');
  contentCanvas.width = docWidth;
  contentCanvas.height = docHeight;
  const cCtx = contentCanvas.getContext('2d')!;
  cCtx.imageSmoothingEnabled = true;
  cCtx.imageSmoothingQuality = 'high';

  cCtx.save();
  cCtx.translate(docWidth / 2 + layer.x, docHeight / 2 + layer.y);
  cCtx.rotate((layer.rotation * Math.PI) / 180);
  cCtx.scale(layer.scaleX * (layer.flipH ? -1 : 1), layer.scaleY * (layer.flipV ? -1 : 1));

  if (layer.type === 'fill' && layer.fillColor) {
    cCtx.fillStyle = layer.fillColor;
    cCtx.fillRect(-docWidth / 2, -docHeight / 2, docWidth, docHeight);
  } else if (layer.type === 'text' && layer.text !== undefined) {
    const fontSize = layer.fontSize ?? 56;
    const weight = layer.fontWeight ?? '700';
    const style = layer.fontStyle ?? 'normal';
    const family = layer.fontFamily ?? 'Plus Jakarta Sans, Hind Siliguri, sans-serif';
    cCtx.font = `${style} ${weight} ${fontSize}px ${family}`;
    cCtx.fillStyle = layer.textColor ?? '#ffffff';
    cCtx.textAlign = layer.textAlign ?? 'center';
    cCtx.textBaseline = 'middle';
    const lines = (layer.text || 'Text').split('\n');
    const lineHeight = fontSize * 1.2;
    const startY = -((lines.length - 1) * lineHeight) / 2;
    lines.forEach((line, idx) => {
      cCtx.fillText(line, 0, startY + idx * lineHeight);
    });
  } else if (layer.type === 'image' && layer.imageDataUrl) {
    const img = imageCache.get(layer.imageDataUrl);
    if (img && img.complete) {
      if (!bypassAdjustments && !isAdjustmentsDefault(layer.adjustments, layer.filterPreset)) {
        const key = getAdjustmentKey(layer);
        let filtered = processedCache.get(key);
        if (!filtered) {
          filtered = document.createElement('canvas');
          filtered.width = img.naturalWidth || img.width;
          filtered.height = img.naturalHeight || img.height;
          const fCtx = filtered.getContext('2d')!;
          fCtx.drawImage(img, 0, 0);
          const rawData = fCtx.getImageData(0, 0, filtered.width, filtered.height);
          const adjData = applyColorAndFilterPipeline(
            rawData,
            layer.adjustments,
            layer.filterPreset,
            layer.filterIntensity
          );
          fCtx.putImageData(adjData, 0, 0);
          if (processedCache.size > 24) {
            const firstKey = processedCache.keys().next().value;
            if (firstKey) processedCache.delete(firstKey);
          }
          processedCache.set(key, filtered);
        }
        cCtx.drawImage(filtered, -filtered.width / 2, -filtered.height / 2);
      } else {
        cCtx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
      }
    }
  }
  cCtx.restore();

  // Apply Layer Mask if present & enabled (or live mask override)
  if (layer.maskEnabled && (maskCanvasOverride || layer.maskDataUrl)) {
    if (maskCanvasOverride) {
      cCtx.save();
      cCtx.globalCompositeOperation = 'destination-in';
      cCtx.drawImage(maskCanvasOverride, 0, 0, docWidth, docHeight);
      cCtx.restore();
    } else if (layer.maskDataUrl) {
      const maskImg = imageCache.get(layer.maskDataUrl);
      if (maskImg && maskImg.complete) {
        cCtx.save();
        cCtx.globalCompositeOperation = 'destination-in';
        cCtx.drawImage(maskImg, 0, 0, docWidth, docHeight);
        cCtx.restore();
      }
    }
  }

  // Apply Layer Styles onto layerCanvas
  const st = layer.styles;

  // 1. Drop Shadow
  if (st.dropShadow.enabled) {
    ctx.save();
    ctx.shadowColor = st.dropShadow.color;
    ctx.shadowBlur = st.dropShadow.blur;
    ctx.shadowOffsetX = st.dropShadow.offsetX;
    ctx.shadowOffsetY = st.dropShadow.offsetY;
    ctx.globalAlpha = st.dropShadow.opacity / 100;
    ctx.drawImage(contentCanvas, 0, 0);
    ctx.restore();
  }

  // 2. Outer Glow
  if (st.outerGlow.enabled) {
    ctx.save();
    ctx.shadowColor = st.outerGlow.color;
    ctx.shadowBlur = st.outerGlow.blur;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
    ctx.globalAlpha = st.outerGlow.opacity / 100;
    ctx.drawImage(contentCanvas, 0, 0);
    ctx.restore();
  }

  // 3. Stroke Outline (8-way silhouette offset)
  if (st.stroke.enabled && st.stroke.width > 0) {
    const strokeCanvas = document.createElement('canvas');
    strokeCanvas.width = docWidth;
    strokeCanvas.height = docHeight;
    const sCtx = strokeCanvas.getContext('2d')!;
    const w = st.stroke.width;
    const angles = 12;
    for (let a = 0; a < angles; a++) {
      const theta = (a / angles) * Math.PI * 2;
      sCtx.drawImage(contentCanvas, Math.cos(theta) * w, Math.sin(theta) * w);
    }
    sCtx.globalCompositeOperation = 'source-in';
    sCtx.fillStyle = st.stroke.color;
    sCtx.fillRect(0, 0, docWidth, docHeight);

    ctx.save();
    ctx.globalAlpha = st.stroke.opacity / 100;
    ctx.drawImage(strokeCanvas, 0, 0);
    ctx.restore();
  }

  // Draw Main Layer Content
  ctx.drawImage(contentCanvas, 0, 0);

  // 4. Inner Shadow / Bevel Highlights (clipped via source-atop)
  if (st.innerShadow.enabled) {
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    ctx.shadowColor = st.innerShadow.color;
    ctx.shadowBlur = st.innerShadow.blur;
    ctx.shadowOffsetX = 4;
    ctx.shadowOffsetY = 4;
    ctx.globalAlpha = st.innerShadow.opacity / 100;
    ctx.strokeStyle = st.innerShadow.color;
    ctx.lineWidth = 8;
    ctx.strokeRect(0, 0, docWidth, docHeight);
    ctx.restore();
  }

  if (st.bevel.enabled) {
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    const d = st.bevel.depth;
    ctx.globalAlpha = (st.bevel.opacity / 100) * 0.55;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, docWidth, d);
    ctx.fillRect(0, 0, d, docHeight);
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, docHeight - d, docWidth, d);
    ctx.fillRect(docWidth - d, 0, d, docHeight);
    ctx.restore();
  }

  return layerCanvas;
}

export function compositeDocumentToCanvas(
  doc: StudioDocument,
  targetCanvas: HTMLCanvasElement,
  options?: {
    bypassAdjustments?: boolean;
    transparentBg?: boolean;
    maskCanvasOverrides?: Record<string, HTMLCanvasElement>;
  }
): void {
  targetCanvas.width = doc.width;
  targetCanvas.height = doc.height;
  const ctx = targetCanvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.clearRect(0, 0, doc.width, doc.height);

  if (doc.passportBgColor && doc.passportBgColor !== 'transparent' && !options?.transparentBg) {
    ctx.fillStyle = doc.passportBgColor;
    ctx.fillRect(0, 0, doc.width, doc.height);
  }

  for (const layer of doc.layers) {
    if (!layer.visible || layer.opacity <= 0) continue;
    const rendered = renderSingleLayerCanvas(
      layer,
      doc.width,
      doc.height,
      options?.bypassAdjustments,
      options?.maskCanvasOverrides?.[layer.id]
    );
    ctx.save();
    ctx.globalAlpha = layer.opacity / 100;
    ctx.globalCompositeOperation = layer.blendMode;
    ctx.drawImage(rendered, 0, 0);
    ctx.restore();
  }

  // Document Photo Border / Frame Overlay
  const border = doc.photoBorder;
  if (border?.enabled && border.width > 0 && !options?.bypassAdjustments) {
    const minDim = Math.min(doc.width, doc.height);
    const bw = Math.max(2, Math.round((border.width / 1000) * minDim));
    const color = border.color || '#ffffff';

    ctx.save();
    ctx.fillStyle = color;
    ctx.strokeStyle = color;

    const hex = color.startsWith('#') && color.length === 7 ? color : '#ffffff';
    const rC = parseInt(hex.slice(1, 3), 16);
    const gC = parseInt(hex.slice(3, 5), 16);
    const bC = parseInt(hex.slice(5, 7), 16);
    const isDarkBorder = 0.299 * rC + 0.587 * gC + 0.114 * bC < 128;
    const autoContrastLine = isDarkBorder ? 'rgba(255,255,255,0.65)' : 'rgba(15,23,42,0.55)';

    if (border.style === 'polaroid') {
      const bottomH = Math.round(bw * 3.1);
      ctx.fillRect(0, 0, doc.width, bw); // top
      ctx.fillRect(0, doc.height - bottomH, doc.width, bottomH); // wide bottom mat
      ctx.fillRect(0, 0, bw, doc.height); // left
      ctx.fillRect(doc.width - bw, 0, bw, doc.height); // right

      ctx.strokeStyle = isDarkBorder ? 'rgba(255,255,255,0.28)' : 'rgba(15,23,42,0.18)';
      ctx.lineWidth = Math.max(1, Math.round(bw * 0.08));
      ctx.strokeRect(bw, bw, Math.max(1, doc.width - bw * 2), Math.max(1, doc.height - bw - bottomH));
    } else if (border.style === 'rounded') {
      const radius = Math.max(12, Math.round(bw * 1.4));
      const iw = Math.max(2, doc.width - bw * 2);
      const ih = Math.max(2, doc.height - bw * 2);
      const r = Math.min(radius, iw / 3, ih / 3);
      const framePath = new Path2D();
      framePath.rect(0, 0, doc.width, doc.height);
      framePath.roundRect(bw, bw, iw, ih, r);
      ctx.fill(framePath, 'evenodd');

      ctx.strokeStyle = isDarkBorder ? 'rgba(255,255,255,0.28)' : 'rgba(15,23,42,0.22)';
      ctx.lineWidth = Math.max(1, Math.round(bw * 0.09));
      const innerPath = new Path2D();
      innerPath.roundRect(bw, bw, iw, ih, r);
      ctx.stroke(innerPath);
    } else if (border.style === 'double') {
      ctx.lineWidth = bw;
      ctx.strokeRect(bw / 2, bw / 2, Math.max(1, doc.width - bw), Math.max(1, doc.height - bw));

      const gap = Math.max(2, Math.round(bw * 0.45));
      const innerStroke = Math.max(1.5, Math.round(bw * 0.22));
      ctx.strokeStyle = autoContrastLine;
      ctx.lineWidth = innerStroke;
      const inset = bw + gap;
      if (doc.width > inset * 2 && doc.height > inset * 2) {
        ctx.strokeRect(inset, inset, doc.width - inset * 2, doc.height - inset * 2);
      }
    } else {
      // Classic solid border
      ctx.lineWidth = bw * 2;
      ctx.strokeRect(0, 0, doc.width, doc.height);
    }
    ctx.restore();
  }
}
