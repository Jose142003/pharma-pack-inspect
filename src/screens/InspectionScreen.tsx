import { useState, useRef, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  ScrollView,
  SafeAreaView,
  Linking,
  Alert,
  TextInput,
  Image,
  FlatList,
  Modal,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import {
  CameraView,
  CameraType,
  useCameraPermissions,
  BarcodeScanningResult,
} from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { Paths, File, readAsStringAsync, EncodingType } from 'expo-file-system';
import { MaterialIcons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { useIndustry } from '../context/IndustryContext';
import { useAuth } from '../context/AuthContext';
import { saveInspection, lookupProduct, saveProduct } from '../database';
import type { StoredProduct } from '../database';
import { ResultCard } from '../components/ResultCard';
import { analyzeImage, InspectionResult } from '../utils/imageAnalysis';
import { recognizeTextMultiPhoto, parseUserInput } from '../utils/ocr';
import { getSubjectLabels } from '../utils/analysisEngine';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../types/navigation';

type Props = {
  navigation: NativeStackNavigationProp<RootStackParamList>;
};

interface PhotoEntry {
  uri: string;
  width: number;
  height: number;
  base64?: string;
  localPath?: string;
  sideLabel: string;
  result?: InspectionResult;
}

const SIDE_LABELS = ['Frente', 'Posterior', 'Lateral Izq.', 'Lateral Der.'];

function mergeDetectedColors(colorArrays: import('../utils/analysisEngine').DetectedColor[][]): import('../utils/analysisEngine').DetectedColor[] {
  const merged = new Map<string, { name: string; hex: string; percentage: number; r: number; g: number; b: number; count: number }>();
  for (const colors of colorArrays) {
    for (const c of colors) {
      const existing = merged.get(c.hex);
      if (existing) {
        existing.percentage += c.percentage;
        existing.count++;
      } else {
        merged.set(c.hex, { ...c, count: 1 });
      }
    }
  }
  return Array.from(merged.values())
    .map(c => ({ ...c, percentage: Math.round((c.percentage / Math.max(1, c.count)) * 10) / 10 }))
    .sort((a, b) => b.percentage - a.percentage)
    .slice(0, 10);
}

function aggregateResults(photos: PhotoEntry[], industry: { detectionLabel: string; possibleDetectionLabel: string; notDetectionLabel: string }): InspectionResult | null {
  const results = photos.map(p => p.result).filter(Boolean) as InspectionResult[];
  if (results.length === 0) return null;

  const severity = (s: string) => s === 'error' ? 3 : s === 'warning' ? 2 : 1;
  const allDefectTypes: string[] = [];
  let totalDefects = 0;

  for (const r of results) {
    totalDefects += r.defects.defectCount;
    for (const dt of r.defects.defectTypes) {
      if (!allDefectTypes.includes(dt)) allDefectTypes.push(dt);
    }
  }

  const worstSubject = results.map(r => r.subjectType.status).reduce((a, s) => severity(a) >= severity(s) ? a : s);
  const avgConfidence = Math.round(results.reduce((sum, r) => sum + r.subjectType.confidence, 0) / results.length);
  const totalTextRegions = results.reduce((sum, r) => sum + r.subjectType.textRegionCount, 0);

  const aggregated: InspectionResult = {
    dimensions: {
      estimatedWidth: Math.max(...results.map(r => r.dimensions.estimatedWidth)),
      estimatedHeight: Math.max(...results.map(r => r.dimensions.estimatedHeight)),
      unit: 'cm (aprox)',
      status: results.map(r => r.dimensions.status).reduce((a, s) => severity(a) >= severity(s) ? a : s),
    },
    defects: {
      hasDefects: results.some(r => r.defects.hasDefects),
      defectCount: totalDefects,
      defectTypes: allDefectTypes,
      status: results.map(r => r.defects.status).reduce((a, s) => severity(a) >= severity(s) ? a : s),
    },
    color: {
      dominantColor: results.map(r => r.color.dominantColor).filter((v, i, a) => a.indexOf(v) === i).join(', '),
      dominantColorHex: results[0]?.color.dominantColorHex ?? '#000000',
      detectedColors: mergeDetectedColors(results.map(r => r.color.detectedColors)),
      colorConsistency: +(results.reduce((sum, r) => sum + r.color.colorConsistency, 0) / results.length).toFixed(2),
      isMulticolor: results.some(r => r.color.isMulticolor),
      status: results.map(r => r.color.status).reduce((a, s) => severity(a) >= severity(s) ? a : s),
    },
    seal: {
      sealIntact: results.every(r => r.seal.sealIntact),
      confidence: +(results.reduce((sum, r) => sum + r.seal.confidence, 0) / results.length).toFixed(2),
      status: results.map(r => r.seal.status).reduce((a, s) => severity(a) >= severity(s) ? a : s),
    },
    barcode: {
      detected: results.some(r => r.barcode.detected),
      data: results.find(r => r.barcode.detected && r.barcode.data)?.barcode.data ?? null,
      type: results.find(r => r.barcode.detected && r.barcode.type)?.barcode.type ?? null,
      status: results.map(r => r.barcode.status).reduce((a, s) => severity(a) >= severity(s) ? a : s),
    },
    subjectType: {
      isMedication: avgConfidence >= 15,
      confidence: avgConfidence,
      label: totalTextRegions >= 3
        ? industry.detectionLabel
        : worstSubject === 'error'
          ? industry.possibleDetectionLabel
          : industry.detectionLabel,
      hasTextRegions: results.some(r => r.subjectType.hasTextRegions),
      textRegionCount: totalTextRegions,
      status: avgConfidence >= 30 ? 'ok' : avgConfidence >= 15 ? 'warning' : 'error',
    },
    overallStatus: 'ok',
  };

  const allStatuses = [
    aggregated.dimensions.status,
    aggregated.defects.status,
    aggregated.color.status,
    aggregated.seal.status,
    aggregated.barcode.status,
    aggregated.subjectType.status,
  ];
  aggregated.overallStatus = allStatuses.includes('error') ? 'error' : allStatuses.includes('warning') ? 'warning' : 'ok';

  return aggregated;
}

export default function InspectionScreen({ navigation }: Props) {
  const { theme } = useTheme();
  const { user, refreshInspectionCount } = useAuth();
  const { industry } = useIndustry();
  const [facing, setFacing] = useState<CameraType>('back');
  const [flash, setFlash] = useState<'off' | 'on'>('off');
  const [permission, requestPermission] = useCameraPermissions();
  const [photos, setPhotos] = useState<PhotoEntry[]>([]);
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzedResult, setAnalyzedResult] = useState<InspectionResult | null>(null);
  const [savedInspectionId, setSavedInspectionId] = useState<number | null>(null);
  const [showMedFields, setShowMedFields] = useState(false);
  const barcodeData = useRef<BarcodeScanningResult | null>(null);
  const foundProductRef = useRef<StoredProduct | null>(null);

  const extraFieldPlaceholder = (key: string): string => {
    const field = industry.extraFields.find((f) => f.key === key);
    return field?.placeholder ?? key;
  };
  const [barcodeFeedback, setBarcodeFeedback] = useState<string | null>(null);
  const [foundProduct, setFoundProduct] = useState<StoredProduct | null>(null);
  const [showTextInput, setShowTextInput] = useState(false);
  const [rawTextInput, setRawTextInput] = useState('');
  const cameraRef = useRef<CameraView>(null);
  const [batchNumber, setBatchNumber] = useState('');
  const [productName, setProductName] = useState('');
  const [notes, setNotes] = useState('');
  const [dosageStrength, setDosageStrength] = useState('');
  const [dosageForm, setDosageForm] = useState('');
  const [activeIngredient, setActiveIngredient] = useState('');
  const [manufacturer, setManufacturer] = useState('');
  const [expirationDate, setExpirationDate] = useState('');
  const [gtin, setGtin] = useState('');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [storageConditions, setStorageConditions] = useState('');
  const [netWeight, setNetWeight] = useState('');
  const [volume, setVolume] = useState('');
  const [showUrlModal, setShowUrlModal] = useState(false);
  const [urlInput, setUrlInput] = useState('');
  const [downloading, setDownloading] = useState(false);
  const photoCount = photos.length;
  const s = useMemo(() => makeStyles(theme), [theme]);

  async function copyToPermanent(uri: string): Promise<string> {
    const ext = uri.split('.').pop() || 'jpg';
    const filename = `inspect_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.${ext}`;
    const destFile = new File(Paths.document, filename);
    const srcFile = new File(uri);
    await srcFile.copy(destFile);
    return destFile.uri;
  }

  const takePhoto = useCallback(async () => {
    if (!cameraRef.current) return;
    try {
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.8,
        base64: true,
      });
      if (!photo) return;

      let localPath: string | undefined;
      try {
        localPath = await copyToPermanent(photo.uri);
      } catch {
        console.warn('No se pudo copiar imagen a almacenamiento permanente');
        Alert.alert('Advertencia', 'La foto se guardará temporalmente. El almacenamiento permanente no está disponible.');
      }

      const newPhoto: PhotoEntry = {
        uri: localPath || photo.uri,
        width: photo.width,
        height: photo.height,
        base64: photo.base64,
        localPath,
        sideLabel: SIDE_LABELS[photos.length] || `Foto ${photos.length + 1}`,
      };

      setPhotos(prev => [...prev, newPhoto]);
    } catch (error) {
      console.error('Error al tomar foto:', error);
      Alert.alert('Error', 'No se pudo tomar la foto. Verifica los permisos de la cámara.');
    }
  }, [photos.length]);

  const pickFromGallery = useCallback(async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permiso requerido', 'Necesitamos acceso a la galería.');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.8,
        base64: true,
      });

      if (result.canceled || !result.assets[0]) return;
      const asset = result.assets[0];

      let localPath: string | undefined;
      try {
        localPath = await copyToPermanent(asset.uri);
      } catch {
        console.warn('No se pudo copiar imagen');
      }

      const newPhoto: PhotoEntry = {
        uri: localPath || asset.uri,
        width: asset.width || 0,
        height: asset.height || 0,
        base64: asset.base64 || undefined,
        localPath,
        sideLabel: SIDE_LABELS[photos.length] || `Foto ${photos.length + 1}`,
      };

      setPhotos(prev => [...prev, newPhoto]);
    } catch (error) {
      console.error('Error al importar:', error);
      Alert.alert('Error', 'No se pudo importar la imagen.');
    }
  }, [photos.length]);

  const pickFromUrl = useCallback(async () => {
    let url = urlInput.trim();
    if (!url) { Alert.alert('Error', 'Pega una URL válida'); return; }
    if (!url.startsWith('http://') && !url.startsWith('https://')) {
      Alert.alert('Error', 'La URL debe comenzar con http:// o https://');
      return;
    }

    setDownloading(true);
    try {
      const response = await fetch(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
          'Accept': 'image/*, application/octet-stream, */*',
        },
        redirect: 'follow',
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);

      const buffer = await response.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      if (bytes.length < 100) throw new Error('Archivo demasiado pequeño o no es imagen');

      const tmpFile = new File(Paths.cache, `url_img_${Date.now()}.jpg`);
      await tmpFile.write(bytes);

      const manipulated = await manipulateAsync(
        tmpFile.uri,
        [{ resize: { width: 800 } }],
        { compress: 0.85, format: SaveFormat.JPEG, base64: true }
      );

      let localPath: string | undefined;
      try {
        localPath = await copyToPermanent(manipulated.uri);
      } catch {
        console.warn('No se pudo copiar imagen URL');
      }

      const newPhoto: PhotoEntry = {
        uri: localPath || manipulated.uri,
        width: manipulated.width,
        height: manipulated.height,
        base64: manipulated.base64 || undefined,
        localPath,
        sideLabel: SIDE_LABELS[photos.length] || `Foto ${photos.length + 1}`,
      };

      setPhotos(prev => [...prev, newPhoto]);
      setShowUrlModal(false);
      setUrlInput('');
    } catch (error) {
      console.error('Error descargando imagen:', error);
      const msg = error instanceof Error ? error.message : String(error);
      Alert.alert('Error', `No se pudo descargar la imagen.\n${msg}`);
    } finally {
      setDownloading(false);
    }
  }, [urlInput, photos.length]);

  const removePhoto = useCallback((index: number) => {
    setPhotos(prev => prev.filter((_, i) => i !== index));
  }, []);

  const runAnalysis = useCallback(async () => {
    if (photos.length === 0) return;
    setAnalyzing(true);
    setAnalyzedResult(null);

    try {
      const updatedPhotos = [...photos];
      const labels = getSubjectLabels(industry.id);
      const results = await Promise.all(
        updatedPhotos.map(p => analyzeImage(p.uri, p.width, p.height, p.base64, labels, industry.id))
      );
      for (let i = 0; i < updatedPhotos.length; i++) {
        updatedPhotos[i] = { ...updatedPhotos[i], result: results[i] };
      }

      setPhotos(updatedPhotos);
      const aggregated = aggregateResults(updatedPhotos, industry);

      let finalResult = aggregated;
      if (finalResult && barcodeData.current) {
        finalResult = {
          ...finalResult,
          barcode: {
            ...finalResult.barcode,
            detected: true,
            data: barcodeData.current.data,
            type: barcodeData.current.type,
            status: 'ok',
          },
        };
      }

      if (finalResult && foundProductRef.current) {
        finalResult = {
          ...finalResult,
          subjectType: {
            ...finalResult.subjectType,
            isMedication: true,
            status: 'ok',
            label: industry.detectionLabel,
          },
        };
        const fp = foundProductRef.current;
        if (!productName && fp.product_name) setProductName(fp.product_name);
        if (!manufacturer && fp.manufacturer) setManufacturer(fp.manufacturer);
        if (!activeIngredient && fp.active_ingredient) setActiveIngredient(fp.active_ingredient);
        if (!dosageStrength && fp.dosage_strength) setDosageStrength(fp.dosage_strength);
        if (!dosageForm && fp.dosage_form) setDosageForm(fp.dosage_form);
        if (!gtin && fp.gtin) setGtin(fp.gtin);
        if (!registrationNumber && fp.registration_number) setRegistrationNumber(fp.registration_number);
        if (!storageConditions && fp.storage_conditions) setStorageConditions(fp.storage_conditions);
        if (!netWeight && fp.net_weight) setNetWeight(fp.net_weight);
        if (!volume && fp.volume) setVolume(fp.volume);
      }

      if (finalResult && barcodeData.current && !gtin) {
        setGtin(barcodeData.current.data);
      }

      try {
        const ocrResult = await recognizeTextMultiPhoto(updatedPhotos);
        if (ocrResult) {
          if (ocrResult.productName) setProductName(ocrResult.productName);
          if (ocrResult.activeIngredient) setActiveIngredient(ocrResult.activeIngredient);
          if (ocrResult.dosageStrength) setDosageStrength(ocrResult.dosageStrength);
          if (ocrResult.dosageForm) setDosageForm(ocrResult.dosageForm);
          if (ocrResult.manufacturer) setManufacturer(ocrResult.manufacturer);
          if (ocrResult.batchNumber) setBatchNumber(ocrResult.batchNumber);
          if (ocrResult.expirationDate) setExpirationDate(ocrResult.expirationDate);
          if (ocrResult.registrationNumber) setRegistrationNumber(ocrResult.registrationNumber);
          if (ocrResult.gtin) setGtin(ocrResult.gtin);
          if (ocrResult.volume) setVolume(ocrResult.volume);
          if (ocrResult.netWeight) setNetWeight(ocrResult.netWeight);
          if (ocrResult.storageConditions) setStorageConditions(ocrResult.storageConditions);
        }
      } catch {}

      setAnalyzedResult(finalResult);

      if (!productName && !batchNumber && !manufacturer) {
        setTimeout(() => {
          Alert.alert(
            'Extraer datos del empaque',
            '¿Quieres pegar el texto del empaque para completar los datos del producto automáticamente?',
            [
              { text: 'Ahora no', style: 'cancel' },
              { text: 'Sí, extraer texto', onPress: () => setShowTextInput(true) },
            ]
          );
        }, 800);
      }
    } catch (e) {
      console.error('Error en análisis:', e);
      Alert.alert('Error', 'No se pudo completar el análisis');
    } finally {
      setAnalyzing(false);
    }
  }, [photos, industry, productName, batchNumber, manufacturer, activeIngredient, dosageStrength, dosageForm, gtin, registrationNumber, storageConditions, netWeight, volume, barcodeData, foundProductRef]);

  const handleSaveInspection = useCallback(async () => {
    if (!user || !analyzedResult || photos.length === 0) {
      if (!user) Alert.alert('Error', 'No hay sesión activa');
      else if (!analyzedResult) Alert.alert('Error', 'Primero debes analizar la imagen');
      else if (photos.length === 0) Alert.alert('Error', 'Debes tomar al menos una foto');
      return;
    }
    try {
      const allUris = photos.map(p => p.uri);
      const id = await saveInspection(
        user.id,
        photos[0].uri,
        photos[0].width || 480,
        photos[0].height || 640,
        analyzedResult,
        {
          imageLocalPath: photos[0].localPath,
          imageUris: allUris,
          batchNumber: batchNumber || undefined,
          productName: productName || undefined,
          notes: notes || undefined,
          dosageStrength: dosageStrength || undefined,
          dosageForm: dosageForm || undefined,
          activeIngredient: activeIngredient || undefined,
          manufacturer: manufacturer || undefined,
          expirationDate: expirationDate || undefined,
          gtin: gtin || undefined,
          registrationNumber: registrationNumber || undefined,
          storageConditions: storageConditions || undefined,
          netWeight: netWeight || undefined,
          volume: volume || undefined,
        }
      );
      setSavedInspectionId(id);
      refreshInspectionCount().catch(() => {});
      Alert.alert('Guardado', 'Inspección guardada correctamente');
    } catch (e: any) {
      console.error('Error guardando inspección:', e?.message || e);
      Alert.alert('Error', `No se pudo guardar: ${e?.message || 'error desconocido'}`);
    }
  }, [user, analyzedResult, photos, batchNumber, productName, notes, dosageStrength, dosageForm, activeIngredient, manufacturer, expirationDate, gtin, registrationNumber, storageConditions, netWeight, volume, refreshInspectionCount]);

  const handleSaveToCatalog = useCallback(async () => {
    const barcode = barcodeData.current?.data;
    if (!barcode) return;
    if (!productName.trim()) {
      Alert.alert('Error', 'Debes ingresar al menos el nombre del producto');
      return;
    }
    try {
      await saveProduct(barcode, {
        product_name: productName.trim(),
        manufacturer: manufacturer.trim() || undefined,
        active_ingredient: activeIngredient.trim() || undefined,
        dosage_strength: dosageStrength.trim() || undefined,
        dosage_form: dosageForm.trim() || undefined,
        gtin: gtin.trim() || undefined,
        registration_number: registrationNumber.trim() || undefined,
        storage_conditions: storageConditions.trim() || undefined,
        net_weight: netWeight.trim() || undefined,
        volume: volume.trim() || undefined,
        industry: industry.id,
      });
      foundProductRef.current = {
        barcode,
        product_name: productName.trim(),
        manufacturer: manufacturer.trim() || null,
        active_ingredient: activeIngredient.trim() || null,
        dosage_strength: dosageStrength.trim() || null,
        dosage_form: dosageForm.trim() || null,
        gtin: gtin.trim() || null,
        registration_number: registrationNumber.trim() || null,
        storage_conditions: storageConditions.trim() || null,
        net_weight: netWeight.trim() || null,
        volume: volume.trim() || null,
        industry: industry.id,
        created_at: Date.now(),
      };
      setFoundProduct(foundProductRef.current);
      Alert.alert('Guardado', 'Producto agregado al catálogo');
    } catch {
      Alert.alert('Error', 'No se pudo guardar el producto');
    }
  }, [barcodeData, productName, manufacturer, activeIngredient, dosageStrength, dosageForm, gtin, registrationNumber, storageConditions, netWeight, volume, industry]);

  const resetInspection = useCallback(() => {
    setPhotos([]);
    setAnalyzedResult(null);
    setSavedInspectionId(null);
    barcodeData.current = null;
    foundProductRef.current = null;
    setFoundProduct(null);
    setBarcodeFeedback(null);
  }, []);

  const handleBarcodeScanned = useCallback((result: BarcodeScanningResult) => {
    if (!barcodeData.current) {
      barcodeData.current = result;
      setBarcodeFeedback(`✓ ${result.type} detectado - toca para re-escanear`);
      setGtin(result.data);

      lookupProduct(result.data).then((product) => {
        if (product) {
          foundProductRef.current = product;
          setFoundProduct(product);
          setProductName(product.product_name);
          setManufacturer(product.manufacturer ?? '');
          setActiveIngredient(product.active_ingredient ?? '');
          setDosageStrength(product.dosage_strength ?? '');
          setDosageForm(product.dosage_form ?? '');
          setGtin(product.gtin ?? '');
          setRegistrationNumber(product.registration_number ?? '');
          setStorageConditions(product.storage_conditions ?? '');
        }
      }).catch(() => {});
    }
  }, []);

  const resetBarcode = useCallback(() => {
    barcodeData.current = null;
    foundProductRef.current = null;
    setFoundProduct(null);
    setBarcodeFeedback(null);
  }, []);

  const handleExtractFromText = useCallback(() => {
    if (!rawTextInput.trim()) {
      Alert.alert('Sin datos', 'Pega o escribe el texto del empaque para extraer los datos.');
      return;
    }
    const extracted = parseUserInput(rawTextInput, industry.id);
    if (extracted.productName) setProductName(extracted.productName);
    if (extracted.manufacturer) setManufacturer(extracted.manufacturer);
    if (extracted.batchNumber) setBatchNumber(extracted.batchNumber);
    if (extracted.expirationDate) setExpirationDate(extracted.expirationDate);
    if (extracted.gtin) setGtin(extracted.gtin);
    if ('activeIngredient' in extracted && extracted.activeIngredient) setActiveIngredient(extracted.activeIngredient as string);
    if ('dosageStrength' in extracted && extracted.dosageStrength) setDosageStrength(extracted.dosageStrength as string);
    if ('registrationNumber' in extracted && extracted.registrationNumber) setRegistrationNumber(extracted.registrationNumber as string);
    if ('dosageForm' in extracted && extracted.dosageForm) setDosageForm(extracted.dosageForm as string);
    if ('storageConditions' in extracted && extracted.storageConditions) setStorageConditions(extracted.storageConditions as string);
    if ('netWeight' in extracted && extracted.netWeight) setNetWeight(extracted.netWeight as string);
    if ('volume' in extracted && extracted.volume) setVolume(extracted.volume as string);
    setShowTextInput(false);
    setRawTextInput('');
    Alert.alert('Datos extraidos', 'Se completaron los campos disponibles con la informacion del empaque.');
  }, [rawTextInput, industry.id]);

  const toggleCameraFacing = useCallback(() => {
    setFacing((current) => (current === 'back' ? 'front' : 'back'));
  }, []);

  const toggleFlash = useCallback(() => {
    setFlash((current) => (current === 'off' ? 'on' : 'off'));
  }, []);

  if (!permission) return null;

  if (!permission.granted) {
    return (
      <SafeAreaView style={[s.container, { backgroundColor: theme.background }]}>
        <View style={s.permissionContainer}>
          <MaterialIcons name="camera-alt" size={64} color={theme.textSecondary} />
          <Text style={[s.permissionTitle, { color: theme.text }]}>
            Permiso de Cámara Requerido
          </Text>
          <Text style={[s.permissionText, { color: theme.textSecondary }]}>
            Necesitamos acceso a la cámara para inspeccionar empaques.
          </Text>
          {permission.canAskAgain ? (
            <TouchableOpacity style={s.permissionButton} onPress={requestPermission}>
              <Text style={s.permissionButtonText}>Conceder Permiso</Text>
            </TouchableOpacity>
          ) : (
            <>
              <Text style={[s.permissionText, { color: theme.error, marginTop: 12 }]}>
                Permiso denegado permanentemente.
              </Text>
              <TouchableOpacity style={s.permissionButton} onPress={() => Linking.openSettings()}>
                <Text style={s.permissionButtonText}>Abrir Ajustes</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </SafeAreaView>
    );
  }

  const allAnalysisError = analyzedResult
    ? [analyzedResult.dimensions, analyzedResult.defects, analyzedResult.color, analyzedResult.seal]
        .filter(m => m.status === 'error').length >= 3
    : false;

  if (analyzedResult) {
    const statusColor =
      analyzedResult.overallStatus === 'ok'
        ? theme.success
        : analyzedResult.overallStatus === 'warning'
          ? theme.warning
          : theme.error;

    return (
      <SafeAreaView style={s.container}>
        <View style={s.header}>
          <TouchableOpacity onPress={() => navigation.goBack()}>
            <MaterialIcons name="arrow-back" size={24} color={theme.text} />
          </TouchableOpacity>
          <View style={s.headerCenter}>
            <Text style={s.headerTitle}>{industry.brandName}</Text>
            <Text style={s.headerSubtitle}>Resultado de Inspección</Text>
          </View>
        </View>

        <ScrollView style={s.resultsContainer} keyboardShouldPersistTaps="handled">
          <View style={[s.statusBanner, { backgroundColor: statusColor }]}>
            <MaterialIcons
              name={analyzedResult.overallStatus === 'ok' ? 'check-circle' : analyzedResult.overallStatus === 'warning' ? 'warning' : 'cancel'}
              size={32} color="#fff"
            />
            <Text style={s.statusText}>
              {analyzedResult.overallStatus === 'ok' ? 'Empaque Aprobado' : analyzedResult.overallStatus === 'warning' ? 'Requiere Revisión' : 'Empaque Rechazado'}
            </Text>
          </View>

          <Text style={s.photoCountLabel}>
            {photos.length} foto{photos.length !== 1 ? 's' : ''} analizada{photos.length !== 1 ? 's' : ''}
          </Text>

          {allAnalysisError && (
            <View style={[s.statusBanner, { backgroundColor: theme.warning, marginBottom: 12 }]}>
              <MaterialIcons name="info" size={24} color="#fff" />
              <Text style={[s.statusText, { fontSize: 14 }]}>
                No se pudo verificar el empaque correctamente. Asegúrate de que las fotos muestren claramente el producto.
              </Text>
            </View>
          )}

          <View style={s.thumbnailsRow}>
            {photos.map((p, i) => (
              <View key={i} style={s.thumbnailWrap}>
                <Image source={{ uri: p.uri }} style={s.thumbnail as any} />
                <Text style={s.thumbnailLabel}>{p.sideLabel}</Text>
              </View>
            ))}
          </View>

          {(productName || batchNumber || activeIngredient || dosageStrength || manufacturer) && (
            <View style={s.metaSummary}>
              {productName ? <Text style={s.metaSummaryText}>Producto: {productName}</Text> : null}
              {activeIngredient ? <Text style={s.metaSummaryText}>Ingrediente: {activeIngredient}</Text> : null}
              {dosageStrength ? <Text style={s.metaSummaryText}>Dosis: {dosageStrength}</Text> : null}
              {manufacturer ? <Text style={s.metaSummaryText}>Fabricante: {manufacturer}</Text> : null}
              {batchNumber ? <Text style={s.metaSummaryText}>Lote: {batchNumber}</Text> : null}
            </View>
          )}

          <ResultCard title="Dimensiones" status={analyzedResult.dimensions.status}>
            <Text style={s.resultText}>Ancho: {analyzedResult.dimensions.estimatedWidth} cm</Text>
            <Text style={s.resultText}>Alto: {analyzedResult.dimensions.estimatedHeight} cm</Text>
          </ResultCard>

          <ResultCard title="Defectos Visuales" status={analyzedResult.defects.status}>
            {analyzedResult.defects.hasDefects ? (
              <Text style={s.resultText}>
                Se detectaron {analyzedResult.defects.defectCount} defecto(s): {analyzedResult.defects.defectTypes.join(', ')}
              </Text>
            ) : (
              <Text style={s.resultText}>No se detectaron defectos visibles</Text>
            )}
          </ResultCard>

          <ResultCard title="Color y Etiquetado" status={analyzedResult.color.status}>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
              <View style={{ width: 18, height: 18, borderRadius: 4, backgroundColor: analyzedResult.color.dominantColorHex, borderWidth: 1, borderColor: theme.border, marginRight: 8 }} />
              <Text style={s.resultText}>Color dominante: {analyzedResult.color.dominantColor} ({analyzedResult.color.dominantColorHex})</Text>
            </View>
            <Text style={s.resultText}>Consistencia: {(analyzedResult.color.colorConsistency * 100).toFixed(0)}%</Text>
            {analyzedResult.color.isMulticolor ? (
              <Text style={[s.resultText, { color: theme.primary, fontWeight: '600', marginTop: 4 }]}>Empaque multicolor detectado</Text>
            ) : null}
            {analyzedResult.color.detectedColors.length > 0 ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 6, gap: 6 }}>
                {analyzedResult.color.detectedColors.map((c, i) => (
                  <View key={i} style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: theme.surface, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4, borderWidth: 1, borderColor: theme.border }}>
                    <View style={{ width: 14, height: 14, borderRadius: 3, backgroundColor: c.hex, marginRight: 5, borderWidth: 0.5, borderColor: theme.border }} />
                    <Text style={{ fontSize: 11, color: theme.text }}>{c.name} {c.percentage}%</Text>
                  </View>
                ))}
              </View>
            ) : null}
          </ResultCard>

          <ResultCard title="Integridad del Sello" status={analyzedResult.seal.status}>
            <Text style={s.resultText}>Sello: {analyzedResult.seal.sealIntact ? 'Intacto ✓' : 'Posible daño ✗'}</Text>
            <Text style={s.resultText}>Confianza: {(analyzedResult.seal.confidence * 100).toFixed(0)}%</Text>
          </ResultCard>

          <ResultCard title="Código de Barras" status={analyzedResult.barcode.status}>
            {analyzedResult.barcode.detected ? (
              <Text style={s.resultText}>Tipo: {analyzedResult.barcode.type ?? 'N/A'} - Dato: {analyzedResult.barcode.data ?? 'N/A'}</Text>
            ) : (
              <Text style={s.resultText}>No se detectó código de barras</Text>
            )}
          </ResultCard>

          <ResultCard title="Tipo de Sujeto" status={analyzedResult.subjectType.status}>
            <Text style={s.resultText}>{analyzedResult.subjectType.label}</Text>
            <Text style={s.resultText}>Confianza: {analyzedResult.subjectType.confidence}%</Text>
            {analyzedResult.subjectType.textRegionCount > 0 && (
              <Text style={s.resultText}>
                {analyzedResult.subjectType.textRegionCount} área(s) con texto detectada(s)
              </Text>
            )}
          </ResultCard>

          {barcodeData.current && !foundProduct && productName.trim() && (
            <TouchableOpacity style={s.catalogButton} onPress={handleSaveToCatalog} activeOpacity={0.7}>
              <MaterialIcons name="bookmark-add" size={20} color={theme.primary} />
              <Text style={s.catalogButtonText}>Guardar en catálogo</Text>
            </TouchableOpacity>
          )}

          {barcodeData.current && foundProduct && (
            <View style={s.catalogBadge}>
              <MaterialIcons name="check-circle" size={16} color={theme.success} />
              <Text style={s.catalogBadgeText}>En catálogo</Text>
            </View>
          )}

          {!savedInspectionId ? (
            <TouchableOpacity style={s.saveButton} onPress={handleSaveInspection} activeOpacity={0.7}>
              <MaterialIcons name="save" size={20} color="#fff" />
              <Text style={s.saveButtonText}>Guardar Inspección</Text>
            </TouchableOpacity>
          ) : (
            <View style={[s.saveButton, { backgroundColor: theme.success }]}>
              <MaterialIcons name="check-circle" size={20} color="#fff" />
              <Text style={s.saveButtonText}>Guardado ✓</Text>
            </View>
          )}
          <TouchableOpacity style={s.newInspectionButton} onPress={resetInspection} activeOpacity={0.7}>
            <MaterialIcons name="camera-alt" size={20} color="#fff" />
            <Text style={s.newInspectionText}>Nueva Inspección</Text>
          </TouchableOpacity>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <>
    <SafeAreaView style={[s.container, { backgroundColor: '#000' }]}>
      <View style={s.header}>
        <TouchableOpacity onPress={() => photos.length > 0 ? resetInspection() : navigation.goBack()}>
          <MaterialIcons name="arrow-back" size={24} color={theme.text} />
        </TouchableOpacity>
        <View style={s.headerCenter}>
          <Text style={s.headerTitle}>{industry.brandName}</Text>
          <Text style={s.headerSubtitle}>Fotos del empaque</Text>
        </View>
        <TouchableOpacity onPress={() => navigation.navigate('Settings')}>
          <MaterialIcons name="settings" size={24} color={theme.textSecondary} />
        </TouchableOpacity>
      </View>

      <View style={s.stepsIndicator}>
        {SIDE_LABELS.slice(0, 4).map((label, i) => (
          <View key={i} style={[s.stepDot, i < photoCount && s.stepDotActive, i === photoCount && s.stepDotCurrent]}>
            <Text style={[s.stepDotText, (i < photoCount || i === photoCount) && s.stepDotTextActive]}>
              {i < photoCount ? '✓' : i + 1}
            </Text>
          </View>
        ))}
        <Text style={s.stepsLabel}>
          {photoCount < 4
            ? `Foto ${photoCount + 1} de 4 - ${SIDE_LABELS[photoCount] || ''}`
            : 'Todas las fotos tomadas'}
        </Text>
      </View>

      {photos.length > 0 && (
        <FlatList
          horizontal
          data={photos}
          keyExtractor={(_, i) => String(i)}
          style={s.thumbnailsStrip}
          contentContainerStyle={s.thumbnailsStripContent}
          renderItem={({ item, index }) => (
            <View style={s.stripThumbWrap}>
              <Image source={{ uri: item.uri }} style={s.stripThumb as any} />
              <TouchableOpacity style={s.stripRemove} onPress={() => removePhoto(index)}>
                <MaterialIcons name="close" size={14} color="#fff" />
              </TouchableOpacity>
              <Text style={s.stripLabel}>{item.sideLabel}</Text>
            </View>
          )}
        />
      )}

      <TouchableOpacity style={s.medToggle} onPress={() => setShowMedFields(!showMedFields)}>
        <MaterialIcons name={showMedFields ? 'expand-less' : 'expand-more'} size={20} color={theme.primary} />
        <Text style={s.medToggleText}>Datos del {industry.productLabel.toLowerCase()}</Text>
        <Text style={s.medToggleHint}>
          {showMedFields ? 'ocultar' : productName || batchNumber ? '✓ datos ingresados' : 'opcional'}
        </Text>
      </TouchableOpacity>

      {showMedFields && (
        <ScrollView style={s.medFieldsPanel} keyboardShouldPersistTaps="handled" nestedScrollEnabled>
          <TouchableOpacity style={s.extractButton} onPress={() => setShowTextInput(true)}>
            <MaterialIcons name="document-scanner" size={18} color={theme.primary} />
            <Text style={s.extractButtonText}>Extraer datos del texto del empaque</Text>
          </TouchableOpacity>
          <TextInput style={s.medInput} placeholder="Nombre del producto" placeholderTextColor={theme.textSecondary} value={productName} onChangeText={setProductName} />
          <TextInput style={s.medInput} placeholder={extraFieldPlaceholder('activeIngredient')} placeholderTextColor={theme.textSecondary} value={activeIngredient} onChangeText={setActiveIngredient} />
          <View style={s.medRow}>
            <TextInput style={[s.medInput, s.medInputHalf]} placeholder={extraFieldPlaceholder('dosageStrength')} placeholderTextColor={theme.textSecondary} value={dosageStrength} onChangeText={setDosageStrength} />
            <TextInput style={[s.medInput, s.medInputHalf]} placeholder={extraFieldPlaceholder('dosageForm')} placeholderTextColor={theme.textSecondary} value={dosageForm} onChangeText={setDosageForm} />
          </View>
          <TextInput style={s.medInput} placeholder="Número de lote" placeholderTextColor={theme.textSecondary} value={batchNumber} onChangeText={setBatchNumber} />
          <TextInput style={s.medInput} placeholder={extraFieldPlaceholder('manufacturer')} placeholderTextColor={theme.textSecondary} value={manufacturer} onChangeText={setManufacturer} />
          <View style={s.medRow}>
            <TextInput style={[s.medInput, s.medInputHalf]} placeholder={extraFieldPlaceholder('expirationDate')} placeholderTextColor={theme.textSecondary} value={expirationDate} onChangeText={setExpirationDate} />
            <TextInput style={[s.medInput, s.medInputHalf]} placeholder={extraFieldPlaceholder('gtin')} placeholderTextColor={theme.textSecondary} value={gtin} onChangeText={setGtin} />
          </View>
          <TextInput style={s.medInput} placeholder={extraFieldPlaceholder('registrationNumber')} placeholderTextColor={theme.textSecondary} value={registrationNumber} onChangeText={setRegistrationNumber} />
          <TextInput style={s.medInput} placeholder={extraFieldPlaceholder('storageConditions')} placeholderTextColor={theme.textSecondary} value={storageConditions} onChangeText={setStorageConditions} />
          <View style={s.medRow}>
            <TextInput style={[s.medInput, s.medInputHalf]} placeholder={extraFieldPlaceholder('netWeight') || 'Peso / Contenido neto'} placeholderTextColor={theme.textSecondary} value={netWeight} onChangeText={setNetWeight} />
            <TextInput style={[s.medInput, s.medInputHalf]} placeholder={extraFieldPlaceholder('volume') || 'Volumen (ml, L, oz)'} placeholderTextColor={theme.textSecondary} value={volume} onChangeText={setVolume} />
          </View>
          <TextInput style={[s.medInput, s.medInputMultiline]} placeholder="Notas (opcional)" placeholderTextColor={theme.textSecondary} value={notes} onChangeText={setNotes} multiline numberOfLines={2} />
        </ScrollView>
      )}

      {showTextInput && (
        <View style={s.textExtractOverlay}>
          <View style={s.textExtractModal}>
            <View style={s.textExtractHeader}>
              <MaterialIcons name="document-scanner" size={24} color={theme.primary} />
              <Text style={[s.textExtractTitle, { color: theme.text }]}>Extraer datos del empaque</Text>
            </View>
            <Text style={[s.textExtractHint, { color: theme.textSecondary }]}>
              Pega o escribe el texto visible en el empaque del producto. La app extraera automaticamente nombre, lote, vencimiento, fabricante y otros datos.
            </Text>
            <TextInput
              style={[s.textExtractInput, { color: theme.text, borderColor: theme.border, backgroundColor: theme.background }]}
              placeholder="Pega aqui el texto del empaque..."
              placeholderTextColor={theme.textSecondary}
              value={rawTextInput}
              onChangeText={setRawTextInput}
              multiline
              numberOfLines={8}
              textAlignVertical="top"
            />
            <View style={s.textExtractButtons}>
              <TouchableOpacity style={[s.textExtractBtn, { backgroundColor: theme.border }]} onPress={() => { setShowTextInput(false); setRawTextInput(''); }}>
                <Text style={[s.textExtractBtnText, { color: theme.text }]}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[s.textExtractBtn, { backgroundColor: theme.primary }]} onPress={handleExtractFromText}>
                <Text style={s.textExtractBtnText}>Extraer datos</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      )}

      <View style={s.cameraContainer}>
        <CameraView
          ref={cameraRef}
          style={s.camera}
          facing={facing}
          flash={flash}
          autofocus="on"
          onBarcodeScanned={handleBarcodeScanned}
          barcodeScannerSettings={{
            barcodeTypes: ['qr', 'ean13', 'ean8', 'code128', 'code39', 'upc_a', 'upc_e', 'pdf417', 'aztec', 'datamatrix'],
          }}
        >
          <View style={s.overlay}>
            <View style={s.scanFrame} />
            <Text style={s.overlayText}>
              {photoCount < 4
                ? `Toma foto del lado: ${SIDE_LABELS[photoCount]}`
                : 'Todas las fotos listas'}
            </Text>
            {barcodeFeedback && (
              <TouchableOpacity style={s.barcodeBadge} onPress={resetBarcode} activeOpacity={0.7}>
                <MaterialIcons name="check-circle" size={16} color="#22C55E" />
                <Text style={s.barcodeBadgeText}>{barcodeFeedback}</Text>
                <MaterialIcons name="refresh" size={14} color="#22C55E" />
              </TouchableOpacity>
            )}
          </View>
        </CameraView>

        <View style={s.controls}>
          {photoCount > 0 && photoCount < 4 && (
            <>
              <TouchableOpacity style={s.controlButton} onPress={pickFromGallery}>
                <MaterialIcons name="photo-library" size={24} color="#fff" />
              </TouchableOpacity>
              <TouchableOpacity style={s.controlButton} onPress={() => setShowUrlModal(true)}>
                <MaterialIcons name="link" size={24} color="#fff" />
              </TouchableOpacity>
            </>
          )}

          {photoCount < 4 ? (
            <TouchableOpacity style={s.captureButton} onPress={takePhoto}>
              <View style={s.captureInner} />
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={[s.analyzeButton, analyzing && { opacity: 0.6 }]}
              onPress={runAnalysis}
              disabled={analyzing}
            >
              {analyzing ? (
                <ActivityIndicator size={24} color="#fff" />
              ) : (
                <>
                  <MaterialIcons name="search" size={24} color="#fff" />
                  <Text style={s.analyzeButtonText}>Analizar</Text>
                </>
              )}
            </TouchableOpacity>
          )}

          {photoCount > 0 && photoCount < 4 && (
            <>
              <TouchableOpacity style={s.controlButton} onPress={toggleFlash}>
                <MaterialIcons name={flash === 'on' ? 'flash-on' : 'flash-off'} size={26} color={flash === 'on' ? '#FFD700' : '#fff'} />
              </TouchableOpacity>
              <TouchableOpacity style={s.controlButton} onPress={toggleCameraFacing}>
                <MaterialIcons name="flip-camera-android" size={28} color="#fff" />
              </TouchableOpacity>
            </>
          )}

          {photoCount === 0 && (
            <>
              <TouchableOpacity style={s.controlButton} onPress={pickFromGallery}>
                <MaterialIcons name="photo-library" size={26} color="#fff" />
              </TouchableOpacity>
              <TouchableOpacity style={s.controlButton} onPress={() => setShowUrlModal(true)}>
                <MaterialIcons name="link" size={26} color="#fff" />
              </TouchableOpacity>
              <TouchableOpacity style={s.controlButton} onPress={toggleFlash}>
                <MaterialIcons name={flash === 'on' ? 'flash-on' : 'flash-off'} size={26} color={flash === 'on' ? '#FFD700' : '#fff'} />
              </TouchableOpacity>
              <TouchableOpacity style={s.controlButton} onPress={toggleCameraFacing}>
                <MaterialIcons name="flip-camera-android" size={28} color="#fff" />
              </TouchableOpacity>
            </>
          )}
        </View>
      </View>

      {photoCount > 0 && photoCount < 4 && (
        <TouchableOpacity style={s.skipAnalyzeButton} onPress={runAnalysis}>
          <Text style={s.skipAnalyzeText}>Analizar con {photoCount} foto{photoCount !== 1 ? 's' : ''}</Text>
        </TouchableOpacity>
      )}

    </SafeAreaView>

    <Modal visible={showUrlModal} transparent animationType="fade" onRequestClose={() => !downloading && setShowUrlModal(false)}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={s.urlModalOverlay}>
        <View style={s.urlModalContent}>
          <View style={s.urlModalHeader}>
            <MaterialIcons name="link" size={24} color={theme.primary} />
            <Text style={[s.urlModalTitle, { color: theme.text }]}>Importar imagen de URL</Text>
          </View>
          <Text style={[s.urlModalHint, { color: theme.textSecondary }]}>
            Pega la URL directa de una imagen (Google, Amazon, etc.). Se descargará automáticamente.
          </Text>
          <TextInput
            style={[s.urlModalInput, { borderColor: theme.border, color: theme.text, backgroundColor: theme.background }]}
            placeholder="https://ejemplo.com/imagen.jpg"
            placeholderTextColor={theme.textSecondary}
            value={urlInput}
            onChangeText={setUrlInput}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            editable={!downloading}
            numberOfLines={2}
          />
          <View style={s.urlModalButtons}>
            <TouchableOpacity
              style={[s.urlModalBtn, { backgroundColor: theme.border }]}
              onPress={() => { setShowUrlModal(false); setUrlInput(''); }}
              disabled={downloading}
            >
              <Text style={[s.urlModalBtnText, { color: theme.text }]}>Cancelar</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[s.urlModalBtn, { backgroundColor: theme.primary, opacity: downloading || !urlInput.trim() ? 0.5 : 1 }]}
              onPress={pickFromUrl}
              disabled={downloading || !urlInput.trim()}
            >
              {downloading ? (
                <ActivityIndicator size={18} color="#fff" />
              ) : (
                <Text style={s.urlModalBtnText}>Importar</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
    </>
  );
}

const makeStyles = (theme: ReturnType<typeof useTheme>['theme']) => StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.background },
  header: {
    paddingHorizontal: 20, paddingTop: 16, paddingBottom: 12,
    backgroundColor: theme.surface, borderBottomWidth: 1, borderBottomColor: theme.border,
    flexDirection: 'row', alignItems: 'center',
  },
  headerCenter: { flex: 1, marginLeft: 8 },
  headerTitle: { fontSize: 22, fontWeight: '700', color: theme.text },
  headerSubtitle: { fontSize: 13, color: theme.textSecondary, marginTop: 2 },
  stepsIndicator: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    paddingVertical: 10, gap: 8, backgroundColor: theme.surface,
  },
  stepDot: {
    width: 28, height: 28, borderRadius: 14,
    backgroundColor: theme.border, justifyContent: 'center', alignItems: 'center',
  },
  stepDotActive: { backgroundColor: theme.success },
  stepDotCurrent: { backgroundColor: theme.primary },
  stepDotText: { fontSize: 12, fontWeight: '700', color: theme.textSecondary },
  stepDotTextActive: { color: '#fff' },
  stepsLabel: { fontSize: 12, color: theme.textSecondary, marginLeft: 4 },
  thumbnailsStrip: { maxHeight: 80, backgroundColor: theme.surface },
  thumbnailsStripContent: { paddingHorizontal: 12, paddingVertical: 8, gap: 8 },
  stripThumbWrap: { position: 'relative', alignItems: 'center' },
  stripThumb: { width: 56, height: 56, borderRadius: 8, backgroundColor: theme.border },
  stripRemove: {
    position: 'absolute', top: -4, right: -4, width: 20, height: 20, borderRadius: 10,
    backgroundColor: theme.error, justifyContent: 'center', alignItems: 'center',
  },
  stripLabel: { fontSize: 9, color: theme.textSecondary, marginTop: 2 },
  medToggle: {
    flexDirection: 'row', alignItems: 'center', paddingVertical: 8, paddingHorizontal: 16,
    backgroundColor: theme.surface, borderBottomWidth: 1, borderBottomColor: theme.border, gap: 6,
  },
  medToggleText: { fontSize: 13, fontWeight: '600', color: theme.primary },
  medToggleHint: { fontSize: 11, color: theme.textSecondary, marginLeft: 'auto' },
  medFieldsPanel: { maxHeight: 200, backgroundColor: theme.surface, padding: 12, gap: 6 },
  medInput: {
    backgroundColor: theme.background, borderRadius: 8, padding: 10, fontSize: 13,
    color: theme.text, borderWidth: 1, borderColor: theme.border,
  },
  medRow: { flexDirection: 'row', gap: 8 },
  medInputHalf: { flex: 1 },
  medInputMultiline: { minHeight: 44, textAlignVertical: 'top' },
  metaSummary: { gap: 2, marginBottom: 12, paddingHorizontal: 4 },
  metaSummaryText: { fontSize: 12, color: theme.textSecondary, lineHeight: 16 },
  cameraContainer: { flex: 1, backgroundColor: '#000' },
  camera: { flex: 1 },
  overlay: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  scanFrame: {
    width: '80%', height: '50%', borderWidth: 2, borderColor: '#3B82F6',
    borderStyle: 'dashed', borderRadius: 16, opacity: 0.6,
  },
  overlayText: {
    color: '#fff', fontSize: 14, marginTop: 16,
    textShadowColor: 'rgba(0,0,0,0.5)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 3,
  },
  controls: {
    flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center',
    paddingVertical: 20, paddingHorizontal: 40, backgroundColor: '#000',
  },
  controlButton: {
    width: 56, height: 56, borderRadius: 28, justifyContent: 'center', alignItems: 'center',
  },
  captureButton: {
    width: 80, height: 80, borderRadius: 40,
    backgroundColor: 'rgba(255,255,255,0.3)', justifyContent: 'center', alignItems: 'center',
  },
  captureInner: { width: 64, height: 64, borderRadius: 32, backgroundColor: '#fff' },
  analyzeButton: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: theme.primary, paddingHorizontal: 24, paddingVertical: 14, borderRadius: 40,
  },
  analyzeButtonText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  skipAnalyzeButton: {
    backgroundColor: theme.surface, paddingVertical: 14, alignItems: 'center',
    borderTopWidth: 1, borderTopColor: theme.border,
  },
  skipAnalyzeText: { color: theme.primary, fontSize: 15, fontWeight: '600' },
  permissionContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 40 },
  permissionTitle: { fontSize: 20, fontWeight: '700', marginTop: 16 },
  permissionText: { fontSize: 14, textAlign: 'center', marginTop: 8, lineHeight: 20 },
  permissionButton: { marginTop: 24, backgroundColor: theme.primary, paddingHorizontal: 24, paddingVertical: 14, borderRadius: 12 },
  permissionButtonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  barcodeBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: 'rgba(0,0,0,0.7)', paddingHorizontal: 12, paddingVertical: 6,
    borderRadius: 20, marginTop: 12,
  },
  barcodeBadgeText: { color: '#22C55E', fontSize: 13, fontWeight: '600' },
  resultsContainer: { flex: 1, padding: 16 },
  photoCountLabel: { fontSize: 13, color: theme.textSecondary, textAlign: 'center', marginBottom: 8 },
  thumbnailsRow: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginBottom: 16, flexWrap: 'wrap' },
  thumbnailWrap: { alignItems: 'center' },
  thumbnail: { width: 64, height: 64, borderRadius: 8, backgroundColor: theme.border },
  thumbnailLabel: { fontSize: 10, color: theme.textSecondary, marginTop: 2 },
  statusBanner: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    padding: 16, borderRadius: 12, marginBottom: 16, gap: 10,
  },
  statusText: { color: '#fff', fontSize: 18, fontWeight: '700' },
  metaFields: { gap: 8, marginBottom: 12 },
  resultText: { fontSize: 14, color: theme.textSecondary, lineHeight: 20 },
  saveButton: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    backgroundColor: theme.primary, padding: 16, borderRadius: 12, marginBottom: 8, gap: 8,
  },
  saveButtonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  catalogButton: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    backgroundColor: theme.surface, padding: 12, borderRadius: 12, marginBottom: 8, gap: 6,
    borderWidth: 1, borderColor: theme.primary,
  },
  catalogButtonText: { color: theme.primary, fontSize: 14, fontWeight: '600' },
  catalogBadge: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    padding: 8, borderRadius: 8, marginBottom: 8, gap: 4,
  },
  catalogBadgeText: { color: theme.success, fontSize: 13, fontWeight: '500' },
  newInspectionButton: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    backgroundColor: theme.primary, padding: 16, borderRadius: 12, marginBottom: 32, gap: 8,
  },
  newInspectionText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  extractButton: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: theme.primary + '15', padding: 10, borderRadius: 8,
    borderWidth: 1, borderColor: theme.primary, marginBottom: 8,
  },
  extractButtonText: { color: theme.primary, fontSize: 13, fontWeight: '600' },
  textExtractOverlay: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center',
    zIndex: 100, padding: 20,
  },
  textExtractModal: {
    backgroundColor: theme.surface, borderRadius: 16, padding: 20, width: '100%', maxHeight: '80%',
  },
  textExtractHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  textExtractTitle: { fontSize: 17, fontWeight: '700' },
  textExtractHint: { fontSize: 13, lineHeight: 18, marginBottom: 12 },
  textExtractInput: {
    borderWidth: 1, borderRadius: 10, padding: 12, fontSize: 14, minHeight: 140,
    lineHeight: 20, marginBottom: 14,
  },
  textExtractButtons: { flexDirection: 'row', gap: 10 },
  textExtractBtn: {
    flex: 1, paddingVertical: 12, borderRadius: 10, alignItems: 'center',
  },
  textExtractBtnText: { color: '#fff', fontSize: 15, fontWeight: '600' },
  urlModalOverlay: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center', padding: 20,
  },
  urlModalContent: {
    backgroundColor: theme.surface, borderRadius: 16, padding: 20, width: '100%', maxWidth: 400,
  },
  urlModalHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  urlModalTitle: { fontSize: 17, fontWeight: '700' },
  urlModalHint: { fontSize: 13, lineHeight: 18, marginBottom: 12 },
  urlModalInput: {
    borderWidth: 1, borderRadius: 10, padding: 12, fontSize: 14, marginBottom: 14,
  },
  urlModalButtons: { flexDirection: 'row', gap: 10 },
  urlModalBtn: {
    flex: 1, paddingVertical: 12, borderRadius: 10, alignItems: 'center',
  },
  urlModalBtnText: { color: '#fff', fontSize: 14, fontWeight: '600' },
});
