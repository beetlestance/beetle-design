// Generated from contracts/schemas/service-account-patch-request.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { serviceAccountPatchRequest } from './service-account-patch-request.validator.js';

export const serviceAccountPatchRequestSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/service-account-patch-request.schema.json",
  "title": "ServiceAccountPatchRequest",
  "description": "Changes to a service account; only what is given changes. A null clientId stops requiring one. The subject cannot change.",
  "type": "object",
  "additionalProperties": false,
  "required": [],
  "properties": {
    "name": {
      "type": "string",
      "minLength": 1,
      "maxLength": 120
    },
    "permissions": {
      "type": "array",
      "maxItems": 3,
      "uniqueItems": true,
      "items": {
        "type": "string",
        "enum": [
          "read",
          "upload",
          "edit_designs"
        ]
      }
    },
    "clientId": {
      "oneOf": [
        {
          "type": "null"
        },
        {
          "type": "string",
          "minLength": 1,
          "maxLength": 200
        }
      ]
    },
    "disabled": {
      "type": "boolean"
    },
    "organisations": {
      "oneOf": [
        {
          "type": "null"
        },
        {
          "type": "array",
          "maxItems": 1000,
          "items": {
            "type": "string",
            "pattern": "^[A-Za-z0-9_-]{1,64}$"
          },
          "uniqueItems": true
        }
      ],
      "description": "The organisations whose projects it reaches; null: every organisation, later ones too."
    }
  },
  "minProperties": 1
} as const;

export type ServiceAccountPatchRequest = FromSchema<typeof serviceAccountPatchRequestSchema>;

export const checkServiceAccountPatchRequest: Check<ServiceAccountPatchRequest> = /* @__PURE__ */ checker(serviceAccountPatchRequest);
