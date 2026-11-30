import type { JWK } from "jose";
declare const __PUBLIC_CONFIG__: {
  origin: string;
  issuer: string;
  audience: string;
  keys: Record<string, JWK>;
};
export const config = __PUBLIC_CONFIG__;
export const configured =
  Object.keys(config.keys).length > 0 &&
  !new URL(config.origin).hostname.endsWith(".invalid");
export const portal = (path: string) =>
  configured
    ? new URL(path, config.origin).href
    : chrome.runtime.getURL("help.html");
