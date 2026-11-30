import { JamaClient } from "./jama-client.ts";
import { createModel, identifier, type MappingConfig } from "./model.ts";
import { loadOpenApi } from "./openapi.ts";
import { renderSysml } from "./render.ts";
import type { JamaModel } from "./types.ts";

function option(name: string, fallback?: string): string | undefined {
  const index = Deno.args.indexOf(name);
  return index >= 0 ? Deno.args[index + 1] : fallback;
}

function usage(): never {
  console.error(`Usage:
  jama-to-sysml --fixture fixture.json --output model.sysml
  jama-to-sysml --url https://jama.example.com --project PROJECT_ID \
    --openapi jama-openapi.json --output model.sysml

  Add --format to run the generated model through OpenSysML's formatter.

Live mode uses JAMA_TOKEN, or JAMA_USERNAME and JAMA_PASSWORD.`);
  Deno.exit(2);
}

async function formatSysml(source: string): Promise<string> {
  const temporaryFile = await Deno.makeTempFile({ suffix: ".sysml" });
  try {
    await Deno.writeTextFile(temporaryFile, source);
    const binary = Deno.env.get("OPENSYSML_BINARY") ?? "sysml";
    const result = await new Deno.Command(binary, {
      args: [temporaryFile, "-convert", "sysml"],
      stdout: "piped",
      stderr: "piped",
    }).output();
    const stderr = new TextDecoder().decode(result.stderr);
    if (stderr) console.error(stderr.trimEnd());
    if (!result.success) {
      throw new Error(
        `OpenSysML formatting failed (exit ${result.code}).`,
      );
    }
    return new TextDecoder().decode(result.stdout);
  } finally {
    await Deno.remove(temporaryFile);
  }
}

async function loadModel(): Promise<JamaModel> {
  const fixture = option("--fixture");
  if (fixture) return JSON.parse(await Deno.readTextFile(fixture)) as JamaModel;

  const openApiPath = option("--openapi");
  if (openApiPath) {
    await loadOpenApi(openApiPath);
  }
  const baseUrl = option("--url", Deno.env.get("JAMA_URL"));
  const projectId = option("--project", Deno.env.get("JAMA_PROJECT_ID"));
  if (!baseUrl || !projectId) usage();
  return await new JamaClient({
    baseUrl,
    projectId,
    token: Deno.env.get("JAMA_TOKEN"),
    username: Deno.env.get("JAMA_USERNAME"),
    password: Deno.env.get("JAMA_PASSWORD"),
    security: (Deno.env.get("JAMA_SECURITY") as "oauth" | "web" | undefined) ??
      "oauth",
  }).loadModel();
}

if (import.meta.main) {
  if (Deno.args.includes("--help") || Deno.args.includes("-h")) usage();
  const output = option("--output", "-");
  const mappingPath = option("--mapping");
  const mapping = mappingPath
    ? JSON.parse(await Deno.readTextFile(mappingPath)) as MappingConfig
    : {};
  const model = createModel(await loadModel(), mapping);
  const packageName = option(
    "--package",
    identifier(model.projectKey || "Model"),
  )!;
  let text = renderSysml(model, packageName, {
    includeEmptyPackages: Deno.args.includes("--include-empty-packages"),
  });
  if (Deno.args.includes("--format")) text = await formatSysml(text);

  if (output === "-" || !output) {
    await Deno.stdout.write(new TextEncoder().encode(text));
  } else {
    await Deno.writeTextFile(output, text);
    console.error(`Wrote ${model.elements.length} elements to ${output}.`);
  }
  for (const warning of model.warnings) console.error(`warning: ${warning}`);
}
