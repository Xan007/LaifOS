/**
 * Typed cryptographic errors for @laifos/crypto.
 *
 * Messages are intentionally generic and never leak passwords, keys,
 * plaintext fragments, or internal Web Crypto error details.
 */

export type CryptoErrorCode =
  | "INVALID_PASSWORD"
  | "INVALID_KDF_PARAMS"
  | "INVALID_KEY"
  | "INVALID_INPUT"
  | "CORRUPTED_ENVELOPE"
  | "UNSUPPORTED_VERSION"
  | "AAD_MISMATCH"
  | "INVALID_SEALED_BOX"
  | "INVALID_BACKUP"
  | "INVALID_TOTP"
  | "BACKUP_TOO_LARGE";

export class CryptoError extends Error {
  readonly code: CryptoErrorCode;

  constructor(code: CryptoErrorCode, message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "CryptoError";
    this.code = code;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export function isCryptoError(error: unknown, code?: CryptoErrorCode): error is CryptoError {
  if (!(error instanceof CryptoError)) return false;
  return code === undefined ? true : error.code === code;
}
