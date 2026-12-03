import { useEffect, useRef, useState } from 'react';
import { WS_URL, formatAction, formatTimeOnly } from '../utils/api';
import { styles } from '../styles/theme';

export default function LiveDashboard({ isAuthenticated, getEventTitle, setNotice }) {
  const wsRef = useRef(null);
  const recentTimestampsRef = useRef([]);
  const reconnectTimerRef = useRef(null);
  const reconnectAttemptRef = useRef(0);
  const shouldStreamRef = useRef(false);
  const unmountedRef = useRef(false);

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

  function clearReconnectTimer() {
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
  }

  function connectLiveSocket() {
    if (!isAuthenticated || unmountedRef.current || !shouldStreamRef.current) return;

    if (
      wsRef.current &&
      (wsRef.current.readyState === WebSocket.OPEN ||
        wsRef.current.readyState === WebSocket.CONNECTING)
    ) {
      if (wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'start' }));
        setIsStreaming(true);
      }
      return;
    }

    clearReconnectTimer();
    setWsStatus('Bağlanıyor');

    const socket = new WebSocket(WS_URL);
    wsRef.current = socket;

    socket.onopen = () => {
      if (unmountedRef.current || !shouldStreamRef.current) {
        socket.close();
        return;
      }
      reconnectAttemptRef.current = 0;
      clearReconnectTimer();
      setWsStatus('Bağlı');
      socket.send(JSON.stringify({ type: 'start' }));
      setIsStreaming(true);
    };

    socket.onmessage = (event) => {
      if (!shouldStreamRef.current || unmountedRef.current) return;

      let msg;
      try {
        msg = JSON.parse(event.data);
      } catch {
        return;
      }
      if (!msg || !msg.action) return;

      const now = Date.now();
      recentTimestampsRef.current = [
        ...recentTimestampsRef.current.filter((t) => now - t <= 1000),
        now,
      ];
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
      setIsStreaming(false);
    };

    socket.onclose = () => {
      wsRef.current = null;
      setIsStreaming(false);

      if (!unmountedRef.current && shouldStreamRef.current && isAuthenticated) {
        reconnectAttemptRef.current += 1;
        const delayMs = Math.min(1000 * 2 ** (reconnectAttemptRef.current - 1), 10000);
        setWsStatus(`Bağlantı koptu, yeniden bağlanılıyor (${Math.round(delayMs / 1000)} sn)...`);

        clearReconnectTimer();
        reconnectTimerRef.current = setTimeout(() => {
          connectLiveSocket();
        }, delayMs);
      } else {
        setWsStatus('Bağlı Değil');
      }
    };
  }

  function handleStartLiveStream() {
    setNotice(null);
    shouldStreamRef.current = true;
    connectLiveSocket();
  }

  function handleStopLiveStream() {
    shouldStreamRef.current = false;
    clearReconnectTimer();
    reconnectAttemptRef.current = 0;

    if (wsRef.current) {
      if (wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'stop' }));
      }
      wsRef.current.close();
      wsRef.current = null;
    }

    setIsStreaming(false);
    setWsStatus('Bağlı Değil');
    setLiveStats((prev) => ({ ...prev, eventsPerSec: 0 }));
  }

  function handleResetLiveStats() {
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
    unmountedRef.current = false;

    const interval = setInterval(() => {
      const now = Date.now();
      recentTimestampsRef.current = recentTimestampsRef.current.filter((t) => now - t <= 1000);
      setLiveStats((prev) =>
        prev.eventsPerSec !== recentTimestampsRef.current.length
          ? { ...prev, eventsPerSec: recentTimestampsRef.current.length }
          : prev
      );
    }, 500);

    return () => {
      unmountedRef.current = true;
      shouldStreamRef.current = false;
      clearReconnectTimer();
      clearInterval(interval);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, []);

  return (
    <div style={styles.sectionStack}>
      <section style={styles.card}>
        <div style={styles.cardHeader}>
          <div>
            <h2 style={styles.h2}>Canlı Etkinlik ve Aktivite Paneli</h2>
            <div style={styles.mutedSmall}>
              Bağlantı Durumu: <strong>{wsStatus}</strong> • Akış:{' '}
              <strong>{isStreaming ? 'Aktif' : 'Durduruldu'}</strong> • Kaynak:{' '}
              <code>{WS_URL}</code>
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
            Henüz canlı olay akışı başlamadı. Verileri görmek için <strong>Canlı Akışı Başlat</strong>{' '}
            butonuna tıklayın.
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
  );
}