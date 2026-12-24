import { Button } from '../../components/ui/Controls';

export interface McpGrantSummary {
  grantId: string;
  clientName: string;
  scope: string;
  createdAt: string;
  lastUsedAt: string | null;
  active: boolean;
  revokedAt: string | null;
}

export interface McpAuditSummary {
  id: string;
  toolName: string;
  entityType: string | null;
  action: string;
  status: string;
  detail: string | null;
  createdAt: string;
}

export interface McpStatusResponse {
  isOwner: boolean;
  mcpUrl?: string;
  grants: McpGrantSummary[];
  audit: McpAuditSummary[];
}

export function McpOwnerPanel({
  mcpUrl,
  activeGrants,
  audit,
  loading,
  onCopyUrl,
  onRevoke,
}: {
  mcpUrl: string;
  activeGrants: McpGrantSummary[];
  audit: McpAuditSummary[];
  loading: boolean;
  onCopyUrl: () => void;
  onRevoke: (grantId?: string) => void;
}) {
  return (
    <div className="space-y-5 pt-2">
      <div className="space-y-1 border-t border-[var(--line)] pt-4">
        <p className="text-xs font-medium text-[var(--ink)]">URL para pegar en Gemini</p>
        <div className="flex items-center justify-between gap-3">
          <code className="truncate text-xs text-[var(--ink-soft)]">{mcpUrl}</code>
          <Button type="button" variant="quiet" onClick={onCopyUrl}>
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
              onClick={() => onRevoke()}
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
                  onClick={() => onRevoke(g.grantId)}
                >
                  Revocar
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {audit.length > 0 && (
        <div className="space-y-2 border-t border-[var(--line)] pt-4">
          <p className="text-xs font-medium text-[var(--ink)]">Actividad reciente</p>
          <ul className="divide-y divide-[var(--line)]">
            {audit.slice(0, 8).map((item) => (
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
  );
}
