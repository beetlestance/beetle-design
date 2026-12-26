// Generated from contracts/schemas/project-member-request.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { projectMemberRequest } from './project-member-request.validator.js';

export const projectMemberRequestSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/project-member-request.schema.json",
  "title": "ProjectMemberRequest",
  "description": "A member's role on one project.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "role"
  ],
  "properties": {
    "role": {
      "enum": [
        "admin",
        "reviewer",
        "viewer"
      ]
    }
  }
} as const;

export type ProjectMemberRequest = FromSchema<typeof projectMemberRequestSchema>;

export const checkProjectMemberRequest: Check<ProjectMemberRequest> = /* @__PURE__ */ checker(projectMemberRequest);
