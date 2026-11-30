# Identity and Metadata

The generated model has separate identities for Jama items, Jama item types,
packages, and relationship records.

## Item usage identity

```sysml
part SYS_100 : ELE {
    attribute :>> id = "100";
    attribute :>> key = "SYS-100";
    attribute :>> name = "Example system";
}
```

| Field | Source | Scope |
| --- | --- | --- |
| `id` | Jama item numeric ID | One item in one Jama instance |
| `key` | Jama `documentKey` | Human-facing item key |
| `name` | Jama `fields.name` | Display name for the item |

The SysML usage name is derived from the Jama key and sanitized only when
needed to form a valid SysML identifier.

## Item-type identity

Item-type information is metadata on the reusable definition:

```sysml
@ItemType {
    display = "Requirement";
    key = "REQ5";
    id = "376";
    category = "REQUIREMENT";
}
```

| Field | Source | Scope |
| --- | --- | --- |
| `display` | Jama item-type display label | Item type |
| `key` | Jama item-type `typeKey` | Reusable item type |
| `id` | Jama item-type catalog ID | Jama instance/catalog |
| `category` | Jama item-type category | Broad item classification |

## Package identity

Jama projects and location containers use `PackageInfo`:

```sysml
@PackageInfo {
    name = "Systems/Elements";
    key = "SET-100";
    id = "200";
}
```

## Relationship identity

Jama relationship records use `RelationshipInfo`:

```sysml
@RelationshipInfo {
    id = "1438795";
    type = "Changes";
}
```

Relationships do not have a document-style key. The relationship ID is
therefore used for generated relationship names and retained in metadata.
