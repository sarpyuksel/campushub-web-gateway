import { formatRegStatus, formatDateTime } from '../utils/api';
import { styles } from '../styles/theme';

export default function MyEvents({
  clubs,
  events,
  myRegs,
  getClubName,
  getOccupancyInfo,
  onOpenEventDetail,
  onCancelRegistration,
  onGoHome,
  actionLoading,
}) {
  const activeRegistrations = myRegs.filter((r) => r.status === 'REGISTERED');

  // Aktif kayıtlı olunan etkinliklerin bağlı olduğu benzersiz kulüpleri bul
  const joinedClubIds = Array.from(
    new Set(
      activeRegistrations
        .map((reg) => {
          const ev = events.find((e) => Number(e.id) === Number(reg.eventId));
          return ev ? Number(ev.clubId) : null;
        })
        .filter((id) => id !== null)
    )
  );
  const joinedClubs = clubs.filter((c) => joinedClubIds.includes(Number(c.id)));

  return (
    <div style={styles.sectionStack}>
      {/* ÜST KART: KAYITLI OLDUĞUM ETKİNLİKLER */}
      <section style={styles.card}>
        <div style={styles.cardHeader}>
          <div>
            <h2 style={styles.h2}>Kayıtlı Olduğum Etkinlikler ({activeRegistrations.length})</h2>
            <div style={styles.mutedSmall}>
              Aktif kayıtlarınızı buradan takip edebilir, detaylara gidebilir veya kaydınızı iptal edebilirsiniz.
            </div>
          </div>
          <button style={styles.secondaryBtn} onClick={onGoHome}>
            + Yeni Etkinlik Keşfet
          </button>
        </div>

        {activeRegistrations.length === 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', alignItems: 'flex-start' }}>
            <p style={styles.emptyText}>Henüz aktif bir etkinlik kaydınız bulunmuyor.</p>
            <button style={styles.primaryBtn} onClick={onGoHome}>
              Ana Sayfadaki Etkinliklere Göz At
            </button>
          </div>
        ) : (
          <div style={styles.regsGrid}>
            {activeRegistrations.map((reg) => {
              const matchedEvent = events.find((e) => Number(e.id) === Number(reg.eventId));
              const occ = matchedEvent ? getOccupancyInfo(matchedEvent) : null;

              return (
                <div key={reg.registrationId} style={styles.itemCard}>
                  <div style={styles.itemRowBetween}>
                    <div>
                      <div style={styles.badgeRow}>
                        <span style={styles.itemTitle}>
                          {matchedEvent ? matchedEvent.title : `Etkinlik #${reg.eventId}`}
                        </span>
                        <span style={styles.successBadge}>{formatRegStatus(reg.status)}</span>
                      </div>
                      {matchedEvent && (
                        <div style={styles.itemMeta}>
                          <div>
                            <strong>Kulüp:</strong> {getClubName(matchedEvent.clubId)}
                          </div>
                          <div>
                            <strong>Tarih:</strong> {formatDateTime(matchedEvent.startTime)}
                          </div>
                          {occ && (
                            <div>
                              <strong>Doluluk:</strong> {occ.current}/{occ.capacity} kişi
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <div style={styles.navRow}>
                      <button
                        style={styles.secondaryBtn}
                        onClick={() => onOpenEventDetail(reg.eventId)}
                      >
                        Detay
                      </button>
                      <button
                        style={styles.dangerBtn}
                        disabled={actionLoading}
                        onClick={() => onCancelRegistration(reg.registrationId, reg.eventId)}
                      >
                        {actionLoading ? 'İşleniyor...' : 'Kaydı İptal Et'}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* ALT KART: ETKİNLİKLERİNE KATILDIĞIM KULÜPLER */}
      <section style={styles.card}>
        <div style={styles.cardHeader}>
          <div>
            <h2 style={styles.h2}>Etkinliklerine Katıldığım Kulüpler ({joinedClubs.length})</h2>
            <div style={styles.mutedSmall}>
              Kayıtlı olduğunuz etkinlikleri düzenleyen kulüpler otomatik listelenir.
            </div>
          </div>
        </div>

        {joinedClubs.length === 0 ? (
          <p style={styles.emptyText}>
            Bir etkinliğe kayıt olduğunuzda ilgili kulüp burada görünecektir.
          </p>
        ) : (
          <div style={styles.regsGrid}>
            {joinedClubs.map((club) => (
              <div key={club.id} style={styles.itemCard}>
                <div style={styles.itemTitle}>{club.name}</div>
                <div style={styles.itemDesc}>
                  {club.description || 'Kulüp açıklaması bulunmuyor.'}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}