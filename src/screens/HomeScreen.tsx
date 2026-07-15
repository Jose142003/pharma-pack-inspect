import { useState, useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image, ScrollView, RefreshControl } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { useIndustry } from '../context/IndustryContext';
import { useAuth } from '../context/AuthContext';
import { useFocusEffect } from '@react-navigation/native';
import { getExpiringInspections, ExpiringItem } from '../database';
import { daysUntilExpiration } from '../utils/dateUtils';
import { hexToRgba } from '../utils/colorUtils';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../types/navigation';

type Props = {
  navigation: NativeStackNavigationProp<RootStackParamList>;
};

const MENU_ITEMS = [
  {
    icon: 'camera-alt' as const,
    title: 'Inspección',
    description: 'Escanea y analiza empaques',
    screen: 'Inspection' as const,
    colorKey: 'primary' as const,
  },
  {
    icon: 'history' as const,
    title: 'Historial',
    description: 'Inspecciones guardadas',
    screen: 'History' as const,
    colorKey: 'success' as const,
  },
  {
    icon: 'sticky-note-2' as const,
    title: 'Notas',
    description: 'Notas y reportes guardados',
    screen: 'Notes' as const,
    colorKey: 'primary' as const,
  },
  {
    icon: 'settings' as const,
    title: 'Ajustes',
    description: 'Personaliza tu experiencia',
    screen: 'Settings' as const,
    colorKey: 'warning' as const,
  },
  {
    icon: 'info' as const,
    title: 'Tutorial',
    description: 'Guía de uso de la app',
    screen: 'Tutorial' as const,
    colorKey: 'textSecondary' as const,
  },
  {
    icon: 'bar-chart' as const,
    title: 'Estadísticas',
    description: 'Métricas de calidad',
    screen: 'Stats' as const,
    colorKey: 'primary' as const,
    empresaOnly: true,
  },
  {
    icon: 'notification-important' as const,
    title: 'Vencimientos',
    description: 'Productos por vencer',
    screen: 'Expiring' as const,
    colorKey: 'error' as const,
  },
];

function chunkArray<T>(arr: T[], size: number): T[][] {
  const result: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    result.push(arr.slice(i, i + size));
  }
  return result;
}

export default function HomeScreen({ navigation }: Props) {
  const { theme } = useTheme();
  const { user, inspectionCount } = useAuth();
  const { industry } = useIndustry();
  const s = makeStyles(theme);
  const [expiringItems, setExpiringItems] = useState<(ExpiringItem & { daysLeft: number | null })[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  useFocusEffect(
    useCallback(() => {
      loadExpiring().catch(() => {});
    }, [user])
  );

  async function loadExpiring() {
    if (!user) return;
    try {
      const data = await getExpiringInspections(user.id);
      const now = new Date();
      const soon = data
        .map((item) => ({ ...item, daysLeft: daysUntilExpiration(item.expiration_date) }))
        .filter((item) => item.daysLeft !== null && item.daysLeft <= 30)
        .slice(0, 3);
      setExpiringItems(soon);
    } catch {}
  }

  async function onRefresh() {
    setRefreshing(true);
    await loadExpiring();
    setRefreshing(false);
  }

  const visibleItems = MENU_ITEMS.filter(
    (item) => !item.empresaOnly || user?.accountType === 'empresa'
  );
  const rows = chunkArray(visibleItems, 2);

  return (
    <ScrollView
      style={s.container}
      contentContainerStyle={s.contentContainer}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      <View style={s.header}>
        <View style={s.avatarCircle}>
          {user?.profilePhoto ? (
            <Image source={{ uri: user.profilePhoto }} style={s.avatarImage} />
          ) : (
            <MaterialIcons name={industry.avatarIcon as any} size={36} color={theme.primary} />
          )}
        </View>
        <Text style={s.welcome}>{industry.welcomeMessage}, {user?.username}</Text>
        <Text style={s.subtitle}>
          {inspectionCount} inspección{inspectionCount !== 1 ? 'es' : ''} realizada{inspectionCount !== 1 ? 's' : ''}
        </Text>
      </View>

      {expiringItems.length > 0 && (
        <TouchableOpacity
          style={[s.expiringBanner, { backgroundColor: 'rgba(239,68,68,0.08)', borderColor: 'rgba(239,68,68,0.2)' }]}
          onPress={() => navigation.navigate('Expiring')}
          activeOpacity={0.7}
        >
          <View style={[s.expiringIconCircle, { backgroundColor: 'rgba(239,68,68,0.15)' }]}>
            <MaterialIcons name="notification-important" size={24} color={theme.error} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[s.expiringTitle, { color: theme.error }]}>
              {expiringItems.some((i) => i.daysLeft !== null && i.daysLeft! < 0)
                ? 'Productos vencidos'
                : 'Vencimientos próximos'}
            </Text>
            {expiringItems.slice(0, 2).map((item) => (
              <Text key={item.id} style={[s.expiringText, { color: theme.textSecondary }]} numberOfLines={1}>
                {item.product_name || 'Sin nombre'} —{' '}
                {item.daysLeft !== null && item.daysLeft < 0
                  ? `Vencido hace ${Math.abs(item.daysLeft)} días`
                  : `${item.daysLeft} días`}
              </Text>
            ))}
            {expiringItems.length > 2 && (
              <Text style={[s.expiringMore, { color: theme.textSecondary }]}>
                +{expiringItems.length - 2} más
              </Text>
            )}
          </View>
          <MaterialIcons name="chevron-right" size={24} color={theme.textSecondary} />
        </TouchableOpacity>
      )}

      <View style={s.menuGrid}>
        {rows.map((row, rowIndex) => (
          <View key={rowIndex} style={s.menuRow}>
            {row.map((item) => (
              <TouchableOpacity
                key={item.screen}
                style={s.menuCard}
                onPress={() => navigation.navigate(item.screen)}
              >
                <View style={[s.iconCircle, { backgroundColor: hexToRgba(theme[item.colorKey], 0.12) }]}>
                  <MaterialIcons name={item.icon} size={32} color={theme[item.colorKey]} />
                </View>
                <Text style={s.menuTitle}>{item.title}</Text>
                <Text style={s.menuDesc}>{item.description}</Text>
              </TouchableOpacity>
            ))}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

function makeStyles(theme: ReturnType<typeof useTheme>['theme']) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: theme.background,
    },
    contentContainer: {
      paddingBottom: 32,
    },
    header: {
      alignItems: 'center',
      paddingTop: 60,
      paddingBottom: 32,
      paddingHorizontal: 24,
      backgroundColor: theme.surface,
      borderBottomWidth: 1,
      borderBottomColor: theme.border,
    },
    avatarCircle: {
      width: 72,
      height: 72,
      borderRadius: 36,
      backgroundColor: theme.primaryLight,
      justifyContent: 'center',
      alignItems: 'center',
      marginBottom: 12,
    },
    avatarImage: {
      width: 72,
      height: 72,
      borderRadius: 36,
    },
    welcome: {
      fontSize: 22,
      fontWeight: '700',
      color: theme.text,
    },
    subtitle: {
      fontSize: 14,
      color: theme.textSecondary,
      marginTop: 4,
    },
    menuGrid: {
      padding: 16,
    },
    menuRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      marginBottom: 16,
    },
    menuCard: {
      width: '48%',
      backgroundColor: theme.surface,
      borderRadius: 16,
      padding: 20,
      alignItems: 'center',
      borderWidth: 1,
      borderColor: theme.border,
    },
    iconCircle: {
      width: 64,
      height: 64,
      borderRadius: 32,
      justifyContent: 'center',
      alignItems: 'center',
      marginBottom: 12,
    },
    menuTitle: {
      fontSize: 16,
      fontWeight: '700',
      color: theme.text,
      marginBottom: 4,
    },
    menuDesc: {
      fontSize: 12,
      color: theme.textSecondary,
      textAlign: 'center',
    },
    expiringBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      marginHorizontal: 16,
      marginTop: 16,
      padding: 14,
      borderRadius: 14,
      borderWidth: 1,
      gap: 12,
    },
    expiringIconCircle: {
      width: 44,
      height: 44,
      borderRadius: 22,
      justifyContent: 'center',
      alignItems: 'center',
    },
    expiringTitle: {
      fontSize: 14,
      fontWeight: '700',
      marginBottom: 2,
    },
    expiringText: {
      fontSize: 12,
      lineHeight: 17,
    },
    expiringMore: {
      fontSize: 11,
      marginTop: 2,
    },
  });
}
