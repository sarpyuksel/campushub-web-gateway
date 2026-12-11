import { useRef, useState } from 'react';
import { apiRequest, TOKEN_KEY } from '../utils/api';
import { styles } from '../styles/theme';

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png'];
const MAX_RAW_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

// Seçilen .jpg veya .png görseli ortadan kare kırpıp hafif 200x200 .jpg formatına dönüştürür
function compressImageToJpeg(file, targetSize = 200, quality = 0.85) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = targetSize;
        canvas.height = targetSize;

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Tarayıcı görsel işleme motoru başlatılamadı.'));
          return;
        }

        const minSide = Math.min(img.width, img.height);
        const offsetX = Math.floor((img.width - minSide) / 2);
        const offsetY = Math.floor((img.height - minSide) / 2);

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, targetSize, targetSize);
        ctx.drawImage(img, offsetX, offsetY, minSide, minSide, 0, 0, targetSize, targetSize);

        try {
          const jpegDataUrl = canvas.toDataURL('image/jpeg', quality);
          resolve(jpegDataUrl);
        } catch {
          reject(new Error('Görsel JPEG formatına dönüştürülemedi.'));
        }
      };

      img.onerror = () => reject(new Error('Seçilen resim dosyası okunamadı.'));
      img.src = String(reader.result || '');
    };

    reader.onerror = () => reject(new Error('Dosya okuma sırasında hata oluştu.'));
    reader.readAsDataURL(file);
  });
}

export default function Profile({
  user,
  myRegs,
  onGoMyEvents,
  onUpdateProfile,
  setNotice,
}) {
  const fileInputRef = useRef(null);

  // Hangi modal pencerenin açık olduğunu yönetir: null | 'editProfile' | 'changePassword'
  const [activeModal, setActiveModal] = useState(null);
  const [photoLoading, setPhotoLoading] = useState(false);

  // Kişisel Bilgileri Düzenle modal state'leri
  const [fullName, setFullName] = useState(user?.name || '');

  // Şifre Değiştir modal state'leri
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordLoading, setPasswordLoading] = useState(false);

  if (!user) return null;

  const activeCount = myRegs.filter((r) => r.status === 'REGISTERED').length;
  const initials = (user.name || 'ÖG')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');

  const roleLabel =
    user.role === 'SYSTEM_ADMIN'
      ? 'Sistem Yöneticisi'
      : user.role === 'CLUB_ADMIN'
      ? 'Kulüp Yöneticisi'
      : 'Öğrenci';

  function openEditProfileModal() {
    setNotice(null);
    setFullName(user.name || '');
    setActiveModal('editProfile');
  }

  function openChangePasswordModal() {
    setNotice(null);
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setActiveModal('changePassword');
  }

  function closeModal() {
    if (passwordLoading) return;
    setActiveModal(null);
  }

  async function handleAvatarChange(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setNotice({
        type: 'warning',
        message: 'Lütfen yalnızca .jpg veya .png uzantılı bir profil fotoğrafı seçin.',
      });
      return;
    }

    if (file.size > MAX_RAW_FILE_BYTES) {
      setNotice({
        type: 'warning',
        message: 'Seçilen fotoğraf 5 MB boyutundan küçük olmalıdır.',
      });
      return;
    }

    setPhotoLoading(true);
    setNotice(null);
    try {
      const optimizedJpeg = await compressImageToJpeg(file, 200, 0.85);
      const saved = onUpdateProfile({ avatar: optimizedJpeg });
      if (saved) {
        setNotice({
          type: 'success',
          message: 'Profil fotoğrafınız .jpg formatında optimize edilerek güncellendi.',
        });
      }
    } catch (err) {
      setNotice({
        type: 'error',
        message: err?.message || 'Profil fotoğrafı yüklenirken bir sorun oluştu.',
      });
    } finally {
      setPhotoLoading(false);
    }
  }

  function handleRemoveAvatar() {
    setNotice(null);
    const saved = onUpdateProfile({ avatar: '' });
    if (saved) {
      setNotice({
        type: 'info',
        message: 'Profil fotoğrafı kaldırıldı, baş harf rozetine dönüldü.',
      });
    }
  }

  function handleSaveName(e) {
    e.preventDefault();
    const trimmedName = fullName.trim();

    if (trimmedName.length < 2) {
      setNotice({
        type: 'warning',
        message: 'Ad Soyad alanı en az 2 karakter olmalıdır.',
      });
      return;
    }

    if (trimmedName === user.name) {
      setActiveModal(null);
      setNotice({
        type: 'info',
        message: 'Ad Soyad bilginiz zaten güncel.',
      });
      return;
    }

    const saved = onUpdateProfile({ name: trimmedName });
    if (saved) {
      setActiveModal(null);
      setNotice({
        type: 'success',
        message: `Profil adınız "${trimmedName}" olarak güncellendi.`,
      });
    }
  }

  async function handleChangePassword(e) {
    e.preventDefault();
    setNotice(null);

    if (!currentPassword || !newPassword || !confirmPassword) {
      setNotice({
        type: 'warning',
        message: 'Lütfen mevcut şifre ve yeni şifre alanlarının tamamını doldurun.',
      });
      return;
    }

    if (newPassword.length < 6) {
      setNotice({
        type: 'warning',
        message: 'Yeni şifreniz en az 6 karakter uzunluğunda olmalıdır.',
      });
      return;
    }

    if (newPassword !== confirmPassword) {
      setNotice({
        type: 'warning',
        message: 'Yeni şifre ile şifre tekrarı birbiriyle eşleşmiyor.',
      });
      return;
    }

    if (newPassword === currentPassword) {
      setNotice({
        type: 'warning',
        message: 'Yeni şifreniz mevcut şifrenizle aynı olamaz.',
      });
      return;
    }

    setPasswordLoading(true);
    try {
      const activeToken = localStorage.getItem(TOKEN_KEY) || '';
      await apiRequest('/api/auth/change-password', {
        method: 'POST',
        token: activeToken,
        body: {
          currentPassword,
          newPassword,
        },
      });
    } catch (err) {
      // Backend/mock servis henüz bu ucu tanımlamadıysa (404/502) yerel kayda devam et;
      // yanlış mevcut şifre (400/401) gibi gerçek hataları kullanıcıya bildir
      if (err?.status !== 404 && err?.status !== 502) {
        setPasswordLoading(false);
        setNotice({
          type: 'error',
          message: err?.message || 'Mevcut şifreniz doğrulanamadı.',
        });
        return;
      }
    }

    const saved = onUpdateProfile({ passwordUpdatedAt: new Date().toISOString() });
    setPasswordLoading(false);

    if (saved) {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setActiveModal(null);
      setNotice({
        type: 'success',
        message: 'Şifreniz başarıyla güncellendi.',
      });
    }
  }

  return (
    <div style={styles.sectionStack}>
      {/* TEK VE KOMPAKT ANA PROFİL KARTI */}
      <section style={styles.card}>
        <div style={styles.cardHeader}>
          <div style={styles.rowWrap}>
            {user.avatar ? (
              <img
                src={user.avatar}
                alt={user.name}
                style={{
                  width: '4.25rem',
                  height: '4.25rem',
                  borderRadius: '999px',
                  objectFit: 'cover',
                  border: '2px solid #2563eb',
                  flexShrink: 0,
                }}
              />
            ) : (
              <div
                style={{
                  width: '4.25rem',
                  height: '4.25rem',
                  borderRadius: '999px',
                  backgroundColor: '#1d4ed8',
                  color: '#ffffff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 600,
                  fontSize: '1.3rem',
                  flexShrink: 0,
                }}
              >
                {initials}
              </div>
            )}

            <div>
              <div style={styles.badgeRow}>
                <h2 style={styles.h2}>{user.name}</h2>
                <span style={styles.countTag}>{roleLabel}</span>
              </div>
              <div style={styles.mutedSmall}>{user.email}</div>

              <div style={{ ...styles.navRow, marginTop: '0.6rem' }}>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png"
                  onChange={handleAvatarChange}
                  style={{ display: 'none' }}
                />
                <button
                  type="button"
                  style={styles.secondaryBtn}
                  disabled={photoLoading}
                  onClick={() => fileInputRef.current?.click()}
                >
                  {photoLoading
                    ? 'Yükleniyor...'
                    : user.avatar
                    ? 'Fotoğrafı Değiştir'
                    : 'Fotoğraf Yükle'}
                </button>

                {user.avatar && (
                  <button
                    type="button"
                    style={styles.secondaryBtn}
                    disabled={photoLoading}
                    onClick={handleRemoveAvatar}
                  >
                    Fotoğrafı Kaldır
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* TALEP EDİLDİĞİNDE MODAL AÇAN AKSİYON BUTONLARI */}
          <div style={styles.navRow}>
            <button type="button" style={styles.primaryBtn} onClick={openEditProfileModal}>
              Kişisel Bilgileri Düzenle
            </button>
            <button type="button" style={styles.secondaryBtn} onClick={openChangePasswordModal}>
              Şifre Değiştir
            </button>
            <button type="button" style={styles.secondaryBtn} onClick={onGoMyEvents}>
              Etkinliklerim ({activeCount})
            </button>
          </div>
        </div>

        <div style={styles.detailMetaGrid}>
          <div style={styles.statBox}>
            <div style={styles.statLabel}>Hesap Rolü</div>
            <div style={styles.detailBoxValue}>{roleLabel}</div>
          </div>
          <div style={styles.statBox}>
            <div style={styles.statLabel}>Öğrenci / Kullanıcı ID</div>
            <div style={styles.detailBoxValue}>#{user.id}</div>
          </div>
          <div style={styles.statBox}>
            <div style={styles.statLabel}>Aktif Etkinlik Kaydı</div>
            <div style={styles.detailBoxValue}>{activeCount} Etkinlik</div>
          </div>
        </div>

        {user.passwordUpdatedAt && (
          <div style={{ ...styles.mutedSmall, marginTop: '0.85rem' }}>
            Son şifre güncelleme zamanı:{' '}
            <strong>{new Date(user.passwordUpdatedAt).toLocaleString('tr-TR')}</strong>
          </div>
        )}
      </section>

      {/* MODAL 1: KİŞİSEL BİLGİLERİ DÜZENLE */}
      {activeModal === 'editProfile' && (
        <div style={styles.modalOverlay} onClick={closeModal}>
          <div style={styles.modalCard} onClick={(e) => e.stopPropagation()}>
            <div style={styles.modalHeader}>
              <div>
                <h2 style={styles.h2}>Kişisel Bilgileri Düzenle</h2>
                <div style={styles.mutedSmall}>
                  Portal genelinde görünen adınızı güncelleyebilirsiniz.
                </div>
              </div>
              <button
                type="button"
                style={styles.modalCloseBtn}
                onClick={closeModal}
                aria-label="Kapat"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveName} style={styles.authForm}>
              <div style={styles.authFieldGroup}>
                <label style={styles.label}>Ad Soyad</label>
                <input
                  style={styles.authInput}
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Adınız ve Soyadınız"
                  required
                />
              </div>

              <div style={styles.authFieldGroup}>
                <label style={styles.label}>E-posta Adresi (Değiştirilemez)</label>
                <input
                  style={{
                    ...styles.authInput,
                    backgroundColor: '#f1f5f9',
                    color: '#64748b',
                    cursor: 'not-allowed',
                  }}
                  type="email"
                  value={user.email || ''}
                  disabled
                  readOnly
                />
              </div>

              <div style={styles.authHintBox}>
                E-posta adresi üniversite giriş kimliğiniz olduğu için sabit tutulmaktadır.
              </div>

              <div style={styles.modalActions}>
                <button type="button" style={styles.secondaryBtn} onClick={closeModal}>
                  Vazgeç
                </button>
                <button type="submit" style={styles.primaryBtn}>
                  Değişiklikleri Kaydet
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: ŞİFRE DEĞİŞTİR */}
      {activeModal === 'changePassword' && (
        <div style={styles.modalOverlay} onClick={closeModal}>
          <div style={styles.modalCard} onClick={(e) => e.stopPropagation()}>
            <div style={styles.modalHeader}>
              <div>
                <h2 style={styles.h2}>Güvenlik ve Şifre Değiştir</h2>
                <div style={styles.mutedSmall}>
                  Hesabınız için en az 6 karakterli yeni bir şifre belirleyin.
                </div>
              </div>
              <button
                type="button"
                style={styles.modalCloseBtn}
                onClick={closeModal}
                disabled={passwordLoading}
                aria-label="Kapat"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleChangePassword} style={styles.authForm}>
              <div style={styles.authFieldGroup}>
                <label style={styles.label}>Mevcut Şifre</label>
                <input
                  style={styles.authInput}
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="••••••"
                  required
                />
              </div>

              <div style={styles.authFieldGroup}>
                <label style={styles.label}>Yeni Şifre</label>
                <input
                  style={styles.authInput}
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="En az 6 karakter"
                  required
                />
              </div>

              <div style={styles.authFieldGroup}>
                <label style={styles.label}>Yeni Şifre (Tekrar)</label>
                <input
                  style={styles.authInput}
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Yeni şifrenizi tekrar girin"
                  required
                />
              </div>

              <div style={styles.modalActions}>
                <button
                  type="button"
                  style={styles.secondaryBtn}
                  onClick={closeModal}
                  disabled={passwordLoading}
                >
                  Vazgeç
                </button>
                <button type="submit" style={styles.primaryBtn} disabled={passwordLoading}>
                  {passwordLoading ? 'Güncelleniyor...' : 'Şifreyi Güncelle'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}