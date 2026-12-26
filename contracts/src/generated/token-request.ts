// Generated from contracts/schemas/token-request.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { tokenRequest } from './token-request.validator.js';

export const tokenRequestSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/token-request.schema.json",
  "title": "TokenRequest",
  "description": "A new personal access token: its name, what it may do (read is always on) and the days until it expires (90 when left out, 365 at most).",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "name"
  ],
  "properties": {
    "name": {
      "type": "string",
      "minLength": 1,
      "maxLength": 120
    },
    "permissions": {
      "type": "array",
      "maxItems": 4,
      "uniqueItems": true,
      "items": {
        "type": "string",
        "enum": [
          "read",
          "comment",
          "upload",
          "edit_designs"
        ]
      }
    },
    "days": {
      "type": "integer",
      "minimum": 1,
      "maximum": 365
    }
  }
} as const;

export type TokenRequest = FromSchema<typeof tokenRequestSchema>;

export const checkTokenRequest: Check<TokenRequest> = /* @__PURE__ */ checker(tokenRequest);
