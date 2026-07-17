import * as Crypto from 'expo-crypto';

const ITERATIONS = 10000;

async function generateSalt(): Promise<string> {
  const uuid = Crypto.randomUUID();
  return uuid.replace(/-/g, '').slice(0, 32);
}

export async function hashPassword(password: string, existingSalt?: string): Promise<string> {
  const salt = existingSalt || await generateSalt();
  let hash = password + salt;
  for (let i = 0; i < ITERATIONS; i++) {
    hash = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, hash);
  }
  return `${salt}:${hash}`;
}

export async function verifyPassword(
  password: string,
  storedHash: string
): Promise<boolean> {
  const parts = storedHash.split(':');
  if (parts.length === 2) {
    const salt = parts[0];
    const hash = await hashPassword(password, salt);
    return hash === storedHash;
  }
  const legacyHash = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    password + 'pharma-salt-v1'
  );
  return legacyHash === storedHash;
}
