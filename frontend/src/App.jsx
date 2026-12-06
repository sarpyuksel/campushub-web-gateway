import { useEffect, useRef, useState } from 'react';
import { api, WS_URL, getToken, saveToken, clearToken, setUnauthorizedHandler } from './api/client';
import { styles, FONT_FAMILY } from './styles';
import { getUpcomingEvents, formatRegStatus } from './utils/format';
import Login from './pages/Login';
import Home from './pages/Home';
import EventDetail from './pages/EventDetail';
import LiveDashboard from './pages/LiveDashboard';
import CreateEventModal from './components/CreateEventModal';

const USER_KEY = 'campushub_user';
const WS_RECONNECT_DELAY_MS = 3000;

// Hata -> bildirim. 401 ile oturum kapatildiysa bildirim zaten gosterildigi icin null doner.
function noticeFromError(err) {
  if (err?.sessionExpired) return null;
  return {
    type: err?.kind === 'warning' ? 'warning' : 'error',
    message: err?.message || 'Beklenmeyen bir durum oluştu.',
  };
}

async function fetchHomeData(clubId) {
  const [clubs, events, registrations] = await Promise.all([
    api.listClubs(),
    api.listEvents({ clubId }),
    api.myRegistrations(),
  ]);
  return { clubs, events, registrations };
}

export default function App() {
  const [token, setToken] = useState(() => getToken());
  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(USER_KEY) || 'null');
    } catch {
      return null;
    }
  });

  const isAuthenticated = Boolean(token && user);

  const [view, setView] = useState(() => {
    const savedToken = getToken();
    const savedUser = localStorage.getItem(USER_KEY);
    return savedToken && savedUser ? 'home' : 'auth';
  });
  const [authMode, setAuthMode] = useState('login');

  const effectiveView = isAuthenticated ? (view === 'auth' ? 'home' : view) : 'auth';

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

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [clubs, setClubs] = useState([]);
  const [events, setEvents] = useState([]);
  const [myRegs, setMyRegs] = useState([]);
  const [selectedClubId, setSelectedClubId] = useState('');
  const [selectedEvent, setSelectedEvent] = useState(null);

  const [loading, setLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [notice, setNotice] = useState(null);

  // Etkinlik Ekleme Penceresi (Modal) State'leri
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [createLoading, setCreateLoading] = useState(false);
  const [newEventTitle, setNewEventTitle] = useState('');
  const [newEventDesc, setNewEventDesc] = useState('');
  const [newEventClubId, setNewEventClubId] = useState('');
  const [newEventStartTime, setNewEventStartTime] = useState('');
  const [newEventCapacity, setNewEventCapacity] = useState('50');

  // Kulup Ekleme Formu State'leri
  const [isClubFormOpen, setIsClubFormOpen] = useState(false);
  const [clubSaving, setClubSaving] = useState(false);
  const [newClubName, setNewClubName] = useState('');
  const [newClubDesc, setNewClubDesc] = useState('');

  const wsRef = useRef(null);
  const recentTimestampsRef = useRef([]);
  const [wsStatus, setWsStatus] = useState('Bağlanıyor');
  const [isStreaming, setIsStreaming] = useState(false);
  const [liveStats, setLiveStats] = useState({
    total: 0,
    VIEW: 0,
    CLICK: 0,
    REGISTER: 0,
    CANCEL: 0,
    eventsPerSec: 0,
  });
  const [liveEvents, setLiveEvents] = useState([]);

  function navigateTo(nextView) {
    if (!isAuthenticated) {
      setView('auth');
      return;
    }
    setNotice(null);
    setView(nextView);
  }

  function setFromError(err) {
    const next = noticeFromError(err);
    if (next) setNotice(next);
  }

  function getClubName(clubId) {
    const found = clubs.find((c) => Number(c.id) === Number(clubId));
    return found ? found.name : `Kulüp #${clubId}`;
  }

  function getEventTitle(eventId) {
    const found = events.find((e) => Number(e.id) === Number(eventId));
    return found ? found.title : `Etkinlik #${eventId}`;
  }

  async function fetchCurrentUser(fallbackUserId) {
    const me = await api.me();
    const userObj = { id: me.id ?? fallbackUserId, name: me.name, email: me.email, role: me.role };
    setUser(userObj);
    localStorage.setItem(USER_KEY, JSON.stringify(userObj));
    return userObj;
  }

  // "Yenile" butonu icin
  async function loadHomeData(clubFilter = selectedClubId) {
    if (!getToken()) return;
    setLoading(true);
    setNotice(null);
    try {
      const data = await fetchHomeData(clubFilter);
      setClubs(data.clubs);
      setEvents(data.events);
      setMyRegs(data.registrations);
    } catch (err) {
      setFromError(err);
    } finally {
      setLoading(false);
    }
  }

  // Ana sayfa acildiginda veya kulup filtresi degistiginde veriyi yukle.
  // Yukleniyor durumu, yuklenen filtre ile istenen filtre karsilastirilarak turetilir.
  const [homeLoadedKey, setHomeLoadedKey] = useState(null);
  const homeLoading = isAuthenticated && effectiveView === 'home' && homeLoadedKey !== String(selectedClubId);
  useEffect(() => {
    if (!isAuthenticated || effectiveView !== 'home') return undefined;
    let cancelled = false;
    fetchHomeData(selectedClubId)
      .then((data) => {
        if (cancelled) return;
        setClubs(data.clubs);
        setEvents(data.events);
        setMyRegs(data.registrations);
      })
      .catch((err) => {
        const next = noticeFromError(err);
        if (!cancelled && next) setNotice(next);
      })
      .finally(() => {
        if (!cancelled) setHomeLoadedKey(String(selectedClubId));
      });
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, effectiveView, selectedClubId]);

  function openCreateEventModal() {
    if (!isAuthenticated) {
      setView('auth');
      return;
    }
    setNotice(null);
    setNewEventTitle('');
    setNewEventDesc('');
    setNewEventClubId(selectedClubId || (clubs.length > 0 ? String(clubs[0].id) : '1'));
    setNewEventStartTime('');
    setNewEventCapacity('50');
    setIsCreateModalOpen(true);
  }

  async function handleCreateClub(e) {
    e.preventDefault();
    const trimmedName = newClubName.trim();
    const trimmedDesc = newClubDesc.trim();
    if (!trimmedName || !trimmedDesc) {
      setNotice({ type: 'warning', message: 'Lütfen kulüp adı ve açıklamasını doldurun.' });
      return;
    }

    setClubSaving(true);
    setNotice(null);
    try {
      const created = await api.createClub({ name: trimmedName, description: trimmedDesc });
      setClubs(await api.listClubs());
      setNewClubName('');
      setNewClubDesc('');
      setIsClubFormOpen(false);
      setNotice({ type: 'success', message: `"${created?.name ?? trimmedName}" kulübü oluşturuldu.` });
    } catch (err) {
      setFromError(err);
    } finally {
      setClubSaving(false);
    }
  }

  function closeCreateEventModal() {
    if (createLoading) return;
    setIsCreateModalOpen(false);
  }

  async function handleCreateEvent(e) {
    e.preventDefault();
    if (!isAuthenticated) {
      setView('auth');
      return;
    }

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
      const created = await api.createEvent(payload);

      // Kategori AI servisi tarafindan belirlenir: listeyi servisten yeniden oku
      if (selectedClubId && String(selectedClubId) !== String(created?.clubId ?? parsedClubId)) {
        setSelectedClubId('');
      } else {
        setEvents(await api.listEvents({ clubId: selectedClubId }));
      }

      setIsCreateModalOpen(false);
      setNotice({
        type: 'success',
        message: `"${created?.title ?? trimmedTitle}" etkinliği başarıyla oluşturuldu.`,
      });
    } catch (err) {
      setFromError(err);
    } finally {
      setCreateLoading(false);
    }
  }

  // Canli veri: dashboard acikken VITE_WS_URL'e baglan, koparsa kisa bir beklemeyle yeniden baglan.
  const liveActive = isAuthenticated && effectiveView === 'dashboard';
  useEffect(() => {
    if (!liveActive) return undefined;

    let stopped = false;
    let retryTimer = null;

    function connect() {
      const socket = new WebSocket(WS_URL);
      wsRef.current = socket;

      socket.onopen = () => setWsStatus('Bağlı');

      socket.onmessage = (event) => {
        let msg;
        try {
          msg = JSON.parse(event.data);
        } catch {
          return;
        }
        if (!msg || !msg.action) return;

        const now = Date.now();
        recentTimestampsRef.current = [...recentTimestampsRef.current.filter((t) => now - t <= 1000), now];
        const rateNow = recentTimestampsRef.current.length;

        setLiveStats((prev) => ({
          total: prev.total + 1,
          VIEW: prev.VIEW + (msg.action === 'VIEW' ? 1 : 0),
          CLICK: prev.CLICK + (msg.action === 'CLICK' ? 1 : 0),
          REGISTER: prev.REGISTER + (msg.action === 'REGISTER' ? 1 : 0),
          CANCEL: prev.CANCEL + (msg.action === 'CANCEL' ? 1 : 0),
          eventsPerSec: rateNow,
        }));

        setLiveEvents((prev) => [
          {
            id: `${now}-${Math.random().toString(36).slice(2, 7)}`,
            timestamp: msg.timestamp || new Date().toISOString(),
            userId: msg.userId,
            eventId: msg.eventId,
            action: msg.action,
          },
          ...prev.slice(0, 29),
        ]);
      };

      socket.onclose = () => {
        if (wsRef.current === socket) wsRef.current = null;
        if (stopped) return;
        setWsStatus(`Bağlantı koptu, ${WS_RECONNECT_DELAY_MS / 1000} sn sonra yeniden deneniyor`);
        retryTimer = setTimeout(connect, WS_RECONNECT_DELAY_MS);
      };
    }

    connect();

    return () => {
      stopped = true;
      clearTimeout(retryTimer);
      wsRef.current?.close();
      wsRef.current = null;
      setWsStatus('Bağlanıyor'); // bir sonraki acilista dogru durumla baslasin
    };
  }, [liveActive]);

  // Akisi gateway uzerinden baslat/durdur (POST /api/stream/start|stop, token ile)
  async function handleStartLiveStream() {
    setNotice(null);
    try {
      await api.startStream();
      setIsStreaming(true);
    } catch (err) {
      setFromError(err);
    }
  }

  async function handleStopLiveStream() {
    setNotice(null);
    try {
      await api.stopStream();
      setIsStreaming(false);
      setLiveStats((prev) => ({ ...prev, eventsPerSec: 0 }));
    } catch (err) {
      setFromError(err);
    }
  }

  function handleResetLiveStats() {
    if (!isAuthenticated) {
      setView('auth');
      return;
    }
    recentTimestampsRef.current = [];
    setLiveStats({
      total: 0,
      VIEW: 0,
      CLICK: 0,
      REGISTER: 0,
      CANCEL: 0,
      eventsPerSec: 0,
    });
    setLiveEvents([]);
  }

  useEffect(() => {
    const interval = setInterval(() => {
      const now = Date.now();
      recentTimestampsRef.current = recentTimestampsRef.current.filter((t) => now - t <= 1000);
      setLiveStats((prev) =>
        prev.eventsPerSec !== recentTimestampsRef.current.length
          ? { ...prev, eventsPerSec: recentTimestampsRef.current.length }
          : prev
      );
    }, 500);

    return () => clearInterval(interval);
  }, []);

  async function handleAuthSubmit(e) {
    e.preventDefault();
    setLoading(true);
    setNotice(null);
    try {
      if (authMode === 'register') {
        await api.register(name, email, password);
        setAuthMode('login');
        setNotice({ type: 'success', message: 'Kayıt işleminiz tamamlandı. Şimdi giriş yapabilirsiniz.' });
        return;
      }

      const loginRes = await api.login(email, password);

      saveToken(loginRes.token);
      setToken(loginRes.token);
      await fetchCurrentUser(loginRes.userId);
      setView('home');
    } catch (err) {
      setFromError(err);
    } finally {
      setLoading(false);
    }
  }

  function handleLogout() {
    // WebSocket, dashboard effect'inin temizligiyle kapanir
    setIsStreaming(false);

    clearToken();
    localStorage.removeItem(USER_KEY);
    setToken('');
    setUser(null);
    setMyRegs([]);
    setSelectedEvent(null);
    setIsCreateModalOpen(false);
    setView('auth');
    setNotice(null);
  }

  // Herhangi bir ekranda token'li istek 401 alirsa client bu fonksiyonu cagirir
  const sessionExpiredRef = useRef(null);
  useEffect(() => {
    sessionExpiredRef.current = () => {
      handleLogout();
      setNotice({ type: 'warning', message: 'Oturumunuzun süresi doldu. Lütfen tekrar giriş yapın.' });
    };
  });
  useEffect(() => {
    setUnauthorizedHandler(() => sessionExpiredRef.current?.());
    return () => setUnauthorizedHandler(null);
  }, []);

  // Sayfa acilirken saklanan token'i gateway uzerinden dogrula; gecersizse cikis yap.
  // (401 durumunda client oturumu zaten kapatir; kullanici bulunamazsa da cikis yapilir.)
  useEffect(() => {
    if (!getToken()) return;
    api
      .me()
      .then((me) => {
        const userObj = { id: me.id, name: me.name, email: me.email, role: me.role };
        setUser(userObj);
        localStorage.setItem(USER_KEY, JSON.stringify(userObj));
      })
      .catch((err) => {
        if (err?.status === 403 || err?.status === 404) {
          sessionExpiredRef.current?.();
        }
      });
  }, []);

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
        const clubsData = await api.listClubs();
        setClubs(clubsData);
      }
      const [detail, regsData] = await Promise.all([api.getEvent(eventId), api.myRegistrations()]);
      setSelectedEvent(detail);
      setMyRegs(regsData);
      setView('detail');
    } catch (err) {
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
      const reg = await api.registerForEvent(eventId);

      setNotice({
        type: 'success',
        message: `Etkinliğe kaydınız oluşturuldu. Durum: ${formatRegStatus(reg.status)}`,
      });
      const regsData = await api.myRegistrations();
      setMyRegs(regsData);
    } catch (err) {
      setFromError(err);
    } finally {
      setActionLoading(false);
    }
  }

  async function handleCancelRegistration(registrationId) {
    if (!isAuthenticated) {
      setView('auth');
      return;
    }
    setActionLoading(true);
    setNotice(null);
    try {
      await api.cancelRegistration(registrationId);

      setNotice({ type: 'info', message: 'Etkinlik kaydınız iptal edildi.' });
      const regsData = await api.myRegistrations();
      setMyRegs(regsData);
    } catch (err) {
      setFromError(err);
    } finally {
      setActionLoading(false);
    }
  }

  const activeRegistrations = myRegs.filter((r) => r.status === 'REGISTERED');
  const upcomingEvents = getUpcomingEvents(events);
  const visibleClubs = selectedClubId
    ? clubs.filter((c) => String(c.id) === String(selectedClubId))
    : clubs;

  function renderNotice(compact = false) {
    if (!notice) return null;
    const styleMap = {
      error: { ...styles.banner, backgroundColor: '#fef2f2', borderColor: '#fca5a5', color: '#991b1b' },
      warning: { ...styles.banner, backgroundColor: '#fffbeb', borderColor: '#fcd34d', color: '#92400e' },
      info: { ...styles.banner, backgroundColor: '#eff6ff', borderColor: '#93c5fd', color: '#1e40af' },
      success: { ...styles.banner, backgroundColor: '#ecfdf5', borderColor: '#6ee7b7', color: '#065f46' },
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

            {isAuthenticated && (
              <nav style={styles.navRow}>
                <button
                  style={effectiveView === 'home' ? styles.navActiveBtn : styles.navBtn}
                  onClick={() => navigateTo('home')}
                >
                  Ana Sayfa
                </button>
                <button
                  style={effectiveView === 'dashboard' ? styles.navActiveBtn : styles.navBtn}
                  onClick={() => {
                    navigateTo('dashboard');
                    if (events.length === 0) {
                      api.listEvents().then(setEvents).catch(() => {});
                    }
                  }}
                >
                  Canlı Dashboard
                </button>
              </nav>
            )}
          </div>

          {isAuthenticated ? (
            <div style={styles.navRow}>
              <span style={styles.userPill}>
                <strong>{user.name}</strong>
              </span>
              <button style={styles.dangerBtn} onClick={handleLogout}>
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
        {(loading || homeLoading) && effectiveView !== 'auth' && (
          <div style={{ ...styles.banner, backgroundColor: '#eff6ff', borderColor: '#93c5fd', color: '#1e40af' }}>
            <strong>Yükleniyor:</strong> Veriler güncelleniyor...
          </div>
        )}
        {renderNotice(effectiveView === 'auth')}

        {/* 1. GİRİŞ / KAYIT EKRANI */}
        {effectiveView === 'auth' && (
          <Login
            authMode={authMode}
            email={email}
            handleAuthSubmit={handleAuthSubmit}
            loading={loading}
            name={name}
            password={password}
            setAuthMode={setAuthMode}
            setEmail={setEmail}
            setName={setName}
            setNotice={setNotice}
            setPassword={setPassword}
          />
        )}

        {/* 2. ANA SAYFA */}
        {effectiveView === 'home' && (
          <Home
            actionLoading={actionLoading}
            activeRegistrations={activeRegistrations}
            clubSaving={clubSaving}
            clubs={clubs}
            events={events}
            getClubName={getClubName}
            handleCancelRegistration={handleCancelRegistration}
            handleCreateClub={handleCreateClub}
            isClubFormOpen={isClubFormOpen}
            loadHomeData={loadHomeData}
            newClubDesc={newClubDesc}
            newClubName={newClubName}
            openCreateEventModal={openCreateEventModal}
            openEventDetail={openEventDetail}
            selectedClubId={selectedClubId}
            setIsClubFormOpen={setIsClubFormOpen}
            setNewClubDesc={setNewClubDesc}
            setNewClubName={setNewClubName}
            setSelectedClubId={setSelectedClubId}
            upcomingEvents={upcomingEvents}
            visibleClubs={visibleClubs}
          />
        )}

        {/* 3. ETKİNLİK DETAY EKRANI */}
        {effectiveView === 'detail' && selectedEvent && (
          <EventDetail
            actionLoading={actionLoading}
            getClubName={getClubName}
            handleCancelRegistration={handleCancelRegistration}
            handleRegisterEvent={handleRegisterEvent}
            myRegs={myRegs}
            navigateTo={navigateTo}
            selectedEvent={selectedEvent}
          />
        )}

        {/* 4. CANLI DASHBOARD */}
        {effectiveView === 'dashboard' && (
          <LiveDashboard
            getEventTitle={getEventTitle}
            handleResetLiveStats={handleResetLiveStats}
            handleStartLiveStream={handleStartLiveStream}
            handleStopLiveStream={handleStopLiveStream}
            isStreaming={isStreaming}
            liveEvents={liveEvents}
            liveStats={liveStats}
            wsStatus={wsStatus}
          />
        )}

        {/* 5. YENİ ETKİNLİK EKLEME PENCERESİ (MODAL) */}
        {isAuthenticated && isCreateModalOpen && (
          <CreateEventModal
            closeCreateEventModal={closeCreateEventModal}
            clubs={clubs}
            createLoading={createLoading}
            handleCreateEvent={handleCreateEvent}
            newEventCapacity={newEventCapacity}
            newEventClubId={newEventClubId}
            newEventDesc={newEventDesc}
            newEventStartTime={newEventStartTime}
            newEventTitle={newEventTitle}
            setNewEventCapacity={setNewEventCapacity}
            setNewEventClubId={setNewEventClubId}
            setNewEventDesc={setNewEventDesc}
            setNewEventStartTime={setNewEventStartTime}
            setNewEventTitle={setNewEventTitle}
          />
        )}
      </main>
    </div>
  );
}

