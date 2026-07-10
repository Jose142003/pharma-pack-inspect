import { google } from 'googleapis';

const PACKAGE_NAME = process.env.GOOGLE_PLAY_PACKAGE_NAME || 'com.pharmainspect.app';

let authClient = null;

function getAuthClient() {
  if (authClient) return authClient;

  const keyFile = process.env.GOOGLE_SERVICE_ACCOUNT_KEY;
  if (keyFile) {
    authClient = new google.auth.JWT({
      keyFile,
      scopes: ['https://www.googleapis.com/auth/androidpublisher'],
    });
    return authClient;
  }

  const keyJson = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (keyJson) {
    try {
      const credentials = JSON.parse(keyJson);
      authClient = new google.auth.JWT({
        email: credentials.client_email,
        key: credentials.private_key,
        scopes: ['https://www.googleapis.com/auth/androidpublisher'],
      });
      return authClient;
    } catch {
      return null;
    }
  }

  return null;
}

export async function verifyGooglePlayPurchase(productId, purchaseToken) {
  const client = getAuthClient();
  if (!client) {
    return { verified: false, error: 'GOOGLE_PLAY_NOT_CONFIGURED' };
  }

  try {
    const androidpublisher = google.androidpublisher({ version: 'v3', auth: client });

    const isSubscription = productId === 'monthly_subscription' || productId === 'annual_subscription';

    if (isSubscription) {
      const res = await androidpublisher.purchases.subscriptions.get({
        packageName: PACKAGE_NAME,
        subscriptionId: productId,
        token: purchaseToken,
      });

      const purchase = res.data;
      const expiryMs = parseInt(purchase.expiryTimeMillis, 10);
      const now = Date.now();
      const active = expiryMs > now && purchase.paymentState === 1;

      return {
        verified: active,
        expiryTimeMillis: expiryMs,
        paymentState: purchase.paymentState,
        purchaseState: purchase.purchaseState,
        autoRenewing: purchase.autoRenewing,
        source: 'google-play-api',
      };
    }

    const res = await androidpublisher.purchases.products.get({
      packageName: PACKAGE_NAME,
      productId,
      token: purchaseToken,
    });

    const purchase = res.data;
    const consumed = purchase.consumptionState === 1;

    return {
      verified: consumed,
      purchaseState: purchase.purchaseState,
      consumptionState: purchase.consumptionState,
      source: 'google-play-api',
    };
  } catch (err) {
    const message = err?.response?.data?.error?.message || err?.message || 'Unknown error';
    return { verified: false, error: message };
  }
}
