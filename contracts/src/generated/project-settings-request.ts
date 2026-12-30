// Generated from contracts/schemas/project-settings-request.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { projectSettingsRequest } from './project-settings-request.validator.js';

export const projectSettingsRequestSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/project-settings-request.schema.json",
  "title": "ProjectSettingsRequest",
  "description": "What changes of a project's settings; what is left out stays.",
  "type": "object",
  "additionalProperties": false,
  "minProperties": 1,
  "properties": {
    "name": {
      "type": "string",
      "minLength": 1,
      "maxLength": 120
    },
    "largestText": {
      "enum": [
        100,
        130,
        150,
        200
      ]
    }
  }
} as const;

export type ProjectSettingsRequest = FromSchema<typeof projectSettingsRequestSchema>;

export const checkProjectSettingsRequest: Check<ProjectSettingsRequest> = /* @__PURE__ */ checker(projectSettingsRequest);
