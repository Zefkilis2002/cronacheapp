// L'editor montato pubblica qui i propri comandi; la barra progetti li mostra.
let current = null;
const listeners = new Set();

export const getActiveProject = () => current;

export function setActiveProject(project) {
  current = project;
  listeners.forEach(listener => listener());
}

export function subscribeActiveProject(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
