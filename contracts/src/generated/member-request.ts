// Generated from contracts/schemas/member-request.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { memberRequest } from './validators.js';

export const memberRequestSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/member-request.schema.json",
  "title": "MemberRequest",
  "description": "Changes a member: their role on every project (chosen: none), their roles on chosen projects (replacing them), or allows a blocked person again.",
  "type": "object",
  "additionalProperties": false,
  "minProperties": 1,
  "properties": {
    "role": {
      "enum": [
        "admin",
        "reviewer",
        "viewer",
        "chosen"
      ]
    },
    "projects": {
      "type": "array",
      "maxItems": 1000,
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "id",
          "role"
        ],
        "properties": {
          "id": {
            "type": "string",
            "minLength": 1,
            "maxLength": 200
          },
          "role": {
            "enum": [
              "admin",
              "reviewer",
              "viewer"
            ]
          }
        }
      }
    },
    "blocked": {
      "const": false
    }
  }
} as const;

export type MemberRequest = FromSchema<typeof memberRequestSchema>;

export const checkMemberRequest: Check<MemberRequest> = checker(memberRequest);
