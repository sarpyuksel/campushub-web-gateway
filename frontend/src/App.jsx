import { useEffect, useRef, useState } from 'react';

const API = {
  auth: '/api/auth',
  event: '/api/event',
  reg: '/api/reg',
};

const WS_URL = 'ws://localhost:4004/live';
const TOKEN_KEY = 'campushub_token';
const USER_KEY = 'campushub_user';

const INITIAL_OCCUPANCY = {
  1: 28,
  2: 40,
  3: 2,
};

const ACTION_LABELS = {
  VIEW: 'Görüntüleme',
  CLICK: 'Tıklama',
  REGISTER: 'Kayıt',
  CANCEL: 'İptal',
};

const CATEGORY_LABELS = {
  TECHNOLOGY: 'Teknoloji',
  SPORT: 'Spor',
  ART: 'Sanat',
  CAREER: 'Kariyer',
  SOCIAL: 'Sosyal',
  OTHER: 'Genel',
};

const REG_STATUS_LABELS = {
  REGISTERED: 'Kayıtlı',
  CANCELLED: 'İptal Edildi',
};

const FONT_FAMILY =
  '"Inter", "Segoe UI", Roboto, "Helvetica Neue", Arial, system-ui, -apple-system, sans-serif';

function formatAction(action) {
  return ACTION_LABELS[action] || action || 'Olay';
}

function formatCategory(category) {
  return CATEGORY_LABELS[category] || category || 'Genel';
}

function formatRegStatus(status) {
  return REG_STATUS_LABELS[status] || status || 'Bilinmiyor';
}

function formatDateTime(isoString) {
  if (!isoString) return 'Belirtilmemiş';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return date.toLocaleString('tr-TR', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function formatTimeOnly(isoString) {
  if (!isoString) return '--:--:--';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return date.toLocaleTimeString('tr-TR');
}

async function apiRequest(baseUrl, path, { method = 'GET', body, token, timeoutMs = 8000 } = {}) {
  const headers = {};
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let res;
  try {
    res = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
  } catch (err) {
    clearTimeout(timer);
    if (err?.name === 'AbortError') {
      const error = new Error('İstek zaman aşımına uğradı. Servis şu an yanıt vermiyor.');
      error.kind = 'system';
      error.status = 504;
      throw error;
    }
    const error = new Error('Servise bağlanılamadı. Mock servislerin çalıştığını kontrol edin.');
    error.kind = 'system';
    error.status = 503;
    throw error;
  }
  clearTimeout(timer);

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const code = data.error || '';
    const isRuleOrClientIssue =
      res.status === 400 ||
      res.status === 401 ||
      res.status === 404 ||
      res.status === 409 ||
      code === 'EVENT_FULL' ||
      code === 'ALREADY_REGISTERED' ||
      code === 'INVALID_CREDENTIALS';

    let friendlyMessage = data.message || `İstek tamamlanamadı (${res.status})`;
    if (code === 'EVENT_FULL') {
      friendlyMessage = 'Bu etkinliğin kontenjanı dolu olduğu için yeni kayıt alınamıyor.';
    } else if (code === 'ALREADY_REGISTERED') {
      friendlyMessage = 'Bu etkinliğe zaten kayıtlısınız.';
    } else if (code === 'INVALID_CREDENTIALS') {
      friendlyMessage = 'E-posta adresi veya şifre hatalı.';
    }

    const error = new Error(friendlyMessage);
    error.kind = isRuleOrClientIssue ? 'warning' : 'system';
    error.code = code;
    error.status = res.status;
    throw error;
  }
  return data;
}

export default function App() {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY) || '');
  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(USER_KEY) || 'null');
    } catch {
      return null;
    }
  });

  const isAuthenticated = Boolean(token && user);

  const [view, setView] = useState(() => {
    const savedToken = localStorage.getItem(TOKEN_KEY);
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
  const [email, setEmail] = useState('test@campus.edu');
  const [password, setPassword] = useState('123456');

  const [clubs, setClubs] = useState([]);
  const [events, setEvents] = useState([]);
  const [myRegs, setMyRegs] = useState([]);
  const [selectedClubId, setSelectedClubId] = useState('');
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [occupancyMap, setOccupancyMap] = useState(() => ({ ...INITIAL_OCCUPANCY }));
  const [fullEventIds, setFullEventIds] = useState(() => []);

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
  const [newEventCategory, setNewEventCategory] = useState('AUTO');

  const wsRef = useRef(null);
  const recentTimestampsRef = useRef([]);
  const [wsStatus, setWsStatus] = useState('Bağlı Değil');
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
    setNotice({
      type: err?.kind === 'warning' ? 'warning' : 'error',
      message: err?.message || 'Beklenmeyen bir durum oluştu.',
    });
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

  async function fetchCurrentUser(activeToken, fallbackUserId) {
    const me = await apiRequest(API.auth, '/me', { token: activeToken });
    const userObj = { id: me.id ?? fallbackUserId, name: me.name, email: me.email, role: me.role };
    setUser(userObj);
    localStorage.setItem(USER_KEY, JSON.stringify(userObj));
    return userObj;
  }

  async function loadHomeData(activeToken = token, clubFilter = selectedClubId) {
    if (!activeToken) return;
    setLoading(true);
    setNotice(null);
    try {
      const eventPath = clubFilter ? `/events?clubId=${clubFilter}` : '/events';
      const [clubsData, eventsData, regsData] = await Promise.all([
        apiRequest(API.event, '/clubs'),
        apiRequest(API.event, eventPath),
        apiRequest(API.reg, '/registrations/me', { token: activeToken }),
      ]);
      setClubs(clubsData);
      setEvents(eventsData);
      setMyRegs(regsData);

      setOccupancyMap((prev) => {
        const next = { ...prev };
        for (const ev of eventsData) {
          const eid = Number(ev.id);
          if (typeof next[eid] !== 'number') {
            next[eid] = typeof INITIAL_OCCUPANCY[eid] === 'number' ? INITIAL_OCCUPANCY[eid] : 0;
          }
        }
        return next;
      });
    } catch (err) {
      if (err?.status === 401) {
        handleLogout();
        return;
      }
      setFromError(err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (isAuthenticated && effectiveView === 'home') {
      loadHomeData(token, selectedClubId);
    }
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
    setNewEventCategory('AUTO');
    setIsCreateModalOpen(true);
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
      ...(newEventCategory !== 'AUTO' ? { category: newEventCategory } : {}),
    };

    setCreateLoading(true);
    setNotice(null);
    try {
      const created = await apiRequest(API.event, '/events', {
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
        category: created?.category ?? (newEventCategory !== 'AUTO' ? newEventCategory : 'OTHER'),
      };

      setOccupancyMap((prev) => ({
        ...prev,
        [Number(createdEvent.id)]: 0,
      }));

      if (selectedClubId && String(selectedClubId) !== String(createdEvent.clubId)) {
        setSelectedClubId('');
      } else {
        setEvents((prev) => [createdEvent, ...prev]);
      }

      setIsCreateModalOpen(false);
      setNotice({
        type: 'success',
        message: `"${createdEvent.title}" etkinliği başarıyla oluşturuldu.`,
      });
    } catch (err) {
      if (err?.status === 404) {
        setNotice({
          type: 'error',
          message: 'Event servisinde (4002) POST /events uç noktası henüz tanımlı değil (404).',
        });
      } else {
        setFromError(err);
      }
    } finally {
      setCreateLoading(false);
    }
  }

  function connectLiveSocket(autoStart = true) {
    if (!isAuthenticated) return;

    if (
      wsRef.current &&
      (wsRef.current.readyState === WebSocket.OPEN || wsRef.current.readyState === WebSocket.CONNECTING)
    ) {
      if (autoStart && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'start' }));
        setIsStreaming(true);
      }
      return;
    }

    setWsStatus('Bağlanıyor');
    const socket = new WebSocket(WS_URL);
    wsRef.current = socket;

    socket.onopen = () => {
      setWsStatus('Bağlı');
      if (autoStart) {
        socket.send(JSON.stringify({ type: 'start' }));
        setIsStreaming(true);
      }
    };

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

    socket.onerror = () => {
      setWsStatus('Bağlı Değil');
      setIsStreaming(false);
    };

    socket.onclose = () => {
      setWsStatus('Bağlı Değil');
      setIsStreaming(false);
    };
  }

  function handleStartLiveStream() {
    if (!isAuthenticated) {
      setView('auth');
      return;
    }
    setNotice(null);
    if (!wsRef.current || wsRef.current.readyState === WebSocket.CLOSED) {
      connectLiveSocket(true);
      return;
    }
    if (wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'start' }));
      setIsStreaming(true);
    }
  }

  function handleStopLiveStream() {
    if (!isAuthenticated) {
      setView('auth');
      return;
    }
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'stop' }));
    }
    setIsStreaming(false);
    setLiveStats((prev) => ({ ...prev, eventsPerSec: 0 }));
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

  useEffect(() => {
    return () => {
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, []);

  async function handleAuthSubmit(e) {
    e.preventDefault();
    setLoading(true);
    setNotice(null);
    try {
      if (authMode === 'register') {
        await apiRequest(API.auth, '/register', {
          method: 'POST',
          body: { name, email, password },
        });
        setAuthMode('login');
        setNotice({ type: 'success', message: 'Kayıt işleminiz tamamlandı. Şimdi giriş yapabilirsiniz.' });
        return;
      }

      const loginRes = await apiRequest(API.auth, '/login', {
        method: 'POST',
        body: { email, password },
      });

      localStorage.setItem(TOKEN_KEY, loginRes.token);
      setToken(loginRes.token);
      await fetchCurrentUser(loginRes.token, loginRes.userId);
      setView('home');
    } catch (err) {
      setFromError(err);
    } finally {
      setLoading(false);
    }
  }

  function handleLogout() {
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    setIsStreaming(false);
    setWsStatus('Bağlı Değil');

    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    setToken('');
    setUser(null);
    setMyRegs([]);
    setSelectedEvent(null);
    setIsCreateModalOpen(false);
    setView('auth');
    setNotice(null);
  }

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
        const clubsData = await apiRequest(API.event, '/clubs');
        setClubs(clubsData);
      }
      const detail = await apiRequest(API.event, `/events/${eventId}`);
      setSelectedEvent(detail);
      setOccupancyMap((prev) => {
        const eid = Number(detail.id);
        if (typeof prev[eid] === 'number') return prev;
        return {
          ...prev,
          [eid]: typeof INITIAL_OCCUPANCY[eid] === 'number' ? INITIAL_OCCUPANCY[eid] : 0,
        };
      });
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
      const reg = await apiRequest(API.reg, '/registrations', {
        method: 'POST',
        token,
        body: { userId: user.id, eventId },
      });

      setOccupancyMap((prev) => {
        const cap = Number(ev.capacity) || 0;
        const curr = typeof prev[eventId] === 'number' ? prev[eventId] : 0;
        return { ...prev, [eventId]: cap > 0 ? Math.min(curr + 1, cap) : curr + 1 };
      });

      setNotice({
        type: 'success',
        message: `Etkinliğe kaydınız oluşturuldu. Durum: ${formatRegStatus(reg.status)}`,
      });
      const regsData = await apiRequest(API.reg, '/registrations/me', { token });
      setMyRegs(regsData);
    } catch (err) {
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
      await apiRequest(API.reg, `/registrations/${registrationId}`, {
        method: 'DELETE',
        token,
      });

      const targetEventId =
        eventId != null
          ? Number(eventId)
          : Number(myRegs.find((r) => Number(r.registrationId) === Number(registrationId))?.eventId);

      if (targetEventId) {
        setFullEventIds((prev) => prev.filter((id) => id !== targetEventId));
        setOccupancyMap((prev) => {
          const curr = typeof prev[targetEventId] === 'number' ? prev[targetEventId] : 0;
          return { ...prev, [targetEventId]: Math.max(curr - 1, 0) };
        });
      }

      setNotice({ type: 'info', message: 'Etkinlik kaydınız iptal edildi.' });
      const regsData = await apiRequest(API.reg, '/registrations/me', { token });
      setMyRegs(regsData);
    } catch (err) {
      setFromError(err);
    } finally {
      setActionLoading(false);
    }
  }

  const activeRegistrations = myRegs.filter((r) => r.status === 'REGISTERED');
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
                      apiRequest(API.event, '/events').then(setEvents).catch(() => {});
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
        {loading && effectiveView !== 'auth' && (
          <div style={{ ...styles.banner, backgroundColor: '#eff6ff', borderColor: '#93c5fd', color: '#1e40af' }}>
            <strong>Yükleniyor:</strong> Veriler güncelleniyor...
          </div>
        )}
        {renderNotice(effectiveView === 'auth')}

        {/* 1. GİRİŞ / KAYIT EKRANI */}
        {effectiveView === 'auth' && (
          <div style={styles.authFullGrid}>
            <section style={styles.authHeroCard}>
              <div>
                <div style={styles.authBadge}>Kampüs Etkinlik & Kulüp Platformu</div>
                <h1 style={styles.authHeroTitle}>Kulüpleri keşfet, etkinliklere katıl, canlı akışı izle.</h1>
                <p style={styles.authHeroDesc}>
                  Üniversite kulüplerinin duyurularını tek ekranda takip edin, yaklaşan etkinliklerin doluluk
                  durumunu görün ve anlık kayıt/etkileşim hareketlerini canlı panelden izleyin.
                </p>
              </div>

              <div style={styles.authHighlightGrid}>
                <div style={styles.statBox}>
                  <div style={styles.statLabel}>Kulüp & Etkinlik</div>
                  <div style={styles.detailBoxValue}>Anlık Liste & Filtre</div>
                </div>
                <div style={styles.statBox}>
                  <div style={styles.statLabel}>Kontenjan Takibi</div>
                  <div style={styles.detailBoxValue}>Net Doluluk Bilgisi</div>
                </div>
                <div style={styles.statBox}>
                  <div style={styles.statLabel}>Canlı Panel</div>
                  <div style={styles.detailBoxValue}>Gerçek Zamanlı Akış</div>
                </div>
              </div>
            </section>

            <section style={styles.authFormCard}>
              <div>
                <h2 style={styles.authFormTitle}>
                  {authMode === 'login' ? 'Öğrenci Hesabına Giriş Yap' : 'Yeni Öğrenci Hesabı Oluştur'}
                </h2>
                <p style={styles.authFormSubtitle}>
                  Devam etmek için öğrenci hesabınızla giriş yapın veya yeni hesap oluşturun.
                </p>

                <div style={styles.authTabRow}>
                  <button
                    type="button"
                    style={authMode === 'login' ? styles.primaryBtn : styles.secondaryBtn}
                    onClick={() => {
                      setAuthMode('login');
                      setNotice(null);
                    }}
                  >
                    Giriş Yap
                  </button>
                  <button
                    type="button"
                    style={authMode === 'register' ? styles.primaryBtn : styles.secondaryBtn}
                    onClick={() => {
                      setAuthMode('register');
                      setNotice(null);
                    }}
                  >
                    Kayıt Ol
                  </button>
                </div>

                <form onSubmit={handleAuthSubmit} style={styles.authForm}>
                  {authMode === 'register' && (
                    <div style={styles.authFieldGroup}>
                      <label style={styles.label}>Ad Soyad</label>
                      <input
                        style={styles.authInput}
                        type="text"
                        placeholder="Örn: Ayşe Demir"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        required
                      />
                    </div>
                  )}

                  <div style={styles.authFieldGroup}>
                    <label style={styles.label}>E-posta Adresi</label>
                    <input
                      style={styles.authInput}
                      type="email"
                      placeholder="ornek@universite.edu.tr"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                    />
                  </div>

                  <div style={styles.authFieldGroup}>
                    <label style={styles.label}>Şifre</label>
                    <input
                      style={styles.authInput}
                      type="password"
                      placeholder="Şifrenizi girin"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                    />
                  </div>

                  <button type="submit" style={styles.primaryBtn} disabled={loading}>
                    {loading
                      ? 'İşleniyor...'
                      : authMode === 'login'
                      ? 'Giriş Yap'
                      : 'Kaydı Tamamla'}
                  </button>
                </form>
              </div>

              <div style={styles.authHintBox}>
                Test hesabı bilgileri: <strong>test@campus.edu</strong> / <strong>123456</strong>
              </div>
            </section>
          </div>
        )}

        {/* 2. ANA SAYFA */}
        {effectiveView === 'home' && (
          <div style={styles.sectionStack}>
            <div style={styles.wideSplitGrid}>
              <section style={styles.card}>
                <div style={styles.cardHeader}>
                  <h2 style={styles.h2}>Kulüpler</h2>
                  <span style={styles.countTag}>
                    {selectedClubId ? '1 seçili' : `${clubs.length} kulüp`}
                  </span>
                </div>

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
                    <button style={styles.secondaryBtn} onClick={() => loadHomeData(token, selectedClubId)}>
                      Yenile
                    </button>
                  </div>
                </div>

                {events.length === 0 ? (
                  <p style={styles.emptyText}>Seçili filtreye uygun etkinlik bulunamadı.</p>
                ) : (
                  <div style={styles.eventsGrid}>
                    {events.map((ev) => {
                      const isRegistered = activeRegistrations.some((r) => Number(r.eventId) === Number(ev.id));
                      const occ = getOccupancyInfo(ev);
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
                            <div style={styles.itemMeta}>
                              <div>
                                <strong>Kulüp:</strong> {getClubName(ev.clubId)}
                              </div>
                              <div>
                                <strong>Doluluk:</strong> {occ.current}/{occ.capacity} kişi •{' '}
                                <strong>Alan:</strong> {formatCategory(ev.category)}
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
                            onClick={() => handleCancelRegistration(reg.registrationId, reg.eventId)}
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
        )}

        {/* 3. ETKİNLİK DETAY EKRANI */}
        {effectiveView === 'detail' &&
          selectedEvent &&
          (() => {
            const occ = getOccupancyInfo(selectedEvent);
            const existing = activeRegistrations.find((r) => Number(r.eventId) === Number(selectedEvent.id));

            return (
              <div style={styles.card}>
                <div style={styles.backRow}>
                  <button style={styles.secondaryBtn} onClick={() => navigateTo('home')}>
                    ← Ana Sayfaya Dön
                  </button>
                </div>

                <div style={styles.badgeRow}>
                  <h1 style={styles.detailTitle}>{selectedEvent.title}</h1>
                  <span style={styles.neutralTag}>{formatCategory(selectedEvent.category)}</span>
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

                {existing ? (
                  <div style={styles.regActionBox}>
                    <div style={styles.statusLine}>
                      <strong>Kayıt Durumu:</strong>{' '}
                      <span style={styles.successBadge}>{formatRegStatus(existing.status)}</span>
                    </div>
                    <button
                      style={styles.dangerBtn}
                      disabled={actionLoading}
                      onClick={() => handleCancelRegistration(existing.registrationId, selectedEvent.id)}
                    >
                      {actionLoading ? 'İşleniyor...' : 'Kaydı İptal Et'}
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
                      disabled={actionLoading}
                      onClick={() => handleRegisterEvent(selectedEvent)}
                    >
                      {actionLoading ? 'Kaydediliyor...' : 'Etkinliğe Kayıt Ol'}
                    </button>
                  </div>
                )}
              </div>
            );
          })()}

        {/* 4. CANLI DASHBOARD */}
        {effectiveView === 'dashboard' && (
          <div style={styles.sectionStack}>
            <section style={styles.card}>
              <div style={styles.cardHeader}>
                <div>
                  <h2 style={styles.h2}>Canlı Etkinlik ve Aktivite Paneli</h2>
                  <div style={styles.mutedSmall}>
                    Bağlantı Durumu: <strong>{wsStatus}</strong> • Akış:{' '}
                    <strong>{isStreaming ? 'Aktif' : 'Durduruldu'}</strong> • Kaynak: <code>{WS_URL}</code>
                  </div>
                </div>

                <div style={styles.navRow}>
                  <button style={styles.primaryBtn} onClick={handleStartLiveStream}>
                    Canlı Akışı Başlat
                  </button>
                  <button style={styles.secondaryBtn} onClick={handleStopLiveStream}>
                    Durdur
                  </button>
                  <button style={styles.dangerBtn} onClick={handleResetLiveStats}>
                    Sayaçları Sıfırla
                  </button>
                </div>
              </div>

              <div style={styles.statsGrid}>
                <div style={styles.statBox}>
                  <div style={styles.statLabel}>İşlenen Toplam Olay</div>
                  <div style={styles.statValue}>{liveStats.total}</div>
                </div>
                <div style={styles.statBox}>
                  <div style={styles.statLabel}>Saniyedeki Olay</div>
                  <div style={styles.statValue}>{liveStats.eventsPerSec}</div>
                </div>
                <div style={styles.statBox}>
                  <div style={styles.statLabel}>Görüntüleme</div>
                  <div style={styles.statValue}>{liveStats.VIEW}</div>
                </div>
                <div style={styles.statBox}>
                  <div style={styles.statLabel}>Tıklama</div>
                  <div style={styles.statValue}>{liveStats.CLICK}</div>
                </div>
                <div style={styles.statBox}>
                  <div style={styles.statLabel}>Kayıt</div>
                  <div style={styles.statValue}>{liveStats.REGISTER}</div>
                </div>
                <div style={styles.statBox}>
                  <div style={styles.statLabel}>İptal</div>
                  <div style={styles.statValue}>{liveStats.CANCEL}</div>
                </div>
              </div>
            </section>

            <section style={styles.card}>
              <div style={styles.cardHeader}>
                <h3 style={styles.h2}>Son Canlı İşlemler ({liveEvents.length})</h3>
              </div>

              {liveEvents.length === 0 ? (
                <p style={styles.emptyText}>
                  Henüz canlı olay akışı başlamadı. Verileri görmek için <strong>Canlı Akışı Başlat</strong> butonuna
                  tıklayın.
                </p>
              ) : (
                <div style={styles.liveGrid}>
                  {liveEvents.map((ev) => (
                    <div key={ev.id} style={styles.itemCard}>
                      <div style={styles.itemRowBetween}>
                        <span style={styles.liveRowText}>
                          <strong style={styles.liveTime}>{formatTimeOnly(ev.timestamp)}</strong>
                          Kullanıcı #{ev.userId} → <strong>{getEventTitle(ev.eventId)}</strong>
                        </span>
                        <span style={styles.actionTag}>{formatAction(ev.action)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* 5. YENİ ETKİNLİK EKLEME PENCERESİ (MODAL) */}
        {isAuthenticated && isCreateModalOpen && (
          <div style={styles.modalOverlay} onClick={closeCreateEventModal}>
            <div style={styles.modalCard} onClick={(e) => e.stopPropagation()}>
              <div style={styles.modalHeader}>
                <div>
                  <h2 style={styles.h2}>Yeni Etkinlik Oluştur</h2>
                  <div style={styles.mutedSmall}>
                    Etkinlik bilgilerini girin; kategori boş bırakılırsa AI servisi otomatik belirleyebilir.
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
                    <label style={styles.label}>Kategori / Alan</label>
                    <select
                      style={styles.authInput}
                      value={newEventCategory}
                      onChange={(e) => setNewEventCategory(e.target.value)}
                    >
                      <option value="AUTO">Otomatik (AI Servisi)</option>
                      <option value="TECHNOLOGY">Teknoloji</option>
                      <option value="SPORT">Spor</option>
                      <option value="ART">Sanat</option>
                      <option value="CAREER">Kariyer</option>
                      <option value="SOCIAL">Sosyal</option>
                      <option value="OTHER">Genel</option>
                    </select>
                  </div>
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
        )}
      </main>
    </div>
  );
}

const styles = {
  page: {
    minHeight: '100dvh',
    width: '100%',
    maxWidth: '100%',
    boxSizing: 'border-box',
    backgroundColor: '#f1f5f9',
    color: '#0f172a',
    fontFamily: FONT_FAMILY,
    letterSpacing: '0.012em',
    textAlign: 'left',
  },
  authPage: {
    height: '100dvh',
    maxHeight: '100dvh',
    width: '100%',
    maxWidth: '100%',
    boxSizing: 'border-box',
    backgroundColor: '#f1f5f9',
    color: '#0f172a',
    fontFamily: FONT_FAMILY,
    letterSpacing: '0.012em',
    textAlign: 'left',
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',
  },
  header: {
    width: '100%',
    boxSizing: 'border-box',
    backgroundColor: '#0f294a',
    color: '#ffffff',
    borderBottom: '1px solid #1e3a5f',
    flexShrink: 0,
  },
  headerInner: {
    width: '100%',
    boxSizing: 'border-box',
    padding: 'clamp(0.55rem, 1.1vw, 0.85rem) clamp(0.9rem, 2.2vw, 1.75rem)',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 'clamp(0.5rem, 1.2vw, 1rem)',
    flexWrap: 'wrap',
  },
  rowWrap: {
    display: 'flex',
    alignItems: 'center',
    gap: 'clamp(0.6rem, 1.5vw, 1.2rem)',
    flexWrap: 'wrap',
  },
  navRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 'clamp(0.4rem, 0.9vw, 0.75rem)',
    flexWrap: 'wrap',
  },
  authTabRow: {
    display: 'flex',
    gap: '0.5rem',
    marginBottom: '0.75rem',
    flexWrap: 'wrap',
  },
  badgeRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '0.55rem',
    flexWrap: 'wrap',
  },
  brandGroup: {
    display: 'flex',
    alignItems: 'center',
    gap: '0.65rem',
  },
  brandMark: {
    width: '2.2rem',
    height: '2.2rem',
    borderRadius: '0.5rem',
    backgroundColor: '#2563eb',
    color: '#ffffff',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontWeight: 600,
    fontSize: '0.9rem',
    flexShrink: 0,
    letterSpacing: '0.04em',
  },
  brandTitle: {
    fontSize: 'clamp(1.05rem, 1.45vw, 1.25rem)',
    fontWeight: 600,
    lineHeight: 1.2,
    letterSpacing: '0.015em',
  },
  brandSubtitle: {
    fontSize: 'clamp(0.72rem, 0.9vw, 0.82rem)',
    color: '#cbd5e1',
    letterSpacing: '0.015em',
  },
  navBtn: {
    padding: '0.48rem 0.9rem',
    borderRadius: '0.45rem',
    border: '1px solid rgba(255,255,255,0.22)',
    backgroundColor: 'transparent',
    color: '#e2e8f0',
    cursor: 'pointer',
    fontSize: 'clamp(0.82rem, 0.98vw, 0.9rem)',
    fontWeight: 500,
    letterSpacing: '0.015em',
  },
  navActiveBtn: {
    padding: '0.48rem 0.9rem',
    borderRadius: '0.45rem',
    border: '1px solid #3b82f6',
    backgroundColor: '#2563eb',
    color: '#ffffff',
    cursor: 'pointer',
    fontSize: 'clamp(0.82rem, 0.98vw, 0.9rem)',
    fontWeight: 600,
    letterSpacing: '0.015em',
  },
  userPill: {
    padding: '0.38rem 0.85rem',
    borderRadius: '999px',
    backgroundColor: 'rgba(255,255,255,0.12)',
    color: '#f8fafc',
    fontSize: 'clamp(0.78rem, 0.95vw, 0.88rem)',
    letterSpacing: '0.015em',
  },
  authHeaderTag: {
    padding: '0.32rem 0.8rem',
    borderRadius: '999px',
    backgroundColor: 'rgba(255,255,255,0.1)',
    color: '#e2e8f0',
    fontSize: 'clamp(0.76rem, 0.92vw, 0.85rem)',
    fontWeight: 500,
    letterSpacing: '0.015em',
  },
  container: {
    width: '100%',
    maxWidth: '100%',
    boxSizing: 'border-box',
    padding: 'clamp(0.9rem, 1.8vw, 1.5rem) clamp(0.9rem, 2.2vw, 1.75rem) clamp(1.5rem, 3vw, 2.5rem)',
  },
  authContainer: {
    flex: 1,
    width: '100%',
    maxWidth: '100%',
    minHeight: 0,
    boxSizing: 'border-box',
    padding: 'clamp(0.75rem, 1.5vh, 1.15rem) clamp(0.9rem, 2.2vw, 1.75rem)',
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',
  },
  authFullGrid: {
    flex: 1,
    width: '100%',
    minHeight: 0,
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 24rem), 1fr))',
    gap: 'clamp(0.9rem, 1.8vw, 1.5rem)',
    alignItems: 'stretch',
  },
  authHeroCard: {
    width: '100%',
    height: '100%',
    minHeight: 0,
    boxSizing: 'border-box',
    backgroundColor: '#ffffff',
    padding: 'clamp(1.1rem, 2vw, 1.75rem)',
    borderRadius: '0.75rem',
    border: '1px solid #e2e8f0',
    boxShadow: '0 1px 3px rgba(15, 23, 42, 0.05)',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'space-between',
    gap: '0.9rem',
  },
  authBadge: {
    display: 'inline-block',
    padding: '0.28rem 0.75rem',
    borderRadius: '999px',
    backgroundColor: '#eff6ff',
    color: '#1d4ed8',
    fontSize: 'clamp(0.74rem, 0.88vw, 0.82rem)',
    fontWeight: 600,
    letterSpacing: '0.02em',
    marginBottom: '0.85rem',
  },
  authHeroTitle: {
    margin: '0 0 0.75rem',
    fontSize: 'clamp(1.3rem, 2.1vw, 1.85rem)',
    fontWeight: 600,
    color: '#0f172a',
    lineHeight: 1.28,
    letterSpacing: '0.01em',
  },
  authHeroDesc: {
    margin: 0,
    fontSize: 'clamp(0.86rem, 1.02vw, 0.96rem)',
    color: '#475569',
    lineHeight: 1.55,
    letterSpacing: '0.012em',
  },
  authHighlightGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
    gap: 'clamp(0.55rem, 1vw, 0.85rem)',
  },
  authFormCard: {
    width: '100%',
    height: '100%',
    minHeight: 0,
    boxSizing: 'border-box',
    backgroundColor: '#ffffff',
    padding: 'clamp(1.05rem, 1.8vw, 1.6rem) clamp(1.2rem, 2.2vw, 1.85rem)',
    borderRadius: '0.75rem',
    border: '1px solid #e2e8f0',
    boxShadow: '0 1px 3px rgba(15, 23, 42, 0.05)',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'space-between',
    gap: '0.65rem',
  },
  authFormTitle: {
    margin: '0 0 0.25rem',
    fontSize: 'clamp(1.15rem, 1.65vw, 1.4rem)',
    fontWeight: 600,
    color: '#0f172a',
    letterSpacing: '0.012em',
  },
  authFormSubtitle: {
    margin: '0 0 0.75rem',
    fontSize: 'clamp(0.82rem, 0.96vw, 0.9rem)',
    color: '#475569',
    lineHeight: 1.4,
    letterSpacing: '0.012em',
  },
  authForm: {
    display: 'flex',
    flexDirection: 'column',
    gap: '0.62rem',
  },
  authFieldGroup: {
    display: 'flex',
    flexDirection: 'column',
    gap: '0.25rem',
  },
  authInput: {
    width: '100%',
    boxSizing: 'border-box',
    padding: '0.52rem 0.78rem',
    borderRadius: '0.5rem',
    border: '1px solid #cbd5e1',
    backgroundColor: '#ffffff',
    color: '#0f172a',
    fontSize: 'clamp(0.84rem, 0.96vw, 0.92rem)',
    fontFamily: FONT_FAMILY,
    letterSpacing: '0.012em',
  },
  authHintBox: {
    padding: '0.55rem 0.8rem',
    borderRadius: '0.5rem',
    backgroundColor: '#f8fafc',
    border: '1px solid #e2e8f0',
    fontSize: 'clamp(0.74rem, 0.86vw, 0.82rem)',
    color: '#475569',
    letterSpacing: '0.012em',
  },
  sectionStack: {
    width: '100%',
    display: 'flex',
    flexDirection: 'column',
    gap: 'clamp(0.9rem, 1.6vw, 1.35rem)',
  },
  wideSplitGrid: {
    width: '100%',
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 22rem), 1fr))',
    gap: 'clamp(0.9rem, 1.6vw, 1.35rem)',
    alignItems: 'start',
  },
  eventsGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 16.5rem), 1fr))',
    gap: 'clamp(0.7rem, 1.25vw, 1rem)',
  },
  regsGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 20rem), 1fr))',
    gap: 'clamp(0.7rem, 1.25vw, 1rem)',
  },
  detailMetaGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 14rem), 1fr))',
    gap: 'clamp(0.7rem, 1.25vw, 1rem)',
    marginTop: '0.85rem',
  },
  liveGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 20rem), 1fr))',
    gap: 'clamp(0.55rem, 1vw, 0.85rem)',
  },
  statsGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 9.5rem), 1fr))',
    gap: 'clamp(0.65rem, 1.15vw, 1rem)',
    marginTop: '0.95rem',
  },
  statBox: {
    padding: 'clamp(0.65rem, 1.15vw, 0.95rem)',
    borderRadius: '0.65rem',
    backgroundColor: '#f8fafc',
    border: '1px solid #e2e8f0',
    minWidth: 0,
  },
  statLabel: {
    fontSize: 'clamp(0.72rem, 0.88vw, 0.82rem)',
    color: '#475569',
    fontWeight: 600,
    letterSpacing: '0.015em',
  },
  statValue: {
    fontSize: 'clamp(1.2rem, 1.9vw, 1.55rem)',
    fontWeight: 600,
    color: '#0f294a',
    marginTop: '0.3rem',
    letterSpacing: '0.01em',
  },
  detailBoxValue: {
    fontSize: 'clamp(0.9rem, 1.2vw, 1.06rem)',
    fontWeight: 600,
    color: '#0f294a',
    marginTop: '0.3rem',
    letterSpacing: '0.012em',
  },
  detailSubValue: {
    fontSize: 'clamp(0.76rem, 0.9vw, 0.85rem)',
    marginTop: '0.25rem',
    fontWeight: 600,
    letterSpacing: '0.012em',
  },
  card: {
    width: '100%',
    boxSizing: 'border-box',
    backgroundColor: '#ffffff',
    padding: 'clamp(1rem, 1.8vw, 1.5rem)',
    borderRadius: '0.75rem',
    border: '1px solid #e2e8f0',
    boxShadow: '0 1px 3px rgba(15, 23, 42, 0.05)',
    minWidth: 0,
  },
  detailTitle: {
    margin: 0,
    fontSize: 'clamp(1.25rem, 1.9vw, 1.55rem)',
    fontWeight: 600,
    color: '#0f172a',
    letterSpacing: '0.012em',
  },
  pageSubtitle: {
    margin: '0.45rem 0 1.1rem',
    fontSize: 'clamp(0.86rem, 1.04vw, 0.95rem)',
    color: '#475569',
    lineHeight: 1.55,
    letterSpacing: '0.012em',
  },
  cardHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: '0.75rem',
    marginBottom: '0.9rem',
    flexWrap: 'wrap',
  },
  h2: {
    margin: 0,
    fontSize: 'clamp(1rem, 1.35vw, 1.18rem)',
    fontWeight: 600,
    color: '#0f172a',
    letterSpacing: '0.012em',
  },
  backRow: {
    marginBottom: '1rem',
  },
  filterRow: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: '0.5rem',
    marginBottom: '0.95rem',
  },
  filterBtn: {
    padding: '0.4rem 0.85rem',
    borderRadius: '999px',
    border: '1px solid #cbd5e1',
    backgroundColor: '#f8fafc',
    color: '#334155',
    cursor: 'pointer',
    fontSize: 'clamp(0.8rem, 0.95vw, 0.88rem)',
    fontWeight: 500,
    letterSpacing: '0.015em',
  },
  filterActiveBtn: {
    padding: '0.4rem 0.85rem',
    borderRadius: '999px',
    border: '1px solid #1d4ed8',
    backgroundColor: '#1d4ed8',
    color: '#ffffff',
    cursor: 'pointer',
    fontSize: 'clamp(0.8rem, 0.95vw, 0.88rem)',
    fontWeight: 600,
    letterSpacing: '0.015em',
  },
  label: {
    fontSize: 'clamp(0.8rem, 0.92vw, 0.88rem)',
    fontWeight: 600,
    color: '#334155',
    letterSpacing: '0.012em',
  },
  primaryBtn: {
    padding: '0.54rem 1.05rem',
    borderRadius: '0.5rem',
    border: 'none',
    backgroundColor: '#1d4ed8',
    color: '#ffffff',
    cursor: 'pointer',
    fontSize: 'clamp(0.82rem, 0.96vw, 0.9rem)',
    fontWeight: 600,
    letterSpacing: '0.015em',
  },
  secondaryBtn: {
    padding: '0.5rem 0.95rem',
    borderRadius: '0.5rem',
    border: '1px solid #cbd5e1',
    backgroundColor: '#f8fafc',
    color: '#1e293b',
    cursor: 'pointer',
    fontSize: 'clamp(0.8rem, 0.94vw, 0.88rem)',
    fontWeight: 500,
    letterSpacing: '0.015em',
  },
  dangerBtn: {
    padding: '0.5rem 0.95rem',
    borderRadius: '0.5rem',
    border: 'none',
    backgroundColor: '#dc2626',
    color: '#ffffff',
    cursor: 'pointer',
    fontSize: 'clamp(0.8rem, 0.94vw, 0.88rem)',
    fontWeight: 600,
    letterSpacing: '0.015em',
  },
  stackList: {
    display: 'flex',
    flexDirection: 'column',
    gap: '0.65rem',
  },
  itemCard: {
    padding: 'clamp(0.75rem, 1.25vw, 1rem)',
    borderRadius: '0.65rem',
    backgroundColor: '#f8fafc',
    border: '1px solid #e2e8f0',
    minWidth: 0,
  },
  eventGridCard: {
    padding: 'clamp(0.8rem, 1.3vw, 1.05rem)',
    borderRadius: '0.65rem',
    backgroundColor: '#f8fafc',
    border: '1px solid #e2e8f0',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'space-between',
    minWidth: 0,
  },
  cardActionFooter: {
    marginTop: '0.9rem',
  },
  itemRowBetween: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: '0.75rem',
    flexWrap: 'wrap',
  },
  itemTitle: {
    fontSize: 'clamp(0.9rem, 1.08vw, 0.98rem)',
    fontWeight: 600,
    color: '#0f172a',
    letterSpacing: '0.015em',
  },
  eventCardTitle: {
    fontSize: 'clamp(0.94rem, 1.12vw, 1.02rem)',
    fontWeight: 600,
    color: '#0f172a',
    letterSpacing: '0.02em',
  },
  itemDesc: {
    fontSize: 'clamp(0.82rem, 0.95vw, 0.88rem)',
    color: '#475569',
    marginTop: '0.25rem',
    lineHeight: 1.5,
    letterSpacing: '0.012em',
  },
  itemMeta: {
    fontSize: 'clamp(0.8rem, 0.92vw, 0.86rem)',
    color: '#475569',
    marginTop: '0.45rem',
    display: 'flex',
    flexDirection: 'column',
    gap: '0.25rem',
    lineHeight: 1.45,
    letterSpacing: '0.012em',
  },
  successBadge: {
    padding: '0.2rem 0.6rem',
    borderRadius: '999px',
    backgroundColor: '#dcfce7',
    color: '#166534',
    fontSize: 'clamp(0.72rem, 0.84vw, 0.78rem)',
    fontWeight: 600,
    letterSpacing: '0.015em',
  },
  fullBadge: {
    padding: '0.2rem 0.6rem',
    borderRadius: '999px',
    backgroundColor: '#fef3c7',
    color: '#92400e',
    fontSize: 'clamp(0.72rem, 0.84vw, 0.78rem)',
    fontWeight: 600,
    letterSpacing: '0.015em',
  },
  neutralTag: {
    padding: '0.22rem 0.65rem',
    borderRadius: '999px',
    backgroundColor: '#e2e8f0',
    color: '#334155',
    fontSize: 'clamp(0.74rem, 0.86vw, 0.82rem)',
    fontWeight: 500,
    letterSpacing: '0.015em',
  },
  countTag: {
    padding: '0.25rem 0.7rem',
    borderRadius: '999px',
    backgroundColor: '#eff6ff',
    color: '#1d4ed8',
    fontSize: 'clamp(0.74rem, 0.86vw, 0.82rem)',
    fontWeight: 600,
    letterSpacing: '0.015em',
  },
  actionTag: {
    padding: '0.25rem 0.65rem',
    borderRadius: '0.4rem',
    backgroundColor: '#dbeafe',
    color: '#1e40af',
    fontSize: 'clamp(0.74rem, 0.86vw, 0.82rem)',
    fontWeight: 600,
    letterSpacing: '0.015em',
  },
  regActionBox: {
    marginTop: '1.1rem',
    padding: 'clamp(0.85rem, 1.4vw, 1.15rem)',
    borderRadius: '0.65rem',
    backgroundColor: '#f8fafc',
    border: '1px solid #cbd5e1',
  },
  statusLine: {
    marginBottom: '0.55rem',
    fontSize: 'clamp(0.84rem, 1vw, 0.92rem)',
    color: '#334155',
    letterSpacing: '0.012em',
  },
  capacityHint: {
    marginBottom: '0.8rem',
    fontSize: 'clamp(0.8rem, 0.95vw, 0.88rem)',
    letterSpacing: '0.012em',
  },
  liveRowText: {
    fontSize: 'clamp(0.8rem, 0.95vw, 0.88rem)',
    color: '#1e293b',
    letterSpacing: '0.012em',
  },
  liveTime: {
    color: '#64748b',
    marginRight: '0.45rem',
  },
  banner: {
    padding: '0.75rem 1rem',
    borderRadius: '0.65rem',
    border: '1px solid transparent',
    marginBottom: '1rem',
    fontSize: 'clamp(0.84rem, 1vw, 0.92rem)',
    lineHeight: 1.5,
    letterSpacing: '0.012em',
  },
  emptyText: {
    margin: 0,
    fontSize: 'clamp(0.84rem, 1vw, 0.92rem)',
    color: '#64748b',
    letterSpacing: '0.012em',
  },
  mutedSmall: {
    fontSize: 'clamp(0.76rem, 0.9vw, 0.84rem)',
    color: '#64748b',
    marginTop: '0.15rem',
    letterSpacing: '0.012em',
  },
  modalOverlay: {
    position: 'fixed',
    inset: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '1rem',
    zIndex: 1000,
  },
  modalCard: {
    width: '100%',
    maxWidth: '32rem',
    maxHeight: '90dvh',
    overflowY: 'auto',
    boxSizing: 'border-box',
    backgroundColor: '#ffffff',
    padding: 'clamp(1.1rem, 2vw, 1.6rem)',
    borderRadius: '0.75rem',
    border: '1px solid #e2e8f0',
    boxShadow: '0 20px 35px rgba(15, 23, 42, 0.25)',
  },
  modalHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: '0.75rem',
    marginBottom: '1rem',
  },
  modalCloseBtn: {
    border: 'none',
    backgroundColor: 'transparent',
    color: '#64748b',
    fontSize: '1.1rem',
    cursor: 'pointer',
    padding: '0.2rem 0.45rem',
    borderRadius: '0.35rem',
  },
  modalRowTwo: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 11rem), 1fr))',
    gap: '0.65rem',
  },
  modalActions: {
    display: 'flex',
    justifyContent: 'flex-end',
    gap: '0.6rem',
    marginTop: '0.45rem',
    flexWrap: 'wrap',
  },
};