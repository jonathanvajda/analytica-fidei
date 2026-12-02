import { IDBFactory } from 'fake-indexeddb';
import { openAnalysisRepository } from '../docs/js/adapters/project-storage.js';
import { createAnalysisProject } from '../docs/js/core/project.js';
import { createPracticePassage } from '../docs/js/core/practice-passages.js';
import { COMMON_NAMESPACE_IRIS, ODA, createOdaProjectIris } from '../docs/js/core/oda-rdf.js';
import { addAnalysisArtifact, createAnalysisPortfolio } from '../docs/js/core/project-portfolio.js';

test('project portfolios persist multiple artifacts and their active selection', async () => {
  const indexedDBRef = new IDBFactory();
  const passage = createPracticePassage('grc');
  const first = createAnalysisProject({ id: 'one', name: 'One', passage });
  const second = createAnalysisProject({ id: 'two', name: 'Two', passage });
  let repository = await openAnalysisRepository({ indexedDBRef });
  const portfolio = addAnalysisArtifact(createAnalysisPortfolio({ projectId: 'shared', label: 'Shared', analysis: first }), second);
  await repository.savePortfolio(portfolio);
  repository.close();
  repository = await openAnalysisRepository({ indexedDBRef });
  const restored = await repository.getPortfolio('shared');
  expect(restored.project.activeArtifactId).toBe('two');
  expect(restored.artifacts.map(item => item.artifactId)).toEqual(['one', 'two']);
  await repository.deletePortfolio('shared');
  expect(await repository.getPortfolio('shared')).toBeNull();
  repository.close();
});

test('projects survive closing and reopening an IndexedDB connection', async () => {
  const indexedDBRef = new IDBFactory();
  let repository = await openAnalysisRepository({ indexedDBRef });
  const project = createAnalysisProject({ id: 'one', name: 'Persisted', passage: createPracticePassage('hbo') });
  await repository.save(project);
  repository.close();
  repository = await openAnalysisRepository({ indexedDBRef });
  expect(await repository.get('one')).toEqual(project);
  expect(await repository.list()).toHaveLength(1);
  await repository.delete('one');
  expect(await repository.get('one')).toBeNull();
  repository.close();
});

test('invalid documents cannot overwrite a valid saved project', async () => {
  const repository = await openAnalysisRepository({ indexedDBRef: new IDBFactory() });
  const project = createAnalysisProject({ id: 'one', name: 'Original', passage: createPracticePassage() });
  await repository.save(project);
  await expect(repository.save({ ...project, schemaVersion: 0 })).rejects.toThrow();
  expect((await repository.get('one')).name).toBe('Original');
  repository.close();
});

test('passage equality never conflicts because record identity is independent', async () => {
  const repository = await openAnalysisRepository({ indexedDBRef: new IDBFactory() });
  const passage = createPracticePassage('grc');
  const first = createAnalysisProject({ id: 'analysis-one', name: 'First reading', passage });
  const second = createAnalysisProject({ id: 'analysis-two', name: 'Second reading', passage });
  await repository.save(first);
  await repository.save(second);
  expect(await repository.list()).toHaveLength(2);
  expect(await repository.get('analysis-one')).toEqual(first);
  expect(await repository.get('analysis-two')).toEqual(second);
  repository.close();
});

test('repository exposes a named ODA RDF dataset without changing legacy records', async () => {
  const repository = await openAnalysisRepository({ indexedDBRef: new IDBFactory() });
  const project = createAnalysisProject({ id: 'analysis/one', name: 'RDF reading', passage: createPracticePassage('grc') });
  await repository.save(project);
  const dataset = await repository.getDataset(project.id);
  const iris = createOdaProjectIris(project.id);
  expect(dataset.graph.value).toBe(iris.graph);
  expect(dataset.quads.some(item => item.subject.value === iris.document
    && item.predicate.value === COMMON_NAMESPACE_IRIS.rdf.type && item.object.value === ODA.AnalysisDocument)).toBe(true);
  expect(await repository.get(project.id)).toEqual(project);
  repository.close();
});

test('unavailable IndexedDB rejects explicitly', async () => {
  await expect(openAnalysisRepository({ indexedDBRef: null })).rejects.toThrow(/not available/);
});
