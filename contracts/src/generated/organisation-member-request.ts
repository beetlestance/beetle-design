// Generated from contracts/schemas/organisation-member-request.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { organisationMemberRequest } from './organisation-member-request.validator.js';

export const organisationMemberRequestSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/organisation-member-request.schema.json",
  "title": "OrganisationMemberRequest",
  "description": "A member's access in the organisation. role sets the role on the whole organisation (chosen: none); projects, when given, replaces their roles on single projects of it.",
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
        "viewer",
        "chosen"
      ],
      "description": "A role on the whole organisation, or chosen: only the projects listed."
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
      }
    }
  }
} as const;

export type OrganisationMemberRequest = FromSchema<typeof organisationMemberRequestSchema>;

export const checkOrganisationMemberRequest: Check<OrganisationMemberRequest> = /* @__PURE__ */ checker(organisationMemberRequest);
