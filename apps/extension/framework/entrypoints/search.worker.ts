import { defineUnlistedScript } from "wxt/utils/define-unlisted-script";
import { startSearch } from "../../src/search.worker";
export default defineUnlistedScript(startSearch);
