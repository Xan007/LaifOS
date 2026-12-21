import { z } from "zod";

export const idSchema = z.string().min(1).max(128);

export const isoTimestampSchema = z.string().min(10).max(40);

export const civilDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD date");

export const timeHmSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Expected HH:mm 24-hour time");

export const mediaSourceSchema = z.enum(["unsplash", "klipy", "local"]);

export const mediaRefSchema = z.object({
  source: mediaSourceSchema,
  /** Allows remote URLs and inline local image/GIF data URLs up to ~700 KiB raw. */
  ref: z.string().min(1).max(1_500_000),
  label: z.string().max(200).optional(),
});

export type MediaSource = z.infer<typeof mediaSourceSchema>;
export type MediaRef = z.infer<typeof mediaRefSchema>;
