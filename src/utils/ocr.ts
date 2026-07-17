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
  /(?:lote|lote[:\s]*n[°º]?|batch|lot|no\.?\s*lote|n[°º]?\s*lote|l[óo]te|l[oó]t|cod(?:igo)?\.?\s*(?:de\s*)?lote|batch\s*(?:no|number|#|id)|lot\s*(?:no|number|#|id))[:\s]*([A-Z0-9][\w\-\.\/]{2,25})/gi,
  /\blot[:\s]+([A-Z0-9][\w\-\.\/]{2,25})\b/gi,
  /(?:lote|batch|lot)[:\s]*(?:n[°º]?\.?\s*)?([A-Z]{0,3}[\-\.]?\d{3,12}[\-\.]?\d{0,4})/gi,
];

const DATE_PATTERNS = [
  /(?:venc|vencimiento|exp|expiraci[oó]n|fecha\s*de\s*venc|caduca|caducidad|best\s*before|validade|fecha\s*de\s*caducidad|use\s*before|expires?|consumo\s*preferente|consumo\s*prefer[ií]vel|fecha\s*de\s*expiraci[oó]n|fecha\s*l[ií]mite|fec\.?\s*venc|v\.?v\.?|vv|fv|fab\.?\s*hasta|hasta)[:\s.]*(\d{1,2}[\/\.\-]\d{1,2}[\/\.\-]\d{2,4})/gi,
  /(?:venc|vencimiento|exp|expiraci[oó]n|caduca|caducidad|best\s*before|expires?|fecha\s*de\s*expiraci[oó]n|fecha\s*l[ií]mite)[:\s.]*(\d{1,2}[\s\-\/]*(?:de\s*)?(?:ene(?:ro)?|feb(?:rero)?|mar(?:zo)?|abr(?:il)?|may(?:o)?|jun(?:io)?|jul(?:io)?|ago(?:sto)?|sept?(?:iembre)?|oct(?:ubre)?|nov(?:iembre)?|dic(?:iembre)?|jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)[a-z]*[\s\-\/]*\d{2,4})/gi,
  /(?:venc|exp|cad)[:\s.]*((?:0[1-9]|1[0-2])[\s\/\-]*(?:20[2-9]\d|\d{2}))/gi,
  /(\d{1,2}[\/\.\-]\d{1,2}[\/\.\-]\d{2,4})/g,
  /(\d{4}[\/\.\-]\d{1,2}[\/\.\-]\d{1,2})/g,
];

const GTIN_PATTERNS = [
  /(?:gtin|ean|upc|c[oó]digo\s*(?:de\s*)?barras?|barcode|c[dó]digo|sku|c[oó]d(?:igo)?\.?\s*(?:de\s*)?producto|product\s*(?:code|id|number))[:\s#\-]*([0-9]{8,14})/gi,
  /\b(\d{13})\b/g,
  /\b(\d{12})\b/g,
  /\b(\d{14})\b/g,
  /\b(\d{8})\b/g,
];

const MANUFACTURER_PATTERNS = [
  /(?:fabricante|manufacturer|laboratorio|laborat[oó]rio|manufactur|empresa|compa[ñn][ií]a|industria|distribuidor|importado?\s*por|imported?\s*by|distributed?\s*by|produced?\s*by|elaborad[oa]\s*(?:por)?|made\s*(?:in\s*)?by|designed?\s*in|ind\.?\s*(?:pharm|aliment|cosm|quim|food)|ra[ií]z\s*soc|raz[oó]n\s*social|cnpj|rfc|nit|brand|marca|fabricad[oa]\s*(?:por|en)|emp\.?\s*import|provedor|supplier|proveedor)[:\s]+(.+?)(?:\n|$|\.)/gi,
  /(?:fabricado?\s*en|made\s*in)\s+(.+?)(?:\n|$|\.)/gi,
];

const PRODUCT_NAME_PATTERNS = [
  /(?:producto|product|medicamento|medication|medicament|nome\s*(?:do\s*)?produto|descripci[oó]n|description|nombre\s*(?:del\s*)?(?:comercial|producto)?|marca|brand|art[ií]culo|item|modelo|model|nombre\s*del\s*producto|product\s*name)[:\s]+(.+?)(?:\n|$|\.)/gi,
  /(?:nombre|name)[:\s]+(.+?)(?:\n|$|\.)/gi,
];

const ACTIVE_INGREDIENT_PATTERNS = [
  /(?:ingrediente\s*activo|principio\s*activo|active\s*ingredient|componente|subst[aâ]ncia\s*ativa|成分|composici[oó]n|ingredientes?\s*activos?|active\s*substance|active\s*substances)[:\s]+(.+?)(?:\n|$|\.)/gi,
];

const INGREDIENTS_PATTERNS = [
  /(?:ingredientes?|ingredients?|contiene|contains|成分|composici[oó]n|lista\s*de\s*ingredientes?)[:\s]+(.+?)(?:\n|$)/gi,
];

const DOSAGE_PATTERNS = [
  /(?:dosis|dosage|dosagem|concentraci[oó]n|concentration|fortaleza|strength|potencia|potency)[:\s]+(.+?)(?:\n|$|\.)/gi,
  /\b(\d+(?:[\.,]\d+)?\s*(?:mg|ml|mL|g|mcg|µg|UI|mg\/ml|g\/ml|%|mg\/g|mg\/kg|mcg\/ml|g\/l|ui\/ml|mg\/dose|mcg\/dose))\b/gi,
  /\b(\d+(?:[\.,]\d+)?\s*(?:mg|ml|mL|g|mcg|µg|UI|mg\/ml|g\/ml|%))\s*[×xX\*]\s*(\d+)\s*(?:tabletas?|capsulas?|sobres?|frascos?|unidades?|comprimidos?|ampolletas?|sachets?|piezas?|u\.?s\.?)/gi,
];

const DOSAGE_FORM_PATTERNS = [
  /(?:forma\s*(?:farmac[eé]utica|de\s*dosific|dosific)?|presentation|presentaci[oó]n|tipo|formato|type)[:\s]*(.+?)(?:\n|$|\.)/gi,
  /\b(comprimido|tableta|tabletas|capsula|cápsula|cápsulas|capsulas|jarabe|sirope|syrup|suspensi[oó]n|soluci[oó]n|inyectable|injectable|crema|cream|pomada|ung[uü]ento|gel|supositorio|suppository|gotas|drops|spray|inhalador|inhaler|parche|patch|polvo|powder|granulado|granule|ampolleta|ampoule|vial|frasco|bottle|sobre|sachet|bolsa|bag|roll-on|spray nasal|t[oó]pico|t[oó]pica|oral|sublingual|rectal|vaginal|ocular|nasal|pulmonar|tropical|effervescent|efervescente|chewable|masticable|sublingual|dispersible|microspheres|microgranulos|pellets|gragea|dragée|pasta|emulsi[oó]n|emulsion|loci[oó]n|lotion|shampoo|aerosol|espuma|foam|wafers?|galleta|galletas?|barra|stick)\b/gi,
];

const VOLUME_PATTERNS = [
  /(?:volumen|volume|contenido|content|capacidad|capacity|conte[uú]do|volumen\s*neto|net\s*volume)[:\s]+(.+?)(?:\n|$|\.)/gi,
  /\b(\d+(?:[\.,]\d+)?\s*(?:ml|mL|ml\.|cc|cl|l|lt|l\.|litros?|litre|liters?|onzas?|oz|fl\s*oz|fluid\s*ounces?))\b/gi,
  /(\d+(?:[\.,]\d+)?)\s*(ml|mL|cc|cl|l|lt)\b/gi,
];

const NET_WEIGHT_PATTERNS = [
  /(?:peso\s*neto|net\s*weight|peso\s*l[ií]quido|contenido\s*neto|net\s*content|peso|peso\s*(?:neto|bruto|unitario)|conte[uú]do\s*l[ií]quido|neto|net)[:\s]+(.+?)(?:\n|$|\.)/gi,
  /\b(\d+(?:[\.,]\d+)?\s*(?:g|kg|oz|lb|lbs|ton|mg|gr?\.?))\b/gi,
];

const STORAGE_PATTERNS = [
  /(?:almacenamiento|storage|condiciones?\s*(?:de\s*)?almacen|conservaci[oó]n|guardar\s*(?:en)?|manter\s*(?:em|em\s*local)?|proteger\s*(?:del?\s*)?(?:sol|luz|calor)|mantener\s*en|keep\s*(?:in\s*)?(?:a\s*cool|cool\s*and\s*dry|dry|dark)|store\s*(?:in|at)|refrigerar|congelar|conservar\s*(?:en|a)|almacenar\s*(?:en|a)|no\s*exponer|proteger\s*del|avoid\s*(?:direct\s*)?(?:sun|light|heat|sunlight)|keep\s*(?:away\s*from)|temperatura|temperature)[:\s]+(.+?)(?:\n|$|\.)/gi,
  /(?:refrigerar|congelar|mantener\s*en\s*fr[ií]o|keep\s*(?:refrigerated|frozen|cool|cold)|store\s*(?:refrigerated|frozen|cool|cold))[:\s]*(.+?)(?:\n|$|\.)/gi,
];

const CATEGORY_PATTERNS = [
  /(?:categor[ií]a|category|tipo|class|clasificaci[oó]n|grupo|group)[:\s]+(.+?)(?:\n|$|\.)/gi,
  /\b(alimento|food|bebida|beverage|medicamento|medicine|medication|cosm[eé]tico|cosmetic|limpieza|cleaning|higiene|hygiene|suplemento|supplement|vitamina|vitamin|mineral|probi[oó]tico|probiotic|herbario|herbal|fitoter[aá]pico|natural|org[aá]nico|organic|diet[eé]tico|diet|l[aá]cteo|dairy|c[aá]rnico|meat|panificado|bakery|congelado|frozen|enlatado|canned|snack|bocadillo|cereales|cereal|fruta|fruit|verdura|vegetable|aceite|oil|harina|flour|az[uú]car|sugar|sal|salt|especias|spice|salsa|sauce|pasta|arroz|rice|leche|milk|yogur|yogurt|queso|cheese|carne|beef|pollo|chicken|pescado|fish|marisco|seafood|huevo|egg|mantequilla|butter|jugo|juice|agua|water|cerveza|beer|vino|wine|gaseosa|soda|cafe|coffee|te|tea)\b/gi,
];

const REGISTRATION_PATTERNS = [
  /(?:registro\s*(?:sanitario|invima|ispb|sanit[aá]rio)?|registration|reg\.?\s*(?:san|nac|farm|sanitario)|no\.?\s*registro|permiso\s*(?:de\s*)?(?:sanitario|funcionamiento)|invima|permiso\s*de\s*funcionamiento|visa|regist(?:ro|er)?\.?\s*(?:n[°º]?|no)?)[:\s#]*([A-Z0-9][\w\-\.]{3,30})/gi,
];

const NUTRITION_PATTERNS = [
  /(?:valor\s*energ[eé]tico|energy|calor[ií]as|calories|calorías)[:\s]*(\d+(?:[\.,]\d+)?\s*(?:kcal|cal|kj|kJ))/gi,
  /(?:prote[ií]nas?|proteins?|protein)[:\s]*(\d+(?:[\.,]\d+)?\s*(?:g|gr?))\b/gi,
  /(?:carbohidratos?|carbohydrates?|carb(?:ohydrate)?s?|hidratos?|ac[uú]cares?|sugars?)[:\s]*(\d+(?:[\.,]\d+)?\s*(?:g|gr?))\b/gi,
  /(?:grasas?|fat|lip[ií]dos?|lipids?)[:\s]*(\d+(?:[\.,]\d+)?\s*(?:g|gr?))\b/gi,
  /(?:fibra|fiber|fibras?)[:\s]*(\d+(?:[\.,]\d+)?\s*(?:g|gr?))\b/gi,
  /(?:sodio|sodium|sal)[:\s]*(\d+(?:[\.,]\d+)?\s*(?:mg|g|gr?))\b/gi,
];

const BARCODE_LIKE = /\b(\d{8,14})\b/g;

function cleanMatch(raw: string): string {
  return raw.replace(/[:\s]+$/, '').trim();
}

function fixCommonOCRErrors(text: string): string {
  let fixed = text;
  fixed = fixed.replace(/\bO(\d)/g, '0$1');
  fixed = fixed.replace(/(\d)O\b/g, '$10');
  fixed = fixed.replace(/\bl(\d)/g, '1$1');
  fixed = fixed.replace(/(\d)l\b/g, '$11');
  fixed = fixed.replace(/\bI(\d)/g, '1$1');
  fixed = fixed.replace(/(\d)I\b/g, '$11');
  fixed = fixed.replace(/[|]/g, '1');
  fixed = fixed.replace(/\bS(\d)/g, '5$1');
  fixed = fixed.replace(/(\d)S\b/g, '$15');
  fixed = fixed.replace(/\bO(?=[A-Z])/g, '0');
  fixed = fixed.replace(/(?<=[A-Z])O\b/g, '0');
  fixed = fixed.replace(/\.{3,}/g, '.');
  fixed = fixed.replace(/[ ]{3,}/g, '  ');
  return fixed;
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

function mergeResults(a: ExtractedMedicationData, b: ExtractedMedicationData): ExtractedMedicationData {
  return {
    productName: a.productName || b.productName,
    activeIngredient: a.activeIngredient || b.activeIngredient,
    dosageStrength: a.dosageStrength || b.dosageStrength,
    dosageForm: a.dosageForm || b.dosageForm,
    manufacturer: a.manufacturer || b.manufacturer,
    batchNumber: a.batchNumber || b.batchNumber,
    expirationDate: a.expirationDate || b.expirationDate,
    registrationNumber: a.registrationNumber || b.registrationNumber,
    gtin: a.gtin || b.gtin,
    volume: a.volume || b.volume,
    netWeight: a.netWeight || b.netWeight,
    storageConditions: a.storageConditions || b.storageConditions,
    fullText: a.fullText ? (b.fullText ? a.fullText + '\n---\n' + b.fullText : a.fullText) : b.fullText,
  };
}

export function extractProductData(text: string): ExtractedProductData {
  const corrected = fixCommonOCRErrors(text);
  const batchNumbers = extractPatterns(corrected, BATCH_PATTERNS);
  const dates = extractPatterns(corrected, DATE_PATTERNS);
  const gtins = extractPatterns(corrected, GTIN_PATTERNS);
  const manufacturers = extractPatterns(corrected, MANUFACTURER_PATTERNS);
  const productNames = extractPatterns(corrected, PRODUCT_NAME_PATTERNS);
  const dosages = extractPatterns(corrected, DOSAGE_PATTERNS);
  const weights = extractPatterns(corrected, NET_WEIGHT_PATTERNS);
  const volumes = extractPatterns(corrected, VOLUME_PATTERNS);
  const forms = extractPatterns(corrected, DOSAGE_FORM_PATTERNS);
  const storages = extractPatterns(corrected, STORAGE_PATTERNS);
  const categories = extractPatterns(corrected, CATEGORY_PATTERNS);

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

async function preprocessForOCR(imageUri: string): Promise<string> {
  try {
    const enhanced = await manipulateAsync(
      imageUri,
      [
        { resize: { width: 1200 } },
      ],
      { compress: 0.9, format: SaveFormat.JPEG }
    );
    return enhanced.uri;
  } catch {
    return imageUri;
  }
}

async function runSingleOCR(imageUri: string): Promise<ExtractedMedicationData | null> {
  try {
    const TextRecognition = await getTextRecognition();
    if (!TextRecognition) return null;

    const result = await TextRecognition.recognize(imageUri);
    if (!result || !result.text || result.text.trim().length < 5) return null;

    const fullText = fixCommonOCRErrors(result.text.trim());
    return extractMedicationDataFromText(fullText);
  } catch {
    return null;
  }
}

function extractMedicationDataFromText(fullText: string): ExtractedMedicationData {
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
}

export async function recognizeText(imageUri: string, bounds?: ProductBounds): Promise<ExtractedMedicationData | null> {
  try {
    const TextRecognition = await getTextRecognition();
    if (!TextRecognition) return null;

    const preprocessed = await preprocessForOCR(imageUri);

    let resultWithBounds: ExtractedMedicationData | null = null;
    if (bounds && bounds.w > 50 && bounds.h > 50) {
      try {
        const cropped = await manipulateAsync(
          preprocessed,
          [{
            crop: {
              originX: bounds.x,
              originY: bounds.y,
              width: bounds.w,
              height: bounds.h,
            },
          }],
          { compress: 0.9, format: SaveFormat.JPEG }
        );
        resultWithBounds = await runSingleOCR(cropped.uri);
      } catch {
        resultWithBounds = null;
      }
    }

    const resultFull = await runSingleOCR(preprocessed);

    if (resultWithBounds && resultFull) {
      return mergeResults(resultWithBounds, resultFull);
    }
    return resultWithBounds || resultFull;
  } catch {
    return null;
  }
}

export async function recognizeTextMultiPhoto(
  photos: { uri: string; width: number; height: number; base64?: string; result?: any }[]
): Promise<ExtractedMedicationData | null> {
  try {
    const TextRecognition = await getTextRecognition();
    if (!TextRecognition || photos.length === 0) return null;

    const results: ExtractedMedicationData[] = [];

    for (const photo of photos) {
      try {
        const bounds = photo.result?.productBounds;
        const ocrResult = await recognizeText(photo.uri, bounds);
        if (ocrResult && ocrResult.fullText.length > 5) {
          results.push(ocrResult);
        }
      } catch {
        continue;
      }
    }

    if (results.length === 0) return null;

    let merged = results[0];
    for (let i = 1; i < results.length; i++) {
      merged = mergeResults(merged, results[i]);
    }

    return merged;
  } catch {
    return null;
  }
}

export function parseUserInput(input: string, industryId: string = 'pharmacy'): Partial<ExtractedMedicationData & ExtractedProductData> {
  const text = input.replace(/\r\n/g, '\n').replace(/\t/g, ' ');
  const corrected = fixCommonOCRErrors(text);
  const productData = extractProductData(corrected);

  const batchNumbers = extractPatterns(corrected, BATCH_PATTERNS);
  const dates = extractPatterns(corrected, DATE_PATTERNS);
  const gtins = extractPatterns(corrected, GTIN_PATTERNS);
  const manufacturers = extractPatterns(corrected, MANUFACTURER_PATTERNS);
  const productNames = extractPatterns(corrected, PRODUCT_NAME_PATTERNS);
  const dosages = extractPatterns(corrected, DOSAGE_PATTERNS);
  const registrations = extractPatterns(corrected, REGISTRATION_PATTERNS);
  const activeIngredients = extractPatterns(corrected, ACTIVE_INGREDIENT_PATTERNS);
  const storages = extractPatterns(corrected, STORAGE_PATTERNS);
  const forms = extractPatterns(corrected, DOSAGE_FORM_PATTERNS);
  const volumes = extractPatterns(corrected, VOLUME_PATTERNS);
  const weights = extractPatterns(corrected, NET_WEIGHT_PATTERNS);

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

  return {
    ...base,
    activeIngredient: activeIngredients[0] || '',
    dosageStrength: dosages[0] || '',
    registrationNumber: registrations[0] || '',
  };
}
