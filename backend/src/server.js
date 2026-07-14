import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { v4 as uuid } from 'uuid';
import { run, get, all, exec, initSchema } from './db.js';
import { verifyGooglePlayPurchase } from './services/googlePlay.js';

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'pharma-inspect-dev-secret';

app.use(cors());
app.use(express.json());

function authMiddleware(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Token requerido' });
  }
  try {
    const token = header.split(' ')[1];
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({ error: 'Token inválido' });
  }
}

// Auth

app.post('/api/auth/register', async (req, res) => {
  try {
    const { email, username, password, accountType } = req.body;
    if (!email || !username || !password) {
      return res.status(400).json({ error: 'Campos requeridos: email, username, password' });
    }

    const existing = await get('SELECT id FROM users WHERE email = ?', email.toLowerCase());
    if (existing) {
      return res.status(409).json({ error: 'Email ya registrado' });
    }

    const id = uuid();
    const hashed = await bcrypt.hash(password, 10);
    const now = Date.now();

    await run(
      'INSERT INTO users (id, email, username, password, account_type, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      id, email.toLowerCase(), username, hashed, accountType || 'personal', now
    );

    const token = jwt.sign(
      { id, email: email.toLowerCase(), accountType: accountType || 'personal' },
      JWT_SECRET,
      { expiresIn: '30d' }
    );

    res.status(201).json({
      id, email: email.toLowerCase(), username,
      accountType: accountType || 'personal', token,
    });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'Campos requeridos: email, password' });
    }

    const user = await get('SELECT * FROM users WHERE email = ?', email.toLowerCase());
    if (!user) {
      return res.status(401).json({ error: 'Credenciales inválidas' });
    }

    const match = await bcrypt.compare(password, user.password);
    if (!match) {
      return res.status(401).json({ error: 'Credenciales inválidas' });
    }

    const token = jwt.sign(
      { id: user.id, email: user.email, accountType: user.account_type },
      JWT_SECRET,
      { expiresIn: '30d' }
    );

    res.json({
      id: user.id, email: user.email, username: user.username,
      accountType: user.account_type, token,
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

// Receipt verification

app.post('/api/verify-receipt', async (req, res) => {
  try {
    const { purchaseToken, productId, userId } = req.body;
    if (!purchaseToken || !productId || !userId) {
      return res.status(400).json({ error: 'Campos requeridos: purchaseToken, productId, userId' });
    }

    const now = Date.now();
    let verificationResult;

    // Attempt real Google Play verification
    const gpResult = await verifyGooglePlayPurchase(productId, purchaseToken);

    if (gpResult.error === 'GOOGLE_PLAY_NOT_CONFIGURED') {
      // Dev mode: auto-approve when Google Play credentials not configured
      verificationResult = { verified: true, source: 'dev-fallback' };
      console.warn('[DEV] Google Play not configured — auto-approving purchase');
    } else if (gpResult.verified) {
      verificationResult = { verified: true, source: 'google-play-api', ...gpResult };
    } else {
      verificationResult = { verified: false, source: 'google-play-api', error: gpResult.error };
    }

    const receiptId = uuid();

    await run(
      `INSERT INTO receipts (id, user_id, subscription_id, purchase_token, product_id, verified, verification_response, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      receiptId, userId, null, purchaseToken, productId,
      verificationResult.verified ? 1 : 0,
      JSON.stringify(verificationResult), now
    );

    if (!verificationResult.verified) {
      return res.json({
        verified: false,
        error: verificationResult.error || 'La compra no pudo ser verificada por Google Play',
      });
    }

    const subId = uuid();
    const isAnnual = productId === 'annual_subscription';
    const periodEnd = isAnnual
      ? now + 365 * 24 * 60 * 60 * 1000
      : now + 30 * 24 * 60 * 60 * 1000;

    const existing = await get('SELECT id FROM subscriptions WHERE user_id = ?', userId);
    if (existing) {
      await run(
        `UPDATE subscriptions SET status = 'active', purchase_token = ?, product_id = ?,
         current_period_end = ?, updated_at = ? WHERE user_id = ?`,
        purchaseToken, productId, periodEnd, now, userId
      );
    } else {
      await run(
        `INSERT INTO subscriptions (id, user_id, plan, status, purchase_token, product_id,
         current_period_start, current_period_end, created_at, updated_at)
         VALUES (?, ?, ?, 'active', ?, ?, ?, ?, ?, ?)`,
        subId, userId, productId, purchaseToken, productId, now, periodEnd, now, now
      );
    }

    res.json({
      verified: true,
      subscriptionId: subId,
      expiresAt: periodEnd,
      source: verificationResult.source,
    });
  } catch (err) {
    console.error('Verify receipt error:', err);
    res.status(500).json({ error: 'Error al verificar recibo' });
  }
});

// Subscription status

async function handleSubscriptionStatus(userId) {
  if (!userId) return { active: false, plan: null, expiresAt: null };

  const sub = await get('SELECT * FROM subscriptions WHERE user_id = ?', userId);
  if (!sub) {
    return { active: false, plan: null, expiresAt: null };
  }

  const now = Date.now();
  const active = sub.status === 'active' && sub.current_period_end > now;

  if (!active && sub.status === 'active') {
    await run('UPDATE subscriptions SET status = ? WHERE id = ?', 'expired', sub.id);
  }

  return {
    active,
    plan: sub.plan,
    productId: sub.product_id,
    status: active ? sub.status : 'expired',
    currentPeriodStart: sub.current_period_start,
    currentPeriodEnd: sub.current_period_end,
    autoRenewing: !!sub.auto_renewing,
  };
}

app.get('/api/subscription/status', async (req, res) => {
  try {
    const result = await handleSubscriptionStatus(req.query.userId);
    res.json(result);
  } catch (err) {
    console.error('Subscription status error:', err);
    res.status(500).json({ error: 'Error al obtener estado' });
  }
});

app.post('/api/subscription/status', async (req, res) => {
  try {
    const result = await handleSubscriptionStatus(req.body.userId);
    res.json(result);
  } catch (err) {
    console.error('Subscription status error:', err);
    res.status(500).json({ error: 'Error al obtener estado' });
  }
});

// Google Play webhook

app.post('/api/webhook/google-play', (req, res) => {
  try {
    const notification = req.body;
    console.log('Google Play notification:', JSON.stringify(notification));
    res.status(200).json({ received: true });
  } catch (err) {
    console.error('Webhook error:', err);
    res.status(500).json({ error: 'Error procesando webhook' });
  }
});

// Health

app.get('/api/health', (_, res) => {
  res.json({ status: 'ok', timestamp: Date.now() });
});

// Start

async function start() {
  await initSchema();
  app.listen(PORT, () => {
    console.log(`Backend corriendo en http://localhost:${PORT}`);
    console.log(`Health: http://localhost:${PORT}/api/health`);
  });
}

start().catch((err) => {
  console.error('Error al iniciar:', err);
  process.exit(1);
});
