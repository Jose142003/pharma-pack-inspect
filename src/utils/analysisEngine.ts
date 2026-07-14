export interface ColorAnalysis {
  dominantColor: string;
  colorConsistency: number;
  status: 'ok' | 'warning' | 'error';
}

export interface DefectAnalysis {
  hasDefects: boolean;
  defectCount: number;
  defectTypes: string[];
  status: 'ok' | 'warning' | 'error';
}

export interface SealAnalysis {
  sealIntact: boolean;
  confidence: number;
  status: 'ok' | 'warning' | 'error';
}

export interface AnalysisResult {
  color: ColorAnalysis;
  defects: DefectAnalysis;
  seal: SealAnalysis;
}

function rgbToColorName(r: number, g: number, b: number): string {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);

  if (max < 40) return 'negro';
  if (min > 210) return 'blanco';

  const delta = max - min;
  if (delta < 15) return 'gris';

  let hue = 0;
  if (max === r) {
    hue = ((g - b) / delta) % 6;
  } else if (max === g) {
    hue = (b - r) / delta + 2;
  } else {
    hue = (r - g) / delta + 4;
  }

  hue = Math.round(hue * 60);
  if (hue < 0) hue += 360;

  const saturation = max === 0 ? 0 : delta / max;

  if (saturation < 0.2) return 'gris';

  if (hue < 30) return 'rojo';
  if (hue < 90) return 'amarillo';
  if (hue < 150) return 'verde';
  if (hue < 210) return 'cian';
  if (hue < 270) return 'azul';
  if (hue < 330) return 'magenta';
  return 'rojo';
}

export function analyzeColor(
  pixels: Uint8Array,
  width: number,
  height: number
): ColorAnalysis {
  const totalPixels = width * height;
  const len = totalPixels * 4;

  let rSum = 0, gSum = 0, bSum = 0;
  const bucketSize = 32;
  const maxBuckets = 256 / bucketSize;
  const buckets = new Float32Array(maxBuckets * maxBuckets * maxBuckets);

  for (let i = 0; i < len; i += 4) {
    const r = pixels[i];
    const g = pixels[i + 1];
    const b = pixels[i + 2];

    rSum += r;
    gSum += g;
    bSum += b;

    const ri = (r / bucketSize) | 0;
    const gi = (g / bucketSize) | 0;
    const bi = (b / bucketSize) | 0;
    const idx = (ri * maxBuckets + gi) * maxBuckets + bi;
    buckets[idx] += 1;
  }

  let maxCount = 0;
  let maxIdx = 0;
  const bucketLen = maxBuckets * maxBuckets * maxBuckets;
  for (let i = 0; i < bucketLen; i++) {
    if (buckets[i] > maxCount) {
      maxCount = buckets[i];
      maxIdx = i;
    }
  }

  const domBi = maxIdx % maxBuckets;
  const domGi = ((maxIdx / maxBuckets) | 0) % maxBuckets;
  const domRi = ((maxIdx / (maxBuckets * maxBuckets)) | 0) % maxBuckets;

  const domR = domRi * bucketSize + bucketSize / 2;
  const domG = domGi * bucketSize + bucketSize / 2;
  const domB = domBi * bucketSize + bucketSize / 2;

  const avgR = rSum / totalPixels;
  const avgG = gSum / totalPixels;
  const avgB = bSum / totalPixels;

  const dominantColor = rgbToColorName(avgR, avgG, avgB);

  let variance = 0;
  for (let i = 0; i < len; i += 4) {
    const dr = pixels[i] - avgR;
    const dg = pixels[i + 1] - avgG;
    const db = pixels[i + 2] - avgB;
    variance += dr * dr + dg * dg + db * db;
  }
  variance /= totalPixels * 3;

  const stdDev = Math.sqrt(variance);
  const consistency = Math.max(0, Math.min(1, 1 - stdDev / 255));
  const rounded = Math.round(consistency * 100) / 100;

  let status: 'ok' | 'warning' | 'error' = 'ok';
  if (rounded < 0.5) status = 'error';
  else if (rounded < 0.75) status = 'warning';

  return { dominantColor, colorConsistency: rounded, status };
}

export function analyzeDefects(
  pixels: Uint8Array,
  width: number,
  height: number
): DefectAnalysis {
  const totalPixels = width * height;
  const gray = new Uint8Array(totalPixels);

  for (let i = 0; i < totalPixels; i++) {
    const off = i * 4;
    gray[i] = (pixels[off] * 77 + pixels[off + 1] * 150 + pixels[off + 2] * 29) >> 8;
  }

  let mean = 0;
  for (let i = 0; i < totalPixels; i++) mean += gray[i];
  mean /= totalPixels;

  if (mean < 40) {
    return {
      hasDefects: true,
      defectCount: 1,
      defectTypes: ['imagen demasiado oscura para analizar'],
      status: 'warning',
    };
  }

  let stdDev = 0;
  for (let i = 0; i < totalPixels; i++) {
    const d = gray[i] - mean;
    stdDev += d * d;
  }
  stdDev = Math.sqrt(stdDev / totalPixels);

  const edges = new Uint8Array(totalPixels);
  let edgeCount = 0;
  const threshold = 40;
  const h = height;
  const w = width;

  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      const gx =
        gray[idx - w - 1] * -1 + gray[idx - 1] * -2 + gray[idx + w - 1] * -1 +
        gray[idx - w + 1] *  1 + gray[idx + 1] *  2 + gray[idx + w + 1] *  1;
      const gy =
        gray[idx - w - 1] * -1 + gray[idx - w] * -2 + gray[idx - w + 1] * -1 +
        gray[idx + w - 1] *  1 + gray[idx + w] *  2 + gray[idx + w + 1] *  1;
      const mag = Math.min(255, Math.round(Math.sqrt(gx * gx + gy * gy)));
      edges[idx] = mag;
      if (mag > threshold) edgeCount++;
    }
  }

  const edgeDensity = edgeCount / totalPixels;
  const defectTypes: string[] = [];

  if (edgeDensity > 0.45) defectTypes.push('alta densidad de bordes - posible deterioro superficial');
  else if (edgeDensity > 0.38) defectTypes.push('densidad de bordes elevada');

  if (stdDev > 70) defectTypes.push('contraste irregular');

  const hasDefects = defectTypes.length > 0;
  let status: 'ok' | 'warning' | 'error' = 'ok';
  if (hasDefects) {
    status = edgeDensity > 0.5 || stdDev > 80 ? 'error' : 'warning';
  }

  return {
    hasDefects,
    defectCount: defectTypes.length,
    defectTypes,
    status,
  };
}

export interface SubjectAnalysis {
  isMedication: boolean;
  confidence: number;
  label: string;
  hasTextRegions: boolean;
  textRegionCount: number;
  status: 'ok' | 'warning' | 'error';
}

export interface SubjectLabels {
  detected: string;
  notDetected: string;
  possible: string;
}

export const DEFAULT_SUBJECT_LABELS: SubjectLabels = {
  detected: 'Empaque farmacéutico detectado',
  notDetected: 'No se reconoce como empaque farmacéutico',
  possible: 'Posible empaque farmacéutico',
};

export const MARKET_SUBJECT_LABELS: SubjectLabels = {
  detected: 'Empaque de producto detectado',
  notDetected: 'No se reconoce como empaque de producto',
  possible: 'Posible empaque de producto',
};

export const GENERAL_SUBJECT_LABELS: SubjectLabels = {
  detected: 'Empaque detectado',
  notDetected: 'No se reconoce como empaque válido',
  possible: 'Posible empaque detectado',
};

export function getSubjectLabels(industryId: string): SubjectLabels {
  switch (industryId) {
    case 'markets': return MARKET_SUBJECT_LABELS;
    case 'general': return GENERAL_SUBJECT_LABELS;
    default: return DEFAULT_SUBJECT_LABELS;
  }
}

export function analyzeSubjectType(
  pixels: Uint8Array,
  width: number,
  height: number,
  labels: SubjectLabels = DEFAULT_SUBJECT_LABELS,
  threshold = 25
): SubjectAnalysis {
  const totalPixels = width * height;
  const len = totalPixels * 4;

  const gray = new Uint8Array(totalPixels);
  for (let i = 0; i < totalPixels; i++) {
    const off = i * 4;
    gray[i] = (pixels[off] * 77 + pixels[off + 1] * 150 + pixels[off + 2] * 29) >> 8;
  }

  let mean = 0;
  for (let i = 0; i < totalPixels; i++) mean += gray[i];
  mean /= totalPixels;

  let variance = 0;
  for (let i = 0; i < totalPixels; i++) {
    const d = gray[i] - mean;
    variance += d * d;
  }
  variance /= totalPixels;
  const stdDev = Math.sqrt(variance);

  const h = height;
  const w = width;
  const edgeMap = new Uint8Array(totalPixels);
  let totalEdgeStrength = 0;
  const edgeThreshold = 30;

  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      const gx =
        gray[idx - w - 1] * -1 + gray[idx - 1] * -2 + gray[idx + w - 1] * -1 +
        gray[idx - w + 1] *  1 + gray[idx + 1] *  2 + gray[idx + w + 1] *  1;
      const gy =
        gray[idx - w - 1] * -1 + gray[idx - w] * -2 + gray[idx - w + 1] * -1 +
        gray[idx + w - 1] *  1 + gray[idx + w] *  2 + gray[idx + w + 1] *  1;
      const mag = Math.min(255, Math.round(Math.sqrt(gx * gx + gy * gy)));
      edgeMap[idx] = mag;
      if (mag > edgeThreshold) totalEdgeStrength++;
    }
  }

  const edgeDensity = totalEdgeStrength / totalPixels;

  let textRegionCount = 0;
  let inTextRow = false;
  let rowTextCount = 0;
  const minTextRows = 3;

  for (let y = 2; y < h - 2; y++) {
    let edgeCountInRow = 0;
    for (let x = 2; x < w - 2; x++) {
      if (edgeMap[y * w + x] > edgeThreshold) edgeCountInRow++;
    }
    const rowEdgeDensity = edgeCountInRow / w;
    if (rowEdgeDensity > 0.08 && rowEdgeDensity < 0.5) {
      rowTextCount++;
      if (!inTextRow) inTextRow = true;
    } else {
      if (inTextRow && rowTextCount >= minTextRows) textRegionCount++;
      inTextRow = false;
      rowTextCount = 0;
    }
  }
  if (inTextRow && rowTextCount >= minTextRows) textRegionCount++;

  const bucketSize = 64;
  const numBuckets = 256 / bucketSize;
  const colorBuckets = new Set<number>();
  const step = 4;
  for (let i = 0; i < len; i += 4 * step) {
    const ri = (pixels[i] / bucketSize) | 0;
    const gi = (pixels[i + 1] / bucketSize) | 0;
    const bi = (pixels[i + 2] / bucketSize) | 0;
    colorBuckets.add((ri * numBuckets + gi) * numBuckets + bi);
  }
  const colorVariety = colorBuckets.size;

  let score = 0;

  if (edgeDensity > 0.02 && edgeDensity < 0.4) score += 25;
  else if (edgeDensity >= 0.4 && edgeDensity < 0.55) score += 10;
  else if (edgeDensity >= 0.55) score -= 10;
  else score -= 5;

  if (stdDev > 25) score += 25;
  else if (stdDev > 15) score += 10;
  else score -= 5;

  if (textRegionCount >= 2) score += 30;
  else if (textRegionCount === 1) score += 20;
  else score += 5;

  if (colorVariety >= 2 && colorVariety <= 30) score += 20;
  else score -= 5;

  const isMedication = score >= threshold;
  const confidence = Math.max(0, Math.min(100, score));

  let label: string;
  let status: 'ok' | 'warning' | 'error';
  if (isMedication) {
    label = labels.detected;
    const okThreshold = threshold + 15;
    status = score >= okThreshold ? 'ok' : 'warning';
  } else {
    label = labels.notDetected;
    status = 'error';
  }

  return {
    isMedication,
    confidence,
    label,
    hasTextRegions: textRegionCount > 0,
    textRegionCount,
    status,
  };
}

export function analyzeSeal(
  pixels: Uint8Array,
  width: number,
  height: number
): SealAnalysis {
  const totalPixels = width * height;
  const gray = new Uint8Array(totalPixels);

  for (let i = 0; i < totalPixels; i++) {
    const off = i * 4;
    gray[i] = (pixels[off] * 77 + pixels[off + 1] * 150 + pixels[off + 2] * 29) >> 8;
  }

  const marginXRatio = 0.25;
  const marginYRatio = 0.25;
  const mx = Math.floor(width * marginXRatio);
  const my = Math.floor(height * marginYRatio);

  let edgeSum = 0;
  let sampleCount = 0;
  const h = height;
  const w = width;

  const sampleEdge = (x: number, y: number, dx: number, dy: number) => {
    const idx = y * w + x;
    const nx = x + dx;
    const ny = y + dy;
    if (nx >= 0 && nx < w && ny >= 0 && ny < h) {
      edgeSum += Math.abs(gray[idx] - gray[ny * w + nx]);
      sampleCount++;
    }
  };

  const step = 2;

  for (let x = mx; x < w - mx; x += step) {
    sampleEdge(x, my, 0, -1);
    sampleEdge(x, h - my - 1, 0, 1);
  }

  for (let y = my; y < h - my; y += step) {
    sampleEdge(mx, y, -1, 0);
    sampleEdge(w - mx - 1, y, 1, 0);
  }

  if (sampleCount === 0) {
    return { sealIntact: false, confidence: 0, status: 'error' };
  }

  const avgEdgeStrength = edgeSum / sampleCount;
  const uniformity = Math.max(0, Math.min(1, 1 - avgEdgeStrength / 120));

  let sealIntact = uniformity > 0.45;
  let status: 'ok' | 'warning' | 'error' = 'ok';

  if (!sealIntact && uniformity < 0.25) status = 'error';
  else if (!sealIntact) status = 'warning';

  return {
    sealIntact,
    confidence: Math.round(uniformity * 100) / 100,
    status,
  };
}
