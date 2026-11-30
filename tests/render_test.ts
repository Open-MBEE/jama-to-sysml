import { assertStringIncludes } from "jsr:@std/assert@1";
import { createModel, type MappingConfig } from "../src/model.ts";
import { renderSysml } from "../src/render.ts";
import type { JamaModel } from "../src/types.ts";

Deno.test("renders Jama requirements, test cases, and verification links", async () => {
  const fixture = JSON.parse(
    await Deno.readTextFile(
      new URL("./fixtures/jama-model.json", import.meta.url),
    ),
  ) as JamaModel;
  const model = createModel(fixture);
  const output = renderSysml(model);

  assertStringIncludes(output, "requirement def Requirement");
  assertStringIncludes(output, "requirement REQ_100 : Requirement");
  assertStringIncludes(output, "part TC_200 : Test_Case");
  assertStringIncludes(
    output,
    "verification Verification_900 : VerificationCase",
  );
  assertStringIncludes(output, "verify REQ_100;");
});

Deno.test("mapping overrides resolved Jama semantics", async () => {
  const fixture = JSON.parse(
    await Deno.readTextFile(
      new URL("./fixtures/jama-model.json", import.meta.url),
    ),
  ) as JamaModel;
  const mapping: MappingConfig = {
    itemTypes: { Requirement: "item" },
    relationships: { verifies: "trace" },
  };
  const model = createModel(fixture, mapping);

  if (model.elements.some((element) => element.kind === "requirement")) {
    throw new Error("The item type mapping did not override Requirement.");
  }
  if (
    model.relationships.some((relationship) => relationship.kind === "verify")
  ) {
    throw new Error("The relationship mapping did not override verifies.");
  }
});

Deno.test("renders mapped decomposition and applicability dependencies", async () => {
  const fixture = JSON.parse(
    await Deno.readTextFile(
      new URL("./fixtures/jama-model.json", import.meta.url),
    ),
  ) as JamaModel;
  fixture.items.push({
    id: "300",
    key: "SYS-300",
    itemType: "System/Element",
    name: "System",
    fields: {},
  }, {
    id: "301",
    key: "SYS-301",
    itemType: "System/Element",
    name: "Backup system",
    fields: {},
  });
  fixture.relationships.push(
    { id: "901", fromItemId: "100", toItemId: "200", type: "Decomposition" },
    { id: "902", fromItemId: "300", toItemId: "100", type: "Applies to" },
    { id: "903", fromItemId: "301", toItemId: "100", type: "Applies to" },
  );
  const output = renderSysml(
    createModel(fixture, {
      relationships: {
        Decomposition: "decomposition",
        "Applies to": "applies",
      },
    }),
  );

  assertStringIncludes(
    output,
    "dependency Decomposition_901 from TC_200 to REQ_100;",
  );
  assertStringIncludes(
    output,
    "subject : System_Element[1..*];",
  );
});

Deno.test("renders Jama set locations as nested SysML packages", async () => {
  const fixture = JSON.parse(
    await Deno.readTextFile(
      new URL("./fixtures/jama-model.json", import.meta.url),
    ),
  ) as JamaModel;
  fixture.items.push(
    {
      id: "400",
      key: "SET-400",
      itemType: "Set",
      name: "Requirements",
      fields: {},
    },
    {
      id: "401",
      key: "REQ-401",
      itemType: "Requirement",
      name: "Nested requirement",
      parentId: "400",
      fields: {},
    },
  );
  const output = renderSysml(createModel(fixture, {
    itemTypes: { Set: "package" },
  }));

  assertStringIncludes(output, "package SET_400");
  assertStringIncludes(output, 'name = "Requirements";');
  assertStringIncludes(output, "requirement REQ_401 : Requirement");
});
