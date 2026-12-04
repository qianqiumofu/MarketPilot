// Atlas photographs stay as local files; crop in the UI without duplicating pixels.
export function photoSpec(source) {
  const url = source?.image;
  if (typeof url !== 'string' || !(/^\/(?:images|api\/catalog-images)\/[^?#]+$/.test(url) || /^https:\/\//.test(url))) return null;
  const atlas = source.imageAtlas;
  if (!atlas) return {url};
  const {width, height, columns, rows, index} = atlas;
  if (![width,height,columns,rows,index].every(Number.isFinite) || width <= 0 || height <= 0 ||
      !Number.isInteger(columns) || !Number.isInteger(rows) || columns < 1 || rows < 1 ||
      !Number.isInteger(index) || index < 0 || index >= columns * rows) return null;
  const tileWidth = width / columns, tileHeight = height / rows;
  return {url, width, height, tileWidth, tileHeight,
    x: (index % columns) * tileWidth, y: Math.floor(index / columns) * tileHeight};
}
