import { defineUnlistedScript } from "wxt/utils/define-unlisted-script";
import { startPreview } from "../../src/preview.worker";
export default defineUnlistedScript(startPreview);
