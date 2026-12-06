import { styles } from '../styles';

export default function Login({
  authMode,
  email,
  handleAuthSubmit,
  loading,
  name,
  password,
  setAuthMode,
  setEmail,
  setName,
  setNotice,
  setPassword,
}) {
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
              {loading
                ? 'İşleniyor...'
                : authMode === 'login'
                ? 'Giriş Yap'
                : 'Kaydı Tamamla'}
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
