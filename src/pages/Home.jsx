import { useState } from 'react';
import {
  apiRequest,
  formatCategory,
  getEventCategories,
  formatConfidence,
  formatDateTime,
  isUpcomingEvent,
} from '../utils/api';
import { styles } from '../styles/theme';

const CATEGORY_OPTIONS = [
  { key: 'ALL', label: 'Tüm Kategoriler' },
  { key: 'TECHNOLOGY', label: 'Teknoloji' },
  { key: 'ART', label: 'Sanat' },
  { key: 'SPORT', label: 'Spor' },
  { key: 'CAREER', label: 'Kariyer' },
  { key: 'SOCIAL', label: 'Sosyal' },
  { key: 'OTHER', label: 'Diğer' },
];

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
  onRefreshHome,
  onClubCreated,
  onEventCreated,
  setNotice,
  onError,
  onUnauthorized,
}) {
  // UX Arama ve Filtre state'leri
  const [clubSearch, setClubSearch] = useState('');
  const [eventSearch, setEventSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [onlyAvailable, setOnlyAvailable] = useState(false);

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

  function handleResetEventFilters() {
    setSelectedClubId('');
    setEventSearch('');
    setSelectedCategory('ALL');
    setOnlyAvailable(false);
  }

  const activeRegistrations = myRegs.filter((r) => r.status === 'REGISTERED');

  // Kulüp arama filtresi (sayfa sonsuz uzamasın diye kutu içinde filtrelenir)
  const normalizedClubQuery = clubSearch.trim().toLowerCase();
  const filteredClubs = clubs.filter((c) => {
    if (!normalizedClubQuery) return true;
    const nameMatch = (c.name || '').toLowerCase().includes(normalizedClubQuery);
    const descMatch = (c.description || '').toLowerCase().includes(normalizedClubQuery);
    return nameMatch || descMatch;
  });

  // Etkinlik filtreleme: tarih + arama + AI kategori + müsaitlik
  const normalizedEventQuery = eventSearch.trim().toLowerCase();
  const upcomingEvents = events
    .filter(isUpcomingEvent)
    .filter((ev) => {
      if (selectedCategory !== 'ALL') {
        const cats = getEventCategories(ev);
        if (!cats.includes(selectedCategory)) return false;
      }
      if (onlyAvailable) {
        const occ = getOccupancyInfo(ev);
        if (occ.isFull) return false;
      }
      if (normalizedEventQuery) {
        const titleMatch = (ev.title || '').toLowerCase().includes(normalizedEventQuery);
        const descMatch = (ev.description || '').toLowerCase().includes(normalizedEventQuery);
        const clubMatch = getClubName(ev.clubId).toLowerCase().includes(normalizedEventQuery);
        if (!titleMatch && !descMatch && !clubMatch) return false;
      }
      return true;
    })
    .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());

  const hasActiveFilters =
    Boolean(selectedClubId) ||
    Boolean(normalizedEventQuery) ||
    selectedCategory !== 'ALL' ||
    onlyAvailable;

  return (
    <div style={styles.sectionStack}>
      <div style={styles.wideSplitGrid}>
        {/* SOL KART: KULÜPLER (ARAMA + KOMPAKT KAYDIRILABİLİR LİSTE) */}
        <section style={styles.card}>
          <div style={styles.cardHeader}>
            <div style={styles.badgeRow}>
              <h2 style={styles.h2}>Kulüpler</h2>
              <span style={styles.countTag}>{clubs.length} kulüp</span>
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

          {/* Kulüp Arama ve Seçili Kulüp Temizleme */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem', marginBottom: '0.85rem' }}>
            <input
              style={styles.authInput}
              type="search"
              placeholder="Kulüp adı veya ilgi alanı ara..."
              value={clubSearch}
              onChange={(e) => setClubSearch(e.target.value)}
            />

            <div style={styles.itemRowBetween}>
              <span style={styles.mutedSmall}>
                {selectedClubId
                  ? `Filtre: ${getClubName(selectedClubId)}`
                  : 'Etkinliklerini filtrelemek için bir kulübe tıklayın'}
              </span>
              {selectedClubId && (
                <button
                  type="button"
                  style={styles.filterActiveBtn}
                  onClick={() => setSelectedClubId('')}
                >
                  Tüm Kulüpleri Göster ✕
                </button>
              )}
            </div>
          </div>

          {/* Sabit Maksimum Yükseklikli Kaydırılabilir Kulüp Listesi */}
          {filteredClubs.length === 0 ? (
            <p style={styles.emptyText}>Aramanızla eşleşen kulüp bulunamadı.</p>
          ) : (
            <div
              style={{
                ...styles.stackList,
                maxHeight: '26rem',
                overflowY: 'auto',
                paddingRight: '0.2rem',
              }}
            >
              {filteredClubs.map((c) => {
                const isSelected = String(selectedClubId) === String(c.id);
                return (
                  <div
                    key={c.id}
                    role="button"
                    tabIndex={0}
                    onClick={() =>
                      setSelectedClubId((prev) => (String(prev) === String(c.id) ? '' : String(c.id)))
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedClubId((prev) =>
                          String(prev) === String(c.id) ? '' : String(c.id)
                        );
                      }
                    }}
                    style={{
                      ...styles.itemCard,
                      cursor: 'pointer',
                      borderColor: isSelected ? '#2563eb' : '#e2e8f0',
                      backgroundColor: isSelected ? '#eff6ff' : '#f8fafc',
                      transition: 'all 0.15s ease',
                    }}
                  >
                    <div style={styles.itemRowBetween}>
                      <div style={styles.itemTitle}>{c.name}</div>
                      {isSelected && <span style={styles.countTag}>Seçili</span>}
                    </div>
                    <div style={styles.itemDesc}>
                      {c.description || 'Kulüp açıklaması bulunmuyor.'}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* SAĞ KART: YAKLAŞAN ETKİNLİKLER (ARAMA + AI KATEGORİ + MÜSAİTLİK FİLTRESİ) */}
        <section style={styles.card}>
          <div style={styles.cardHeader}>
            <div>
              <div style={styles.badgeRow}>
                <h2 style={styles.h2}>Yaklaşan Etkinlikler</h2>
                <span style={styles.countTag}>{upcomingEvents.length} etkinlik</span>
              </div>
              <div style={styles.mutedSmall}>
                {selectedClubId
                  ? `${getClubName(selectedClubId)} etkinlikleri gösteriliyor`
                  : 'Tüm kulüplerdeki güncel etkinlikler listeleniyor'}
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

          {/* UX Arama & Müsaitlik Kontrol Çubuğu */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '0.65rem',
              marginBottom: '0.95rem',
              padding: '0.75rem',
              borderRadius: '0.65rem',
              backgroundColor: '#f8fafc',
              border: '1px solid #e2e8f0',
            }}
          >
            <div style={styles.rowWrap}>
              <input
                style={{ ...styles.authInput, flex: '1 1 14rem' }}
                type="search"
                placeholder="Etkinlik adı, açıklama veya kulüp ara..."
                value={eventSearch}
                onChange={(e) => setEventSearch(e.target.value)}
              />

              <label
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  fontSize: '0.84rem',
                  fontWeight: 500,
                  color: '#334155',
                  cursor: 'pointer',
                  userSelect: 'none',
                }}
              >
                <input
                  type="checkbox"
                  checked={onlyAvailable}
                  onChange={(e) => setOnlyAvailable(e.target.checked)}
                />
                Sadece yer olanlar
              </label>

              {hasActiveFilters && (
                <button
                  type="button"
                  style={styles.secondaryBtn}
                  onClick={handleResetEventFilters}
                >
                  Filtreleri Temizle
                </button>
              )}
            </div>

            {/* AI Kategori Filtre Düğmeleri */}
            <div style={{ ...styles.filterRow, marginBottom: 0 }}>
              {CATEGORY_OPTIONS.map((cat) => (
                <button
                  key={cat.key}
                  type="button"
                  style={
                    selectedCategory === cat.key ? styles.filterActiveBtn : styles.filterBtn
                  }
                  onClick={() => setSelectedCategory(cat.key)}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          {upcomingEvents.length === 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', alignItems: 'flex-start' }}>
              <p style={styles.emptyText}>Seçili filtrelere uygun yaklaşan etkinlik bulunamadı.</p>
              {hasActiveFilters && (
                <button
                  type="button"
                  style={styles.secondaryBtn}
                  onClick={handleResetEventFilters}
                >
                  Tüm Etkinlikleri Göster
                </button>
              )}
            </div>
          ) : (
            <div style={styles.eventsGrid}>
              {upcomingEvents.map((ev) => {
                const isRegistered = activeRegistrations.some(
                  (r) => Number(r.eventId) === Number(ev.id)
                );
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