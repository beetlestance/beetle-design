// Generated from contracts/schemas/organisation-members-response.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { organisationMembersResponse } from './organisation-members-response.validator.js';

export const organisationMembersResponseSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/organisation-members-response.schema.json",
  "title": "OrganisationMembersResponse",
  "description": "Who has a role in the organisation, the Owner first, then installation Admins. For its Admins.",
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
          "role",
          "projects",
          "you",
          "lastSeenAt"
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
            "type": "boolean",
            "description": "Whether the sign-in provider vouched for the email at the last sign-in."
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
            ],
            "description": "Shown fixed: they hold every project and cannot be changed here."
          },
          "role": {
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
            "description": "The role on the whole organisation; null: chosen projects only."
          },
          "projects": {
            "type": "array",
            "maxItems": 1000,
            "items": {
              "type": "object",
              "additionalProperties": false,
              "required": [
                "id",
                "role"
              ],
              "properties": {
                "id": {
                  "type": "string",
                  "minLength": 1,
                  "maxLength": 200
                },
                "role": {
                  "enum": [
                    "admin",
                    "reviewer",
                    "viewer"
                  ]
                }
              }
            },
            "description": "Roles on single projects of this organisation. With a role on the organisation too, the higher wins."
          },
          "you": {
            "type": "boolean"
          },
          "lastSeenAt": {
            "oneOf": [
              {
                "type": "null"
              },
              {
                "type": "string",
                "format": "date-time"
              }
            ]
          }
        }
      }
    }
  }
} as const;

export type OrganisationMembersResponse = FromSchema<typeof organisationMembersResponseSchema>;

export const checkOrganisationMembersResponse: Check<OrganisationMembersResponse> = /* @__PURE__ */ checker(organisationMembersResponse);
