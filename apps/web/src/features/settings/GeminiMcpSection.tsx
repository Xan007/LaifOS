import { useCallback, useEffect, useState } from 'react';
import { Button } from '../../components/ui/Controls';
import { useVault } from '../vault/VaultContext';

const STORAGE_KEY = 'laifos_mcp_worker_url';
const DEFAULT_MCP_URL = import.meta.env.VITE_MCP_SERVER_URL?.trim() || '';

interface McpGrantSummary {
  grantId: string;
  clientName: string;
  scope: string;
  createdAt: string;
  lastUsedAt: string | null;
  active: boolean;
  revokedAt: string | null;
}

interface McpAuditSummary {
  id: string;
  toolName: string;
  entityType: string | null;
  action: string;
  status: string;
  detail: string | null;
  createdAt: string;
}

interface McpStatusResponse {
  isOwner: boolean;
  mcpUrl?: string;
  grants: McpGrantSummary[];
  audit: McpAuditSummary[];
}

function cleanBaseUrl(raw: string): string {
  return raw.trim().replace(/\/+$/, '').replace(/\/mcp$/, '');
}

export function GeminiMcpSection() {
  const { sync, getMcpOwnerInfo } = useVault();
  const sessionToken = sync.syncState?.sessionToken ?? null;

  const [workerUrl, setWorkerUrl] = useState(() =>
    typeof window !== 'undefined'
      ? (window.localStorage.getItem(STORAGE_KEY) || DEFAULT_MCP_URL)
      : DEFAULT_MCP_URL,
  );
  const [ownerInfo, setOwnerInfo] = useState<{
    vaultId: string;
    authVerifierHash: string;
    authVerifierB64: string;
  } | null>(null);
  const [status, setStatus] = useState<McpStatusResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void getMcpOwnerInfo().then((info) => {
      if (!cancelled) setOwnerInfo(info);
    });
    return () => {
      cancelled = true;
    };
  }, [getMcpOwnerInfo]);

  const buildHeaders = useCallback((): Record<string, string> => {
    if (sessionToken) return { Authorization: `Bearer ${sessionToken}` };
    if (ownerInfo) {
      return {
        'X-LaifOS-Vault-Id': ownerInfo.vaultId,
        'X-LaifOS-Owner-Proof': ownerInfo.authVerifierB64,
      };
    }
    return {};
  }, [ownerInfo, sessionToken]);

  const loadStatus = useCallback(
    async (urlToCheck: string) => {
      const base = cleanBaseUrl(urlToCheck);
      const headers = buildHeaders();
      if (!base || Object.keys(headers).length === 0) {
        setStatus(null);
        return;
      }
      setLoading(true);
      setNotice(null);
      try {
        const res = await fetch(`${base}/admin/status`, { headers });
        if (res.status === 401 || res.status === 503) {
          setStatus(null);
          setNotice('El Worker MCP aún necesita configurar tu ID de bóveda propietario.');
          return;
        }
        if (!res.ok) throw new Error('No se pudo consultar el Worker MCP.');
        setStatus((await res.json()) as McpStatusResponse);
      } catch (err: unknown) {
        setStatus(null);
        setNotice(err instanceof Error ? err.message : 'Error consultando el Worker MCP.');
      } finally {
        setLoading(false);
      }
    },
    [buildHeaders],
  );

  useEffect(() => {
    if (workerUrl && (sessionToken || ownerInfo)) {
      void loadStatus(workerUrl);
    }
  }, [loadStatus, ownerInfo, sessionToken, workerUrl]);

  const handleSaveUrl = () => {
    const base = cleanBaseUrl(workerUrl);
    setWorkerUrl(base);
    if (typeof window !== 'undefined') {
      if (base) window.localStorage.setItem(STORAGE_KEY, base);
      else window.localStorage.removeItem(STORAGE_KEY);
    }
    void loadStatus(base);
  };

  const handleRevoke = async (grantId?: string) => {
    const base = cleanBaseUrl(workerUrl);
    const headers = buildHeaders();
    if (!base || Object.keys(headers).length === 0) return;
    setLoading(true);
    setNotice(null);
    try {
      const res = await fetch(`${base}/admin/revoke`, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify(grantId ? { grantId } : {}),
      });
      if (!res.ok) throw new Error('No se pudo revocar el acceso.');
      setNotice(grantId ? 'Conexión revocada.' : 'Todas las conexiones de Gemini fueron revocadas.');
      await loadStatus(base);
    } catch (err: unknown) {
      setNotice(err instanceof Error ? err.message : 'Error al revocar.');
    } finally {
      setLoading(false);
    }
  };

  const activeGrants = status?.grants.filter((g) => g.active) ?? [];

  return (
    <section className="space-y-4 border-t border-[var(--line)] pt-8">
      <div className="space-y-1">
        <h2 className="text-base font-semibold tracking-[-0.015em] text-[var(--ink)]">
          Gemini MCP (acceso externo)
        </h2>
        <p className="text-xs text-[var(--ink-soft)]">
          Conecta Gemini web, móvil y Spark directamente a tu bóveda en Dropbox con clave dividida y
          revocación inmediata. Solo tu bóveda principal puede usarlo.
        </p>
      </div>

      <div className="space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            type="url"
            value={workerUrl}
            onChange={(e) => setWorkerUrl(e.target.value)}
            placeholder="https://laifos-mcp.tu-subdominio.workers.dev"
            aria-label="URL del Worker MCP"
            className="h-10 flex-1 rounded-[var(--radius-inner)] border border-[var(--line)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)] focus-visible:border-[var(--accent)] focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)]"
          />
          <Button type="button" variant="quiet" disabled={loading} onClick={handleSaveUrl}>
            {loading ? 'Verificando...' : 'Verificar'}
          </Button>
        </div>

        {notice && (
          <p role="status" className="text-xs text-[var(--ink-soft)]">
            {notice}
          </p>
        )}

        {status && !status.isOwner && (
          <p className="text-xs text-[var(--ink-soft)]">
            Esta bóveda no está habilitada como propietaria en el Worker MCP.
          </p>
        )}

        {status?.isOwner && (
          <div className="space-y-5 pt-2">
            <div className="space-y-1 border-t border-[var(--line)] pt-4">
              <p className="text-xs font-medium text-[var(--ink)]">URL para pegar en Gemini</p>
              <div className="flex items-center justify-between gap-3">
                <code className="truncate text-xs text-[var(--ink-soft)]">
                  {status.mcpUrl ?? `${cleanBaseUrl(workerUrl)}/mcp`}
                </code>
                <Button
                  type="button"
                  variant="quiet"
                  onClick={() => {
                    void navigator.clipboard.writeText(status.mcpUrl ?? `${cleanBaseUrl(workerUrl)}/mcp`);
                    setNotice('URL MCP copiada.');
                  }}
                >
                  Copiar
                </Button>
              </div>
            </div>

            <div className="space-y-3 border-t border-[var(--line)] pt-4">
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs font-medium text-[var(--ink)]">
                  Conexiones activas ({activeGrants.length})
                </p>
                {activeGrants.length > 0 && (
                  <Button
                    type="button"
                    variant="quiet"
                    disabled={loading}
                    onClick={() => void handleRevoke()}
                    className="text-[var(--danger)]"
                  >
                    Revocar todo ahora
                  </Button>
                )}
              </div>

              {activeGrants.length === 0 ? (
                <p className="text-xs text-[var(--ink-soft)]">
                  Ninguna conexión activa todavía. Pega la URL arriba en Gemini → Aplicaciones conectadas.
                </p>
              ) : (
                <ul className="divide-y divide-[var(--line)]">
                  {activeGrants.map((g) => (
                    <li key={g.grantId} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                      <div className="min-w-0">
                        <p className="font-medium text-[var(--ink)]">{g.clientName}</p>
                        <p className="text-[var(--ink-soft)]">
                          Último uso: {g.lastUsedAt ? new Date(g.lastUsedAt).toLocaleString() : 'Sin uso aún'}
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="quiet"
                        disabled={loading}
                        onClick={() => void handleRevoke(g.grantId)}
                      >
                        Revocar
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {status.audit.length > 0 && (
              <div className="space-y-2 border-t border-[var(--line)] pt-4">
                <p className="text-xs font-medium text-[var(--ink)]">Actividad reciente</p>
                <ul className="divide-y divide-[var(--line)]">
                  {status.audit.slice(0, 8).map((item) => (
                    <li key={item.id} className="flex items-center justify-between gap-3 py-2 text-xs">
                      <span className="truncate text-[var(--ink)]">
                        {item.toolName} ({item.status})
                      </span>
                      <span className="shrink-0 text-[var(--ink-faint)]">
                        {new Date(item.createdAt).toLocaleString()}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {ownerInfo && (
          <details className="border-t border-[var(--line)] pt-3">
            <summary className="cursor-pointer py-1 text-xs text-[var(--ink-soft)]">
              Identificadores de esta bóveda (para enlazar el Worker MCP)
            </summary>
            <div className="space-y-2 pt-3 text-xs text-[var(--ink-soft)]">
              <div className="flex items-center justify-between gap-3">
                <span className="truncate">Vault ID: <code>{ownerInfo.vaultId}</code></span>
                <Button
                  type="button"
                  variant="quiet"
                  onClick={() => {
                    void navigator.clipboard.writeText(ownerInfo.vaultId);
                    setNotice('Vault ID copiado.');
                  }}
                >
                  Copiar
                </Button>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="truncate">Verifier Hash: <code>{ownerInfo.authVerifierHash}</code></span>
                <Button
                  type="button"
                  variant="quiet"
                  onClick={() => {
                    void navigator.clipboard.writeText(ownerInfo.authVerifierHash);
                    setNotice('Verifier Hash copiado.');
                  }}
                >
                  Copiar
                </Button>
              </div>
            </div>
          </details>
        )}
      </div>
    </section>
  );
}
