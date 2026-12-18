import React, { useMemo, useState } from 'react';
import { Image as ExpoImage, ImageProps } from 'expo-image';

/**
 * Keeps remote images hidden until Expo Image has fully loaded and decoded them.
 * This prevents progressive image responses from appearing partially painted.
 */
export function Image({ source, style, onLoad, onError, ...props }: ImageProps) {
  const sourceKey = useMemo(() => {
    if (source && typeof source === 'object' && !Array.isArray(source) && 'uri' in source) {
      return String(source.uri ?? '');
    }
    try {
      return JSON.stringify(source) ?? String(source);
    } catch {
      return String(source);
    }
  }, [source]);

  const [loadedSourceKey, setLoadedSourceKey] = useState<string | null>(null);
  const isLoaded = loadedSourceKey === sourceKey;

  return (
    <ExpoImage
      {...props}
      source={source}
      style={[style, { opacity: isLoaded ? 1 : 0 }]}
      onLoad={(event) => {
        setLoadedSourceKey(sourceKey);
        onLoad?.(event);
      }}
      onError={(event) => {
        setLoadedSourceKey(sourceKey);
        onError?.(event);
      }}
    />
  );
}

export default Image;
