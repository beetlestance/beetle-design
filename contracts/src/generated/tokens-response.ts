// Generated from contracts/schemas/tokens-response.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { tokensResponse } from './tokens-response.validator.js';

export const tokensResponseSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/tokens-response.schema.json",
  "title": "TokensResponse",
  "description": "Live personal access tokens, newest first, at most 100 a page: your own, or everyone's for the Owner and Admins (all=1). Never a secret or a hash.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "tokens",
    "next"
  ],
  "properties": {
    "tokens": {
      "type": "array",
      "maxItems": 100,
      "items": {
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
    },
    "next": {
      "oneOf": [
        {
          "type": "null"
        },
        {
          "type": "string",
          "minLength": 1,
          "maxLength": 100
        }
      ]
    }
  }
} as const;

export type TokensResponse = FromSchema<typeof tokensResponseSchema>;

export const checkTokensResponse: Check<TokensResponse> = /* @__PURE__ */ checker(tokensResponse);
