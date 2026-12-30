import { Component, type ErrorInfo, type ReactNode } from 'react';
import { clearAppCachesAndReload, tryAutoRecoverChunkError } from '../../lib/chunkRecovery';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
  recovering: boolean;
  clearing: boolean;
}

function normalizeError(error: unknown): Error {
  if (error instanceof Error) return error;
  if (typeof error === 'string') return new Error(error);
  return new Error('Error inesperado en la interfaz.');
}

function formatTechnicalDetail(error: Error): string {
  const header = `${error.name}: ${error.message}`;
  const stackLines = error.stack ? error.stack.split('\n').slice(0, 6).join('\n') : '';
  return stackLines ? `${header}\n${stackLines}` : header;
}

export class AppErrorBoundary extends Component<Props, State> {
  state: State = {
    error: null,
    recovering: false,
    clearing: false,
  };

  static getDerivedStateFromError(error: unknown): State {
    return {
      error: normalizeError(error),
      recovering: false,
      clearing: false,
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[LaifOS] Uncaught render error:', error, info.componentStack);
    if (tryAutoRecoverChunkError(error)) {
      this.setState({ recovering: true });
    }
  }

  private handleReload = (): void => {
    window.location.reload();
  };

  private handleClearAndReload = (): void => {
    this.setState({ clearing: true });
    void clearAppCachesAndReload();
  };

  render(): ReactNode {
    const { error, recovering, clearing } = this.state;
    if (!error) return this.props.children;

    if (recovering) {
      return (
        <main className="grid min-h-svh place-content-center bg-[var(--bg-canvas)] px-6 text-center text-[var(--ink)]">
          <p role="status" className="text-sm font-medium">
            Actualizando LaifOS…
          </p>
        </main>
      );
    }

    return (
      <main className="grid min-h-svh place-content-center bg-[var(--bg-canvas)] px-6 py-12 text-[var(--ink)]">
        <div className="mx-auto w-full max-w-md space-y-5">
          <div className="space-y-2">
            <h1 className="text-xl font-semibold tracking-tight">
              Algo falló al abrir esta vista
            </h1>
            <p className="text-sm leading-relaxed text-[var(--ink-soft)]">
              Tus datos cifrados siguen intactos en este dispositivo. Puedes recargar o limpiar la caché del navegador.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={this.handleReload}
              disabled={clearing}
              className="min-h-11 cursor-pointer rounded-xl bg-[var(--accent)] px-4 text-sm font-medium text-[var(--accent-ink)] transition-opacity hover:opacity-90 disabled:cursor-default disabled:opacity-60"
            >
              Recargar
            </button>
            <button
              type="button"
              onClick={this.handleClearAndReload}
              disabled={clearing}
              className="min-h-11 cursor-pointer rounded-xl border border-[var(--line)] bg-[var(--bg-elevated)] px-4 text-sm font-medium text-[var(--ink)] transition-colors hover:bg-[var(--bg-inset)] disabled:cursor-default disabled:opacity-60"
            >
              {clearing ? 'Limpiando caché…' : 'Limpiar caché y recargar'}
            </button>
          </div>

          <details className="border-t border-[var(--line)] pt-3 text-sm text-[var(--ink-soft)]">
            <summary className="cursor-pointer py-1 font-medium text-[var(--ink)]">
              Ver detalle técnico
            </summary>
            <pre className="mt-2 overflow-x-auto rounded-xl bg-[var(--bg-elevated)] p-3 text-xs leading-relaxed whitespace-pre-wrap break-words text-[var(--ink-soft)]">
              {formatTechnicalDetail(error)}
            </pre>
          </details>
        </div>
      </main>
    );
  }
}
