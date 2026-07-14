import { useState, useEffect, useRef } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView, Alert, SafeAreaView,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useIAP, ErrorCode } from 'expo-iap';
import type { Purchase } from 'expo-iap';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { saveSubscription } from '../database';
import { verifyPurchase, SUBSCRIPTION_PRODUCTS } from '../services/purchases';
import type { ProductId } from '../services/purchases';

type Props = {
  onSubscribed: () => void;
};

const PLANS = SUBSCRIPTION_PRODUCTS.map((p) => ({
  ...p,
  label: p.period === 'monthly' ? 'Cobra el 1 de cada mes' : 'Cobra el 1 de cada año',
  features: [
    'Inspecciones ilimitadas',
    'Exportar a PDF',
    'Notas y reportes',
    'Estadísticas de calidad',
    'Soporte prioritario',
  ],
  recommended: p.id === 'annual_subscription',
}));

async function saveLocalSubscription(
  userId: string,
  planId: string,
  status: string,
  endDate: number
): Promise<void> {
  await saveSubscription(userId, planId, status, endDate);
}

export default function SubscriptionScreen({ onSubscribed }: Props) {
  const { theme } = useTheme();
  const { user } = useAuth();
  const navigation = useNavigation();
  const [selectedPlan, setSelectedPlan] = useState<ProductId>('annual_subscription');
  const [subscribing, setSubscribing] = useState(false);

  const onSubscribedRef = useRef(onSubscribed);
  onSubscribedRef.current = onSubscribed;
  const userRef = useRef(user);
  userRef.current = user;

  const { connected, requestPurchase, finishTransaction } = useIAP({
    onPurchaseSuccess: async (purchase: Purchase) => {
      setSubscribing(false);
      const currentUser = userRef.current;
      if (!currentUser) return;

      try {
        const productId = purchase.productId as ProductId;
        const verified = await verifyPurchase(
          productId,
          purchase.purchaseToken || '',
          currentUser.id
        );
        if (verified) {
          await finishTransaction({ purchase, isConsumable: false });
          const now = new Date();
          const isAnnual = productId === 'annual_subscription';
          const endDate = isAnnual
            ? new Date(now.getFullYear() + 1, now.getMonth(), 1).getTime()
            : new Date(now.getFullYear(), now.getMonth() + 1, 1).getTime();

          await saveLocalSubscription(currentUser.id, productId, 'active', endDate);
          onSubscribedRef.current();
          if (navigation.canGoBack()) navigation.goBack();
        } else {
          Alert.alert('Error', 'No se pudo verificar la compra');
        }
      } catch {
        Alert.alert('Error', 'No se pudo completar la compra');
      }
    },
    onPurchaseError: (error) => {
      setSubscribing(false);
      if (error.code === ErrorCode.UserCancelled) return;
      showBillingError(error.message);
    },
  });

  function getEndDateForPlan(productId: ProductId): number {
    const now = new Date();
    const isAnnual = productId === 'annual_subscription';
    return isAnnual
      ? new Date(now.getFullYear() + 1, now.getMonth(), 1).getTime()
      : new Date(now.getFullYear(), now.getMonth() + 1, 1).getTime();
  }

  function showBillingError(message?: string) {
    const currentUser = userRef.current;
    if (!currentUser) return;

    Alert.alert(
      'Google Play no disponible',
      `No se pudo conectar con Google Play para procesar el pago.\n\n` +
      `Motivo: ${message || 'Error desconocido'}\n\n` +
      `Esto es normal si la app aún no está publicada. Puedes activar la suscripción en modo de prueba para evaluar la app.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Activar modo prueba',
          onPress: () => handleLocalSubscribe(currentUser.id),
        },
      ]
    );
  }

  async function handleLocalSubscribe(userId: string) {
    setSubscribing(true);
    try {
      const endDate = getEndDateForPlan(selectedPlan);
      await saveLocalSubscription(userId, selectedPlan, 'active', endDate);
      onSubscribedRef.current();
      if (navigation.canGoBack()) navigation.goBack();
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.warn('handleLocalSubscribe error:', msg);
      Alert.alert('Error', 'No se pudo procesar: ' + msg);
      setSubscribing(false);
    }
  }

  async function handleSubscribe() {
    if (!user) {
      Alert.alert('Error', 'Debes iniciar sesión primero');
      return;
    }
    if (!connected) {
      showBillingError('Google Play Store no disponible');
      return;
    }
    setSubscribing(true);
    try {
      await requestPurchase({
        request: {
          google: { skus: [selectedPlan] },
          apple: { sku: selectedPlan },
        },
        type: 'subs',
      });
    } catch (e: any) {
      setSubscribing(false);
      showBillingError(e?.message);
    }
  }

  async function handleSkip() {
    if (!user) {
      Alert.alert('Error', 'Debes iniciar sesión primero');
      return;
    }
    setSubscribing(true);
    try {
      await saveLocalSubscription(
        user.id,
        'free_trial',
        'trial',
        Date.now() + 7 * 24 * 60 * 60 * 1000
      );
      onSubscribedRef.current();
      if (navigation.canGoBack()) navigation.goBack();
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.warn('handleSkip error:', msg);
      Alert.alert('Error', 'No se pudo procesar: ' + msg);
      setSubscribing(false);
    }
  }

  const s = makeStyles(theme);
  const selectedPlanData = PLANS.find((p) => p.id === selectedPlan)!;

  return (
    <SafeAreaView style={s.container}>
    <ScrollView contentContainerStyle={s.content}>
      <View style={s.header}>
        <MaterialIcons name="workspace-premium" size={56} color={theme.primary} />
        <Text style={s.title}>Actualiza tu cuenta</Text>
        <Text style={s.subtitle}>
          Desbloquea todas las funciones empresariales para tu negocio
        </Text>
      </View>

      {PLANS.map((plan) => {
        const selected = selectedPlan === plan.id;
        return (
          <TouchableOpacity
            key={plan.id}
            style={[s.planCard, selected && s.planCardSelected]}
            onPress={() => setSelectedPlan(plan.id)}
            activeOpacity={0.7}
          >
            {plan.recommended && (
              <View style={s.recommendedBadge}>
                <Text style={s.recommendedText}>Recomendado</Text>
              </View>
            )}
            <View style={s.planHeader}>
              <View style={{ flex: 1 }}>
                <Text style={s.planTitle}>{plan.title}</Text>
                <Text style={s.planLabel}>{plan.label}</Text>
              </View>
              <View style={s.planPrice}>
                <Text style={s.planPriceValue}>{plan.price}</Text>
                <Text style={s.planPricePeriod}>
                  {plan.period === 'monthly' ? '/mes' : '/año'}
                </Text>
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

      <TouchableOpacity
        style={[s.subscribeButton, (subscribing) && { opacity: 0.6 }]}
        onPress={handleSubscribe}
        disabled={subscribing}
        activeOpacity={0.7}
      >
        <MaterialIcons name="lock" size={18} color="#fff" />
        <Text style={s.subscribeText}>
          {subscribing
            ? 'Procesando...'
            : `Suscribirse por ${selectedPlanData.price}`}
        </Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={s.skipButton}
        onPress={handleSkip}
        disabled={subscribing}
        activeOpacity={0.7}
      >
        <Text style={s.skipText}>Probar 7 días gratis</Text>
      </TouchableOpacity>

      <Text style={s.secureText}>
        Pago seguro procesado por Google Play Store. Puedes cancelar en
        cualquier momento.
      </Text>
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
    planCard: {
      backgroundColor: theme.surface, borderRadius: 16, padding: 16,
      borderWidth: 2, borderColor: theme.border, marginBottom: 12, position: 'relative',
    },
    planCardSelected: { borderColor: theme.primary },
    recommendedBadge: {
      position: 'absolute', top: -10, left: 16,
      backgroundColor: theme.primary, paddingHorizontal: 12, paddingVertical: 3,
      borderRadius: 10,
    },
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
    subscribeButton: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
      backgroundColor: theme.primary, padding: 16, borderRadius: 14, marginTop: 8, gap: 8,
    },
    subscribeText: { color: '#fff', fontSize: 17, fontWeight: '700' },
    skipButton: { padding: 14, alignItems: 'center', marginTop: 4 },
    skipText: { fontSize: 14, color: theme.textSecondary, fontWeight: '500' },
    secureText: {
      fontSize: 11, color: theme.textSecondary, textAlign: 'center',
      marginTop: 16, lineHeight: 16,
    },
  });
}
