// Generated from contracts/schemas/service-account-request.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { serviceAccountRequest } from './service-account-request.validator.js';

export const serviceAccountRequestSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/service-account-request.schema.json",
  "title": "ServiceAccountRequest",
  "description": "A machine to register: its subject (`sub`) at the configured issuer, a name, what it may do (read is always on) and optionally the client id its tokens must carry.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "subject",
    "name"
  ],
  "properties": {
    "issuer": {
      "type": "string",
      "minLength": 1,
      "maxLength": 2048
    },
    "subject": {
      "type": "string",
      "minLength": 1,
      "maxLength": 255
    },
    "clientId": {
      "type": "string",
      "minLength": 1,
      "maxLength": 200
    },
    "name": {
      "type": "string",
      "minLength": 1,
      "maxLength": 120
    },
    "permissions": {
      "type": "array",
      "maxItems": 3,
      "uniqueItems": true,
      "items": {
        "type": "string",
        "enum": [
          "read",
          "upload",
          "edit_designs"
        ]
      }
    },
    "organisations": {
      "oneOf": [
        {
          "type": "null"
        },
        {
          "type": "array",
          "maxItems": 1000,
          "items": {
            "type": "string",
            "pattern": "^[A-Za-z0-9_-]{1,64}$"
          },
          "uniqueItems": true
        }
      ],
      "description": "The organisations whose projects it reaches; null: every organisation, later ones too."
    }
  }
} as const;

export type ServiceAccountRequest = FromSchema<typeof serviceAccountRequestSchema>;

export const checkServiceAccountRequest: Check<ServiceAccountRequest> = /* @__PURE__ */ checker(serviceAccountRequest);
