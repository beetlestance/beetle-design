// Generated from contracts/schemas/viewer-removal-response.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { viewerRemovalResponse } from './validators.js';

export const viewerRemovalResponseSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/viewer-removal-response.schema.json",
  "title": "ViewerRemovalResponse",
  "description": "An entry removed: how many Viewer sessions that no other entry admits were ended in the same request.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "sessionsEnded"
  ],
  "properties": {
    "sessionsEnded": {
      "type": "integer",
      "minimum": 0
    }
  }
} as const;

export type ViewerRemovalResponse = FromSchema<typeof viewerRemovalResponseSchema>;

export const checkViewerRemovalResponse: Check<ViewerRemovalResponse> = checker(viewerRemovalResponse);
