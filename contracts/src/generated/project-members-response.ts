// Generated from contracts/schemas/project-members-response.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { projectMembersResponse } from './validators.js';

export const projectMembersResponseSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/project-members-response.schema.json",
  "title": "ProjectMembersResponse",
  "description": "Everyone with a role on the project, and the role that applies. For its Admins.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "members"
  ],
  "properties": {
    "members": {
      "type": "array",
      "maxItems": 20000,
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "id",
          "status",
          "name",
          "email",
          "role"
        ],
        "properties": {
          "id": {
            "type": "string",
            "pattern": "^(user:[0-9a-f]{16}|[A-Za-z0-9_-]{1,64})$"
          },
          "status": {
            "enum": [
              "active",
              "invited",
              "blocked"
            ]
          },
          "name": {
            "oneOf": [
              {
                "type": "null"
              },
              {
                "type": "string",
                "minLength": 1,
                "maxLength": 120
              }
            ]
          },
          "email": {
            "oneOf": [
              {
                "type": "null"
              },
              {
                "type": "string",
                "minLength": 1,
                "maxLength": 260
              }
            ]
          },
          "role": {
            "enum": [
              "owner",
              "admin",
              "reviewer",
              "viewer",
              "none"
            ],
            "description": "`none`: the role on the project was taken away and nothing else gives one."
          }
        }
      }
    }
  }
} as const;

export type ProjectMembersResponse = FromSchema<typeof projectMembersResponseSchema>;

export const checkProjectMembersResponse: Check<ProjectMembersResponse> = checker(projectMembersResponse);
