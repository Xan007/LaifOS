import { PreferenceSwitch } from '../settings/PreferenceSwitch';
import { BottomSheet } from '../../components/ui/BottomSheet';
import { AnimatePresence } from 'motion/react';
import { ChevronRight } from 'lucide-react';
import { CurrencyPanel } from './CurrencyPanel';
import { CurrencyContext } from './currency';
import { useExchange } from './hooks/useExchange';
import { useState } from 'react';
import { shoppingPreferencesSchema, stores, type ShoppingPreferences } from '@laifos/core';
import { Button, Chip, Input } from '../../components/ui/Controls';
import type { Vault } from './types';
import { demo } from './mocks/demo';
import { DEFAULT_WORKER_URL, testWorkerConnection } from './market';
import { buildGemSkillInstructions, buildGeminiTaskPrompt } from './geminiPrompt';
import './shopping.css';
const cards = {
  mastercard: 'Mastercard',
  tarjeta_exito: 'Tarjeta Éxito',
  visa: 'Visa',
  bancolombia: 'Bancolombia',
  nequi: 'Nequi',
  efectivo: 'Efectivo',
};
export function Preferences({ vault }: { vault?: Vault }) {
  const [prefs, set] = useState(vault ? shoppingPreferencesSchema.parse(vault.settings.shopping ?? {}) : demo.prefs);
  const [channel, type] = useState(''),
    [token, issue] = useState(''),
    [message, say] = useState('');
  const [workerUrlInput, setWorkerUrlInput] = useState(
    prefs.workerUrl || vault?.sync.syncState?.serverUrl || DEFAULT_WORKER_URL,
  );
  const [editing, edit] = useState(false);
  const fx = useExchange(prefs.currency, editing);
  const [budget, focus] = useState<typeof fx>();
  const { paymentMethods, telegramChannels, careAboutSodium } = prefs;
  async function change(patch: Partial<ShoppingPreferences>) {
    const next = shoppingPreferencesSchema.safeParse({ ...prefs, ...patch });
    if (!next.success) {
      say('Usa un nombre público de 5 a 32 caracteres. Puedes seguir hasta cinco canales.');
      return false;
    }
    try {
      if (vault) await vault.saveSettings({ shopping: next.data });
      else demo.prefs = next.data;
      set(next.data);
      say('Guardado');
      return true;
    } catch {
      say('No se pudo guardar. Inténtalo de nuevo.');
      return false;
    }
  }
  const activeWorkerUrl = (workerUrlInput.trim() || DEFAULT_WORKER_URL).replace(/\/+$/, '');
  const hasCloudflareSync = !!vault?.sync.syncState;
  const hasInbox = hasCloudflareSync || !!prefs.inboxReadToken;

  async function tokenAction(method: 'POST' | 'DELETE') {
    if (!vault) return;
    try {
      if (hasCloudflareSync) {
        const response = await vault.sync.shoppingInbox('token', method);
        issue(response?.token ?? '');
        say(
          method === 'DELETE'
            ? 'Token revocado.'
            : 'Token generado. Copia las instrucciones antes de salir; se muestra una sola vez.',
        );
        return;
      }
      if (method === 'DELETE') {
        if (prefs.inboxReadToken) {
          await vault.sync.shoppingInbox('token', 'DELETE', {
            workerUrl: activeWorkerUrl,
            readToken: prefs.inboxReadToken,
          });
        }
        await change({ inboxReadToken: undefined });
        issue('');
        say('Token revocado.');
        return;
      }
      if (prefs.inboxReadToken) {
        try {
          const response = await vault.sync.shoppingInbox('token', 'POST', {
            workerUrl: activeWorkerUrl,
            readToken: prefs.inboxReadToken,
          });
          issue(response?.token ?? '');
          say('Token renovado. Copia las instrucciones antes de salir; se muestra una sola vez.');
        } catch {
          const registered = await vault.sync.registerStandaloneInbox(activeWorkerUrl);
          await change({ workerUrl: activeWorkerUrl, inboxReadToken: registered.readToken });
          issue(registered.ingestToken);
          say('Buzón reactivado y token generado. Cópialo ahora; se muestra una sola vez.');
        }
      } else {
        const registered = await vault.sync.registerStandaloneInbox(activeWorkerUrl);
        await change({ workerUrl: activeWorkerUrl, inboxReadToken: registered.readToken });
        issue(registered.ingestToken);
        say('Buzón activado y token generado. Cópialo ahora; se muestra una sola vez.');
      }
    } catch {
      say('No se pudo conectar con el Worker. Revisa la URL e inténtalo de nuevo.');
    }
  }
  async function copyGem() {
    try {
      await navigator.clipboard.writeText(buildGemSkillInstructions(prefs));
      say('Instrucciones para Gem copiadas (sin token, listas para pasar el análisis de seguridad).');
    } catch {
      say('Sin acceso al portapapeles.');
    }
  }
  async function copyTask() {
    try {
      await navigator.clipboard.writeText(buildGeminiTaskPrompt(activeWorkerUrl, token, prefs));
      say('Prompt para Tarea en Gemini copiado. Contiene el token de solo escritura.');
    } catch {
      say('Sin acceso al portapapeles.');
    }
  }
  return (
    <section className="market market-preferences">
      <h2>Lista y presupuesto</h2>
      <Button className="pref-currency" onClick={() => edit(true)}>
        Moneda<span>{prefs.currency ?? 'COP'}</span>
        <ChevronRight size={16} />
      </Button>
      <AnimatePresence>
        {editing && (
          <BottomSheet title="Moneda" close={() => edit(false)}>
            <CurrencyContext.Provider value={fx}>
              <div className="market market-form">
                <CurrencyPanel
                  preferred={prefs.currency}
                  save={async (currency) => {
                    if (await change({ currency })) edit(false);
                    else throw Error();
                  }}
                />
              </div>
            </CurrencyContext.Provider>
          </BottomSheet>
        )}
      </AnimatePresence>
      <label className="pref-budget">
        Presupuesto base ({(budget ?? fx).code})
        <Input
          key={budget?.code ?? fx.code}
          inputMode="decimal"
          placeholder="Sin tope"
          maxLength={16}
          defaultValue={(budget ?? fx).input(prefs.defaultBudgetCop)}
          onFocus={() => focus(fx)}
          onBlur={(e) => {
            const v = (budget ?? fx).parse(e.target.value, prefs.defaultBudgetCop);
            focus(undefined);
            if (v == null && e.target.value.trim()) {
              say('Revisa el presupuesto.');
              e.target.value = fx.input(prefs.defaultBudgetCop);
              return;
            }
            if (v !== prefs.defaultBudgetCop) void change({ defaultBudgetCop: v });
          }}
        />
      </label>
      <h3>Tienda habitual</h3>
      <div>
        {stores.options.map((s) => (
          <Chip key={s} aria-pressed={prefs.preferredStore === s} onClick={() => change({ preferredStore: s })}>
            {s === 'exito' ? 'Éxito' : s === 'fruver' ? 'Fruver' : s === 'ara' ? 'Ara' : s === 'otro' ? 'Otra' : 'D1'}
          </Chip>
        ))}
      </div>
      <h3>Vista y nutrición</h3>
      <PreferenceSwitch
        label="Vista simple sin pasillos"
        on={!!prefs.simpleList}
        toggle={() => change({ simpleList: !prefs.simpleList })}
      />
      <PreferenceSwitch
        label="Avisar si hay mucho sodio"
        on={careAboutSodium}
        toggle={() => change({ careAboutSodium: !careAboutSodium })}
      />
      {careAboutSodium && (
        <PreferenceSwitch
          label="Mostrar también los productos por revisar"
          on={!!prefs.strictSodium}
          toggle={() => change({ strictSodium: !prefs.strictSodium })}
        />
      )}
      <details>
        <summary>Ofertas y medios de pago</summary>
        <small>
          Al abrir Compras, el radar consulta al Worker con los canales públicos. Tus medios de pago se filtran en
          este dispositivo.
        </small>
        {Object.entries(cards).map(([k, v]) => (
          <Chip
            key={k}
            aria-pressed={paymentMethods.includes(k)}
            onClick={() =>
              change({
                paymentMethods: paymentMethods.includes(k)
                  ? paymentMethods.filter((x) => x !== k)
                  : [...paymentMethods, k],
              })
            }
          >
            {v}
          </Chip>
        ))}
        <h3>Canales públicos de Telegram</h3>
        {telegramChannels.map((x) => (
          <Button key={x} onClick={() => change({ telegramChannels: telegramChannels.filter((k) => k !== x) })}>
            @{x} ×
          </Button>
        ))}
        <div className="bar">
          <Input placeholder="@canal" value={channel} onChange={(e) => type(e.target.value)} />
          <Button
            onClick={() => {
              change({
                telegramChannels: [...new Set([...telegramChannels, channel.trim().replace(/^@/, '').toLowerCase()])],
              });
              type('');
            }}
          >
            + Agregar canal
          </Button>
        </div>
        <div className="bar">
          <Button
            onClick={async () => {
              say('Probando conexión con el Worker…');
              const res = await testWorkerConnection(activeWorkerUrl);
              say(res.message);
            }}
          >
            Probar conexión
          </Button>
        </div>
      </details>
      <details>
        <summary>Tareas de Gemini</summary>
        <p>
          Compatible con Dropbox, Drive, local o Cloudflare. El token es solo de escritura y cifra todo con tu llave
          pública antes de guardar en D1.
        </p>
        <label className="pref-budget">
          URL del Worker
          <Input
            type="url"
            placeholder={DEFAULT_WORKER_URL}
            value={workerUrlInput}
            onChange={(e) => setWorkerUrlInput(e.target.value)}
            onBlur={() => {
              const trimmed = workerUrlInput.trim().replace(/\/+$/, '');
              if (trimmed && trimmed !== prefs.workerUrl) void change({ workerUrl: trimmed });
            }}
          />
        </label>
        <div className="bar">
          <Button onClick={() => tokenAction('POST')}>
            {hasInbox ? 'Generar nuevo token' : 'Activar buzón y generar token'}
          </Button>
          {hasInbox && <Button onClick={() => tokenAction('DELETE')}>Revocar token</Button>}
        </div>
        <div className="bar">
          <Button
            onClick={async () => {
              say('Probando conexión con el Worker…');
              const res = await testWorkerConnection(activeWorkerUrl);
              say(res.message);
            }}
          >
            Probar conexión
          </Button>
          <Button onClick={copyGem}>Copiar instrucciones para Gemini</Button>
        </div>
        <small>
          Gemini rechaza Gems o habilidades que incluyan tokens o cabeceras Authorization guardadas en sus
          instrucciones. Usa la versión sin token para tu Gem y el prompt con token solo en una tarea privada.
        </small>
        {token && (
          <>
            <code>{token}</code>
            <div className="bar">
              <Button
                onClick={() => {
                  navigator.clipboard
                    .writeText(token)
                    .then(() => say('Token copiado.'))
                    .catch(() => say('Sin acceso al portapapeles.'));
                }}
              >
                Copiar token
              </Button>
              <Button onClick={copyTask}>Copiar prompt para Tarea en Gemini</Button>
            </div>
          </>
        )}
      </details>
      <p role="status">{message}</p>
    </section>
  );
}
