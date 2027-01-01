// Generated from contracts/schemas/design-results.schema.json by contracts/scripts/generate.ts. Do not edit.
import type { FromSchema } from 'json-schema-to-ts';
import { checker, type Check } from '../check.js';
import { designResults } from './design-results.validator.js';

export const designResultsSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://raw.githubusercontent.com/beetlestance/beetle-design/main/contracts/schemas/design-results.schema.json",
  "title": "DesignResults",
  "description": "Renderer findings by input stamp. Board marks are transient and never stored.",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "results"
  ],
  "properties": {
    "comparing": {
      "type": "boolean"
    },
    "results": {
      "type": "array",
      "maxItems": 12000,
      "items": {
        "anyOf": [
          {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "name",
              "browser",
              "result"
            ],
            "properties": {
              "name": {
                "type": "string",
                "maxLength": 400,
                "pattern": "^c\\|"
              },
              "browser": {
                "type": "string",
                "maxLength": 60
              },
              "result": {
                "type": "object",
                "additionalProperties": false,
                "required": [
                  "loads",
                  "reason",
                  "findings",
                  "dropped"
                ],
                "properties": {
                  "loads": {
                    "type": "boolean"
                  },
                  "reason": {
                    "anyOf": [
                      {
                        "type": "null"
                      },
                      {
                        "type": "string",
                        "maxLength": 500
                      }
                    ]
                  },
                  "findings": {
                    "type": "array",
                    "maxItems": 500,
                    "items": {
                      "type": "object",
                      "additionalProperties": false,
                      "required": [
                        "check",
                        "rule",
                        "severity",
                        "anchor",
                        "message",
                        "found",
                        "count"
                      ],
                      "properties": {
                        "check": {
                          "type": "string",
                          "maxLength": 40
                        },
                        "rule": {
                          "type": "string",
                          "maxLength": 300
                        },
                        "severity": {
                          "enum": [
                            "error",
                            "warning",
                            "notice"
                          ]
                        },
                        "anchor": {
                          "anyOf": [
                            {
                              "type": "null"
                            },
                            {
                              "type": "object",
                              "additionalProperties": false,
                              "required": [
                                "file",
                                "id"
                              ],
                              "properties": {
                                "file": {
                                  "type": "string",
                                  "maxLength": 200
                                },
                                "id": {
                                  "type": "string",
                                  "maxLength": 200
                                },
                                "row": {
                                  "type": "integer",
                                  "minimum": 0
                                }
                              }
                            }
                          ]
                        },
                        "message": {
                          "type": "string",
                          "maxLength": 300
                        },
                        "found": {
                          "type": "string",
                          "maxLength": 300
                        },
                        "count": {
                          "type": "integer",
                          "minimum": 0,
                          "maximum": 1000000
                        }
                      }
                    }
                  },
                  "dropped": {
                    "type": "integer",
                    "minimum": 0,
                    "maximum": 1000000
                  }
                }
              }
            }
          },
          {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "name",
              "browser",
              "result"
            ],
            "properties": {
              "name": {
                "type": "string",
                "maxLength": 400,
                "pattern": "^b\\|"
              },
              "browser": {
                "type": "string",
                "maxLength": 60
              },
              "result": {
                "type": "object",
                "additionalProperties": false,
                "required": [
                  "state",
                  "fields",
                  "done",
                  "findings",
                  "held",
                  "unseen",
                  "unknown",
                  "worst",
                  "reason"
                ],
                "properties": {
                  "state": {
                    "enum": [
                      "done",
                      "running"
                    ]
                  },
                  "fields": {
                    "type": "integer",
                    "minimum": 0,
                    "maximum": 1000000
                  },
                  "done": {
                    "type": "integer",
                    "minimum": 0,
                    "maximum": 1000000
                  },
                  "findings": {
                    "type": "array",
                    "maxItems": 500,
                    "items": {
                      "type": "object",
                      "additionalProperties": true,
                      "required": [
                        "key",
                        "level",
                        "field",
                        "name",
                        "value",
                        "text",
                        "problem",
                        "rules",
                        "message",
                        "happens",
                        "places",
                        "at",
                        "ids",
                        "worst",
                        "uses",
                        "anchors",
                        "state",
                        "schema"
                      ],
                      "properties": {
                        "key": {
                          "type": "string",
                          "maxLength": 1000
                        },
                        "level": {
                          "enum": [
                            "broken",
                            "ugly",
                            "fragile"
                          ]
                        },
                        "field": {
                          "type": "string",
                          "maxLength": 200
                        },
                        "name": {
                          "type": "string",
                          "maxLength": 1000
                        },
                        "value": {
                          "type": "string",
                          "maxLength": 200
                        },
                        "text": {
                          "type": "string",
                          "maxLength": 20000
                        },
                        "problem": {
                          "type": "string",
                          "maxLength": 200
                        },
                        "rules": {
                          "type": "array",
                          "maxItems": 500,
                          "items": {
                            "type": "string",
                            "maxLength": 1000
                          }
                        },
                        "message": {
                          "type": "string",
                          "maxLength": 1000
                        },
                        "happens": {
                          "type": "string",
                          "maxLength": 4000
                        },
                        "places": {
                          "type": "array",
                          "maxItems": 500,
                          "items": {
                            "type": "string",
                            "maxLength": 1000
                          }
                        },
                        "at": {
                          "type": "object",
                          "additionalProperties": true,
                          "required": [],
                          "properties": {}
                        },
                        "ids": {
                          "type": "array",
                          "maxItems": 500,
                          "items": {
                            "type": "string",
                            "maxLength": 1000
                          }
                        },
                        "worst": {
                          "type": "array",
                          "maxItems": 500,
                          "items": {
                            "type": "string",
                            "maxLength": 1000
                          }
                        },
                        "uses": {
                          "type": "array",
                          "maxItems": 10000,
                          "items": {
                            "type": "object",
                            "additionalProperties": true,
                            "required": [],
                            "properties": {}
                          }
                        },
                        "anchors": {
                          "type": "array",
                          "maxItems": 50,
                          "items": {
                            "type": "object",
                            "additionalProperties": false,
                            "required": [
                              "file",
                              "id"
                            ],
                            "properties": {
                              "file": {
                                "type": "string",
                                "maxLength": 200
                              },
                              "id": {
                                "type": "string",
                                "maxLength": 200
                              }
                            }
                          }
                        },
                        "state": {
                          "type": "string",
                          "maxLength": 100
                        },
                        "schema": {
                          "type": "object",
                          "additionalProperties": true,
                          "required": [],
                          "properties": {}
                        },
                        "measuring": {
                          "description": "Only in a running result: the finding's length, places, cause and fix are still to come.",
                          "type": "boolean"
                        }
                      }
                    }
                  },
                  "held": {
                    "type": "array",
                    "maxItems": 500,
                    "items": {
                      "type": "object",
                      "additionalProperties": false,
                      "required": [
                        "name",
                        "line"
                      ],
                      "properties": {
                        "name": {
                          "type": "string",
                          "maxLength": 1000
                        },
                        "line": {
                          "type": "string",
                          "maxLength": 2000
                        }
                      }
                    }
                  },
                  "unseen": {
                    "type": "array",
                    "maxItems": 500,
                    "items": {
                      "type": "string",
                      "maxLength": 1000
                    }
                  },
                  "unknown": {
                    "type": "array",
                    "maxItems": 500,
                    "items": {
                      "type": "string",
                      "maxLength": 1000
                    }
                  },
                  "worst": {
                    "type": "object",
                    "additionalProperties": true,
                    "required": [],
                    "properties": {}
                  },
                  "reason": {
                    "anyOf": [
                      {
                        "type": "null"
                      },
                      {
                        "type": "string",
                        "maxLength": 500
                      }
                    ]
                  }
                }
              }
            }
          },
          {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "name",
              "browser",
              "result"
            ],
            "properties": {
              "name": {
                "type": "string",
                "maxLength": 400,
                "pattern": "^s\\|"
              },
              "browser": {
                "type": "string",
                "maxLength": 60
              },
              "result": {
                "type": "object",
                "additionalProperties": false,
                "required": [
                  "same"
                ],
                "properties": {
                  "same": {
                    "type": "boolean"
                  },
                  "hidden": {
                    "description": "They look the same, but something in the state changed: it is covered, scrolled away or cut off.",
                    "type": "boolean"
                  }
                }
              }
            }
          },
          {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "name",
              "browser",
              "result"
            ],
            "properties": {
              "name": {
                "type": "string",
                "maxLength": 400,
                "pattern": "^d\\|"
              },
              "browser": {
                "type": "string",
                "maxLength": 60
              },
              "result": {
                "type": "object",
                "additionalProperties": false,
                "required": [
                  "may"
                ],
                "properties": {
                  "may": {
                    "description": "How many of the screen's states may differ, by what their drawings read: the others are known to be the same.",
                    "type": "integer",
                    "minimum": 0,
                    "maximum": 1000000
                  }
                }
              }
            }
          },
          {
            "type": "object",
            "additionalProperties": false,
            "required": [
              "name",
              "browser",
              "result"
            ],
            "properties": {
              "name": {
                "type": "string",
                "maxLength": 400,
                "pattern": "^u\\|"
              },
              "browser": {
                "type": "string",
                "maxLength": 60
              },
              "result": {
                "type": "object",
                "additionalProperties": false,
                "required": [
                  "elements",
                  "values",
                  "idle"
                ],
                "properties": {
                  "elements": {
                    "type": "integer",
                    "minimum": 0,
                    "maximum": 1000000
                  },
                  "values": {
                    "type": "array",
                    "maxItems": 500,
                    "items": {
                      "type": "object",
                      "additionalProperties": false,
                      "required": [
                        "kind",
                        "value",
                        "token",
                        "count"
                      ],
                      "properties": {
                        "kind": {
                          "enum": [
                            "text",
                            "background",
                            "border",
                            "size",
                            "family",
                            "weight",
                            "line",
                            "space",
                            "radius",
                            "shadow"
                          ]
                        },
                        "value": {
                          "type": "string",
                          "maxLength": 300,
                          "pattern": "^[^;{}<>]*$"
                        },
                        "token": {
                          "anyOf": [
                            {
                              "type": "null"
                            },
                            {
                              "type": "string",
                              "maxLength": 300
                            }
                          ]
                        },
                        "unwritten": {
                          "type": "boolean"
                        },
                        "count": {
                          "type": "integer",
                          "minimum": 0,
                          "maximum": 1000000
                        },
                        "anchor": {
                          "type": "object",
                          "additionalProperties": false,
                          "required": [
                            "file",
                            "id"
                          ],
                          "properties": {
                            "file": {
                              "type": "string",
                              "maxLength": 200
                            },
                            "id": {
                              "type": "string",
                              "maxLength": 200
                            }
                          }
                        }
                      }
                    }
                  },
                  "idle": {
                    "type": "array",
                    "maxItems": 20,
                    "items": {
                      "type": "object",
                      "additionalProperties": false,
                      "required": [
                        "properties",
                        "count"
                      ],
                      "properties": {
                        "properties": {
                          "type": "array",
                          "maxItems": 4,
                          "items": {
                            "type": "string",
                            "maxLength": 20
                          }
                        },
                        "count": {
                          "type": "integer",
                          "minimum": 0,
                          "maximum": 1000000
                        },
                        "anchor": {
                          "type": "object",
                          "additionalProperties": false,
                          "required": [
                            "file",
                            "id"
                          ],
                          "properties": {
                            "file": {
                              "type": "string",
                              "maxLength": 200
                            },
                            "id": {
                              "type": "string",
                              "maxLength": 200
                            }
                          }
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        ]
      }
    },
    "marks": {
      "type": "array",
      "maxItems": 1000,
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "rule",
          "anchors",
          "copy"
        ],
        "properties": {
          "rule": {
            "type": "string",
            "maxLength": 100
          },
          "anchors": {
            "type": "array",
            "maxItems": 2,
            "items": {
              "type": "object",
              "additionalProperties": false,
              "required": [
                "file",
                "id"
              ],
              "properties": {
                "file": {
                  "type": "string",
                  "maxLength": 500
                },
                "id": {
                  "type": "string",
                  "maxLength": 500
                }
              }
            }
          },
          "copy": {
            "type": "integer",
            "minimum": 0
          }
        }
      }
    }
  }
} as const;

export type DesignResults = FromSchema<typeof designResultsSchema>;

export const checkDesignResults: Check<DesignResults> = /* @__PURE__ */ checker(designResults);
