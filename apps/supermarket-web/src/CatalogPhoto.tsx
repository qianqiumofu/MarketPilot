import { useId } from 'react';
import { photoSpec, type PhotoSource } from '../../../packages/browser/photos.js';

export default function CatalogPhoto({source, name, className='table-photo'}: {source?:PhotoSource; name:string; className?:string}) {
  const clip = 'photo-' + useId().replace(/[^a-zA-Z0-9-]/g, '');
  const spec = photoSpec(source);
  if (!spec) return <span className={className} aria-label={`${name}暂未配图`}>📦</span>;
  if (!spec.width) return <img className={className} src={spec.url} alt={name} loading="lazy" />;
  const {x,y,tileWidth,tileHeight,width,height,url} = spec;
  return <svg className={className} viewBox={`${x} ${y} ${tileWidth} ${tileHeight}`} role="img" aria-label={name}>
    <defs><clipPath id={clip}><rect x={x} y={y} width={tileWidth} height={tileHeight}/></clipPath></defs>
    <image href={url} width={width} height={height} clipPath={`url(#${clip})`}/>
  </svg>;
}
