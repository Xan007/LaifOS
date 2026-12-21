import type { z } from 'zod';
import type { EncryptedRepo } from '../../storage/encrypted-repo.ts';
import type { EntityType, MediaRef } from '../../schemas/index.ts';
export type JsonSchemaObject = Record<string, unknown>;
export interface AiToolSpec {
  name: string;
  description: string;
  jsonSchema: JsonSchemaObject;
}
export interface AiToolCall {
  id: string;
  name: string;
  input: unknown;
  signature?: string;
}
export type AiToolResult = { data: unknown };
export type AgentPolicy = 'auto_safe' | 'full_auto' | 'confirm_writes';
export type Undo = () => Promise<void>;
export interface LaifosAgentContext {
  repo: EncryptedRepo;
  signal: AbortSignal;
  remember: (undo: Undo) => void;
  changed: (type: EntityType) => Promise<void>;
  ui: (name: string, input: Record<string, unknown>) => Promise<unknown>;
  media: Map<string, MediaRef>;
}
export interface AiToolDefinition extends AiToolSpec {
  category: string;
  risk: 'read' | 'write' | 'destructive';
  inputSchema: z.ZodTypeAny;
  execute(input: unknown, ctx: LaifosAgentContext): Promise<AiToolResult>;
}

// Only fixed, locally authored messages may cross the provider boundary.
export class AgentActionError extends Error {}
