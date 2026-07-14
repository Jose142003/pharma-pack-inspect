import * as Crypto from 'expo-crypto';

const ITERATIONS = 10000;

function generateSalt(): string {
  const arr = new Uint8Array(16);
  for (let i = 0; i < 16; i++) {
    arr[i] = (Date.now() * Math.random() * 256) & 0xff;
  }
  return Array.from(arr).map(b => b.toString(16).padStart(2, '0')).join('');
}

export async function hashPassword(password: string, existingSalt?: string): Promise<string> {
  const salt = existingSalt || generateSalt();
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
