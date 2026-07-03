import { useState, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Dimensions,
  FlatList,
  TouchableOpacity,
  NativeSyntheticEvent,
  NativeScrollEvent,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { MaterialIcons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

const TUTORIAL_STEPS = [
  {
    icon: 'medication' as const,
    title: 'Inspección de Empaques',
    description:
      'Toma fotos de los 4 lados del empaque (frente, posterior, laterales) y la app analizará automáticamente todas las características físicas de forma agregada.',
  },
  {
    icon: 'camera-alt' as const,
    title: 'Captura Multi-Foto',
    description:
      'Sigue el indicador de pasos: toma una foto de cada lado del empaque. Puedes importar desde galería o eliminar fotos individualmente antes de analizar.',
  },
  {
    icon: 'straighten' as const,
    title: 'Detección de Dimensiones',
    description:
      'Estima el ancho y alto del empaque usando la cámara. La app analiza todas las fotos y muestra el resultado agregado.',
  },
  {
    icon: 'color-lens' as const,
    title: 'Análisis de Color, Defectos y Sello',
    description:
      'Detecta colores dominantes, consistencia del etiquetado, defectos visuales, e integridad del sello de seguridad en cada lado del empaque.',
  },
  {
    icon: 'qr-code-scanner' as const,
    title: 'Códigos de Barras y QR',
    description:
      'Escanea códigos de barras, QR y DataMatrix en vivo desde la cámara. El código escaneado se integra automáticamente al resultado final.',
  },
  {
    icon: 'description' as const,
    title: 'Datos Completos del Medicamento',
    description:
      'Después del análisis, completa los datos del medicamento: ingrediente activo, dosis, forma farmacéutica, fabricante, lote, fecha de vencimiento, GTIN, registro sanitario y condiciones de almacenamiento.',
  },
  {
    icon: 'save' as const,
    title: 'Guardar y Exportar',
    description:
      'Presiona "Guardar Inspección" para almacenar todo en la base de datos. Luego puedes ver el detalle completo, las fotos de todos los lados, y exportar un reporte de texto desde cualquier inspección guardada.',
  },
  {
    icon: 'history' as const,
    title: 'Historial y Seguimiento',
    description:
      'Accede al historial completo de inspecciones, revisa resultados anteriores, filtra por estado y exporta reportes para llevar trazabilidad farmacéutica.',
  },
  {
    icon: 'settings' as const,
    title: 'Personaliza tu Experiencia',
    description:
      'Activa el bloqueo con PIN o huella, cambia entre modo claro/oscuro, y gestiona tu perfil desde la pantalla de Ajustes.',
  },
];

export default function TutorialScreen() {
  const { theme } = useTheme();
  const { completeTutorial, dismissTutorial, user } = useAuth();
  const navigation = useNavigation();
  const flatListRef = useRef<FlatList>(null);
  const [currentIndex, setCurrentIndex] = useState(0);

  const handleScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const idx = Math.round(e.nativeEvent.contentOffset.x / SCREEN_WIDTH);
    setCurrentIndex(idx);
  };

  const finish = () => {
    if (user) {
      completeTutorial().then(() => {
        if (navigation.canGoBack()) {
          navigation.goBack();
        }
      }).catch(() => {});
    } else {
      dismissTutorial();
    }
  };

  const goNext = () => {
    if (currentIndex < TUTORIAL_STEPS.length - 1) {
      flatListRef.current?.scrollToIndex({ index: currentIndex + 1 });
    } else {
      finish();
    }
  };

  const s = makeStyles(theme);

  return (
    <View style={s.container}>
      <FlatList
        ref={flatListRef}
        data={TUTORIAL_STEPS}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={handleScroll}
        scrollEventThrottle={16}
        keyExtractor={(_, i) => String(i)}
        renderItem={({ item }) => (
          <View style={[s.page, { width: SCREEN_WIDTH }]}>
            <View style={s.iconCircle}>
              <MaterialIcons name={item.icon} size={64} color={theme.primary} />
            </View>
            <Text style={s.title}>{item.title}</Text>
            <Text style={s.description}>{item.description}</Text>
          </View>
        )}
      />

      <View style={s.footer}>
        <View style={s.dots}>
          {TUTORIAL_STEPS.map((_, i) => (
            <View
              key={i}
              style={[s.dot, i === currentIndex && s.dotActive]}
            />
          ))}
        </View>

        <View style={s.buttonRow}>
          <TouchableOpacity onPress={finish}>
            <Text style={s.skipText}>Saltar</Text>
          </TouchableOpacity>

          <TouchableOpacity style={s.nextButton} onPress={goNext}>
            <Text style={s.nextText}>
              {currentIndex === TUTORIAL_STEPS.length - 1
                ? '¡Comenzar!'
                : 'Siguiente'}
            </Text>
            <MaterialIcons
              name={
                currentIndex === TUTORIAL_STEPS.length - 1
                  ? 'check'
                  : 'arrow-forward'
              }
              size={20}
              color="#fff"
            />
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

function makeStyles(theme: ReturnType<typeof useTheme>['theme']) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.background },
    page: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      paddingHorizontal: 32,
    },
    iconCircle: {
      width: 140,
      height: 140,
      borderRadius: 70,
      backgroundColor: theme.primaryLight,
      justifyContent: 'center',
      alignItems: 'center',
      marginBottom: 32,
    },
    title: {
      fontSize: 24,
      fontWeight: '700',
      color: theme.text,
      textAlign: 'center',
      marginBottom: 12,
    },
    description: {
      fontSize: 15,
      color: theme.textSecondary,
      textAlign: 'center',
      lineHeight: 22,
    },
    footer: {
      paddingHorizontal: 24,
      paddingBottom: 48,
      paddingTop: 16,
    },
    dots: {
      flexDirection: 'row',
      justifyContent: 'center',
      gap: 8,
      marginBottom: 24,
    },
    dot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: theme.border,
    },
    dotActive: {
      width: 24,
      backgroundColor: theme.primary,
      borderRadius: 4,
    },
    buttonRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    skipText: {
      fontSize: 15,
      color: theme.textSecondary,
      fontWeight: '500',
    },
    nextButton: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: theme.primary,
      paddingHorizontal: 24,
      paddingVertical: 14,
      borderRadius: 12,
      gap: 6,
    },
    nextText: {
      color: '#fff',
      fontSize: 16,
      fontWeight: '600',
    },
  });
}
