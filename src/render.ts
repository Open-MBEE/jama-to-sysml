import {
  identifier,
  type ModelElement,
  type SysmlKind,
  type SysmlModel,
} from "./model.ts";

type DeclKind = Exclude<SysmlKind, "package">;

const definitionName: Record<DeclKind, string> = {
  requirement: "Requirement",
  test: "TestCase",
  part: "Component",
  item: "Item",
};

function typeName(kind: SysmlKind): string {
  return kind === "package" ? "JamaItem" : definitionName[kind];
}

function quote(value: string): string {
  return `"${
    value.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\r?\n/g, "\\n")
  }"`;
}

function scalar(value: unknown): string {
  if (typeof value === "boolean") return String(value);
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (value !== null && typeof value === "object") {
    return quote(JSON.stringify(value));
  }
  return quote(String(value));
}

const standardFields = new Set(["id", "key", "name", "description"]);

function customFieldNames(element: ModelElement): string[] {
  const names = new Set<string>(
    (element.fieldDefinitions ?? []).map((field) => field.name),
  );
  Object.keys(element.fields).forEach((name) => names.add(name));
  return [...names].filter((name) => !standardFields.has(name)).sort();
}

function sysmlFieldType(fieldType?: string): string {
  switch (fieldType) {
    case "INTEGER":
      return "Integer";
    case "FLOAT":
      return "Real";
    case "BOOLEAN":
      return "Boolean";
    default:
      return "String";
  }
}

function customFieldType(name: string, elements: ModelElement[]): string {
  const definition = elements
    .flatMap((element) => element.fieldDefinitions ?? [])
    .find((field) => field.name === name);
  return sysmlFieldType(definition?.fieldType);
}

function customFieldDeclarations(elements: ModelElement[]): string {
  const names = new Set<string>();
  elements.forEach((element) =>
    customFieldNames(element).forEach((name) => names.add(name))
  );
  return [...names].sort().map((name) =>
    `        attribute ${identifier(name)} : ${
      customFieldType(name, elements)
    };`
  ).join("\n");
}

function typedFieldValue(value: unknown, type: string): string {
  if (type === "Integer" || type === "Real") {
    const number = Number(value);
    if (Number.isFinite(number)) return String(number);
  }
  if (type === "Boolean" && typeof value === "boolean") {
    return String(value);
  }
  return quote(
    typeof value === "object" ? JSON.stringify(value) : String(value),
  );
}

function documentation(value: string): string {
  return value.replace(/\*\//g, "* /").replace(/\r?\n/g, " ");
}

function relationshipName(kind: string, id: string): string {
  const label = kind === "verify"
    ? "Verification"
    : kind === "allocate"
    ? "Allocation"
    : kind === "decomposition"
    ? "Decomposition"
    : kind.replace(/[^A-Za-z0-9_]/g, "_");
  return `${label}_${id}`;
}

function field(element: ModelElement, names: string[]): unknown {
  for (const name of names) {
    if (element.fields[name] !== undefined && element.fields[name] !== null) {
      return element.fields[name];
    }
  }
  return undefined;
}

function declaration(
  element: ModelElement,
  subjects: ModelElement[] = [],
  subjectReferences: string[] = [],
): string {
  const prefix = element.kind === "requirement" ? "requirement" : "part";
  const lines = [
    `    ${prefix} ${element.symbol} : ${element.definition} {`,
  ];
  const values: Array<[string, unknown]> = [
    ["id", element.id],
    ["key", element.key],
    ["name", element.name],
  ];
  if (element.createdDate) values.push(["createdDate", element.createdDate]);
  if (element.modifiedDate) values.push(["modifiedDate", element.modifiedDate]);
  const description = element.description ?? field(element, ["description"]);
  if (description) values.push(["description", description]);
  for (const [name, value] of values) {
    lines.push(`        attribute :>> ${name} = ${scalar(value)};`);
  }
  for (const name of customFieldNames(element)) {
    const value = element.fields[name];
    if (value !== undefined && value !== null) {
      lines.push(
        `        attribute :>> ${identifier(name)} = ${
          typedFieldValue(value, customFieldType(name, [element]))
        };`,
      );
    }
  }
  if (subjects.length > 1) {
    const sameDefinition = subjects.every((subject) =>
      subject.definition === subjects[0].definition
    );
    const type = sameDefinition
      ? subjects[0].definition
      : definitionName[subjects[0].kind as DeclKind];
    lines.push(
      `        subject : ${type}[1..*];`,
    );
  } else {subjects.forEach((subject) => {
      const name = "appliesToSubject";
      lines.push(`        subject ${name} : ${subject.definition};`);
    });}
  lines.push("    }");
  return lines.join("\n");
}

export function renderSysml(
  model: SysmlModel,
  packageName = "JamaModel",
  options: { includeEmptyPackages?: boolean } = {},
): string {
  const byId = new Map(model.elements.map((element) => [element.id, element]));
  const subjects = new Map<string, ModelElement[]>();
  for (const relationship of model.relationships) {
    if (relationship.kind !== "applies") continue;
    const source = byId.get(relationship.sourceId);
    const target = byId.get(relationship.targetId);
    if (!source || !target) continue;
    const requirement = source.kind === "requirement" ? source : target;
    const subject = source.kind === "requirement" ? target : source;
    if (requirement.kind !== "requirement") continue;
    const existing = subjects.get(requirement.id) ?? [];
    if (!existing.some((element) => element.id === subject.id)) {
      existing.push(subject);
    }
    subjects.set(requirement.id, existing);
  }
  const definitions =
    `    metadata def ItemType {\n        attribute display : String;\n        attribute key : String;\n        attribute id : String;\n        attribute category : String;\n    }\n\n    metadata def PackageInfo {\n        attribute name : String;\n        attribute key : String;\n        attribute id : String;\n    }\n\n    metadata def RelationshipInfo {\n        attribute id : String;\n        attribute type : String;\n    }\n\n` +
    (Object.entries(definitionName) as Array<[DeclKind, string]>).map(
      ([kind, name]) => {
        const prefix = kind === "requirement" ? "requirement" : "part";
        const fields = customFieldDeclarations(
          model.elements.filter((element) =>
            element.kind !== "package" &&
            element.definition === name
          ),
        );
        return `    ${prefix} def ${name} {\n        attribute id : String;\n        attribute key : String;\n        attribute name : String;\n        attribute createdDate : String;\n        attribute modifiedDate : String;\n        attribute description : String;${
          fields ? `\n${fields}` : ""
        }\n    }`;
      },
    ).join("\n\n") +
    `\n\n    verification def VerificationCase {\n        subject test : TestCase;\n    }`;
  const specificDefinitions = new Map<string, {
    kind: SysmlKind;
    element: ModelElement;
  }>();
  for (const element of model.elements) {
    if (element.kind === "package") continue;
    if (element.definition === definitionName[element.kind as DeclKind]) {
      continue;
    }
    specificDefinitions.set(element.definition, {
      kind: element.kind,
      element,
    });
  }
  const specialized = [...specificDefinitions.entries()].map(([name, info]) => {
    const { kind, element } = info;
    const prefix = kind === "requirement" ? "requirement" : "part";
    const base = definitionName[kind as DeclKind];
    const fields = customFieldDeclarations(
      model.elements.filter((item) => item.definition === name),
    );
    return `    ${prefix} def ${name} :> ${base} {\n        @ItemType {\n            display = ${
      quote(element.itemType)
    };\n            key = ${
      quote(element.itemTypeKey ?? "")
    };\n            id = ${
      quote(element.itemTypeId ?? "")
    };\n            category = ${
      quote(element.itemTypeCategory ?? "")
    };\n        }${fields ? `\n${fields}` : ""}\n    }`;
  }).join("\n");
  const children = new Map<string | undefined, ModelElement[]>();
  for (const element of model.elements) {
    const parent = byId.get(element.parentId ?? "");
    const key = parent?.kind === "package" ? parent.id : undefined;
    const list = children.get(key) ?? [];
    list.push(element);
    children.set(key, list);
  }
  const packagePath = (element: ModelElement): string[] => {
    const path: string[] = [];
    let parent = byId.get(element.parentId ?? "");
    while (parent?.kind === "package") {
      path.unshift(parent.symbol);
      parent = byId.get(parent.parentId ?? "");
    }
    return path;
  };
  const reference = (target: ModelElement, context?: ModelElement): string => {
    const targetPath = packagePath(target);
    const contextPath = context ? packagePath(context) : [];
    if (
      targetPath.length === contextPath.length &&
      targetPath.every((part, index) => part === contextPath[index])
    ) return target.symbol;
    return [...targetPath, target.symbol].join("::");
  };
  const renderPackage = (element: ModelElement, depth = 1): string => {
    const nested = children.get(element.id) ?? [];
    const renderedChildren = nested.map((child) =>
      child.kind === "package" ? renderPackage(child, depth + 1) : declaration(
        child,
        subjects.get(child.id),
        (subjects.get(child.id) ?? []).length > 1
          ? (subjects.get(child.id) ?? []).map((subject) =>
            reference(subject, child)
          )
          : [],
      )
    ).filter(Boolean);
    if (!renderedChildren.length && !options.includeEmptyPackages) return "";
    const body = renderedChildren.join("\n\n");
    const padding = "    ".repeat(depth);
    const indented = body.split("\n").map((line) => padding + line).join("\n");
    const packageInfo =
      `${padding}    @PackageInfo {\n${padding}        name = ${
        quote(element.name)
      };\n${padding}        key = ${
        quote(element.key)
      };\n${padding}        id = ${quote(element.id)};\n${padding}    }`;
    return body
      ? `${padding}package ${element.symbol} {\n${packageInfo}\n${indented}\n${padding}}`
      : `${padding}package ${element.symbol} {\n${packageInfo}\n${padding}}`;
  };
  const root = children.get(undefined) ?? [];
  const declarations = root.filter((element) => element.kind !== "package")
    .map((element) =>
      declaration(
        element,
        subjects.get(element.id),
        (subjects.get(element.id) ?? []).length > 1
          ? (subjects.get(element.id) ?? []).map((subject) =>
            reference(subject, element)
          )
          : [],
      )
    )
    .concat(
      root.filter((element) => element.kind === "package").map((element) =>
        renderPackage(element)
      ),
    )
    .join("\n\n");
  const relationships = model.relationships.map((relationship) => {
    const source = byId.get(relationship.sourceId);
    const target = byId.get(relationship.targetId);
    if (!source || !target) return "";
    const info = `    @RelationshipInfo {\n        id = ${
      quote(relationship.id)
    };\n        type = ${quote(relationship.sourceType)};\n    }\n`;
    if (relationship.kind === "verify") {
      const requirement = source.kind === "requirement" ? source : target;
      const test = source.kind === "requirement" ? target : source;
      return `${info}    verification ${
        relationshipName("verify", relationship.id)
      } : VerificationCase {\n        objective {\n            verify ${
        reference(requirement)
      };\n        }\n    }`;
    }
    if (relationship.kind === "satisfy") {
      return `${info}    // Jama relationship: ${relationship.sourceType}\n    satisfy ${
        reference(target)
      } by ${reference(source)};`;
    }
    if (relationship.kind === "allocate") {
      return `${info}    allocation ${
        relationshipName("allocate", relationship.id)
      } allocate ${reference(source)} to ${reference(target)};`;
    }
    if (relationship.kind === "decomposition") {
      const parent = source.kind === "requirement" ? source : target;
      const child = source.kind === "requirement" ? target : source;
      return `${info}    dependency ${
        relationshipName("decomposition", relationship.id)
      } from ${reference(child)} to ${reference(parent)};`;
    }
    if (relationship.kind === "dependency") {
      return `${info}    dependency ${
        relationshipName(relationship.sourceType, relationship.id)
      } from ${reference(source)} to ${reference(target)};`;
    }
    if (relationship.kind === "applies") {
      return "";
    }
    return `    // Jama relationship retained as metadata: ${relationship.sourceType}\n    // ${source.symbol} -> ${target.symbol}`;
  }).filter(Boolean).join("\n");

  const jamaBody = definitions;
  const modelBody = `${specialized ? `${specialized}\n\n` : ""}${declarations}${
    relationships ? `\n\n${relationships}` : ""
  }`;
  const projectInfo = `    @PackageInfo {\n        name = ${
    quote(model.projectName ?? packageName)
  };\n        key = ${quote(model.projectKey ?? packageName)};\n        id = ${
    quote(model.projectId)
  };\n    }`;
  return `package Jama {\n    private import ScalarValues::*;\n\n${jamaBody}\n}\n\npackage ${packageName} {\n${projectInfo}\n\n    private import Jama::*;\n    private import ScalarValues::*;\n\n${modelBody}\n}\n`;
}
