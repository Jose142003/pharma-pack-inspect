import { useState, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  RefreshControl,
  Alert,
  ActivityIndicator,
  TextInput,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { MaterialIcons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { getInspectionHistory, deleteAllInspections, deleteSingleInspection, HistoryItem } from '../database';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../types/navigation';

type Props = {
  navigation: NativeStackNavigationProp<RootStackParamList>;
};

export default function HistoryScreen({ navigation }: Props) {
  const { theme } = useTheme();
  const { user } = useAuth();
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [compareMode, setCompareMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);

  async function loadHistory(): Promise<void> {
    if (!user) return;
    try {
      setLoadError('');
      setLoading(true);
      const data = await getInspectionHistory(user.id, 50);
      setItems(data);
    } catch {
      setItems([]);
      setLoadError('Error al cargar el historial');
    } finally {
      setLoading(false);
    }
  }

  useFocusEffect(
    useCallback(() => {
      loadHistory().catch(() => {});
    }, [user])
  );

  async function onRefresh() {
    setRefreshing(true);
    await loadHistory();
    setRefreshing(false);
  }

  function confirmClearHistory() {
    if (!user) return;
    Alert.alert('Borrar historial', '¿Eliminar todas las inspecciones guardadas?', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Borrar',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteAllInspections(user.id);
            setItems([]);
          } catch {
            Alert.alert('Error', 'No se pudo borrar el historial');
          }
        },
      },
    ]);
  }

  function confirmDeleteItem(id: number) {
    Alert.alert('Eliminar inspección', '¿Eliminar esta inspección?', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteSingleInspection(id);
            setItems(prev => prev.filter(i => i.id !== id));
          } catch {
            Alert.alert('Error', 'No se pudo eliminar la inspección');
          }
        },
      },
    ]);
  }

  function toggleCompareMode() {
    setCompareMode(prev => !prev);
    setSelectedIds([]);
  }

  function toggleSelect(id: number) {
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((i) => i !== id);
      if (prev.length >= 2) return [prev[1], id];
      return [...prev, id];
    });
  }

  function formatDate(ts: number): string {
    const d = new Date(ts);
    return d.toLocaleString('es-ES', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  const filteredItems = useMemo(() => {
    if (!searchQuery.trim()) return items;
    const q = searchQuery.toLowerCase();
    return items.filter(item =>
      (item.product_name && item.product_name.toLowerCase().includes(q)) ||
      (item.batch_number && item.batch_number.toLowerCase().includes(q))
    );
  }, [items, searchQuery]);

  const statusIcon = (s: string) => {
    switch (s) {
      case 'ok': return { name: 'check-circle' as const, color: theme.success };
      case 'warning': return { name: 'warning' as const, color: theme.warning };
      default: return { name: 'cancel' as const, color: theme.error };
    }
  };

  const s = makeStyles(theme);

  if (loading && !refreshing) {
    return (
      <View style={[s.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator size="large" color={theme.primary} />
        <Text style={{ color: theme.textSecondary, marginTop: 12 }}>Cargando historial...</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={s.container}
      contentContainerStyle={s.content}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
      }
    >
      {loadError ? (
        <View style={s.empty}>
          <MaterialIcons name="error-outline" size={64} color={theme.error} />
          <Text style={[s.emptyTitle, { color: theme.error }]}>{loadError}</Text>
          <TouchableOpacity onPress={onRefresh} style={s.retryButton}>
            <MaterialIcons name="refresh" size={20} color={theme.primary} />
            <Text style={s.retryText}>Reintentar</Text>
          </TouchableOpacity>
        </View>
      ) : items.length === 0 ? (
        <View style={s.empty}>
          <MaterialIcons name="history" size={64} color={theme.textSecondary} />
          <Text style={s.emptyTitle}>Sin inspecciones</Text>
          <Text style={s.emptyText}>
            Las inspecciones que realices aparecerán aquí
          </Text>
        </View>
      ) : (
        <>
          <View style={s.headerRow}>
            <Text style={s.countText}>{filteredItems.length} inspecciones</Text>
            <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
              {compareMode ? (
                <>
                  <TouchableOpacity onPress={() => { if (selectedIds.length === 2) navigation.navigate('Compare', { idA: selectedIds[0], idB: selectedIds[1] }); }}>
                    <Text style={[s.compareAction, { color: selectedIds.length === 2 ? theme.primary : theme.textSecondary, opacity: selectedIds.length === 2 ? 1 : 0.5 }]}>
                      Comparar{selectedIds.length === 2 ? ` (2)` : ''}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={toggleCompareMode}>
                    <Text style={[s.clearText, { color: theme.primary }]}>Cancelar</Text>
                  </TouchableOpacity>
                </>
              ) : (
                <>
                  <TouchableOpacity onPress={toggleCompareMode}>
                    <Text style={[s.clearText, { color: theme.primary }]}>Comparar</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={confirmClearHistory}>
                    <Text style={s.clearText}>Borrar todo</Text>
                  </TouchableOpacity>
                </>
              )}
            </View>
          </View>

          <View style={s.searchRow}>
            <MaterialIcons name="search" size={20} color={theme.textSecondary} />
            <TextInput
              style={s.searchInput}
              placeholder="Buscar por producto o lote..."
              placeholderTextColor={theme.textSecondary}
              value={searchQuery}
              onChangeText={setSearchQuery}
              autoCapitalize="none"
            />
            {searchQuery ? (
              <TouchableOpacity onPress={() => setSearchQuery('')}>
                <MaterialIcons name="close" size={18} color={theme.textSecondary} />
              </TouchableOpacity>
            ) : null}
          </View>

          {(searchQuery && filteredItems.length === 0) ? (
            <View style={s.empty}>
              <MaterialIcons name="search-off" size={48} color={theme.textSecondary} />
              <Text style={s.emptyText}>Sin resultados para "{searchQuery}"</Text>
            </View>
          ) : filteredItems.map((item) => {
            const icon = statusIcon(item.overall_status);
            const isSelected = selectedIds.includes(item.id);
            return (
              <TouchableOpacity
                key={item.id}
                style={[s.card, compareMode && isSelected && { borderColor: theme.primary, borderWidth: 2 }]}
                onPress={() =>
                  compareMode
                    ? toggleSelect(item.id)
                    : navigation.navigate('InspectionDetail', { inspectionId: item.id })
                }
                onLongPress={compareMode ? undefined : () => confirmDeleteItem(item.id)}
              >
                {compareMode ? (
                  <View style={[s.checkbox, isSelected && { backgroundColor: theme.primary, borderColor: theme.primary }]}>
                    {isSelected && <MaterialIcons name="check" size={16} color="#fff" />}
                  </View>
                ) : (
                  <MaterialIcons name={icon.name} size={24} color={icon.color} />
                )}
                <View style={s.cardInfo}>
                  <Text style={s.cardTitle}>
                    {item.estimated_width_cm} × {item.estimated_height_cm} cm
                  </Text>
                  {item.product_name ? (
                    <Text style={s.cardSubtitle} numberOfLines={1}>{item.product_name}</Text>
                  ) : null}
                  <Text style={s.cardDate}>{formatDate(item.created_at)}</Text>
                </View>
                <MaterialIcons
                  name="chevron-right"
                  size={20}
                  color={theme.textSecondary}
                />
              </TouchableOpacity>
            );
          })}
        </>
      )}
    </ScrollView>
  );
}

function makeStyles(theme: ReturnType<typeof useTheme>['theme']) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.background },
    content: { padding: 16, flexGrow: 1 },
    empty: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 8 },
    emptyTitle: {
      fontSize: 18,
      fontWeight: '600',
      color: theme.text,
      marginTop: 8,
    },
    emptyText: { fontSize: 14, color: theme.textSecondary },
    headerRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 12,
    },
    countText: { fontSize: 14, color: theme.textSecondary },
    clearText: { fontSize: 14, color: theme.error, fontWeight: '600' },
    searchRow: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: theme.surface,
      borderRadius: 12,
      paddingHorizontal: 12,
      height: 44,
      marginBottom: 12,
      borderWidth: 1,
      borderColor: theme.border,
      gap: 8,
    },
    searchInput: {
      flex: 1,
      fontSize: 14,
      color: theme.text,
    },
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: theme.surface,
      borderRadius: 12,
      padding: 16,
      marginBottom: 8,
      borderWidth: 1,
      borderColor: theme.border,
      gap: 12,
    },
    cardInfo: { flex: 1 },
    cardTitle: {
      fontSize: 15,
      fontWeight: '600',
      color: theme.text,
    },
    cardDate: {
      fontSize: 12,
      color: theme.textSecondary,
      marginTop: 2,
    },
    cardSubtitle: {
      fontSize: 13,
      color: theme.textSecondary,
      marginTop: 1,
    },
    retryButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginTop: 12,
      padding: 10,
    },
    retryText: {
      fontSize: 14,
      color: theme.primary,
      fontWeight: '600',
    },
    compareAction: {
      fontSize: 14,
      fontWeight: '600',
    },
    checkbox: {
      width: 24,
      height: 24,
      borderRadius: 6,
      borderWidth: 2,
      borderColor: theme.border,
      justifyContent: 'center',
      alignItems: 'center',
    },
  });
}
