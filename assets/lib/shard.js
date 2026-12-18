// Which detail file a paper lives in: the first two hex digits of the
// FNV-1a hash of its id. Shared by the build and the paper page.

function fnv1a(id) {
  let h = 0x811c9dc5;
  for (const b of new TextEncoder().encode(id)) {
    h ^= b;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

export function shardOf(id) {
  return (fnv1a(id) >>> 24).toString(16).padStart(2, '0');
}

/** The citation file a DOI's links live in: the first three hex digits, 4,096 files. */
export function citeShardOf(doi) {
  return (fnv1a(`doi:${doi}`) >>> 20).toString(16).padStart(3, '0');
}
