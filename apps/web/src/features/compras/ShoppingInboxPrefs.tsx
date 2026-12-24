import { Button, Input } from '../../components/ui/Controls';
import { DEFAULT_WORKER_URL, testWorkerConnection } from './market';

export function ShoppingInboxPrefs({
  workerUrlInput,
  setWorkerUrlInput,
  savedWorkerUrl,
  activeWorkerUrl,
  hasInbox,
  token,
  onSaveWorkerUrl,
  onTokenAction,
  onCopyGem,
  onCopyTask,
  say,
}: {
  workerUrlInput: string;
  setWorkerUrlInput: (next: string) => void;
  savedWorkerUrl?: string;
  activeWorkerUrl: string;
  hasInbox: boolean;
  token: string;
  onSaveWorkerUrl: (url: string) => void;
  onTokenAction: (method: 'POST' | 'DELETE') => void;
  onCopyGem: () => void;
  onCopyTask: () => void;
  say: (msg: string) => void;
}) {
  return (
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
            if (trimmed && trimmed !== savedWorkerUrl) onSaveWorkerUrl(trimmed);
          }}
        />
      </label>
      <div className="bar">
        <Button onClick={() => onTokenAction('POST')}>
          {hasInbox ? 'Generar nuevo token' : 'Activar buzón y generar token'}
        </Button>
        {hasInbox && <Button onClick={() => onTokenAction('DELETE')}>Revocar token</Button>}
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
        <Button onClick={onCopyGem}>Copiar instrucciones para Gemini</Button>
      </div>
      <small>
        Gemini rechaza Gems o habilidades que incluyan tokens o cabeceras Authorization guardadas en sus instrucciones.
        Usa la versión sin token para tu Gem y el prompt con token solo en una tarea privada.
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
            <Button onClick={onCopyTask}>Copiar prompt para Tarea en Gemini</Button>
          </div>
        </>
      )}
    </details>
  );
}
