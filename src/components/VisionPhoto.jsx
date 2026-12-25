import React, { useEffect, useState } from 'react';
import { ImageOff } from 'lucide-react';
import { getImage } from '../services/library';
import { cropImageStyle } from '../services/photoCrop';

export function useImage(imageId) {
  const [state, setState] = useState({ url: null, w: 0, h: 0 });
  useEffect(() => {
    let objectUrl = null;
    let cancelled = false;
    if (!imageId) {
      setState({ url: null, w: 0, h: 0 });
      return undefined;
    }
    getImage(imageId)
      .then((rec) => {
        if (cancelled || !rec?.blob) return;
        objectUrl = URL.createObjectURL(rec.blob);
        setState({ url: objectUrl, w: rec.width || 0, h: rec.height || 0 });
      })
      .catch(() => setState({ url: null, w: 0, h: 0 }));
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [imageId]);
  return state;
}

export function useImageUrl(imageId) {
  return useImage(imageId).url;
}

export default function VisionPhoto({ imageId, crop, aspect = 1, alt = '', className = '' }) {
  const { url, w, h } = useImage(imageId);
  if (!url) {
    return (
      <div className={`flex items-center justify-center bg-paper-200 text-ink-400 ${className}`}>
        <ImageOff className="w-5 h-5" aria-hidden="true" />
      </div>
    );
  }
  if (!w || !h) return <img src={url} alt={alt} className={`object-cover ${className}`} />;
  return (
    <div className={`relative overflow-hidden ${className}`}>
      <img src={url} alt={alt} draggable={false} className="select-none" style={cropImageStyle(w, h, crop, aspect)} />
    </div>
  );
}
