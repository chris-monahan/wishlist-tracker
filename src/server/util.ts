import { createHash, randomBytes } from "node:crypto";

/** A refusal whose message is safe, and written, to show to the person who caused it. */
export class AppError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export const newId = (): string => randomBytes(12).toString("base64url");
export const newToken = (): string => randomBytes(32).toString("base64url");
export const sha256 = (text: string): string => createHash("sha256").update(text).digest("hex");
export const now = (): number => Date.now();

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;
