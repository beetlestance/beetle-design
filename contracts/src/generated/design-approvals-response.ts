// Generated from contracts/schemas/design-approvals-response.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { designApprovalsResponse } from './design-approvals-response.validator.js';

export const designApprovalsResponseSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/design-approvals-response.schema.json",
  "title": "DesignApprovalsResponse",
  "description": "The approvals made.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "approvals"
  ],
  "properties": {
    "approvals": {
      "type": "array",
      "maxItems": 1100,
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "kind",
          "name",
          "version",
          "decidedAt",
          "decidedBy"
        ],
        "properties": {
          "kind": {
            "enum": [
              "component",
              "page",
              "interaction"
            ]
          },
          "name": {
            "type": "string",
            "pattern": "^[a-z0-9][a-z0-9.-]{0,121}$"
          },
          "version": {
            "type": "string",
            "pattern": "^[0-9a-f]{32}$"
          },
          "decidedAt": {
            "type": "string",
            "format": "date-time"
          },
          "decidedBy": {
            "type": "string",
            "pattern": "^(local|user:[0-9a-f]{16}|token:[a-z0-9-]{1,40})$"
          },
          "alone": {
            "type": "boolean",
            "description": "Approved by itself: it settles no state."
          }
        }
      }
    }
  }
} as const;

export type DesignApprovalsResponse = FromSchema<typeof designApprovalsResponseSchema>;

export const checkDesignApprovalsResponse: Check<DesignApprovalsResponse> = /* @__PURE__ */ checker(designApprovalsResponse);
