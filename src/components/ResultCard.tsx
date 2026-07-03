import { View, Text, StyleSheet } from 'react-native';
import { useTheme } from '../context/ThemeContext';

interface ResultCardProps {
  title: string;
  children: React.ReactNode;
  status?: 'ok' | 'warning' | 'error';
}

const statusColors = {
  ok: '#22C55E',
  warning: '#F59E0B',
  error: '#EF4444',
};

const statusBgColors = {
  ok: 'rgba(34,197,94,0.12)',
  warning: 'rgba(245,158,11,0.12)',
  error: 'rgba(239,68,68,0.12)',
};

const statusLabels = {
  ok: '✓ OK',
  warning: '⚠ Revisar',
  error: '✗ Error',
};

export function ResultCard({ title, children, status }: ResultCardProps) {
  const { theme } = useTheme();

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: theme.cardBg, borderLeftColor: status ? statusColors[status] : theme.border },
      ]}
    >
      <View style={styles.header}>
        <Text style={[styles.title, { color: theme.text }]}>{title}</Text>
        {status && (
          <View style={[styles.badge, { backgroundColor: statusBgColors[status] }]}>
            <Text style={[styles.badgeText, { color: statusColors[status] }]}>
              {statusLabels[status]}
            </Text>
          </View>
        )}
      </View>
      <View style={styles.content}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderLeftWidth: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  title: {
    fontSize: 16,
    fontWeight: '600',
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '600',
  },
  content: {
    gap: 4,
  },
});
