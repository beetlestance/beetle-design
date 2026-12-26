// Generated from contracts/schemas/design-handoff-file-response.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { designHandoffFileResponse } from './design-handoff-file-response.validator.js';

export const designHandoffFileResponseSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/design-handoff-file-response.schema.json",
  "title": "DesignHandoffFileResponse",
  "description": "One file of a handoff, as text.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "path",
    "text"
  ],
  "properties": {
    "path": {
      "type": "string",
      "minLength": 1,
      "maxLength": 100
    },
    "text": {
      "type": "string"
    }
  }
} as const;

export type DesignHandoffFileResponse = FromSchema<typeof designHandoffFileResponseSchema>;

export const checkDesignHandoffFileResponse: Check<DesignHandoffFileResponse> = /* @__PURE__ */ checker(designHandoffFileResponse);
