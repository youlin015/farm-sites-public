import { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { auth, googleProvider } from '../lib/firebase';

export function SignIn() {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSignIn() {
    setBusy(true);
    setError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (e) {
      const code = (e as { code?: string }).code;
      setError(code === 'auth/popup-closed-by-user' ? '登入視窗已關閉，再按一次即可重新登入。' : '無法登入，請確認瀏覽器允許彈出視窗後再試一次。');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="signin">
      <div className="signin-box">
        <h1>審稿台</h1>
        <p>使用已授權的 Google 帳號登入，審核與發布各網站的文章。</p>
        <button className="btn btn-primary btn-block" onClick={handleSignIn} disabled={busy}>
          {busy ? '登入中…' : '使用 Google 帳號登入'}
        </button>
        {error && <p className="form-error" role="alert">{error}</p>}
      </div>
    </main>
  );
}
