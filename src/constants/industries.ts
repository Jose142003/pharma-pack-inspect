export interface Industry {
  id: string;
  name: string;
  description: string;
  brandName: string;
  tagline: string;
  icon: string;
  avatarIcon: string;
  accentColor: string;
  welcomeMessage: string;
  detectionLabel: string;
  notDetectionLabel: string;
  possibleDetectionLabel: string;
  productLabel: string;
  locationLabel: string;
  reportTitle: string;
  tutorialSteps: TutorialStep[];
  extraFields: FormField[];
}

export interface TutorialStep {
  icon: string;
  title: string;
  description: string;
}

export interface FormField {
  key: string;
  label: string;
  placeholder: string;
}

export const INDUSTRIES: Industry[] = [
  {
    id: 'pharmacy',
    name: 'Farmacia',
    description: 'Inspección de empaques farmacéuticos',
    brandName: 'PharmaPack Inspect',
    tagline: 'Inspección inteligente de empaques farmacéuticos',
    icon: 'medication',
    avatarIcon: 'medication',
    accentColor: 'primary',
    welcomeMessage: 'Bienvenido',
    detectionLabel: 'Empaque farmacéutico detectado',
    notDetectionLabel: 'No se reconoce como empaque farmacéutico',
    possibleDetectionLabel: 'Posible empaque farmacéutico',
    productLabel: 'Medicamento',
    locationLabel: 'Farmacia',
    reportTitle: 'Reporte de Inspección Farmacéutica',
    tutorialSteps: [
      {
        icon: 'camera-alt',
        title: 'Escanea el Empaque',
        description: 'Toma una foto clara del empaque del producto. Asegúrate de que la etiqueta y el código de barras sean visibles.',
      },
      {
        icon: 'analytics',
        title: 'Datos Completos del Producto',
        description: 'Después del análisis, completa los datos del producto: ingrediente activo, dosis, forma farmacéutica, fabricante, lote, fecha de vencimiento, GTIN, registro sanitario y condiciones de almacenamiento.',
      },
      {
        icon: 'chat',
        title: 'Comparte Resultados',
        description: 'Comparte los resultados de la inspección con tu equipo a través del chat interno o exporta reportes para llevar trazabilidad farmacéutica.',
      },
      {
        icon: 'bar-chart',
        title: 'Estadísticas y Suscripción',
        description: 'Las cuentas Empresa ($1/mes) tienen acceso a estadísticas de calidad, exportar a PDF, chat en equipo y dashboard de métricas. Gestiona tu suscripción desde Ajustes.',
      },
    ],
    extraFields: [
      { key: 'activeIngredient', label: 'Ingrediente activo', placeholder: 'Ingrediente activo' },
      { key: 'dosageStrength', label: 'Dosis', placeholder: 'Dosis (ej. 500mg)' },
      { key: 'dosageForm', label: 'Forma farmacéutica', placeholder: 'Forma farmacéutica' },
      { key: 'manufacturer', label: 'Fabricante', placeholder: 'Fabricante / Laboratorio' },
      { key: 'expirationDate', label: 'Vencimiento', placeholder: 'Fecha de vencimiento' },
      { key: 'gtin', label: 'GTIN', placeholder: 'GTIN' },
      { key: 'registrationNumber', label: 'Registro sanitario', placeholder: 'Registro sanitario' },
      { key: 'storageConditions', label: 'Almacenamiento', placeholder: 'Condiciones de almacenamiento' },
    ],
  },
  {
    id: 'markets',
    name: 'Mercados',
    description: 'Inspección de empaques de productos de consumo',
    brandName: 'MarketInspector',
    tagline: 'Inspección inteligente de empaques de alimentos y productos',
    icon: 'store',
    avatarIcon: 'store',
    accentColor: 'success',
    welcomeMessage: 'Bienvenido',
    detectionLabel: 'Empaque de producto detectado',
    notDetectionLabel: 'No se reconoce como empaque de producto',
    possibleDetectionLabel: 'Posible empaque de producto',
    productLabel: 'Producto',
    locationLabel: 'Tienda',
    reportTitle: 'Reporte de Inspección de Producto',
    tutorialSteps: [
      {
        icon: 'camera-alt',
        title: 'Escanea el Empaque',
        description: 'Toma una foto clara del empaque del producto. Asegúrate de que la etiqueta y el código de barras sean visibles.',
      },
      {
        icon: 'analytics',
        title: 'Datos del Producto',
        description: 'Después del análisis, completa los datos del producto: nombre, fabricante, lote, fecha de vencimiento y condiciones de almacenamiento.',
      },
      {
        icon: 'chat',
        title: 'Comparte Resultados',
        description: 'Comparte los resultados de la inspección con tu equipo a través del chat interno o exporta reportes para llevar trazabilidad de productos.',
      },
      {
        icon: 'bar-chart',
        title: 'Estadísticas y Suscripción',
        description: 'Las cuentas Empresa ($1/mes) tienen acceso a estadísticas de calidad, exportar a PDF, chat en equipo y dashboard de métricas. Gestiona tu suscripción desde Ajustes.',
      },
    ],
    extraFields: [
      { key: 'manufacturer', label: 'Fabricante', placeholder: 'Fabricante / Marca' },
      { key: 'expirationDate', label: 'Vencimiento', placeholder: 'Fecha de vencimiento' },
      { key: 'gtin', label: 'Código de barras', placeholder: 'Código de barras / GTIN' },
      { key: 'storageConditions', label: 'Almacenamiento', placeholder: 'Condiciones de almacenamiento' },
    ],
  },
  {
    id: 'general',
    name: 'General',
    description: 'Inspección de todo tipo de empaques',
    brandName: 'PackInspect',
    tagline: 'Inspección inteligente de todo tipo de empaques',
    icon: 'inventory-2',
    avatarIcon: 'inventory-2',
    accentColor: 'warning',
    welcomeMessage: 'Bienvenido',
    detectionLabel: 'Empaque detectado',
    notDetectionLabel: 'No se reconoce como empaque válido',
    possibleDetectionLabel: 'Posible empaque detectado',
    productLabel: 'Producto',
    locationLabel: 'Ubicación',
    reportTitle: 'Reporte de Inspección',
    tutorialSteps: [
      {
        icon: 'camera-alt',
        title: 'Escanea el Empaque',
        description: 'Toma una foto clara del empaque. Asegúrate de que la etiqueta y el código de barras sean visibles.',
      },
      {
        icon: 'analytics',
        title: 'Datos del Producto',
        description: 'Después del análisis, completa los datos del producto: nombre, fabricante, lote y fecha de vencimiento.',
      },
      {
        icon: 'chat',
        title: 'Comparte Resultados',
        description: 'Comparte los resultados de la inspección con tu equipo a través del chat interno o exporta reportes para llevar trazabilidad.',
      },
      {
        icon: 'bar-chart',
        title: 'Estadísticas y Suscripción',
        description: 'Las cuentas Empresa ($1/mes) tienen acceso a estadísticas de calidad, exportar a PDF, chat en equipo y dashboard de métricas. Gestiona tu suscripción desde Ajustes.',
      },
    ],
    extraFields: [
      { key: 'manufacturer', label: 'Fabricante', placeholder: 'Fabricante' },
      { key: 'expirationDate', label: 'Vencimiento', placeholder: 'Fecha de vencimiento' },
      { key: 'gtin', label: 'Código', placeholder: 'Código de barras' },
    ],
  },
];

export const DEFAULT_INDUSTRY = 'pharmacy';

export function getIndustry(id: string): Industry {
  return INDUSTRIES.find((i) => i.id === id) ?? INDUSTRIES[0];
}
