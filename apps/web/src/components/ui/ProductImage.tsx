import { useEffect, useRef, useState } from 'react';
import { Package } from 'lucide-react';
import './skeleton.css';

export function ProductImage({
  src,
  alt = '',
  className = 'row-thumb',
}: {
  src?: string;
  alt?: string;
  className?: string;
}) {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 0) {
      setLoaded(true);
    } else {
      setLoaded(false);
    }
  }, [src]);

  if (!src || failed) {
    return (
      <span
        aria-hidden="true"
        className={`${className} inline-flex items-center justify-center bg-[var(--bg-inset)] text-[var(--ink-faint)]`}
      >
        <Package size={15} />
      </span>
    );
  }

  return (
    <span className={`${className} relative inline-block overflow-hidden bg-[var(--bg-inset)]`}>
      {!loaded && <span aria-hidden="true" className="skeleton-bar absolute inset-0 block" />}
      <img
        ref={imgRef}
        src={src}
        alt={alt}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onLoad={() => setLoaded(true)}
        onError={() => setFailed(true)}
        style={{
          opacity: loaded ? 1 : 0,
          transition: 'opacity 200ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
        className="h-full w-full object-cover"
      />
    </span>
  );
}
