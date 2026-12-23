// Generated from contracts/schemas/access-rule-removal-response.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { accessRuleRemovalResponse } from './validators.js';

export const accessRuleRemovalResponseSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/access-rule-removal-response.schema.json",
  "title": "AccessRuleRemovalResponse",
  "description": "A rule removed: how many sessions of people nothing else admits were ended in the same request.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "sessionsEnded"
  ],
  "properties": {
    "sessionsEnded": {
      "type": "integer",
      "minimum": 0
    }
  }
} as const;

export type AccessRuleRemovalResponse = FromSchema<typeof accessRuleRemovalResponseSchema>;

export const checkAccessRuleRemovalResponse: Check<AccessRuleRemovalResponse> = checker(accessRuleRemovalResponse);
