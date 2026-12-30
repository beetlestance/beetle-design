// Generated from contracts/schemas/comment-export-request.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { commentExportRequest } from './comment-export-request.validator.js';

export const commentExportRequestSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/comment-export-request.schema.json",
  "title": "CommentExportRequest",
  "description": "The comments to put in one Markdown report, by id, and what is under review: screenshots by `revision` (an installation id or latest, the default), or the design by `version` (a version id or head), or a direction of it by `direction`. Only open and reopened comments of that side may be named.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "comments"
  ],
  "allOf": [
    {
      "not": {
        "type": "object",
        "properties": {
          "revision": true,
          "version": true
        },
        "required": [
          "revision",
          "version"
        ]
      }
    },
    {
      "not": {
        "type": "object",
        "properties": {
          "revision": true,
          "direction": true
        },
        "required": [
          "revision",
          "direction"
        ]
      }
    }
  ],
  "properties": {
    "revision": {
      "type": "string",
      "pattern": "^(latest|[0-9a-f]{32})$"
    },
    "version": {
      "type": "string",
      "pattern": "^(head|[0-9a-f]{32})$"
    },
    "direction": {
      "type": "string",
      "pattern": "^[0-9a-f]{32}$"
    },
    "comments": {
      "type": "array",
      "minItems": 1,
      "maxItems": 1000,
      "uniqueItems": true,
      "items": {
        "type": "string",
        "pattern": "^[A-Za-z0-9][A-Za-z0-9._:-]{0,199}$"
      }
    }
  }
} as const;

export type CommentExportRequest = FromSchema<typeof commentExportRequestSchema>;

export const checkCommentExportRequest: Check<CommentExportRequest> = /* @__PURE__ */ checker(commentExportRequest);
