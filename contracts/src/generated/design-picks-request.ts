// Generated from contracts/schemas/design-picks-request.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { designPicksRequest } from './design-picks-request.validator.js';

export const designPicksRequestSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/design-picks-request.schema.json",
  "title": "DesignPicksRequest",
  "description": "Makes the design’s next version from a direction picked for each of several screens.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "base",
    "picks"
  ],
  "properties": {
    "base": {
      "type": "string",
      "pattern": "^[0-9a-f]{32}$",
      "description": "The design’s head the person saw; a newer one is refused with head_moved."
    },
    "picks": {
      "type": "object",
      "maxProperties": 300,
      "propertyNames": {
        "type": "string",
        "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
      },
      "additionalProperties": {
        "type": "string",
        "pattern": "^[0-9a-f]{32}$"
      },
      "description": "Per screen id, the direction it is taken from. Screens left out keep today’s design.",
      "minProperties": 1
    },
    "heads": {
      "type": "object",
      "maxProperties": 300,
      "propertyNames": {
        "type": "string",
        "pattern": "^[0-9a-f]{32}$"
      },
      "additionalProperties": {
        "type": "string",
        "pattern": "^[0-9a-f]{32}$"
      },
      "description": "Per direction id, its head the person saw; a newer one is refused with head_moved."
    },
    "dryRun": {
      "type": "boolean",
      "description": "Answer what would happen, or the refusal, and change nothing."
    }
  }
} as const;

export type DesignPicksRequest = FromSchema<typeof designPicksRequestSchema>;

export const checkDesignPicksRequest: Check<DesignPicksRequest> = /* @__PURE__ */ checker(designPicksRequest);
