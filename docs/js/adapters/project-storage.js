import { openIndexedDbStore, resolveIdbRequest, runObjectStoreTransaction } from '../vendor/indexeddb/indexeddb-adapter.js';
import { restoreAnalysisProject } from '../core/project.js';
import { projectAnalysisToOdaDataset } from '../core/oda-rdf.js';
import { normalizeEditionCorpus } from '../core/editions.js';
import { createAnalysisPortfolio, exportAnalysisPortfolio, planLegacyAnalysisMigration,
  restoreAnalysisPortfolio, updateAnalysisArtifact } from '../core/project-portfolio.js';

/** Open a local project repository. Inject IndexedDB in headless tests. */
export async function openAnalysisRepository({ indexedDBRef = globalThis.indexedDB } = {}) {
  const db = await openIndexedDbStore({ name: 'discourse-analysis', version: 3,
    stores: [{ name: 'projects', options: { keyPath: 'id' } }, { name: 'editions' },
      { name: 'portfolioProjects', options: { keyPath: 'projectId' } },
      { name: 'artifacts', options: { keyPath: 'artifactId' }, indexes: [{ name: 'projectId', keyPath: 'projectId' }] }] }, { indexedDBRef });
  db.onversionchange = () => db.close();
  const transact = (mode, operation) => runObjectStoreTransaction(db, 'projects', mode, operation);
  const portfolioTransaction = (mode, operation) => runObjectStoreTransaction(db,
    ['portfolioProjects', 'artifacts'], mode, operation);
  const listPortfolios = () => portfolioTransaction('readonly', async stores => {
    const [projects, artifacts] = await Promise.all([resolveIdbRequest(stores.portfolioProjects.getAll()),
      resolveIdbRequest(stores.artifacts.getAll())]);
    return projects.map(project => restoreAnalysisPortfolio({ kind: 'analytica-fidei-project', schemaVersion: 1,
      project, artifacts: artifacts.filter(item => item.projectId === project.projectId) }));
  });
  const savePortfolio = async input => {
    const portfolio = exportAnalysisPortfolio(input);
    await portfolioTransaction('readwrite', async stores => {
      await resolveIdbRequest(stores.portfolioProjects.put(portfolio.project));
      const previous = await resolveIdbRequest(stores.artifacts.index('projectId').getAll(portfolio.project.projectId));
      const retained = new Set(portfolio.artifacts.map(item => item.artifactId));
      for (const artifact of previous.filter(item => !retained.has(item.artifactId))) await resolveIdbRequest(stores.artifacts.delete(artifact.artifactId));
      for (const artifact of portfolio.artifacts) await resolveIdbRequest(stores.artifacts.put(artifact));
    });
    return portfolio;
  };
  const getPortfolio = async projectId => {
    const [record, artifacts] = await portfolioTransaction('readonly', async stores => Promise.all([
      resolveIdbRequest(stores.portfolioProjects.get(projectId)),
      resolveIdbRequest(stores.artifacts.index('projectId').getAll(projectId)),
    ]));
    return record ? restoreAnalysisPortfolio({ kind: 'analytica-fidei-project', schemaVersion: 1,
      project: record, artifacts }) : null;
  };
  const migrateLegacy = async () => {
    const legacy = await transact('readonly', store => resolveIdbRequest(store.getAll()));
    const existing = await listPortfolios();
    const migration = planLegacyAnalysisMigration(legacy, existing);
    for (const portfolio of migration.portfolios) await savePortfolio(portfolio);
    return migration.report;
  };
  const deletePortfolio = async projectId => {
    await portfolioTransaction('readwrite', async stores => {
      const artifacts = await resolveIdbRequest(stores.artifacts.index('projectId').getAll(projectId));
      for (const artifact of artifacts) await resolveIdbRequest(stores.artifacts.delete(artifact.artifactId));
      await resolveIdbRequest(stores.portfolioProjects.delete(projectId));
    });
  };
  return {
    listPortfolios,
    getPortfolio,
    savePortfolio,
    migrateLegacy,
    deletePortfolio,
    async list() { return (await listPortfolios()).flatMap(item => item.artifacts.map(artifact => artifact.payload)); },
    async get(id) {
      for (const portfolio of await listPortfolios()) {
        const artifact = portfolio.artifacts.find(item => item.artifactId === id);
        if (artifact) return artifact.payload;
      }
      const record = await transact('readonly', store => resolveIdbRequest(store.get(id)));
      return record ? restoreAnalysisProject(record) : null;
    },
    async getDataset(id) {
      const record = await this.get(id);
      return record ? projectAnalysisToOdaDataset(record) : null;
    },
    async save(project) {
      const record = restoreAnalysisProject(project);
      const existing = (await listPortfolios()).find(item => item.artifacts.some(artifact => artifact.artifactId === record.id));
      await savePortfolio(existing ? updateAnalysisArtifact(existing, record)
        : createAnalysisPortfolio({ projectId: `project:${record.id}`, label: record.name, analysis: record }));
    },
    async delete(id) {
      const existing = (await listPortfolios()).find(item => item.artifacts.some(artifact => artifact.artifactId === id));
      if (existing) await deletePortfolio(existing.project.projectId);
      else await transact('readwrite', store => resolveIdbRequest(store.delete(id)));
    },
    async listEditions() { return runObjectStoreTransaction(db, 'editions', 'readonly', store => resolveIdbRequest(store.getAll())); },
    async saveEdition(input) {
      const corpus = normalizeEditionCorpus(input);
      const key = `${corpus.edition.id}@${corpus.edition.source.version}`;
      await runObjectStoreTransaction(db, 'editions', 'readwrite', store => resolveIdbRequest(store.add(corpus, key)));
    },
    close() { db.close(); },
  };
}
