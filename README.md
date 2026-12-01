# Jama to SysML

Extracts a scoped Jama project and generates a SysML v2 model. This is the first
milestone of a Jama-specific source adapter:

- bearer-token or OAuth client-credential authentication
- project-scoped item and relationship extraction
- pagination for Jama's `startAt`/`maxResults` endpoints
- semantic defaults for requirements, test cases, components, and generic items
- stable SysML identifiers derived from Jama document keys
- verification, satisfaction, derivation, and generic trace relationships
- source IDs, keys, and descriptions preserved as SysML attributes
- fixture mode for offline development and tests
- JSON mapping overrides for project-specific item and relationship semantics
- Jama set locations rendered as nested SysML packages
- stable package identifiers with readable set names in documentation
- SysML definitions generated from resolved Jama item types
- optional validation of a Jama OpenAPI/Swagger document before live extraction
- generic Jama custom-field preservation for RDF and notebooks

The generated model is intentionally conservative. Known Jama item types become
specialized SysML definitions extending the appropriate Jama base definition;
unknown item types get their own sanitized fallback definition. Relationships
that cannot be mapped confidently are emitted as trace relationships with a
comment naming the Jama relationship.

## Run

The project uses Node.js and TypeScript:

```bash
npm install
npm run check
npm test
```

Generate from the included fixture:

```bash
npx tsx src/cli.ts \
  --fixture tests/fixtures/jama-model.json \
  --output /tmp/jama-model.sysml
```

Validate the result with the sibling OpenSysML checkout:

```bash
../OpenSysML/bin/sysml /tmp/jama-model.sysml -validate
```

Extract a live project:

```bash
export JAMA_URL=https://jama.example.com
export JAMA_PROJECT_ID=123
export JAMA_TOKEN=...

npx tsx src/cli.ts \
  --mapping examples/jama-mapping.json \
  --openapi jama-openapi.json \
  --output jama-model.sysml
```

Alternatively, use the same username/password variables as the existing
`openapi-graph-extractor` Jama integration:

```bash
export JAMA_USERNAME=your-client-id
export JAMA_PASSWORD=your-client-secret
export JAMA_SECURITY=oauth
```

`JAMA_SECURITY=oauth` uses Jama's `/rest/oauth/token` endpoint. Set
`JAMA_SECURITY=web` to use Jama's web login flow instead. The default is
`oauth`.

## Use from a project repository

Install the compiled CLI from a tagged Git revision or commit:

```bash
npm install \
  git+https://github.com/Open-MBEE/jama-to-sysml.git#main
```

The package exposes the `jama-to-sysml` executable:

```bash
jama-to-sysml \
  --mapping config/jama-mapping.json \
  --output output/jama-model.sysml
```

For a project repository, keep the project mapping and environment file in
that repository, not in this tool:

```text
project-repository/
├── config/jama-mapping.json
├── .env
└── output/
    └── jama-model.sysml
```

For local development against a checkout of this repository, install it by
path instead:

```bash
npm install ../jama-to-sysml
```

The package's `prepare` script compiles the TypeScript CLI into `dist/` before
the consuming project runs it. Pin a release tag or commit for reproducible
project builds rather than depending on a moving branch.

## Scope and next steps

The OpenAPI document is used as a contract check: it must identify the
`abstractitems` and `relationships` resources before a live extraction starts.
The Jama adapter still uses Jama's stable REST resource conventions because the
domain semantics (item types and relationship meanings) are not recoverable from
OpenAPI alone. A later extension can use the document for endpoint discovery and
response validation while retaining this domain mapper.

The current default semantic mapping is:

| Jama item or relationship | SysML                           |
| ------------------------- | ------------------------------- |
| Requirement               | `requirement`                   |
| Test Case                 | `part` typed by `JamaTestCase`  |
| Component/System          | `part` typed by `JamaComponent` |
| verifies                  | `verify`                        |
| satisfies                 | `satisfy`                       |
| derives                   | `derive`                        |
| anything else             | conservative `trace`            |

Jama items use their API `location.parent.item` to determine package
containment. A set becomes a SysML package, and items whose immediate parent is
that set are emitted inside it. Items at the project root remain directly inside
the project key (for example, `PROMISE`). Package names use the Jama document
key, consistently with other declarations; the human-readable set name is
preserved in `PackageInfo` metadata. Empty sets are omitted by default; pass
`--include-empty-packages` when an exact organizational export is required.

## Mapping overrides

Use `--mapping` to override the default rules without changing TypeScript. The
mapping is JSON so the tool has no runtime dependency beyond Node.js:

```bash
npx tsx src/cli.ts \
  --mapping examples/jama-mapping.json \
  --output jama-model.sysml
```

Add `--format` to run the generated notation through the installed OpenSysML
formatter. The formatter is invoked as a child process:

```bash
npx tsx \
  src/cli.ts \
  --mapping examples/jama-mapping.json \
  --output jama-model.sysml \
  --format
```

Set `OPENSYSML_BINARY` when `sysml` is not on `PATH`.

Keys are matched against resolved Jama item-type and relationship names,
case-insensitively. Supported item kinds are `requirement`, `test`, `part`, and
`item`, and `package`. Supported relationship kinds include `verify`, `satisfy`,
`derive`, `decomposition`, `allocate`, `applies`, and `trace`. `allocate`
produces a SysML allocation usage. Requirement-to-requirement `decomposition`
produces a dependency from child to parent, while `applies` produces a
requirement `subject` feature bound to its system/component. Unrecognized
relationships remain comments.

Credentials are read from the environment and are never written into the
generated model.

## RDF and Jupyter dashboard

The generated model and RDF files can be written to any output directory.
The commands below use `/tmp` so generated project data is not committed.

Regenerate both source artifacts after an extraction:

```bash
npx tsx src/cli.ts \
  --mapping examples/jama-mapping.json \
  --output /tmp/jama-model.sysml

sysml /tmp/jama-model.sysml \
  -convert ttl \
  -o /tmp/jama-model.ttl
```

For a dashboard, point a Jupyter notebook at `/tmp/jama-model.ttl` and query
the requirement and relationship usages with SPARQL. Typical dependencies are
`rdflib`, `pandas`, and `plotly`.
