import { useEffect, useRef, useState } from 'react';
import { Bot, Send, X, AlertCircle, Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { useAuth } from '../lib/auth';
import { Link } from 'react-router-dom';

type Msg = { role: 'user' | 'assistant'; text: string };


function MessageContent({ text }: { text: string }) {
  const parts = text.split(/(\/tours\/[0-9a-fA-F-]{36})/g);

  return (
    <>
      {parts.map((part, index) => {
        if (/^\/tours\/[0-9a-fA-F-]{36}$/.test(part)) {
          return (
            <Link
              key={index}
              to={part}
              className="my-1 inline-flex rounded-lg bg-forest px-3 py-1.5 text-xs font-medium text-white transition hover:opacity-80"
            >
              Открыть тур →
            </Link>
          );
        }

        return <span key={index}>{part}</span>;
      })}
    </>
  );
}


export function AssistantWidget({ tourId }: { tourId?: string }) {
  const { t, i18n } = useTranslation();
  const { session } = useAuth();
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [loadingHistory, setLoadingHistory] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const ru = i18n.language.startsWith('ru');

  const status = useQuery({
    queryKey: ['ai-status'],
    enabled: open && !!session,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke('ai-assistant', {
        body: { action: 'status' },
      });
      if (error) return { configured: false };
      return data as { configured: boolean; mode?: string };
    },
  });

  useEffect(() => {
    if (!open || !session || !status.data?.configured) return;
    let cancelled = false;
    setLoadingHistory(true);
    supabase.functions.invoke('ai-assistant', { body: { action: 'history' } })
      .then(({ data, error }) => {
        if (!cancelled && !error && Array.isArray(data?.messages)) {
          setMsgs(data.messages as Msg[]);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingHistory(false);
      });
    return () => { cancelled = true; };
  }, [open, session?.user.id, status.data?.configured]);

  useEffect(() => {
    end.current?.scrollIntoView({ behavior: 'smooth' });
  }, [msgs, busy]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const message = text.trim();
    if (!message || busy) return;
    setMsgs(old => [...old, { role: 'user', text: message }]);
    setText('');
    setBusy(true);
    setError('');
    try {
      const { data, error: requestError } = await supabase.functions.invoke('ai-assistant', {
        body: { action: 'chat', message, tourId, lang: i18n.language },
      });
      if (requestError || !data?.reply) throw new Error(data?.error || t('ai_error'));
      setMsgs(old => [...old, { role: 'assistant', text: String(data.reply) }]);
    } catch (e) {
      setError(e instanceof Error ? e.message : t('ai_error'));
    } finally {
      setBusy(false);
    }
  }

  async function newChat() {
    if (busy) return;
    setBusy(true);
    setError('');
    const { error: requestError } = await supabase.functions.invoke('ai-assistant', {
      body: { action: 'new' },
    });
    if (requestError) setError(t('ai_error'));
    else setMsgs([]);
    setBusy(false);
  }

  return (
    <>
      <button className="fixed bottom-4 right-4 z-[1400] flex items-center gap-2 rounded-full bg-forest px-4 py-3 text-cream shadow-soft transition hover:-translate-y-0.5" onClick={() => setOpen(!open)} aria-label={t('ai_title')}>
        <Bot className="h-5 w-5" />{t('ai_title')}
      </button>
      {open && (
        <section className="card fixed bottom-20 right-4 z-[1400] flex h-[30rem] w-[calc(100vw-2rem)] max-w-sm flex-col overflow-hidden" aria-label={t('ai_title')}>
          <header className="section-dark flex items-center justify-between px-4 py-3">
            <div><p className="font-serif text-xl">{t('ai_title')}</p><p className="text-xs opacity-75">{status.data?.mode === 'hybrid' ? (ru ? 'Supabase + GPT' : 'Supabase + GPT') : t('ai_sub')}</p></div>
            <div className="flex items-center gap-3">
              <button onClick={newChat} disabled={busy || !session} aria-label={ru ? 'Новый чат' : 'New chat'} title={ru ? 'Новый чат' : 'New chat'}><Plus className="h-5 w-5" /></button>
              <button onClick={() => setOpen(false)} aria-label="Close"><X className="h-5 w-5" /></button>
            </div>
          </header>
          {!session ? <div className="p-5 text-sm"><p>{t('ai_login')}</p><Link className="btn btn-primary mt-3" to="/login">{t('login')}</Link></div>
            : status.isLoading || loadingHistory ? <p className="p-5 text-sm text-mute">…</p>
            : !status.data?.configured ? <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center text-sm"><AlertCircle className="h-8 w-8 text-terra" /><p className="font-semibold">{t('ai_unavailable')}</p><p className="text-mute">{t('ai_unavailable_t')}</p></div>
            : <>
              <div className="flex-1 space-y-2 overflow-auto p-3 text-sm">
                {!msgs.length && <p className="text-mute">{tourId ? t('ai_hint_tour') : t('ai_hint')}</p>}
                
{msgs.map((m, i) => (
  <div
    key={i}
    className={`max-w-[85%] whitespace-pre-line rounded-2xl px-3 py-2 ${
      m.role === 'user'
        ? 'ml-auto bg-terra text-white'
        : 'bg-sand'
    }`}
  >
    <MessageContent text={m.text} />
  </div>
))}

                {busy && <p className="text-mute">…</p>}
                {error && <p className="text-terra" role="alert">{error}</p>}
                <div ref={end} />
              </div>
              <form onSubmit={send} className="flex gap-2 border-t border-sand p-2">
                <input className="input" value={text} maxLength={500} onChange={e => setText(e.target.value)} placeholder={ru ? 'Туры в Алматы до 100000 ₸...' : 'Tours in Almaty under 100000 KZT...'} />
                <button className="btn btn-primary !px-3" disabled={busy || !text.trim()} aria-label={t('send')}><Send className="h-4 w-4" /></button>
              </form>
              <p className="px-3 pb-2 text-[11px] text-mute">{t('ai_disclaimer')}</p>
            </>}
        </section>
      )}
    </>
  );
}
