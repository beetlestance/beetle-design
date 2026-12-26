// Generated from contracts/schemas/seen-machines-response.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { seenMachinesResponse } from './seen-machines-response.validator.js';

export const seenMachinesResponseSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/seen-machines-response.schema.json",
  "title": "SeenMachinesResponse",
  "description": "Machines the provider vouched for that no service account registers, last seen first: at most 100, kept 30 days.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "machines"
  ],
  "properties": {
    "machines": {
      "type": "array",
      "maxItems": 100,
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "issuer",
          "subject",
          "clientId",
          "refused",
          "firstSeenAt",
          "lastSeenAt"
        ],
        "properties": {
          "issuer": {
            "type": "string",
            "minLength": 1,
            "maxLength": 2048
          },
          "subject": {
            "type": "string",
            "minLength": 1,
            "maxLength": 255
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
          "refused": {
            "type": "integer",
            "minimum": 1
          },
          "firstSeenAt": {
            "type": "string",
            "format": "date-time"
          },
          "lastSeenAt": {
            "type": "string",
            "format": "date-time"
          }
        }
      }
    }
  }
} as const;

export type SeenMachinesResponse = FromSchema<typeof seenMachinesResponseSchema>;

export const checkSeenMachinesResponse: Check<SeenMachinesResponse> = /* @__PURE__ */ checker(seenMachinesResponse);
