// Generated from contracts/schemas/member.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { member } from './validators.js';

export const memberSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/member.schema.json",
  "title": "Member",
  "description": "A person, or an email invited and not yet signed in, with their roles. For the Owner and Admins only.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "id",
    "status",
    "name",
    "email",
    "role",
    "projects",
    "you",
    "lastSeenAt",
    "invitedAt",
    "sessions"
  ],
  "properties": {
    "id": {
      "type": "string",
      "pattern": "^(user:[0-9a-f]{16}|[A-Za-z0-9_-]{1,64})$",
      "description": "The person's actor id, or an invite's rule id."
    },
    "status": {
      "enum": [
        "active",
        "invited",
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
    "role": {
      "oneOf": [
        {
          "type": "null"
        },
        {
          "enum": [
            "owner",
            "admin",
            "reviewer",
            "viewer"
          ],
          "description": "owner or admin: the installation role; reviewer or viewer: on every project. null: chosen projects only."
        }
      ]
    },
    "projects": {
      "type": "array",
      "maxItems": 10000,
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
              "viewer",
              "none"
            ],
            "description": "`none`: the role on the project was taken away and nothing else gives one."
          }
        }
      }
    },
    "you": {
      "type": "boolean"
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
    "invitedAt": {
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

export const checkMember: Check<Member> = checker(member);
