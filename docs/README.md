# Jama to SysML Documentation

`jama-to-sysml` extracts a scoped Jama project through the Jama REST API and
generates a SysML v2 model that OpenSysML can validate and convert to RDF.

## Contents

- [Architecture and pipeline](architecture.md)
- [Jama-to-SysML mapping](mapping.md)
- [Identity and metadata](identity.md)
- [Relationships](relationships.md)
- [RDF and Jupyter](rdf-jupyter.md)

## Quick pipeline

```text
Jama REST API
    ↓
Jama item/type/relationship catalogs
    ↓
Jama intermediate model
    ↓
SysML v2 generation
    ↓
OpenSysML validation and formatting
    ↓
Turtle RDF
    ↓
SPARQL/Jupyter/external visualization
```

## Generate a model

From the repository root:

```bash
deno run \
  --allow-env \
  --allow-net \
  --allow-read \
  --allow-write \
  src/cli.ts \
  --mapping examples/jama-mapping.json \
  --output /tmp/jama-model.sysml
```

Validate it:

```bash
sysml /tmp/jama-model.sysml -validate
```

Convert it to RDF:

```bash
sysml /tmp/jama-model.sysml \
  -convert ttl \
  -o /tmp/jama-model.ttl
```
