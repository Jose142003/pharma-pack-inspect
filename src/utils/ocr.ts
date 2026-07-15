import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { ProductBounds } from './analysisEngine';

export interface ExtractedMedicationData {
  productName: string;
  activeIngredient: string;
  dosageStrength: string;
  dosageForm: string;
  manufacturer: string;
  batchNumber: string;
  expirationDate: string;
  registrationNumber: string;
  gtin: string;
  volume: string;
  netWeight: string;
  storageConditions: string;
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
  volume: string;
  dosageForm: string;
  category: string;
  storageConditions: string;
  fullText: string;
}

const BATCH_PATTERNS = [
  /(?:lote|lote[:\s]*n[°º]?|batch|lot|no\.?\s*lote|n[°º]?\s*lote|l[óo]te)[:\s]*([A-Z0-9][\w\-\.\/]{2,20})/gi,
  /\blot[:\s]+([A-Z0-9][\w\-\.\/]{2,20})\b/gi,
];

const DATE_PATTERNS = [
  /(?:venc|vencimiento|exp|expiraci[oó]n|fecha\s*de\s*venc|caduca|caducidad|best\s*before|validade|fecha\s*de\s*caducidad|use\s*before|expires?|consumo\s*preferente|consumo\s*preferível)[:\s.]*(\d{1,2}[\/\.\-]\d{1,2}[\/\.\-]\d{2,4})/gi,
  /(?:venc|vencimiento|exp|expiraci[oó]n|caduca|caducidad|best\s*before|expires?)[:\s.]*(\d{1,2}[\s\-\/]*(?:de\s*)?(?:ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s\-\/]*\d{2,4})/gi,
  /(?:venc|exp|cad)[:\s.]*((?:0[1-9]|1[0-2])[\s\/\-]*(?:20[2-9]\d|\d{2}))/gi,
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
  /(?:fabricante|manufacturer|laboratorio|laborat[oó]rio|manufactur|empresa|compañ[ií]a|industria|distribuidor|importado?\s*por|distributed?\s*by|produced?\s*by|elaborad[oa]\s*(?:por)?|ind\.?\s*(?:pharm|aliment|cosm|quim)|ra[ií]z\s*soc|raz[oó]n\s*social|cnpj|rfc|nit)[:\s]+(.+?)(?:\n|$|\.)/gi,
];

const PRODUCT_NAME_PATTERNS = [
  /(?:producto|product|medicamento|medication|medicament|nome\s*(?:do\s*)?produto|descripci[oó]n|description|nombre\s*(?:del\s*)?(?:comercial|producto|producto)?|marca|brand)[:\s]+(.+?)(?:\n|$|\.)/gi,
  /(?:nombre|name)[:\s]+(.+?)(?:\n|$|\.)/gi,
];

const ACTIVE_INGREDIENT_PATTERNS = [
  /(?:ingrediente\s*activo|principio\s*activo|active\s*ingredient|componente|subst[aâ]ncia\s*ativa|成分|composici[oó]n)[:\s]+(.+?)(?:\n|$|\.)/gi,
];

const DOSAGE_PATTERNS = [
  /(?:dosis|dosage|dosagem|concentraci[oó]n|concentration|fortaleza|strength)[:\s]+(.+?)(?:\n|$|\.)/gi,
  /\b(\d+(?:\.\d+)?\s*(?:mg|ml|mL|g|mcg|µg|UI|mg\/ml|g\/ml|%|mg\/g|mg\/kg|mcg\/ml|g\/l|ui\/ml))\b/gi,
  /\b(\d+(?:\.\d+)?\s*(?:mg|ml|mL|g|mcg|µg|UI|mg\/ml|g\/ml|%))\s*[×xX\*]\s*(\d+)\s*(?:tabletas?|capsulas?|sobres?|frascos?|unidades?|comprimidos?|ampolletas?)/gi,
];

const DOSAGE_FORM_PATTERNS = [
  /(?:forma\s*(?:farmac[eé]utica|de\s*dosific|dosific)?|presentation|presentaci[oó]n|tipo)[:\s]*(.+?)(?:\n|$|\.)/gi,
  /\b(comprimido|tableta|tabletas|capsula|cápsula|cápsulas|capsulas|jarabe|sirope|syrup|suspensi[oó]n|soluci[oó]n|inyectable|injectable|crema|cream|pomada|ung[uü]ento|gel|pomada|supositorio|suppository|gotas|drops|spray|inhalador|inhaler|parche|patch|polvo|powder|granulado|granule|ampolleta|ampoule|vial|frasco|bottle|sobre|sachet|bolsa|bag|roll-on|spray nasal|tópico|tópica|oral|sublingual|rectal|vaginal|ocular|nasal|pulmonar|tropical)\b/gi,
];

const VOLUME_PATTERNS = [
  /(?:volumen|volume|contenido|content|capacidad|capacity)[:\s]+(.+?)(?:\n|$|\.)/gi,
  /\b(\d+(?:\.\d+)?\s*(?:ml|mL|ml\.|cc|cl|l|lt|l\.|litros?|litre|liters?|onzas?|oz|fl\s*oz|fluid\s*ounces?))\b/gi,
  /(\d+(?:\.\d+)?)\s*(ml|mL|cc|cl|l|lt)\b/gi,
];

const NET_WEIGHT_PATTERNS = [
  /(?:peso\s*neto|net\s*weight|peso\s*l[ií]quido|contenido\s*neto|net\s*content|peso|peso\s*(?:neto|bruto|unitario))[:\s]+(.+?)(?:\n|$|\.)/gi,
  /\b(\d+(?:\.\d+)?\s*(?:g|kg|oz|lb|lbs|ton|mg))\b/gi,
];

const STORAGE_PATTERNS = [
  /(?:almacenamiento|storage|condiciones?\s*(?:de\s*)?almacen|conservaci[oó]n|guardar\s*(?:en)?|manter\s*(?:em|em\s*local)?|proteger\s*(?:del?\s*)?(?:sol|luz|calor)|mantener\s*en|keep\s*(?:in\s*)?(?:a\s*cool|dry|dark)|refrigerar|congelar)[:\s]+(.+?)(?:\n|$|\.)/gi,
];

const CATEGORY_PATTERNS = [
  /(?:categor[ií]a|category|tipo|class|clasificaci[oó]n)[:\s]+(.+?)(?:\n|$|\.)/gi,
  /\b(alimento|food|bebida|beverage|medicamento|medicine|medication|cosm[eé]tico|cosmetic|limpieza|cleaning|higiene|hygiene|suplemento|supplement|vitamina|vitamin|mineral|probi[oó]tico|probiotic|herbario|herbal|fitoter[aá]pico|natural|org[aá]nico|organic|diet[eé]tico|diet|l[aá]cteo|dairy|carnico|meat|panificado|bakery|congelado|frozen|enlatado|canned|snack|bocadillo)\b/gi,
];

const REGISTRATION_PATTERNS = [
  /(?:registro\s*(?:sanitario|invima|ispb)?|registration|reg\.?\s*(?:san|nac|farm|sanitario)|no\.?\s*registro|permiso\s*(?:de\s*)?(?:sanitario|funcionamiento)|invima|permiso\s*de\s*funcionamiento)[:\s#]*([A-Z0-9][\w\-\.]{3,30})/gi,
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
  const weights = extractPatterns(text, NET_WEIGHT_PATTERNS);
  const volumes = extractPatterns(text, VOLUME_PATTERNS);
  const forms = extractPatterns(text, DOSAGE_FORM_PATTERNS);
  const storages = extractPatterns(text, STORAGE_PATTERNS);
  const categories = extractPatterns(text, CATEGORY_PATTERNS);

  return {
    productName: productNames[0] || '',
    manufacturer: manufacturers[0] || '',
    expirationDate: dates[0] || '',
    batchNumber: batchNumbers[0] || '',
    gtin: gtins[0] || '',
    netWeight: weights[0] || '',
    netContent: dosages[0] || '',
    volume: volumes[0] || '',
    dosageForm: forms[0] || '',
    category: categories[0] || '',
    storageConditions: storages[0] || '',
    fullText: text,
  };
}

let TextRecognitionModule: any = null;
let moduleLoadAttempted = false;

async function getTextRecognition() {
  if (moduleLoadAttempted) return TextRecognitionModule;
  moduleLoadAttempted = true;
  try {
    TextRecognitionModule = (await import('@react-native-ml-kit/text-recognition')).default;
  } catch {
    TextRecognitionModule = null;
  }
  return TextRecognitionModule;
}

export async function recognizeText(imageUri: string, bounds?: ProductBounds): Promise<ExtractedMedicationData | null> {
  try {
    const TextRecognition = await getTextRecognition();
    if (!TextRecognition) return null;

    let targetUri = imageUri;
    if (bounds && bounds.w > 0 && bounds.h > 0) {
      try {
        const cropped = await manipulateAsync(
          imageUri,
          [{
            crop: {
              originX: bounds.x,
              originY: bounds.y,
              width: bounds.w,
              height: bounds.h,
            },
          }],
          { compress: 0.85, format: SaveFormat.JPEG }
        );
        targetUri = cropped.uri;
      } catch {
        targetUri = imageUri;
      }
    }

    const result = await TextRecognition.recognize(targetUri);
    if (!result || !result.text || result.text.trim().length === 0) return null;

    const fullText = result.text.trim();
    const parsed = extractProductData(fullText);

    const batchNumbers = extractPatterns(fullText, BATCH_PATTERNS);
    const dates = extractPatterns(fullText, DATE_PATTERNS);
    const gtins = extractPatterns(fullText, GTIN_PATTERNS);
    const manufacturers = extractPatterns(fullText, MANUFACTURER_PATTERNS);
    const productNames = extractPatterns(fullText, PRODUCT_NAME_PATTERNS);
    const activeIngredients = extractPatterns(fullText, ACTIVE_INGREDIENT_PATTERNS);
    const dosages = extractPatterns(fullText, DOSAGE_PATTERNS);
    const registrations = extractPatterns(fullText, REGISTRATION_PATTERNS);
    const storages = extractPatterns(fullText, STORAGE_PATTERNS);
    const forms = extractPatterns(fullText, DOSAGE_FORM_PATTERNS);
    const volumes = extractPatterns(fullText, VOLUME_PATTERNS);
    const weights = extractPatterns(fullText, NET_WEIGHT_PATTERNS);

    return {
      productName: productNames[0] || parsed.productName || '',
      activeIngredient: activeIngredients[0] || '',
      dosageStrength: dosages[0] || '',
      dosageForm: forms[0] || parsed.dosageForm || '',
      manufacturer: manufacturers[0] || parsed.manufacturer || '',
      batchNumber: batchNumbers[0] || parsed.batchNumber || '',
      expirationDate: dates[0] || parsed.expirationDate || '',
      registrationNumber: registrations[0] || '',
      gtin: gtins[0] || parsed.gtin || '',
      volume: volumes[0] || parsed.volume || '',
      netWeight: weights[0] || parsed.netWeight || '',
      storageConditions: storages[0] || parsed.storageConditions || '',
      fullText,
    };
  } catch {
    return null;
  }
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
  const forms = extractPatterns(text, DOSAGE_FORM_PATTERNS);
  const volumes = extractPatterns(text, VOLUME_PATTERNS);
  const weights = extractPatterns(text, NET_WEIGHT_PATTERNS);

  const base: Partial<ExtractedMedicationData & ExtractedProductData> = {
    productName: productNames[0] || productData.productName,
    manufacturer: manufacturers[0] || productData.manufacturer,
    batchNumber: batchNumbers[0] || productData.batchNumber,
    expirationDate: dates[0] || productData.expirationDate,
    gtin: gtins[0] || productData.gtin,
    netWeight: weights[0] || productData.netWeight,
    volume: volumes[0] || productData.volume,
    dosageForm: forms[0] || productData.dosageForm,
    storageConditions: storages[0] || productData.storageConditions,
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
