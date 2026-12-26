// Generated from contracts/schemas/member-request.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { memberRequest } from './member-request.validator.js';

export const memberRequestSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/member-request.schema.json",
  "title": "MemberRequest",
  "description": "One change: the installation role (the Owner only; null takes Admin away) or blocking or allowing again.",
  "type": "object",
  "additionalProperties": false,
  "required": [],
  "properties": {
    "installation": {
      "oneOf": [
        {
          "type": "null"
        },
        {
          "const": "admin"
        }
      ]
    },
    "blocked": {
      "type": "boolean"
    }
  },
  "minProperties": 1,
  "maxProperties": 1
} as const;

export type MemberRequest = FromSchema<typeof memberRequestSchema>;

export const checkMemberRequest: Check<MemberRequest> = /* @__PURE__ */ checker(memberRequest);
