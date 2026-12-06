import { styles } from '../styles';

export default function CreateEventModal({
  closeCreateEventModal,
  clubs,
  createLoading,
  handleCreateEvent,
  newEventCapacity,
  newEventClubId,
  newEventDesc,
  newEventStartTime,
  newEventTitle,
  setNewEventCapacity,
  setNewEventClubId,
  setNewEventDesc,
  setNewEventStartTime,
  setNewEventTitle,
}) {
  return (
    <div style={styles.modalOverlay} onClick={closeCreateEventModal}>
      <div style={styles.modalCard} onClick={(e) => e.stopPropagation()}>
        <div style={styles.modalHeader}>
          <div>
            <h2 style={styles.h2}>Yeni Etkinlik Oluştur</h2>
            <div style={styles.mutedSmall}>
              Etkinlik bilgilerini girin; kategori AI servisi tarafından otomatik belirlenir.
            </div>
          </div>
          <button
            type="button"
            style={styles.modalCloseBtn}
            onClick={closeCreateEventModal}
            disabled={createLoading}
            aria-label="Kapat"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleCreateEvent} style={styles.authForm}>
          <div style={styles.authFieldGroup}>
            <label style={styles.label}>Etkinlik Adı</label>
            <input
              style={styles.authInput}
              type="text"
              placeholder="Örn: Python ile Yapay Zeka Atölyesi"
              value={newEventTitle}
              onChange={(e) => setNewEventTitle(e.target.value)}
              required
            />
          </div>

          <div style={styles.authFieldGroup}>
            <label style={styles.label}>Açıklama</label>
            <textarea
              style={{ ...styles.authInput, minHeight: '4.5rem', resize: 'vertical' }}
              placeholder="Etkinlik içeriği, konuşmacılar ve katılım detayları..."
              value={newEventDesc}
              onChange={(e) => setNewEventDesc(e.target.value)}
              required
            />
          </div>

          <div style={styles.authFieldGroup}>
              <label style={styles.label}>Düzenleyen Kulüp</label>
              <select
                style={styles.authInput}
                value={newEventClubId}
                onChange={(e) => setNewEventClubId(e.target.value)}
              >
                {clubs.length > 0 ? (
                  clubs.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))
                ) : (
                  <option value="1">Kulüp #1</option>
                )}
              </select>
          </div>

          <div style={styles.modalRowTwo}>
            <div style={styles.authFieldGroup}>
              <label style={styles.label}>Tarih ve Saat</label>
              <input
                style={styles.authInput}
                type="datetime-local"
                value={newEventStartTime}
                onChange={(e) => setNewEventStartTime(e.target.value)}
                required
              />
            </div>

            <div style={styles.authFieldGroup}>
              <label style={styles.label}>Kapasite (Kişi)</label>
              <input
                style={styles.authInput}
                type="number"
                min="1"
                max="5000"
                value={newEventCapacity}
                onChange={(e) => setNewEventCapacity(e.target.value)}
                required
              />
            </div>
          </div>

          <div style={styles.modalActions}>
            <button
              type="button"
              style={styles.secondaryBtn}
              onClick={closeCreateEventModal}
              disabled={createLoading}
            >
              Vazgeç
            </button>
            <button type="submit" style={styles.primaryBtn} disabled={createLoading}>
              {createLoading ? 'Kaydediliyor...' : 'Etkinliği Oluştur'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
