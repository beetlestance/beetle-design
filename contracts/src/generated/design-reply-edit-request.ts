// Generated from contracts/schemas/design-reply-edit-request.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { designReplyEditRequest } from './design-reply-edit-request.validator.js';

export const designReplyEditRequestSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/design-reply-edit-request.schema.json",
  "title": "DesignReplyEditRequest",
  "description": "A writer rewrites their own reply, or what they said was still wrong, on a comment that is not resolved. kind and at are those of the step in the comment's history. Only its text changes.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "kind",
    "at",
    "text"
  ],
  "properties": {
    "kind": {
      "enum": [
        "replied",
        "reopened"
      ]
    },
    "at": {
      "type": "string",
      "minLength": 1,
      "maxLength": 40
    },
    "text": {
      "type": "string",
      "minLength": 1,
      "maxLength": 4000,
      "pattern": "\\S"
    }
  }
} as const;

export type DesignReplyEditRequest = FromSchema<typeof designReplyEditRequestSchema>;

export const checkDesignReplyEditRequest: Check<DesignReplyEditRequest> = /* @__PURE__ */ checker(designReplyEditRequest);
