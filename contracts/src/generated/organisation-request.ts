// Generated from contracts/schemas/organisation-request.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { organisationRequest } from './organisation-request.validator.js';

export const organisationRequestSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/organisation-request.schema.json",
  "title": "OrganisationRequest",
  "description": "A new organisation's name, or an organisation's new one.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "name"
  ],
  "properties": {
    "name": {
      "type": "string",
      "minLength": 1,
      "maxLength": 60
    }
  }
} as const;

export type OrganisationRequest = FromSchema<typeof organisationRequestSchema>;

export const checkOrganisationRequest: Check<OrganisationRequest> = /* @__PURE__ */ checker(organisationRequest);
