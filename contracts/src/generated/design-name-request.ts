// Generated from contracts/schemas/design-name-request.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { designNameRequest } from './design-name-request.validator.js';

export const designNameRequestSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/design-name-request.schema.json",
  "title": "DesignNameRequest",
  "description": "Names the head checkpoint as the next named version, with its intent.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "base",
    "message"
  ],
  "properties": {
    "base": {
      "type": "string",
      "pattern": "^[0-9a-f]{32}$"
    },
    "message": {
      "type": "string",
      "minLength": 1,
      "maxLength": 500
    }
  }
} as const;

export type DesignNameRequest = FromSchema<typeof designNameRequestSchema>;

export const checkDesignNameRequest: Check<DesignNameRequest> = /* @__PURE__ */ checker(designNameRequest);
