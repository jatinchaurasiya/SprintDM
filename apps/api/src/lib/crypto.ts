const encoder = new TextEncoder();
const decoder = new TextDecoder();

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i]! ^ b[i]!;
  }
  return diff === 0;
}

async function importAesKey(base64Key: string): Promise<CryptoKey> {
  const raw = base64ToBytes(base64Key);
  if (raw.byteLength !== 32) {
    throw new Error('TOKEN_ENCRYPTION_KEY must decode to exactly 32 bytes (256-bit)');
  }
  return crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, [
    'encrypt',
    'decrypt',
  ]);
}

export async function encryptSecret(
  plaintext: string,
  base64Key: string,
): Promise<string> {
  const key = await importAesKey(base64Key);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    encoder.encode(plaintext),
  );
  return `${bytesToBase64(iv)}:${bytesToBase64(new Uint8Array(encrypted))}`;
}

export async function decryptSecret(
  payload: string,
  base64Key: string,
): Promise<string> {
  const [ivB64, cipherB64] = payload.split(':');
  if (!ivB64 || !cipherB64) {
    throw new Error('Invalid encrypted secret format');
  }
  const key = await importAesKey(base64Key);
  const decrypted = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: base64ToBytes(ivB64) },
    key,
    base64ToBytes(cipherB64),
  );
  return decoder.decode(decrypted);
}

export async function verifyMetaSignature(
  rawBody: string,
  signatureHeader: string | undefined,
  appSecret: string,
): Promise<boolean> {
  if (!signatureHeader || !signatureHeader.startsWith('sha256=')) {
    return false;
  }
  const expectedHex = signatureHeader.slice('sha256='.length).toLowerCase();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(appSecret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sigBuffer = await crypto.subtle.sign('HMAC', key, encoder.encode(rawBody));
  const computedHex = bytesToHex(new Uint8Array(sigBuffer));
  return constantTimeEqual(
    encoder.encode(computedHex),
    encoder.encode(expectedHex),
  );
}

export async function verifyAndParseMetaSignedRequest(
  signedRequest: string,
  appSecret: string,
): Promise<{ user_id?: string } | null> {
  const parts = signedRequest.split('.');
  if (parts.length !== 2) return null;
  const [encodedSig, payload] = parts as [string, string];

  const toStdB64 = (str: string) =>
    str.replace(/-/g, '+').replace(/_/g, '/') +
    '='.repeat((4 - (str.length % 4)) % 4);

  try {
    const sigBytes = base64ToBytes(toStdB64(encodedSig));
    const key = await crypto.subtle.importKey(
      'raw',
      encoder.encode(appSecret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign'],
    );
    const expectedSig = new Uint8Array(
      await crypto.subtle.sign('HMAC', key, encoder.encode(payload)),
    );
    if (!constantTimeEqual(sigBytes, expectedSig)) {
      return null;
    }
    const decoded = decoder.decode(base64ToBytes(toStdB64(payload)));
    const parsed = JSON.parse(decoded) as unknown;
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed as { user_id?: string };
  } catch {
    return null;
  }
}

function hexToBytes(hex: string): Uint8Array | null {
  if (hex.length === 0 || hex.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(hex)) {
    return null;
  }
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = parseInt(hex.slice(i, i + 2), 16);
  }
  return bytes;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const derived = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    keyMaterial,
    256,
  );
  return `pbkdf2_sha256$${PBKDF2_ITERATIONS}$${bytesToHex(salt)}$${bytesToHex(new Uint8Array(derived))}`;
}

// Cloudflare Workers WebCrypto (workerd) hard-caps PBKDF2 at 100,000 iterations.
// Using higher counts throws NotSupportedError and causes HTTP 500 on sign-up.
const PBKDF2_ITERATIONS = 100_000;

export async function verifyPassword(
  password: string,
  stored: string,
): Promise<boolean> {
  const parts = stored.split('$');
  const alg = parts[0];
  // Current format: pbkdf2_sha256$<iterations>$<salt>$<hash>
  // Legacy format:  pbkdf2_sha256$<salt>$<hash> (100k iterations)
  let iterations = 100_000;
  let saltHex = '';
  let hashHex = '';
  if (parts.length === 4 && /^\d+$/.test(parts[1] ?? '')) {
    iterations = Number(parts[1]);
    saltHex = parts[2] ?? '';
    hashHex = parts[3] ?? '';
  } else if (parts.length === 3) {
    saltHex = parts[1] ?? '';
    hashHex = parts[2] ?? '';
  }
  if (alg !== 'pbkdf2_sha256' || !saltHex || !hashHex) return false;
  if (!Number.isInteger(iterations) || iterations < 10_000 || iterations > 600_000) {
    return false;
  }
  const salt = hexToBytes(saltHex);
  const expected = hexToBytes(hashHex);
  if (!salt || !expected || salt.length !== 16 || expected.length !== 32) {
    return false;
  }
  try {
    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      encoder.encode(password),
      'PBKDF2',
      false,
      ['deriveBits'],
    );
    const derived = new Uint8Array(
      await crypto.subtle.deriveBits(
        { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
        keyMaterial,
        256,
      ),
    );
    return constantTimeEqual(derived, expected);
  } catch {
    return false;
  }
}

/** True when a stored hash predates the current iteration count. */
export function passwordHashNeedsRehash(stored: string): boolean {
  const parts = stored.split('$');
  if (parts.length !== 4) return true;
  const iterations = Number(parts[1]);
  return !Number.isFinite(iterations) || iterations < PBKDF2_ITERATIONS;
}
