import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { decode as jpegDecode } from 'jpeg-js';
import {
  analyzeColor,
  analyzeDefects,
  analyzeSeal,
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
    colorConsistency: number;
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

async function performAnalysis(base64Jpeg: string) {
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
    color: analyzeColor(decoded.data, decoded.width, decoded.height),
    defects: analyzeDefects(decoded.data, decoded.width, decoded.height),
    seal: analyzeSeal(decoded.data, decoded.width, decoded.height),
  };
}

export async function analyzeImage(
  imageUri: string,
  width: number,
  height: number,
  base64Data?: string
): Promise<InspectionResult> {
  const dimensionsResult = analyzeDimensions(width, height);

  let defectsResult: InspectionResult['defects'];
  let colorResult: InspectionResult['color'];
  let sealResult: InspectionResult['seal'];

  if (base64Data) {
    try {
      const resized = await manipulateAsync(
        imageUri,
        [{ resize: { width: 256 } }],
        { base64: true, format: SaveFormat.JPEG, compress: 0.85 }
      );

      if (resized.base64) {
        const analysis = await performAnalysis(resized.base64);
        if (analysis.needsFallback) {
          console.warn('Image analysis fell back to defaults (decoder failed)');
          colorResult = fallbackColor();
          defectsResult = fallbackDefects();
          sealResult = fallbackSeal();
        } else {
          colorResult = analysis.color;
          defectsResult = analysis.defects;
          sealResult = analysis.seal;
        }
      } else {
        console.warn('Image analysis fell back: no base64 after resize');
        colorResult = fallbackColor();
        defectsResult = fallbackDefects();
        sealResult = fallbackSeal();
      }
    } catch (e) {
      console.warn('Image analysis fell back due to error:', e);
      colorResult = fallbackColor();
      defectsResult = fallbackDefects();
      sealResult = fallbackSeal();
    }
  } else {
    console.warn('Image analysis fell back: no base64 data provided');
    colorResult = fallbackColor();
    defectsResult = fallbackDefects();
    sealResult = fallbackSeal();
  }

  const statuses = [
    dimensionsResult.status,
    defectsResult.status,
    colorResult.status,
    sealResult.status,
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
    overallStatus,
  };
}

function analyzeDimensions(
  width: number,
  height: number
): InspectionResult['dimensions'] {
  const estimatedWidthCm = +(width / 38).toFixed(1);
  const estimatedHeightCm = +(height / 38).toFixed(1);

  const isReasonable =
    estimatedWidthCm >= 2 &&
    estimatedWidthCm <= 30 &&
    estimatedHeightCm >= 2 &&
    estimatedHeightCm <= 40;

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
    colorConsistency: 0,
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
