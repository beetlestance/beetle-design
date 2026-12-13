// Generated from contracts/schemas/session-request.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { sessionRequest } from './validators.js';

export const sessionRequestSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/session-request.schema.json",
  "title": "SessionRequest",
  "description": "Starts a browser session. With network access, a pairing code from setup pair is required.",
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "pairingCode": {
      "type": "string",
      "minLength": 1,
      "maxLength": 40
    }
  }
} as const;

export type SessionRequest = FromSchema<typeof sessionRequestSchema>;

export const checkSessionRequest: Check<SessionRequest> = checker(sessionRequest);
