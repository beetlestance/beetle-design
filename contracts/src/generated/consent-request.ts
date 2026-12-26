// Generated from contracts/schemas/consent-request.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { consentRequest } from './consent-request.validator.js';

export const consentRequestSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/consent-request.schema.json",
  "title": "ConsentRequest",
  "description": "A person's answer to a pending MCP sign-in.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "decision"
  ],
  "properties": {
    "decision": {
      "enum": [
        "approve",
        "deny"
      ]
    },
    "permissions": {
      "type": "array",
      "maxItems": 4,
      "items": {
        "type": "string",
        "enum": [
          "read",
          "comment",
          "upload",
          "edit_designs"
        ]
      }
    }
  }
} as const;

export type ConsentRequest = FromSchema<typeof consentRequestSchema>;

export const checkConsentRequest: Check<ConsentRequest> = /* @__PURE__ */ checker(consentRequest);
