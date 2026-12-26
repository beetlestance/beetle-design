// Generated from contracts/schemas/design-decision.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { designDecision } from './design-decision.validator.js';

export const designDecisionSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/design-decision.schema.json",
  "title": "DesignDecision",
  "description": "The decision on one screen, or one of its states, made on a named version; changes names a comment.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "screen",
    "decision",
    "version",
    "decidedAt",
    "decidedBy"
  ],
  "properties": {
    "screen": {
      "type": "string",
      "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
    },
    "state": {
      "type": "string",
      "pattern": "^[a-z0-9][a-z0-9-]{0,39}$",
      "description": "The one state decided; without it, the whole screen: the states it had at the version."
    },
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
    },
    "decidedAt": {
      "type": "string",
      "format": "date-time"
    },
    "decidedBy": {
      "type": "string",
      "pattern": "^(local|user:[0-9a-f]{16}|token:[a-z0-9-]{1,40})$"
    }
  }
} as const;

export type DesignDecision = FromSchema<typeof designDecisionSchema>;

export const checkDesignDecision: Check<DesignDecision> = /* @__PURE__ */ checker(designDecision);
