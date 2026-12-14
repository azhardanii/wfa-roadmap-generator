import React, { useEffect, useState } from 'react';
import { ImageOff } from 'lucide-react';
import { getImage } from '../services/library';

/** Loads a photo blob from IndexedDB and renders it via an object URL. */
export function useImageUrl(imageId) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    let objectUrl = null;
    let cancelled = false;
    if (!imageId) {
      setUrl(null);
      return undefined;
    }
    getImage(imageId)
      .then((rec) => {
        if (cancelled || !rec?.blob) return;
        objectUrl = URL.createObjectURL(rec.blob);
        setUrl(objectUrl);
      })
      .catch(() => setUrl(null));
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [imageId]);
  return url;
}

export default function VisionPhoto({ imageId, alt = '', className = '' }) {
  const url = useImageUrl(imageId);
  if (!url) {
    return (
      <div className={`flex items-center justify-center bg-paper-200 text-ink-400 ${className}`}>
        <ImageOff className="w-5 h-5" />
      </div>
    );
  }
  return <img src={url} alt={alt} className={`object-cover ${className}`} />;
}
