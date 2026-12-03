// Uploaded photos come in small sizes for grids and phones (the server allows 400 and 900).
export const thumb = (src, width = 400) => (src?.startsWith("/uploads/") ? `${src}?w=${width}` : src);
