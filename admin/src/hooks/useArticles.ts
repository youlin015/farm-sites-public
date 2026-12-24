import { useEffect, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import type { Article } from '../../../shared/types';
import { db } from '../lib/firebase';

export type FeedState = 'connecting' | 'live' | 'offline' | 'denied' | 'error';

/** Live feed of every article across all sites. Volume is small, so one listener covers all sites and statuses. */
export function useArticles(): { articles: Article[]; state: FeedState } {
  const [articles, setArticles] = useState<Article[]>([]);
  const [state, setState] = useState<FeedState>('connecting');

  useEffect(() => {
    return onSnapshot(
      collection(db, 'articles'),
      { includeMetadataChanges: true },
      (snap) => {
        setArticles(
          snap.docs
            .map((d) => ({ id: d.id, ...d.data() }) as Article)
            .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
        );
        setState(snap.metadata.fromCache ? 'offline' : 'live');
      },
      (err) => setState(err.code === 'permission-denied' ? 'denied' : 'error'),
    );
  }, []);

  return { articles, state };
}
