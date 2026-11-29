import { createAnalysisProject, adaptAnalysisPassage, addAnalysisProposition, addAnalysisConstituent,
  attachAnalysisConstituent, addAnalysisDependency, addAnalysisGroup, addAnalysisRelation, addAnalysisNote } from '../docs/js/core/project.js';
import { createPracticePassage } from '../docs/js/core/practice-passages.js';
import { COMMON_NAMESPACE_IRIS, ODA, ODA_ONTOLOGY_VERSION_IRI, createOdaProjectIris,
  projectAnalysisToOdaDataset } from '../docs/js/core/oda-rdf.js';

function objects(dataset, subject, predicate) {
  return dataset.quads.filter(item => item.subject.value === subject && item.predicate.value === predicate).map(item => item.object);
}

function fixture() {
  let project = createAnalysisProject({ id: 'reading/one', name: 'First reading', passage: createPracticePassage('en') });
  const ids = adaptAnalysisPassage(project.passage).tokens.map(item => item.id);
  project = addAnalysisProposition(project, { id: 'p1', tokenIds: ids.slice(0, 2) });
  project = addAnalysisProposition(project, { id: 'p2', tokenIds: ids.slice(2, 4) });
  project = addAnalysisConstituent(project, { id: 'verb', tokenIds: [ids[1]], label: 'predicate' });
  project = attachAnalysisConstituent(project, { propositionId: 'p1', constituentId: 'verb', role: 'predicate', realization: 'explicit' });
  project = addAnalysisDependency(project, { id: 'dependency', propositionId: 'p1', modifierId: 'verb', function: 'substantive' });
  project = addAnalysisGroup(project, { id: 'segment', propositionIds: ['p1', 'p2'], label: 'Opening' });
  project = addAnalysisRelation(project, { id: 'relation', from: 'p2', to: 'p1', type: 'reason' });
  project = addAnalysisNote(project, { id: 'note', targetType: 'proposition', targetId: 'p1', text: 'Main claim' });
  return { project, ids };
}

test('ODA projection uses record identity for stable named graph and entity IRIs', () => {
  const { project } = fixture();
  const dataset = projectAnalysisToOdaDataset(project);
  const iris = createOdaProjectIris(project.id);
  expect(iris.document).toBe('https://jonathanvajda.com/oda/data/project/reading%2Fone');
  expect(dataset.ontologyVersionIri).toBe(ODA_ONTOLOGY_VERSION_IRI);
  expect(dataset.graph.value).toBe(iris.graph);
  expect(objects(dataset, iris.document, COMMON_NAMESPACE_IRIS.rdf.type).map(item => item.value)).toContain(ODA.AnalysisDocument);
  expect(objects(dataset, iris.document, COMMON_NAMESPACE_IRIS.dcterms.title)[0].value).toBe('First reading');
});

test('ODA projection reuses the shared ReasonLynx namespace registry', () => {
  expect(COMMON_NAMESPACE_IRIS.rdf.type).toBe('http://www.w3.org/1999/02/22-rdf-syntax-ns#type');
  expect(COMMON_NAMESPACE_IRIS.rdfs.label).toBe('http://www.w3.org/2000/01/rdf-schema#label');
  expect(COMMON_NAMESPACE_IRIS.owl.Ontology).toBe('http://www.w3.org/2002/07/owl#Ontology');
  expect(COMMON_NAMESPACE_IRIS.xsd.string).toBe('http://www.w3.org/2001/XMLSchema#string');
});

test('ODA projection keeps propositions distinct from their token-span expressions', () => {
  const { project, ids } = fixture();
  const dataset = projectAnalysisToOdaDataset(project);
  const iris = createOdaProjectIris(project.id);
  expect(objects(dataset, iris.entity('p1'), COMMON_NAMESPACE_IRIS.rdf.type)[0].value).toBe(ODA.Proposition);
  expect(objects(dataset, iris.entity('p1'), ODA.isTextuallyExpressedBy)[0].value).toBe(iris.span('p1'));
  expect(objects(dataset, iris.span('p1'), ODA.hasTokenMember).map(item => item.value)).toEqual(ids.slice(0, 2));
});

test('ODA projection reifies dependency and discourse assertions', () => {
  const { project } = fixture();
  const dataset = projectAnalysisToOdaDataset(project);
  const iris = createOdaProjectIris(project.id);
  expect(objects(dataset, iris.entity('dependency'), COMMON_NAMESPACE_IRIS.rdf.type)[0].value).toBe(ODA.SyntacticDependencyAssertion);
  expect(objects(dataset, iris.entity('dependency'), ODA.hasSyntacticDependent)[0].value).toBe(iris.span('verb'));
  expect(objects(dataset, iris.entity('relation'), ODA.hasDiscourseSource)[0].value).toBe(iris.entity('p2'));
  expect(objects(dataset, iris.entity('relation'), ODA.hasDiscourseTarget)[0].value).toBe(iris.entity('p1'));
});

test('ODA projection uses imported CCO aboutness and text-value IRIs for notes', () => {
  const { project } = fixture();
  const dataset = projectAnalysisToOdaDataset(project);
  const iris = createOdaProjectIris(project.id);
  expect(objects(dataset, iris.note('note'), COMMON_NAMESPACE_IRIS.cco2.isAbout)[0].value).toBe(iris.entity('p1'));
  expect(objects(dataset, iris.note('note'), COMMON_NAMESPACE_IRIS.cco2.hasTextValue)[0].value).toBe('Main claim');
});
