# Analytica Fidei Project Portfolio Model

## Decision

UR-03 will use the project/artifact separation established by ReasonLynx's
`@ontoeagle/indexeddb-data-management` package. The reviewed source revision is
`fdd01659a34c26dab55beda0910bc2de6d1e5a1d` (2026-11-18). Analytica Fidei will adapt
the shared contracts rather than copy an app-specific ReasonLynx UI.

The current object called `AnalysisProject` is semantically an **analysis document**. A
real project is a portfolio/container that can own several analysis documents, including
multiple passages and multiple independent analyses of the same passage.

Passage identity is never a uniqueness key and never implies a storage conflict. Projects
and analysis artifacts are identified only by their stable `projectId` and `artifactId`.
Any number of independently identified projects or artifacts may reference the same
edition, version, and passage range while retaining different propositions, relationships,
notes, proposals, and layouts in separate IndexedDB records. A passage match may support an
optional “duplicate or compare?” convenience later, but must not merge, reject, overwrite,
or otherwise couple the records.

```text
ProjectRecord
  ArtifactRecord (artifactKind: discourse-analysis)
    ODA RDF named graph(s), with an AnalysisDocument materialized view
      identified source passage
      propositions and constituents
      grammatical dependencies and roles
      discourse groups and relationships
      notes, proposals, and presentation state
  ArtifactRecord (artifactKind: discourse-analysis)
    another passage or another analysis of the same passage
  ArtifactRecord (artifactKind: mermaid-diagram | svg-diagram | png-diagram)
    derived export with provenance
  Project settings and operation runs
```

## Shared-contract mapping

| ReasonLynx contract | Analytica Fidei use |
| --- | --- |
| `ProjectRecord.projectId` | Stable container for a study, sermon, paper, course unit, or other collection of analyses |
| `ProjectRecord.label` | User-visible project name |
| `ProjectRecord.activeArtifactId` | Last active analysis document, not the only analysis |
| `ArtifactRecord.artifactId` | Stable identity of one analysis document or derived export |
| `ArtifactRecord.projectId` | Parent project identity |
| `artifactKind: discourse-analysis` | Portable canonical analysis payload |
| `role: source` | User-authored canonical analysis document |
| `provenance.derivedFrom` | Source analysis for Mermaid/SVG/PNG and later transformed outputs |
| `RunRecord` | Parsed-dataset import, generation, migration, or export operation where recording the operation is valuable |
| `SettingRecord` | Project-scoped layout/display defaults that are not canonical assertions |
| `DatasetRecord` / `WorkspaceInclusionRecord` | Explicit use of a reference edition or annotation package without copying that package into every project |

`discourse-analysis` is a proposed addition to the shared artifact-kind vocabulary. Until
the ReasonLynx vocabulary formally includes it, Analytica Fidei must declare the kind and
payload schema explicitly rather than substituting a misleading generic kind.

## Analysis-document boundary

The payload retains a portable, app-independent schema. It must include:

- Schema version and stable analysis-document identity.
- Exact edition, corpus family, book registry, reference scheme, and selected passage.
- Immutable source-token identities and supplied annotation provenance.
- Accepted grammatical and discourse assertions.
- Reviewable proposals and their statuses.
- Notes and presentation state, clearly distinguished from canonical semantics.

The UI may continue to call this item an “analysis.” Code should migrate from
`AnalysisProject` toward `AnalysisDocument` without a flag-day rename that would risk old
backups.

## Edition packages are reference data

Bundled SBLGNT, OSHB, future LXX/KJV editions, morphology, syntax, and alignment packages
are reference resources. Selecting an edition creates an explicit dataset/workspace
inclusion or source reference; it does not duplicate the entire corpus into the project.
The analysis artifact retains the exact edition version and passage snapshot required for
offline fidelity and integrity checks.

## Storage deployment boundary

IndexedDB is origin-scoped. Direct use of ReasonLynx's canonical
`OntologyWorkbenchProjects` database provides cross-app sharing only when both applications
run under the same origin and use the same active-project contract. On another origin,
Analytica Fidei can still use the same record model and package code, but exchange requires
portable import/export or an explicit synchronization protocol.

Therefore implementation has two separable layers:

1. Adopt the shared project/artifact/run/setting records and store APIs.
2. Opt into the cross-app database and active-project shell only in a same-origin deployment.

## Non-destructive migration

The existing `discourse-analysis` IndexedDB database remains authoritative until migration
is verified. Migration must:

1. Detect every legacy analysis record without modifying it.
2. Create one `ProjectRecord` per legacy record initially, preserving its visible name.
3. Create one `discourse-analysis` artifact whose payload restores through the existing
   validator and whose metadata records the legacy database/key.
4. Compare source identity, semantic collection counts, and a deterministic payload
   fingerprint between legacy and migrated records.
5. Report migrated, skipped, and failed counts.
6. Switch reads to the portfolio only after verification.
7. Never delete legacy data without a separate explicit user-confirmed cleanup action.

After migration, the user may add another passage to the same project, duplicate an
analysis as another artifact, or move an analysis between projects without changing its
internal proposition and constituent identities.

Storage uniqueness rules apply to record IDs only. They do not apply to source edition IDs,
book/chapter/verse ranges, passage fingerprints, or combinations of those fields.

## UR-03 completion criterion

UR-03 is complete when a user can:

1. Create or open one project.
2. Add two identified passage analyses as separate artifacts in that project.
   The two artifacts may intentionally use the same edition and passage.
3. Switch between them without losing unsaved or persisted state.
4. Reopen the application and recover both analyses and the active analysis selection.
5. Export/import the project container with both artifact identities and payloads intact.
6. Migrate a legacy single-analysis record non-destructively with verified equivalence.

## Implementation sequence

1. Vendor or package-lock the minimal ReasonLynx project/artifact record and store APIs,
   retaining upstream provenance and tests.
2. Add pure `AnalysisDocument` artifact normalization and legacy migration planning.
3. Upgrade storage with project/artifact stores while leaving legacy reads intact.
4. Change the Projects drawer from a flat analysis list to project → analysis navigation.
5. Add “Add passage to project,” duplicate-analysis, rename, move, and cascade-delete flows.
6. Add portable multi-artifact project export/import and then retire legacy writes after a
   browser-tested migration period.
