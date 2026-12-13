// Generated from contracts/schemas/session-response.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { sessionResponse } from './validators.js';

export const sessionResponseSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/session-response.schema.json",
  "title": "SessionResponse",
  "description": "A live browser session: the CSRF token to send as X-CSRF-Token on writes, and when it ends.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "csrf",
    "expiresAt",
    "access"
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
    }
  }
} as const;

export type SessionResponse = FromSchema<typeof sessionResponseSchema>;

export const checkSessionResponse: Check<SessionResponse> = checker(sessionResponse);
