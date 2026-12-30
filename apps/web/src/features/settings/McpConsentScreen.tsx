import {
  DropboxFolderAdapter,
  vaultMetaSchema,
  type VaultMeta,
} from '@laifos/core';
import {
  deriveDelegatedDataKeyBytes,
  deriveMasterKey,
  fromBase64Url,
  toBase64Url,
  utf8Decode,
  wipeBytes,
} from '@laifos/crypto';
import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '../../components/ui/Controls';
import { PremiumAtmosphere } from '../../components/layout/PremiumAtmosphere';
import { authorize, ids } from '../sync/oauth';

interface ConsentDetails {
  requestId: string;
  clientName: string;
  scope: string;
  resource: string | null;
  expiresAt: string;
}

type PublicVaultMeta = Omit<VaultMeta, 'createdAt'>;
const publicMetaSchema = vaultMetaSchema.omit({ createdAt: true }).strict();

function normalizeOrigin(raw: string | null): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:' && parsed.hostname !== 'localhost' && parsed.hostname !== '127.0.0.1') {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

export function McpConsentScreen() {
  const params = new URLSearchParams(window.location.search);
  const [readOnly, setReadOnly] = useState(false);
  const requestId = params.get('request_id') ?? '';
  const mcpOrigin = normalizeOrigin(params.get('mcp_origin'));

  const [details, setDetails] = useState<ConsentDetails | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [dropboxRefreshToken, setDropboxRefreshToken] = useState<string | null>(null);
  const [vaultMeta, setVaultMeta] = useState<PublicVaultMeta | null>(null);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!requestId || !mcpOrigin) {
      setLoadError('Faltan parámetros de autorización MCP.');
      return;
    }
    let cancelled = false;
    void fetch(`${mcpOrigin}/oauth/request/${encodeURIComponent(requestId)}`)
      .then(async (res) => {
        if (!res.ok) throw new Error('La solicitud expiró o no es válida.');
        return (await res.json()) as ConsentDetails;
      })
      .then((data) => {
        if (!cancelled) setDetails(data);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'No se pudo cargar la solicitud.');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [requestId, mcpOrigin]);

  const handleConnectDropbox = async () => {
    setError(null);
    setBusy(true);
    try {
      const grant = await authorize('dropbox');
      if (!grant.credentials.refreshToken) {
        throw new Error('Dropbox no devolvió token offline. Vuelve a intentarlo.');
      }
      const adapter = new DropboxFolderAdapter(grant.credentials.accessToken);
      const files = await adapter.listFiles();
      const metaFile = files.find((f) => f.path === 'vault-meta.json');
      if (!metaFile) {
        throw new Error('No encontramos una bóveda de LaifOS en esta cuenta de Dropbox.');
      }
      const raw = await adapter.readFile(metaFile.id);
      const parsed = publicMetaSchema.parse(JSON.parse(utf8Decode(raw)));
      setDropboxRefreshToken(grant.credentials.refreshToken);
      setVaultMeta(parsed);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'No se pudo conectar Dropbox.');
    } finally {
      setBusy(false);
    }
  };

  const handleApprove = async (event: FormEvent) => {
    event.preventDefault();
    if (!mcpOrigin || !details || !dropboxRefreshToken || !vaultMeta || busy) return;
    if (!ids.dropbox) {
      setError('Falta configurar VITE_DROPBOX_CLIENT_ID en la app.');
      return;
    }
    setError(null);
    setBusy(true);

    let masterKey: Uint8Array | undefined;
    let dataKeyBytes: Uint8Array | undefined;
    let authVerifier: Uint8Array | undefined;

    try {
      const salt = fromBase64Url(vaultMeta.salt);
      masterKey = await deriveMasterKey(password, salt, vaultMeta.kdfParams);
      const derived = await deriveDelegatedDataKeyBytes(masterKey);
      dataKeyBytes = derived.dataKeyBytes;
      authVerifier = derived.authVerifier;

      const approveRes = await fetch(`${mcpOrigin}/oauth/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'dropbox',
          requestId: details.requestId,
          scope: readOnly ? "laifos:read" : details.scope,
          authVerifier: toBase64Url(authVerifier),
          dataKeyB64: toBase64Url(dataKeyBytes),
          dropboxRefreshToken,
          dropboxClientId: ids.dropbox,
        }),
      });

      const body = (await approveRes.json().catch(() => ({}))) as {
        redirectUrl?: string;
        message?: string;
      };

      if (!approveRes.ok) {
        throw new Error(body.message ?? 'No se pudo autorizar el acceso.');
      }
      if (!body.redirectUrl) throw new Error('Respuesta incompleta del servidor MCP.');
      setPassword('');
      window.location.assign(body.redirectUrl);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error al autorizar.');
    } finally {
      wipeBytes(masterKey);
      wipeBytes(dataKeyBytes);
      wipeBytes(authVerifier);
      setBusy(false);
    }
  };

  const handleDeny = async () => {
    if (!mcpOrigin || !details || busy) return;
    setBusy(true);
    try {
      const res = await fetch(`${mcpOrigin}/oauth/deny`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestId: details.requestId }),
      });
      const body = (await res.json().catch(() => ({}))) as { redirectUrl?: string };
      if (body.redirectUrl) window.location.assign(body.redirectUrl);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative isolate min-h-dvh overflow-x-clip">
      <PremiumAtmosphere />
      <main className="relative z-10 mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6 py-12 text-[var(--ink)]">
      <header className="space-y-2 border-b border-[var(--line)] pb-6">
        <p className="text-xs font-medium uppercase tracking-wider text-[var(--ink-faint)]">
          LaifOS MCP
        </p>
        <h1 className="text-xl font-semibold tracking-[-0.02em]">
          Conectar con {details?.clientName ?? 'Gemini'}
        </h1>
        <p className="text-sm text-[var(--ink-soft)]">
          Tu bóveda sigue viviendo en Dropbox. Solo tu bóveda principal puede aprobar esta conexión y tu
          contraseña maestra nunca sale de este navegador.
        </p>
      </header>

      {loadError ? (
        <div className="space-y-4 py-6">
          <p role="alert" className="text-sm text-[var(--danger)]">{loadError}</p>
          <Button type="button" variant="quiet" onClick={() => window.location.assign('/')}>
            Volver a LaifOS
          </Button>
        </div>
      ) : !details ? (
        <p className="py-8 text-sm text-[var(--ink-soft)]">Cargando solicitud...</p>
      ) : (
        <div className="space-y-6 pt-6">
          <div className="space-y-1 border-b border-[var(--line)] pb-5 text-xs text-[var(--ink-soft)]">
            <p className="font-medium text-[var(--ink)]">Permisos solicitados</p>
            <p>{!readOnly && details.scope.includes('laifos:write') ? 'Lectura y escritura' : 'Solo lectura'} en Hoy, Pendientes, Hábitos, Diario, Planes, Pensamientos, Compras, Cocina, Entreno, Universidad y Mi base. Incluye las sesiones en vivo.</p>
            {details.scope.includes('laifos:write') && <label className="flex min-h-11 items-center gap-2">
              <input type="checkbox" checked={readOnly} onChange={e => setReadOnly(e.target.checked)} />
              Permitir solo lectura
            </label>}
            <p>Bloqueado por diseño: tus secretos y API keys nunca se comparten.</p>
          </div>

          {!vaultMeta ? (
            <div className="space-y-4">
              <p className="text-xs text-[var(--ink-soft)]">
                Paso 1: confirma tu cuenta de Dropbox donde vive tu bóveda de LaifOS.
              </p>
              {error && <p role="alert" className="text-xs text-[var(--danger)]">{error}</p>}
              <div className="flex items-center justify-end gap-3">
                <Button type="button" variant="quiet" disabled={busy} onClick={() => void handleDeny()}>
                  Cancelar
                </Button>
                <Button type="button" variant="primary" disabled={busy} onClick={() => void handleConnectDropbox()}>
                  {busy ? 'Conectando...' : 'Conectar con Dropbox'}
                </Button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleApprove} className="space-y-5">
              <p className="text-xs text-[var(--ink-soft)]">
                Dropbox conectado. Paso 2: ingresa tu clave maestra para autorizar a Gemini.
              </p>
              <div className="space-y-1.5">
                <label htmlFor="mcp-password" className="block text-xs font-medium text-[var(--ink-soft)]">
                  Clave maestra
                </label>
                <input
                  id="mcp-password"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-10 w-full rounded-[var(--radius-inner)] border border-[var(--line)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--ink)] focus-visible:border-[var(--accent)] focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)]"
                />
              </div>

              {error && <p role="alert" className="text-xs text-[var(--danger)]">{error}</p>}

              <div className="flex items-center justify-end gap-3 pt-2">
                <Button type="button" variant="quiet" disabled={busy} onClick={() => void handleDeny()}>
                  Cancelar
                </Button>
                <Button type="submit" variant="primary" disabled={busy}>
                  {busy ? 'Autorizando...' : 'Autorizar Gemini'}
                </Button>
              </div>
            </form>
          )}
        </div>
      )}
      </main>
    </div>
  );
}
