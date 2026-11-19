import React from 'react';

type SmartImageProps = Omit<React.ImgHTMLAttributes<HTMLImageElement>, 'src'> & {
  src?: string | null;
};

function toVariant(src: string, ext: 'avif' | 'webp'): string {
  return src.replace(/\.(jpe?g|png)$/i, `.${ext}`);
}

function canOfferModernVariants(src: string): boolean {
  if (!src) return false;
  if (src.startsWith('data:') || src.startsWith('blob:')) return false;
  return /\.(jpe?g|png)$/i.test(src);
}

export const SmartImage: React.FC<SmartImageProps> = ({ src, alt = '', ...imgProps }) => {
  const safeSrc = typeof src === 'string' ? src.trim() : '';

  if (!safeSrc) {
    return <img alt={alt} {...imgProps} />;
  }

  if (!canOfferModernVariants(safeSrc)) {
    return <img src={safeSrc} alt={alt} {...imgProps} />;
  }

  return (
    <picture>
      <source srcSet={toVariant(safeSrc, 'avif')} type="image/avif" />
      <source srcSet={toVariant(safeSrc, 'webp')} type="image/webp" />
      <img src={safeSrc} alt={alt} {...imgProps} />
    </picture>
  );
};
