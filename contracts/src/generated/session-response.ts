// Generated from contracts/schemas/session-response.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { sessionResponse } from './validators.js';

export const sessionResponseSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/session-response.schema.json",
  "title": "SessionResponse",
  "description": "A live browser session: the CSRF token to send as X-CSRF-Token on writes, when it ends, and the account it belongs to (only this session's own account).",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "csrf",
    "expiresAt",
    "access",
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
    "account": {
      "description": "owner: the installation's owner, signed in with the provider (its host in provider). local: anyone at the machine of a local installation, shown as Owner, with no email or provider.",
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
    }
  }
} as const;

export type SessionResponse = FromSchema<typeof sessionResponseSchema>;

export const checkSessionResponse: Check<SessionResponse> = checker(sessionResponse);
