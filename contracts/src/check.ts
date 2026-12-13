import type { ErrorObject } from 'ajv';

export type CheckResult<T> = { ok: true; value: T } | { ok: false; errors: string[] };
/** A precompiled schema check. Errors name the JSON pointer and the rule broken. */
export type Check<T> = (value: unknown) => CheckResult<T>;

type Validate = ((value: unknown) => boolean) & { errors?: ErrorObject[] | null };

export function checker<T>(validate: Validate): Check<T> {
  return (value) =>
    validate(value)
      ? { ok: true, value: value as T }
      : {
          ok: false,
          errors: (validate.errors ?? []).map((e) => `${e.instancePath || '/'} ${e.message ?? 'is invalid'}`),
        };
}
