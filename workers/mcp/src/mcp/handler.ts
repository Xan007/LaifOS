import type { Context } from "hono";
import { buildWwwAuthenticateHeader } from "../routes/oauth.ts";
import { logMcpAudit } from "../security/audit.ts";
import { hashOpaqueId, parseSplitToken, unwrapDelegatedBundle, type UnwrappedDelegatedSession } from "../security/split-key.ts";
import { isOwnerVault } from "../security/vault-auth.ts";
import type { Env, McpGrantRow } from "../types.ts";
import { createDropboxAdapter, DropboxVaultMcpRepo } from "../vault/dropbox-repo.ts";
import { VaultMcpRepo, type McpVaultRepo } from "../vault/mcp-repo.ts";
import { CORE_MCP_TOOLS, MCP_SCHEMA_HASH, MCP_SERVER_VERSION } from "./tools.ts";

const SUPPORTED_PROTOCOL_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26"] as const;
const SERVER_INFO = {
  name: "laifos-mcp",
  version: MCP_SERVER_VERSION,
};

interface JsonRpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}

function rpcOk(id: string | number | null | undefined, result: unknown) {
  return { jsonrpc: "2.0", id: id ?? null, result };
}

function rpcErr(id: string | number | null | undefined, code: number, message: string) {
  return { jsonrpc: "2.0", id: id ?? null, error: { code, message } };
}

async function authenticateMcpBearer(c: Context<{ Bindings: Env }>): Promise<{
  grant: McpGrantRow;
  session: UnwrappedDelegatedSession;
} | null> {
  const auth = c.req.header("Authorization");
  if (!auth?.startsWith("Bearer ")) return null;
  const rawToken = auth.slice(7).trim();
  const parsed = parseSplitToken("access", rawToken);
  if (!parsed) return null;

  const accessHash = await hashOpaqueId(parsed.tokenId);
  const nowIso = new Date().toISOString();
  const grant = await c.env.DB.prepare(
    "SELECT * FROM mcp_oauth_grants WHERE access_token_hash = ? AND revoked_at IS NULL AND access_expires_at > ?",
  )
    .bind(accessHash, nowIso)
    .first<McpGrantRow>();

  if (!grant || !grant.wrapped_data_key_json) return null;
  if (!isOwnerVault(c.env, grant.vault_id)) return null;

  try {
    const session = await unwrapDelegatedBundle({
      wrappedJson: grant.wrapped_data_key_json,
      serverKekSecret: c.env.MCP_KEK_SECRET,
      grantSecret: parsed.grantSecret,
      grantId: grant.grant_id,
      vaultId: grant.vault_id,
    });
    await c.env.DB.prepare("UPDATE mcp_oauth_grants SET last_used_at = ? WHERE grant_id = ?")
      .bind(nowIso, grant.grant_id)
      .run();
    return { grant, session };
  } catch {
    return null;
  }
}

export async function handleMcpPost(c: Context<{ Bindings: Env }>) {
  const auth = await authenticateMcpBearer(c);
  if (!auth) {
    c.header("WWW-Authenticate", buildWwwAuthenticateHeader(c.req.url, c.env));
    return c.json({ error: "unauthorized" }, 401);
  }

  const body = (await c.req.json().catch(() => null)) as JsonRpcRequest | null;
  if (!body || body.jsonrpc !== "2.0" || typeof body.method !== "string") {
    return c.json(rpcErr(null, -32600, "Invalid JSON-RPC 2.0 request."), 400);
  }

  // JSON-RPC notifications (no id) get 202 Accepted
  if (body.method === "notifications/initialized" || body.id === undefined) {
    return c.body(null, 202);
  }

  if (body.method === "ping") {
    return c.json(rpcOk(body.id, {}));
  }

  if (body.method === "initialize") {
    const requestedVersion =
      typeof body.params?.protocolVersion === "string" ? body.params.protocolVersion : "";
    const protocolVersion = SUPPORTED_PROTOCOL_VERSIONS.includes(
      requestedVersion as (typeof SUPPORTED_PROTOCOL_VERSIONS)[number],
    )
      ? requestedVersion
      : SUPPORTED_PROTOCOL_VERSIONS[0];

    c.header("MCP-Protocol-Version", protocolVersion);
    c.header("X-MCP-Schema-Hash", MCP_SCHEMA_HASH);
    return c.json(
      rpcOk(body.id, {
        protocolVersion,
        capabilities: {
          tools: { listChanged: true },
        },
        serverInfo: SERVER_INFO,
      }),
    );
  }

  if (body.method === "tools/list") {
    c.header("X-MCP-Schema-Hash", MCP_SCHEMA_HASH);
    return c.json(
      rpcOk(body.id, {
        tools: CORE_MCP_TOOLS.map((t) => ({
          name: t.name,
          description: t.description,
          inputSchema: t.inputSchema,
        })),
      }),
    );
  }

  if (body.method === "tools/call") {
    const toolName = typeof body.params?.name === "string" ? body.params.name : "";
    const toolArgs = body.params?.arguments;
    const tool = CORE_MCP_TOOLS.find((t) => t.name === toolName);
    if (!tool) {
      return c.json(rpcErr(body.id, -32601, `Unknown tool: ${toolName}`));
    }

    const scopes = new Set(auth.grant.scope.split(/\s+/).filter(Boolean));
    if (tool.action === "write" && !scopes.has("laifos:write")) {
      await logMcpAudit(c.env.DB, {
        vault_id: auth.grant.vault_id,
        grant_id: auth.grant.grant_id,
        tool_name: tool.name,
        entity_type: tool.entityType,
        action: tool.action,
        status: "denied",
        detail: "MISSING_WRITE_SCOPE",
      });
      return c.json(
        rpcOk(body.id, {
          isError: true,
          content: [{ type: "text", text: "Permiso insuficiente: falta el scope laifos:write." }],
        }),
      );
    }

    let repo: McpVaultRepo;
    try {
      if (auth.session.kind === "dropbox") {
        const adapter = await createDropboxAdapter(
          auth.session.dropboxRefreshToken,
          auth.session.dropboxClientId,
        );
        repo = new DropboxVaultMcpRepo(adapter, auth.session.dataKey, auth.grant.grant_id, {
          blobs: c.env.BLOBS,
          vaultId: auth.grant.vault_id,
        });
      } else {
        repo = new VaultMcpRepo(c.env.DB, auth.grant.vault_id, auth.session.dataKey);
      }
      const output = await tool.execute(repo, toolArgs);
      await logMcpAudit(c.env.DB, {
        vault_id: auth.grant.vault_id,
        grant_id: auth.grant.grant_id,
        tool_name: tool.name,
        entity_type: tool.entityType,
        action: tool.action,
        status: "ok",
        detail: null,
      });
      return c.json(
        rpcOk(body.id, {
          content: [{ type: "text", text: JSON.stringify(output) }],
          structuredContent: output,
        }),
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : "Tool execution failed.";
      await logMcpAudit(c.env.DB, {
        vault_id: auth.grant.vault_id,
        grant_id: auth.grant.grant_id,
        tool_name: tool.name,
        entity_type: tool.entityType,
        action: tool.action,
        status: "error",
        detail: message.slice(0, 120),
      });
      return c.json(
        rpcOk(body.id, {
          isError: true,
          content: [{ type: "text", text: `Error ejecutando ${tool.name}: ${message}` }],
        }),
      );
    }
  }

  return c.json(rpcErr(body.id, -32601, `Method not found: ${body.method}`));
}
