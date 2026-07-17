import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { decode as jpegDecode } from 'jpeg-js';
import {
  analyzeColor,
  analyzeDefects,
  analyzeSeal,
  analyzeSubjectType,
  findProductBounds,
  cropPixels,
  ProductBounds,
  SubjectAnalysis,
  SubjectLabels,
  DEFAULT_SUBJECT_LABELS,
  DetectedColor,
} from './analysisEngine';

export interface InspectionResult {
  dimensions: {
    estimatedWidth: number;
    estimatedHeight: number;
    unit: string;
    status: 'ok' | 'warning' | 'error';
  };
  defects: {
    hasDefects: boolean;
    defectCount: number;
    defectTypes: string[];
    status: 'ok' | 'warning' | 'error';
  };
  color: {
    dominantColor: string;
    dominantColorHex: string;
    detectedColors: DetectedColor[];
    colorConsistency: number;
    isMulticolor: boolean;
    status: 'ok' | 'warning' | 'error';
  };
  seal: {
    sealIntact: boolean;
    confidence: number;
    status: 'ok' | 'warning' | 'error';
  };
  barcode: {
    detected: boolean;
    data: string | null;
    type: string | null;
    status: 'ok' | 'warning' | 'error';
  };
  subjectType: SubjectAnalysis;
  productBounds?: ProductBounds;
  overallStatus: 'ok' | 'warning' | 'error';
}

function base64ToBytes(base64: string): Uint8Array {
  try {
    const cleaned = base64.replace(/\s/g, '');
    const binaryStr = atob(cleaned);
    const len = binaryStr.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binaryStr.charCodeAt(i);
    }
    return bytes;
  } catch {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
    const cleaned = base64.replace(/[^A-Za-z0-9+/]/g, '').replace(/=+$/, '');
    const length = cleaned.length;
    const bytes: number[] = [];
    for (let i = 0; i < length; i += 4) {
      const a = chars.indexOf(cleaned[i]);
      const b = chars.indexOf(cleaned[i + 1] ?? '');
      const c = chars.indexOf(cleaned[i + 2] ?? '');
      const d = chars.indexOf(cleaned[i + 3] ?? '');
      if (a === -1 || b === -1) break;
      bytes.push((a << 2) | (b >> 4));
      if (c !== -1) bytes.push(((b & 15) << 4) | (c >> 2));
      if (d !== -1) bytes.push(((c & 3) << 6) | d);
    }
    return new Uint8Array(bytes);
  }
}

async function tryDecode(base64Jpeg: string): Promise<{ data: Uint8Array; width: number; height: number } | null> {
  try {
    const bytes = base64ToBytes(base64Jpeg);
    if (bytes.length < 100) return null;
    const decoded = jpegDecode(bytes, {
      useTArray: true,
      formatAsRGBA: true,
      tolerantDecoding: true,
    });
    if (!decoded.data || decoded.width < 2 || decoded.height < 2) return null;
    return decoded;
  } catch {
    return null;
  }
}

async function performAnalysis(base64Jpeg: string, industryId?: string) {
  let decoded = await tryDecode(base64Jpeg);

  if (!decoded) {
    return { needsFallback: true as const, decodeFailed: true as const };
  }

  const bounds = findProductBounds(decoded.data, decoded.width, decoded.height);
  const { cropped, width: cw, height: ch } = cropPixels(decoded.data, decoded.width, decoded.height, bounds);

  return {
    needsFallback: false as const,
    decodeFailed: false as const,
    decoded: decoded.data,
    decodedWidth: decoded.width,
    decodedHeight: decoded.height,
    cropped,
    croppedWidth: cw,
    croppedHeight: ch,
    bounds,
    color: analyzeColor(cropped, cw, ch),
    defects: analyzeDefects(cropped, cw, ch, industryId),
    seal: analyzeSeal(cropped, cw, ch, industryId),
  };
}

// __DEV__ is a global replaced by Metro bundler in production builds

async function tryAnalyzeWithQuality(
  imageUri: string,
  quality: number,
  resizeWidth: number,
  industryId?: string,
  subjectLabels?: SubjectLabels,
): Promise<{
  color: InspectionResult['color'];
  defects: InspectionResult['defects'];
  seal: InspectionResult['seal'];
  subject: SubjectAnalysis;
  bounds?: ProductBounds;
} | null> {
  try {
    const resized = await manipulateAsync(
      imageUri,
      [{ resize: { width: resizeWidth } }],
      { base64: true, format: SaveFormat.JPEG, compress: quality }
    );
    if (!resized.base64) return null;
    const analysis = await performAnalysis(resized.base64, industryId);
    if (analysis.needsFallback) return null;
    return {
      color: analysis.color,
      defects: analysis.defects,
      seal: analysis.seal,
      subject: analyzeSubjectType(analysis.cropped, analysis.croppedWidth, analysis.croppedHeight, subjectLabels),
      bounds: analysis.bounds,
    };
  } catch {
    return null;
  }
}

export async function analyzeImage(
  imageUri: string,
  width: number,
  height: number,
  base64Data?: string,
  subjectLabels: SubjectLabels = DEFAULT_SUBJECT_LABELS,
  industryId?: string
): Promise<InspectionResult> {
  const dimensionsResult = analyzeDimensions(width, height);

  let colorResult: InspectionResult['color'] = fallbackColorPartial();
  let defectsResult: InspectionResult['defects'] = fallbackDefectsPartial();
  let sealResult: InspectionResult['seal'] = fallbackSealPartial();
  let subjectResult: SubjectAnalysis = fallbackSubjectPartial();
  let productBounds: ProductBounds | undefined;

  let analysisOk = false;

  const qualities: [number, number][] = [[0.9, 480], [0.7, 400], [0.5, 320], [0.4, 280]];

  for (const [q, w] of qualities) {
    const result = await tryAnalyzeWithQuality(imageUri, q, w, industryId, subjectLabels);
    if (result) {
      colorResult = result.color;
      defectsResult = result.defects;
      sealResult = result.seal;
      subjectResult = result.subject;
      productBounds = result.bounds;
      analysisOk = true;
      break;
    }
  }

  if (!analysisOk) {
    if (__DEV__) console.warn('Image analysis: all decode attempts failed, using partial results');
    colorResult = fallbackColorPartial();
    defectsResult = fallbackDefectsPartial();
    sealResult = fallbackSealPartial();
    subjectResult = fallbackSubjectPartial();
  }

  const statuses = [
    dimensionsResult.status,
    defectsResult.status,
    colorResult.status,
    sealResult.status,
    subjectResult.status,
  ];

  const overallStatus = statuses.includes('error')
    ? 'error'
    : statuses.includes('warning')
      ? 'warning'
      : 'ok';

  return {
    dimensions: dimensionsResult,
    defects: defectsResult,
    color: colorResult,
    seal: sealResult,
    barcode: {
      detected: false,
      data: null,
      type: null,
      status: 'warning',
    },
    subjectType: subjectResult,
    productBounds,
    overallStatus,
  };
}

function analyzeDimensions(
  width: number,
  height: number
): InspectionResult['dimensions'] {
  let pxPerCm: number;
  if (width > 3000 || height > 3000) {
    pxPerCm = 52;
  } else if (width > 2000 || height > 2000) {
    pxPerCm = 46;
  } else if (width > 1200 || height > 1200) {
    pxPerCm = 42;
  } else if (width > 600 || height > 600) {
    pxPerCm = 38;
  } else {
    pxPerCm = 34;
  }

  const estimatedWidthCm = +(width / pxPerCm).toFixed(1);
  const estimatedHeightCm = +(height / pxPerCm).toFixed(1);

  const isReasonable =
    estimatedWidthCm >= 1 &&
    estimatedWidthCm <= 50 &&
    estimatedHeightCm >= 1 &&
    estimatedHeightCm <= 60;

  return {
    estimatedWidth: estimatedWidthCm,
    estimatedHeight: estimatedHeightCm,
    unit: 'cm (aprox)',
    status: isReasonable ? 'ok' : 'warning',
  };
}

function fallbackColorPartial(): InspectionResult['color'] {
  return {
    dominantColor: 'no disponible',
    dominantColorHex: '#888888',
    detectedColors: [],
    colorConsistency: 0,
    isMulticolor: false,
    status: 'warning',
  };
}

function fallbackDefectsPartial(): InspectionResult['defects'] {
  return {
    hasDefects: false,
    defectCount: 0,
    defectTypes: ['análisis de imagen no disponible'],
    status: 'warning',
  };
}

function fallbackSealPartial(): InspectionResult['seal'] {
  return {
    sealIntact: false,
    confidence: 0,
    status: 'warning',
  };
}

function fallbackSubjectPartial(): SubjectAnalysis {
  return {
    isMedication: false,
    confidence: 0,
    label: 'Imagen capturada — análisis visual no disponible',
    hasTextRegions: false,
    textRegionCount: 0,
    status: 'warning',
  };
}
