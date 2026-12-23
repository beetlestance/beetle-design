// Generated from contracts/schemas/access-rule.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { accessRule } from './validators.js';

export const accessRuleSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/access-rule.schema.json",
  "title": "AccessRule",
  "description": "One access rule: an exact email or a domain, its role on every project (projects null) or on chosen ones.",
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
} as const;

export type AccessRule = FromSchema<typeof accessRuleSchema>;

export const checkAccessRule: Check<AccessRule> = checker(accessRule);
