# RDF and Jupyter

## Convert SysML to RDF

```bash
sysml /tmp/jama-model.sysml \
  -convert ttl \
  -o /tmp/jama-model.ttl
```

OpenSysML reports RDF conversion as experimental. The Turtle output contains
the package structure, typed usages, custom field values, relationship usages,
and metadata annotations.

## Notebook

A dashboard notebook can load the Turtle dataset with `rdflib`, query
requirement usages and relationship endpoints with SPARQL, convert the results
to pandas dataframes, and render visualizations with Plotly.

Install the notebook dependencies:

```bash
python3 -m pip install --user rdflib pandas plotly nbconvert ipykernel
```

Run it interactively:

```bash
jupyter notebook path/to/dashboard.ipynb
```

Render an HTML artifact with code hidden:

```bash
jupyter nbconvert \
  --to html \
  path/to/dashboard.ipynb \
  --output dashboard.html \
  --output-dir path/to/output \
  --HTMLExporter.exclude_input=True \
  --HTMLExporter.exclude_input_prompt=True
```

The notebook can export normalized requirement and relationship JSON for an
external visualization.

## Historical snapshots

The QuickSight-style time-series charts require multiple dated RDF snapshots.
A single `jama-model.ttl` represents one extraction and can only produce a
current-snapshot bar.

Use a directory such as:

```text
examples/snapshots/
  2026-05-13.ttl
  2026-06-20.ttl
  2026-07-26.ttl
  2026-08-30.ttl
  2026-09-27.ttl
  2026-10-25.ttl
  2026-11-15.ttl
```

The snapshot date is data provenance and should come from the filename or an
explicit `JAMA_SNAPSHOT_DATE` environment variable, not from an item's
`modifiedDate`. Item modification dates and dashboard snapshot dates are
different concepts.
