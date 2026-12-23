// Generated from contracts/schemas/access-rule-request.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { accessRuleRequest } from './validators.js';

export const accessRuleRequestSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/access-rule-request.schema.json",
  "title": "AccessRuleRequest",
  "description": "Invite an exact email (name@example.com) or allow @ and a domain (@example.com), as Reviewer or Viewer on every project, or on the projects named. No mail is sent.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "entry",
    "role"
  ],
  "properties": {
    "entry": {
      "type": "string",
      "minLength": 1,
      "maxLength": 300
    },
    "role": {
      "enum": [
        "reviewer",
        "viewer"
      ]
    },
    "projects": {
      "type": "array",
      "maxItems": 1000,
      "items": {
        "type": "string",
        "minLength": 1,
        "maxLength": 200
      },
      "minItems": 1
    }
  }
} as const;

export type AccessRuleRequest = FromSchema<typeof accessRuleRequestSchema>;

export const checkAccessRuleRequest: Check<AccessRuleRequest> = checker(accessRuleRequest);
