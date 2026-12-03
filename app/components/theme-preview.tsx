'use client';

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Download, Palette, RotateCcw, X } from 'lucide-react';

const previewHash = '#ajustar-tema';
const previewParam = 'ajustar-tema';
const previewPrefix = (userId: string) => `wally-theme-preview:${userId}:`;
const fields = [
  { label: 'Cor do módulo', variable: '--preview-accent' },
  { label: 'Fundo da página', variable: '--app-bg' },
  { label: 'Painéis', variable: '--app-surface' },
  { label: 'Cards e campos', variable: '--app-surface-soft' },
  { label: 'Texto principal', variable: '--app-text' },
  { label: 'Texto secundário', variable: '--app-text-muted' },
] as const;

type Variable = (typeof fields)[number]['variable'];
type PaletteValues = Partial<Record<Variable, string>>;
type PreviewProps = { userId: string; section: string; title: string; theme: 'light' | 'dark'; accent: string };
const isHex = (value: unknown): value is string => typeof value === 'string' && /^#[\da-f]{6}$/i.test(value);

function readPalette(key: string): PaletteValues {
  try {
    const stored = JSON.parse(window.localStorage.getItem(key) || '{}');
    return Object.fromEntries(fields.flatMap(({ variable }) => isHex(stored?.[variable]) ? [[variable, stored[variable]]] : []));
  } catch {
    return {};
  }
}

function luminance(hex: string) {
  const channels = [1, 3, 5].map(index => {
    const value = Number.parseInt(hex.slice(index, index + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

function contrast(first: string, second: string) {
  const a = luminance(first);
  const b = luminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

function subscribe(listener: () => void) {
  window.addEventListener('hashchange', listener);
  window.addEventListener('popstate', listener);
  return () => {
    window.removeEventListener('hashchange', listener);
    window.removeEventListener('popstate', listener);
  };
}

function isPreviewOpen() {
  const { hostname, search, hash } = window.location;
  return ['localhost', '127.0.0.1', '[::1]'].includes(hostname) &&
    (new URLSearchParams(search).get(previewParam) === '1' || hash === previewHash);
}

export function ThemePreview(props: PreviewProps) {
  const open = useSyncExternalStore(subscribe, isPreviewOpen, () => false);
  if (!open) return null;
  const key = `${previewPrefix(props.userId)}${props.section}:${props.theme}`;
  return <PreviewEditor key={key} storageKey={key} {...props} />;
}

function PreviewEditor({ storageKey, userId, title, theme, accent }: PreviewProps & { storageKey: string }) {
  const panel = useRef<HTMLElement>(null);
  const [defaults, setDefaults] = useState<PaletteValues>({});
  const [draft, setDraft] = useState(() => readPalette(storageKey));
  const latestDraft = useRef(draft);
  const [status, setStatus] = useState('');
  const ready = Boolean(defaults['--preview-accent']);

  useEffect(() => {
    // Read the baseline after the app has applied the selected light/dark mode.
    const frame = requestAnimationFrame(() => {
      const host = panel.current?.closest('[data-section-theme]');
      if (!host) return;
      const style = getComputedStyle(host);
      const defaultAccent = style.getPropertyValue('--section-default-accent').trim() || accent;
      setDefaults(Object.fromEntries(fields.map(({ variable }) => [variable, variable === '--preview-accent' ? defaultAccent : style.getPropertyValue(variable).trim()])));
    });
    return () => cancelAnimationFrame(frame);
  }, [accent]);

  useLayoutEffect(() => {
    const host = panel.current?.closest<HTMLElement>('[data-section-theme]');
    if (!host || !ready) return;
    for (const [variable, value] of Object.entries(draft)) host.style.setProperty(variable, value);
    if (draft['--preview-accent']) host.setAttribute('data-preview-accent', '');
    return () => {
      for (const variable of Object.keys(draft)) host.style.removeProperty(variable);
      host.removeAttribute('data-preview-accent');
    };
  }, [draft, ready]);

  function close() {
    const url = new URL(window.location.href);
    url.searchParams.delete(previewParam);
    if (url.hash === previewHash) url.hash = '';
    window.history.replaceState(window.history.state, '', url);
    window.dispatchEvent(new Event('hashchange'));
  }

  function updateDraft(next: PaletteValues) {
    latestDraft.current = next;
    setDraft(next);
    try {
      if (Object.keys(next).length) window.localStorage.setItem(storageKey, JSON.stringify(next));
      else window.localStorage.removeItem(storageKey);
      setStatus('Prévia salva automaticamente neste navegador.');
    } catch {
      setStatus('Não foi possível salvar neste navegador.');
    }
  }

  function exportPalettes() {
    try {
      const prefix = previewPrefix(userId);
      const palettes = Object.keys(window.localStorage).filter(key => key.startsWith(prefix)).sort().flatMap(key => {
        const scope = /^([A-Z_]+):(light|dark)$/.exec(key.slice(prefix.length));
        if (!scope) return [];
        const colors = readPalette(key);
        return Object.keys(colors).length ? [{ section: scope[1], theme: scope[2], colors }] : [];
      });
      if (!palettes.length) {
        setStatus('Nenhuma prévia salva neste navegador.');
        return;
      }
      const url = URL.createObjectURL(new Blob([JSON.stringify({ palettes }, null, 2)], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'paletas-tema.json';
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setStatus('Arquivo de paletas baixado.');
    } catch {
      setStatus('Não foi possível exportar as paletas.');
    }
  }

  const colors = { ...defaults, ...draft };
  const text = colors['--app-text'];
  const surfaces = [colors['--app-bg'], colors['--app-surface'], colors['--app-surface-soft']];
  const ratio = isHex(text) && surfaces.every(isHex) ? Math.min(...surfaces.map(surface => contrast(text, surface))) : null;

  return (
    <aside ref={panel} aria-label="Ajustar tema" className="fixed bottom-24 right-3 z-[205] max-h-[65dvh] w-[min(320px,calc(100vw-1.5rem))] overflow-y-auto rounded-lg border border-[#42464e] bg-[#25272d] p-4 text-sm text-[#f4f5f7] shadow-xl md:bottom-4 md:right-4">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 font-semibold"><Palette size={16} /> Ajustar tema</h2>
          <p className="mt-1 break-words text-xs text-[#bfc4ce]">{title} · {theme === 'dark' ? 'Escuro' : 'Claro'}</p>
        </div>
        <button type="button" onClick={close} title="Fechar prévia" aria-label="Fechar prévia" className="shrink-0 rounded p-1 hover:bg-[#383c44]"><X size={18} /></button>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {fields.map(({ label, variable }) => (
          <label key={variable} className="flex min-w-0 items-center justify-between gap-1 rounded bg-[#34373e] p-2 text-xs">
            <span>{label}</span>
            <input type="color" value={colors[variable] || '#000000'} disabled={!ready} onChange={event => {
              const value = event.target.value;
              const next = { ...latestDraft.current };
              if (value === defaults[variable]?.toLowerCase()) delete next[variable];
              else next[variable] = value;
              updateDraft(next);
            }} className="h-7 w-7 shrink-0 cursor-pointer border-0 p-0" />
          </label>
        ))}
      </div>
      {ratio !== null && <p className={`mt-3 text-xs ${ratio < 4.5 ? 'text-[#ffd38b]' : 'text-[#bfc4ce]'}`}>Contraste mínimo do texto: {ratio.toFixed(1).replace('.', ',')}:1</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={() => updateDraft({})} disabled={!ready} className="inline-flex items-center gap-1.5 rounded bg-[#34373e] px-2.5 py-2 text-xs hover:bg-[#42464e]"><RotateCcw size={13} /> Padrão</button>
        <button type="button" onClick={exportPalettes} className="inline-flex items-center gap-1.5 rounded bg-[#34373e] px-2.5 py-2 text-xs hover:bg-[#42464e]"><Download size={13} /> Exportar paletas</button>
      </div>
      {status && <p role="status" className="mt-2 text-xs text-[#bfc4ce]">{status}</p>}
    </aside>
  );
}
