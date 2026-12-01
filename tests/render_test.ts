import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import test from "node:test";
import { createModel, type MappingConfig } from "../src/model.ts";
import { renderSysml } from "../src/render.ts";
import type { JamaModel } from "../src/types.ts";

test("renders Jama requirements, test cases, and verification links", async () => {
  const fixture = JSON.parse(
    await readFile(new URL("./fixtures/jama-model.json", import.meta.url), "utf8"),
  ) as JamaModel;
  const model = createModel(fixture);
  const output = renderSysml(model);

  assert.match(output, /requirement def Requirement/);
  assert.match(output, /requirement REQ_100 : Requirement/);
  assert.match(output, /part TC_200 : Test_Case/);
  assert.match(
    output,
    /verification Verification_900 : VerificationCase/,
  );
  assert.match(output, /verify REQ_100;/);
});

test("mapping overrides resolved Jama semantics", async () => {
  const fixture = JSON.parse(
    await readFile(new URL("./fixtures/jama-model.json", import.meta.url), "utf8"),
  ) as JamaModel;
  const mapping: MappingConfig = {
    itemTypes: { Requirement: "item" },
    relationships: { verifies: "trace" },
  };
  const model = createModel(fixture, mapping);

  assert.equal(
    model.elements.some((element) => element.kind === "requirement"),
    false,
  );
  assert.equal(
    model.relationships.some((relationship) => relationship.kind === "verify"),
    false,
  );
});

test("renders mapped decomposition and applicability dependencies", async () => {
  const fixture = JSON.parse(
    await readFile(new URL("./fixtures/jama-model.json", import.meta.url), "utf8"),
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

  assert.match(
    output,
    /dependency Decomposition_901 from TC_200 to REQ_100;/,
  );
  assert.match(output, /subject : System_Element\[1\.\.\*\];/);
});

test("renders Jama set locations as nested SysML packages", async () => {
  const fixture = JSON.parse(
    await readFile(new URL("./fixtures/jama-model.json", import.meta.url), "utf8"),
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

  assert.match(output, /package SET_400/);
  assert.match(output, /name = "Requirements";/);
  assert.match(output, /requirement REQ_401 : Requirement/);
});
