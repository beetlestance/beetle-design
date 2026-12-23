// Generated from contracts/schemas/access-rules-response.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { accessRulesResponse } from './validators.js';

export const accessRulesResponseSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/access-rules-response.schema.json",
  "title": "AccessRulesResponse",
  "description": "The access rules, oldest first.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "access",
    "limit",
    "rules"
  ],
  "properties": {
    "access": {
      "enum": [
        "local",
        "network"
      ]
    },
    "limit": {
      "type": "integer",
      "minimum": 1
    },
    "rules": {
      "type": "array",
      "maxItems": 1000,
      "items": {
        "$ref": "#/$defs/rule"
      }
    }
  },
  "$defs": {
    "rule": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "id",
        "kind",
        "value",
        "role",
        "projects",
        "createdAt",
        "people",
        "sessionsEnding"
      ],
      "properties": {
        "id": {
          "type": "string",
          "pattern": "^[A-Za-z0-9_-]{1,64}$"
        },
        "kind": {
          "enum": [
            "email",
            "domain"
          ]
        },
        "value": {
          "type": "string",
          "minLength": 1,
          "maxLength": 254,
          "description": "Normalised: ASCII lower case, the domain as IDNA A-labels. An email, or a domain without its @."
        },
        "role": {
          "enum": [
            "reviewer",
            "viewer"
          ]
        },
        "projects": {
          "oneOf": [
            {
              "type": "null"
            },
            {
              "type": "array",
              "maxItems": 1000,
              "items": {
                "type": "object",
                "additionalProperties": false,
                "required": [
                  "id",
                  "role"
                ],
                "properties": {
                  "id": {
                    "type": "string",
                    "minLength": 1,
                    "maxLength": 200
                  },
                  "role": {
                    "enum": [
                      "admin",
                      "reviewer",
                      "viewer"
                    ]
                  }
                }
              }
            }
          ]
        },
        "createdAt": {
          "type": "string",
          "format": "date-time"
        },
        "people": {
          "type": "integer",
          "minimum": 0,
          "description": "People signed in whose access comes from this rule."
        },
        "sessionsEnding": {
          "type": "integer",
          "minimum": 0,
          "description": "Sessions removing this rule ends."
        }
      }
    }
  }
} as const;

export type AccessRulesResponse = FromSchema<typeof accessRulesResponseSchema>;

export const checkAccessRulesResponse: Check<AccessRulesResponse> = checker(accessRulesResponse);
