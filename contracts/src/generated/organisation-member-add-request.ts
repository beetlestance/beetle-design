// Generated from contracts/schemas/organisation-member-add-request.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { organisationMemberAddRequest } from './organisation-member-add-request.validator.js';

export const organisationMemberAddRequestSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/organisation-member-add-request.schema.json",
  "title": "OrganisationMemberAddRequest",
  "description": "Adds a person who has signed in: by id (the Owner and installation Admins) or by their exact, verified email. Give exactly one.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "role"
  ],
  "properties": {
    "id": {
      "type": "string",
      "pattern": "^user:[0-9a-f]{16}$"
    },
    "email": {
      "type": "string",
      "minLength": 3,
      "maxLength": 254
    },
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

export type OrganisationMemberAddRequest = FromSchema<typeof organisationMemberAddRequestSchema>;

export const checkOrganisationMemberAddRequest: Check<OrganisationMemberAddRequest> = /* @__PURE__ */ checker(organisationMemberAddRequest);
