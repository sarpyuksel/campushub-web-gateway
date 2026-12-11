import { useState } from 'react';
import { apiRequest, TOKEN_KEY, USER_KEY } from '../utils/api';
import { styles } from '../styles/theme';

export default function Login({ onLoginSuccess, setNotice, onError }) {
  const [authMode, setAuthMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('test@campus.edu');
  const [password, setPassword] = useState('123456');
  const [loading, setLoading] = useState(false);

  async function handleAuthSubmit(e) {
    e.preventDefault();
    setLoading(true);
    setNotice(null);
    try {
      if (authMode === 'register') {
        await apiRequest('/api/auth/register', {
          method: 'POST',
          body: { name: name.trim(), email: email.trim(), password },
        });
        setAuthMode('login');
        setNotice({
          type: 'success',
          message: 'Kayıt işleminiz tamamlandı. Şimdi giriş yapabilirsiniz.',
        });
        return;
      }

      const loginRes = await apiRequest('/api/auth/login', {
        method: 'POST',
        body: { email: email.trim(), password },
      });

      const activeToken = loginRes.token;
      const me = await apiRequest('/api/auth/me', { token: activeToken });

      const userObj = {
        id: me.id ?? loginRes.userId,
        name: me.name || 'Öğrenci',
        email: me.email || email.trim(),
        role: me.role,
      };

      localStorage.setItem(TOKEN_KEY, activeToken);
      localStorage.setItem(USER_KEY, JSON.stringify(userObj));
      onLoginSuccess(activeToken, userObj);
    } catch (err) {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
      onError(err);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={styles.authFullGrid}>
      <section style={styles.authHeroCard}>
        <div>
          <div style={styles.authBadge}>Kampüs Etkinlik & Kulüp Platformu</div>
          <h1 style={styles.authHeroTitle}>Kulüpleri keşfet, etkinliklere katıl, canlı akışı izle.</h1>
          <p style={styles.authHeroDesc}>
            Üniversite kulüplerinin duyurularını tek ekranda takip edin, yaklaşan etkinliklerin doluluk
            durumunu görün ve anlık kayıt/etkileşim hareketlerini canlı panelden izleyin.
          </p>
        </div>

        <div style={styles.authHighlightGrid}>
          <div style={styles.statBox}>
            <div style={styles.statLabel}>Kulüp & Etkinlik</div>
            <div style={styles.detailBoxValue}>Anlık Liste & Filtre</div>
          </div>
          <div style={styles.statBox}>
            <div style={styles.statLabel}>Kontenjan Takibi</div>
            <div style={styles.detailBoxValue}>Net Doluluk Bilgisi</div>
          </div>
          <div style={styles.statBox}>
            <div style={styles.statLabel}>Canlı Panel</div>
            <div style={styles.detailBoxValue}>Gerçek Zamanlı Akış</div>
          </div>
        </div>
      </section>

      <section style={styles.authFormCard}>
        <div>
          <h2 style={styles.authFormTitle}>
            {authMode === 'login' ? 'Öğrenci Hesabına Giriş Yap' : 'Yeni Öğrenci Hesabı Oluştur'}
          </h2>
          <p style={styles.authFormSubtitle}>
            Devam etmek için öğrenci hesabınızla giriş yapın veya yeni hesap oluşturun.
          </p>

          <div style={styles.authTabRow}>
            <button
              type="button"
              style={authMode === 'login' ? styles.primaryBtn : styles.secondaryBtn}
              onClick={() => {
                setAuthMode('login');
                setNotice(null);
              }}
            >
              Giriş Yap
            </button>
            <button
              type="button"
              style={authMode === 'register' ? styles.primaryBtn : styles.secondaryBtn}
              onClick={() => {
                setAuthMode('register');
                setNotice(null);
              }}
            >
              Kayıt Ol
            </button>
          </div>

          <form onSubmit={handleAuthSubmit} style={styles.authForm}>
            {authMode === 'register' && (
              <div style={styles.authFieldGroup}>
                <label style={styles.label}>Ad Soyad</label>
                <input
                  style={styles.authInput}
                  type="text"
                  placeholder="Örn: Ayşe Demir"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>
            )}

            <div style={styles.authFieldGroup}>
              <label style={styles.label}>E-posta Adresi</label>
              <input
                style={styles.authInput}
                type="email"
                placeholder="ornek@universite.edu.tr"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div style={styles.authFieldGroup}>
              <label style={styles.label}>Şifre</label>
              <input
                style={styles.authInput}
                type="password"
                placeholder="Şifrenizi girin"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            <button type="submit" style={styles.primaryBtn} disabled={loading}>
              {loading ? 'İşleniyor...' : authMode === 'login' ? 'Giriş Yap' : 'Kaydı Tamamla'}
            </button>
          </form>
        </div>

        <div style={styles.authHintBox}>
          Test hesabı bilgileri: <strong>test@campus.edu</strong> / <strong>123456</strong>
        </div>
      </section>
    </div>
  );
}