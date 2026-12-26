// Generated from contracts/schemas/design-results-find-request.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { designResultsFindRequest } from './design-results-find-request.validator.js';

export const designResultsFindRequestSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/design-results-find-request.schema.json",
  "title": "DesignResultsFindRequest",
  "description": "The names asked for.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "names"
  ],
  "properties": {
    "names": {
      "type": "array",
      "maxItems": 12000,
      "items": {
        "type": "string",
        "maxLength": 400
      }
    }
  }
} as const;

export type DesignResultsFindRequest = FromSchema<typeof designResultsFindRequestSchema>;

export const checkDesignResultsFindRequest: Check<DesignResultsFindRequest> = /* @__PURE__ */ checker(designResultsFindRequest);
