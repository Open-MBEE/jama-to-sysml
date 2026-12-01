import type { JsonRecord } from "./types.js";
import { readFile } from "node:fs/promises";

export interface JamaOpenApi {
  version: string;
  title?: string;
  paths: Set<string>;
}

export async function loadOpenApi(path: string): Promise<JamaOpenApi> {
  const document = JSON.parse(await readFile(path, "utf8")) as JsonRecord;
  const version = typeof document.openapi === "string"
    ? document.openapi
    : typeof document.swagger === "string"
    ? document.swagger
    : "";
  if (!version) {
    throw new Error(`${path} is not an OpenAPI or Swagger document.`);
  }

  const paths = new Set(
    Object.keys(
      document.paths && typeof document.paths === "object"
        ? document.paths as JsonRecord
        : {},
    ),
  );
  for (const required of ["/abstractitems", "/relationships"]) {
    if (
      ![...paths].some((pathName) =>
        pathName === required || pathName.startsWith(`${required}/`)
      )
    ) {
      throw new Error(
        `${path} does not describe the Jama ${required} resource.`,
      );
    }
  }
  return {
    version,
    title: typeof document.info === "object" && document.info !== null
      ? String((document.info as JsonRecord).title ?? "")
      : undefined,
    paths,
  };
}
