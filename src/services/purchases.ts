import { Platform } from 'react-native';
import {
  initConnection as expoInitConnection,
  fetchProducts as expoFetchProducts,
  requestPurchase as expoRequestPurchase,
  finishTransaction as expoFinishTransaction,
  getAvailablePurchases,
  purchaseUpdatedListener,
  purchaseErrorListener,
} from 'expo-iap';
import * as DB from '../database';

export type ProductId = 'personal_unlock' | 'empresa_monthly' | 'empresa_annual';

export type PurchaseState = 'purchased' | 'expired' | 'pending' | 'cancelled';

export interface SubscriptionProduct {
  id: ProductId;
  title: string;
  description: string;
  price: string;
  period: 'once' | 'monthly' | 'annual';
}

export const SUBSCRIPTION_PRODUCTS: SubscriptionProduct[] = [
  {
    id: 'personal_unlock',
    title: 'Desbloqueo Personal',
    description: 'Acceso de por vida a funciones Personal',
    price: '$9.99',
    period: 'once',
  },
  {
    id: 'empresa_monthly',
    title: 'Empresa Mensual',
    description: 'Acceso completo empresarial por mes',
    price: '$19.99',
    period: 'monthly',
  },
  {
    id: 'empresa_annual',
    title: 'Empresa Anual',
    description: 'Acceso completo empresarial con 2 meses gratis',
    price: '$199.99',
    period: 'annual',
  },
];

let connected = false;
let purchaseUpdateSub: { remove: () => void } | null = null;
let purchaseErrorSub: { remove: () => void } | null = null;
let pendingResolve: ((success: boolean) => void) | null = null;

export async function initConnection(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  try {
    await expoInitConnection();
    connected = true;

    if (purchaseUpdateSub) purchaseUpdateSub.remove();
    if (purchaseErrorSub) purchaseErrorSub.remove();

    purchaseUpdateSub = purchaseUpdatedListener(async (purchase) => {
      try {
        await expoFinishTransaction({ purchase, isConsumable: false });
        if (pendingResolve) { pendingResolve(true); pendingResolve = null; }
      } catch (e) {
        console.warn('finishTransaction error:', e);
        if (pendingResolve) { pendingResolve(false); pendingResolve = null; }
      }
    });

    purchaseErrorSub = purchaseErrorListener((error) => {
      console.warn('Purchase error:', error.message);
      if (pendingResolve) { pendingResolve(false); pendingResolve = null; }
    });

    return true;
  } catch {
    console.warn('IAP connection failed');
    return false;
  }
}

export async function getAvailableProducts(): Promise<SubscriptionProduct[]> {
  if (Platform.OS !== 'android' || !connected) return SUBSCRIPTION_PRODUCTS;
  try {
    const subsSkus = SUBSCRIPTION_PRODUCTS.filter(p => p.period !== 'once').map(p => p.id);
    const inappSkus = SUBSCRIPTION_PRODUCTS.filter(p => p.period === 'once').map(p => p.id);

    const remoteAll: any[] = [];
    if (subsSkus.length > 0) {
      const subs = await expoFetchProducts({ skus: subsSkus, type: 'subs' });
      if (Array.isArray(subs)) remoteAll.push(...subs);
    }
    if (inappSkus.length > 0) {
      const inapp = await expoFetchProducts({ skus: inappSkus, type: 'in-app' });
      if (Array.isArray(inapp)) remoteAll.push(...inapp);
    }

    if (remoteAll.length === 0) return SUBSCRIPTION_PRODUCTS;
    return SUBSCRIPTION_PRODUCTS.map(p => {
      const remote = remoteAll.find((r: any) => r.id === p.id);
      return remote ? { ...p, price: (remote as any).displayPrice ?? p.price } : p;
    });
  } catch {
    return SUBSCRIPTION_PRODUCTS;
  }
}

export async function purchaseProduct(productId: ProductId, userId: string): Promise<boolean> {
  if (Platform.OS !== 'android' || !connected) {
    return false;
  }
  try {
    const product = SUBSCRIPTION_PRODUCTS.find(p => p.id === productId);
    const productType = product?.period === 'once' ? 'in-app' : 'subs';

    const result = new Promise<boolean>((resolve) => {
      pendingResolve = resolve;
      expoRequestPurchase({
        request: { google: { skus: [productId] } },
        type: productType,
      } as any).catch((e) => {
        console.warn('requestPurchase error:', e);
        if (pendingResolve) { pendingResolve(false); pendingResolve = null; }
      });
    });

    const success = await result;
    if (success) {
      await saveLocalPurchase(productId, userId);
    }
    return success;
  } catch (e) {
    console.warn('Purchase failed:', e);
    return false;
  }
}

export async function restorePurchases(userId: string): Promise<boolean> {
  if (Platform.OS !== 'android' || !connected) {
    const sub = await DB.getSubscription(userId);
    return !!sub;
  }
  try {
    const purchases = await getAvailablePurchases();
    if (!purchases || purchases.length === 0) return false;

    for (const purchase of purchases) {
      const productId = (purchase as any).productId as ProductId;
      if (SUBSCRIPTION_PRODUCTS.some(p => p.id === productId)) {
        await saveLocalPurchase(productId, userId);
      }
    }
    return true;
  } catch (e) {
    console.warn('Restore failed:', e);
    return false;
  }
}

export function cleanupIap(): void {
  if (purchaseUpdateSub) { purchaseUpdateSub.remove(); purchaseUpdateSub = null; }
  if (purchaseErrorSub) { purchaseErrorSub.remove(); purchaseErrorSub = null; }
}

async function saveLocalPurchase(productId: ProductId, userId: string): Promise<void> {
  const now = Date.now();
  const period = SUBSCRIPTION_PRODUCTS.find(p => p.id === productId)?.period;
  let endDate = now;
  if (period === 'monthly') endDate = now + 30 * 24 * 60 * 60 * 1000;
  else if (period === 'annual') endDate = now + 365 * 24 * 60 * 60 * 1000;
  else endDate = now + 365 * 24 * 60 * 60 * 1000;

  await DB.saveSubscription(userId, productId, 'active', endDate);
}

export async function isPremiumActive(userId: string): Promise<boolean> {
  const sub = await DB.getSubscription(userId);
  if (!sub) return false;
  if (sub.end_date < Date.now()) return false;
  return sub.status === 'active';
}

export async function getPurchaseState(userId: string): Promise<PurchaseState> {
  const sub = await DB.getSubscription(userId);
  if (!sub) return 'expired';
  if (sub.end_date < Date.now()) return 'expired';
  if (sub.status === 'active') return 'purchased';
  return sub.status as PurchaseState;
}
