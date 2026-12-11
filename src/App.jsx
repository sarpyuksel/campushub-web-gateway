import { useEffect, useState } from 'react';
import Login from './pages/Login';
import Home from './pages/Home';
import MyEvents from './pages/MyEvents';
import EventDetail from './pages/EventDetail';
import LiveDashboard from './pages/LiveDashboard';
import Profile from './pages/Profile';
import {
  apiRequest,
  TOKEN_KEY,
  USER_KEY,
  formatRegStatus,
  countActiveRegistrations,
} from './utils/api';
import { FONT_FAMILY, styles } from './styles/theme';

function getProfileMetaKey(userId) {
  return `campushub_profile_meta_${userId}`;
}

function applyProfileOverrides(baseUser) {
  if (!baseUser || !baseUser.id) return baseUser;
  try {
    const rawMeta = localStorage.getItem(getProfileMetaKey(baseUser.id));
    if (!rawMeta) return baseUser;
    const meta = JSON.parse(rawMeta);
    return {
      ...baseUser,
      name: meta.name || baseUser.name,
      avatar: typeof meta.avatar === 'string' ? meta.avatar : baseUser.avatar || '',
      passwordUpdatedAt: meta.passwordUpdatedAt || baseUser.passwordUpdatedAt || '',
    };
  } catch {
    return baseUser;
  }
}

export default function App() {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY) || '');
  const [user, setUser] = useState(() => {
    try {
      const parsed = JSON.parse(localStorage.getItem(USER_KEY) || 'null');
      return applyProfileOverrides(parsed);
    } catch {
      return null;
    }
  });
  const [authChecking, setAuthChecking] = useState(() =>
    Boolean(localStorage.getItem(TOKEN_KEY))
  );

  const isAuthenticated = Boolean(token && user);

  const [view, setView] = useState(() => {
    const savedToken = localStorage.getItem(TOKEN_KEY);
    const savedUser = localStorage.getItem(USER_KEY);
    return savedToken && savedUser ? 'home' : 'auth';
  });

  const effectiveView = isAuthenticated ? (view === 'auth' ? 'home' : view) : 'auth';

  // Sayfa ilk açıldığında saklı token'ı /api/auth/me ile doğrula; geçersizse çıkış yap
  useEffect(() => {
    let cancelled = false;

    async function verifyStoredToken() {
      const savedToken = localStorage.getItem(TOKEN_KEY);
      if (!savedToken) {
        setAuthChecking(false);
        return;
      }

      try {
        const me = await apiRequest('/api/auth/me', { token: savedToken });
        if (cancelled) return;

        if (!me || (!me.id && !me.email)) {
          handleLogout({
            type: 'warning',
            message: 'Oturum doğrulanamadı, lütfen tekrar giriş yapın.',
          });
          return;
        }

        const verifiedUser = applyProfileOverrides({
          id: me.id,
          name: me.name || 'Öğrenci',
          email: me.email,
          role: me.role,
        });
        setToken(savedToken);
        setUser(verifiedUser);
        localStorage.setItem(USER_KEY, JSON.stringify(verifiedUser));
      } catch (err) {
        if (cancelled) return;
        if (err?.status === 401 || err?.status === 403 || !localStorage.getItem(USER_KEY)) {
          handleLogout({
            type: 'warning',
            message: 'Oturum süreniz dolmuş veya geçersiz. Lütfen tekrar giriş yapın.',
          });
        }
      } finally {
        if (!cancelled) {
          setAuthChecking(false);
        }
      }
    }

    verifyStoredToken();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const htmlEl = document.documentElement;
    const bodyEl = document.body;
    const rootEl = document.getElementById('root');

    htmlEl.style.width = '100%';
    htmlEl.style.maxWidth = '100%';
    htmlEl.style.margin = '0';
    htmlEl.style.padding = '0';
    htmlEl.style.overflowX = 'hidden';
    htmlEl.style.overflowY = effectiveView === 'auth' ? 'hidden' : 'auto';

    bodyEl.style.width = '100%';
    bodyEl.style.maxWidth = '100%';
    bodyEl.style.margin = '0';
    bodyEl.style.padding = '0';
    bodyEl.style.backgroundColor = '#f1f5f9';
    bodyEl.style.fontFamily = FONT_FAMILY;
    bodyEl.style.letterSpacing = '0.012em';
    bodyEl.style.overflowX = 'hidden';
    bodyEl.style.overflowY = effectiveView === 'auth' ? 'hidden' : 'auto';

    if (rootEl) {
      rootEl.style.width = '100%';
      rootEl.style.maxWidth = '100%';
      rootEl.style.margin = '0';
      rootEl.style.padding = '0';
    }
  }, [effectiveView]);

  const [clubs, setClubs] = useState([]);
  const [events, setEvents] = useState([]);
  const [myRegs, setMyRegs] = useState([]);
  const [selectedClubId, setSelectedClubId] = useState('');
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [occupancyMap, setOccupancyMap] = useState({});
  const [fullEventIds, setFullEventIds] = useState([]);

  const [loading, setLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [notice, setNotice] = useState(null);

  function navigateTo(nextView) {
    if (!isAuthenticated) {
      setView('auth');
      return;
    }
    setNotice(null);
    setView(nextView);
  }

  function setFromError(err) {
    setNotice({
      type: err?.kind === 'warning' ? 'warning' : 'error',
      message: err?.message || 'Beklenmeyen bir durum oluştu.',
    });
  }

  function handleLogout(logoutNotice = null) {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    setToken('');
    setUser(null);
    setMyRegs([]);
    setSelectedEvent(null);
    setOccupancyMap({});
    setFullEventIds([]);
    setView('auth');
    setNotice(logoutNotice);
  }

  function handleLoginSuccess(newToken, verifiedUser) {
    const hydratedUser = applyProfileOverrides(verifiedUser);
    localStorage.setItem(USER_KEY, JSON.stringify(hydratedUser));
    setToken(newToken);
    setUser(hydratedUser);
    setAuthChecking(false);
    setNotice(null);
    setView('home');
  }

  function handleUpdateProfile(updates) {
    if (!user || !user.id) return false;
    try {
      const nextUser = { ...user, ...updates };
      const metaKey = getProfileMetaKey(user.id);
      const prevMeta = JSON.parse(localStorage.getItem(metaKey) || '{}');
      const nextMeta = { ...prevMeta, ...updates };

      localStorage.setItem(metaKey, JSON.stringify(nextMeta));
      localStorage.setItem(USER_KEY, JSON.stringify(nextUser));
      setUser(nextUser);
      return true;
    } catch {
      setNotice({
        type: 'error',
        message: 'Tarayıcı depolama alanı dolu olduğu için profil değişikliği kaydedilemedi.',
      });
      return false;
    }
  }

  function getClubName(clubId) {
    const found = clubs.find((c) => Number(c.id) === Number(clubId));
    return found ? found.name : `Kulüp #${clubId}`;
  }

  function getEventTitle(eventId) {
    const found = events.find((e) => Number(e.id) === Number(eventId));
    return found ? found.title : `Etkinlik #${eventId}`;
  }

  function getOccupancyInfo(ev) {
    if (!ev) return { current: 0, capacity: 0, remaining: 0, isFull: false };
    const capacity = Number(ev.capacity) || 0;
    const isMarkedFull = fullEventIds.includes(Number(ev.id));
    const rawCount = occupancyMap[Number(ev.id)];
    const current = isMarkedFull
      ? capacity
      : typeof rawCount === 'number'
      ? Math.min(Math.max(rawCount, 0), capacity)
      : 0;
    const isFull = isMarkedFull || (capacity > 0 && current >= capacity);
    const remaining = Math.max(capacity - current, 0);
    return { current, capacity, remaining, isFull };
  }

  async function fetchEventOccupancy(eventId, activeToken = token) {
    try {
      const regsForEvent = await apiRequest(`/api/registrations?eventId=${eventId}`, {
        token: activeToken,
      });
      const activeCount = countActiveRegistrations(regsForEvent);
      setOccupancyMap((prev) => ({
        ...prev,
        [Number(eventId)]: activeCount,
      }));
      return activeCount;
    } catch {
      return 0;
    }
  }

  async function loadHomeData(activeToken = token, clubFilter = selectedClubId) {
    if (!activeToken) return;
    setLoading(true);
    setNotice(null);
    try {
      const eventPath = clubFilter ? `/api/events?clubId=${clubFilter}` : '/api/events';
      const [clubsData, eventsData, regsData] = await Promise.all([
        apiRequest('/api/clubs', { token: activeToken }),
        apiRequest(eventPath, { token: activeToken }),
        apiRequest('/api/registrations/me', { token: activeToken }),
      ]);

      setClubs(Array.isArray(clubsData) ? clubsData : []);
      const normalizedEvents = Array.isArray(eventsData) ? eventsData : [];
      setEvents(normalizedEvents);
      setMyRegs(Array.isArray(regsData) ? regsData : []);

      // Her etkinlik için GET /api/registrations?eventId= ile gerçek doluluk sayısını çek
      const occupancyEntries = await Promise.all(
        normalizedEvents.map(async (ev) => {
          const count = await fetchEventOccupancy(ev.id, activeToken);
          return [Number(ev.id), count];
        })
      );
      setOccupancyMap(Object.fromEntries(occupancyEntries));
    } catch (err) {
      if (err?.status === 401 || err?.status === 403) {
        handleLogout({
          type: 'warning',
          message: 'Oturum süreniz dolmuş, lütfen tekrar giriş yapın.',
        });
        return;
      }
      setFromError(err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!authChecking && isAuthenticated && effectiveView === 'home') {
      loadHomeData(token, selectedClubId);
    }
  }, [authChecking, isAuthenticated, effectiveView, selectedClubId]);

  async function openEventDetail(eventId) {
    if (!isAuthenticated) {
      setView('auth');
      return;
    }
    setActionLoading(false);
    setNotice(null);
    setLoading(true);
    try {
      if (clubs.length === 0) {
        const clubsData = await apiRequest('/api/clubs', { token });
        setClubs(Array.isArray(clubsData) ? clubsData : []);
      }
      const [detail, regsData] = await Promise.all([
        apiRequest(`/api/events/${eventId}`, { token }),
        apiRequest('/api/registrations/me', { token }),
      ]);
      setSelectedEvent(detail);
      setMyRegs(Array.isArray(regsData) ? regsData : []);
      await fetchEventOccupancy(eventId, token);
      setView('detail');
    } catch (err) {
      if (err?.status === 401 || err?.status === 403) {
        handleLogout({
          type: 'warning',
          message: 'Oturum süreniz dolmuş, lütfen tekrar giriş yapın.',
        });
        return;
      }
      setFromError(err);
    } finally {
      setLoading(false);
    }
  }

  async function handleRegisterEvent(ev) {
    if (!isAuthenticated) {
      setView('auth');
      return;
    }
    const eventId = Number(ev.id);
    setActionLoading(true);
    setNotice(null);
    try {
      const reg = await apiRequest('/api/registrations', {
        method: 'POST',
        token,
        body: { userId: user.id, eventId },
      });

      const [regsData] = await Promise.all([
        apiRequest('/api/registrations/me', { token }),
        fetchEventOccupancy(eventId, token),
      ]);
      setMyRegs(Array.isArray(regsData) ? regsData : []);

      setNotice({
        type: 'success',
        message: `Etkinliğe kaydınız oluşturuldu. Durum: ${formatRegStatus(reg.status || 'REGISTERED')}`,
      });
    } catch (err) {
      if (err?.status === 401 || err?.status === 403) {
        handleLogout({
          type: 'warning',
          message: 'Oturum süreniz dolmuş, lütfen tekrar giriş yapın.',
        });
        return;
      }
      if (err?.code === 'EVENT_FULL') {
        const cap = Number(ev.capacity) || 0;
        setFullEventIds((prev) => (prev.includes(eventId) ? prev : [...prev, eventId]));
        setOccupancyMap((prev) => ({ ...prev, [eventId]: cap }));
      }
      setFromError(err);
    } finally {
      setActionLoading(false);
    }
  }

  async function handleCancelRegistration(registrationId, eventId = null) {
    if (!isAuthenticated) {
      setView('auth');
      return;
    }
    setActionLoading(true);
    setNotice(null);
    try {
      await apiRequest(`/api/registrations/${registrationId}`, {
        method: 'DELETE',
        token,
      });

      const targetEventId =
        eventId != null
          ? Number(eventId)
          : Number(
              myRegs.find((r) => Number(r.registrationId) === Number(registrationId))?.eventId
            );

      if (targetEventId) {
        setFullEventIds((prev) => prev.filter((id) => id !== targetEventId));
        await fetchEventOccupancy(targetEventId, token);
      }

      const regsData = await apiRequest('/api/registrations/me', { token });
      setMyRegs(Array.isArray(regsData) ? regsData : []);
      setNotice({ type: 'info', message: 'Etkinlik kaydınız iptal edildi.' });
    } catch (err) {
      if (err?.status === 401 || err?.status === 403) {
        handleLogout({
          type: 'warning',
          message: 'Oturum süreniz dolmuş, lütfen tekrar giriş yapın.',
        });
        return;
      }
      setFromError(err);
    } finally {
      setActionLoading(false);
    }
  }

  function handleClubCreated(createdClub) {
    setClubs((prev) => [...prev, createdClub]);
  }

  function handleEventCreated(createdEvent) {
    setOccupancyMap((prev) => ({
      ...prev,
      [Number(createdEvent.id)]: 0,
    }));
    if (selectedClubId && String(selectedClubId) !== String(createdEvent.clubId)) {
      setSelectedClubId('');
    } else {
      setEvents((prev) => [createdEvent, ...prev]);
    }
  }

  function renderNotice(compact = false) {
    if (!notice) return null;
    const styleMap = {
      error: {
        ...styles.banner,
        backgroundColor: '#fef2f2',
        borderColor: '#fca5a5',
        color: '#991b1b',
      },
      warning: {
        ...styles.banner,
        backgroundColor: '#fffbeb',
        borderColor: '#fcd34d',
        color: '#92400e',
      },
      info: {
        ...styles.banner,
        backgroundColor: '#eff6ff',
        borderColor: '#93c5fd',
        color: '#1e40af',
      },
      success: {
        ...styles.banner,
        backgroundColor: '#ecfdf5',
        borderColor: '#6ee7b7',
        color: '#065f46',
      },
    };
    const prefixMap = {
      error: 'Sistem Hatası: ',
      warning: 'Bilgilendirme / Uyarı: ',
      info: 'Bilgi: ',
      success: 'Başarılı: ',
    };

    const baseStyle = styleMap[notice.type] || styles.banner;
    return (
      <div
        style={
          compact
            ? { ...baseStyle, padding: '0.5rem 0.85rem', marginBottom: '0.65rem', fontSize: '0.84rem' }
            : baseStyle
        }
      >
        <strong>{prefixMap[notice.type] || ''}</strong>
        <span>{notice.message}</span>
      </div>
    );
  }

  const activeRegCount = myRegs.filter((r) => r.status === 'REGISTERED').length;

  return (
    <div style={effectiveView === 'auth' ? styles.authPage : styles.page}>
      <header style={styles.header}>
        <div style={styles.headerInner}>
          <div style={styles.rowWrap}>
            <div style={styles.brandGroup}>
              <span style={styles.brandMark}>CH</span>
              <div>
                <div style={styles.brandTitle}>CampusHub</div>
                <div style={styles.brandSubtitle}>Üniversite Kulüp ve Etkinlik Portalı</div>
              </div>
            </div>

            {isAuthenticated && !authChecking && (
              <nav style={styles.navRow}>
                <button
                  style={effectiveView === 'home' ? styles.navActiveBtn : styles.navBtn}
                  onClick={() => navigateTo('home')}
                >
                  Ana Sayfa
                </button>
                <button
                  style={effectiveView === 'myEvents' ? styles.navActiveBtn : styles.navBtn}
                  onClick={() => navigateTo('myEvents')}
                >
                  {activeRegCount > 0 ? `Etkinliklerim (${activeRegCount})` : 'Etkinliklerim'}
                </button>
                <button
                  style={effectiveView === 'dashboard' ? styles.navActiveBtn : styles.navBtn}
                  onClick={() => {
                    navigateTo('dashboard');
                    if (events.length === 0) {
                      apiRequest('/api/events', { token })
                        .then((data) => setEvents(Array.isArray(data) ? data : []))
                        .catch(() => {});
                    }
                  }}
                >
                  Canlı Log
                </button>
                <button
                  style={effectiveView === 'profile' ? styles.navActiveBtn : styles.navBtn}
                  onClick={() => navigateTo('profile')}
                >
                  Profilim
                </button>
              </nav>
            )}
          </div>

          {isAuthenticated && !authChecking ? (
            <div style={styles.navRow}>
              <button
                type="button"
                style={{
                  ...styles.userPill,
                  border: '1px solid rgba(255,255,255,0.22)',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                }}
                onClick={() => navigateTo('profile')}
                title="Profilime Git"
              >
                {user.avatar && (
                  <img
                    src={user.avatar}
                    alt={user.name}
                    style={{
                      width: '1.45rem',
                      height: '1.45rem',
                      borderRadius: '999px',
                      objectFit: 'cover',
                    }}
                  />
                )}
                <strong>{user.name}</strong>
              </button>
              <button style={styles.dangerBtn} onClick={() => handleLogout(null)}>
                Çıkış Yap
              </button>
            </div>
          ) : (
            <div style={styles.navRow}>
              <span style={styles.authHeaderTag}>Öğrenci Girişi</span>
            </div>
          )}
        </div>
      </header>

      <main style={effectiveView === 'auth' ? styles.authContainer : styles.container}>
        {authChecking ? (
          <div
            style={{
              ...styles.banner,
              backgroundColor: '#eff6ff',
              borderColor: '#93c5fd',
              color: '#1e40af',
            }}
          >
            <strong>Oturum Kontrolü:</strong> Mevcut oturum bilgileriniz doğrulanıyor...
          </div>
        ) : (
          <>
            {loading && effectiveView !== 'auth' && (
              <div
                style={{
                  ...styles.banner,
                  backgroundColor: '#eff6ff',
                  borderColor: '#93c5fd',
                  color: '#1e40af',
                }}
              >
                <strong>Yükleniyor:</strong> Veriler güncelleniyor...
              </div>
            )}
            {renderNotice(effectiveView === 'auth')}

            {effectiveView === 'auth' && (
              <Login
                onLoginSuccess={handleLoginSuccess}
                setNotice={setNotice}
                onError={setFromError}
              />
            )}

            {effectiveView === 'home' && (
              <Home
                token={token}
                clubs={clubs}
                events={events}
                myRegs={myRegs}
                selectedClubId={selectedClubId}
                setSelectedClubId={setSelectedClubId}
                getClubName={getClubName}
                getOccupancyInfo={getOccupancyInfo}
                onOpenEventDetail={openEventDetail}
                onRefreshHome={() => loadHomeData(token, selectedClubId)}
                onClubCreated={handleClubCreated}
                onEventCreated={handleEventCreated}
                setNotice={setNotice}
                onError={setFromError}
                onUnauthorized={() =>
                  handleLogout({
                    type: 'warning',
                    message: 'Oturum süreniz dolmuş, lütfen tekrar giriş yapın.',
                  })
                }
              />
            )}

            {effectiveView === 'myEvents' && (
              <MyEvents
                clubs={clubs}
                events={events}
                myRegs={myRegs}
                getClubName={getClubName}
                getOccupancyInfo={getOccupancyInfo}
                onOpenEventDetail={openEventDetail}
                onCancelRegistration={handleCancelRegistration}
                onGoHome={() => navigateTo('home')}
                actionLoading={actionLoading}
              />
            )}

            {effectiveView === 'detail' && (
              <EventDetail
                selectedEvent={selectedEvent}
                myRegs={myRegs}
                getClubName={getClubName}
                getOccupancyInfo={getOccupancyInfo}
                onBackHome={() => navigateTo('home')}
                onRegisterEvent={handleRegisterEvent}
                onCancelRegistration={handleCancelRegistration}
                actionLoading={actionLoading}
              />
            )}

            {effectiveView === 'dashboard' && (
              <LiveDashboard
                isAuthenticated={isAuthenticated}
                getEventTitle={getEventTitle}
                setNotice={setNotice}
              />
            )}

            {effectiveView === 'profile' && (
              <Profile
                user={user}
                myRegs={myRegs}
                onGoMyEvents={() => navigateTo('myEvents')}
                onUpdateProfile={handleUpdateProfile}
                setNotice={setNotice}
              />
            )}
          </>
        )}
      </main>
    </div>
  );
}