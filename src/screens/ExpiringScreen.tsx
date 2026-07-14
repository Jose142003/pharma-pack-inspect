import { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  Alert,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { MaterialIcons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { getExpiringInspections, ExpiringItem } from '../database';
import { daysUntilExpiration } from '../utils/dateUtils';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../types/navigation';

type Props = {
  navigation: NativeStackNavigationProp<RootStackParamList>;
};

export default function ExpiringScreen({ navigation }: Props) {
  const { theme } = useTheme();
  const { user } = useAuth();
  const [items, setItems] = useState<ExpiringItem[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);

  async function loadData(): Promise<void> {
    if (!user) return;
    try {
      setLoading(true);
      const data = await getExpiringInspections(user.id);
      setItems(data);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }

  useFocusEffect(
    useCallback(() => {
      loadData().catch(() => {});
    }, [user])
  );

  async function onRefresh() {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  }

  function formatDate(ts: number): string {
    const d = new Date(ts);
    return d.toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  type ExpiringWithDays = ExpiringItem & { daysLeft: number };

  const withDays = items
    .map((item) => ({
      ...item,
      daysLeft: daysUntilExpiration(item.expiration_date),
    }))
    .filter((item): item is ExpiringWithDays => item.daysLeft !== null);

  const expired = withDays.filter((i) => i.daysLeft < 0);
  const urgent = withDays.filter((i) => i.daysLeft >= 0 && i.daysLeft <= 7);
  const warning = withDays.filter((i) => i.daysLeft > 7 && i.daysLeft <= 30);
  const ok = withDays.filter((i) => i.daysLeft > 30);

  const s = makeStyles(theme);

  function renderSection(title: string, icon: string, color: string, sectionItems: ExpiringWithDays[]) {
    if (sectionItems.length === 0) return null;
    return (
      <View style={s.section}>
        <View style={[s.sectionHeader, { borderLeftColor: color }]}>
          <MaterialIcons name={icon as any} size={20} color={color} />
          <Text style={[s.sectionTitle, { color }]}>{title} ({sectionItems.length})</Text>
        </View>
        {sectionItems.map((item) => (
          <TouchableOpacity
            key={item.id}
            style={s.card}
            onPress={() => navigation.navigate('InspectionDetail', { inspectionId: item.id })}
          >
            <View style={s.cardInfo}>
              <Text style={s.cardTitle}>{item.product_name || 'Sin nombre'}</Text>
              {item.batch_number ? (
                <Text style={s.cardSubtitle}>Lote: {item.batch_number}</Text>
              ) : null}
              <Text style={s.cardDate}>Vence: {item.expiration_date}</Text>
            </View>
            <View style={s.badgeContainer}>
              {item.daysLeft !== null && (
                <View style={[s.badge, { backgroundColor: item.daysLeft < 0 ? 'rgba(239,68,68,0.15)' : 'rgba(245,158,11,0.15)' }]}>
                  <Text style={[s.badgeText, { color: item.daysLeft < 0 ? theme.error : theme.warning }]}>
                    {item.daysLeft < 0 ? `Vencido hace ${Math.abs(item.daysLeft)}d` : `${item.daysLeft}d`}
                  </Text>
                </View>
              )}
            </View>
          </TouchableOpacity>
        ))}
      </View>
    );
  }

  if (loading) {
    return (
      <View style={[s.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <MaterialIcons name="hourglass-empty" size={48} color={theme.textSecondary} />
        <Text style={{ color: theme.textSecondary, marginTop: 12 }}>Cargando vencimientos...</Text>
      </View>
    );
  }

  if (items.length === 0) {
    return (
      <ScrollView
        style={s.container}
        contentContainerStyle={s.empty}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        <MaterialIcons name="event-available" size={64} color={theme.textSecondary} />
        <Text style={s.emptyTitle}>Sin vencimientos próximos</Text>
        <Text style={s.emptyText}>Los productos con fecha de vencimiento aparecerán aquí</Text>
      </ScrollView>
    );
  }

  return (
    <ScrollView
      style={s.container}
      contentContainerStyle={s.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      {renderSection('Vencidos', 'error-outline', theme.error, expired)}
      {renderSection('Vence en 7 días', 'warning', theme.warning, urgent)}
      {renderSection('Vence en 30 días', 'schedule', '#F59E0B', warning)}
      {renderSection('Vence después de 30 días', 'check-circle', theme.success, ok)}
    </ScrollView>
  );
}

function makeStyles(theme: ReturnType<typeof useTheme>['theme']) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.background },
    content: { padding: 16, paddingBottom: 32 },
    empty: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 8, padding: 32 },
    emptyTitle: { fontSize: 18, fontWeight: '600', color: theme.text, marginTop: 8 },
    emptyText: { fontSize: 14, color: theme.textSecondary, textAlign: 'center' },
    section: { marginBottom: 20 },
    sectionHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginBottom: 8,
      borderLeftWidth: 3,
      paddingLeft: 8,
    },
    sectionTitle: { fontSize: 15, fontWeight: '700' },
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: theme.surface,
      borderRadius: 12,
      padding: 14,
      marginBottom: 6,
      borderWidth: 1,
      borderColor: theme.border,
    },
    cardInfo: { flex: 1 },
    cardTitle: { fontSize: 15, fontWeight: '600', color: theme.text },
    cardSubtitle: { fontSize: 13, color: theme.textSecondary, marginTop: 2 },
    cardDate: { fontSize: 12, color: theme.textSecondary, marginTop: 2 },
    badgeContainer: { marginLeft: 8 },
    badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
    badgeText: { fontSize: 13, fontWeight: '700' },
  });
}
