export type JsonRecord = Record<string, unknown>;

export interface JamaFieldDefinition {
  id?: string;
  name: string;
  label?: string;
  fieldType?: string;
}

export interface JamaItem {
  id: string;
  key: string;
  itemTypeId?: string;
  itemTypeKey?: string;
  itemTypeCategory?: string;
  fieldDefinitions?: JamaFieldDefinition[];
  createdDate?: string;
  modifiedDate?: string;
  parentId?: string;
  itemType: string;
  name: string;
  description?: string;
  fields: JsonRecord;
  sourceUrl?: string;
}

export interface JamaRelationship {
  id: string;
  fromItemId: string;
  toItemId: string;
  type: string;
  relationshipTypeId?: string;
  fromItemTypeId?: string;
  toItemTypeId?: string;
}

export interface JamaRelationshipRule {
  relationshipTypeId: string;
  fromItemTypeId: string;
  toItemTypeId: string;
}

export interface JamaModel {
  projectId: string;
  projectKey?: string;
  projectName?: string;
  items: JamaItem[];
  relationships: JamaRelationship[];
  relationshipRules?: JamaRelationshipRule[];
}

export interface JamaClientOptions {
  baseUrl: string;
  projectId: string;
  token?: string;
  username?: string;
  password?: string;
  security?: "oauth" | "web";
  pageSize?: number;
}
