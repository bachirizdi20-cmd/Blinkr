import React, { useEffect, useState } from 'react';
import { Image } from 'expo-image';
import type { ImageProps } from 'expo-image';

/**
 * Shared image renderer for cards, avatars, and hero artwork.
 * Keep remote images hidden until the full asset has loaded and decoded.
 * The parent supplies the surface/fallback background while loading.
 */
export default function CompleteImage({ source, style, onLoad, onError, ...props }: ImageProps) {
  const sourceKey = typeof source === 'object' && source !== null && 'uri' in source
    ? String(source.uri ?? '')
    : String(source ?? '');
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setLoaded(false);
  }, [sourceKey]);

  return (
    <Image
      {...props}
      source={source}
      style={[style, { opacity: loaded ? 1 : 0 }]}
      cachePolicy="memory-disk"
      transition={0}
      onLoad={(event) => {
        setLoaded(true);
        onLoad?.(event);
      }}
      onError={(event) => {
        setLoaded(false);
        onError?.(event);
      }}
    />
  );
}
