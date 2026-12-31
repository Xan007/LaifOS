import { fromBase64Url, toBase64Url, utf8Encode, wipeBytes } from '@laifos/crypto';

const STORAGE_PREFIX = 'laifos-passkey-v1:';

interface StoredPasskeyRecord {
  v: 1;
  vaultId: string;
  credentialId: string;
  prfSalt: string;
  iv: string;
  ct: string;
}

type PrfExtensionOutputs = {
  prf?: {
    enabled?: boolean;
    results?: { first?: ArrayBuffer };
  };
};

function storageKey(vaultId: string): string {
  return `${STORAGE_PREFIX}${vaultId}`;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

export function isPasskeySupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.PublicKeyCredential !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    typeof navigator.credentials?.create === 'function' &&
    typeof navigator.credentials?.get === 'function' &&
    typeof crypto?.subtle !== 'undefined'
  );
}

export function hasStoredPasskey(vaultId: string): boolean {
  if (typeof localStorage === 'undefined' || !vaultId) return false;
  return localStorage.getItem(storageKey(vaultId)) !== null;
}

export function removeStoredPasskey(vaultId: string): void {
  if (typeof localStorage === 'undefined' || !vaultId) return;
  localStorage.removeItem(storageKey(vaultId));
}

async function deriveWrappingKey(prfOutput: ArrayBuffer, vaultId: string): Promise<CryptoKey> {
  const baseKey = await crypto.subtle.importKey(
    'raw',
    prfOutput,
    { name: 'HKDF' },
    false,
    ['deriveKey'],
  );
  return crypto.subtle.deriveKey(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: utf8Encode('laifos-v1|passkey-hkdf-salt'),
      info: utf8Encode(`laifos-v1|passkey-wrap|${vaultId}`),
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

function buildAad(vaultId: string, credentialId: string): Uint8Array {
  return utf8Encode(`laifos-v1|passkey|${vaultId}|${credentialId}`);
}

async function verifyPasskey(credIdBytes: Uint8Array, prfSalt: Uint8Array) {
  const challenge = crypto.getRandomValues(new Uint8Array(32));

  const assertion = (await navigator.credentials.get({
    publicKey: {
      challenge: toArrayBuffer(challenge),
      allowCredentials: [{ type: 'public-key', id: toArrayBuffer(credIdBytes) }],
      userVerification: 'required',
      extensions: {
        prf: { eval: { first: toArrayBuffer(prfSalt) } },
      } as AuthenticationExtensionsClientInputs,
    },
  })) as PublicKeyCredential | null;

  if (!assertion) {
    throw new Error('No se completó la verificación biométrica.');
  }
  const ext = assertion.getClientExtensionResults() as PrfExtensionOutputs;
  const prfOutput = ext.prf?.results?.first;
  if (!prfOutput) {
    throw new Error('El autenticador no devolvió la llave biométrica (PRF).');
  }

  return prfOutput;
}

export async function enrollPasskey(vaultId: string, masterKey: Uint8Array): Promise<void> {
  if (!isPasskeySupported()) {
    throw new Error('Tu navegador o dispositivo no soporta Passkeys con PRF.');
  }
  const challenge = crypto.getRandomValues(new Uint8Array(32));
  const prfSalt = crypto.getRandomValues(new Uint8Array(32));
  const userId = utf8Encode(vaultId.slice(0, 32));

  const credential = (await navigator.credentials.create({
    publicKey: {
      challenge: toArrayBuffer(challenge),
      rp: { name: 'LaifOS' },
      user: {
        id: toArrayBuffer(userId),
        name: 'laifos-vault',
        displayName: 'Bóveda LaifOS',
      },
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 },
        { type: 'public-key', alg: -257 },
      ],
      authenticatorSelection: {
        authenticatorAttachment: 'platform',
        residentKey: 'preferred',
        userVerification: 'required',
      },
      extensions: {
        prf: { eval: { first: toArrayBuffer(prfSalt) } },
      } as AuthenticationExtensionsClientInputs,
    },
  })) as PublicKeyCredential | null;

  if (!credential) {
    throw new Error('No se pudo crear la llave biométrica.');
  }
  const ext = credential.getClientExtensionResults() as PrfExtensionOutputs;
  // Some platform authenticators only evaluate PRF during an assertion.
  const prfOutput = ext.prf?.results?.first ?? (ext.prf?.enabled
    ? await verifyPasskey(new Uint8Array(credential.rawId), prfSalt)
    : undefined);
  if (!prfOutput) {
    throw new Error('Este navegador o autenticador aún no soporta cifrado biométrico (WebAuthn PRF).');
  }

  const credentialId = toBase64Url(new Uint8Array(credential.rawId));
  const wrapKey = await deriveWrappingKey(prfOutput, vaultId);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: toArrayBuffer(iv), additionalData: toArrayBuffer(buildAad(vaultId, credentialId)) },
      wrapKey,
      toArrayBuffer(masterKey),
    ),
  );

  const record: StoredPasskeyRecord = {
    v: 1,
    vaultId,
    credentialId,
    prfSalt: toBase64Url(prfSalt),
    iv: toBase64Url(iv),
    ct: toBase64Url(ct),
  };
  localStorage.setItem(storageKey(vaultId), JSON.stringify(record));
}

export async function unwrapMasterKeyWithPasskey(vaultId: string): Promise<Uint8Array> {
  if (!isPasskeySupported()) {
    throw new Error('Tu navegador o dispositivo no soporta Passkeys.');
  }
  const raw = localStorage.getItem(storageKey(vaultId));
  if (!raw) {
    throw new Error('No hay una huella / Passkey configurada en este dispositivo.');
  }
  const record = JSON.parse(raw) as StoredPasskeyRecord;
  if (record.vaultId !== vaultId) throw new Error('La passkey pertenece a otra bóveda.');
  const prfOutput = await verifyPasskey(fromBase64Url(record.credentialId), fromBase64Url(record.prfSalt));
  const wrapKey = await deriveWrappingKey(prfOutput, record.vaultId);
  const plain = new Uint8Array(
    await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: toArrayBuffer(fromBase64Url(record.iv)),
        additionalData: toArrayBuffer(buildAad(record.vaultId, record.credentialId)),
      },
      wrapKey,
      toArrayBuffer(fromBase64Url(record.ct)),
    ),
  );
  return plain;
}

export function wipeUnwrappedKey(bytes: Uint8Array | undefined): void {
  if (bytes) wipeBytes(bytes);
}
