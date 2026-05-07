import { useState } from "react";

interface AvatarImageProps {
  src?: string | null;
  name: string;
  className?: string;
  alt?: string;
}

/**
 * AvatarImage component - handles image load errors gracefully.
 * Uses React state instead of directly manipulating the DOM via onError,
 * which is an anti-pattern in React.
 */
export function AvatarImage({ src, name, className = "", alt }: AvatarImageProps) {
  const fallback = `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=6C5DD3&color=fff`;
  const [imgSrc, setImgSrc] = useState(src ?? fallback);

  return (
    <img
      src={imgSrc}
      alt={alt ?? name}
      className={className}
      onError={() => setImgSrc(fallback)}
    />
  );
}
