import type { JamaFieldDefinition, JamaItem, JamaModel } from "./types.ts";

export type SysmlKind =
  | "requirement"
  | "test"
  | "part"
  | "item"
  | "package";
export type RelationshipKind =
  | "verify"
  | "satisfy"
  | "derive"
  | "decomposition"
  | "allocate"
  | "applies"
  | "dependency"
  | "trace";

export interface MappingConfig {
  itemTypes?: Record<
    string,
    SysmlKind | {
      kind: SysmlKind;
      definition?: string;
    }
  >;
  relationships?: Record<string, RelationshipKind>;
}

export interface ModelElement {
  id: string;
  symbol: string;
  key: string;
  name: string;
  kind: SysmlKind;
  definition: string;
  itemType: string;
  itemTypeId?: string;
  itemTypeKey?: string;
  itemTypeCategory?: string;
  fieldDefinitions?: JamaFieldDefinition[];
  createdDate?: string;
  modifiedDate?: string;
  parentId?: string;
  fields: Record<string, unknown>;
  description?: string;
  sourceUrl?: string;
}

export interface ModelRelationship {
  id: string;
  sourceId: string;
  targetId: string;
  kind: RelationshipKind;
  sourceType: string;
}

export interface SysmlModel {
  projectId: string;
  projectKey?: string;
  projectName?: string;
  elements: ModelElement[];
  relationships: ModelRelationship[];
  warnings: string[];
}

const reserved = new Set([
  "attribute",
  "part",
  "requirement",
  "package",
  "import",
  "default",
  "true",
  "false",
]);

export function identifier(value: string, fallback = "item"): string {
  let result = value.replace(/[^A-Za-z0-9_]/g, "_").replace(/^(\d)/, "_$1");
  if (!result) result = fallback;
  if (reserved.has(result)) result = `${result}_item`;
  return result;
}

function itemKind(item: JamaItem, mapping: MappingConfig): SysmlKind {
  const configured = mapping.itemTypes?.[item.itemType] ??
    Object.entries(mapping.itemTypes ?? {}).find(
      ([name]) => name.toLowerCase() === item.itemType.toLowerCase(),
    )?.[1];
  if (configured) {
    return typeof configured === "string" ? configured : configured.kind;
  }

  const value = item.itemType.toLowerCase();
  if (value === "set" || value.endsWith(" set")) return "package";
  if (value.includes("requirement")) return "requirement";
  if (value.includes("test") || value.startsWith("va -")) return "test";
  if (value.includes("component") || value.includes("system")) return "part";
  return "item";
}

function itemDefinition(
  item: JamaItem,
  kind: SysmlKind,
  mapping: MappingConfig,
): string {
  const configured = mapping.itemTypes?.[item.itemType] ??
    Object.entries(mapping.itemTypes ?? {}).find(
      ([name]) => name.toLowerCase() === item.itemType.toLowerCase(),
    )?.[1];
  if (configured && typeof configured !== "string" && configured.definition) {
    return identifier(configured.definition);
  }
  if (kind !== "package") {
    return identifier(item.itemTypeKey || item.itemType, "JamaItem");
  }
  return "JamaItem";
}

function symbolFor(item: JamaItem): string {
  return identifier(item.key || item.id, `item_${item.id}`);
}

export function createModel(
  model: JamaModel,
  mapping: MappingConfig = {},
): SysmlModel {
  const elements = model.items.map((item) => ({
    id: item.id,
    symbol: symbolFor(item),
    key: item.key,
    name: item.name,
    kind: itemKind(item, mapping),
    definition: itemDefinition(item, itemKind(item, mapping), mapping),
    itemType: item.itemType,
    itemTypeId: item.itemTypeId,
    itemTypeKey: item.itemTypeKey,
    itemTypeCategory: item.itemTypeCategory,
    fieldDefinitions: item.fieldDefinitions,
    createdDate: item.createdDate,
    modifiedDate: item.modifiedDate,
    parentId: item.parentId,
    fields: item.fields,
    description: item.description,
    sourceUrl: item.sourceUrl,
  }));
  const parentIds = new Set(
    elements.map((element) => element.parentId).filter(Boolean),
  );
  for (const element of elements) {
    if (parentIds.has(element.id)) element.kind = "package";
  }
  const ids = new Set(elements.map((element) => element.id));
  const warnings: string[] = [];
  const relationships = model.relationships.flatMap(
    (relationship): ModelRelationship[] => {
      if (
        !ids.has(relationship.fromItemId) || !ids.has(relationship.toItemId)
      ) {
        warnings.push(
          `Relationship ${relationship.id} references an item outside the extracted project.`,
        );
        return [];
      }
      const text = relationship.type.toLowerCase();
      const configured = mapping.relationships?.[relationship.type] ??
        Object.entries(mapping.relationships ?? {}).find(
          ([name]) => name.toLowerCase() === text,
        )?.[1];
      const kind: ModelRelationship["kind"] = configured ??
        (text.startsWith("verif")
          ? "verify"
          : text.startsWith("satisf")
          ? "satisfy"
          : text.startsWith("deriv")
          ? "derive"
          : "trace");
      return [{
        id: relationship.id,
        sourceId: relationship.fromItemId,
        targetId: relationship.toItemId,
        kind,
        sourceType: relationship.type,
      }];
    },
  );
  if (model.relationshipRules?.length) {
    const allowed = new Set(
      model.relationshipRules.map((rule) =>
        `${rule.relationshipTypeId}:${rule.fromItemTypeId}:${rule.toItemTypeId}`
      ),
    );
    for (const relationship of model.relationships) {
      if (
        relationship.relationshipTypeId &&
        relationship.fromItemTypeId &&
        relationship.toItemTypeId &&
        !allowed.has(
          `${relationship.relationshipTypeId}:${relationship.fromItemTypeId}:${relationship.toItemTypeId}`,
        )
      ) {
        warnings.push(
          `Relationship ${relationship.id} does not match a Jama relationship rule in the extracted catalog.`,
        );
      }
    }
  }
  return {
    projectId: model.projectId,
    projectKey: model.projectKey,
    projectName: model.projectName,
    elements,
    relationships,
    warnings,
  };
}
