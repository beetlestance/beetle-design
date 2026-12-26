// Generated from contracts/schemas/member-lookup-request.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { memberLookupRequest } from './member-lookup-request.validator.js';

export const memberLookupRequestSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/member-lookup-request.schema.json",
  "title": "MemberLookupRequest",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "email"
  ],
  "properties": {
    "email": {
      "type": "string",
      "minLength": 3,
      "maxLength": 254
    }
  }
} as const;

export type MemberLookupRequest = FromSchema<typeof memberLookupRequestSchema>;

export const checkMemberLookupRequest: Check<MemberLookupRequest> = /* @__PURE__ */ checker(memberLookupRequest);
