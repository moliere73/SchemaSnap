const jsonInput = document.getElementById("jsonInput");
const generateButton = document.getElementById("generateButton");
const loadSampleButton = document.getElementById("loadSampleButton");
const languageSelect = document.getElementById("languageSelect");
const outputCode = document.querySelector("#outputCode code");
const copyButton = document.getElementById("copyButton");
const downloadButton = document.getElementById("downloadButton");
const errorMessage = document.getElementById("errorMessage");

let parsedJson = null;

const sampleJson = {
  name: "Alex",
  age: 24,
  active: true,
  skills: ["Python", "JavaScript"],
  profile: {
    city: "New York",
    verified: false
  }
};

loadSampleButton.addEventListener("click", () => {
  jsonInput.value = JSON.stringify(sampleJson, null, 2);
  clearError();
});

generateButton.addEventListener("click", generateTypes);
languageSelect.addEventListener("change", () => {
  if (parsedJson !== null) {
    renderOutput();
  }
});

downloadButton.addEventListener("click", () => {
  const code = outputCode.textContent;

  if (
    !code ||
    code === "Your generated types will appear here."
  ) {
    return;
  }

  const isTypeScript = languageSelect.value === "typescript";
  const extension = isTypeScript ? "ts" : "py";
  const mimeType = isTypeScript
    ? "text/typescript;charset=utf-8"
    : "text/x-python;charset=utf-8";

  const blob = new Blob([code], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = `schemasnap-generated.${extension}`;

  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
});

copyButton.addEventListener("click", async () => {
  const text = outputCode.textContent;

  if (!text || text === "Your generated types will appear here.") {
    return;
  }

  await navigator.clipboard.writeText(text);

  const originalText = copyButton.textContent;
  copyButton.textContent = "Copied";

  setTimeout(() => {
    copyButton.textContent = originalText;
  }, 1200);
});

function generateTypes() {
  clearError();

  const raw = jsonInput.value.trim();

  if (!raw) {
    showError("Paste some JSON first.");
    return;
  }

  try {
    parsedJson = JSON.parse(raw);
    renderOutput();
  } catch (error) {
    showError(`Invalid JSON: ${error.message}`);
  }
}

function renderOutput() {
  if (languageSelect.value === "typescript") {
    outputCode.textContent = generateTypeScript(parsedJson);
  } else if (languageSelect.value === "python") {
    outputCode.textContent = generatePythonDataclasses(parsedJson);
  } else if (languageSelect.value === "pydantic") {
    outputCode.textContent = generatePydanticModels(parsedJson);
  } else {
    outputCode.textContent = generateJsonSchema(parsedJson);
  }
}

function generateJsonSchema(value) {
  const schema = inferJsonSchema(value);

  const rootSchema = {
    "$schema": "https://json-schema.org/draft/2020-12/schema",
    title: "Root",
    ...schema,
  };

  return JSON.stringify(rootSchema, null, 2);
}

function inferJsonSchema(value) {
  if (value === null) {
    return {
      type: "null",
    };
  }

  if (Array.isArray(value)) {
    if (value.length === 0) {
      return {
        type: "array",
        items: {},
      };
    }

    if (value.every(isPlainObject)) {
      return {
        type: "array",
        items: inferJsonObjectArraySchema(value),
      };
    }

    const schemas = value.map((item) => inferJsonSchema(item));
    const uniqueSchemas = deduplicateSchemas(schemas);

    return {
      type: "array",
      items:
        uniqueSchemas.length === 1
          ? uniqueSchemas[0]
          : { anyOf: uniqueSchemas },
    };
  }

  if (typeof value === "object") {
    const properties = {};
    const required = [];

    Object.entries(value).forEach(([key, fieldValue]) => {
      properties[key] = inferJsonSchema(fieldValue);
      required.push(key);
    });

    return {
      type: "object",
      properties,
      required,
      additionalProperties: false,
    };
  }

  if (typeof value === "string") {
    return {
      type: "string",
    };
  }

  if (typeof value === "number") {
    return {
      type: Number.isInteger(value) ? "integer" : "number",
    };
  }

  if (typeof value === "boolean") {
    return {
      type: "boolean",
    };
  }

  return {};
}

function inferJsonObjectArraySchema(items) {
  const keys = [...new Set(items.flatMap((item) => Object.keys(item)))];

  const properties = {};
  const required = [];

  keys.forEach((key) => {
    const presentValues = items
      .filter((item) =>
        Object.prototype.hasOwnProperty.call(item, key)
      )
      .map((item) => item[key]);

    const schemas = presentValues.map((value) =>
      inferJsonSchema(value)
    );

    const uniqueSchemas = deduplicateSchemas(schemas);

    properties[key] =
      uniqueSchemas.length === 1
        ? uniqueSchemas[0]
        : { anyOf: uniqueSchemas };

    if (presentValues.length === items.length) {
      required.push(key);
    }
  });

  return {
    type: "object",
    properties,
    required,
    additionalProperties: false,
  };
}

function deduplicateSchemas(schemas) {
  const seen = new Set();

  return schemas.filter((schema) => {
    const key = JSON.stringify(schema);

    if (seen.has(key)) {
      return false;
    }

    seen.add(key);
    return true;
  });
}

function generatePydanticModels(value) {
  const definitions = [];
  const imports = new Set(["from pydantic import BaseModel"]);

  const rootType = inferPydanticType(
    value,
    "Root",
    definitions,
    imports
  );

  if (definitions.length === 0) {
    return [
      ...imports,
      "",
      `Root = ${rootType}`,
    ].join("\n");
  }

  return [
    [...imports].join("\n"),
    definitions.join("\n\n"),
  ]
    .filter(Boolean)
    .join("\n\n");
}

function inferPydanticType(value, suggestedName, definitions, imports) {
  if (value === null) {
    imports.add("from typing import Any, Optional");
    return "Optional[Any]";
  }

  if (Array.isArray(value)) {
    if (value.length === 0) {
      imports.add("from typing import Any");
      return "list[Any]";
    }

    if (value.every(isPlainObject)) {
      return `list[${inferPydanticObjectArray(
        value,
        suggestedName,
        definitions,
        imports
      )}]`;
    }

    const itemTypes = [
      ...new Set(
        value.map((item) =>
          inferPydanticType(
            item,
            singularize(suggestedName),
            definitions,
            imports
          )
        )
      ),
    ];

    if (itemTypes.length === 1) {
      return `list[${itemTypes[0]}]`;
    }

    imports.add("from typing import Union");
    return `list[Union[${itemTypes.join(", ")}]]`;
  }

  if (typeof value === "object") {
    const className = toPascalCase(suggestedName);

    const fields = Object.entries(value).map(
      ([key, fieldValue]) => {
        const fieldType = inferPydanticType(
          fieldValue,
          key,
          definitions,
          imports
        );

        return `    ${formatPythonFieldName(key)}: ${fieldType}`;
      }
    );

    const definition =
      `class ${className}(BaseModel):\n` +
      `${fields.length ? fields.join("\n") : "    pass"}`;

    if (!definitions.includes(definition)) {
      definitions.push(definition);
    }

    return className;
  }

  if (typeof value === "string") {
    return "str";
  }

  if (typeof value === "number") {
    return Number.isInteger(value) ? "int" : "float";
  }

  if (typeof value === "boolean") {
    return "bool";
  }

  imports.add("from typing import Any");
  return "Any";
}

function inferPydanticObjectArray(
  items,
  suggestedName,
  definitions,
  imports
) {
  const className = toPascalCase(singularize(suggestedName));
  const keys = [...new Set(items.flatMap((item) => Object.keys(item)))];

  const requiredFields = [];
  const optionalFields = [];

  keys.forEach((key) => {
    const presentValues = items
      .filter((item) =>
        Object.prototype.hasOwnProperty.call(item, key)
      )
      .map((item) => item[key]);

    const optional = presentValues.length < items.length;

    const types = [
      ...new Set(
        presentValues.map((value) =>
          inferPydanticType(
            value,
            key,
            definitions,
            imports
          )
        )
      ),
    ];

    let fieldType;

    if (types.length === 1) {
      fieldType = types[0];
    } else {
      imports.add("from typing import Union");
      fieldType = `Union[${types.join(", ")}]`;
    }

    const fieldName = formatPythonFieldName(key);

    if (optional) {
      imports.add("from typing import Optional");
      optionalFields.push(
        `    ${fieldName}: Optional[${fieldType}] = None`
      );
    } else {
      requiredFields.push(
        `    ${fieldName}: ${fieldType}`
      );
    }
  });

  const fields = [...requiredFields, ...optionalFields];

  const definition =
    `class ${className}(BaseModel):\n` +
    `${fields.length ? fields.join("\n") : "    pass"}`;

  definitions.push(definition);

  return className;
}

function generatePythonDataclasses(value) {
  const definitions = [];
  const imports = new Set(["from dataclasses import dataclass"]);

  const rootType = inferPythonType(
    value,
    "Root",
    definitions,
    imports
  );

  if (definitions.length === 0) {
    return [
      ...imports,
      "",
      `Root = ${rootType}`,
    ].join("\n");
  }

  return [
    [...imports].join("\n"),
    definitions.join("\n\n"),
  ]
    .filter(Boolean)
    .join("\n\n");
}

function inferPythonType(value, suggestedName, definitions, imports) {
  if (value === null) {
    imports.add("from typing import Any, Optional");
    return "Optional[Any]";
  }

  if (Array.isArray(value)) {
    if (value.length === 0) {
      imports.add("from typing import Any");
      return "list[Any]";
    }

    if (value.every(isPlainObject)) {
      return `list[${inferPythonObjectArray(
        value,
        suggestedName,
        definitions,
        imports
      )}]`;
    }

    const itemTypes = [
      ...new Set(
        value.map((item) =>
          inferPythonType(
            item,
            singularize(suggestedName),
            definitions,
            imports
          )
        )
      ),
    ];

    if (itemTypes.length === 1) {
      return `list[${itemTypes[0]}]`;
    }

    imports.add("from typing import Union");
    return `list[Union[${itemTypes.join(", ")}]]`;
  }

  if (typeof value === "object") {
    const className = toPascalCase(suggestedName);

    const fields = Object.entries(value).map(
      ([key, fieldValue]) => {
        const fieldType = inferPythonType(
          fieldValue,
          key,
          definitions,
          imports
        );

        return `    ${formatPythonFieldName(key)}: ${fieldType}`;
      }
    );

    const definition =
      `@dataclass\n` +
      `class ${className}:\n` +
      `${fields.length ? fields.join("\n") : "    pass"}`;

    if (!definitions.includes(definition)) {
      definitions.push(definition);
    }

    return className;
  }

  if (typeof value === "string") {
    return "str";
  }

  if (typeof value === "number") {
    return Number.isInteger(value) ? "int" : "float";
  }

  if (typeof value === "boolean") {
    return "bool";
  }

  imports.add("from typing import Any");
  return "Any";
}

function formatPythonFieldName(key) {
  let name = key
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .replace(/[^a-zA-Z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .toLowerCase();

  if (!name) {
    name = "field";
  }

  if (/^[0-9]/.test(name)) {
    name = `field_${name}`;
  }

  return name;
}

function isPlainObject(value) {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value)
  );
}

function inferTypeScriptObjectArray(items, suggestedName, definitions) {
  const interfaceName = toPascalCase(singularize(suggestedName));
  const keys = [...new Set(items.flatMap((item) => Object.keys(item)))];

  const fields = keys.map((key) => {
    const presentValues = items
      .filter((item) =>
        Object.prototype.hasOwnProperty.call(item, key)
      )
      .map((item) => item[key]);

    const optional = presentValues.length < items.length;

    const types = [
      ...new Set(
        presentValues.map((value) =>
          inferTypeScriptType(value, key, definitions)
        )
      ),
    ];

    const fieldType =
      types.length === 1
        ? types[0]
        : types.join(" | ");

    return (
      `  ${formatPropertyName(key)}` +
      `${optional ? "?" : ""}: ${fieldType};`
    );
  });

  const definition =
    `interface ${interfaceName} {\n` +
    `${fields.join("\n")}\n` +
    `}`;

  definitions.push(definition);

  return interfaceName;
}

function inferPythonObjectArray(
  items,
  suggestedName,
  definitions,
  imports
) {
  const className = toPascalCase(singularize(suggestedName));
  const keys = [...new Set(items.flatMap((item) => Object.keys(item)))];

  const requiredFields = [];
  const optionalFields = [];

  keys.forEach((key) => {
    const presentValues = items
      .filter((item) =>
        Object.prototype.hasOwnProperty.call(item, key)
      )
      .map((item) => item[key]);

    const optional = presentValues.length < items.length;

    const types = [
      ...new Set(
        presentValues.map((value) =>
          inferPythonType(
            value,
            key,
            definitions,
            imports
          )
        )
      ),
    ];

    let fieldType;

    if (types.length === 1) {
      fieldType = types[0];
    } else {
      imports.add("from typing import Union");
      fieldType = `Union[${types.join(", ")}]`;
    }

    const fieldName = formatPythonFieldName(key);

    if (optional) {
      imports.add("from typing import Optional");
      optionalFields.push(
        `    ${fieldName}: Optional[${fieldType}] = None`
      );
    } else {
      requiredFields.push(
        `    ${fieldName}: ${fieldType}`
      );
    }
  });

  const fields = [...requiredFields, ...optionalFields];

  const definition =
    `@dataclass\n` +
    `class ${className}:\n` +
    `${fields.length ? fields.join("\n") : "    pass"}`;

  definitions.push(definition);

  return className;
}

function generateTypeScript(value) {
  const definitions = [];

  const rootType = inferTypeScriptType(
    value,
    "Root",
    definitions
  );

  if (definitions.length === 0) {
    return `type Root = ${rootType};`;
  }

  return definitions.reverse().join("\n\n");
}

function inferTypeScriptType(value, suggestedName, definitions) {
  if (value === null) {
    return "unknown | null";
  }

  if (Array.isArray(value)) {
    if (value.length === 0) {
      return "unknown[]";
    }

    if (value.every(isPlainObject)) {
      return `${inferTypeScriptObjectArray(
        value,
        suggestedName,
        definitions
      )}[]`;
    }

    const itemTypes = [
      ...new Set(
        value.map((item) =>
          inferTypeScriptType(
            item,
            singularize(suggestedName),
            definitions
          )
        )
      ),
    ];

    const itemType =
      itemTypes.length === 1
        ? itemTypes[0]
        : `(${itemTypes.join(" | ")})`;

    return `${itemType}[]`;
  }

  if (typeof value === "object") {
    const interfaceName = toPascalCase(suggestedName);

    const fields = Object.entries(value).map(
      ([key, fieldValue]) => {
        const fieldType = inferTypeScriptType(
          fieldValue,
          key,
          definitions
        );

        return `  ${formatPropertyName(key)}: ${fieldType};`;
      }
    );

    const definition =
      `interface ${interfaceName} {\n` +
      `${fields.join("\n")}\n` +
      `}`;

    if (!definitions.includes(definition)) {
      definitions.push(definition);
    }

    return interfaceName;
  }

  if (typeof value === "string") {
    return "string";
  }

  if (typeof value === "number") {
    return "number";
  }

  if (typeof value === "boolean") {
    return "boolean";
  }

  return "unknown";
}

function toPascalCase(value) {
  const result = value
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[^a-zA-Z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map(
      (part) =>
        part.charAt(0).toUpperCase() +
        part.slice(1)
    )
    .join("");

  return result || "GeneratedType";
}

function singularize(value) {
  if (value.endsWith("ies")) {
    return `${value.slice(0, -3)}y`;
  }

  if (value.endsWith("s") && !value.endsWith("ss")) {
    return value.slice(0, -1);
  }

  return `${value}Item`;
}

function formatPropertyName(key) {
  if (/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(key)) {
    return key;
  }

  return JSON.stringify(key);
}

function showError(message) {
  errorMessage.textContent = message;
  errorMessage.classList.remove("hidden");
}

function clearError() {
  errorMessage.textContent = "";
  errorMessage.classList.add("hidden");
}
