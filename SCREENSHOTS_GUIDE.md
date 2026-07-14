# Screenshots Guide — Play Store

## Requisitos de Google Play
- Mínimo 2 screenshots, máximo 8
- Mínimo 1 screenshot de 16:9 (1280x720 px mínimo)
- Mínimo 1 screenshot de 9:16 (1280x720 px mínimo, recomendado para phones)
- Formato: JPG o PNG (sin transparencia)
- Máximo 15 MB por screenshot
- No incluir badges de tienda (Top Free, etc.)

## Screenshots recomendadas (en orden)

### 1. Pantalla principal (HomeScreen)
**Qué mostrar**: El home con el banner de vencimiento, las opciones de inspección, y el botón de inspeccionar.
**Cómo capturar**: Abrir la app → Home con al menos 1 inspección guardada.

### 2. Cámara en acción (InspectionScreen)
**Qué mostrar**: La vista de cámara con el overlay de escaneo, el frame de escaneo visible, y el badge de código de barras detectado.
**Cómo capturar**: Iniciar una inspección → Apuntar a un empaque con código de barras → Capturar cuando aparezca el badge verde.

### 3. Resultado del análisis (InspectionScreen post-análisis)
**Qué mostrar**: Los resultados del análisis: tarjetas de dimensiones, defectos, color, sello, código de barras. Mostrar los colores hex y los badges de estado.
**Cómo capturar**: Después de analizar 4 fotos → Capturar los resultados.

### 4. Detalle de inspección (InspectionDetailScreen)
**Qué mostrar**: El detalle completo de una inspección: imágenes, análisis, datos del producto, botones de exportar.
**Cómo capturar**: Historial → Seleccionar una inspección → Capturar el detalle.

### 5. Historial con comparación (HistoryScreen)
**Qué mostrar**: La lista de inspecciones con el modo comparación activado (2 items seleccionados).
**Cómo capturar**: Historial → Activar modo comparar → Seleccionar 2 inspecciones.

### 6. Configuraciones (SettingsScreen)
**Qué mostrar**: El tema oscuro, la selección de industria (Farmacia/Mercados/General), y el perfil de usuario.
**Cómo capturar**: Configuración con tema oscuro activado.

### 7. Productos por vencer (ExpiringScreen)
**Qué mostrar**: La lista de productos categorizados por urgencia (vencidos, ≤7 días, ≤30 días).
**Cómo capturar**: Tener al menos 3 inspecciones con fechas de vencimiento variadas → Abrir la sección de vencimiento.

### 8. Login/Register (AuthScreen)
**Qué mostrar**: La pantalla de registro con los opciones de cuenta Personal/Empresa.
**Cómo capturar**: Cerrar sesión → Registro.

## Cómo capturar screenshots en Android

### Opción A: Botones del dispositivo
1. Presiona **Volume Down + Power** simultáneamente
2. El screenshot se guarda en la galería

### Opción B: ADB (para développeurs)
```bash
adb shell screencap -p /sdcard/screenshot.png
adb pull /sdcard/screenshot.png ./screenshots/
```

### Opción C: Expo Go
1. Abre la app en Expo Go
2. Usa los botones del dispositivo
3. Asegúrate de que la resolución sea alta

## Tips para screenshots profesionales

1. **Llena los campos**: Usa datos de ejemplo realistas (nombre: "Paracetamol 500mg", lote: "LOT-2025-ABC", vencimiento: "12/2025")
2. **Usa tema claro** para screenshots de Play Store (se ve mejor en la tienda)
3. **No muestres datos sensibles**: Usa datos ficticios
4. **Muestra la app funcionando**: Con datos reales, no pantallas vacías
5. **Recorta**: Elimina la barra de estado si es posible (o déjala para dar contexto)
6. **Resolución**: Captura en la resolución más alta posible y redimensiona después

## Archivos de assets necesarios

| Asset | Tamaño | Uso |
|-------|--------|-----|
| Icono de app | 512x512 px | Play Store icon |
| Feature graphic | 1024x500 px | Banner de la tienda |
| Screenshots phone | 1080x1920 px (9:16) | Listado principal |
| Screenshots tablet | 1280x800 px (16:10) | Listado tablet (opcional) |
