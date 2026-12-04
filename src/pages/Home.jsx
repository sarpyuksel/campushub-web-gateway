import { useState } from 'react';
import {
  apiRequest,
  formatCategory,
  getEventCategories,
  formatConfidence,
  formatRegStatus,
  formatDateTime,
  isUpcomingEvent,
} from '../utils/api';
import { styles } from '../styles/theme';

export default function Home({
  token,
  clubs,
  events,
  myRegs,
  selectedClubId,
  setSelectedClubId,
  getClubName,
  getOccupancyInfo,
  onOpenEventDetail,
  onCancelRegistration,
  onRefreshHome,
  onClubCreated,
  onEventCreated,
  actionLoading,
  setNotice,
  onError,
  onUnauthorized,
}) {
  // "+ Kulüp Ekle" form state'leri
  const [isClubFormOpen, setIsClubFormOpen] = useState(false);
  const [clubLoading, setClubLoading] = useState(false);
  const [newClubName, setNewClubName] = useState('');
  const [newClubDesc, setNewClubDesc] = useState('');

  // "+ Etkinlik Ekle" modal state'leri
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [createLoading, setCreateLoading] = useState(false);
  const [newEventTitle, setNewEventTitle] = useState('');
  const [newEventDesc, setNewEventDesc] = useState('');
  const [newEventClubId, setNewEventClubId] = useState('');
  const [newEventStartTime, setNewEventStartTime] = useState('');
  const [newEventCapacity, setNewEventCapacity] = useState('50');

  async function handleCreateClub(e) {
    e.preventDefault();
    const trimmedName = newClubName.trim();
    const trimmedDesc = newClubDesc.trim();

    if (!trimmedName || !trimmedDesc) {
      setNotice({
        type: 'warning',
        message: 'Lütfen kulüp adı ve açıklaması alanlarını doldurun.',
      });
      return;
    }

    setClubLoading(true);
    setNotice(null);
    try {
      const created = await apiRequest('/api/clubs', {
        method: 'POST',
        token,
        body: {
          name: trimmedName,
          description: trimmedDesc,
        },
      });

      const createdClub = {
        id: created?.id ?? Date.now(),
        name: created?.name ?? trimmedName,
        description: created?.description ?? trimmedDesc,
      };

      onClubCreated(createdClub);
      setNewClubName('');
      setNewClubDesc('');
      setIsClubFormOpen(false);
      setNotice({
        type: 'success',
        message: `"${createdClub.name}" kulübü başarıyla oluşturuldu.`,
      });
    } catch (err) {
      if (err?.status === 401 || err?.status === 403) {
        onUnauthorized();
        return;
      }
      onError(err);
    } finally {
      setClubLoading(false);
    }
  }

  function openCreateEventModal() {
    setNotice(null);
    setNewEventTitle('');
    setNewEventDesc('');
    setNewEventClubId(selectedClubId || (clubs.length > 0 ? String(clubs[0].id) : '1'));
    setNewEventStartTime('');
    setNewEventCapacity('50');
    setIsCreateModalOpen(true);
  }

  function closeCreateEventModal() {
    if (createLoading) return;
    setIsCreateModalOpen(false);
  }

  async function handleCreateEvent(e) {
    e.preventDefault();
    const trimmedTitle = newEventTitle.trim();
    const trimmedDesc = newEventDesc.trim();
    const parsedClubId = Number(newEventClubId) || 1;
    const parsedCapacity = Number(newEventCapacity);

    if (!trimmedTitle || !trimmedDesc || !newEventStartTime) {
      setNotice({
        type: 'warning',
        message: 'Lütfen etkinlik adı, açıklaması ve tarih/saat alanlarını doldurun.',
      });
      return;
    }

    if (!Number.isFinite(parsedCapacity) || parsedCapacity < 1) {
      setNotice({
        type: 'warning',
        message: 'Kapasite en az 1 kişi olmalıdır.',
      });
      return;
    }

    const isoStartTime = new Date(newEventStartTime).toISOString();
    const payload = {
      title: trimmedTitle,
      description: trimmedDesc,
      clubId: parsedClubId,
      startTime: isoStartTime,
      capacity: parsedCapacity,
    };

    setCreateLoading(true);
    setNotice(null);
    try {
      const created = await apiRequest('/api/events', {
        method: 'POST',
        token,
        body: payload,
      });

      const createdEvent = {
        id: created?.id ?? Date.now(),
        title: created?.title ?? trimmedTitle,
        description: created?.description ?? trimmedDesc,
        clubId: Number(created?.clubId ?? parsedClubId),
        startTime: created?.startTime ?? isoStartTime,
        capacity: Number(created?.capacity ?? parsedCapacity),
        categories: Array.isArray(created?.categories)
          ? created.categories
          : created?.category
          ? [created.category]
          : [],
        categoryConfidence: created?.categoryConfidence ?? created?.confidence ?? null,
      };

      onEventCreated(createdEvent);
      setIsCreateModalOpen(false);

      const detectedCats = getEventCategories(createdEvent);
      const catSummary =
        detectedCats.length > 0
          ? ` (AI Kategorisi: ${detectedCats.map(formatCategory).join(', ')})`
          : '';

      setNotice({
        type: 'success',
        message: `"${createdEvent.title}" etkinliği başarıyla oluşturuldu${catSummary}.`,
      });
    } catch (err) {
      if (err?.status === 401 || err?.status === 403) {
        onUnauthorized();
        return;
      }
      onError(err);
    } finally {
      setCreateLoading(false);
    }
  }

  const activeRegistrations = myRegs.filter((r) => r.status === 'REGISTERED');
  const visibleClubs = selectedClubId
    ? clubs.filter((c) => String(c.id) === String(selectedClubId))
    : clubs;

  // Tarihi geçmiş etkinlikleri çıkar ve yakın tarihe göre sırala
  const upcomingEvents = events
    .filter(isUpcomingEvent)
    .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());

  return (
    <div style={styles.sectionStack}>
      <div style={styles.wideSplitGrid}>
        {/* SOL KART: KULÜPLER VE + KULÜP EKLE FORMU */}
        <section style={styles.card}>
          <div style={styles.cardHeader}>
            <div style={styles.badgeRow}>
              <h2 style={styles.h2}>Kulüpler</h2>
              <span style={styles.countTag}>
                {selectedClubId ? '1 seçili' : `${clubs.length} kulüp`}
              </span>
            </div>

            <button
              type="button"
              style={styles.primaryBtn}
              onClick={() => {
                setIsClubFormOpen((prev) => !prev);
                setNotice(null);
              }}
            >
              {isClubFormOpen ? 'Formu Kapat' : '+ Kulüp Ekle'}
            </button>
          </div>

          {isClubFormOpen && (
            <form onSubmit={handleCreateClub} style={styles.inlineFormBox}>
              <div style={{ ...styles.authForm, gap: '0.55rem' }}>
                <div style={styles.authFieldGroup}>
                  <label style={styles.label}>Kulüp Adı</label>
                  <input
                    style={styles.authInput}
                    type="text"
                    placeholder="Örn: Robotik ve Otomasyon Kulübü"
                    value={newClubName}
                    onChange={(e) => setNewClubName(e.target.value)}
                    required
                  />
                </div>

                <div style={styles.authFieldGroup}>
                  <label style={styles.label}>Açıklama</label>
                  <textarea
                    style={{ ...styles.authInput, minHeight: '3.6rem', resize: 'vertical' }}
                    placeholder="Kulübün amacı ve faaliyet alanları..."
                    value={newClubDesc}
                    onChange={(e) => setNewClubDesc(e.target.value)}
                    required
                  />
                </div>

                <div style={styles.modalActions}>
                  <button
                    type="button"
                    style={styles.secondaryBtn}
                    disabled={clubLoading}
                    onClick={() => setIsClubFormOpen(false)}
                  >
                    Vazgeç
                  </button>
                  <button type="submit" style={styles.primaryBtn} disabled={clubLoading}>
                    {clubLoading ? 'Ekleniyor...' : 'Kulübü Oluştur'}
                  </button>
                </div>
              </div>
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

        {/* SAĞ KART: YAKLAŞAN ETKİNLİKLER */}
        <section style={styles.card}>
          <div style={styles.cardHeader}>
            <div>
              <h2 style={styles.h2}>Yaklaşan Etkinlikler</h2>
              <div style={styles.mutedSmall}>
                {selectedClubId
                  ? `${getClubName(selectedClubId)} yaklaşan etkinlikleri listeleniyor`
                  : 'Tüm kulüplerdeki güncel ve gelecek etkinlikler listeleniyor'}
              </div>
            </div>
            <div style={styles.navRow}>
              <button style={styles.primaryBtn} onClick={openCreateEventModal}>
                + Etkinlik Ekle
              </button>
              <button style={styles.secondaryBtn} onClick={onRefreshHome}>
                Yenile
              </button>
            </div>
          </div>

          {upcomingEvents.length === 0 ? (
            <p style={styles.emptyText}>Yaklaşan tarihli etkinlik bulunamadı.</p>
          ) : (
            <div style={styles.eventsGrid}>
              {upcomingEvents.map((ev) => {
                const isRegistered = activeRegistrations.some((r) => Number(r.eventId) === Number(ev.id));
                const occ = getOccupancyInfo(ev);
                const categories = getEventCategories(ev);
                const confidenceText = formatConfidence(ev.categoryConfidence ?? ev.confidence);

                return (
                  <div key={ev.id} style={styles.eventGridCard}>
                    <div>
                      <div style={styles.badgeRow}>
                        <span style={styles.eventCardTitle}>{ev.title}</span>
                        {isRegistered && <span style={styles.successBadge}>Kayıtlı</span>}
                        {occ.isFull && (
                          <span style={styles.fullBadge}>
                            Dolu ({occ.current}/{occ.capacity})
                          </span>
                        )}
                      </div>

                      <div style={{ ...styles.badgeRow, marginTop: '0.45rem' }}>
                        {categories.length > 0 ? (
                          categories.map((cat, idx) => (
                            <span key={`${ev.id}-cat-${cat}-${idx}`} style={styles.categoryBadge}>
                              {formatCategory(cat)}
                              {idx === 0 && confidenceText ? ` (${confidenceText})` : ''}
                            </span>
                          ))
                        ) : (
                          <span style={styles.neutralTag}>Genel</span>
                        )}
                      </div>

                      <div style={styles.itemMeta}>
                        <div>
                          <strong>Kulüp:</strong> {getClubName(ev.clubId)}
                        </div>
                        <div>
                          <strong>Tarih:</strong> {formatDateTime(ev.startTime)}
                        </div>
                        <div>
                          <strong>Doluluk:</strong> {occ.current}/{occ.capacity} kişi
                        </div>
                      </div>
                    </div>

                    <div style={styles.cardActionFooter}>
                      <button style={styles.primaryBtn} onClick={() => onOpenEventDetail(ev.id)}>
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

      {/* ALT KART: KAYITLI OLDUĞUM ETKİNLİKLER */}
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
                          <div>
                            <strong>Kulüp:</strong> {getClubName(matchedEvent.clubId)}
                          </div>
                          <div>
                            <strong>Tarih:</strong> {formatDateTime(matchedEvent.startTime)}
                          </div>
                        </div>
                      )}
                    </div>

                    <button
                      style={styles.dangerBtn}
                      disabled={actionLoading}
                      onClick={() => onCancelRegistration(reg.registrationId, reg.eventId)}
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

      {/* YENİ ETKİNLİK EKLEME PENCERESİ (KATEGORİ AI TARAFINDAN BELİRLENİR) */}
      {isCreateModalOpen && (
        <div style={styles.modalOverlay} onClick={closeCreateEventModal}>
          <div style={styles.modalCard} onClick={(e) => e.stopPropagation()}>
            <div style={styles.modalHeader}>
              <div>
                <h2 style={styles.h2}>Yeni Etkinlik Oluştur</h2>
                <div style={styles.mutedSmall}>
                  Etkinlik başlığı ve açıklamasına göre kategori AI servisi tarafından atanır.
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

              <div style={styles.modalRowTwo}>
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

              <div style={styles.aiHintBox}>
                <strong>Otomatik Kategorilendirme:</strong> Etkinlik kategorisi manuel seçilmez; oluşturma
                sırasında AI servisi tarafından otomatik belirlenir.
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
      )}
    </div>
  );
}