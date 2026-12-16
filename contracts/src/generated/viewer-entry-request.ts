// Generated from contracts/schemas/viewer-entry-request.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { viewerEntryRequest } from './validators.js';

export const viewerEntryRequestSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/viewer-entry-request.schema.json",
  "title": "ViewerEntryRequest",
  "description": "An entry to allow: an exact email (name@example.com) or @ and a domain (@example.com). Trimmed and folded to lower case by the installation.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "entry"
  ],
  "properties": {
    "entry": {
      "type": "string",
      "minLength": 1,
      "maxLength": 300
    }
  }
} as const;

export type ViewerEntryRequest = FromSchema<typeof viewerEntryRequestSchema>;

export const checkViewerEntryRequest: Check<ViewerEntryRequest> = checker(viewerEntryRequest);
