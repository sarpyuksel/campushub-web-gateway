import {
  formatCategory,
  getEventCategories,
  formatConfidence,
  formatDateTime,
  isUpcomingEvent,
} from '../utils/api';
import { styles } from '../styles/theme';

export default function EventDetail({
  selectedEvent,
  myRegs,
  getClubName,
  getOccupancyInfo,
  onBackHome,
  onRegisterEvent,
  onCancelRegistration,
  actionLoading,
}) {
  if (!selectedEvent) {
    return (
      <section style={styles.card}>
        <div style={styles.backRow}>
          <button type="button" style={styles.secondaryBtn} onClick={onBackHome}>
            ← Ana Sayfaya Dön
          </button>
        </div>
        <p style={styles.emptyText}>Etkinlik detayı bulunamadı.</p>
      </section>
    );
  }

  // Yalnızca aktif (REGISTERED) kaydı kontrol et; geçmiş CANCELLED kayıtları gösterme
  const activeReg = myRegs.find(
    (r) => Number(r.eventId) === Number(selectedEvent.id) && r.status === 'REGISTERED'
  );

  const occ = getOccupancyInfo(selectedEvent);
  const upcoming = isUpcomingEvent(selectedEvent);
  const categories = getEventCategories(selectedEvent);
  const confidenceText = formatConfidence(
    selectedEvent.categoryConfidence ?? selectedEvent.confidence
  );

  return (
    <section style={styles.card}>
      <div style={styles.backRow}>
        <button type="button" style={styles.secondaryBtn} onClick={onBackHome}>
          ← Ana Sayfaya Dön
        </button>
      </div>

      <div style={styles.badgeRow}>
        <h1 style={styles.detailTitle}>{selectedEvent.title}</h1>
        {categories.length > 0 ? (
          categories.map((cat, idx) => (
            <span key={`${selectedEvent.id}-cat-${cat}-${idx}`} style={styles.categoryBadge}>
              {formatCategory(cat)}
              {idx === 0 && confidenceText ? ` (${confidenceText})` : ''}
            </span>
          ))
        ) : (
          <span style={styles.neutralTag}>Genel</span>
        )}
      </div>

      <p style={styles.pageSubtitle}>
        {selectedEvent.description || 'Bu etkinlik için açıklama girilmemiş.'}
      </p>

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
          <div style={styles.statLabel}>Kapasite ve Doluluk</div>
          <div style={styles.detailBoxValue}>
            {occ.current} / {occ.capacity} kişi dolu
          </div>
          <div
            style={{
              ...styles.detailSubValue,
              color: occ.isFull ? '#b45309' : '#15803d',
            }}
          >
            {occ.isFull ? 'Kontenjan dolu' : `${occ.remaining} kişilik yer açık`}
          </div>
        </div>
      </div>

      <div style={styles.regActionBox}>
        <div style={{ ...styles.capacityHint, color: '#475569' }}>
          {!upcoming
            ? 'Bu etkinliğin tarihi geçtiği için kayıt işlemleri kapalıdır.'
            : occ.isFull && !activeReg
            ? `Kontenjan dolu (${occ.current}/${occ.capacity} kişi).`
            : `Katılım durumu: ${occ.current}/${occ.capacity} kişi dolu, ${occ.remaining} yer müsait.`}
        </div>

        {activeReg ? (
          <button
            type="button"
            style={styles.dangerBtn}
            disabled={actionLoading}
            onClick={() => onCancelRegistration(activeReg.registrationId, selectedEvent.id)}
          >
            {actionLoading ? 'İşleniyor...' : 'Kaydı İptal Et'}
          </button>
        ) : !upcoming ? (
          <button type="button" style={styles.secondaryBtn} disabled>
            Etkinlik Süresi Doldu
          </button>
        ) : occ.isFull ? (
          <button type="button" style={styles.secondaryBtn} disabled>
            Kontenjan Dolu
          </button>
        ) : (
          <button
            type="button"
            style={styles.primaryBtn}
            disabled={actionLoading}
            onClick={() => onRegisterEvent(selectedEvent)}
          >
            {actionLoading ? 'İşleniyor...' : 'Etkinliğe Kayıt Ol'}
          </button>
        )}
      </div>
    </section>
  );
}