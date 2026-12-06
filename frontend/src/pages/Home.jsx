import { styles } from '../styles';
import { formatCategory, getEventCategories, formatRegStatus, formatDateTime } from '../utils/format';

export default function Home({
  actionLoading,
  activeRegistrations,
  clubSaving,
  clubs,
  events,
  getClubName,
  handleCancelRegistration,
  handleCreateClub,
  isClubFormOpen,
  loadHomeData,
  newClubDesc,
  newClubName,
  openCreateEventModal,
  openEventDetail,
  selectedClubId,
  setIsClubFormOpen,
  setNewClubDesc,
  setNewClubName,
  setSelectedClubId,
  upcomingEvents,
  visibleClubs,
}) {
  return (
    <div style={styles.sectionStack}>
      <div style={styles.wideSplitGrid}>
        <section style={styles.card}>
          <div style={styles.cardHeader}>
            <h2 style={styles.h2}>Kulüpler</h2>
            <div style={styles.navRow}>
              <span style={styles.countTag}>
                {selectedClubId ? '1 seçili' : `${clubs.length} kulüp`}
              </span>
              <button style={styles.secondaryBtn} onClick={() => setIsClubFormOpen((open) => !open)}>
                {isClubFormOpen ? 'Vazgeç' : '+ Kulüp Ekle'}
              </button>
            </div>
          </div>

          {isClubFormOpen && (
            <form onSubmit={handleCreateClub} style={styles.authForm}>
              <div style={styles.authFieldGroup}>
                <label style={styles.label}>Kulüp Adı</label>
                <input
                  style={styles.authInput}
                  type="text"
                  placeholder="Örn: Robotik Kulübü"
                  value={newClubName}
                  onChange={(e) => setNewClubName(e.target.value)}
                  required
                />
              </div>
              <div style={styles.authFieldGroup}>
                <label style={styles.label}>Açıklama</label>
                <textarea
                  style={{ ...styles.authInput, minHeight: '3.5rem', resize: 'vertical' }}
                  placeholder="Kulübün amacı ve faaliyetleri..."
                  value={newClubDesc}
                  onChange={(e) => setNewClubDesc(e.target.value)}
                  required
                />
              </div>
              <button type="submit" style={styles.primaryBtn} disabled={clubSaving}>
                {clubSaving ? 'Kaydediliyor...' : 'Kulübü Oluştur'}
              </button>
            </form>
          )}

          <div style={styles.filterRow}>
            <button
              style={!selectedClubId ? styles.filterActiveBtn : styles.filterBtn}
              onClick={() => setSelectedClubId('')}
            >
              Tümü
            </button>
            {clubs.map((c) => (
              <button
                key={c.id}
                style={String(selectedClubId) === String(c.id) ? styles.filterActiveBtn : styles.filterBtn}
                onClick={() => setSelectedClubId(String(c.id))}
              >
                {c.name}
              </button>
            ))}
          </div>

          <div style={styles.stackList}>
            {visibleClubs.map((c) => (
              <div key={c.id} style={styles.itemCard}>
                <div style={styles.itemTitle}>{c.name}</div>
                <div style={styles.itemDesc}>{c.description || 'Kulüp açıklaması bulunmuyor.'}</div>
              </div>
            ))}
          </div>
        </section>

        <section style={styles.card}>
          <div style={styles.cardHeader}>
            <div>
              <h2 style={styles.h2}>Yaklaşan Etkinlikler</h2>
              <div style={styles.mutedSmall}>
                {selectedClubId
                  ? `${getClubName(selectedClubId)} etkinlikleri listeleniyor`
                  : 'Tüm kulüplerdeki etkinlikler listeleniyor'}
              </div>
            </div>
            <div style={styles.navRow}>
              <button style={styles.primaryBtn} onClick={openCreateEventModal}>
                + Etkinlik Ekle
              </button>
              <button style={styles.secondaryBtn} onClick={() => loadHomeData(selectedClubId)}>
                Yenile
              </button>
            </div>
          </div>

          {upcomingEvents.length === 0 ? (
            <p style={styles.emptyText}>Seçili filtreye uygun yaklaşan etkinlik bulunamadı.</p>
          ) : (
            <div style={styles.eventsGrid}>
              {upcomingEvents.map((ev) => {
                const isRegistered = activeRegistrations.some((r) => Number(r.eventId) === Number(ev.id));
                return (
                  <div key={ev.id} style={styles.eventGridCard}>
                    <div>
                      <div style={styles.badgeRow}>
                        <span style={styles.eventCardTitle}>{ev.title}</span>
                        {isRegistered && <span style={styles.successBadge}>Kayıtlı</span>}
                      </div>
                      <div style={styles.badgeRow}>
                        {getEventCategories(ev).map((cat) => (
                          <span key={cat} style={styles.neutralTag}>
                            {formatCategory(cat)}
                          </span>
                        ))}
                      </div>
                      <div style={styles.itemMeta}>
                        <div>
                          <strong>Kulüp:</strong> {getClubName(ev.clubId)}
                        </div>
                        <div>
                          <strong>Tarih:</strong> {formatDateTime(ev.startTime)} •{' '}
                          <strong>Kapasite:</strong> {ev.capacity ?? '-'} kişi
                        </div>
                      </div>
                    </div>

                    <div style={styles.cardActionFooter}>
                      <button style={styles.primaryBtn} onClick={() => openEventDetail(ev.id)}>
                        Detayları Gör
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <section style={styles.card}>
        <div style={styles.cardHeader}>
          <h2 style={styles.h2}>Kayıtlı Olduğum Etkinlikler ({activeRegistrations.length})</h2>
        </div>

        {activeRegistrations.length === 0 ? (
          <p style={styles.emptyText}>Henüz aktif bir etkinlik kaydınız bulunmuyor.</p>
        ) : (
          <div style={styles.regsGrid}>
            {activeRegistrations.map((reg) => {
              const matchedEvent = events.find((e) => Number(e.id) === Number(reg.eventId));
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
                          <strong>Kulüp:</strong> {getClubName(matchedEvent.clubId)}
                        </div>
                      )}
                    </div>

                    <button
                      style={styles.dangerBtn}
                      disabled={actionLoading}
                      onClick={() => handleCancelRegistration(reg.registrationId)}
                    >
                      {actionLoading ? 'İşleniyor...' : 'Kaydı İptal Et'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
