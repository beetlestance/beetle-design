// Generated from contracts/schemas/sessions-response.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { sessionsResponse } from './sessions-response.validator.js';

export const sessionsResponseSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/sessions-response.schema.json",
  "title": "SessionsResponse",
  "description": "The live browser sessions of this session's account, newest first, at most 200 (total counts them all). Each has an opaque id to sign it out with; never a token or a hash.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "sessionHours",
    "total",
    "sessions"
  ],
  "properties": {
    "sessionHours": {
      "type": "integer",
      "minimum": 1,
      "maximum": 24
    },
    "total": {
      "type": "integer",
      "minimum": 0
    },
    "sessions": {
      "type": "array",
      "maxItems": 200,
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "id",
          "current",
          "browser",
          "address",
          "createdAt",
          "expiresAt"
        ],
        "properties": {
          "id": {
            "type": "string",
            "pattern": "^[A-Za-z0-9_-]{1,64}$"
          },
          "current": {
            "description": "This browser's own session.",
            "type": "boolean"
          },
          "browser": {
            "description": "A short summary of the browser, such as Firefox on macOS; A browser when unknown.",
            "type": "string",
            "minLength": 1,
            "maxLength": 60
          },
          "address": {
            "description": "The client address the session started from; null for a session that started before addresses were recorded.",
            "oneOf": [
              {
                "type": "null"
              },
              {
                "type": "string",
                "minLength": 1,
                "maxLength": 64
              }
            ]
          },
          "createdAt": {
            "type": "string",
            "format": "date-time"
          },
          "expiresAt": {
            "type": "string",
            "format": "date-time"
          }
        }
      }
    }
  }
} as const;

export type SessionsResponse = FromSchema<typeof sessionsResponseSchema>;

export const checkSessionsResponse: Check<SessionsResponse> = /* @__PURE__ */ checker(sessionsResponse);
