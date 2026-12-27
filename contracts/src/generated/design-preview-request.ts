// Generated from contracts/schemas/design-preview-request.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { designPreviewRequest } from './design-preview-request.validator.js';

export const designPreviewRequestSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/design-preview-request.schema.json",
  "title": "DesignPreviewRequest",
  "description": "A saved viewport, scaled down to a maximum output width. Omit the location for the first screen.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "width",
    "skin"
  ],
  "properties": {
    "screen": {
      "type": "string",
      "minLength": 1,
      "maxLength": 200
    },
    "state": {
      "type": "string",
      "minLength": 1,
      "maxLength": 200
    },
    "profile": {
      "type": "string",
      "minLength": 1,
      "maxLength": 200
    },
    "skin": {
      "type": "string",
      "minLength": 1,
      "maxLength": 200
    },
    "viewport": {
      "type": "string",
      "minLength": 1,
      "maxLength": 200
    },
    "direction": {
      "type": "string",
      "minLength": 1,
      "maxLength": 200
    },
    "width": {
      "type": "string",
      "pattern": "^[1-9][0-9]{0,3}$"
    }
  }
} as const;

export type DesignPreviewRequest = FromSchema<typeof designPreviewRequestSchema>;

export const checkDesignPreviewRequest: Check<DesignPreviewRequest> = /* @__PURE__ */ checker(designPreviewRequest);
