// Generated from contracts/schemas/design-direction-request.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { designDirectionRequest } from './design-direction-request.validator.js';

export const designDirectionRequestSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/design-direction-request.schema.json",
  "title": "DesignDirectionRequest",
  "description": "Starts a direction from the design’s head.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "name",
    "sentence"
  ],
  "properties": {
    "name": {
      "type": "string",
      "minLength": 1,
      "maxLength": 40,
      "pattern": "^\\S(?:.*\\S)?$",
      "description": "A short name, one line, unique among open directions, such as Quieter."
    },
    "sentence": {
      "type": "string",
      "minLength": 1,
      "maxLength": 160,
      "pattern": "^\\S(?:.*\\S)?$",
      "description": "One sentence: what is different and why."
    }
  }
} as const;

export type DesignDirectionRequest = FromSchema<typeof designDirectionRequestSchema>;

export const checkDesignDirectionRequest: Check<DesignDirectionRequest> = /* @__PURE__ */ checker(designDirectionRequest);
