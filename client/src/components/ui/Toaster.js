import React, { useCallback, useEffect, useState } from 'react';
import { NOTIFY_EVENT } from '../../utils/notify';

let nextId = 0;

const Toaster = () => {
  const [items, setItems] = useState([]);
  const dismiss = useCallback(id => setItems(list => list.filter(item => item.id !== id)), []);

  useEffect(() => {
    const timers = new Set();
    const show = event => {
      const item = { id: ++nextId, ...event.detail };
      setItems(list => [...list.slice(-3), item]);
      // Avvisi ed errori restano più a lungo: vanno letti.
      timers.add(setTimeout(() => dismiss(item.id), item.type === 'warning' || item.type === 'error' ? 12000 : 3500));
    };
    window.addEventListener(NOTIFY_EVENT, show);
    return () => {
      window.removeEventListener(NOTIFY_EVENT, show);
      timers.forEach(clearTimeout);
    };
  }, [dismiss]);

  return (
    <div className="ce-toasts" aria-live="polite">
      {items.map(item => (
        <div key={item.id} className={`ce-toast ce-toast--${item.type}`}>
          <p>{item.message}</p>
          <button type="button" aria-label="Chiudi notifica" onClick={() => dismiss(item.id)}>×</button>
        </div>
      ))}
    </div>
  );
};

export default Toaster;
