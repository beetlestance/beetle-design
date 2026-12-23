// Generated from contracts/schemas/design-decision-request.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { designDecisionRequest } from './validators.js';

export const designDecisionRequestSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/design-decision-request.schema.json",
  "title": "DesignDecisionRequest",
  "description": "A reviewer decides on a screen at a named version; changes needs a comment on the screen.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "decision",
    "version"
  ],
  "properties": {
    "decision": {
      "enum": [
        "approved",
        "changes"
      ]
    },
    "version": {
      "type": "string",
      "pattern": "^[0-9a-f]{32}$"
    },
    "comment": {
      "type": "string",
      "pattern": "^c[0-9a-f]{12}$"
    }
  }
} as const;

export type DesignDecisionRequest = FromSchema<typeof designDecisionRequestSchema>;

export const checkDesignDecisionRequest: Check<DesignDecisionRequest> = checker(designDecisionRequest);
