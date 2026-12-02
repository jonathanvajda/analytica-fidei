# Ontology of Discourse Analysis and RDF-Native State

## Decisions

Analytica Fidei uses RDF as its canonical internal semantic model, not merely as an export
format. The authoritative browser state will be an RDF/JS-compatible dataset of quads.
JSON-LD, Turtle, immutable JavaScript view models, SVG, PNG, and Mermaid are serializations
or projections of that dataset. Validated UI commands become graph transactions; undo/redo
records graph deltas.

Each `discourse-analysis` artifact owns an identified named graph or graph set, with an
`ArtifactRecord` pointing to it. IndexedDB should reuse the ReasonLynx project portfolio's
`graphs` and `quadRows` contracts where deployment boundaries permit.

The domain vocabulary belongs to an **Ontology of Discourse Analysis (ODA)**. OKEA may
describe the project artifact, serialized file, conformance specification, software, and
generation run; ODA describes the textual, syntactic, propositional, and discourse
analysis borne by the artifact.

ODA should reuse terms where their meanings match from RDF/RDFS/OWL/XSD, DCTERMS, SKOS,
BFO/CCO, OKEA, OntoLex-Lemon/lexical standards, ISO SynAF, GOLD, and other reviewed
linguistic resources. Reuse is term-by-term, not blanket import. The JSON-LD context is a
developer convenience over stable ODA IRIs, not the ontology. SHACL shapes define the
closed-world application profile and import validation separately from OWL axioms.

SynAF terminology has precedence for syntactic nodes, edges, dependency/constituency
structures, grammatical functions, and related standard concepts when its meaning matches
the requirement. Product-language phrases may appear as `skos:altLabel` values or UI help,
but must not become parallel persisted properties or JavaScript domain names that override
the standard model. Any ODA bridge or specialization documents its SynAF mapping and the
semantic difference that prevents direct reuse.

ODA is an OWL 2 realist ontology governed by the class/individual/relation and
continuant/occurrent rules in
[`ODA-ontology-engineering-policy.md`](ODA-ontology-engineering-policy.md).

## “Constituent”

`Constituent` comes from syntactic theory, specifically constituency or phrase-structure
analysis. It denotes a word or word group asserted to function as a structural unit. It is
not a generic synonym for a token span, subject/object function, semantic participant,
predicate, proposition, ellipsis antecedent, unexpressed argument, or canvas group.

ODA therefore restricts `SyntacticConstituent` to an asserted constituency node. A neutral
text selection is a `TokenSpan`. Dependency syntax may relate terminals or syntactic nodes
without asserting that every node is a constituent.

| ODA concept | Intended meaning |
| --- | --- |
| `TokenSpan` | Ordered, possibly discontinuous tokens; no syntax implied |
| `SyntacticNode` | Node in an identified syntactic analysis |
| `SyntacticConstituent` | Node asserted to form a constituency unit |
| `Phrase` / `Clause` | Typed syntactic units |
| `Syntactic Dependency Assertion` | Descriptive ICE about a dependent, governor, dependency type, and identified analysis |
| `GrammaticalFunctionAssignment` | Reified subject, object, predicate, complement, modifier, or other function in a specified construction |
| `Predication` | Semantic predication distinct from the token expressing it |
| `Participant` | Semantic participant/referent distinct from textual expressions |
| `Proposition` | Interpreted propositional content distinct from clause and span |
| `DiscourseSegment` / `DiscourseRelation` | Discourse units and their relationships |
| `DiscourseCue` | Textual evidence for a proposed or accepted discourse interpretation |
| `EllipsisSite` | Position where expected linguistic material is unexpressed |
| `RecoveredElementAssertion` | Reviewable recovery at an ellipsis site |
| `is textually expressed by` | Relation from analytic information content to its textual expression; deliberately not BFO realization |
| `DiagramOccurrence` | Visual occurrence referring to an analytic entity |

## Explicit and implicit reuse

The current “reusable constituent” combines several layers. For an explicit subject, a
`TokenSpan` realizes a syntactic node, a `GrammaticalFunctionAssignment` assigns subject in
a clause, and the expression may denote a `Participant`. For an implicit subject elsewhere,
an `EllipsisSite` and `RecoveredElementAssertion` may identify the same `Participant`; the
earlier token span does not literally occur again. Likewise, an elided verb may recover a
predication while remaining distinct from the earlier verb token.

This separation preserves the useful “reuse subject/verb/object” workflow without making
the ontological claim that one textual constituent occurs twice.

The interactive canvas therefore needs a proposition-specific visual occurrence for a
recovered element. The occurrence refers to the `RecoveredElementAssertion` (and through
it to the recovered analytic content), while the earlier source token remains the only
textual token. The occurrence may carry layout coordinates and participate in editing
targets, but it must not be counted as source coverage. Several recovered occurrences may
refer to the same recovered content in different propositions. Dependencies and grammatical
function assignments are scoped to the applicable syntactic analysis and proposition, so a
recovered preposition can govern a complement in one proposition and the resulting phrase
can modify that proposition's predicate without changing its uses elsewhere.

## Migration and UR-05

The existing JavaScript analysis document becomes a legacy/materialized view. Migration
must generate ODA RDF, validate it, reconstruct an equivalent view, and compare source
identity and semantic counts before RDF becomes authoritative. Legacy data remains
recoverable until explicit cleanup.

UR-05 requires:

1. A persistent ODA namespace and release policy.
2. An initial ODA OWL/RDFS module with definitions and sources.
3. A versioned JSON-LD context and SHACL application profile.
4. Deterministic IRIs for projects, artifacts, passages, tokens, assertions, and layout
   nodes; passage equality never supplies record identity.
5. Object-to-RDF migration and RDF-to-view materialization.
6. JSON-LD and Turtle serializers over the canonical dataset.
7. Round-trip coverage for every supported semantic entity and preservation of safe unknown
   RDF statements so imports are not reduced to only today’s UI fields.
