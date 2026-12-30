// Generated from contracts/schemas/audit-response.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { auditResponse } from './audit-response.validator.js';

export const auditResponseSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/audit-response.schema.json",
  "title": "AuditResponse",
  "description": "Sign-ins, token and service account use and access changes, newest first, at most 100 a page. Never a secret, and never the email of a refused sign-in.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "days",
    "events",
    "next",
    "actors"
  ],
  "properties": {
    "days": {
      "type": "integer",
      "minimum": 30,
      "maximum": 730
    },
    "events": {
      "type": "array",
      "maxItems": 100,
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "id",
          "at",
          "kind",
          "action",
          "actor",
          "who",
          "target",
          "project",
          "address",
          "outcome",
          "detail",
          "count"
        ],
        "properties": {
          "id": {
            "type": "string",
            "pattern": "^[A-Za-z0-9_-]{1,64}$"
          },
          "at": {
            "type": "string",
            "format": "date-time"
          },
          "kind": {
            "enum": [
              "sign-in",
              "access",
              "token"
            ]
          },
          "action": {
            "enum": [
              "signed_in",
              "signed_out",
              "refused",
              "session_ended",
              "invited",
              "rule_added",
              "rule_removed",
              "role_changed",
              "member_removed",
              "person_removed",
              "member_blocked",
              "member_allowed",
              "project_removed",
              "direction_removed",
              "comment_deleted",
              "token_created",
              "token_revoked",
              "token_expired",
              "token_first_use",
              "token_refused",
              "service_account_created",
              "service_account_changed",
              "service_account_disabled",
              "service_account_deleted",
              "machine_refused",
              "client_registered",
              "consent_given",
              "consent_refused",
              "token_issued",
              "joined",
              "member_added",
              "organisation_created",
              "organisation_renamed",
              "organisation_deleted",
              "project_moved",
              "project_renamed",
              "project_text_changed",
              "screenshots_setting_changed",
              "screenshots_cleared"
            ]
          },
          "actor": {
            "oneOf": [
              {
                "type": "null"
              },
              {
                "type": "string",
                "minLength": 1,
                "maxLength": 80
              }
            ]
          },
          "who": {
            "type": "string",
            "minLength": 1,
            "maxLength": 120
          },
          "target": {
            "oneOf": [
              {
                "type": "null"
              },
              {
                "type": "string",
                "minLength": 1,
                "maxLength": 400
              }
            ]
          },
          "project": {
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
          "address": {
            "oneOf": [
              {
                "type": "null"
              },
              {
                "type": "string",
                "minLength": 1,
                "maxLength": 64
              }
            ]
          },
          "outcome": {
            "enum": [
              "ok",
              "refused"
            ]
          },
          "detail": {
            "oneOf": [
              {
                "type": "null"
              },
              {
                "type": "string",
                "maxLength": 200000
              }
            ]
          },
          "count": {
            "type": "integer",
            "minimum": 1
          }
        }
      }
    },
    "next": {
      "oneOf": [
        {
          "type": "null"
        },
        {
          "type": "string",
          "minLength": 1,
          "maxLength": 100
        }
      ]
    },
    "actors": {
      "type": "array",
      "maxItems": 20000,
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "id",
          "name"
        ],
        "properties": {
          "id": {
            "type": "string",
            "minLength": 1,
            "maxLength": 80
          },
          "name": {
            "type": "string",
            "minLength": 1,
            "maxLength": 120
          }
        }
      }
    }
  }
} as const;

export type AuditResponse = FromSchema<typeof auditResponseSchema>;

export const checkAuditResponse: Check<AuditResponse> = /* @__PURE__ */ checker(auditResponse);
