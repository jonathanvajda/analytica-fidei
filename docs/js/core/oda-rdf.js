import { adaptAnalysisPassage, restoreAnalysisProject } from './project.js';

/** RDF/JS projection of the legacy analysis view onto the ODA application profile.
 *
 * This module is deliberately dependency-free. It establishes stable instance IRIs and
 * ontology mappings before RDF becomes the authoritative IndexedDB representation.
 * The returned terms implement the RDF/JS data model surface used by the application.
 */

export const RDF = Object.freeze({
  type: 'http://www.w3.org/1999/02/22-rdf-syntax-ns#type',
});

export const RDFS = Object.freeze({
  label: 'http://www.w3.org/2000/01/rdf-schema#label',
});

export const DCTERMS = Object.freeze({
  title: 'http://purl.org/dc/terms/title',
  hasPart: 'http://purl.org/dc/terms/hasPart',
});

export const CCO = Object.freeze({
  isAbout: 'https://www.commoncoreontologies.org/ont00001808',
  hasTextValue: 'https://www.commoncoreontologies.org/ont00001765',
});

export const ODA_ONTOLOGY_VERSION_IRI = 'https://jonathanvajda.com/oda/2026-11-28/OntologyOfDiscourseAnalysis';
export const ODA = Object.freeze({
  AnalysisDocument: 'https://jonathanvajda.com/oda/ont000001',
  PassageReference: 'https://jonathanvajda.com/oda/ont000003',
  TextToken: 'https://jonathanvajda.com/oda/ont000004',
  TokenSpanSpecification: 'https://jonathanvajda.com/oda/ont000006',
  SyntacticDependencyAssertion: 'https://jonathanvajda.com/oda/ont000015',
  Proposition: 'https://jonathanvajda.com/oda/ont000023',
  DiscourseSegment: 'https://jonathanvajda.com/oda/ont000025',
  DiscourseRelationAssertion: 'https://jonathanvajda.com/oda/ont000026',
  DiscourseRelationTypeDescriptor: 'https://jonathanvajda.com/oda/ont000027',
  AnalysisNote: 'https://jonathanvajda.com/oda/ont000036',
  hasTokenMember: 'https://jonathanvajda.com/oda/ont000041',
  hasSyntacticDependent: 'https://jonathanvajda.com/oda/ont000042',
  hasSyntacticGovernor: 'https://jonathanvajda.com/oda/ont000043',
  isTextuallyExpressedBy: 'https://jonathanvajda.com/oda/ont000053',
  hasDiscourseSource: 'https://jonathanvajda.com/oda/ont000055',
  hasDiscourseTarget: 'https://jonathanvajda.com/oda/ont000056',
  hasDiscourseRelationType: 'https://jonathanvajda.com/oda/ont000057',
  hasAnalysisAssertion: 'https://jonathanvajda.com/oda/ont000066',
  isAboutPassage: 'https://jonathanvajda.com/oda/ont000067',
});

const XSD_STRING = 'http://www.w3.org/2001/XMLSchema#string';
const DATA_BASE = 'https://jonathanvajda.com/oda/data/';

export function namedNode(value) {
  if (typeof value !== 'string' || !value.includes(':')) throw new Error('A named node requires an absolute IRI.');
  return Object.freeze({ termType: 'NamedNode', value, equals(other) { return other?.termType === 'NamedNode' && other.value === value; } });
}

export function literal(value, languageOrDatatype = XSD_STRING) {
  if (typeof value !== 'string') throw new Error('An RDF literal requires a string lexical value.');
  const language = languageOrDatatype && !languageOrDatatype.includes(':') ? languageOrDatatype.toLowerCase() : '';
  const datatype = namedNode(language ? 'http://www.w3.org/1999/02/22-rdf-syntax-ns#langString' : languageOrDatatype || XSD_STRING);
  return Object.freeze({ termType: 'Literal', value, language, datatype,
    equals(other) { return other?.termType === 'Literal' && other.value === value && other.language === language && other.datatype?.value === datatype.value; } });
}

export function defaultGraph() {
  return Object.freeze({ termType: 'DefaultGraph', value: '', equals(other) { return other?.termType === 'DefaultGraph'; } });
}

export function quad(subject, predicate, object, graph = defaultGraph()) {
  return Object.freeze({ termType: 'Quad', value: '', subject, predicate, object, graph,
    equals(other) { return other?.termType === 'Quad' && subject.equals(other.subject) && predicate.equals(other.predicate)
      && object.equals(other.object) && graph.equals(other.graph); } });
}

function encodePath(value) {
  return encodeURIComponent(String(value));
}

/** Stable IRIs are based on record identity, never passage equality. */
export function createOdaProjectIris(projectId) {
  const root = `${DATA_BASE}project/${encodePath(projectId)}`;
  return Object.freeze({
    document: root,
    graph: `${root}/graph`,
    passage: `${root}/passage`,
    entity: id => `${root}/entity/${encodePath(id)}`,
    span: id => `${root}/span/${encodePath(id)}`,
    note: id => `${root}/note/${encodePath(id)}`,
    vocabulary: (scheme, value) => `${DATA_BASE}vocabulary/${encodePath(scheme)}/${encodePath(value)}`,
  });
}

function addType(quads, subject, classIri, graph) {
  quads.push(quad(subject, namedNode(RDF.type), namedNode(classIri), graph));
}

function addSpan(quads, span, spanIri, tokenIris, graph) {
  const subject = namedNode(spanIri);
  addType(quads, subject, ODA.TokenSpanSpecification, graph);
  for (const tokenId of span.tokenIds) {
    const token = tokenIris.get(tokenId);
    if (!token) throw new Error(`Unknown token in RDF projection: ${tokenId}`);
    quads.push(quad(subject, namedNode(ODA.hasTokenMember), token, graph));
  }
  return subject;
}

/**
 * Project an accepted analysis view into one named RDF graph.
 * Unknown future RDF statements are not handled here; preservation belongs to the
 * subsequent RDF-authoritative persistence migration.
 */
export function projectAnalysisToOdaDataset(input) {
  const project = restoreAnalysisProject(input);
  const passage = adaptAnalysisPassage(project.passage);
  const iris = createOdaProjectIris(project.id);
  const graph = namedNode(iris.graph);
  const document = namedNode(iris.document);
  const passageReference = namedNode(iris.passage);
  const quads = [];

  addType(quads, document, ODA.AnalysisDocument, graph);
  quads.push(quad(document, namedNode(DCTERMS.title), literal(project.name), graph));
  addType(quads, passageReference, ODA.PassageReference, graph);
  const referenceLabel = passage.reference?.display || passage.unitKey;
  quads.push(quad(passageReference, namedNode(RDFS.label), literal(referenceLabel, passage.source.language), graph));
  quads.push(quad(document, namedNode(ODA.isAboutPassage), passageReference, graph));

  const tokenIris = new Map();
  for (const token of passage.tokens) {
    const tokenNode = namedNode(token.id);
    tokenIris.set(token.id, tokenNode);
    addType(quads, tokenNode, ODA.TextToken, graph);
    quads.push(quad(tokenNode, namedNode(RDFS.label), literal(token.text, token.language), graph));
  }

  const entityIris = new Map();
  for (const proposition of project.propositions) {
    const subject = namedNode(iris.entity(proposition.id));
    entityIris.set(proposition.id, subject);
    addType(quads, subject, ODA.Proposition, graph);
    const span = addSpan(quads, proposition, iris.span(proposition.id), tokenIris, graph);
    quads.push(quad(subject, namedNode(ODA.isTextuallyExpressedBy), span, graph));
    quads.push(quad(document, namedNode(ODA.hasAnalysisAssertion), subject, graph));
  }

  for (const constituent of project.constituents ?? []) {
    const subject = addSpan(quads, constituent, iris.span(constituent.id), tokenIris, graph);
    entityIris.set(constituent.id, subject);
    if (constituent.label) quads.push(quad(subject, namedNode(RDFS.label), literal(constituent.label), graph));
  }

  for (const group of project.groups) {
    const subject = namedNode(iris.entity(group.id));
    entityIris.set(group.id, subject);
    addType(quads, subject, ODA.DiscourseSegment, graph);
    if (group.label) quads.push(quad(subject, namedNode(RDFS.label), literal(group.label), graph));
    for (const propositionId of group.propositionIds) quads.push(quad(subject, namedNode(DCTERMS.hasPart), entityIris.get(propositionId), graph));
    quads.push(quad(document, namedNode(ODA.hasAnalysisAssertion), subject, graph));
  }

  for (const dependency of project.dependencies ?? []) {
    const subject = namedNode(iris.entity(dependency.id));
    addType(quads, subject, ODA.SyntacticDependencyAssertion, graph);
    quads.push(quad(subject, namedNode(ODA.hasSyntacticDependent), entityIris.get(dependency.modifierId), graph));
    if (dependency.targetId) quads.push(quad(subject, namedNode(ODA.hasSyntacticGovernor), entityIris.get(dependency.targetId), graph));
    quads.push(quad(document, namedNode(ODA.hasAnalysisAssertion), subject, graph));
  }

  for (const relation of project.relations) {
    const subject = namedNode(iris.entity(relation.id));
    addType(quads, subject, ODA.DiscourseRelationAssertion, graph);
    quads.push(quad(subject, namedNode(ODA.hasDiscourseSource), entityIris.get(relation.from), graph));
    quads.push(quad(subject, namedNode(ODA.hasDiscourseTarget), entityIris.get(relation.to), graph));
    quads.push(quad(subject, namedNode(RDFS.label), literal(relation.label), graph));
    if (relation.type) {
      const type = namedNode(iris.vocabulary('discourse-relation', relation.type));
      addType(quads, type, ODA.DiscourseRelationTypeDescriptor, graph);
      quads.push(quad(subject, namedNode(ODA.hasDiscourseRelationType), type, graph));
    }
    quads.push(quad(document, namedNode(ODA.hasAnalysisAssertion), subject, graph));
  }

  for (const note of project.notes ?? []) {
    const subject = namedNode(iris.note(note.id));
    const target = note.targetType === 'token' ? tokenIris.get(note.targetId) : entityIris.get(note.targetId);
    if (!target) throw new Error(`Unknown note target in RDF projection: ${note.targetId}`);
    addType(quads, subject, ODA.AnalysisNote, graph);
    quads.push(quad(subject, namedNode(CCO.isAbout), target, graph));
    quads.push(quad(subject, namedNode(CCO.hasTextValue), literal(note.text), graph));
    quads.push(quad(document, namedNode(ODA.hasAnalysisAssertion), subject, graph));
  }

  return Object.freeze({ ontologyVersionIri: ODA_ONTOLOGY_VERSION_IRI, graph, quads: Object.freeze(quads) });
}
