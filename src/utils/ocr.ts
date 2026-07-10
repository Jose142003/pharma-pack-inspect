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

export async function recognizeText(_imageUri: string): Promise<ExtractedMedicationData | null> {
  return null;
}
