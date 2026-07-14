import { parseUserInput, extractProductData } from '../src/utils/ocr';

describe('parseUserInput', () => {
  it('parses batch number from "Lote: ABC123"', () => {
    const result = parseUserInput('Lote: ABC123');
    expect(result.batchNumber).toBe('ABC123');
  });

  it('parses expiration date from "Vencimiento: 12/06/2025"', () => {
    const result = parseUserInput('Vencimiento: 12/06/2025');
    expect(result.expirationDate).toBe('12/06/2025');
  });

  it('parses GTIN from "GTIN: 7501234567890"', () => {
    const result = parseUserInput('GTIN: 7501234567890');
    expect(result.gtin).toBe('7501234567890');
  });

  it('parses manufacturer from "Fabricante: Laboratorios XYZ"', () => {
    const result = parseUserInput('Fabricante: Laboratorios XYZ');
    expect(result.manufacturer).toBe('Laboratorios XYZ');
  });

  it('parses product name from "Producto: Paracetamol 500mg"', () => {
    const result = parseUserInput('Producto: Paracetamol 500mg');
    expect(result.productName).toBe('Paracetamol 500mg');
  });

  it('returns empty strings for no input', () => {
    const result = parseUserInput('');
    expect(result.batchNumber).toBe('');
    expect(result.expirationDate).toBe('');
    expect(result.gtin).toBe('');
    expect(result.manufacturer).toBe('');
    expect(result.productName).toBe('');
  });

  it('parses volume from "Volumen: 250ml"', () => {
    const result = parseUserInput('Volumen: 250ml');
    expect(result.volume).toBe('250ml');
  });

  it('parses net weight from "Peso neto: 500g"', () => {
    const result = parseUserInput('Peso neto: 500g');
    expect(result.netWeight).toBe('500g');
  });

  it('handles multi-line text', () => {
    const text = [
      'Producto: Ibuprofeno 400mg',
      'Lote: IBU2025A',
      'Vencimiento: 01/12/2026',
      'Fabricante: Lab Farmacéutico',
    ].join('\n');
    const result = parseUserInput(text);
    expect(result.productName).toBe('Ibuprofeno 400mg');
    expect(result.batchNumber).toBe('IBU2025A');
    expect(result.expirationDate).toBe('01/12/2026');
    expect(result.manufacturer).toBe('Lab Farmacéutico');
  });

  it('pharmacy industry includes activeIngredient field', () => {
    const result = parseUserInput('Ingrediente activo: Paracetamol', 'pharmacy');
    expect(result).toHaveProperty('activeIngredient');
    expect(result.activeIngredient).toBe('Paracetamol');
  });

  it('non-pharmacy industry does not include pharmacy-specific fields', () => {
    const result = parseUserInput('Producto: Jabón corporal', 'general');
    expect(result).not.toHaveProperty('activeIngredient');
    expect(result).not.toHaveProperty('dosageStrength');
    expect(result).not.toHaveProperty('registrationNumber');
  });
});

describe('extractProductData', () => {
  it('parses batch number', () => {
    const result = extractProductData('Lote: BATCH001');
    expect(result.batchNumber).toBe('BATCH001');
  });

  it('parses expiration date', () => {
    const result = extractProductData('Vencimiento: 15/08/2027');
    expect(result.expirationDate).toBe('15/08/2027');
  });

  it('parses GTIN', () => {
    const result = extractProductData('GTIN: 7509876543210');
    expect(result.gtin).toBe('7509876543210');
  });

  it('parses product name', () => {
    const result = extractProductData('Producto: Paracetamol 500mg');
    expect(result.productName).toBe('Paracetamol 500mg');
  });

  it('parses manufacturer', () => {
    const result = extractProductData('Fabricante: Laboratorios XYZ');
    expect(result.manufacturer).toBe('Laboratorios XYZ');
  });

  it('preserves fullText', () => {
    const text = 'Producto: Test\nFabricante: Lab';
    const result = extractProductData(text);
    expect(result.fullText).toBe(text);
  });
});
