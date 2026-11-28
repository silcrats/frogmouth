// vector.enabled: auto -- semantic and hybrid search follow whether the index
// has passage vectors, so turning them on or off with a Pelican rebuild (its
// admin portal's Index page) needs no change here. Checked at start, then
// every VECTOR_CHECK_SECONDS (default a minute). A failed check keeps the
// last answer.
const DEFAULT_CHECK_SECONDS = 60;

function watchVectors(config, opensearch, log = console) {
  const v = config.vector;
  if (v.mode !== 'auto') return { check: async () => v.enabled, stop() {} };
  const field = `${v.field}.knn`;
  const path = `/${encodeURIComponent(config.opensearch.index)}/_field_caps?fields=${encodeURIComponent(field)}`;
  let checked = false;

  async function check() {
    try {
      const res = await opensearch.request('GET', path);
      if (!res.ok) throw new Error(`OpenSearch answered ${res.status}`);
      const caps = (JSON.parse(res.text).fields || {})[field] || {};
      const has = Boolean(caps.knn_vector);
      if (has !== v.detected || !checked) {
        log.log(`Vector search ${has ? 'on' : 'off'}: the index ${has ? 'has' : 'has no'} passage vectors`);
      }
      v.detected = has;
      checked = true;
    } catch (err) {
      log.warn(`Couldn't check the index for vectors (vector search stays ${v.enabled ? 'on' : 'off'}):`, err.message);
    }
    return v.enabled;
  }

  const seconds = Number(process.env.VECTOR_CHECK_SECONDS) || DEFAULT_CHECK_SECONDS;
  const timer = setInterval(check, seconds * 1000);
  timer.unref();
  return { check, stop: () => clearInterval(timer) };
}

module.exports = { watchVectors };
