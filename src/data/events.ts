// Room ke Flow ka sasta version: koi bhi write hone par saari live queries dobara chalti hain.
type Listener = () => void;

const listeners = new Set<Listener>();

export function subscribeToChanges(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Har repository write ke baad bulao. */
export function notifyChange(): void {
  listeners.forEach((l) => l());
}
