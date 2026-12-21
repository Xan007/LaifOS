import { SyncConnectedError } from "@laifos/core";
import { isCryptoError } from '@laifos/crypto';

export function formatVaultError(error: unknown, fallback = 'Algo salió mal. Intenta de nuevo.'): string {
  if (error instanceof SyncConnectedError) return error.message;
  if (isCryptoError(error)) {
    switch (error.code) {
      case 'INVALID_PASSWORD':
        return 'La contraseña no coincide.';
      case 'INVALID_BACKUP':
        return 'El archivo no parece ser un respaldo .laifos válido.';
      case 'BACKUP_TOO_LARGE':
        return 'El archivo supera el límite permitido de 64 MiB.';
      case 'UNSUPPORTED_VERSION':
        return 'Esta versión de archivo no es compatible.';
      case 'INVALID_SEALED_BOX':
        return 'No se pudo abrir la nota sellada.';
      case 'INVALID_KDF_PARAMS':
        return 'Los parámetros de cifrado del archivo no son válidos.';
      case 'INVALID_INPUT':
        return 'Revisa los datos ingresados.';
      default:
        return fallback;
    }
  }
  return fallback;
}
