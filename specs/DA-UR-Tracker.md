# Discourse Analysis User-Requirement Tracker

Canonical implementation-status register for `DA-Spec_001.md`. Status is limited to
**Not started**, **Partial**, **Complete**, and **Blocked**. Complete requires the stated
acceptance criterion and automated coverage where practical. Last reviewed: 2026-12-01.

## Project, passage, and source text

| UR | Priority | Status | Draft completion acceptance criterion |
|---|---:|---|---|
| UR-01 | P0 | Complete | Create, rename, reopen, and delete independent projects; invalid data never overwrites a valid project. |
| UR-02 | P0 | Complete | Choose an available book and contiguous supplied verse range; reject gaps and invalid ranges. |
| UR-03 | P0 | Complete | One ReasonLynx-informed project contains independently identified `discourse-analysis` artifacts (including the same passage), remembers the active artifact, and round-trips all identities through persistence and portable project export/import. Legacy analysis records are copied, fingerprint-verified, and retained during migration. See `project-portfolio-model.md`. |
| UR-04 | P0 | Complete | Reopening storage restores source, semantic analysis, and saved presentation state. |
| UR-05 | P0 | Partial | Store accepted analysis canonically as ODA RDF; JSON-LD/Turtle import/export round-trip all semantics and preserve safe unknown statements; portable legacy JSON backup already works. |
| UR-06 | P1 | Complete | After installation, reload and open the bundled edition offline. |
| UR-07 | P1 | Complete | Two projects or analysis artifacts may reference the identical passage while different record IDs preserve independent edits without conflict, merge, or overwrite. |
| UR-49 | TBD | Not started | Switching aligned editions retains one passage anchor and reports mapping status. |
| UR-08 | P0 | Complete | Display each immutable source token once in edition order before analysis. |
| UR-09 | P0 | Complete | Stage supplied ranges and move contiguous spans into propositions without altering text. |
| UR-10 | P0 | Complete | Always distinguish assigned proposition tokens from unassigned source tokens. |
| UR-11 | P1 | Complete | Inspect every supplied lemma, morphology, POS, and lexical reference with value, scheme, status, language where applicable, and complete provider provenance. |
| UR-12 | P1 | Partial | Independently toggle supplied supporting-language data and explicitly report unavailable coverage. |
| UR-13 | P0 | Complete | Recalculate and display all remaining unassigned material after every edit. |
| UR-14 | P0 | Complete | Analyze multi-verse ranges while preserving verse and token identities. |
| UR-50 | TBD | Partial | Inspect ordered morphemes linked to an unchanged source word; production workflow remains. |
| UR-51 | TBD | Complete | Distinguish absent coverage from a supplied/applicable annotation with provenance. |
| UR-85 | TBD | Partial | Toggle accessible finite-verb, connective, and POS landmarks; morphology decoders remain. |

## Automated assistance

| UR | Priority | Status | Draft completion acceptance criterion |
|---|---:|---|---|
| UR-15 | P1 | Partial | Generate a reviewable initial sentence flow without silently accepting uncertainty. |
| UR-16 | P1 | Partial | Propose clauses/predicates and support accept, edit, reject, restore, and undo. |
| UR-17 | P1 | Partial | Propose roles only from applicable language data/rules, with uncertainty and provenance. |
| UR-18 | P1 | Partial | Propose and fully review supplied constituent boundaries, including discontinuity. |
| UR-19 | P1 | Complete | Keep uncertain assertions proposed or unresolved rather than accepted. |
| UR-20 | P1 | Partial | Reversibly override every supported automatic interpretation type. |
| UR-21 | P1 | Complete | Persist review status, provider/version, anchors, confidence, and source record. |
| UR-52 | TBD | Partial | Run rules only for declared languages, schemes, prerequisites, and constructions. |
| UR-83 | TBD | Partial | Import all parsed assertion types as drafts and review each; clause/constituent acceptance exists. |
| UR-84 | TBD | Partial | Produce versioned connective proposals with applicability, scope, confidence, and provenance. |

## Grammatical editing

| UR | Priority | Status | Draft completion acceptance criterion |
|---|---:|---|---|
| UR-22 | P0 | Complete | Drag words to collision-free saved positions and undo/redo without changing identity; ordinary click selects one word, Ctrl/Cmd-click toggles additional words, Shift-click selects a source-order range, and dragging a multi-selection moves it as one block while retaining attachments. |
| UR-23 | P0 | Complete | Create, rename, reuse, and safely delete ordered-token constituents; keep the global nested-unit inventory collapsed during ordinary word inspection and expose it explicitly for project-level management. |
| UR-24 | P0 | Complete | Assign/remove typed proposition roles for explicit or reused constituents. |
| UR-25 | P0 | Complete | Create, edit, and remove modifier dependencies without dangling references. |
| UR-26 | P1 | Complete | Assign/revise general, attributive, predicative, and substantive adjective functions. |
| UR-27 | P1 | Complete | Create, edit, persist, resolve, and remove participial-function analyses; retain multiple qualified candidates as unresolved and require exactly one candidate before acceptance. |
| UR-28 | P1 | Complete | Reuse one constituent implicitly without duplicating source coverage. |
| UR-29 | P0 | Complete | Undo, redo, and revise current semantic and presentation commands. |
| UR-30 | P1 | Complete | Categorize, edit, persist, and delete notes across supported target types. |
| UR-53 | TBD | Not started | Separate supporting-display changes from explicitly starting another edition's analysis. |
| UR-81 | TBD | Complete | Define a constituent once and reuse it as an explicit or implicit proposition role. |
| UR-86 | TBD | Partial | Extend UR-40 with language-specific construction targets, compatibility rules, and explanatory validation; do not duplicate the P0 cross-language snap baseline. |
| UR-87 | P0 | Complete | A pointer or keyboard local menu on any source word can recover that word or an existing source-anchored multiword syntactic unit into one or more propositions. Each proposition-specific occurrence is persistent, draggable, redundantly marked `implied`, retains source provenance, accepts role and governor/dependent snaps, supports removal and undo/redo, and never duplicates source coverage. |

## Propositions and discourse

| UR | Priority | Status | Draft completion acceptance criterion |
|---|---:|---|---|
| UR-31 | P0 | Complete | Create an empty proposition as a visible drop target or create one from selected source words; drag any unassigned source word into an arbitrary proposition, permit explicitly ordered discontinuous coverage, resize/empty/remove it, and retain exact source-token accounting. |
| UR-32 | P0 | Complete | Create, edit, reverse, and remove typed directed relationships. |
| UR-33 | P0 | Complete | Offer stable defined cause, purpose, condition, concession, and extended relation types. |
| UR-34 | P0 | Complete | Create, edit, persist, and remove coordination or directed subordination assertions between proposition-backed textual spans; retain independent discourse relationships and connective cues over the same endpoints. |
| UR-35 | P0 | Complete | Connect propositions across verses without altering their anchors/order. |
| UR-36 | P0 | Complete | Keep grammatical dependencies separate from discourse relations and coordinates. |
| UR-37 | P1 | Complete | Create, label, rename, nest, and remove validated ordered discourse groups. |
| UR-38 | P1 | Complete | Highlight a relationship's connected component without mutating the graph. |
| UR-54 | TBD | Not started | Preserve one proposition with separately sourced anchors across aligned editions. |
| UR-55 | TBD | Complete | Relate propositions/groups while keeping membership independent. |
| UR-56 | TBD | Complete | Retain multiple incoming/outgoing relations independently of display hierarchy. |
| UR-57 | TBD | Complete | Show relation definition, direction, participant roles, reversal guidance, and legend. |
| UR-82 | TBD | Complete | Anchor proposition/group/relation cues without changing coverage or semantic type. |

## Canvas and export

| UR | Priority | Status | Draft completion acceptance criterion |
|---|---:|---|---|
| UR-39 | P0 | Complete | Zoom, fit, scroll, and widen while retaining saved positions. |
| UR-40 | P0 | Complete | Headroom-preserving Anchor/Subject/Predicate/Object targets create editable assertions; inserting near an occupied slot or nested unit chooses the nearest compatible stationary governor and appends without silently severing its attachment; horizontal and beneath-offset snaps create editable acyclic phrase structure; accepted semantics decorate original words, persist, and use undo/redo. |
| UR-41 | P0 | Complete | Collapse/reopen nested discourse groups while preserving propositions, tokens, relations, annotations, saved positions, persistence, and valid compacted layout. |
| UR-42 | P0 | Complete | Move every word in a nested discourse group as one bounded grid translation by pointer or keyboard; preserve relative geometry, nesting, semantics, collapsed state, persistence, and undo/redo. |
| UR-43 | P1 | Partial | Independently toggle all annotation/gloss layers; current gloss/landmark slices work. |
| UR-44 | P0 | Not started | Download valid JSON-LD and Turtle that round-trip canonical semantics. |
| UR-45 | P1 | Complete | Preview/download Mermaid with ordered propositions, groups, and all semantic edges. |
| UR-46 | P1 | Complete | Download a valid high-resolution PNG from the resolved semantic SVG layout. |
| UR-47 | P1 | Complete | Download standalone XML-safe vector SVG with words, groups, and relations. |
| UR-48 | P1 | Complete | Persist readable light/dark themes across the interactive workbench. |
| UR-58 | TBD | Partial | Reflow brackets/connectors/labels after every text/layer/font change without collision. |
| UR-59 | TBD | Partial | Export selected language, visible detail, outline, and theme consistently. |
| UR-60 | TBD | Partial | Complete grouping, attachment, review, and movement without a pointer. |

## Editions, Hebrew, and Aramaic

| UR | Priority | Status | Draft completion acceptance criterion |
|---|---:|---|---|
| UR-61 | TBD | Partial | Choose language, corpus family, edition, and passage; only SBLGNT is presently bundled. |
| UR-62 | TBD | Partial | Select gloss/interlinear/parallel support independently; gloss toggling exists. |
| UR-63 | TBD | Not started | Highlight exactly supplied many-to-many spans across two editions. |
| UR-64 | TBD | Not started | Switch aligned views without losing analysis identity or selection. |
| UR-65 | TBD | Not started | Display incomplete, ambiguous, omitted, variant, and unresolved mappings honestly. |
| UR-66 | TBD | Complete | Record license, attribution, version, provenance, capabilities, and integrity per resource. |
| UR-67 | TBD | Complete | Manipulate bidi-isolated RTL text while preserving canonical order. |
| UR-68 | TBD | Complete | Toggle vowels/cantillation without altering source or analysis. |
| UR-69 | TBD | Complete | Inspect supplied written/read alternatives without overwriting source. |
| UR-70 | TBD | Partial | Apply Hebrew/Aramaic rules and coverage per token in mixed passages. |
| UR-71 | TBD | Partial | Verify shaping, marks, selection, line height, export, and font redistribution. |

## Primary outline and advanced layout

| UR | Priority | Status | Draft completion acceptance criterion |
|---|---:|---|---|
| UR-72 | TBD | Complete | Render proposition occurrences in stable passage order independent of creation/coordinates. |
| UR-73 | TBD | Partial | Give each non-root occurrence at most one acyclic primary parent and identify roots. |
| UR-74 | TBD | Complete | Group only consecutive spans with ordered membership and stable identity. |
| UR-75 | TBD | Complete | Permit nested/disjoint groups and atomically reject crossings. |
| UR-76 | TBD | Partial | Choose primary display attachment without deleting secondary relations. |
| UR-77 | TBD | Complete | Inspect secondary relationships through focused argument highlighting. |
| UR-78 | TBD | Partial | Preview attachments, explain invalidity, and offer alternatives before commit. |
| UR-79 | TBD | Partial | Keep deterministic bracket lanes and labels clear of text in long analyses. |
| UR-80 | TBD | Not started | Choose bracket gutter side independently of source direction/meaning. |

## Maintenance rule

Every material UR change must update this tracker. Moving a row to Complete requires an
acceptance test or an explanation of why automation is impractical. Dataset acquisition
alone does not complete a UR until its user workflow passes the criterion.
