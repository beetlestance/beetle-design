// Generated from contracts/schemas/design-comment-edit-request.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { designCommentEditRequest } from './design-comment-edit-request.validator.js';

export const designCommentEditRequestSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/design-comment-edit-request.schema.json",
  "title": "DesignCommentEditRequest",
  "description": "An author rewrites their own open comment.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "text"
  ],
  "properties": {
    "text": {
      "type": "string",
      "minLength": 1,
      "maxLength": 4000
    }
  }
} as const;

export type DesignCommentEditRequest = FromSchema<typeof designCommentEditRequestSchema>;

export const checkDesignCommentEditRequest: Check<DesignCommentEditRequest> = /* @__PURE__ */ checker(designCommentEditRequest);
