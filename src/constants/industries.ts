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
        icon: 'sticky-note-2',
        title: 'Guarda Notas',
        description: 'Guarda notas y reportes de la inspección para llevar trazabilidad farmacéutica.',
      },
      {
        icon: 'bar-chart',
        title: 'Estadísticas y Suscripción',
        description: 'Las cuentas Empresa ($1/mes) tienen acceso a estadísticas de calidad, exportar a PDF, notas y dashboard de métricas. Gestiona tu suscripción desde Ajustes.',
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
    description: 'Inspección de empaques de productos, alimentos y supermercado',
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
        description: 'Toma una foto clara del empaque del producto. Puede ser un alimento, bebida, producto de limpieza o cualquier articulo con empaque.',
      },
      {
        icon: 'analytics',
        title: 'Datos del Producto',
        description: 'Después del análisis, completa los datos: nombre, fabricante, lote, fecha de vencimiento, peso neto y condiciones de almacenamiento.',
      },
      {
        icon: 'qr-code-scanner',
        title: 'Escanea o Pega Texto',
        description: 'Si el codigo de barras no se detecta, puedes pegar el texto del empaque y la app extraera los datos automaticamente.',
      },
      {
        icon: 'sticky-note-2',
        title: 'Guarda Notas',
        description: 'Guarda notas y reportes de la inspección para llevar trazabilidad de productos.',
      },
    ],
    extraFields: [
      { key: 'manufacturer', label: 'Fabricante / Marca', placeholder: 'Fabricante / Marca' },
      { key: 'netWeight', label: 'Peso / Contenido neto', placeholder: 'Peso o contenido neto (ej. 500g, 1L)' },
      { key: 'expirationDate', label: 'Vencimiento', placeholder: 'Fecha de vencimiento' },
      { key: 'batchNumber', label: 'Lote', placeholder: 'Numero de lote' },
      { key: 'gtin', label: 'Codigo de barras', placeholder: 'Codigo de barras / GTIN' },
      { key: 'storageConditions', label: 'Almacenamiento', placeholder: 'Condiciones de almacenamiento' },
    ],
  },
  {
    id: 'general',
    name: 'General',
    description: 'Inspeccion de todo tipo de empaques: medicamentos, alimentos, productos, electrónica, etc.',
    brandName: 'PackInspect',
    tagline: 'Inspeccion inteligente de todo tipo de empaques',
    icon: 'inventory-2',
    avatarIcon: 'inventory-2',
    accentColor: 'warning',
    welcomeMessage: 'Bienvenido',
    detectionLabel: 'Empaque detectado',
    notDetectionLabel: 'No se reconoce como empaque valido',
    possibleDetectionLabel: 'Posible empaque detectado',
    productLabel: 'Producto',
    locationLabel: 'Ubicacion',
    reportTitle: 'Reporte de Inspeccion',
    tutorialSteps: [
      {
        icon: 'camera-alt',
        title: 'Escanea el Empaque',
        description: 'Toma una foto clara del empaque. Puede ser cualquier producto con empaque: cajas, bolsas, botellas, latas, etc.',
      },
      {
        icon: 'analytics',
        title: 'Datos del Producto',
        description: 'Despues del analisis, completa los datos del producto: nombre, fabricante, lote y fecha de vencimiento.',
      },
      {
        icon: 'qr-code-scanner',
        title: 'Escanea o Pega Texto',
        description: 'Si el codigo de barras no se detecta, pega el texto del empaque para extraer los datos automaticamente.',
      },
      {
        icon: 'sticky-note-2',
        title: 'Guarda Notas',
        description: 'Guarda notas y reportes de la inspeccion para llevar trazabilidad.',
      },
    ],
    extraFields: [
      { key: 'manufacturer', label: 'Fabricante', placeholder: 'Fabricante' },
      { key: 'expirationDate', label: 'Vencimiento', placeholder: 'Fecha de vencimiento' },
      { key: 'gtin', label: 'Codigo', placeholder: 'Codigo de barras' },
    ],
  },
];

export const DEFAULT_INDUSTRY = 'pharmacy';

export function getIndustry(id: string): Industry {
  return INDUSTRIES.find((i) => i.id === id) ?? INDUSTRIES[0];
}
