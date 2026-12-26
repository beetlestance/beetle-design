// Generated from contracts/schemas/project-members-response.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { projectMembersResponse } from './project-members-response.validator.js';

export const projectMembersResponseSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/project-members-response.schema.json",
  "title": "ProjectMembersResponse",
  "description": "Everyone with a role on the project. For its Admins.",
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
          "name",
          "email",
          "emailVerified",
          "installation",
          "organisationRole",
          "projectRole",
          "role",
          "you"
        ],
        "properties": {
          "id": {
            "type": "string",
            "pattern": "^user:[0-9a-f]{16}$"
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
          "emailVerified": {
            "type": "boolean"
          },
          "installation": {
            "oneOf": [
              {
                "type": "null"
              },
              {
                "enum": [
                  "owner",
                  "admin"
                ]
              }
            ]
          },
          "organisationRole": {
            "oneOf": [
              {
                "type": "null"
              },
              {
                "enum": [
                  "admin",
                  "reviewer",
                  "viewer"
                ]
              }
            ],
            "description": "The role on the project's organisation; it cannot be changed here."
          },
          "projectRole": {
            "oneOf": [
              {
                "type": "null"
              },
              {
                "enum": [
                  "admin",
                  "reviewer",
                  "viewer"
                ]
              }
            ],
            "description": "The role on this project alone, which PUT and DELETE change."
          },
          "role": {
            "enum": [
              "owner",
              "admin",
              "reviewer",
              "viewer"
            ],
            "description": "What applies: the highest."
          },
          "you": {
            "type": "boolean"
          }
        }
      }
    }
  }
} as const;

export type ProjectMembersResponse = FromSchema<typeof projectMembersResponseSchema>;

export const checkProjectMembersResponse: Check<ProjectMembersResponse> = /* @__PURE__ */ checker(projectMembersResponse);
