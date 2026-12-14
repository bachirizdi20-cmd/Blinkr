import React, { useEffect, useMemo, useState } from 'react';
import { Image as ExpoImage, ImageProps } from 'expo-image';

/**
 * Keeps remote images hidden until Expo Image has finished loading them.
 * This prevents progressive JPEG/Web image responses from appearing as
 * a partially painted image while the remaining bytes are still arriving.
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

  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setLoaded(false);
  }, [sourceKey]);

  return (
    <ExpoImage
      {...props}
      source={source}
      style={[style, { opacity: loaded ? 1 : 0 }]}
      onLoad={(event) => {
        setLoaded(true);
        onLoad?.(event);
      }}
      onError={(event) => {
        setLoaded(true);
        onError?.(event);
      }}
    />
  );
}

export default Image;
