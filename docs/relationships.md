# Relationship Mapping

Jama relationships are first-class records with their own IDs:

```json
{
  "id": 1438795,
  "fromItem": 123,
  "toItem": 456,
  "relationshipType": 30
}
```

They do not have a document-style `key`. The relationship ID is retained in
`RelationshipInfo` metadata and in generated relationship names.

```sysml
@RelationshipInfo {
    id = "1438795";
    type = "Changes";
}
dependency Changes_1438795 from source to target;
```

Every Jama relationship record is preserved individually. Multiple records can
have the same source, target, and relationship type; the relationship ID keeps
them distinct.

## Current mappings

| Jama relationship | SysML representation |
| --- | --- |
| `Verifies` / `Verified by` | A `verification` usage typed by `VerificationCase` with a `verify` objective |
| `Satisfies` | Direct `satisfy target by source` relationship |
| `Decomposition` | Named `dependency` from child to parent |
| `Allocated to` | Named SysML `allocation` usage |
| `Applies to` | Requirement `subject` feature; multiple targets use `subject : Type[1..*]` |
| `Changes` | Named generic `dependency` |
| `Releases` | Named generic `dependency` |
| Other types | Preserved as comments until mapped |

## Verification

The reusable definition is declared once:

```sysml
verification def VerificationCase {
    subject test : TestCase;
}
```

Each Jama verification relationship is a usage:

```sysml
@RelationshipInfo {
    id = "1438795";
    type = "Verified by";
}
verification Verification_1438795 : VerificationCase {
    objective {
        verify REQ_100;
    }
}
```

## Multiple subjects

For one applicable system:

```sysml
subject appliesToSubject : ELE;
```

For several applicable systems:

```sysml
subject : ELE[1..*];
```

The current representation preserves the multiplicity and common target type.
It intentionally does not assign concrete cross-package usage references,
because OpenSysML rejects those assignments as invalid subject referents in
this generated context.
