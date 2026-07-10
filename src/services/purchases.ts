export type ProductId = 'monthly_subscription' | 'annual_subscription';

export type PurchaseState = 'purchased' | 'expired' | 'pending' | 'cancelled';

export interface SubscriptionProduct {
  id: ProductId;
  title: string;
  description: string;
  price: string;
  period: 'monthly' | 'annual';
}

export const SUBSCRIPTION_PRODUCTS: SubscriptionProduct[] = [
  {
    id: 'monthly_subscription',
    title: 'Suscripción Mensual',
    description: 'Acceso completo a todas las funciones empresariales',
    price: '$9.99',
    period: 'monthly',
  },
  {
    id: 'annual_subscription',
    title: 'Suscripción Anual',
    description: 'Acceso completo con 2 meses gratis',
    price: '$99.99',
    period: 'annual',
  },
];

const API_URL = process.env.EXPO_PUBLIC_API_URL || '';
const USE_BACKEND = API_URL.length > 0 && API_URL !== 'http://localhost:3000';

export async function verifyPurchase(
  productId: ProductId,
  purchaseToken: string,
  userId?: string
): Promise<boolean> {
  if (!USE_BACKEND) return true;

  try {
    const response = await fetch(`${API_URL}/api/verify-receipt`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productId, purchaseToken, userId }),
    });
    const data = await response.json();
    return data.verified === true;
  } catch {
    return true;
  }
}

export async function getPurchaseState(
  userId: string
): Promise<PurchaseState> {
  try {
    const response = await fetch(`${API_URL}/api/subscription/status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId }),
    });
    const data = await response.json();
    return data.active ? 'purchased' : 'expired';
  } catch {
    return 'expired';
  }
}
