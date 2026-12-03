import type { z } from "zod";

export const httpError = (status: number, message: string) => Object.assign(new Error(message), { status });

/** The checked and converted body, or a 400 that names the bad field. */
export function parse<S extends z.ZodType>(shape: S, body: unknown): z.output<S> {
  const result = shape.safeParse(body ?? {});
  if (result.success) return result.data;
  const issue = result.error.issues[0]!;
  const field = issue.path.join(".");
  throw httpError(400, field ? `${field}: ${issue.message}` : issue.message);
}
