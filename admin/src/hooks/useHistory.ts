import { useEffect, useState } from 'react';
import { collection, onSnapshot, orderBy, query } from 'firebase/firestore';
import type { Article } from '../../../shared/types';
import { db } from '../lib/firebase';

export interface VersionEntry extends Omit<Article, 'id'> { n: number; savedBy: string; savedAt: string }
export interface AuditEntry {
  id: string; action: string; by: string; at: string;
  fromStatus?: string; toStatus?: string; fields?: string[]; version?: number; note?: string | null; publishAt?: string | null;
}

export function useHistory(articleId: string | null): { versions: VersionEntry[]; audit: AuditEntry[] } {
  const [versions, setVersions] = useState<VersionEntry[]>([]);
  const [audit, setAudit] = useState<AuditEntry[]>([]);

  useEffect(() => {
    setVersions([]);
    setAudit([]);
    if (!articleId) return;
    const offV = onSnapshot(query(collection(db, `articles/${articleId}/versions`), orderBy('savedAt', 'desc')), (s) =>
      setVersions(s.docs.map((d) => ({ ...(d.data() as Omit<VersionEntry, 'n'>), n: Number(d.id) }))),
    );
    const offA = onSnapshot(query(collection(db, `articles/${articleId}/audit`), orderBy('at', 'desc')), (s) =>
      setAudit(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AuditEntry, 'id'>) }))),
    );
    return () => { offV(); offA(); };
  }, [articleId]);

  return { versions, audit };
}
