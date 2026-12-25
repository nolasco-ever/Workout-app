import { paths } from '../firebase/paths';
import { Id } from '../models';
import type { HealthImportRecord } from '../engine/healthImport';
import { listDocs, removeDoc, writeDocs } from './base';

/** What was decided about each Apple Health workout (B22-19), one document per Health id, so two phones never import the same one twice. */
export const healthImportRepository = {
  list: (uid: Id) => listDocs<HealthImportRecord>(paths.healthImports(uid)),

  /** One commit for a whole Import. */
  saveMany: (uid: Id, records: HealthImportRecord[]) => writeDocs(records.map(r => ({ path: paths.healthImport(uid, r.id), data: r }))),

  remove: (uid: Id, externalId: string) => removeDoc(paths.healthImport(uid, externalId)),
};
