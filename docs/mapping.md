# Jama-to-SysML Mapping

This document describes the semantic mapping used by the generator. The
mapping distinguishes reusable definitions from project usages:

```text
Jama item-type definition → SysML definition
Jama item instance        → SysML usage
Jama project              → top-level project package
Jama location hierarchy   → nested SysML packages
Jama relationship record  → SysML relationship usage or subject
```

## Package layout

Generated models have two top-level packages:

```sysml
package Jama {
    // reusable generic definitions and metadata definitions
}

package DemoProject {
    // one extracted Jama project
}
```

The project package uses the Jama project key. Its `PackageInfo` metadata
preserves the project name, key, and numeric ID.

The `Jama` package contains reusable generic vocabulary:

```sysml
metadata def ItemType;
metadata def PackageInfo;
metadata def RelationshipInfo;

requirement def Requirement;
part def TestCase;
part def Component;
part def Item;
verification def VerificationCase;
```

Project-used Jama item types are specialized definitions in the project
package, not in the generic `Jama` package:

```sysml
requirement def REQ5 :> Requirement {
    @ItemType {
        display = "Requirement";
        key = "REQ5";
        id = "376";
        category = "REQUIREMENT";
    }
}
```

## Item types

Jama's `/itemtypes` catalog provides:

| Jama field | Meaning | SysML use |
| --- | --- | --- |
| `id` | Numeric item-type catalog ID | `@ItemType.id` |
| `typeKey` | Machine-oriented reusable key | `@ItemType.key` and definition name |
| `display` | Human-facing singular label | `@ItemType.display` |
| `displayPlural` | Human-facing plural label | Source catalog; available for future metadata |
| `category` | Broad Jama category | `@ItemType.category` |

The `typeKey` is preferred for generated definition names. If Jama does not
provide a usable type key, the display name is sanitized into a SysML
identifier.

Known item-type categories map as follows:

| Jama item type/category | SysML |
| --- | --- |
| Requirement-like type | `requirement def` and `requirement` usages |
| Test/verification activity | `part def` specialized from `TestCase` |
| Component/system type | `part def` specialized from `Component` |
| Other item type | `part def` specialized from `Item` |
| Set or container | SysML `package` |

The mapping can be overridden in
[`examples/jama-mapping.json`](../examples/jama-mapping.json).

## Item fields

Jama field schemas are defined on item types through their `fields[]` catalog
entries. Item values are returned in each item's `fields` object.

The generator preserves custom fields by declaring them on the corresponding
SysML item-type definition and assigning values on each usage:

```sysml
requirement def REQ5 :> Requirement {
    attribute level_376 : String;
    attribute maturity_376 : String;
}

requirement REQ_100 : REQ5 {
    attribute :>> level_376 = "7025";
    attribute :>> maturity_376 = "7274";
}
```

Safe scalar field types are inferred from Jama `fieldType`:

| Jama `fieldType` | SysML type |
| --- | --- |
| `INTEGER` | `Integer` |
| `FLOAT` | `Real` |
| `BOOLEAN` | `Boolean` |
| `STRING`, `TEXT`, lookup and other values | `String` |

Lookup values are kept as strings because their numeric values are Jama
picklist/user/release IDs, not domain quantities. A future catalog adapter can
resolve those IDs to display labels.

## Item identity

For a Jama item usage:

```sysml
part SYS_100 : ELE {
    attribute :>> id = "100";
    attribute :>> key = "SYS-100";
    attribute :>> name = "Example system";
}
```

| SysML field | Jama source | Scope |
| --- | --- | --- |
| `id` | Item `id` | One item |
| `key` | Item `documentKey` | One item |
| `name` | Item `fields.name` | One item |

For an item type, the same simple names are scoped by `@ItemType`:

```sysml
@ItemType {
    display = "Requirement";
    key = "REQ5";
    id = "376";
    category = "REQUIREMENT";
}
```

## Location hierarchy

Jama item `location.parent.item` determines containment. Any extracted item
that owns child items becomes a SysML package/container, including container
items whose Jama type is not literally `Set`. This mirrors the Jama explorer
tree.

Each package carries:

```sysml
@PackageInfo {
    name = "Systems/Elements";
    key = "SET-100";
    id = "200";
}
```

Empty packages are omitted by default. Use `--include-empty-packages` for a
complete organizational export.
