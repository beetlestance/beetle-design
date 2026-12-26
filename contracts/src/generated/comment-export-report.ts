// Generated from contracts/schemas/comment-export-report.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { commentExportReport } from './comment-export-report.validator.js';

export const commentExportReportSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/comment-export-report.schema.json",
  "title": "CommentExportReport",
  "description": "One Markdown report of the chosen comments, grouped by case. The same selection gives the same bytes: the report has no time and no author. `warnings` are plain sentences about what the report leaves out or changes.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "markdown",
    "comments",
    "cases",
    "warnings"
  ],
  "properties": {
    "markdown": {
      "type": "string",
      "minLength": 1,
      "maxLength": 8388608
    },
    "comments": {
      "type": "integer",
      "minimum": 1,
      "maximum": 1000
    },
    "cases": {
      "type": "integer",
      "minimum": 1,
      "maximum": 1000
    },
    "warnings": {
      "type": "array",
      "maxItems": 3000,
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "tone",
          "text"
        ],
        "properties": {
          "tone": {
            "description": "warn: a link is missing or incomplete; info: text kept as plain text.",
            "enum": [
              "warn",
              "info"
            ]
          },
          "text": {
            "type": "string",
            "minLength": 1,
            "maxLength": 20000
          }
        }
      }
    }
  }
} as const;

export type CommentExportReport = FromSchema<typeof commentExportReportSchema>;

export const checkCommentExportReport: Check<CommentExportReport> = /* @__PURE__ */ checker(commentExportReport);
