// Generated from contracts/schemas/session-response.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { sessionResponse } from './session-response.validator.js';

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
    "organisations",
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
      "description": "owner or admin of the installation; member: a role somewhere; none: signed in with no access yet.",
      "enum": [
        "owner",
        "admin",
        "member",
        "none"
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
    "projects": {
      "type": "array",
      "maxItems": 10000,
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "id",
          "organisation",
          "role"
        ],
        "properties": {
          "id": {
            "type": "string",
            "minLength": 1,
            "maxLength": 200
          },
          "organisation": {
            "type": "string",
            "pattern": "^[A-Za-z0-9_-]{1,64}$"
          },
          "role": {
            "enum": [
              "admin",
              "reviewer",
              "viewer"
            ]
          }
        }
      },
      "description": "The role that applies on each project the account has one on, from its organisation or the project. Empty for the Owner and installation Admins, who hold every project."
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
          "role"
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
            "description": "On the whole organisation (admin for the Owner and installation Admins); null: chosen projects only."
          }
        }
      },
      "description": "The organisations the account sees, oldest first."
    }
  }
} as const;

export type SessionResponse = FromSchema<typeof sessionResponseSchema>;

export const checkSessionResponse: Check<SessionResponse> = /* @__PURE__ */ checker(sessionResponse);
