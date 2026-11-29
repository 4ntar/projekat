import { createCn } from "cn/config";

// Our type scale uses custom `text-*` tokens (styles/index.css). Without registering them, class
// merging treats e.g. `text-body` as a colour and silently drops `text-green-900`.
export const cn = createCn({
  extend: {
    classGroups: {
      "font-size": [
        { text: ["display-xl", "display", "h1", "h2", "h3", "title", "body-lg", "body", "body-sm", "caption", "overline", "kpi"] },
      ],
    },
  },
});
