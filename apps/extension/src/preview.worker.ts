import { readPreview } from "./transfer";
export function startPreview() {
  self.onmessage = async (e: MessageEvent<File>) => {
    try {
      self.postMessage({ value: await readPreview(e.data) });
    } catch (error) {
      self.postMessage({ error: (error as Error).message });
    }
  };
}
