import type { McpAuditRow } from "../types.ts";

export async function logMcpAudit(
  db: D1Database,
  entry: Omit<McpAuditRow, "id" | "created_at">,
): Promise<void> {
  try {
    await db
      .prepare(
        "INSERT INTO mcp_audit_log (id, vault_id, grant_id, tool_name, entity_type, action, status, detail, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
      )
      .bind(
        crypto.randomUUID(),
        entry.vault_id,
        entry.grant_id,
        entry.tool_name,
        entry.entity_type,
        entry.action,
        entry.status,
        entry.detail ? entry.detail.slice(0, 200) : null,
        new Date().toISOString(),
      )
      .run();
  } catch {
    // Audit write failures must not break protocol responses.
  }
}
