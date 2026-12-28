// Generated from contracts/schemas/installation-response.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { installationResponse } from './installation-response.validator.js';

export const installationResponseSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/installation-response.schema.json",
  "title": "InstallationResponse",
  "description": "The Installation page, for the Owner and Admins: how people reach the installation, and the sign-in provider and owner on a network installation. Never a secret.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "access",
    "origin",
    "provider",
    "owner",
    "sessionHours",
    "screenshots"
  ],
  "properties": {
    "access": {
      "enum": [
        "local",
        "network"
      ]
    },
    "origin": {
      "description": "BEETLE_DESIGN_ORIGIN.",
      "type": "string",
      "minLength": 1,
      "maxLength": 2048
    },
    "provider": {
      "description": "The OpenID Connect provider on a network installation; null on a local one.",
      "oneOf": [
        {
          "type": "null"
        },
        {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "name",
            "issuer",
            "clientId"
          ],
          "properties": {
            "name": {
              "description": "BEETLE_DESIGN_OIDC_NAME, or the issuer's host.",
              "type": "string",
              "minLength": 1,
              "maxLength": 255
            },
            "issuer": {
              "type": "string",
              "minLength": 1,
              "maxLength": 2048
            },
            "clientId": {
              "type": "string",
              "minLength": 1,
              "maxLength": 512
            }
          }
        }
      ]
    },
    "owner": {
      "description": "The owner's provider account as last signed in; null on a local installation. name and email are null until the owner signs in with this release.",
      "oneOf": [
        {
          "type": "null"
        },
        {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "name",
            "email"
          ],
          "properties": {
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
                  "minLength": 3,
                  "maxLength": 254
                }
              ]
            }
          }
        }
      ]
    },
    "screenshots": {
      "description": "Which screenshots are kept: each project's newest `kept` versions with any an open comment or an approval refers to, or all; and the bytes the versions' screenshots and thumbnails use.",
      "type": "object",
      "additionalProperties": false,
      "required": [
        "keep",
        "kept",
        "bytes"
      ],
      "properties": {
        "keep": {
          "enum": [
            "newest",
            "all"
          ]
        },
        "kept": {
          "type": "integer",
          "minimum": 1
        },
        "bytes": {
          "type": "integer",
          "minimum": 0
        }
      }
    },
    "sessionHours": {
      "type": "integer",
      "minimum": 1,
      "maximum": 24
    }
  }
} as const;

export type InstallationResponse = FromSchema<typeof installationResponseSchema>;

export const checkInstallationResponse: Check<InstallationResponse> = /* @__PURE__ */ checker(installationResponse);
