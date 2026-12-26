// Generated from contracts/schemas/project-move-request.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { projectMoveRequest } from './project-move-request.validator.js';

export const projectMoveRequestSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/project-move-request.schema.json",
  "title": "ProjectMoveRequest",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "organisation"
  ],
  "properties": {
    "organisation": {
      "type": "string",
      "pattern": "^[A-Za-z0-9_-]{1,64}$"
    }
  }
} as const;

export type ProjectMoveRequest = FromSchema<typeof projectMoveRequestSchema>;

export const checkProjectMoveRequest: Check<ProjectMoveRequest> = /* @__PURE__ */ checker(projectMoveRequest);
