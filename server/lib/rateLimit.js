// Limite di richieste in memoria, a finestra fissa, per gli endpoint che
// consumano quote (AI) o risorse (scraping). Non richiede servizi esterni: il
// conteggio riparte a ogni riavvio del processo.
function createRateLimit({ limit, windowMs, maxKeys = 5000, now = Date.now }) {
  const windows = new Map();

  return (req, res, next) => {
    const time = now();
    const key = req.ip || 'sconosciuto';
    let entry = windows.get(key);

    if (!entry || time >= entry.resetAt) {
      if (windows.size >= maxKeys) {
        for (const [other, value] of windows) {
          if (time >= value.resetAt) windows.delete(other);
        }
        // Se sono tutte attive si scarta la più vecchia: la memoria resta limitata.
        if (windows.size >= maxKeys) windows.delete(windows.keys().next().value);
      }
      entry = { count: 0, resetAt: time + windowMs };
      windows.set(key, entry);
    }

    entry.count += 1;
    if (entry.count > limit) {
      res.set('Retry-After', String(Math.ceil((entry.resetAt - time) / 1000)));
      return res.status(429).json({ status: false, message: 'Troppe richieste ravvicinate. Riprova tra qualche minuto.' });
    }
    return next();
  };
}

module.exports = { createRateLimit };
