// Generated from contracts/schemas/project-settings-response.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { projectSettingsResponse } from './project-settings-response.validator.js';

export const projectSettingsResponseSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/project-settings-response.schema.json",
  "title": "ProjectSettingsResponse",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "name",
    "organisation",
    "largestText",
    "design"
  ],
  "properties": {
    "name": {
      "type": "string",
      "minLength": 1,
      "maxLength": 120
    },
    "organisation": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "id",
        "name"
      ],
      "properties": {
        "id": {
          "type": "string",
          "pattern": "^[A-Za-z0-9_-]{1,64}$"
        },
        "name": {
          "type": "string",
          "minLength": 1,
          "maxLength": 120
        }
      }
    },
    "largestText": {
      "enum": [
        100,
        130,
        150,
        200
      ]
    },
    "design": {
      "description": "What the design's own files say; null for a project without a design.",
      "oneOf": [
        {
          "type": "null"
        },
        {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "rtl"
          ],
          "properties": {
            "rtl": {
              "type": "boolean"
            }
          }
        }
      ]
    }
  }
} as const;

export type ProjectSettingsResponse = FromSchema<typeof projectSettingsResponseSchema>;

export const checkProjectSettingsResponse: Check<ProjectSettingsResponse> = /* @__PURE__ */ checker(projectSettingsResponse);
