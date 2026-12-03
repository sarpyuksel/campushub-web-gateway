import {
  formatCategory,
  getEventCategories,
  formatConfidence,
  formatRegStatus,
  formatDateTime,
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
  if (!selectedEvent) return null;

  const occ = getOccupancyInfo(selectedEvent);
  const categories = getEventCategories(selectedEvent);
  const confidenceText = formatConfidence(
    selectedEvent.categoryConfidence ?? selectedEvent.confidence
  );

  // Etkinliğe ait aktif veya iptal edilmiş kaydı kontrol et
  const eventRegs = myRegs.filter((r) => Number(r.eventId) === Number(selectedEvent.id));
  const activeReg = eventRegs.find((r) => r.status === 'REGISTERED');
  const cancelledReg = !activeReg
    ? eventRegs.find((r) => r.status === 'CANCELLED')
    : null;

  return (
    <div style={styles.card}>
      <div style={styles.backRow}>
        <button style={styles.secondaryBtn} onClick={onBackHome}>
          ← Ana Sayfaya Dön
        </button>
      </div>

      <div style={styles.badgeRow}>
        <h1 style={styles.detailTitle}>{selectedEvent.title}</h1>
        {categories.length > 0 ? (
          categories.map((cat, idx) => (
            <span key={`${selectedEvent.id}-detail-cat-${cat}-${idx}`} style={styles.categoryBadge}>
              {formatCategory(cat)}
              {idx === 0 && confidenceText ? ` (${confidenceText})` : ''}
            </span>
          ))
        ) : (
          <span style={styles.neutralTag}>Genel</span>
        )}
        {occ.isFull && <span style={styles.fullBadge}>Kontenjan Dolu</span>}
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
            {occ.isFull ? 'Boş yer kalmadı' : `${occ.remaining} kişilik yer açık`}
          </div>
        </div>
      </div>

      {activeReg ? (
        <div style={styles.regActionBox}>
          <div style={styles.statusLine}>
            <strong>Kayıt Durumu:</strong>{' '}
            <span style={styles.successBadge}>{formatRegStatus(activeReg.status)}</span>
          </div>
          <button
            style={styles.dangerBtn}
            disabled={actionLoading}
            onClick={() => onCancelRegistration(activeReg.registrationId, selectedEvent.id)}
          >
            {actionLoading ? 'İşleniyor...' : 'Kaydı İptal Et'}
          </button>
        </div>
      ) : cancelledReg ? (
        <div style={styles.regActionBox}>
          <div style={styles.statusLine}>
            <strong>Kayıt Durumu:</strong>{' '}
            <span style={styles.cancelledBadge}>{formatRegStatus(cancelledReg.status)}</span>
          </div>
          <div
            style={{
              ...styles.capacityHint,
              color: occ.isFull ? '#b45309' : '#475569',
            }}
          >
            {occ.isFull
              ? `Önceki kaydınız iptal edildi ve kontenjan şu an dolu (${occ.current}/${occ.capacity}).`
              : `Bu etkinlikteki kaydınız iptal edildi. Dilerseniz yeniden kayıt olabilirsiniz (${occ.remaining} yer müsait).`}
          </div>
          <button
            style={styles.primaryBtn}
            disabled={actionLoading || occ.isFull}
            onClick={() => onRegisterEvent(selectedEvent)}
          >
            {actionLoading ? 'Kaydediliyor...' : 'Yeniden Kayıt Ol'}
          </button>
        </div>
      ) : (
        <div style={styles.regActionBox}>
          <div style={styles.statusLine}>
            <strong>Kayıt Durumu:</strong> Henüz bu etkinliğe kayıtlı değilsiniz.
          </div>
          <div
            style={{
              ...styles.capacityHint,
              color: occ.isFull ? '#b45309' : '#475569',
            }}
          >
            {occ.isFull
              ? `Kontenjan dolu (${occ.current}/${occ.capacity} kişi kayıtlı). Yeni kayıt yapılamıyor.`
              : `Kayıt açılabilir (${occ.current}/${occ.capacity} kişi dolu, ${occ.remaining} yer müsait).`}
          </div>
          <button
            style={styles.primaryBtn}
            disabled={actionLoading || occ.isFull}
            onClick={() => onRegisterEvent(selectedEvent)}
          >
            {actionLoading ? 'Kaydediliyor...' : 'Etkinliğe Kayıt Ol'}
          </button>
        </div>
      )}
    </div>
  );
}