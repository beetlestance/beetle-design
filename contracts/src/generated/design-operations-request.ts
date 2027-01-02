// Generated from contracts/schemas/design-operations-request.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { designOperationsRequest } from './design-operations-request.validator.js';

export const designOperationsRequestSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/design-operations-request.schema.json",
  "title": "DesignOperationsRequest",
  "description": "Edits a design by operations, applied in order and all or none, after the version named as base (the head). Accepted operations make one checkpoint.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "base",
    "operations"
  ],
  "properties": {
    "base": {
      "type": "string",
      "pattern": "^[0-9a-f]{32}$",
      "description": "The head the operations were written against; a different head is refused with head_moved."
    },
    "agent": {
      "type": "string",
      "pattern": "^[A-Za-z0-9][A-Za-z0-9 ._-]{0,39}$",
      "description": "The agent's name, shown to reviewers while it edits."
    },
    "message": {
      "type": "string",
      "minLength": 1,
      "maxLength": 500,
      "description": "What the checkpoint does."
    },
    "operations": {
      "type": "array",
      "minItems": 1,
      "maxItems": 2000,
      "items": {
        "type": "object",
        "minProperties": 1,
        "maxProperties": 1,
        "additionalProperties": false,
        "properties": {
          "setToken": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "skin",
              "name",
              "value"
            ],
            "properties": {
              "skin": {
                "type": "string",
                "pattern": "^[a-z0-9][a-z0-9-]{0,39}$",
                "description": "A skin id, or all for every skin."
              },
              "name": {
                "type": "string",
                "pattern": "^[a-z][a-z0-9-]*(\\.[a-z0-9][a-z0-9-]*)*$",
                "maxLength": 80
              },
              "value": {
                "oneOf": [
                  {
                    "type": "null"
                  },
                  {
                    "type": "string",
                    "minLength": 1,
                    "maxLength": 200
                  }
                ],
                "description": "null removes the token."
              }
            },
            "description": "Sets one token in tokens.json."
          },
          "setAttribute": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "file",
              "id",
              "name",
              "value"
            ],
            "properties": {
              "file": {
                "type": "string",
                "minLength": 1,
                "maxLength": 120,
                "description": "A workspace path, such as screens/inbox/index.html, screens/inbox/views/list.html or components/menu.html."
              },
              "id": {
                "type": "string",
                "pattern": "^[A-Za-z0-9_-]{1,64}(/[A-Za-z0-9_-]{1,64}){0,8}$",
                "description": "An element's data-id within its file. An address such as m1/title is refused, saying which component to edit."
              },
              "name": {
                "type": "string",
                "pattern": "^[a-z][a-z0-9-]{0,63}$"
              },
              "value": {
                "oneOf": [
                  {
                    "type": "null"
                  },
                  {
                    "type": "string",
                    "maxLength": 2000
                  }
                ],
                "description": "null removes the attribute."
              }
            },
            "description": "Sets or removes one attribute (class, data-text, data-each, …) of an element. data-id cannot be changed."
          },
          "insert": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "file",
              "target",
              "at",
              "html"
            ],
            "properties": {
              "file": {
                "type": "string",
                "minLength": 1,
                "maxLength": 120,
                "description": "A workspace path, such as screens/inbox/index.html, screens/inbox/views/list.html or components/menu.html."
              },
              "target": {
                "type": "string",
                "pattern": "^[A-Za-z0-9_-]{1,64}(/[A-Za-z0-9_-]{1,64}){0,8}$",
                "description": "An element's data-id within its file. An address such as m1/title is refused, saying which component to edit."
              },
              "at": {
                "type": "string",
                "enum": [
                  "before",
                  "after",
                  "start",
                  "end"
                ],
                "description": "before or after the target, or as its first (start) or last (end) child."
              },
              "html": {
                "type": "string",
                "minLength": 1,
                "maxLength": 65536
              }
            },
            "description": "Inserts markup next to or inside an element. New elements get ids, answered in the response."
          },
          "move": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "file",
              "id",
              "target",
              "at"
            ],
            "properties": {
              "file": {
                "type": "string",
                "minLength": 1,
                "maxLength": 120,
                "description": "A workspace path, such as screens/inbox/index.html, screens/inbox/views/list.html or components/menu.html."
              },
              "id": {
                "type": "string",
                "pattern": "^[A-Za-z0-9_-]{1,64}(/[A-Za-z0-9_-]{1,64}){0,8}$",
                "description": "An element's data-id within its file. An address such as m1/title is refused, saying which component to edit."
              },
              "target": {
                "type": "string",
                "pattern": "^[A-Za-z0-9_-]{1,64}(/[A-Za-z0-9_-]{1,64}){0,8}$",
                "description": "An element's data-id within its file. An address such as m1/title is refused, saying which component to edit."
              },
              "at": {
                "type": "string",
                "enum": [
                  "before",
                  "after",
                  "start",
                  "end"
                ],
                "description": "before or after the target, or as its first (start) or last (end) child."
              }
            },
            "description": "Moves an element, with its children, next to or inside another in the same file."
          },
          "remove": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "file",
              "id"
            ],
            "properties": {
              "file": {
                "type": "string",
                "minLength": 1,
                "maxLength": 120,
                "description": "A workspace path, such as screens/inbox/index.html, screens/inbox/views/list.html or components/menu.html."
              },
              "id": {
                "type": "string",
                "pattern": "^[A-Za-z0-9_-]{1,64}(/[A-Za-z0-9_-]{1,64}){0,8}$",
                "description": "An element's data-id within its file. An address such as m1/title is refused, saying which component to edit."
              }
            },
            "description": "Removes an element with its children."
          },
          "replace": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "file",
              "old",
              "new"
            ],
            "properties": {
              "file": {
                "type": "string",
                "minLength": 1,
                "maxLength": 120,
                "description": "A workspace path, such as screens/inbox/index.html, screens/inbox/views/list.html or components/menu.html."
              },
              "old": {
                "type": "string",
                "minLength": 1,
                "maxLength": 65536
              },
              "new": {
                "type": "string",
                "maxLength": 65536
              }
            },
            "description": "Replaces text that occurs exactly once in a file."
          },
          "setJson": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "file",
              "pointer"
            ],
            "properties": {
              "file": {
                "type": "string",
                "minLength": 1,
                "maxLength": 120,
                "description": "A workspace path, such as screens/inbox/index.html, screens/inbox/views/list.html or components/menu.html."
              },
              "pointer": {
                "type": "string",
                "maxLength": 500,
                "pattern": "^(/[^/]*)+$",
                "description": "A JSON Pointer (RFC 6901) into the file."
              },
              "value": {
                "description": "Absent removes the member."
              }
            },
            "description": "Sets or removes one value in a JSON file (design.json, states.json, content.schema.json, a fixture)."
          },
          "setFixture": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "profile",
              "key"
            ],
            "properties": {
              "profile": {
                "type": "string",
                "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
              },
              "key": {
                "type": "string",
                "minLength": 1,
                "maxLength": 200,
                "description": "A content key, dot separated; digits index lists (tasks.0.title)."
              },
              "value": {
                "description": "Absent removes the value."
              }
            },
            "description": "Sets or removes one content value in a profile's fixture."
          },
          "writeFile": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "file",
              "text"
            ],
            "properties": {
              "file": {
                "type": "string",
                "minLength": 1,
                "maxLength": 120,
                "description": "A workspace path, such as screens/inbox/index.html, screens/inbox/views/list.html or components/menu.html."
              },
              "text": {
                "type": "string",
                "maxLength": 1048576
              }
            },
            "description": "Creates a file that does not exist yet (a screen, component, stylesheet or fixture)."
          },
          "renamePress": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "from",
              "to"
            ],
            "properties": {
              "from": {
                "type": "string",
                "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
              },
              "to": {
                "type": "string",
                "pattern": "^[a-z0-9][a-z0-9-]{0,39}$"
              }
            },
            "description": "Renames a press everywhere it is written: markup, the content that gives it, every interactions.json and the flows' steps. Refused when the new name is written already."
          },
          "deleteFile": {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "file"
            ],
            "properties": {
              "file": {
                "type": "string",
                "minLength": 1,
                "maxLength": 120,
                "description": "A workspace path, such as screens/inbox/index.html, screens/inbox/views/list.html or components/menu.html."
              }
            },
            "description": "Deletes a file."
          }
        },
        "description": "One operation: an object with exactly one member naming it."
      }
    }
  }
} as const;

export type DesignOperationsRequest = FromSchema<typeof designOperationsRequestSchema>;

export const checkDesignOperationsRequest: Check<DesignOperationsRequest> = /* @__PURE__ */ checker(designOperationsRequest);
