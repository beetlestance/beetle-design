// Generated from contracts/schemas/organisations-response.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { organisationsResponse } from './organisations-response.validator.js';

export const organisationsResponseSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/organisations-response.schema.json",
  "title": "OrganisationsResponse",
  "description": "The organisations the caller sees, oldest first. create: whether the caller may make and delete organisations.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "create",
    "organisations"
  ],
  "properties": {
    "create": {
      "type": "boolean"
    },
    "organisations": {
      "type": "array",
      "maxItems": 1000,
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "id",
          "name",
          "createdAt",
          "role",
          "projects",
          "people"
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
          },
          "createdAt": {
            "type": "string",
            "format": "date-time"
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
            "description": "The caller's role on the whole organisation (admin for the Owner and installation Admins); null: roles on chosen projects only."
          },
          "projects": {
            "type": "integer",
            "minimum": 0,
            "description": "Projects in it that the caller sees."
          },
          "people": {
            "oneOf": [
              {
                "type": "null"
              },
              {
                "type": "integer",
                "minimum": 0
              }
            ],
            "description": "People with a role in it, the Owner and installation Admins included; null unless the caller is its Admin."
          }
        }
      }
    }
  }
} as const;

export type OrganisationsResponse = FromSchema<typeof organisationsResponseSchema>;

export const checkOrganisationsResponse: Check<OrganisationsResponse> = /* @__PURE__ */ checker(organisationsResponse);
