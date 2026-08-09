# SchemaSnap
SchemaSnap is a browser-based developer utility that converts sample JSON into typed models and schemas.
Paste JSON once and generate:
- TypeScript interfaces
- Python dataclasses
- Pydantic models
- JSON Schema
All processing happens locally in the browser.
## Features
- JSON validation with readable error messages
- TypeScript interface generation
- Python `dataclass` generation
- Pydantic `BaseModel` generation
- JSON Schema generation
- Nested object inference
- Primitive array inference
- Array-of-object model merging
- Optional-field inference across object arrays
- Conservative null handling
- Copy generated code
- Download generated files
- Built-in sample JSON
- Automated regression tests for inference behavior
## Example
Input:
```json
{
  "users": [
    {
      "id": 1,
      "name": "Alex",
      "email": "alex@example.com"
    },
    {
      "id": 2,
      "name": "Sam"
    }
  ]
}

TypeScript output:

interface Root {
  users: User[];
}
interface User {
  id: number;
  name: string;
  email?: string;
}

Python dataclass output:

from dataclasses import dataclass
from typing import Optional
@dataclass
class User:
    id: int
    name: str
    email: Optional[str] = None
@dataclass
class Root:
    users: list[User]

Pydantic output:

from pydantic import BaseModel
from typing import Optional
class User(BaseModel):
    id: int
    name: str
    email: Optional[str] = None
class Root(BaseModel):
    users: list[User]

JSON Schema output:

{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "title": "Root",
  "type": "object",
  "properties": {
    "users": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "id": {
            "type": "integer"
          },
          "name": {
            "type": "string"
          },
          "email": {
            "type": "string"
          }
        },
        "required": [
          "id",
          "name"
        ],
        "additionalProperties": false
      }
    }
  },
  "required": [
    "users"
  ],
  "additionalProperties": false
}

How It Works

SchemaSnap recursively inspects the supplied JSON and infers types from the values it observes.

For arrays of objects, it merges object shapes into one reusable model. Fields that appear in every object are treated as required. Fields missing from one or more objects are inferred as optional.

The generator does not use an external API or AI service.

Privacy

SchemaSnap runs entirely in the browser.

JSON content is not uploaded, stored remotely, or sent to a third party.

Built With

* HTML
* CSS
* Vanilla JavaScript
* Browser Clipboard API
* Browser Blob API
* Node.js built-in test utilities

Run Locally

Clone the repository:

git clone https://github.com/moliere73/SchemaSnap.git
cd SchemaSnap

Open directly:

open index.html

Or run a local server:

python3 -m http.server 8000

Then visit:

http://localhost:8000

Tests

Run the inference test suite:

node tests/inference.test.js

The tests cover:

* Primitive values
* Nested objects
* Primitive arrays
* Arrays of objects
* Optional fields
* Null values
* Mixed arrays
* Python model ordering
* Pydantic generation
* JSON Schema required-field inference

Project Structure

SchemaSnap/
├── index.html
├── styles.css
├── script.js
├── README.md
└── tests/
    └── inference.test.js

Current Limitations

SchemaSnap infers types from sample data, so generated models reflect only the values and structures present in the provided JSON.

Examples:

* A field containing only null cannot reveal its real underlying type.
* Empty arrays do not provide enough information to infer an item type.
* Python numeric inference depends on the examples provided, so a sample integer becomes int while a decimal becomes float.
* Advanced constraints such as enums, formats, numeric ranges, descriptions, and validation rules are not inferred yet.

Future Improvements

* Custom root model names
* Syntax highlighting
* Drag-and-drop JSON files
* JSON formatting
* Enum detection
* Date, email, and URL format inference
* Schema constraint inference
* Saved generation preferences
* Additional inference edge-case tests

Deployment

SchemaSnap can be deployed as a static site with GitHub Pages.

After enabling Pages, it will be available at:

https://moliere73.github.io/SchemaSnap/
Then in `nano`:
```text
Control + O
Enter
Control + X

After exiting, run:

git diff -- README.md
