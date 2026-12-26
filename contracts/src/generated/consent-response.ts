// Generated from contracts/schemas/consent-response.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { consentResponse } from './consent-response.validator.js';

export const consentResponseSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/consent-response.schema.json",
  "title": "ConsentResponse",
  "description": "A pending MCP sign-in, as the consent screen shows it to the signed-in person.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "client",
    "redirectUri",
    "role",
    "permissions",
    "projects",
    "days"
  ],
  "properties": {
    "client": {
      "description": "As the client registered itself; its name is not verified.",
      "type": "object",
      "additionalProperties": false,
      "required": [
        "name",
        "registeredAt"
      ],
      "properties": {
        "name": {
          "type": "string",
          "minLength": 1,
          "maxLength": 160
        },
        "registeredAt": {
          "type": "string",
          "format": "date-time"
        }
      }
    },
    "redirectUri": {
      "type": "string",
      "minLength": 1,
      "maxLength": 512
    },
    "role": {
      "description": "The highest role the person holds anywhere.",
      "enum": [
        "owner",
        "admin",
        "reviewer",
        "viewer"
      ]
    },
    "permissions": {
      "description": "What this person may approve; read always.",
      "type": "array",
      "minItems": 1,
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
    },
    "projects": {
      "description": "How many projects the person sees now.",
      "type": "integer",
      "minimum": 0
    },
    "days": {
      "type": "integer",
      "minimum": 1,
      "maximum": 365
    }
  }
} as const;

export type ConsentResponse = FromSchema<typeof consentResponseSchema>;

export const checkConsentResponse: Check<ConsentResponse> = /* @__PURE__ */ checker(consentResponse);
