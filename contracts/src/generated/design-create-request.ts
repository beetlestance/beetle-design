// Generated from contracts/schemas/design-create-request.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { designCreateRequest } from './design-create-request.validator.js';

export const designCreateRequestSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/design-create-request.schema.json",
  "title": "DesignCreateRequest",
  "description": "Every file of a new design, as UTF-8 text. They are checked as a whole and stored as its first version, v1.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "files"
  ],
  "properties": {
    "files": {
      "type": "array",
      "minItems": 3,
      "maxItems": 10000,
      "description": "Needs design.json, tokens.json and content.schema.json. A screen is a folder, screens/<id>/index.html and states.json, with views/, dialogs/, components/ and data/ beside them; a design may have none yet, and start with tokens and components. Words go in locales/en/, and fixtures/<profile>.json only where profiles differ; 1 MiB a file, 16 MiB together.",
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "path",
          "text"
        ],
        "properties": {
          "path": {
            "type": "string",
            "pattern": "^(design\\.json|tokens\\.json|flows\\.json|interactions\\.json|content\\.schema\\.json|fixtures/[a-z0-9][a-z0-9-]{0,39}\\.json|styles/[a-z0-9][a-z0-9-]{0,39}\\.css|components/([a-z0-9][a-z0-9-]{0,39}/)?[a-z0-9][a-z0-9-]{0,39}\\.html|patterns/[a-z0-9][a-z0-9-]{0,39}\\.html|layouts/[a-z0-9][a-z0-9-]{0,39}\\.html|locales/[a-z]{2,3}(-[a-z0-9]{2,8})?/[a-z0-9][a-z0-9-]{0,39}\\.json|assets/[a-z0-9][a-z0-9-]{0,39}\\.(svg|webp|png)|screens/[a-z0-9][a-z0-9-]{0,39}/(index\\.html|states\\.json|interactions\\.json|(views|dialogs|components)/[a-z0-9][a-z0-9-]{0,39}\\.html|data/[a-z0-9][a-z0-9-]{0,39}\\.json))$"
          },
          "text": {
            "type": "string",
            "maxLength": 1048576
          }
        }
      }
    },
    "message": {
      "type": "string",
      "minLength": 1,
      "maxLength": 500,
      "description": "What this first version is."
    },
    "organisation": {
      "type": "string",
      "pattern": "^[A-Za-z0-9_-]{1,64}$",
      "description": "The organisation a new project goes into; the oldest you may create in when left out. For an existing project it must be its own."
    }
  }
} as const;

export type DesignCreateRequest = FromSchema<typeof designCreateRequestSchema>;

export const checkDesignCreateRequest: Check<DesignCreateRequest> = /* @__PURE__ */ checker(designCreateRequest);
