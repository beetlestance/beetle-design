// Generated from contracts/schemas/design-lock-response.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { designLockResponse } from './design-lock-response.validator.js';

export const designLockResponseSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/design-lock-response.schema.json",
  "title": "DesignLockResponse",
  "description": "The lock held on a screen.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "screen",
    "agent",
    "by",
    "since",
    "expiresAt"
  ],
  "properties": {
    "screen": {
      "type": "string",
      "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
    },
    "agent": {
      "type": "string",
      "minLength": 1,
      "maxLength": 40,
      "description": "The agent's own name, or the credential's when it gave none."
    },
    "by": {
      "type": "string",
      "minLength": 1,
      "maxLength": 200,
      "description": "The credential that holds it: token:<id>, service:<id>, local or user:<id>."
    },
    "since": {
      "type": "string",
      "format": "date-time"
    },
    "expiresAt": {
      "type": "string",
      "format": "date-time"
    }
  }
} as const;

export type DesignLockResponse = FromSchema<typeof designLockResponseSchema>;

export const checkDesignLockResponse: Check<DesignLockResponse> = /* @__PURE__ */ checker(designLockResponse);
