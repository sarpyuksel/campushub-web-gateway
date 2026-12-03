import { styles } from '../styles';
import { formatCategory, getEventCategories, formatRegStatus, formatDateTime } from '../utils/format';

export default function EventDetail({
  actionLoading,
  getClubName,
  handleCancelRegistration,
  handleRegisterEvent,
  myRegs,
  navigateTo,
  selectedEvent,
}) {
  // Aktif kayit varsa o; yoksa bu etkinlikteki en son (iptal edilmis) kayit
  const regsForEvent = myRegs.filter((r) => Number(r.eventId) === Number(selectedEvent.id));
  const existing =
    regsForEvent.find((r) => r.status === 'REGISTERED') ?? regsForEvent[regsForEvent.length - 1];

  return (
    <div style={styles.card}>
      <div style={styles.backRow}>
        <button style={styles.secondaryBtn} onClick={() => navigateTo('home')}>
          ← Ana Sayfaya Dön
        </button>
      </div>

      <div style={styles.badgeRow}>
        <h1 style={styles.detailTitle}>{selectedEvent.title}</h1>
        {getEventCategories(selectedEvent).map((cat) => (
          <span key={cat} style={styles.neutralTag}>
            {formatCategory(cat)}
          </span>
        ))}
      </div>

      <p style={styles.pageSubtitle}>{selectedEvent.description}</p>

      <div style={styles.detailMetaGrid}>
        <div style={styles.statBox}>
          <div style={styles.statLabel}>Düzenleyen Kulüp</div>
          <div style={styles.detailBoxValue}>{getClubName(selectedEvent.clubId)}</div>
        </div>
        <div style={styles.statBox}>
          <div style={styles.statLabel}>Tarih ve Saat</div>
          <div style={styles.detailBoxValue}>{formatDateTime(selectedEvent.startTime)}</div>
        </div>
        <div style={styles.statBox}>
          <div style={styles.statLabel}>Kapasite</div>
          <div style={styles.detailBoxValue}>{selectedEvent.capacity ?? '-'} kişi</div>
        </div>
      </div>

      {existing?.status === 'REGISTERED' ? (
        <div style={styles.regActionBox}>
          <div style={styles.statusLine}>
            <strong>Kayıt Durumu:</strong>{' '}
            <span style={styles.successBadge}>{formatRegStatus(existing.status)}</span>
          </div>
          <button
            style={styles.dangerBtn}
            disabled={actionLoading}
            onClick={() => handleCancelRegistration(existing.registrationId)}
          >
            {actionLoading ? 'İşleniyor...' : 'Kaydı İptal Et'}
          </button>
        </div>
      ) : (
        <div style={styles.regActionBox}>
          <div style={styles.statusLine}>
            <strong>Kayıt Durumu:</strong>{' '}
            {existing?.status === 'CANCELLED' ? (
              <span style={styles.fullBadge}>{formatRegStatus(existing.status)}</span>
            ) : (
              'Henüz bu etkinliğe kayıtlı değilsiniz.'
            )}
          </div>
          <div style={styles.capacityHint}>
            Kontenjan kontrolü kayıt sırasında Registration Service tarafından yapılır.
          </div>
          <button
            style={styles.primaryBtn}
            disabled={actionLoading}
            onClick={() => handleRegisterEvent(selectedEvent)}
          >
            {actionLoading
              ? 'Kaydediliyor...'
              : existing?.status === 'CANCELLED'
              ? 'Tekrar Kayıt Ol'
              : 'Etkinliğe Kayıt Ol'}
          </button>
        </div>
      )}
    </div>
  );
}
