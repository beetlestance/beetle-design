// Generated from contracts/schemas/design-approvals-request.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { designApprovalsRequest } from './design-approvals-request.validator.js';

export const designApprovalsRequestSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/design-approvals-request.schema.json",
  "title": "DesignApprovalsRequest",
  "description": "Components, Stylesheet pages, interactions and states approved at a named version, all of them or none. At least one is named.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "version"
  ],
  "properties": {
    "version": {
      "type": "string",
      "pattern": "^[0-9a-f]{32}$"
    },
    "alone": {
      "type": "boolean",
      "description": "Approve the parts by themselves: no state that changed only by them keeps its approval through this. Without it, or false, such states do."
    },
    "components": {
      "type": "array",
      "maxItems": 500,
      "items": {
        "type": "string",
        "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
      },
      "description": "Components by name, such as button. A sheet's are sent together."
    },
    "pages": {
      "type": "array",
      "maxItems": 8,
      "items": {
        "type": "string",
        "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
      },
      "description": "Stylesheet pages: brand, colours, type, spacing, radius, shadow, motion, icons or artwork."
    },
    "interactions": {
      "type": "array",
      "maxItems": 500,
      "items": {
        "type": "string",
        "pattern": "^[a-z0-9][a-z0-9-]{0,39}\\.[a-z0-9][a-z0-9-]{0,39}\\.[a-z0-9][a-z0-9-]{0,39}$"
      },
      "description": "Interactions by name, screen.press.to: the press of a screen and the screen it takes to, or back."
    },
    "states": {
      "type": "array",
      "maxItems": 500,
      "description": "States approved in the same action, each with an approval of its own at the version.",
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "screen",
          "states"
        ],
        "properties": {
          "screen": {
            "type": "string",
            "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
          },
          "states": {
            "type": "array",
            "minItems": 1,
            "maxItems": 2000,
            "items": {
              "type": "string",
              "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
            }
          }
        }
      }
    }
  }
} as const;

export type DesignApprovalsRequest = FromSchema<typeof designApprovalsRequestSchema>;

export const checkDesignApprovalsRequest: Check<DesignApprovalsRequest> = /* @__PURE__ */ checker(designApprovalsRequest);
