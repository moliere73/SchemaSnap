const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const source = fs.readFileSync("script.js", "utf8");

// Load only function declarations into a sandbox.
// Strip DOM-dependent top-level code.
const functionSection = source.slice(
  source.indexOf("function generateJsonSchema")
);

const sandbox = {
  console,
  Set,
  Map,
  JSON,
  Number,
  Object,
  Array,
  String,
  Boolean,
};

vm.createContext(sandbox);
vm.runInContext(functionSection, sandbox);

const {
  generateTypeScript,
  generatePythonDataclasses,
  generatePydanticModels,
  generateJsonSchema,
} = sandbox;

function test(name, callback) {
  try {
    callback();
    console.log(`✓ ${name}`);
  } catch (error) {
    console.error(`✗ ${name}`);
    throw error;
  }
}

test("generates primitive TypeScript fields", () => {
  const result = generateTypeScript({
    name: "Alex",
    age: 24,
    active: true,
  });

  assert.match(result, /name: string;/);
  assert.match(result, /age: number;/);
  assert.match(result, /active: boolean;/);
});

test("generates nested object types", () => {
  const result = generateTypeScript({
    profile: {
      city: "New York",
      verified: true,
    },
  });

  assert.match(result, /profile: Profile;/);
  assert.match(result, /interface Profile/);
});

test("generates homogeneous primitive arrays", () => {
  const result = generateTypeScript({
    skills: ["Python", "JavaScript"],
  });

  assert.match(result, /skills: string\[\];/);
});

test("merges array object shapes", () => {
  const result = generateTypeScript({
    users: [
      {
        id: 1,
        name: "Alex",
        email: "alex@example.com",
      },
      {
        id: 2,
        name: "Sam",
      },
    ],
  });

  assert.match(result, /users: User\[\];/);
  assert.match(result, /email\?: string;/);

  const matches = result.match(/interface User/g) || [];
  assert.equal(matches.length, 1);
});

test("generates Python optional fields", () => {
  const result = generatePythonDataclasses({
    users: [
      {
        id: 1,
        email: "alex@example.com",
      },
      {
        id: 2,
      },
    ],
  });

  assert.match(result, /from typing import Optional/);
  assert.match(result, /email: Optional\[str\] = None/);
});

test("defines nested Python classes before Root", () => {
  const result = generatePythonDataclasses({
    profile: {
      city: "New York",
    },
  });

  const profileIndex = result.indexOf("class Profile");
  const rootIndex = result.indexOf("class Root");

  assert.ok(profileIndex !== -1);
  assert.ok(rootIndex !== -1);
  assert.ok(profileIndex < rootIndex);
});

test("generates Pydantic BaseModel classes", () => {
  const result = generatePydanticModels({
    name: "Alex",
    age: 24,
  });

  assert.match(result, /from pydantic import BaseModel/);
  assert.match(result, /class Root\(BaseModel\)/);
});

test("handles null values conservatively", () => {
  const ts = generateTypeScript({
    middleName: null,
  });

  const py = generatePythonDataclasses({
    middleName: null,
  });

  assert.match(ts, /middleName: unknown \| null;/);
  assert.match(py, /middle_name: Optional\[Any\]/);
});

test("generates JSON Schema required fields correctly", () => {
  const result = JSON.parse(
    generateJsonSchema({
      users: [
        {
          id: 1,
          name: "Alex",
          email: "alex@example.com",
        },
        {
          id: 2,
          name: "Sam",
        },
      ],
    })
  );

  assert.deepEqual(result.required, ["users"]);

  const userSchema = result.properties.users.items;

  assert.deepEqual(
    userSchema.required,
    ["id", "name"]
  );

  assert.ok(userSchema.properties.email);
});

test("generates mixed primitive array unions", () => {
  const result = generateTypeScript({
    values: [1, "two", true],
  });

  assert.match(
    result,
    /values: \(number \| string \| boolean\)\[\];/
  );
});

console.log("\nAll SchemaSnap inference tests passed.");
