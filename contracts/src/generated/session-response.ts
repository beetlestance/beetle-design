// Generated from contracts/schemas/session-response.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { sessionResponse } from './validators.js';

export const sessionResponseSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/session-response.schema.json",
  "title": "SessionResponse",
  "description": "A live browser session: the CSRF token to send as X-CSRF-Token on writes, when it ends, the roles its account holds now and the account (only its own).",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "csrf",
    "expiresAt",
    "access",
    "role",
    "every",
    "projects",
    "account"
  ],
  "properties": {
    "csrf": {
      "type": "string",
      "pattern": "^[A-Za-z0-9_-]{43}$"
    },
    "expiresAt": {
      "type": "string",
      "format": "date-time"
    },
    "access": {
      "enum": [
        "local",
        "network"
      ]
    },
    "mcpOrigin": {
      "description": "BEETLE_DESIGN_MCP_ORIGIN, where agents and other programs connect; absent when it is the web origin.",
      "type": "string",
      "minLength": 1,
      "maxLength": 2048
    },
    "role": {
      "description": "owner or admin of the installation; else reviewer or viewer on every project; member: roles on chosen projects only.",
      "enum": [
        "owner",
        "admin",
        "reviewer",
        "viewer",
        "member"
      ]
    },
    "account": {
      "description": "owner: the installation's owner, signed in with the provider (its host in provider). member: anyone else signed in, with their own name and email only. local: anyone at the machine of a local installation, shown as Owner, with no email or provider.",
      "type": "object",
      "additionalProperties": false,
      "required": [
        "kind",
        "name",
        "email",
        "provider"
      ],
      "properties": {
        "kind": {
          "enum": [
            "owner",
            "member",
            "local"
          ]
        },
        "name": {
          "type": "string",
          "minLength": 1,
          "maxLength": 120
        },
        "email": {
          "oneOf": [
            {
              "type": "null"
            },
            {
              "type": "string",
              "minLength": 3,
              "maxLength": 254
            }
          ]
        },
        "provider": {
          "oneOf": [
            {
              "type": "null"
            },
            {
              "type": "string",
              "minLength": 1,
              "maxLength": 255
            }
          ]
        }
      }
    },
    "every": {
      "description": "The role on every project from reviewer and viewer grants.",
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
              "viewer"
            ]
          }
        }
      }
    }
  }
} as const;

export type SessionResponse = FromSchema<typeof sessionResponseSchema>;

export const checkSessionResponse: Check<SessionResponse> = checker(sessionResponse);
