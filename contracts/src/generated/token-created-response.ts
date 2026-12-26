// Generated from contracts/schemas/token-created-response.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { tokenCreatedResponse } from './token-created-response.validator.js';

export const tokenCreatedResponseSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/token-created-response.schema.json",
  "title": "TokenCreatedResponse",
  "description": "A new token and its secret, which is shown only here: only its SHA-256 is stored.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "secret",
    "token"
  ],
  "properties": {
    "secret": {
      "type": "string",
      "pattern": "^bd_[A-Za-z0-9_-]{43}$"
    },
    "token": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "id",
        "name",
        "how",
        "hint",
        "permissions",
        "createdAt",
        "expiresAt",
        "lastUsedAt",
        "person",
        "yours",
        "revocable"
      ],
      "properties": {
        "id": {
          "type": "string",
          "pattern": "^[a-z0-9-]{1,40}$"
        },
        "name": {
          "type": "string",
          "minLength": 1,
          "maxLength": 60
        },
        "how": {
          "enum": [
            "created",
            "mcp",
            "migrated"
          ]
        },
        "hint": {
          "description": "The secret's last four characters; null for the former push token.",
          "oneOf": [
            {
              "type": "null"
            },
            {
              "type": "string",
              "minLength": 4,
              "maxLength": 4
            }
          ]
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
        "createdAt": {
          "type": "string",
          "format": "date-time"
        },
        "expiresAt": {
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
        "person": {
          "type": "string",
          "minLength": 1,
          "maxLength": 120
        },
        "yours": {
          "type": "boolean"
        },
        "revocable": {
          "type": "boolean"
        }
      }
    }
  }
} as const;

export type TokenCreatedResponse = FromSchema<typeof tokenCreatedResponseSchema>;

export const checkTokenCreatedResponse: Check<TokenCreatedResponse> = /* @__PURE__ */ checker(tokenCreatedResponse);
