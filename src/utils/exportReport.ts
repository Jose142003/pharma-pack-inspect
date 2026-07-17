import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Paths, File } from 'expo-file-system';
import type { Industry } from '../constants/industries';

interface InspectionData {
  id: number;
  product_name: string | null;
  batch_number: string | null;
  overall_status: string;
  estimated_width_cm: number;
  estimated_height_cm: number;
  dimensions_status: string;
  has_defects: number;
  defect_count: number;
  defect_types: string | null;
  defects_status: string;
  dominant_color: string;
  dominant_color_hex: string | null;
  detected_colors: string | null;
  color_consistency: number;
  is_multicolor: number;
  color_status: string;
  seal_intact: number;
  seal_confidence: number;
  seal_status: string;
  barcode_detected: number;
  barcode_data: string | null;
  barcode_type: string | null;
  barcode_status: string;
  active_ingredient: string | null;
  dosage_strength: string | null;
  dosage_form: string | null;
  manufacturer: string | null;
  expiration_date: string | null;
  gtin: string | null;
  registration_number: string | null;
  storage_conditions: string | null;
  notes: string | null;
  created_at: number;
}

function statusColor(status: string): string {
  if (status === 'ok' || status === 'good') return '#16a34a';
  if (status === 'warning') return '#d97706';
  return '#dc2626';
}

function statusLabel(status: string): string {
  if (status === 'ok' || status === 'good') return 'Buen estado';
  if (status === 'warning') return 'Advertencia';
  return 'Mal estado';
}

export async function exportToTxt(
  inspection: InspectionData,
  industry: Industry
): Promise<string> {
  const date = new Date(inspection.created_at).toLocaleString('es-ES');
  let defectTypesRaw: unknown = [];
  try { defectTypesRaw = inspection.defect_types ? JSON.parse(inspection.defect_types) : []; } catch { defectTypesRaw = []; }
  const defectTypes = Array.isArray(defectTypesRaw) ? defectTypesRaw.join(', ') : 'N/A';

  const lines = [
    `=== ${industry.brandName} - Reporte ===`,
    `Fecha: ${date}`,
    `Producto: ${inspection.product_name || 'No especificado'}`,
    `Lote: ${inspection.batch_number || 'No especificado'}`,
    `Estado general: ${statusLabel(inspection.overall_status)}`,
    '',
    `--- Detalles del ${industry.productLabel} ---`,
    inspection.active_ingredient ? `Ingrediente activo: ${inspection.active_ingredient}` : '',
    inspection.dosage_strength ? `Dosis: ${inspection.dosage_strength}` : '',
    inspection.dosage_form ? `Forma: ${inspection.dosage_form}` : '',
    inspection.manufacturer ? `Fabricante: ${inspection.manufacturer}` : '',
    inspection.expiration_date ? `Vencimiento: ${inspection.expiration_date}` : '',
    inspection.gtin ? `GTIN: ${inspection.gtin}` : '',
    inspection.registration_number ? `Registro sanitario: ${inspection.registration_number}` : '',
    inspection.storage_conditions ? `Almacenamiento: ${inspection.storage_conditions}` : '',
    '',
    '--- Dimensiones ---',
    `Ancho: ${inspection.estimated_width_cm} cm`,
    `Alto: ${inspection.estimated_height_cm} cm`,
    `Estado: ${statusLabel(inspection.dimensions_status)}`,
    '',
    '--- Defectos ---',
    `Detectados: ${inspection.has_defects ? 'Sí' : 'No'}`,
    `Cantidad: ${inspection.defect_count}`,
    `Tipos: ${defectTypes || 'N/A'}`,
    `Estado: ${statusLabel(inspection.defects_status)}`,
    '',
    '--- Color ---',
    `Dominante: ${inspection.dominant_color} (${inspection.dominant_color_hex || ''})`,
    inspection.is_multicolor ? `Empaque multicolor: Sí` : '',
    inspection.detected_colors ? `Colores detectados: ${inspection.detected_colors}` : '',
    `Consistencia: ${(inspection.color_consistency * 100).toFixed(0)}%`,
    `Estado: ${statusLabel(inspection.color_status)}`,
    '',
    '--- Sello ---',
    `Intacto: ${inspection.seal_intact ? 'Sí' : 'No'}`,
    `Confianza: ${(inspection.seal_confidence * 100).toFixed(0)}%`,
    `Estado: ${statusLabel(inspection.seal_status)}`,
    '',
    '--- Código de Barras ---',
    `Detectado: ${inspection.barcode_detected ? 'Sí' : 'No'}`,
    inspection.barcode_data ? `Dato: ${inspection.barcode_data}` : '',
    inspection.barcode_type ? `Tipo: ${inspection.barcode_type}` : '',
    `Estado: ${statusLabel(inspection.barcode_status)}`,
    '',
    inspection.notes ? '--- Notas ---' : '',
    inspection.notes || '',
  ];

  const report = lines.join('\n');
  const file = new File(Paths.cache, `reporte-${inspection.id}.txt`);
  await file.write(report);
  return file.uri;
}

export async function exportToPdf(
  inspection: InspectionData,
  industry: Industry
): Promise<string> {
  const date = new Date(inspection.created_at).toLocaleString('es-ES');
  let defectTypesRaw: unknown = [];
  try { defectTypesRaw = inspection.defect_types ? JSON.parse(inspection.defect_types) : []; } catch { defectTypesRaw = []; }
  const defectTypes = Array.isArray(defectTypesRaw) ? defectTypesRaw.join(', ') : 'N/A';

  const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: Helvetica, Arial, sans-serif; padding: 24px; color: #1f2937; }
    h1 { color: #2563eb; font-size: 22px; margin-bottom: 4px; }
    .date { color: #6b7280; font-size: 13px; margin-bottom: 20px; }
    h2 { color: #374151; font-size: 16px; margin-top: 20px; margin-bottom: 8px; border-bottom: 1px solid #e5e7eb; padding-bottom: 4px; }
    .badge { display: inline-block; padding: 2px 10px; border-radius: 12px; font-size: 12px; font-weight: bold; color: #fff; }
    .row { display: flex; margin-bottom: 4px; font-size: 13px; }
    .label { width: 140px; color: #6b7280; flex-shrink: 0; }
    .value { color: #1f2937; font-weight: 500; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; }
    td { padding: 4px 8px; font-size: 13px; }
    .notes { background: #f3f4f6; padding: 12px; border-radius: 8px; margin-top: 8px; font-size: 13px; }
  </style>
</head>
<body>
  <h1>${industry.brandName}</h1>
  <div class="date">${date}</div>
  <div class="row"><span class="label">Producto:</span><span class="value">${inspection.product_name || 'No especificado'}</span></div>
  <div class="row"><span class="label">Lote:</span><span class="value">${inspection.batch_number || 'No especificado'}</span></div>
  <div class="row">
    <span class="label">Estado general:</span>
    <span class="badge" style="background:${statusColor(inspection.overall_status)}">${statusLabel(inspection.overall_status)}</span>
  </div>

  <h2>Detalles del ${industry.productLabel}</h2>
  ${inspection.active_ingredient ? `<div class="row"><span class="label">Ingrediente activo:</span><span class="value">${inspection.active_ingredient}</span></div>` : ''}
  ${inspection.dosage_strength ? `<div class="row"><span class="label">Dosis:</span><span class="value">${inspection.dosage_strength}</span></div>` : ''}
  ${inspection.dosage_form ? `<div class="row"><span class="label">Forma:</span><span class="value">${inspection.dosage_form}</span></div>` : ''}
  ${inspection.manufacturer ? `<div class="row"><span class="label">Fabricante:</span><span class="value">${inspection.manufacturer}</span></div>` : ''}
  ${inspection.expiration_date ? `<div class="row"><span class="label">Vencimiento:</span><span class="value">${inspection.expiration_date}</span></div>` : ''}
  ${inspection.gtin ? `<div class="row"><span class="label">GTIN:</span><span class="value">${inspection.gtin}</span></div>` : ''}
  ${inspection.registration_number ? `<div class="row"><span class="label">Registro sanitario:</span><span class="value">${inspection.registration_number}</span></div>` : ''}
  ${inspection.storage_conditions ? `<div class="row"><span class="label">Almacenamiento:</span><span class="value">${inspection.storage_conditions}</span></div>` : ''}

  <h2>Dimensiones</h2>
  <div class="row"><span class="label">Ancho:</span><span class="value">${inspection.estimated_width_cm} cm</span></div>
  <div class="row"><span class="label">Alto:</span><span class="value">${inspection.estimated_height_cm} cm</span></div>
  <div class="row"><span class="label">Estado:</span><span class="badge" style="background:${statusColor(inspection.dimensions_status)}">${statusLabel(inspection.dimensions_status)}</span></div>

  <h2>Defectos</h2>
  <div class="row"><span class="label">Detectados:</span><span class="value">${inspection.has_defects ? 'Sí' : 'No'}</span></div>
  <div class="row"><span class="label">Cantidad:</span><span class="value">${inspection.defect_count}</span></div>
  <div class="row"><span class="label">Tipos:</span><span class="value">${defectTypes || 'N/A'}</span></div>
  <div class="row"><span class="label">Estado:</span><span class="badge" style="background:${statusColor(inspection.defects_status)}">${statusLabel(inspection.defects_status)}</span></div>

  <h2>Color</h2>
  <div class="row"><span class="label">Dominante:</span><span class="value">${inspection.dominant_color} (${inspection.dominant_color_hex || ''})</span></div>
  ${inspection.is_multicolor ? `<div class="row"><span class="label">Multicolor:</span><span class="value">Sí</span></div>` : ''}
  ${inspection.detected_colors ? `<div class="row"><span class="label">Colores:</span><span class="value">${inspection.detected_colors}</span></div>` : ''}
  <div class="row"><span class="label">Consistencia:</span><span class="value">${(inspection.color_consistency * 100).toFixed(0)}%</span></div>
  <div class="row"><span class="label">Estado:</span><span class="badge" style="background:${statusColor(inspection.color_status)}">${statusLabel(inspection.color_status)}</span></div>

  <h2>Sello</h2>
  <div class="row"><span class="label">Intacto:</span><span class="value">${inspection.seal_intact ? 'Sí' : 'No'}</span></div>
  <div class="row"><span class="label">Confianza:</span><span class="value">${(inspection.seal_confidence * 100).toFixed(0)}%</span></div>
  <div class="row"><span class="label">Estado:</span><span class="badge" style="background:${statusColor(inspection.seal_status)}">${statusLabel(inspection.seal_status)}</span></div>

  <h2>Código de Barras</h2>
  <div class="row"><span class="label">Detectado:</span><span class="value">${inspection.barcode_detected ? 'Sí' : 'No'}</span></div>
  ${inspection.barcode_data ? `<div class="row"><span class="label">Dato:</span><span class="value">${inspection.barcode_data}</span></div>` : ''}
  ${inspection.barcode_type ? `<div class="row"><span class="label">Tipo:</span><span class="value">${inspection.barcode_type}</span></div>` : ''}
  <div class="row"><span class="label">Estado:</span><span class="badge" style="background:${statusColor(inspection.barcode_status)}">${statusLabel(inspection.barcode_status)}</span></div>

  ${inspection.notes ? `<h2>Notas</h2><div class="notes">${inspection.notes}</div>` : ''}
</body>
</html>`;

  const { uri } = await Print.printToFileAsync({ html, base64: false });
  return uri;
}

export async function shareReport(fileUri: string, mimeType: string): Promise<void> {
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(fileUri, {
      mimeType,
      dialogTitle: 'Compartir reporte',
    });
  }
}
