// Generated from contracts/schemas/member-lookup-response.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { memberLookupResponse } from './member-lookup-response.validator.js';

export const memberLookupResponseSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/member-lookup-response.schema.json",
  "title": "MemberLookupResponse",
  "description": "Whether the person with this email can be added. Nothing else is said.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "addable"
  ],
  "properties": {
    "addable": {
      "type": "boolean"
    }
  }
} as const;

export type MemberLookupResponse = FromSchema<typeof memberLookupResponseSchema>;

export const checkMemberLookupResponse: Check<MemberLookupResponse> = /* @__PURE__ */ checker(memberLookupResponse);
