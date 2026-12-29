// Generated from contracts/schemas/design-app-files-request.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { designAppFilesRequest } from './design-app-files-request.validator.js';

export const designAppFilesRequestSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/design-app-files-request.schema.json",
  "title": "DesignAppFilesRequest",
  "description": "Which named version's app files are asked for, and the checksums of the files the app holds now.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "files"
  ],
  "properties": {
    "version": {
      "type": "string",
      "pattern": "^(v[1-9][0-9]{0,5}|[0-9a-f]{32})$",
      "description": "A named version, by name or id. The newest named version without it."
    },
    "components": {
      "type": "boolean",
      "description": "Also answer the components' files, and which versions their checksums are from. Without it only tokens.css."
    },
    "files": {
      "type": "array",
      "maxItems": 2000,
      "items": {
        "$ref": "#/$defs/held"
      }
    }
  },
  "$defs": {
    "held": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "path",
        "sha256"
      ],
      "properties": {
        "path": {
          "type": "string",
          "pattern": "^(tokens\\.css|components/[a-z0-9][a-z0-9-]{0,39}\\.css)$"
        },
        "sha256": {
          "type": "string",
          "pattern": "^[0-9a-f]{64}$"
        }
      }
    }
  }
} as const;

export type DesignAppFilesRequest = FromSchema<typeof designAppFilesRequestSchema>;

export const checkDesignAppFilesRequest: Check<DesignAppFilesRequest> = /* @__PURE__ */ checker(designAppFilesRequest);
