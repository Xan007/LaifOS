import { useLayoutEffect, useRef } from 'react';
import { context, composite } from './canvas';
import type { Art } from './types';
export function ImageFrame({ art, size }: { art: Art; size: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const ctx = context(ref.current!);
    ctx.clearRect(0, 0, 256, 256);
    ctx.drawImage(composite(art), 0, 0);
  }, [art]);
  return <canvas ref={ref} width={256} height={256} style={{ width: size }} />;
}
