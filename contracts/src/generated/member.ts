// Generated from contracts/schemas/member.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { member } from './member.validator.js';

export const memberSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/member.schema.json",
  "title": "Member",
  "description": "A person who has signed in, with their access. For the Owner and installation Admins only. No access yet: status active, installation null and organisations empty.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "id",
    "status",
    "name",
    "email",
    "emailVerified",
    "installation",
    "organisations",
    "you",
    "firstSeenAt",
    "lastSeenAt",
    "sessions"
  ],
  "properties": {
    "id": {
      "type": "string",
      "pattern": "^user:[0-9a-f]{16}$"
    },
    "status": {
      "enum": [
        "active",
        "blocked"
      ]
    },
    "name": {
      "oneOf": [
        {
          "type": "null"
        },
        {
          "type": "string",
          "minLength": 1,
          "maxLength": 120
        }
      ]
    },
    "email": {
      "oneOf": [
        {
          "type": "null"
        },
        {
          "type": "string",
          "minLength": 1,
          "maxLength": 260
        }
      ]
    },
    "emailVerified": {
      "type": "boolean"
    },
    "installation": {
      "oneOf": [
        {
          "type": "null"
        },
        {
          "enum": [
            "owner",
            "admin"
          ]
        }
      ]
    },
    "organisations": {
      "type": "array",
      "maxItems": 1000,
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "id",
          "name",
          "role",
          "projects"
        ],
        "properties": {
          "id": {
            "type": "string",
            "pattern": "^[A-Za-z0-9_-]{1,64}$"
          },
          "name": {
            "type": "string",
            "minLength": 1,
            "maxLength": 120
          },
          "role": {
            "oneOf": [
              {
                "type": "null"
              },
              {
                "enum": [
                  "admin",
                  "reviewer",
                  "viewer"
                ]
              }
            ],
            "description": "null: chosen projects only."
          },
          "projects": {
            "type": "integer",
            "minimum": 0,
            "description": "Projects of it with a role of their own."
          }
        }
      },
      "description": "Empty for the Owner and installation Admins (every organisation), for the blocked, and for those with no access yet."
    },
    "you": {
      "type": "boolean"
    },
    "firstSeenAt": {
      "type": "string",
      "format": "date-time"
    },
    "lastSeenAt": {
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
    "sessions": {
      "type": "integer",
      "minimum": 0
    }
  }
} as const;

export type Member = FromSchema<typeof memberSchema>;

export const checkMember: Check<Member> = /* @__PURE__ */ checker(member);
