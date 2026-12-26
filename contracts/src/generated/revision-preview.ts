// Generated from contracts/schemas/revision-preview.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { revisionPreview } from './revision-preview.validator.js';

export const revisionPreviewSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/revision-preview.schema.json",
  "title": "RevisionPreview",
  "description": "The first pictured case, with the widest thumbnail in each skin.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "alt",
    "tiles"
  ],
  "properties": {
    "alt": {
      "type": "string",
      "maxLength": 200
    },
    "tiles": {
      "type": "array",
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "sha256",
          "width",
          "height",
          "skin"
        ],
        "properties": {
          "sha256": {
            "type": "string",
            "pattern": "^[0-9a-f]{64}$"
          },
          "width": {
            "type": "integer",
            "minimum": 1,
            "maximum": 16384
          },
          "height": {
            "type": "integer",
            "minimum": 1,
            "maximum": 16384
          },
          "skin": {
            "type": "string",
            "pattern": "^[A-Za-z0-9][A-Za-z0-9._:-]{0,199}$"
          }
        }
      },
      "maxItems": 32
    }
  }
} as const;

export type RevisionPreview = FromSchema<typeof revisionPreviewSchema>;

export const checkRevisionPreview: Check<RevisionPreview> = /* @__PURE__ */ checker(revisionPreview);
