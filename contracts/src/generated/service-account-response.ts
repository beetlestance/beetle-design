// Generated from contracts/schemas/service-account-response.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { serviceAccountResponse } from './service-account-response.validator.js';

export const serviceAccountResponseSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/service-account-response.schema.json",
  "title": "ServiceAccountResponse",
  "description": "One service account. No secret exists for it.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "id",
    "issuer",
    "subject",
    "clientId",
    "name",
    "permissions",
    "disabled",
    "createdAt",
    "lastUsedAt",
    "organisations"
  ],
  "properties": {
    "id": {
      "type": "string",
      "pattern": "^[a-z0-9-]{1,40}$"
    },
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
      "oneOf": [
        {
          "type": "null"
        },
        {
          "type": "string",
          "minLength": 1,
          "maxLength": 200
        }
      ]
    },
    "name": {
      "type": "string",
      "minLength": 1,
      "maxLength": 60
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
    "disabled": {
      "type": "boolean"
    },
    "createdAt": {
      "type": "string",
      "format": "date-time"
    },
    "lastUsedAt": {
      "description": "To the minute.",
      "oneOf": [
        {
          "type": "null"
        },
        {
          "type": "string",
          "format": "date-time"
        }
      ]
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

export type ServiceAccountResponse = FromSchema<typeof serviceAccountResponseSchema>;

export const checkServiceAccountResponse: Check<ServiceAccountResponse> = /* @__PURE__ */ checker(serviceAccountResponse);
