// Generated from contracts/schemas/pair-request.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { pairRequest } from './validators.js';

export const pairRequestSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/pair-request.schema.json",
  "title": "PairRequest",
  "description": "What a case, skin or viewport of the implementation pairs with in the design, kept for later uploads.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "design"
  ],
  "properties": {
    "design": {
      "oneOf": [
        {
          "type": "null"
        },
        {
          "type": "string",
          "pattern": "^[a-z0-9][a-z0-9-]{0,39}(/[a-z0-9][a-z0-9-]{0,39})?$"
        }
      ],
      "description": "The design's side: screen/state for a case, else a skin or viewport id; null when it is not in the design."
    },
    "version": {
      "type": "string",
      "pattern": "^[0-9a-f]{32}$",
      "description": "The design's version that has it; the head when left out."
    }
  }
} as const;

export type PairRequest = FromSchema<typeof pairRequestSchema>;

export const checkPairRequest: Check<PairRequest> = checker(pairRequest);
