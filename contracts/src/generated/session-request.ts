// Generated from contracts/schemas/session-request.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { sessionRequest } from './session-request.validator.js';

export const sessionRequestSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/session-request.schema.json",
  "title": "SessionRequest",
  "description": "Starts a browser session for a local loopback installation.",
  "type": "object",
  "additionalProperties": false,
  "properties": {}
} as const;

export type SessionRequest = FromSchema<typeof sessionRequestSchema>;

export const checkSessionRequest: Check<SessionRequest> = /* @__PURE__ */ checker(sessionRequest);
