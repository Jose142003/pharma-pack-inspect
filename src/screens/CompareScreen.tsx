import { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, Dimensions } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { useIndustry } from '../context/IndustryContext';
import { getDatabase } from '../database';
import { useRoute, RouteProp } from '@react-navigation/native';
import { ResultCard } from '../components/ResultCard';
import { daysUntilExpiration } from '../utils/dateUtils';

type CompareRoute = RouteProp<{ Compare: { idA: number; idB: number } }, 'Compare'>;

interface InspectionRow {
  id: number;
  product_name: string | null;
  batch_number: string | null;
  estimated_width_cm: number;
  estimated_height_cm: number;
  dimensions_status: string;
  has_defects: number;
  defect_count: number;
  defect_types: string | null;
  defects_status: string;
  dominant_color: string;
  color_consistency: number;
  color_status: string;
  seal_intact: number;
  seal_confidence: number;
  seal_status: string;
  barcode_detected: number;
  barcode_data: string | null;
  barcode_type: string | null;
  barcode_status: string;
  dosage_strength: string | null;
  dosage_form: string | null;
  active_ingredient: string | null;
  manufacturer: string | null;
  expiration_date: string | null;
  gtin: string | null;
  registration_number: string | null;
  storage_conditions: string | null;
  overall_status: string;
  created_at: number;
  notes: string | null;
}

const SEVERITY: Record<string, number> = { ok: 1, warning: 2, error: 3 };

function CompareRow({ label, valA, valB, statusA, statusB }: {
  label: string;
  valA: string;
  valB: string;
  statusA?: string;
  statusB?: string;
}) {
  const { theme } = useTheme();
  const changed = valA !== valB;
  const bg = changed ? 'rgba(245,158,11,0.08)' : 'transparent';

  return (
    <View style={[compareStyles.row, { backgroundColor: bg, borderColor: theme.border }]}>
      <Text style={[compareStyles.label, { color: theme.textSecondary }]}>{label}</Text>
      <Text style={[compareStyles.value, { color: changed ? theme.warning : theme.text }]}>{valA || '—'}</Text>
      <Text style={[compareStyles.value, { color: changed ? theme.warning : theme.text }]}>{valB || '—'}</Text>
    </View>
  );
}

function CompareStatusRow({ label, statusA, statusB }: {
  label: string;
  statusA: string;
  statusB: string;
}) {
  const { theme } = useTheme();
  const changed = statusA !== statusB;
  const worse = (SEVERITY[statusA] ?? 0) > (SEVERITY[statusB] ?? 0);
  const better = (SEVERITY[statusA] ?? 0) < (SEVERITY[statusB] ?? 0);

  function badge(status: string) {
    if (status === 'ok') return { icon: 'check-circle' as const, color: theme.success, text: 'OK' };
    if (status === 'warning') return { icon: 'warning' as const, color: theme.warning, text: 'Alerta' };
    return { icon: 'cancel' as const, color: theme.error, text: 'Error' };
  }

  const bA = badge(statusA);
  const bB = badge(statusB);

  return (
    <View style={[compareStyles.row, { backgroundColor: changed ? 'rgba(245,158,11,0.08)' : 'transparent', borderColor: theme.border }]}>
      <Text style={[compareStyles.label, { color: theme.textSecondary }]}>{label}</Text>
      <View style={compareStyles.badge}>
        <MaterialIcons name={bA.icon} size={14} color={bA.color} />
        <Text style={[compareStyles.badgeText, { color: bA.color }]}>{bA.text}</Text>
      </View>
      <View style={compareStyles.badge}>
        <MaterialIcons name={bB.icon} size={14} color={bB.color} />
        <Text style={[compareStyles.badgeText, { color: bB.color }]}>{bB.text}</Text>
      </View>
    </View>
  );
}

export default function CompareScreen() {
  const route = useRoute<CompareRoute>();
  const { theme } = useTheme();
  const { industry } = useIndustry();
  const [inspA, setInspA] = useState<InspectionRow | null>(null);
  const [inspB, setInspB] = useState<InspectionRow | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const db = await getDatabase();
        const [a, b] = await Promise.all([
          db.getFirstAsync<InspectionRow>('SELECT * FROM inspections WHERE id = ?', route.params.idA),
          db.getFirstAsync<InspectionRow>('SELECT * FROM inspections WHERE id = ?', route.params.idB),
        ]);
        setInspA(a);
        setInspB(b);
      } catch {} finally {
        setLoading(false);
      }
    }
    load();
  }, [route.params.idA, route.params.idB]);

  function formatDate(ts: number) {
    return new Date(ts).toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  const s = makeStyles(theme);

  if (loading || !inspA || !inspB) {
    return (
      <View style={[s.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <MaterialIcons name="compare-arrows" size={48} color={theme.textSecondary} />
        <Text style={{ color: theme.textSecondary, marginTop: 12 }}>Cargando inspecciones...</Text>
      </View>
    );
  }

  const headerA = inspA.product_name || `#${inspA.id}`;
  const headerB = inspB.product_name || `#${inspB.id}`;

  return (
    <ScrollView style={s.container} contentContainerStyle={s.content}>
      <View style={s.header}>
        <Text style={s.title}>Comparación de inspecciones</Text>
      </View>

      <View style={[s.labelRow, { borderColor: theme.border }]}>
        <Text style={[s.labelCol, { color: theme.textSecondary }]}>Campo</Text>
        <Text style={[s.labelCol, { color: theme.primary, fontWeight: '700' }]} numberOfLines={1}>{headerA}</Text>
        <Text style={[s.labelCol, { color: theme.primary, fontWeight: '700' }]} numberOfLines={1}>{headerB}</Text>
      </View>

      <CompareRow label="Producto" valA={inspA.product_name ?? ''} valB={inspB.product_name ?? ''} />
      <CompareRow label="Lote" valA={inspA.batch_number ?? ''} valB={inspB.batch_number ?? ''} />
      <CompareRow label="Fecha" valA={formatDate(inspA.created_at)} valB={formatDate(inspB.created_at)} />
      <CompareRow label="Dimensión" valA={`${inspA.estimated_width_cm}×${inspA.estimated_height_cm}`} valB={`${inspB.estimated_width_cm}×${inspB.estimated_height_cm}`} />
      <CompareStatusRow label="Dimensiones" statusA={inspA.dimensions_status} statusB={inspB.dimensions_status} />
      <CompareRow label="Defectos" valA={inspA.has_defects ? `${inspA.defect_count} (${(() => { try { return JSON.parse(inspA.defect_types ?? '[]').join(', '); } catch { return '—'; } })()})` : 'Sin defectos'} valB={inspB.has_defects ? `${inspB.defect_count} (${(() => { try { return JSON.parse(inspB.defect_types ?? '[]').join(', '); } catch { return '—'; } })()})` : 'Sin defectos'} />
      <CompareStatusRow label="Defectos" statusA={inspA.defects_status} statusB={inspB.defects_status} />
      <CompareRow label="Color" valA={`${inspA.dominant_color} (${(inspA.color_consistency * 100).toFixed(0)}%)`} valB={`${inspB.dominant_color} (${(inspB.color_consistency * 100).toFixed(0)}%)`} />
      <CompareStatusRow label="Color" statusA={inspA.color_status} statusB={inspB.color_status} />
      <CompareRow label="Sello" valA={inspA.seal_intact ? 'Intacto' : 'Dañado'} valB={inspB.seal_intact ? 'Intacto' : 'Dañado'} />
      <CompareStatusRow label="Sello" statusA={inspA.seal_status} statusB={inspB.seal_status} />
      <CompareRow label="Código" valA={inspA.barcode_data ?? '—'} valB={inspB.barcode_data ?? '—'} />
      <CompareStatusRow label="Código" statusA={inspA.barcode_status} statusB={inspB.barcode_status} />
      <CompareRow label="Estado" valA={inspA.overall_status} valB={inspB.overall_status} />

      {inspA.active_ingredient || inspB.active_ingredient ? (
        <CompareRow label="Ingrediente activo" valA={inspA.active_ingredient ?? ''} valB={inspB.active_ingredient ?? ''} />
      ) : null}
      {inspA.dosage_strength || inspB.dosage_strength ? (
        <CompareRow label="Dosis" valA={inspA.dosage_strength ?? ''} valB={inspB.dosage_strength ?? ''} />
      ) : null}
      {inspA.manufacturer || inspB.manufacturer ? (
        <CompareRow label="Fabricante" valA={inspA.manufacturer ?? ''} valB={inspB.manufacturer ?? ''} />
      ) : null}
      {inspA.expiration_date || inspB.expiration_date ? (
        <CompareRow label="Vencimiento" valA={inspA.expiration_date ?? ''} valB={inspB.expiration_date ?? ''} />
      ) : null}
    </ScrollView>
  );
}

const compareStyles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0,0,0,0.05)',
  },
  label: {
    width: '28%',
    fontSize: 13,
    fontWeight: '500',
  },
  value: {
    width: '36%',
    fontSize: 13,
    paddingHorizontal: 6,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    width: '36%',
    paddingHorizontal: 6,
  },
  badgeText: {
    fontSize: 13,
    fontWeight: '600',
  },
});

function makeStyles(theme: ReturnType<typeof useTheme>['theme']) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.background },
    content: { padding: 16, paddingBottom: 32 },
    header: { marginBottom: 16 },
    title: { fontSize: 18, fontWeight: '700', color: theme.text },
    labelRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 8,
      paddingHorizontal: 12,
      borderBottomWidth: 2,
      marginBottom: 4,
    },
    labelCol: {
      width: '28%',
      fontSize: 12,
      fontWeight: '600',
      textTransform: 'uppercase',
    },
  });
}
