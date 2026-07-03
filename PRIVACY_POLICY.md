# Política de Privacidad - PharmaPack Inspect

**Última actualización: Julio 2026**

## 1. Información que recopilamos

PharmaPack Inspect almacena localmente en el dispositivo:

- **Datos de usuario**: nombre de usuario, correo electrónico y contraseña (hash SHA-256)
- **Datos de inspección**: fotos de empaques, resultados de análisis (dimensiones, defectos, color, sello, código de barras), datos del medicamento (nombre, ingrediente activo, dosis, fabricante, lote, fecha de vencimiento, GTIN, registro sanitario, condiciones de almacenamiento)
- **Preferencias de la app**: tema (claro/oscuro), PIN de bloqueo, estado del tutorial

## 2. Almacenamiento

Todos los datos se almacenan **exclusivamente en el dispositivo del usuario** mediante SQLite local. No se envía ninguna información a servidores externos, APIs o servicios de terceros.

## 3. Permisos

La app solicita los siguientes permisos:
- **Cámara**: para capturar fotos de empaques farmacéuticos
- **Almacenamiento/Galería**: para importar fotos existentes
- **Autenticación biométrica**: para bloqueo opcional con huella digital

## 4. Seguridad

- Las contraseñas se almacenan con hash SHA-256
- El PIN de bloqueo se almacena en texto plano cifrado por el sistema de almacenamiento seguro del dispositivo
- No se comparten datos con terceros

## 5. Control del usuario

El usuario puede:
- Eliminar su cuenta y todos sus datos desde Ajustes > Eliminar cuenta
- Exportar reportes de inspección individuales
- Desactivar el bloqueo con PIN en cualquier momento

## 6. Cambios

Esta política puede actualizarse. Los cambios se notificarán en la siguiente versión de la app.

## 7. Contacto

Para preguntas sobre privacidad, contacta al desarrollador a través del repositorio del proyecto.
