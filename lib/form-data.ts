import { z } from "zod";

// Helpers for reading <form> fields: empty boxes become "not provided"
// instead of 0 or "".
const empty = (v: unknown) => (v === "" || v === null ? undefined : v);

export const optionalNumber = z.preprocess(empty, z.coerce.number().finite().optional());
export const optionalInt = (min: number, max: number) =>
  z.preprocess(empty, z.coerce.number().int().min(min).max(max).optional());
export const optionalText = z.preprocess(empty, z.string().trim().optional());
export const money = z.coerce.number().finite();

export function formObject(formData: FormData): Record<string, FormDataEntryValue> {
  return Object.fromEntries(formData.entries());
}

export function firstError(error: z.ZodError): string {
  const issue = error.issues[0];
  const field = issue.path.join(".");
  return field ? `${field}: ${issue.message}` : issue.message;
}
