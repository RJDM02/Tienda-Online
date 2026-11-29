import { useSessionSnapshot } from './useSessionSnapshot';

export function costAccessFor(snapshot) {
  try { return JSON.parse(snapshot)?.rol === 'Super_Administrador'; }
  catch (_) { return false; }
}

export default function useCostAccess() {
  return costAccessFor(useSessionSnapshot());
}
