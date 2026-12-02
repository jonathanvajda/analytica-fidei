import { createAnalysisProject } from '../docs/js/core/project.js';
import { createPracticePassage } from '../docs/js/core/practice-passages.js';
import { activateAnalysisArtifact, addAnalysisArtifact, createAnalysisPortfolio,
  exportAnalysisPortfolio, fingerprintAnalysisPayload, planLegacyAnalysisMigration,
  restoreAnalysisPortfolio, updateAnalysisArtifact } from '../docs/js/core/project-portfolio.js';

const now = () => '2026-12-01T12:00:00.000Z';

test('one project owns independent analyses of the same passage and remembers the active one', () => {
  const passage = createPracticePassage('grc');
  const first = createAnalysisProject({ id: 'analysis-one', name: 'First reading', passage });
  const second = createAnalysisProject({ id: 'analysis-two', name: 'Second reading', passage });
  let portfolio = createAnalysisPortfolio({ projectId: 'project-one', label: 'Shared passage', analysis: first, now });
  portfolio = addAnalysisArtifact(portfolio, second, { now });
  portfolio = updateAnalysisArtifact(portfolio, { ...second, name: 'Independently edited second reading' }, { now });
  portfolio = activateAnalysisArtifact(portfolio, 'analysis-one', { now });

  expect(portfolio.project.activeArtifactId).toBe('analysis-one');
  expect(portfolio.artifacts.map(item => item.artifactId)).toEqual(['analysis-one', 'analysis-two']);
  expect(portfolio.artifacts[0].payload.name).toBe('First reading');
  expect(portfolio.artifacts[1].payload.name).toBe('Independently edited second reading');
  expect(portfolio.artifacts[0].payload.passage).toEqual(portfolio.artifacts[1].payload.passage);
});

test('portable project export round-trips stable project and artifact identities', () => {
  const first = createAnalysisProject({ id: 'one', name: 'One', passage: createPracticePassage() });
  const second = createAnalysisProject({ id: 'two', name: 'Two', passage: first.passage });
  const portfolio = addAnalysisArtifact(createAnalysisPortfolio({ projectId: 'project', label: 'Portfolio', analysis: first, now }), second, { now });
  const exported = exportAnalysisPortfolio(portfolio);
  expect(restoreAnalysisPortfolio(JSON.parse(JSON.stringify(exported)))).toEqual(portfolio);
  expect(exported.project.activeArtifactId).toBe('two');
  expect(() => restoreAnalysisPortfolio({ ...exported, artifacts: [exported.artifacts[0], exported.artifacts[0]] })).toThrow(/unique/);
});

test('legacy migration copies and verifies valid records without mutating input', () => {
  const legacy = [createAnalysisProject({ id: 'legacy', name: 'Legacy', passage: createPracticePassage() })];
  const original = structuredClone(legacy);
  const { portfolios, report } = planLegacyAnalysisMigration(legacy, [], { now });
  expect(report).toMatchObject({ migrated: 1, skipped: 0, failed: 0 });
  expect(legacy).toEqual(original);
  expect(portfolios[0].artifacts[0].provenance.verifiedFingerprint).toBe(fingerprintAnalysisPayload(legacy[0]));
  expect(planLegacyAnalysisMigration(legacy, portfolios, { now }).report.skipped).toBe(1);
});
