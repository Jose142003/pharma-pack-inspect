import { View, Text, StyleSheet, TouchableOpacity, Image } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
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
];

export default function HomeScreen({ navigation }: Props) {
  const { theme } = useTheme();
  const { user, inspectionCount } = useAuth();
  const s = makeStyles(theme);

  return (
    <View style={s.container}>
      <View style={s.header}>
        <View style={s.avatarCircle}>
          {user?.profilePhoto ? (
            <Image source={{ uri: user.profilePhoto }} style={s.avatarImage} />
          ) : (
            <MaterialIcons name="medication" size={36} color={theme.primary} />
          )}
        </View>
        <Text style={s.welcome}>Bienvenido, {user?.username}</Text>
        <Text style={s.subtitle}>
          {inspectionCount} inspección{inspectionCount !== 1 ? 'es' : ''} realizada{inspectionCount !== 1 ? 's' : ''}
        </Text>
      </View>

      <View style={s.menuGrid}>
        {MENU_ITEMS.map((item) => (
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
    </View>
  );
}

function makeStyles(theme: ReturnType<typeof useTheme>['theme']) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: theme.background,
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
      flexDirection: 'row',
      flexWrap: 'wrap',
      padding: 16,
      gap: 16,
    },
    menuCard: {
      width: '46%',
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
  });
}
