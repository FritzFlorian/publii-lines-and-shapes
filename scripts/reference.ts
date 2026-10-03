// `pnpm reference`: fresh clones of Publii's source at the pinned release and the
// latest Blank theme into the gitignored reference/, as reading material only.
import path from "node:path";
import pins from "../publii.version.json" with { type: "json" };
import { gitClone } from "./cli.ts";
import { REFERENCE_DIR } from "./paths.ts";

gitClone(
  pins.publii.sourceRepo,
  path.join(REFERENCE_DIR, "Publii"),
  pins.publii.sourceRef,
);
gitClone(pins.emptyTheme.repo, path.join(REFERENCE_DIR, "empty-theme"));
