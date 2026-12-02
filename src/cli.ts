#!/usr/bin/env node
import { config as loadEnv } from "dotenv";
import { JamaClient } from "./jama-client.js";
import { execFile } from "node:child_process";
import {
  mkdtemp,
  mkdir,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import { realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { dirname } from "node:path";
import { createModel, identifier, type MappingConfig } from "./model.js";
import { loadOpenApi } from "./openapi.js";
import { renderSysml } from "./render.js";
import type { JamaModel } from "./types.js";

loadEnv({ path: process.env.JAMA_ENV_FILE ?? ".env" });

const execFileAsync = promisify(execFile);
const args = process.argv.slice(2);

function option(name: string, fallback?: string): string | undefined {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : fallback;
}

function usage(): never {
  console.error(`Usage:
  jama-to-sysml --fixture fixture.json --output model.sysml
  jama-to-sysml --url https://jama.example.com --project PROJECT_ID \
    --openapi jama-openapi.json --output model.sysml

  Add --format to run the generated model through OpenSysML's formatter.

Live mode uses JAMA_TOKEN, or JAMA_USERNAME and JAMA_PASSWORD.`);
  process.exit(2);
}

async function formatSysml(source: string): Promise<string> {
  const temporaryDirectory = await mkdtemp(`${tmpdir()}/jama-to-sysml-`);
  const temporaryFile = `${temporaryDirectory}/model.sysml`;
  try {
    await writeFile(temporaryFile, source, "utf8");
    const binary = process.env.OPENSYSML_BINARY ?? "sysml";
    const result = await execFileAsync(binary, [
      temporaryFile,
      "-convert",
      "sysml",
    ]);
    return result.stdout;
  } finally {
    await rm(temporaryDirectory, { recursive: true, force: true });
  }
}

async function loadModel(): Promise<JamaModel> {
  const fixture = option("--fixture");
  if (fixture) return JSON.parse(await readFile(fixture, "utf8")) as JamaModel;

  const openApiPath = option("--openapi");
  if (openApiPath) {
    await loadOpenApi(openApiPath);
  }
  const baseUrl = option("--url", process.env.JAMA_URL);
  const projectId = option("--project", process.env.JAMA_PROJECT_ID);
  if (!baseUrl || !projectId) usage();
  return await new JamaClient({
    baseUrl,
    projectId,
    token: process.env.JAMA_TOKEN,
    username: process.env.JAMA_USERNAME,
    password: process.env.JAMA_PASSWORD,
    security: (process.env.JAMA_SECURITY as "oauth" | "web" | undefined) ??
      "oauth",
  }).loadModel();
}

const invokedPath = process.argv[1] ? realpathSync(process.argv[1]) : "";
const modulePath = realpathSync(fileURLToPath(import.meta.url));

if (invokedPath && modulePath === invokedPath) {
  if (args.includes("--help") || args.includes("-h")) usage();
  const output = option("--output", "-");
  const mappingPath = option("--mapping");
  const mapping = mappingPath
    ? JSON.parse(await readFile(mappingPath, "utf8")) as MappingConfig
    : {};
  const model = createModel(await loadModel(), mapping);
  const packageName = option(
    "--package",
    identifier(model.projectKey || "Model"),
  )!;
  let text = renderSysml(model, packageName, {
    includeEmptyPackages: args.includes("--include-empty-packages"),
  });
  if (args.includes("--format")) text = await formatSysml(text);

  if (output === "-" || !output) {
    process.stdout.write(text);
  } else {
    await mkdir(dirname(output), { recursive: true });
    await writeFile(output, text, "utf8");
    console.error(`Wrote ${model.elements.length} elements to ${output}.`);
  }
  for (const warning of model.warnings) console.error(`warning: ${warning}`);
}
