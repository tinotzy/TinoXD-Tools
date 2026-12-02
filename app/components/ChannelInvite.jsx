"use client";
import { useEffect, useState } from "react";

const CHANNEL_URL = "https://whatsapp.com/channel/0029VbEMo338PgsCvPgMeJ25";
const DISMISS_KEY = "tinoxd-channel-invite-dismissed";

export default function ChannelInvite() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    try {
      if (sessionStorage.getItem(DISMISS_KEY)) return;
    } catch {}
    const timer = window.setTimeout(() => setOpen(true), 1400);
    return () => window.clearTimeout(timer);
  }, []);

  function dismiss() {
    setOpen(false);
    try { sessionStorage.setItem(DISMISS_KEY, "1"); } catch {}
  }

  if (!open) return null;

  return (
    <div className="channel-invite-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) dismiss();
    }}>
      <section className="channel-invite" role="dialog" aria-modal="true" aria-labelledby="channel-invite-title">
        <button className="channel-invite-close" type="button" aria-label="Tutup" onClick={dismiss}>×</button>
        <div className="channel-invite-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none"><path d="M20.2 11.7a8.2 8.2 0 0 1-12.1 7.2L4 20l1.1-3.9a8.2 8.2 0 1 1 15.1-4.4Z" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/><path d="M8.7 8.4c.3-.6.6-.6.9-.6h.4c.2 0 .4.1.5.4l.7 1.6c.1.2.1.4-.1.6l-.5.6c-.2.2-.2.4-.1.6.5.9 1.2 1.6 2.1 2.1.2.1.4.1.6-.1l.7-.8c.2-.2.4-.2.6-.1l1.5.7c.3.1.4.3.4.5 0 .3-.1.8-.5 1.1-.4.4-1 .6-1.6.5-1-.1-2.3-.7-3.6-1.9-1.4-1.3-2-2.7-2.1-3.7-.1-.6.1-1.1.5-1.5Z" fill="currentColor"/></svg>
        </div>
        <span className="channel-invite-eyebrow">STAY CONNECTED</span>
        <h2 id="channel-invite-title">Ikuti Saluran WhatsApp TinoXD</h2>
        <p>Dapatkan kabar terbaru, pembaruan fitur, dan informasi seputar TinoXD langsung dari saluran resmi.</p>
        <a className="channel-invite-action" href={CHANNEL_URL} target="_blank" rel="noopener noreferrer" onClick={dismiss}>Kunjungi Saluran <span aria-hidden="true">↗</span></a>
        <button className="channel-invite-later" type="button" onClick={dismiss}>Mungkin nanti</button>
      </section>
    </div>
  );
}
