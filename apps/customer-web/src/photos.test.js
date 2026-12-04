import { describe, expect, it } from 'vitest';
import { photoSpec } from '../../../packages/browser/photos.js';

describe('catalog photo display', () => {
  it('uses an uploaded photo without applying a stock atlas crop', () => {
    expect(photoSpec({image:'/api/catalog-images/abc.jpg'})).toEqual({url:'/api/catalog-images/abc.jpg'});
  });
  it('keeps all twenty cells separate including last row and column', () => {
    const source = {image:'/images/generated/fruits-atlas-v1.png',imageAtlas:{width:1402,height:1122,columns:5,rows:4,index:19}};
    expect(photoSpec(source)).toMatchObject({x:1121.6,y:841.5,tileWidth:280.4,tileHeight:280.5});
    source.imageAtlas.index=0;
    expect(photoSpec(source)).toMatchObject({x:0,y:0});
  });
  it('rejects invalid sources or crop positions instead of showing a different product', () => {
    expect(photoSpec({image:'javascript:alert(1)'})).toBeNull();
    expect(photoSpec({image:'/images/a.png',imageAtlas:{width:10,height:10,columns:5,rows:4,index:20}})).toBeNull();
  });
});
