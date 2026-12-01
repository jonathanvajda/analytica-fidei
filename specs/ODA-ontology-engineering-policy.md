# ODA OWL 2 Realist Ontology-Engineering Policy

## Scope

The Ontology of Discourse Analysis (ODA) is an OWL 2 ontology developed under realist
discipline informed by BFO and CCO. Its labels, definitions, axioms, examples, application
profiles, and generated RDF must distinguish classes, individuals, and relations, and must
never conflate continuants with occurrents.

The application normally stores the **products of analysis**: information content entities
that are generically dependent continuants. Acts of reading, interpreting, predicating,
annotating, accepting, or rejecting are occurrents and are modeled separately when their
provenance matters. Textual bearers, concretizations, and information content are likewise
distinct.

## Naming rules

- Class labels are singular noun phrases in Title Case.
- Occurrent class labels begin with `Act of ...` or `Process of ...` where that removes
  ambiguity.
- Information-content class labels end with `Information Content Entity`, `Assertion`,
  `Specification`, or another genus-revealing expression where practicable.
- Object-property labels are lower-case verb phrases whose direction is readable as
  “subject property object.”
- Every directional property has an explicit x/y definition and, where useful, a named
  inverse.
- Avoid `realizes` in an ODA property label unless the intended relation is BFO realization:
  an occurrent realizes a realizable entity.
- Individual labels identify a particular item and must not resemble universal class labels.
- Controlled vocabulary individuals are not also used as OWL classes. OWL 2 punning is not
  used merely for implementation convenience.

## External terminology precedence

Before creating an ODA class, property, controlled-vocabulary individual, JavaScript domain
constant, or persisted field, review ISO SynAF and the other approved imported vocabularies
for an existing concept with the intended meaning. When a SynAF term or relation matches,
the canonical RDF and code model reuse its identifier and meaning; ODA must not mint a
synonymous replacement merely because the interface uses a more familiar phrase.

User and stakeholder wording remains valuable as UX guidance. Phrases such as “anchor
lane,” “subject slot,” “top-level word,” “snaps under,” and “governs” may be interface
labels, help text, alternative labels, or examples. They do not by themselves authorize new
ontology entities or internal aliases. Each such phrase must be mapped to the applicable
SynAF/ODA entity, relation, grammatical-function descriptor, and layout constraint.

If SynAF does not supply a stable OWL IRI for a required standard concept, record the
normative SynAF concept/reference and its mapping in the application profile before adding
an ODA bridge term. A local extension is permitted only when the intended meaning is absent
or materially narrower; its definition must state the distinction and relationship to the
closest standard term.

## Definition and axiom rules

- Textual definitions use genus–differentia form where possible.
- `rdfs:domain` and `rdfs:range` are inference-producing axioms, not UI validation hints.
- Necessary-and-sufficient definitions are asserted only when intended classification has
  been tested; otherwise use necessary subclass restrictions.
- BFO Continuant and Occurrent disjointness is respected throughout.
- Aboutness, designation, concretization, information bearing, participation, creation, and
  realization are not treated as interchangeable.
- Theory-relative or provenance-bearing analytical claims are represented as assertion
  individuals rather than hidden inside an unqualified binary shortcut property.
- SHACL carries closed-world record/cardinality validation that is inappropriate as an OWL
  open-world claim.

## Syntactic dependency

### Primary representation

`Syntactic Dependency Assertion` is a subclass of Descriptive Information Content Entity.
Each instance is an analysis assertion about two identified syntactic units and specifies:

- exactly one dependent syntactic unit;
- exactly one governor syntactic unit;
- exactly one dependency-type descriptor from an identified scheme;
- the syntactic analysis/document in which the assertion is made; and
- status and provenance where supplied.

Proposed object properties:

- `has syntactic dependent`: assertion → syntactic unit.
- `has syntactic governor`: assertion → syntactic unit.
- `has syntactic dependency type`: assertion → dependency-type descriptor.
- `is syntactic dependency assertion of`: assertion → syntactic analysis.

This reification is intentional: different parsers or analysts may assert different
governors or dependency types for the same text without making the RDF graph inconsistent
or erasing provenance.

### Optional derived shortcut

`syntactically depends on` may be offered as a derived/query convenience from dependent
syntactic unit to governor syntactic unit. Its inverse is `has syntactic dependent unit`.
The x/y definition is:

> x syntactically depends on y iff x and y are syntactic units and there exists an accepted
> Syntactic Dependency Assertion that has syntactic dependent x and has syntactic governor
> y.

Because the binary shortcut hides analysis context, type, status, and provenance, it is not
the authoritative storage pattern and should normally be materialized only in a selected
accepted-analysis view.

## Predicating, predication, and proposition

These are three different categories:

1. **Act of Predicating** — an occurrent, specifically an intentional information-processing
   act in which an agent attributes a type, quality, disposition, role, or relation to one
   or more entities.
2. **Predication Assertion** — a Descriptive Information Content Entity that is the output
   of, or is used in, an Act of Predicating and represents one or more entities as standing
   in a predicate–argument configuration.
3. **Proposition** — an information content entity capable of serving as the content of a
   truth-evaluable assertion; its precise relation to CCO's use of proposition must be
   settled before ODA imports or specializes the term.

The unqualified class label `Predication` is prohibited because it does not reveal whether
the intended instance is an occurrent or an information content entity. UI text may use the
ordinary word, but canonical RDF uses the disambiguated class.

A `Predicate Expression` is also distinct from a Predication Assertion: a verb or predicate
nominal may textually express the predicate used in an assertion without being the act or
the assertion itself.

## Textual expression, not “textual realization”

`Textual Realization` and `textually realizes` are prohibited as canonical ODA labels. They
invite confusion with BFO `realizes`, whose domain is an occurrent and whose range is a
realizable entity.

For relations among information content entities, use:

- `is textually expressed by`: analytic information content entity → textual expression.
- `textually expresses`: textual expression → analytic information content entity.

Provisional x/y definition:

> x is textually expressed by y iff x is an information content entity, y is a textual
> expression, and y is an expression whose linguistic content conveys x in the specified
> textual source or analysis context.

An identified `Token Span` can be the textual expression used by the application profile.
Whether Token Span is itself an ICE, or a designator for ordered token ICEs, must be fixed in
the text module before domain/range axioms are asserted.

For occurrents, use a separately modeled `Act of Textual Expression` or more specific act of
writing/utterance. Such an act may concretize information content under BFO/CCO relations;
it is not the same entity as the text content or its bearer.

## Continuant–occurrent audit table

| Candidate | BFO category | Modeling note |
| --- | --- | --- |
| Analysis Document | Generically dependent continuant / ICE | Content, not its file bearer |
| Syntactic Dependency Assertion | GDC / Descriptive ICE | Theory- and provenance-bearing assertion |
| Predication Assertion | GDC / Descriptive ICE | Predicate–argument content |
| Proposition | GDC / ICE | Exact imported/specialized definition pending |
| Token / Token Span | GDC-oriented text module, pending precise treatment | Never an act merely because read or written |
| Diagram Layout Specification | GDC / Prescriptive ICE | Prescribes a rendering arrangement |
| Act of Discourse Analysis | Occurrent | Has agent and analysis content output |
| Act of Predicating | Occurrent | Produces/uses predication content |
| Act of Accepting an Analysis Assertion | Occurrent | Review event; accepted status is its recorded result |
| Software Serialization Process | Occurrent | Produces a JSON-LD/Turtle/file concretization |
| Browser, screen, paper, storage medium | Independent continuant | Bearers/devices, not information content |

## Required review gates

Before an ODA term enters a released context or application data:

1. Record the SynAF and approved-vocabulary search; reuse or map a matching standard term,
   or justify why an ODA extension is required.
2. State whether it is a class, individual, object property, data property, or annotation
   property.
3. For classes, state the BFO upper category and imported superclass.
4. For object properties, supply direction, inverse where applicable, and x/y definition.
5. Supply textual definition, example, counterexample, and source/editor note.
6. Test expected and unwanted OWL inferences with representative individuals.
7. Add SHACL separately for application validation.
8. Confirm that UI shorthand does not change the canonical ontology meaning.
