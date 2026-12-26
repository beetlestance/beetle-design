// Generated from contracts/schemas/design-direction-use-request.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { designDirectionUseRequest } from './design-direction-use-request.validator.js';

export const designDirectionUseRequestSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/design-direction-use-request.schema.json",
  "title": "DesignDirectionUseRequest",
  "description": "Makes a direction the design’s next version.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "head"
  ],
  "properties": {
    "head": {
      "type": "string",
      "pattern": "^[0-9a-f]{32}$",
      "description": "The direction’s head the person saw; a newer one is refused with head_moved."
    }
  }
} as const;

export type DesignDirectionUseRequest = FromSchema<typeof designDirectionUseRequestSchema>;

export const checkDesignDirectionUseRequest: Check<DesignDirectionUseRequest> = /* @__PURE__ */ checker(designDirectionUseRequest);
