export interface ExtractedMedicationData {
  productName: string;
  activeIngredient: string;
  dosageStrength: string;
  manufacturer: string;
  batchNumber: string;
  expirationDate: string;
  registrationNumber: string;
  gtin: string;
  fullText: string;
}

export interface ExtractedProductData {
  productName: string;
  manufacturer: string;
  expirationDate: string;
  batchNumber: string;
  gtin: string;
  netWeight: string;
  netContent: string;
  fullText: string;
}

const BATCH_PATTERNS = [
  /(?:lote|lote[:\s]*n[°º]?|batch|lot|no\.?\s*lote|n[°º]?\s*lote)[:\s]*([A-Z0-9][\w\-\.\/]{2,20})/gi,
  /\blot[:\s]+([A-Z0-9][\w\-\.\/]{2,20})\b/gi,
];

const DATE_PATTERNS = [
  /(?:venc|vencimiento|exp|expiraci[oó]n|fecha\s*de\s*venc|caduca|caducidad|best\s*before|validade|fecha\s*de\s*caducidad|use\s*before|expires?)[:\s.]*(\d{1,2}[\/\.\-]\d{1,2}[\/\.\-]\d{2,4})/gi,
  /(?:venc|vencimiento|exp|expiraci[oó]n|caduca|caducidad|best\s*before|expires?)[:\s.]*(\d{1,2}[\s\-\/]*(?:de\s*)?(?:ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s\-\/]*\d{2,4})/gi,
  /(\d{1,2}[\/\.\-]\d{1,2}[\/\.\-]\d{2,4})/g,
  /(\d{4}[\/\.\-]\d{1,2}[\/\.\-]\d{1,2})/g,
];

const GTIN_PATTERNS = [
  /(?:gtin|ean|upc|c[oó]digo\s*(?:de\s*)?barras?|barcode|c[dó]digo)[:\s#]*(\d{8,14})/gi,
  /\b(\d{13})\b/g,
  /\b(\d{12})\b/g,
  /\b(\d{8})\b/g,
];

const MANUFACTURER_PATTERNS = [
  /(?:fabricante|manufacturer|laboratorio|laborat[oó]rio|manufactur|empresa|compañ[ií]a|industria|distribuidor|importado?\s*por|distributed?\s*by|produced?\s*by|elaborad[oa]\s*(?:por)?|ind\.?\s*(?:pharm|aliment|cosm))[:\s]+(.+?)(?:\n|$|\.)/gi,
];

const PRODUCT_NAME_PATTERNS = [
  /(?:producto|product|medicamento|medication|medicament|nome\s*(?:do\s*)?produto|descripci[oó]n|description)[:\s]+(.+?)(?:\n|$|\.)/gi,
];

const ACTIVE_INGREDIENT_PATTERNS = [
  /(?:ingrediente\s*activo|principio\s*activo|active\s*ingredient|componente|subst[aâ]ncia\s*ativa|成分)[:\s]+(.+?)(?:\n|$|\.)/gi,
];

const DOSAGE_PATTERNS = [
  /(?:dosis|dosage|dosagem|concentraci[oó]n|concentration|fortaleza|strength)[:\s]+(.+?)(?:\n|$|\.)/gi,
  /\b(\d+(?:\.\d+)?\s*(?:mg|ml|mL|g|mcg|µg|UI|mg\/ml|g\/ml|%))\b/gi,
];

const REGISTRATION_PATTERNS = [
  /(?:registro\s*(?:sanitario|invima|ispb)?|registration|reg\.?\s*(?:san|nac|farm)|no\.?\s*registro|permiso\s*(?:de\s*)?(?:sanitario|funcionamiento))[:\s#]*([A-Z0-9][\w\-\.]{3,30})/gi,
];

const NET_WEIGHT_PATTERNS = [
  /(?:peso\s*neto|net\s*weight|peso\s*l[ií]quido|contenido\s*neto|net\s*content|peso)[:\s]+(.+?)(?:\n|$|\.)/gi,
  /\b(\d+(?:\.\d+)?\s*(?:g|kg|oz|lb|ml|L|lt))\b/gi,
];

const STORAGE_PATTERNS = [
  /(?:almacenamiento|storage|condiciones?\s*(?:de\s*)?almacen|conservaci[oó]n|guardar\s*(?:en)?|manter\s*(?:em|em\s*local)?)[:\s]+(.+?)(?:\n|$|\.)/gi,
];

function cleanMatch(raw: string): string {
  return raw.replace(/[:\s]+$/, '').trim();
}

function extractPatterns(text: string, patterns: RegExp[]): string[] {
  const results: string[] = [];
  for (const pattern of patterns) {
    pattern.lastIndex = 0;
    let match;
    while ((match = pattern.exec(text)) !== null) {
      const value = cleanMatch(match[1] || match[0]);
      if (value && value.length >= 2 && !results.includes(value)) {
        results.push(value);
      }
    }
  }
  return results;
}

export function extractProductData(text: string): ExtractedProductData {
  const batchNumbers = extractPatterns(text, BATCH_PATTERNS);
  const dates = extractPatterns(text, DATE_PATTERNS);
  const gtins = extractPatterns(text, GTIN_PATTERNS);
  const manufacturers = extractPatterns(text, MANUFACTURER_PATTERNS);
  const productNames = extractPatterns(text, PRODUCT_NAME_PATTERNS);
  const dosages = extractPatterns(text, DOSAGE_PATTERNS);
  const registrations = extractPatterns(text, REGISTRATION_PATTERNS);
  const weights = extractPatterns(text, NET_WEIGHT_PATTERNS);
  const storages = extractPatterns(text, STORAGE_PATTERNS);
  const activeIngredients = extractPatterns(text, ACTIVE_INGREDIENT_PATTERNS);

  return {
    productName: productNames[0] || '',
    manufacturer: manufacturers[0] || '',
    expirationDate: dates[0] || '',
    batchNumber: batchNumbers[0] || '',
    gtin: gtins[0] || '',
    netWeight: weights[0] || '',
    netContent: '',
    fullText: text,
  };
}

export async function recognizeText(_imageUri: string): Promise<ExtractedMedicationData | null> {
  return null;
}

export function parseUserInput(input: string, industryId: string = 'pharmacy'): Partial<ExtractedMedicationData & ExtractedProductData> {
  const text = input.replace(/\r\n/g, '\n').replace(/\t/g, ' ');
  const productData = extractProductData(text);

  const batchNumbers = extractPatterns(text, BATCH_PATTERNS);
  const dates = extractPatterns(text, DATE_PATTERNS);
  const gtins = extractPatterns(text, GTIN_PATTERNS);
  const manufacturers = extractPatterns(text, MANUFACTURER_PATTERNS);
  const productNames = extractPatterns(text, PRODUCT_NAME_PATTERNS);
  const dosages = extractPatterns(text, DOSAGE_PATTERNS);
  const registrations = extractPatterns(text, REGISTRATION_PATTERNS);
  const activeIngredients = extractPatterns(text, ACTIVE_INGREDIENT_PATTERNS);
  const storages = extractPatterns(text, STORAGE_PATTERNS);

  const base: Partial<ExtractedMedicationData & ExtractedProductData> = {
    productName: productNames[0] || productData.productName,
    manufacturer: manufacturers[0] || productData.manufacturer,
    batchNumber: batchNumbers[0] || productData.batchNumber,
    expirationDate: dates[0] || productData.expirationDate,
    gtin: gtins[0] || productData.gtin,
    fullText: text,
  };

  if (industryId === 'pharmacy') {
    return {
      ...base,
      activeIngredient: activeIngredients[0] || '',
      dosageStrength: dosages[0] || '',
      registrationNumber: registrations[0] || '',
    };
  }

  return base;
}
