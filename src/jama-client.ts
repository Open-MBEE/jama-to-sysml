import type {
  JamaClientOptions,
  JamaFieldDefinition,
  JamaItem,
  JamaModel,
  JamaRelationship,
  JamaRelationshipRule,
  JsonRecord,
} from "./types.ts";

interface JamaPage {
  data?: unknown;
  meta?: { pageInfo?: { totalResults?: number } };
}

function asRecord(value: unknown): JsonRecord {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as JsonRecord
    : {};
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" || typeof value === "number"
    ? String(value)
    : fallback;
}

function valueId(value: unknown): string {
  if (typeof value === "string" || typeof value === "number") {
    return String(value);
  }
  const record = asRecord(value);
  return asString(record.id || record.itemId);
}

interface JamaItemTypeInfo {
  display: string;
  typeKey: string;
  category: string;
  fields: JamaFieldDefinition[];
}

function itemFromApi(
  value: unknown,
  baseUrl: string,
  itemTypes: Map<string, JamaItemTypeInfo>,
): JamaItem | null {
  const record = asRecord(value);
  const fields = asRecord(record.fields);
  const id = asString(record.id || fields.id);
  if (!id) return null;

  const itemTypeValue = record.itemType || fields.itemType || fields.type;
  const itemTypeId = valueId(itemTypeValue);
  const itemTypeInfo = itemTypes.get(itemTypeId);
  const itemType = itemTypeInfo?.display ||
    asString(
      asRecord(itemTypeValue).name ||
        asRecord(itemTypeValue).typeKey ||
        itemTypeValue ||
        "JamaItem",
    );
  const location = asRecord(record.location);
  const parent = asRecord(location.parent);
  const key = asString(record.documentKey || fields.documentKey || id);
  const name = asString(
    record.name || fields.name || fields.summary || fields.title || key,
  );

  return {
    id,
    key,
    itemType,
    itemTypeId,
    itemTypeKey: itemTypeInfo?.typeKey,
    itemTypeCategory: itemTypeInfo?.category,
    fieldDefinitions: itemTypeInfo?.fields,
    createdDate: asString(record.createdDate) || undefined,
    modifiedDate: asString(record.modifiedDate) || undefined,
    parentId: valueId(parent.item) || undefined,
    name,
    description: asString(record.description || fields.description) ||
      undefined,
    fields,
    sourceUrl: `${baseUrl}/rest/v1/abstractitems/${encodeURIComponent(id)}`,
  };
}

function relationshipFromApi(
  value: unknown,
  relationshipTypes: Map<string, string>,
  itemTypeIds: Map<string, string>,
): JamaRelationship | null {
  const record = asRecord(value);
  const fromItemId = valueId(
    record.fromItemId || record.fromId || record.fromItem,
  );
  const toItemId = valueId(
    record.toItemId || record.toId || record.toItem,
  );
  if (!fromItemId || !toItemId) return null;

  const relationshipType = record.relationshipType || record.type;
  const relationshipTypeId = valueId(relationshipType);
  const fromItemTypeId = itemTypeIds.get(fromItemId);
  const toItemTypeId = itemTypeIds.get(toItemId);
  return {
    id: asString(record.id, `${fromItemId}-${toItemId}`),
    fromItemId,
    toItemId,
    type: relationshipTypes.get(relationshipTypeId) ||
      asString(
        asRecord(relationshipType).name ||
          asRecord(relationshipType).typeKey ||
          relationshipType ||
          record.name ||
          "relates to",
      ),
    relationshipTypeId,
    fromItemTypeId,
    toItemTypeId,
  };
}

export class JamaClient {
  private readonly baseUrl: string;
  private readonly projectId: string;
  private readonly pageSize: number;
  private readonly security: "oauth" | "web";
  private token?: string;
  private readonly cookies = new Map<string, string>();

  constructor(private readonly options: JamaClientOptions) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, "");
    this.projectId = options.projectId;
    this.pageSize = options.pageSize ?? 50;
    this.security = options.security ?? "oauth";
    this.token = options.token;
  }

  private async authenticate(): Promise<void> {
    if (this.token) return;
    if (!this.options.username || !this.options.password) {
      throw new Error(
        "Set JAMA_TOKEN or JAMA_USERNAME and JAMA_PASSWORD for API access.",
      );
    }

    if (this.security === "web") {
      await this.webAuthenticate();
      return;
    }

    const credentials = btoa(
      `${this.options.username}:${this.options.password}`,
    );
    const response = await fetch(`${this.baseUrl}/rest/oauth/token`, {
      method: "POST",
      headers: {
        authorization: `Basic ${credentials}`,
        "content-type": "application/x-www-form-urlencoded",
        accept: "application/json",
      },
      body: "grant_type=client_credentials",
    });
    if (!response.ok) {
      throw new Error(
        `Jama authentication failed (${response.status}): ${await response
          .text()}`,
      );
    }
    const body = asRecord(await response.json());
    this.token = asString(body.access_token);
    if (!this.token) throw new Error("Jama authentication returned no token.");
  }

  private async webAuthenticate(): Promise<void> {
    const cookieResponse = await fetch(`${this.baseUrl}/api-docs`, {
      redirect: "manual",
    });
    this.saveCookies(cookieResponse);

    const response = await fetch(`${this.baseUrl}/j_acegi_security_check`, {
      method: "POST",
      redirect: "manual",
      headers: {
        accept: "text/html",
        "content-type": "application/x-www-form-urlencoded",
        cookie: this.cookieHeader(),
      },
      body: new URLSearchParams({
        j_username: this.options.username!,
        j_password: this.options.password!,
      }),
    });
    this.saveCookies(response);
    if (response.status >= 400) {
      throw new Error(`Jama web authentication failed (${response.status}).`);
    }
  }

  private saveCookies(response: Response): void {
    for (const value of response.headers.getSetCookie?.() ?? []) {
      const match = /^([^=]+)=([^;]*)/.exec(value);
      if (match) this.cookies.set(match[1], match[2]);
    }
  }

  private cookieHeader(): string {
    return [...this.cookies.entries()].map(([key, value]) => `${key}=${value}`)
      .join("; ");
  }

  private async get(
    path: string,
    params: Record<string, string>,
  ): Promise<JamaPage> {
    await this.authenticate();
    const url = new URL(`${this.baseUrl}${path}`);
    for (const [key, value] of Object.entries(params)) {
      url.searchParams.set(key, value);
    }

    const headers: Record<string, string> = {
      accept: "application/json",
    };
    if (this.security === "oauth") {
      headers.authorization = `Bearer ${this.token}`;
    }
    if (this.cookies.size) headers.cookie = this.cookieHeader();
    const response = await fetch(url, { headers });
    this.saveCookies(response);
    if (!response.ok) {
      throw new Error(
        `Jama request failed (${response.status}) ${url}: ${await response
          .text()}`,
      );
    }
    return await response.json() as JamaPage;
  }

  private async pages(
    path: string,
    extra: Record<string, string>,
  ): Promise<unknown[]> {
    const values: unknown[] = [];
    if (path === "/rest/v1/relationships") {
      let lastId = "0";
      const limit = 1000;
      while (true) {
        const page = await this.get(path, {
          ...extra,
          lastId,
          maxResults: String(limit),
        });
        const data = Array.isArray(page)
          ? page
          : Array.isArray(page.data)
          ? page.data
          : page.data
          ? [page.data]
          : [];
        values.push(...data);
        const total = page.meta?.pageInfo?.totalResults;
        if (typeof total === "number" && values.length >= total) break;
        if (typeof total !== "number" && data.length < limit) break;
        const last = asRecord(data.at(-1));
        const nextId = asString(last.id);
        if (!nextId || nextId === lastId) break;
        lastId = nextId;
      }
      return values;
    }

    let startAt = 0;

    while (true) {
      const page = await this.get(path, {
        ...extra,
        startAt: String(startAt),
        maxResults: String(this.pageSize),
      });
      const data = Array.isArray(page)
        ? page
        : Array.isArray(page.data)
        ? page.data
        : page.data
        ? [page.data]
        : [];
      values.push(...data);
      const total = page.meta?.pageInfo?.totalResults;
      if (data.length === 0) break;
      if (typeof total === "number") {
        if (values.length >= total) break;
      } else if (data.length < this.pageSize) {
        break;
      }
      startAt += data.length;
    }
    return values;
  }

  async loadModel(): Promise<JamaModel> {
    const rawItemTypes = await this.pages("/rest/v1/itemtypes", {});
    const itemTypes = new Map<string, JamaItemTypeInfo>();
    for (const value of rawItemTypes) {
      const record = asRecord(value);
      const id = valueId(value);
      const display = asString(
        record.display || record.name || record.typeKey || record.category,
      );
      const typeKey = asString(record.typeKey);
      const category = asString(record.category);
      const fields = Array.isArray(record.fields)
        ? record.fields.map((field) => {
          const value = asRecord(field);
          return {
            id: valueId(value.id) || undefined,
            name: asString(value.name),
            label: asString(value.label) || undefined,
            fieldType: asString(value.fieldType) || undefined,
          };
        }).filter((field) => field.name)
        : [];
      if (id && display) {
        itemTypes.set(id, { display, typeKey, category, fields });
      }
    }

    const rawRelationshipTypes = await this.pages(
      "/rest/v1/relationshiptypes",
      {},
    );
    const relationshipTypes = new Map<string, string>();
    for (const value of rawRelationshipTypes) {
      const record = asRecord(value);
      const id = valueId(value);
      const name = asString(record.name || record.typeKey);
      if (id && name) relationshipTypes.set(id, name);
    }

    const projectResponse = await this.get(
      `/rest/v1/projects/${encodeURIComponent(this.projectId)}`,
      {},
    );
    const project = asRecord(projectResponse.data);
    const projectFields = asRecord(project.fields);
    const projectKey = asString(
      project.projectKey || projectFields.projectKey,
    );
    const rawRuleSets = await this.pages("/rest/v1/relationshiprulesets", {});
    const relationshipRules: JamaRelationshipRule[] = [];
    for (const value of rawRuleSets) {
      const ruleset = asRecord(value);
      const mappedProjects = Array.isArray(ruleset.mappedProjects)
        ? ruleset.mappedProjects
        : [];
      const appliesToProject = mappedProjects.some((mapped) =>
        asString(asRecord(mapped).projectKey) === projectKey
      );
      if (!appliesToProject) continue;
      const rules = ruleset.rules;
      if (!Array.isArray(rules)) continue;
      for (const rule of rules) {
        const record = asRecord(rule);
        const relationshipTypeId = valueId(record.relationshipTypeId);
        const fromItemTypeId = valueId(record.fromItemTypeId);
        const toItemTypeId = valueId(record.toItemTypeId);
        if (relationshipTypeId && fromItemTypeId && toItemTypeId) {
          relationshipRules.push({
            relationshipTypeId,
            fromItemTypeId,
            toItemTypeId,
          });
        }
      }
    }

    const rawItems = await this.pages("/rest/v1/abstractitems", {
      project: this.projectId,
      include: "location",
    });
    const rawRelationships = await this.pages("/rest/v1/relationships", {
      project: this.projectId,
    });
    const itemTypeIds = new Map(
      rawItems.map((value) => {
        const record = asRecord(value);
        return [valueId(record.id), valueId(record.itemType)] as [
          string,
          string,
        ];
      }),
    );

    return {
      projectId: this.projectId,
      projectKey: projectKey || undefined,
      projectName: asString(project.name || projectFields.name) || undefined,
      items: rawItems
        .map((value) => itemFromApi(value, this.baseUrl, itemTypes))
        .filter((value): value is JamaItem => value !== null),
      relationships: rawRelationships
        .map((value) =>
          relationshipFromApi(value, relationshipTypes, itemTypeIds)
        )
        .filter((value): value is JamaRelationship => value !== null),
      relationshipRules,
    };
  }
}
