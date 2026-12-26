// Generated from contracts/schemas/design-lock-request.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { designLockRequest } from './design-lock-request.validator.js';

export const designLockRequestSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/design-lock-request.schema.json",
  "title": "DesignLockRequest",
  "description": "Takes or renews the lock on one screen while an agent edits it (decision 006). A lock lasts 45 seconds unless renewed.",
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "agent": {
      "type": "string",
      "pattern": "^[A-Za-z0-9][A-Za-z0-9 ._-]{0,39}$"
    }
  }
} as const;

export type DesignLockRequest = FromSchema<typeof designLockRequestSchema>;

export const checkDesignLockRequest: Check<DesignLockRequest> = /* @__PURE__ */ checker(designLockRequest);
