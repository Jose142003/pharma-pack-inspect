import { useState, useEffect, useRef } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView, Alert, SafeAreaView,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import {
  purchaseProduct, restorePurchases, initConnection, getAvailableProducts,
  SUBSCRIPTION_PRODUCTS,
} from '../services/purchases';
import type { ProductId } from '../services/purchases';

type Props = {
  onSubscribed: () => void;
};

export default function SubscriptionScreen({ onSubscribed }: Props) {
  const { theme } = useTheme();
  const { user } = useAuth();
  const navigation = useNavigation();
  const [selectedPlan, setSelectedPlan] = useState<ProductId>('empresa_monthly');
  const [subscribing, setSubscribing] = useState(false);
  const [products, setProducts] = useState(SUBSCRIPTION_PRODUCTS);
  const onSubscribedRef = useRef(onSubscribed);
  onSubscribedRef.current = onSubscribed;

  useEffect(() => {
    initConnection().then(() => getAvailableProducts().then(setProducts));
  }, []);

  const PLANS = products.map((p) => ({
    ...p,
    label: p.period === 'monthly' ? 'Cobra cada mes' : p.period === 'annual' ? 'Cobra cada año' : 'Pago único',
    features: [
      'Inspecciones ilimitadas',
      'Exportar a PDF',
      'Notas y reportes',
      'Estadísticas de calidad',
      'Soporte prioritario',
    ],
    recommended: p.id === 'empresa_monthly',
  }));

  function getEndDateForPlan(productId: ProductId): number {
    const now = new Date();
    const plan = products.find(p => p.id === productId);
    if (plan?.period === 'annual') return new Date(now.getFullYear() + 1, now.getMonth(), 1).getTime();
    if (plan?.period === 'monthly') return new Date(now.getFullYear(), now.getMonth() + 1, 1).getTime();
    return new Date(now.getFullYear() + 10, now.getMonth(), 1).getTime();
  }

  async function handleSubscribe() {
    if (!user) { Alert.alert('Error', 'Debes iniciar sesión primero'); return; }
    setSubscribing(true);
    try {
      const success = await purchaseProduct(selectedPlan, user.id);
      if (success) {
        onSubscribedRef.current();
        if (navigation.canGoBack()) navigation.goBack();
      } else {
        Alert.alert(
          'Google Play no disponible',
          'No se pudo conectar con Google Play. ¿Deseas activar modo prueba?',
          [
            { text: 'Cancelar', style: 'cancel' },
            { text: 'Activar prueba', onPress: async () => {
              const DB = await import('../database');
              await DB.saveSubscription(user.id, selectedPlan, 'active', getEndDateForPlan(selectedPlan));
              onSubscribedRef.current();
              if (navigation.canGoBack()) navigation.goBack();
            }},
          ]
        );
      }
    } catch (e) {
      Alert.alert('Error', 'No se pudo procesar: ' + (e instanceof Error ? e.message : String(e)));
    } finally { setSubscribing(false); }
  }

  async function handleSkip() {
    if (!user) return;
    setSubscribing(true);
    try {
      const DB = await import('../database');
      await DB.saveSubscription(user.id, 'free_trial', 'trial', Date.now() + 7 * 24 * 60 * 60 * 1000);
      onSubscribedRef.current();
      if (navigation.canGoBack()) navigation.goBack();
    } catch (e) {
      Alert.alert('Error', 'No se pudo procesar: ' + (e instanceof Error ? e.message : String(e)));
    } finally { setSubscribing(false); }
  }

  async function handleRestore() {
    if (!user) return;
    setSubscribing(true);
    try {
      const restored = await restorePurchases(user.id);
      if (restored) {
        Alert.alert('Restaurado', 'Se restauraron tus compras anteriores');
        onSubscribedRef.current();
        if (navigation.canGoBack()) navigation.goBack();
      } else {
        Alert.alert('Sin compras', 'No se encontraron compras anteriores');
      }
    } catch { Alert.alert('Error', 'No se pudieron restaurar las compras');
    } finally { setSubscribing(false); }
  }

  const selectedPlanData = PLANS.find((p) => p.id === selectedPlan)!;
  const s = makeStyles(theme);

  return (
    <SafeAreaView style={s.container}>
    <ScrollView contentContainerStyle={s.content}>
      <View style={s.header}>
        <MaterialIcons name="workspace-premium" size={56} color={theme.primary} />
        <Text style={s.title}>Actualiza tu cuenta</Text>
        <Text style={s.subtitle}>Desbloquea todas las funciones empresariales para tu negocio</Text>
      </View>

      {PLANS.map((plan) => {
        const selected = selectedPlan === plan.id;
        return (
          <TouchableOpacity key={plan.id} style={[s.planCard, selected && s.planCardSelected]} onPress={() => setSelectedPlan(plan.id)} activeOpacity={0.7}>
            {plan.recommended && <View style={s.recommendedBadge}><Text style={s.recommendedText}>Recomendado</Text></View>}
            <View style={s.planHeader}>
              <View style={{ flex: 1 }}>
                <Text style={s.planTitle}>{plan.title}</Text>
                <Text style={s.planLabel}>{plan.label}</Text>
              </View>
              <View style={s.planPrice}>
                <Text style={s.planPriceValue}>{plan.price}</Text>
                <Text style={s.planPricePeriod}>{plan.period === 'monthly' ? '/mes' : plan.period === 'annual' ? '/año' : ''}</Text>
              </View>
            </View>
            <View style={s.planFeatures}>
              {plan.features.map((f, i) => (
                <View key={i} style={s.featureRow}>
                  <MaterialIcons name="check" size={16} color={theme.success} />
                  <Text style={s.featureText}>{f}</Text>
                </View>
              ))}
            </View>
          </TouchableOpacity>
        );
      })}

      <TouchableOpacity style={[s.subscribeButton, subscribing && { opacity: 0.6 }]} onPress={handleSubscribe} disabled={subscribing} activeOpacity={0.7}>
        <MaterialIcons name="lock" size={18} color="#fff" />
        <Text style={s.subscribeText}>{subscribing ? 'Procesando...' : `Suscribirse por ${selectedPlanData.price}`}</Text>
      </TouchableOpacity>

      <TouchableOpacity style={s.skipButton} onPress={handleSkip} disabled={subscribing} activeOpacity={0.7}>
        <Text style={s.skipText}>Probar 7 días gratis</Text>
      </TouchableOpacity>

      <TouchableOpacity style={s.restoreButton} onPress={handleRestore} disabled={subscribing} activeOpacity={0.7}>
        <MaterialIcons name="restore" size={16} color={theme.textSecondary} />
        <Text style={s.restoreText}>Restaurar compra</Text>
      </TouchableOpacity>

      <Text style={s.secureText}>Pago seguro procesado por Google Play Store. Puedes cancelar en cualquier momento.</Text>
    </ScrollView>
    </SafeAreaView>
  );
}

function makeStyles(theme: ReturnType<typeof useTheme>['theme']) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.background },
    content: { padding: 16, paddingBottom: 40 },
    header: { alignItems: 'center', paddingTop: 40, paddingBottom: 24 },
    title: { fontSize: 24, fontWeight: '800', color: theme.text, marginTop: 12 },
    subtitle: { fontSize: 14, color: theme.textSecondary, textAlign: 'center', marginTop: 8, lineHeight: 20, paddingHorizontal: 20 },
    planCard: { backgroundColor: theme.surface, borderRadius: 16, padding: 16, borderWidth: 2, borderColor: theme.border, marginBottom: 12, position: 'relative' },
    planCardSelected: { borderColor: theme.primary },
    recommendedBadge: { position: 'absolute', top: -10, left: 16, backgroundColor: theme.primary, paddingHorizontal: 12, paddingVertical: 3, borderRadius: 10 },
    recommendedText: { color: '#fff', fontSize: 11, fontWeight: '700' },
    planHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
    planTitle: { fontSize: 18, fontWeight: '700', color: theme.text, flexShrink: 1 },
    planLabel: { fontSize: 12, color: theme.textSecondary, marginTop: 2, flexShrink: 1 },
    planPrice: { alignItems: 'flex-end', flexShrink: 0 },
    planPriceValue: { fontSize: 24, fontWeight: '800', color: theme.text },
    planPricePeriod: { fontSize: 12, color: theme.textSecondary },
    planFeatures: { marginTop: 12, gap: 6 },
    featureRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
    featureText: { fontSize: 13, color: theme.textSecondary, flex: 1 },
    subscribeButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: theme.primary, padding: 16, borderRadius: 14, marginTop: 8, gap: 8 },
    subscribeText: { color: '#fff', fontSize: 17, fontWeight: '700' },
    skipButton: { padding: 14, alignItems: 'center', marginTop: 4 },
    skipText: { fontSize: 14, color: theme.textSecondary, fontWeight: '500' },
    restoreButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', padding: 12, gap: 6 },
    restoreText: { fontSize: 13, color: theme.textSecondary },
    secureText: { fontSize: 11, color: theme.textSecondary, textAlign: 'center', marginTop: 16, lineHeight: 16 },
  });
}
