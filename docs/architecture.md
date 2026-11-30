# Architecture and Pipeline

## Responsibilities

The tool has four layers:

1. **Jama client** — authenticates, pages through Jama resources, and loads
   item types, projects, items, relationships, and applicable relationship
   rules.
2. **Intermediate model** — normalizes Jama items and relationships while
   retaining source identities, field definitions, locations, and metadata.
3. **SysML renderer** — emits reusable vocabulary, project packages, usages,
   metadata, and relationship usages.
4. **Validation/export** — OpenSysML validates and formats the generated
   notation and can convert it to Turtle RDF.

The implementation is in:

```text
src/jama-client.ts
src/model.ts
src/render.ts
src/cli.ts
```

## Jama requests

Live extraction uses:

```text
GET /rest/v1/projects/{projectId}
GET /rest/v1/itemtypes
GET /rest/v1/relationshiptypes
GET /rest/v1/relationshiprulesets
GET /rest/v1/abstractitems?project={projectId}
GET /rest/v1/relationships?project={projectId}
```

Pagination follows Jama's endpoint-specific behavior:

- `abstractitems`, `itemtypes`, `relationshiptypes`, and rulesets use
  `startAt`, `maxResults`, and `meta.pageInfo.totalResults`.
- `relationships` uses Jama's cursor-style `lastId` pagination.

The client explicitly requests item locations for package reconstruction:

```text
abstractitems?include=location
```

## Authentication

Bearer-token mode:

```bash
export JAMA_URL="https://jama.example.com"
export JAMA_PROJECT_ID="123"
export JAMA_TOKEN="..."
```

OAuth client-credentials mode:

```bash
export JAMA_URL="https://jama.example.com"
export JAMA_PROJECT_ID="123"
export JAMA_USERNAME="..."
export JAMA_PASSWORD="..."
export JAMA_SECURITY="oauth"
```

Web-login mode is also supported:

```bash
export JAMA_SECURITY="web"
```

`JAMA_SECURITY` defaults to `oauth` when username/password credentials are
used.

## Determinism

The generated model uses Jama document keys and relationship IDs as its stable
source identities. The renderer does not invent project data. Human-readable
labels and raw source IDs are retained as attributes or metadata.

The output is generated into a temporary or requested path and can be passed
through OpenSysML's formatter with:

```bash
deno run \
  --allow-env \
  --allow-net \
  --allow-read \
  --allow-write \
  --allow-run \
  src/cli.ts \
  --mapping examples/jama-mapping.json \
  --output /tmp/jama-model.sysml \
  --format
```
