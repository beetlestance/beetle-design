// Generated from contracts/schemas/projects-response.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { projectsResponse } from './projects-response.validator.js';

export const projectsResponseSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/projects-response.schema.json",
  "title": "ProjectsResponse",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "projects"
  ],
  "properties": {
    "projects": {
      "type": "array",
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "id",
          "name",
          "organisation",
          "kind",
          "createdAt",
          "latest",
          "design"
        ],
        "properties": {
          "id": {
            "type": "string",
            "minLength": 1,
            "maxLength": 200
          },
          "name": {
            "type": "string",
            "minLength": 1,
            "maxLength": 120
          },
          "kind": {
            "enum": [
              "screenshots",
              "design"
            ],
            "description": "A screenshot project holds pushed revisions (latest is its newest); a design holds HTML and CSS files, and the revisions of its implementation when some were uploaded into it (latest is null until then)."
          },
          "createdAt": {
            "type": "string",
            "format": "date-time"
          },
          "latest": {
            "oneOf": [
              {
                "type": "null"
              },
              {
                "type": "object",
                "additionalProperties": false,
                "required": [
                  "id",
                  "label",
                  "createdAt",
                  "number",
                  "summary",
                  "review"
                ],
                "properties": {
                  "id": {
                    "type": "string",
                    "minLength": 1,
                    "maxLength": 64
                  },
                  "label": {
                    "type": "string",
                    "minLength": 1,
                    "maxLength": 120
                  },
                  "createdAt": {
                    "type": "string",
                    "format": "date-time"
                  },
                  "number": {
                    "type": "integer",
                    "minimum": 1,
                    "description": "How many revisions the project has: this newest one's number."
                  },
                  "summary": {
                    "type": "object",
                    "additionalProperties": false,
                    "required": [
                      "cases",
                      "shots",
                      "skins",
                      "viewports",
                      "boards",
                      "scannedShots",
                      "findings",
                      "missingShots"
                    ],
                    "properties": {
                      "cases": {
                        "type": "integer",
                        "minimum": 0
                      },
                      "shots": {
                        "type": "integer",
                        "minimum": 0
                      },
                      "skins": {
                        "type": "integer",
                        "minimum": 0
                      },
                      "viewports": {
                        "type": "integer",
                        "minimum": 0
                      },
                      "boards": {
                        "type": "integer",
                        "minimum": 0
                      },
                      "scannedShots": {
                        "type": "integer",
                        "minimum": 0
                      },
                      "findings": {
                        "type": "integer",
                        "minimum": 0
                      },
                      "missingShots": {
                        "type": "integer",
                        "minimum": 0
                      }
                    }
                  },
                  "review": {
                    "description": "The project's review read against this revision: its cases by status (approved, changes requested, fixed and to be checked), and the open or reopened comments and the fixed ones on its cases. The rest of summary.cases is undecided.",
                    "type": "object",
                    "additionalProperties": false,
                    "required": [
                      "approved",
                      "changes",
                      "fixed",
                      "openComments",
                      "fixedComments",
                      "comparing"
                    ],
                    "properties": {
                      "comparing": {
                        "type": "integer",
                        "minimum": 0,
                        "description": "Undecided cases approved earlier whose newer screenshots are not yet compared."
                      },
                      "approved": {
                        "type": "integer",
                        "minimum": 0
                      },
                      "changes": {
                        "type": "integer",
                        "minimum": 0
                      },
                      "fixed": {
                        "type": "integer",
                        "minimum": 0
                      },
                      "openComments": {
                        "type": "integer",
                        "minimum": 0
                      },
                      "fixedComments": {
                        "type": "integer",
                        "minimum": 0
                      }
                    }
                  }
                }
              }
            ]
          },
          "design": {
            "description": "A design's screens at its newest version by status (approved, changes requested, fixed and to be checked; the rest is undecided), and its open or reopened and its fixed comments. Null for screenshots.",
            "oneOf": [
              {
                "type": "null"
              },
              {
                "type": "object",
                "additionalProperties": false,
                "required": [
                  "screens",
                  "approved",
                  "changes",
                  "fixed",
                  "openComments",
                  "fixedComments",
                  "comparing"
                ],
                "properties": {
                  "comparing": {
                    "type": "integer",
                    "minimum": 0,
                    "description": "Undecided screens approved earlier that no browser has yet compared with the newest version."
                  },
                  "screens": {
                    "type": "integer",
                    "minimum": 0
                  },
                  "approved": {
                    "type": "integer",
                    "minimum": 0
                  },
                  "changes": {
                    "type": "integer",
                    "minimum": 0
                  },
                  "fixed": {
                    "type": "integer",
                    "minimum": 0
                  },
                  "openComments": {
                    "type": "integer",
                    "minimum": 0
                  },
                  "fixedComments": {
                    "type": "integer",
                    "minimum": 0
                  }
                }
              }
            ]
          },
          "organisation": {
            "type": "string",
            "pattern": "^[A-Za-z0-9_-]{1,64}$"
          },
          "head": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "version",
              "label",
              "createdAt"
            ],
            "properties": {
              "version": {
                "type": "string",
                "pattern": "^[0-9a-f]{32}$"
              },
              "label": {
                "type": "string",
                "pattern": "^v[1-9][0-9]*( draft)?$",
                "maxLength": 32
              },
              "createdAt": {
                "type": "string",
                "format": "date-time"
              }
            }
          },
          "thumbnail": {
            "type": "string",
            "pattern": "^/api/v1/projects/[A-Za-z0-9._:%-]{1,603}/revisions/(latest|[0-9a-f]{32})/thumbnail$"
          }
        }
      }
    }
  }
} as const;

export type ProjectsResponse = FromSchema<typeof projectsResponseSchema>;

export const checkProjectsResponse: Check<ProjectsResponse> = /* @__PURE__ */ checker(projectsResponse);
