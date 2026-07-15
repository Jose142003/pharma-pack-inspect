import { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  Modal,
  Dimensions,
  Alert,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { useIndustry } from '../context/IndustryContext';
import { useAuth } from '../context/AuthContext';
import { getDatabase } from '../database';
import { ResultCard } from '../components/ResultCard';
import { exportToTxt, exportToPdf, shareReport } from '../utils/exportReport';
import { hasAccess } from '../utils/subscription';
import { useRoute, RouteProp, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../types/navigation';

type DetailRoute = RouteProp<{ InspectionDetail: { inspectionId: number } }, 'InspectionDetail'>;

interface InspectionRow {
  id: number;
  image_uri: string | null;
  image_local_path: string | null;
  image_uris: string | null;
  estimated_width_cm: number;
  estimated_height_cm: number;
  dimensions_status: string;
  has_defects: number;
  defect_count: number;
  defect_types: string | null;
  defects_status: string;
  dominant_color: string;
  dominant_color_hex: string | null;
  detected_colors: string | null;
  is_multicolor: number;
  color_consistency: number;
  color_status: string;
  seal_intact: number;
  seal_confidence: number;
  seal_status: string;
  barcode_detected: number;
  barcode_data: string | null;
  barcode_type: string | null;
  barcode_status: string;
  batch_number: string | null;
  product_name: string | null;
  notes: string | null;
  dosage_strength: string | null;
  dosage_form: string | null;
  active_ingredient: string | null;
  manufacturer: string | null;
  expiration_date: string | null;
  gtin: string | null;
  registration_number: string | null;
  storage_conditions: string | null;
  net_weight: string | null;
  volume: string | null;
  overall_status: string;
  created_at: number;
}

export default function InspectionDetailScreen() {
  const route = useRoute<DetailRoute>();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { theme } = useTheme();
  const { industry } = useIndustry();
  const { user } = useAuth();
  const [inspection, setInspection] = useState<InspectionRow | null>(null);
  const [fullscreenImage, setFullscreenImage] = useState<string | null>(null);
  const [exporting, setExporting] = useState<'txt' | 'pdf' | null>(null);

  const canExport = user ? hasAccess(user.accountType, 'empresa') : false;

  useEffect(() => {
    loadInspection();
  }, []);

  async function loadInspection() {
    try {
      const db = await getDatabase();
      const row = await db.getFirstAsync<InspectionRow>(
        'SELECT * FROM inspections WHERE id = ?',
        route.params.inspectionId
      );
      setInspection(row);
    } catch {
      console.error('Error al cargar inspección');
    }
  }

  function showUpgradeAlert() {
    Alert.alert(
      'Función de Empresa',
      'Exportar reportes y notas son funciones de cuenta Empresa. Actualiza tu cuenta para desbloquearlas.',
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Ver planes', onPress: () => navigation.navigate('Subscription') },
      ]
    );
  }

  async function exportResult(format: 'txt' | 'pdf') {
    if (!canExport) { showUpgradeAlert(); return; }
    if (!inspection || exporting) return;
    setExporting(format);
    try {
      const uri = format === 'pdf'
        ? await exportToPdf(inspection, industry)
        : await exportToTxt(inspection, industry);
      const mimeType = format === 'pdf' ? 'application/pdf' : 'text/plain';
      await shareReport(uri, mimeType);
    } catch {
      Alert.alert('Error', 'No se pudo exportar el reporte');
    } finally {
      setExporting(null);
    }
  }

  if (!inspection) return null;

  const imageUri = inspection.image_local_path || inspection.image_uri;
  const allImageUris: string[] = (() => {
    if (inspection.image_uris) {
      try { const p = JSON.parse(inspection.image_uris); return Array.isArray(p) ? p : []; } catch { return []; }
    }
    return imageUri ? [imageUri] : [];
  })();

  const statusColor =
    inspection.overall_status === 'ok'
      ? theme.success
      : inspection.overall_status === 'warning'
        ? theme.warning
        : theme.error;

  const s = makeStyles(theme);

  return (
    <ScrollView style={s.container} contentContainerStyle={s.content}>
      <View style={[s.banner, { backgroundColor: statusColor }]}>
        <MaterialIcons
          name={
            inspection.overall_status === 'ok'
              ? 'check-circle'
              : inspection.overall_status === 'warning'
                ? 'warning'
                : 'cancel'
          }
          size={32}
          color="#fff"
        />
        <Text style={s.bannerText}>
          {inspection.overall_status === 'ok'
            ? 'Aprobado'
            : inspection.overall_status === 'warning'
              ? 'Revisar'
              : 'Rechazado'}
        </Text>
      </View>

      {allImageUris.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.imageStrip}>
          {allImageUris.map((uri, i) => (
            <TouchableOpacity key={i} onPress={() => setFullscreenImage(uri)}>
              <Image source={{ uri }} style={s.image} />
            </TouchableOpacity>
          ))}
        </ScrollView>
      ) : null}

      {inspection.product_name || inspection.batch_number ? (
        <View style={s.metaRow}>
          {inspection.product_name ? (
            <Text style={s.metaText}>Producto: {inspection.product_name}</Text>
          ) : null}
          {inspection.batch_number ? (
            <Text style={s.metaText}>Lote: {inspection.batch_number}</Text>
          ) : null}
        </View>
      ) : null}

      <View style={s.detailsSection}>
        <Text style={s.detailsTitle}>Detalles del {industry.productLabel}</Text>
        {inspection.active_ingredient ? <Text style={s.detailsText}>Ingrediente activo: {inspection.active_ingredient}</Text> : null}
        {inspection.dosage_strength ? <Text style={s.detailsText}>Dosis: {inspection.dosage_strength}</Text> : null}
        {inspection.dosage_form ? <Text style={s.detailsText}>{industry.extraFields.find(f => f.key === 'dosageForm')?.label ?? 'Forma'}: {inspection.dosage_form}</Text> : null}
        {inspection.manufacturer ? <Text style={s.detailsText}>Fabricante: {inspection.manufacturer}</Text> : null}
        {inspection.expiration_date ? <Text style={s.detailsText}>Vence: {inspection.expiration_date}</Text> : null}
        {inspection.gtin ? <Text style={s.detailsText}>GTIN: {inspection.gtin}</Text> : null}
        {inspection.registration_number ? <Text style={s.detailsText}>Registro sanitario: {inspection.registration_number}</Text> : null}
        {inspection.storage_conditions ? <Text style={s.detailsText}>Almacenamiento: {inspection.storage_conditions}</Text> : null}
      </View>

      <ResultCard title="Dimensiones" status={inspection.dimensions_status as any}>
        <Text style={s.text}>
          {inspection.estimated_width_cm} x {inspection.estimated_height_cm} cm
        </Text>
      </ResultCard>

      <ResultCard title="Defectos" status={inspection.defects_status as any}>
        <Text style={s.text}>
          {inspection.has_defects
            ? inspection.defect_count + ' defecto(s) detectado(s)'
            : 'Sin defectos'}
        </Text>
        {inspection.defect_types ? (
          <Text style={s.text}>
            Tipos: {(() => { try { const t = JSON.parse(inspection.defect_types); return Array.isArray(t) ? t.join(', ') : t; } catch { return inspection.defect_types; } })()}
          </Text>
        ) : null}
      </ResultCard>

      <ResultCard title="Color" status={inspection.color_status as any}>
        <Text style={s.text}>Color: {inspection.dominant_color}</Text>
        <Text style={s.text}>
          Consistencia: {(inspection.color_consistency * 100).toFixed(0)}%
        </Text>
      </ResultCard>

      <ResultCard title="Sello" status={inspection.seal_status as any}>
        <Text style={s.text}>
          {inspection.seal_intact ? 'Intacto ✓' : 'Posible daño ✗'}
        </Text>
        <Text style={s.text}>
          Confianza: {(inspection.seal_confidence * 100).toFixed(0)}%
        </Text>
      </ResultCard>

      {inspection.notes ? (
        <ResultCard title="Notas" status="ok">
          <Text style={s.text}>{inspection.notes}</Text>
        </ResultCard>
      ) : null}

      <ResultCard title="Código" status={inspection.barcode_status as any}>
        {inspection.barcode_detected ? (
          <Text style={s.text}>
            {inspection.barcode_type}: {inspection.barcode_data}
          </Text>
        ) : (
          <Text style={s.text}>No detectado</Text>
        )}
      </ResultCard>

      <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
        <TouchableOpacity
          style={[s.exportButton, { flex: 1 }, (!canExport || exporting) && { opacity: 0.5 }]}
          onPress={() => exportResult('txt')}
          disabled={!!exporting}
          activeOpacity={0.7}
        >
          <MaterialIcons name="text-snippet" size={18} color="#fff" />
          <Text style={s.exportText}>{exporting === 'txt' ? '...' : 'TXT'}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[s.exportButton, { flex: 1 }, (!canExport || exporting) && { opacity: 0.5 }]}
          onPress={() => exportResult('pdf')}
          disabled={!!exporting}
          activeOpacity={0.7}
        >
          <MaterialIcons name="picture-as-pdf" size={18} color="#fff" />
          <Text style={s.exportText}>{exporting === 'pdf' ? '...' : 'PDF'}</Text>
        </TouchableOpacity>
      </View>

      {!canExport && (
        <Text style={{ fontSize: 11, color: theme.textSecondary, textAlign: 'center', marginTop: 4 }}>
          Función de cuenta Empresa
        </Text>
      )}

      <TouchableOpacity
        style={[s.notesButton]}
        onPress={() => {
          if (!canExport) { showUpgradeAlert(); return; }
          navigation.navigate('NoteReport', { inspectionId: inspection.id });
        }}
        activeOpacity={0.7}
      >
        <MaterialIcons name="sticky-note-2" size={20} color="#fff" />
        <Text style={s.exportText}>Guardar en Notas</Text>
      </TouchableOpacity>

      <Modal visible={!!fullscreenImage} transparent animationType="fade">
        <View style={s.fullscreenOverlay}>
          <TouchableOpacity style={s.fullscreenClose} onPress={() => setFullscreenImage(null)}>
            <MaterialIcons name="close" size={28} color="#fff" />
          </TouchableOpacity>
          {fullscreenImage && (
            <Image
              source={{ uri: fullscreenImage }}
              style={s.fullscreenImage}
              resizeMode="contain"
            />
          )}
        </View>
      </Modal>
    </ScrollView>
  );
}

function makeStyles(theme: ReturnType<typeof useTheme>['theme']) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.background },
    content: { padding: 16 },
    banner: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 16,
      borderRadius: 12,
      marginBottom: 16,
      gap: 8,
    },
    bannerText: { color: '#fff', fontSize: 18, fontWeight: '700' },
    imageStrip: {
      marginBottom: 16,
    },
    image: {
      width: 280,
      height: 200,
      borderRadius: 12,
      marginRight: 8,
    },
    metaRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      marginBottom: 12,
      gap: 8,
    },
    metaText: {
      fontSize: 13,
      color: theme.textSecondary,
      fontWeight: '500',
      backgroundColor: theme.surface,
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: theme.border,
      overflow: 'hidden',
    },
    detailsSection: {
      backgroundColor: theme.surface,
      borderRadius: 12,
      padding: 14,
      marginBottom: 14,
      borderWidth: 1,
      borderColor: theme.border,
      gap: 6,
    },
    detailsTitle: {
      fontSize: 15,
      fontWeight: '700',
      color: theme.text,
      marginBottom: 4,
    },
    detailsText: {
      fontSize: 13,
      color: theme.textSecondary,
      lineHeight: 18,
    },
    text: {
      fontSize: 14,
      color: theme.textSecondary,
      lineHeight: 20,
    },
    exportButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.primary,
      padding: 16,
      borderRadius: 12,
      marginTop: 8,
      gap: 8,
    },
    notesButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.primary,
      padding: 16,
      borderRadius: 12,
      marginTop: 8,
      marginBottom: 32,
      gap: 8,
      opacity: 0.85,
    },
    exportText: { color: '#fff', fontSize: 16, fontWeight: '600' },
    fullscreenOverlay: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.95)',
      justifyContent: 'center',
      alignItems: 'center',
    },
    fullscreenClose: {
      position: 'absolute',
      top: 50,
      right: 20,
      zIndex: 10,
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: 'rgba(0,0,0,0.5)',
      justifyContent: 'center',
      alignItems: 'center',
    },
    fullscreenImage: {
      width: Dimensions.get('window').width,
      height: Dimensions.get('window').height,
    },
  });
}
