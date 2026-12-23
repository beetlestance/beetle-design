// Generated from contracts/schemas/member-removal-response.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { memberRemovalResponse } from './validators.js';

export const memberRemovalResponseSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/member-removal-response.schema.json",
  "title": "MemberRemovalResponse",
  "description": "A member removed: their sessions ended, and whether a domain rule still admits them, so they are blocked.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "sessionsEnded",
    "blocked"
  ],
  "properties": {
    "sessionsEnded": {
      "type": "integer",
      "minimum": 0
    },
    "blocked": {
      "type": "boolean"
    }
  }
} as const;

export type MemberRemovalResponse = FromSchema<typeof memberRemovalResponseSchema>;

export const checkMemberRemovalResponse: Check<MemberRemovalResponse> = checker(memberRemovalResponse);
