export type ImageAtlas = {width:number; height:number; columns:number; rows:number; index:number};
export type PhotoSource = {image?:string|null; imageAtlas?:ImageAtlas|null};
export function photoSpec(source?: PhotoSource|null): null | {url:string; width?:number; height?:number; tileWidth?:number; tileHeight?:number; x?:number; y?:number};
