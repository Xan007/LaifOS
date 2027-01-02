import { useEffect, useState } from 'react';
import { Button } from '../../components/ui/Controls';
import { ProviderInfo } from '../../components/ui/ProviderInfo';
import { commentPrompt } from '../../lib/voice-engine/live-comments';
import { localSpanishVoices } from '../../lib/voice-engine/providers';
import type { LiveCommentControl } from './hooks/useLiveComments';

export function LiveCommentChoice({ control }: { control: LiveCommentControl }) {
  const [local, setLocal] = useState(() => localSpanishVoices().length > 0);
  useEffect(() => {
    const synth = window.speechSynthesis;
    const refresh = () => setLocal(localSpanishVoices().length > 0);
    synth?.addEventListener?.('voiceschanged', refresh);
    refresh();
    return () => synth?.removeEventListener?.('voiceschanged', refresh);
  }, []);

  const { plan, voices, route, active, status, style } = control;
  const primaryText = route.split(' → ')[0] ?? route;

  return (
    <div className="space-y-2 border-t border-[var(--line)] px-1 pt-2 text-xs text-[var(--ink-soft)]">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[13px] font-medium text-[var(--ink)]">Comentarios con IA</span>
        {active && (
          <Button type="button" variant="quiet" onClick={control.disable}>
            Desactivar
          </Button>
        )}
      </div>

      {active ? (
        <p role="status">{status || 'Activos en esta sesión.'}</p>
      ) : !route ? (
        <p>Configura un modelo de texto en Integraciones.</p>
      ) : !plan.length ? (
        <p>Necesitas una serie con tiempo suficiente entre avisos.</p>
      ) : (
        <div className="space-y-2">
          <p className="leading-snug">
            Frases cortas según el ejercicio y la serie ({plan.length}{' '}
            {plan.length === 1 ? 'bloque' : 'bloques'} con {primaryText}).
          </p>

          <div className="flex flex-wrap items-center gap-1.5">
            {voices && (
              <Button type="button" variant="primary" onClick={() => control.activate(true)}>
                Activar con voz en línea
              </Button>
            )}
            {local && (
              <Button type="button" variant={voices ? 'quiet' : 'primary'} onClick={() => control.activate(false)}>
                Solo voz local
              </Button>
            )}
            {!local && (
              <p>
                {voices
                  ? 'No se detectó una voz local en español.'
                  : 'No hay voz en español configurada ni detectada en el dispositivo.'}
              </p>
            )}
          </div>

          <details className="pt-0.5">
            <summary className="cursor-pointer py-1 text-[11px] text-[var(--accent)]">
              Ver contexto exacto
            </summary>
            <div className="mt-1.5 space-y-2 leading-relaxed [overflow-wrap:anywhere]">
              <ProviderInfo route={route} />
              {voices && <ProviderInfo voice route={voices} />}
              {style && <p>Entonación: {style}</p>}
              <div className="max-h-36 space-y-1.5 overflow-y-auto border-y border-[var(--line)] py-2 text-[11px]">
                <p>{commentPrompt}</p>
                {plan.map((line, i) => (
                  <p key={i} className="font-mono text-[10px] opacity-80">
                    {line}
                  </p>
                ))}
              </div>
              <p className="text-[11px]">
                La cuenta atrás siempre tiene prioridad. Si un proveedor tarda, se pasa al siguiente.
              </p>
            </div>
          </details>
        </div>
      )}
    </div>
  );
}
