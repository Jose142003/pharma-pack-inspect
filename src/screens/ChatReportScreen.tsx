import { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, Alert, ScrollView,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { useIndustry } from '../context/IndustryContext';
import { sendMessage } from '../services/chat';
import { getDatabase } from '../database';

interface InspectionRow {
  id: number;
  product_name: string | null;
  batch_number: string | null;
  overall_status: string;
  active_ingredient: string | null;
  dosage_strength: string | null;
  dosage_form: string | null;
  manufacturer: string | null;
  expiration_date: string | null;
  gtin: string | null;
  registration_number: string | null;
  storage_conditions: string | null;
  notes: string | null;
  created_at: number;
}

import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RouteProp } from '@react-navigation/native';
import { RootStackParamList } from '../types/navigation';

type Props = {
  navigation: NativeStackNavigationProp<RootStackParamList, 'NoteReport'>;
  route: RouteProp<RootStackParamList, 'NoteReport'>;
};

export default function ChatReportScreen({ navigation, route }: Props) {
  const { theme } = useTheme();
  const { user } = useAuth();
  const { industry } = useIndustry();
  const [inspection, setInspection] = useState<InspectionRow | null>(null);
  const [sending, setSending] = useState(false);
  const s = makeStyles(theme);

  const inspectionId = route.params?.inspectionId;

  useEffect(() => {
    if (inspectionId) loadInspection();
  }, [inspectionId]);

  async function loadInspection() {
    if (!inspectionId) return;
    try {
      const db = await getDatabase();
      const row = await db.getFirstAsync<InspectionRow>(
        'SELECT * FROM inspections WHERE id = ?',
        inspectionId
      );
      setInspection(row);
    } catch {
      Alert.alert('Error', 'No se pudo cargar la inspección');
    }
  }

  async function handleSend() {
    if (!user || !inspection) return;
    setSending(true);
    try {
      await sendMessage({
        user_id: user.id,
        user_name: user.username,
        content: `Compartió un reporte de "${inspection.product_name || 'producto'}"`,
        type: 'report',
        report: {
          medicine_name: inspection.product_name || 'No especificado',
          pharmacy: inspection.manufacturer || 'No especificado',
          location: industry.locationLabel,
          status: inspection.overall_status === 'ok' ? 'good' : 'bad',
        },
      });
      Alert.alert('Guardado', 'Reporte guardado en notas', [
        { text: 'Ver notas', onPress: () => navigation.replace('Notes') },
      ]);
    } catch {
      Alert.alert('Error', 'No se pudo guardar el reporte en notas');
    } finally {
      setSending(false);
    }
  }

  return (
    <ScrollView style={s.container} contentContainerStyle={s.content}>
      <View style={s.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <MaterialIcons name="arrow-back" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text style={s.headerTitle}>Guardar en Notas</Text>
        <View style={{ width: 24 }} />
      </View>

      {inspection ? (
        <View style={s.reportPreview}>
          <Text style={s.previewTitle}>Vista previa del reporte</Text>
          <View style={s.reportCard}>
            <MaterialIcons name="assignment" size={24} color={theme.primary} />
            <Text style={s.reportMedicine}>{inspection.product_name || 'No especificado'}</Text>
            <View style={s.reportLine}>
              <Text style={s.reportLabel}>{industry.locationLabel}:</Text>
              <Text style={s.reportValue}>{inspection.manufacturer || 'No especificado'}</Text>
            </View>
            <View style={s.reportLine}>
              <Text style={s.reportLabel}>Lote:</Text>
              <Text style={s.reportValue}>{inspection.batch_number || 'No especificado'}</Text>
            </View>
            <View style={s.reportLine}>
              <Text style={s.reportLabel}>Estado:</Text>
              <View style={[s.statusBadge, { backgroundColor: inspection.overall_status === 'ok' ? '#16a34a' : '#dc2626' }]}>
                <Text style={s.statusText}>
                  {inspection.overall_status === 'ok' ? 'Buen estado' : 'Mal estado'}
                </Text>
              </View>
            </View>
          </View>
        </View>
      ) : (
        <View style={s.emptyState}>
          <MaterialIcons name="sticky-note-2" size={48} color={theme.textSecondary} />
          <Text style={s.emptyTitle}>Guardar en Notas</Text>
          <Text style={s.emptyText}>
            Puedes guardar resultados de inspección como notas desde la pantalla de detalle.
          </Text>
        </View>
      )}

      <TouchableOpacity
        style={[s.sendButton, (!inspection || sending) && { opacity: 0.6 }]}
        onPress={handleSend}
        disabled={!inspection || sending}
      >
        <MaterialIcons name="send" size={20} color="#fff" />
        <Text style={s.sendText}>{sending ? 'Guardando...' : 'Guardar nota'}</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

function makeStyles(theme: ReturnType<typeof useTheme>['theme']) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.background },
    content: { padding: 16 },
    header: {
      flexDirection: 'row', alignItems: 'center',
      paddingTop: 50, paddingBottom: 12,
    },
    headerTitle: { flex: 1, fontSize: 18, fontWeight: '700', color: theme.text, marginLeft: 12 },
    reportPreview: { marginTop: 16 },
    previewTitle: { fontSize: 14, color: theme.textSecondary, marginBottom: 8, fontWeight: '500' },
    reportCard: {
      backgroundColor: theme.surface, borderRadius: 12, padding: 16,
      borderWidth: 1, borderColor: theme.border,
    },
    reportMedicine: { fontSize: 16, fontWeight: '700', color: theme.text, marginTop: 4, marginBottom: 12 },
    reportLine: { flexDirection: 'row', marginBottom: 8 },
    reportLabel: { fontSize: 13, color: theme.textSecondary, width: 80 },
    reportValue: { fontSize: 13, color: theme.text, flex: 1, fontWeight: '500' },
    statusBadge: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 10, alignSelf: 'flex-start' },
    statusText: { fontSize: 12, color: '#fff', fontWeight: '600' },
    sendButton: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
      backgroundColor: theme.primary, padding: 16, borderRadius: 12,
      marginTop: 32, gap: 8,
    },
    sendText: { color: '#fff', fontSize: 16, fontWeight: '600' },
    emptyState: {
      alignItems: 'center', paddingTop: 60,
    },
    emptyTitle: { fontSize: 18, fontWeight: '600', color: theme.text, marginTop: 16 },
    emptyText: { fontSize: 14, color: theme.textSecondary, marginTop: 8, textAlign: 'center', lineHeight: 20 },
  });
}
