import { signOut, type User } from 'firebase/auth';
import { auth } from '../lib/firebase';
import { SITES } from '../lib/sites';
import type { FeedState } from '../hooks/useArticles';

interface Props { user: User; feed: FeedState }

const FEED_LABEL: Record<FeedState, string> = {
  connecting: '連線中', live: '即時同步中', offline: '離線，顯示的是暫存資料', denied: '沒有權限', error: '同步中斷',
};

export function TopBar({ user, feed }: Props) {
  return (
    <header className="topbar">
      <h1 className="brand">審稿後台 <small>{SITES.length} 個網站</small></h1>
      <p className={`feed feed-${feed}`} role="status"><span className="feed-dot" aria-hidden="true" />{FEED_LABEL[feed]}</p>
      <div className="account">
        <span className="account-email">{user.email}</span>
        <button className="btn btn-quiet" onClick={() => signOut(auth)}>登出</button>
      </div>
    </header>
  );
}
