// Motion's animation features, loaded after first paint (LazyMotion `features` as a dynamic import).
// Until they arrive, `m.*` elements render in their final state, which is also what reduced motion shows.
import { domAnimation } from "motion/react";

export default domAnimation;
