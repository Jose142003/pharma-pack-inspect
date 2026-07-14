import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { decode as jpegDecode } from 'jpeg-js';
import {
  analyzeColor,
  analyzeDefects,
  analyzeSeal,
  analyzeSubjectType,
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
  overallStatus: 'ok' | 'warning' | 'error';
}

function base64ToBytes(base64: string): Uint8Array {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const cleaned = base64.replace(/=+$/, '');
  const length = cleaned.length;
  const bytes: number[] = [];

  for (let i = 0; i < length; i += 4) {
    const a = chars.indexOf(cleaned[i]);
    const b = chars.indexOf(cleaned[i + 1]);
    const c = chars.indexOf(cleaned[i + 2]);
    const d = chars.indexOf(cleaned[i + 3]);
    if (a === -1 || b === -1) break;
    bytes.push((a << 2) | (b >> 4));
    if (c !== -1) {
      bytes.push(((b & 15) << 4) | (c >> 2));
    }
    if (d !== -1) {
      bytes.push(((c & 3) << 6) | d);
    }
  }

  return new Uint8Array(bytes);
}

async function performAnalysis(base64Jpeg: string, industryId?: string) {
  const bytes = base64ToBytes(base64Jpeg);

  let decoded: { data: Uint8Array; width: number; height: number };
  try {
    decoded = jpegDecode(bytes, {
      useTArray: true,
      formatAsRGBA: true,
      tolerantDecoding: true,
    });
  } catch {
    return { needsFallback: true as const };
  }

  if (!decoded.data || decoded.width < 2 || decoded.height < 2) {
    return { needsFallback: true as const };
  }

  return {
    needsFallback: false as const,
    decoded: decoded.data,
    decodedWidth: decoded.width,
    decodedHeight: decoded.height,
    color: analyzeColor(decoded.data, decoded.width, decoded.height),
    defects: analyzeDefects(decoded.data, decoded.width, decoded.height, industryId),
    seal: analyzeSeal(decoded.data, decoded.width, decoded.height, industryId),
  };
}

// __DEV__ is a global replaced by Metro bundler in production builds

export async function analyzeImage(
  imageUri: string,
  width: number,
  height: number,
  base64Data?: string,
  subjectLabels: SubjectLabels = DEFAULT_SUBJECT_LABELS,
  industryId?: string
): Promise<InspectionResult> {
  const threshold = industryId === 'pharmacy' ? 35 : industryId === 'markets' ? 20 : 15;
  const dimensionsResult = analyzeDimensions(width, height);

  let defectsResult: InspectionResult['defects'];
  let colorResult: InspectionResult['color'];
  let sealResult: InspectionResult['seal'];

  let subjectResult: SubjectAnalysis;

  if (base64Data) {
    try {
      const resized = await manipulateAsync(
        imageUri,
        [{ resize: { width: 480 } }],
        { base64: true, format: SaveFormat.JPEG, compress: 0.9 }
      );

      if (resized.base64) {
        const analysis = await performAnalysis(resized.base64, industryId);
        if (analysis.needsFallback) {
          if (__DEV__) console.warn('Image analysis fell back to defaults (decoder failed)');
          colorResult = fallbackColor();
          defectsResult = fallbackDefects();
          sealResult = fallbackSeal();
          subjectResult = fallbackSubject();
        } else {
          colorResult = analysis.color;
          defectsResult = analysis.defects;
          sealResult = analysis.seal;
          subjectResult = analyzeSubjectType(analysis.decoded, analysis.decodedWidth, analysis.decodedHeight, subjectLabels, threshold);
        }
      } else {
        if (__DEV__) console.warn('Image analysis fell back: no base64 after resize');
        colorResult = fallbackColor();
        defectsResult = fallbackDefects();
        sealResult = fallbackSeal();
        subjectResult = fallbackSubject();
      }
    } catch (e) {
      if (__DEV__) console.warn('Image analysis fell back due to error:', e);
      colorResult = fallbackColor();
      defectsResult = fallbackDefects();
      sealResult = fallbackSeal();
      subjectResult = fallbackSubject();
    }
  } else {
    if (__DEV__) console.warn('Image analysis fell back: no base64 data provided');
    colorResult = fallbackColor();
    defectsResult = fallbackDefects();
    sealResult = fallbackSeal();
    subjectResult = fallbackSubject();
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
      status: 'ok',
    },
    subjectType: subjectResult,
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

function fallbackColor(): InspectionResult['color'] {
  return {
    dominantColor: 'no analizado',
    dominantColorHex: '#000000',
    detectedColors: [],
    colorConsistency: 0,
    isMulticolor: false,
    status: 'error',
  };
}

function fallbackDefects(): InspectionResult['defects'] {
  return {
    hasDefects: false,
    defectCount: 0,
    defectTypes: ['análisis no disponible'],
    status: 'error',
  };
}

function fallbackSeal(): InspectionResult['seal'] {
  return {
    sealIntact: false,
    confidence: 0,
    status: 'error',
  };
}

function fallbackSubject(): SubjectAnalysis {
  return {
    isMedication: false,
    confidence: 0,
    label: 'No se pudo analizar la imagen',
    hasTextRegions: false,
    textRegionCount: 0,
    status: 'error',
  };
}
