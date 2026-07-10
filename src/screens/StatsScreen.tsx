import { useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  RefreshControl, ActivityIndicator,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { MaterialIcons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { useIndustry } from '../context/IndustryContext';
import { getDatabase } from '../database';
import { hasAccess } from '../utils/subscription';

interface Stats {
  total: number;
  approved: number;
  warning: number;
  rejected: number;
  byIndustry: { label: string; count: number }[];
  recentCount: number;
}

export default function StatsScreen() {
  const { theme } = useTheme();
  const { user } = useAuth();
  const { industry } = useIndustry();
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const canView = user ? hasAccess(user.accountType, 'empresa') : false;

  async function loadStats() {
    if (!user) return;
    try {
      setLoading(true);
      const db = await getDatabase();
      const rows = await db.getAllAsync<{ overall_status: string; count: number }>(
        `SELECT overall_status, COUNT(*) as count FROM inspections WHERE user_id = ? GROUP BY overall_status`,
        user.id
      );
      const totalRow = await db.getFirstAsync<{ count: number }>(
        'SELECT COUNT(*) as count FROM inspections WHERE user_id = ?', user.id
      );
      const recentRow = await db.getFirstAsync<{ count: number }>(
        "SELECT COUNT(*) as count FROM inspections WHERE user_id = ? AND created_at > ?",
        user.id, Date.now() - 7 * 24 * 60 * 60 * 1000
      );

      const total = totalRow?.count ?? 0;
      const approved = rows.find(r => r.overall_status === 'ok')?.count ?? 0;
      const warning = rows.find(r => r.overall_status === 'warning')?.count ?? 0;
      const rejected = rows.find(r => r.overall_status === 'error')?.count ?? 0;

      setStats({
        total,
        approved,
        warning,
        rejected,
        byIndustry: [{ label: industry.name, count: total }],
        recentCount: recentRow?.count ?? 0,
      });
    } catch {
      setStats(null);
    } finally {
      setLoading(false);
    }
  }

  useFocusEffect(
    useCallback(() => { loadStats(); }, [user])
  );

  async function onRefresh() {
    setRefreshing(true);
    await loadStats();
    setRefreshing(false);
  }

  const s = makeStyles(theme);

  if (!canView) {
    return (
      <View style={[s.container, { justifyContent: 'center', alignItems: 'center', padding: 32 }]}>
        <MaterialIcons name="lock" size={48} color={theme.textSecondary} />
        <Text style={{ fontSize: 18, fontWeight: '600', color: theme.text, marginTop: 16 }}>
          Funcionalidad exclusiva
        </Text>
        <Text style={{ fontSize: 14, color: theme.textSecondary, textAlign: 'center', marginTop: 8, lineHeight: 20 }}>
          Las estadísticas están disponibles solo para cuentas Empresa.
        </Text>
      </View>
    );
  }

  if (loading && !refreshing) {
    return (
      <View style={[s.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  return (
    <ScrollView
      style={s.container}
      contentContainerStyle={s.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      <Text style={s.sectionTitle}>Resumen de Calidad</Text>

      <View style={s.cardsRow}>
        <View style={[s.statCard, { borderLeftColor: theme.success }]}>
          <Text style={[s.statValue, { color: theme.success }]}>{stats?.approved ?? 0}</Text>
          <Text style={s.statLabel}>Aprobados</Text>
        </View>
        <View style={[s.statCard, { borderLeftColor: theme.warning }]}>
          <Text style={[s.statValue, { color: theme.warning }]}>{stats?.warning ?? 0}</Text>
          <Text style={s.statLabel}>Advertencias</Text>
        </View>
        <View style={[s.statCard, { borderLeftColor: theme.error }]}>
          <Text style={[s.statValue, { color: theme.error }]}>{stats?.rejected ?? 0}</Text>
          <Text style={s.statLabel}>Rechazados</Text>
        </View>
      </View>

      <View style={s.summaryCard}>
        <View style={s.summaryRow}>
          <Text style={s.summaryLabel}>Total inspecciones</Text>
          <Text style={s.summaryValue}>{stats?.total ?? 0}</Text>
        </View>
        <View style={s.summaryRow}>
          <Text style={s.summaryLabel}>Esta semana</Text>
          <Text style={s.summaryValue}>{stats?.recentCount ?? 0}</Text>
        </View>
        <View style={s.summaryRow}>
          <Text style={s.summaryLabel}>Industria</Text>
          <Text style={s.summaryValue}>{industry.name}</Text>
        </View>
      </View>

      {stats && stats.total > 0 && (
        <View style={s.progressSection}>
          <Text style={s.sectionTitle}>Tasa de aprobación</Text>
          <View style={s.progressBar}>
            <View style={[s.progressSegment, { flex: stats.approved, backgroundColor: theme.success }]} />
            <View style={[s.progressSegment, { flex: stats.warning, backgroundColor: theme.warning }]} />
            <View style={[s.progressSegment, { flex: stats.rejected, backgroundColor: theme.error }]} />
          </View>
          <Text style={s.progressText}>
            {((stats.approved / stats.total) * 100).toFixed(0)}% aprobación
          </Text>
        </View>
      )}
    </ScrollView>
  );
}

function makeStyles(theme: ReturnType<typeof useTheme>['theme']) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.background },
    content: { padding: 16, flexGrow: 1 },
    sectionTitle: {
      fontSize: 18, fontWeight: '700', color: theme.text, marginBottom: 12, marginTop: 8,
    },
    cardsRow: { flexDirection: 'row', gap: 8, marginBottom: 16 },
    statCard: {
      flex: 1, backgroundColor: theme.surface, borderRadius: 12, padding: 14,
      borderLeftWidth: 4, borderWidth: 1, borderColor: theme.border,
    },
    statValue: { fontSize: 28, fontWeight: '800' },
    statLabel: { fontSize: 12, color: theme.textSecondary, marginTop: 2 },
    summaryCard: {
      backgroundColor: theme.surface, borderRadius: 12, padding: 16,
      borderWidth: 1, borderColor: theme.border, marginBottom: 16,
    },
    summaryRow: {
      flexDirection: 'row', justifyContent: 'space-between',
      paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: theme.border,
    },
    summaryLabel: { fontSize: 14, color: theme.textSecondary },
    summaryValue: { fontSize: 14, fontWeight: '600', color: theme.text },
    progressSection: { marginBottom: 24 },
    progressBar: {
      flexDirection: 'row', height: 12, borderRadius: 6, overflow: 'hidden',
      backgroundColor: theme.border,
    },
    progressSegment: { minWidth: 4 },
    progressText: {
      fontSize: 13, color: theme.textSecondary, textAlign: 'center', marginTop: 8,
    },
  });
}
